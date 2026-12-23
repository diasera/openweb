import { STORAGE_BUCKETS, UPLOAD_LIMITS } from "@/lib/constants";

/**
 * Supabase Storage di memori, dipasang sebagai `fetch` supaya kode penyimpanan
 * yang sebenarnya ikut diuji. Aturannya mengikuti kode server aslinya (1.112):
 * kunci rahasia hanya sah di header `apikey`, izin unggah terikat pada satu path,
 * dan penolakan berstatus 400 dengan status aslinya di dalam isi.
 */

export const SECRET_KEY = "sb_secret_contoh";

interface StoredObject {
  bytes: Uint8Array<ArrayBuffer>;
  type: string;
  created: Date;
}
/** Nasib satu permintaan: lancar, putus sebelum sampai, putus atau tidak dijawab setelah dikerjakan, atau ditolak. */
type Disturbance = "fine" | "offline" | "lost" | "silent" | number;

const { media, mediaInbox, music, musicInbox } = STORAGE_BUCKETS;
const BUCKETS: ReadonlySet<string> = new Set(Object.values(STORAGE_BUCKETS));
const PRIVATE: ReadonlySet<string> = new Set([mediaInbox, musicInbox]);
const ROOT = "/storage/v1/object/";

const ascii = (text: string) => [...text].map((letter) => letter.charCodeAt(0));
/** Awal berkas yang sah untuk setiap ekstensi contoh. */
const SAMPLES: Record<string, { type: string; start: number[] }> = {
  jpg: { type: "image/jpeg", start: [0xff, 0xd8, 0xff, 0xe0] },
  webp: { type: "image/webp", start: [...ascii("RIFF"), 56, 0, 0, 0, ...ascii("WEBPVP8 ")] },
  mp4: { type: "video/mp4", start: [0, 0, 0, 24, ...ascii("ftypisom"), 0, 0, 2, 0, ...ascii("isomavc1")] },
  mp3: { type: "audio/mpeg", start: [0xff, 0xfb, 0x90, 0x00] },
};
/** Ukuran setiap berkas contoh. */
export const SAMPLE_BYTES = 64;

function sample(name: string): { bytes: Uint8Array<ArrayBuffer>; type: string } {
  const { type, start } = SAMPLES[name.slice(name.lastIndexOf(".") + 1)];
  const bytes = new Uint8Array(SAMPLE_BYTES);
  bytes.set(start);
  return { bytes, type };
}
export function sampleFile(name: string): File {
  const { bytes, type } = sample(name);
  return new File([bytes], name, { type });
}

const objects = new Map<string, StoredObject>();
const requests: { method: string; path: string; headers: Headers }[] = [];
let disturbances: Disturbance[] = [];
let outage: ((bucket: string) => boolean) | null = null;
let interruption: (() => Promise<void>) | null = null;
let clock = Date.parse("2020-01-01T00:00:00Z");

const key = (bucket: string, path: string) => `${bucket}/${path}`;
const tokenFor = (action: "baca" | "unggah", bucket: string, path: string) =>
  `${action}.${Buffer.from(key(bucket, path)).toString("base64url")}`;

export const storage = {
  put: (bucket: string, ...paths: string[]) => {
    for (const path of paths) {
      objects.set(key(bucket, path), { ...sample(path), created: new Date((clock += 1_000)) });
    }
  },
  /** Ganti isi sebuah berkas, misalnya untuk meniru unggahan yang isinya bukan yang diizinkan. */
  replace: (bucket: string, path: string, change: Partial<StoredObject>) => {
    objects.set(key(bucket, path), { ...objects.get(key(bucket, path))!, ...change });
  },
  /** Semua berkas, misalnya `media/7.mp4`. */
  files: () => [...objects.keys()].sort(),
  /** Permintaan yang sampai ke layanan, berurutan. */
  requests: () => [...requests],
  /** Ganggu permintaan berikutnya satu per satu. */
  disturb: (...next: Disturbance[]) => {
    disturbances = next;
  },
  /** Tolak semua operasi pada bucket tertentu. */
  outage: (matches: ((bucket: string) => boolean) | null) => {
    outage = matches;
  },
  /** Sela satu kali sesudah berkas pertama dipindahkan, untuk menguji tabrakan. */
  interrupt: (work: () => Promise<void>) => {
    interruption = work;
  },
  /** Alamat baca sementara yang akan diterbitkan untuk sebuah berkas. */
  temporaryUrl: (origin: string, bucket: string, path: string) =>
    `${origin}${ROOT}sign/${key(bucket, path)}?token=${tokenFor("baca", bucket, path)}`,
  reset: () => {
    objects.clear();
    requests.length = 0;
    disturbances = [];
    outage = null;
    interruption = null;
  },
};

/** Server hanya jujur soal statusnya untuk tiga galat ini; selebihnya dibalas 400. */
const HONEST_STATUS: ReadonlySet<number> = new Set([429, 500, 544]);
const refuse = (status: number, code: string, message: string, error = code) =>
  Response.json(
    { statusCode: String(status), error, message, code },
    { status: HONEST_STATUS.has(status) ? status : 400 },
  );
const noSuchKey = () => refuse(404, "NoSuchKey", "Object not found", "not_found");
const noSuchBucket = () => refuse(404, "NoSuchBucket", "Bucket not found", "Bucket not found");
const alreadyExists = () => refuse(409, "KeyAlreadyExists", "The resource already exists", "Duplicate");

/** Gerbangnya hanya menukar kunci rahasia menjadi hak penuh bila dikirim di header `apikey`. */
function refusesKey(headers: Headers): Response | null {
  const authorization = headers.get("authorization");
  if (headers.get("apikey") === SECRET_KEY && authorization === null) return null;
  return authorization === null
    ? refuse(400, "InvalidRequest", "headers must have required property 'authorization'", "Error")
    : refuse(403, "AccessDenied", "Invalid Compact JWS", "Unauthorized");
}

function serve(object: StoredObject | undefined, range: string | null): Response {
  if (!object) return noSuchKey();
  const { bytes, type } = object;
  const [, first, last] = /^bytes=(\d+)-(\d*)$/.exec(range ?? "") ?? [];
  if (first === undefined) return new Response(bytes.slice(), { headers: { "content-type": type } });
  const end = Math.min(last ? Number(last) : Infinity, bytes.length - 1);
  if (Number(first) > end) return refuse(416, "InvalidRange", "invalid range provided");
  return new Response(bytes.slice(Number(first), end + 1), {
    status: 206,
    headers: { "content-type": type, "content-range": `bytes ${first}-${end}/${bytes.length}` },
  });
}

/** Batas ukuran dan jenis setiap bucket, sama dengan `database/definitions/30_storage.sql`. */
function refusesFile(bucket: string, file: File): Response | null {
  const { imageMime, videoMime, audioMime, imageMaxBytes, pinAudioMaxBytes } = UPLOAD_LIMITS;
  const accepted: readonly string[] = [music, musicInbox].includes(bucket as typeof music)
    ? audioMime
    : [media, mediaInbox].includes(bucket as typeof media)
      ? [...imageMime, ...videoMime]
      : imageMime;
  if (!accepted.includes(file.type)) {
    return refuse(415, "InvalidMimeType", `mime type ${file.type} is not supported`);
  }
  return file.size > (bucket === musicInbox ? pinAudioMaxBytes : imageMaxBytes)
    ? refuse(413, "EntityTooLarge", "The object exceeded the maximum allowed size", "Payload too large")
    : null;
}

async function save(bucket: string, path: string, request: Request): Promise<Response> {
  const file = [...(await request.formData()).values()].find((value) => value instanceof File);
  if (!file) return refuse(400, "InvalidRequest", "No content provided");
  const refusal = refusesFile(bucket, file);
  if (refusal) return refusal;
  if (objects.has(key(bucket, path))) return alreadyExists();
  const bytes = new Uint8Array(await file.arrayBuffer());
  objects.set(key(bucket, path), { bytes, type: file.type, created: new Date((clock += 1_000)) });
  return Response.json({ Key: key(bucket, path), Id: "id" });
}

async function move(request: Request): Promise<Response> {
  const { bucketId, sourceKey, destinationBucket, destinationKey } = await request.json();
  const [from, to] = [key(bucketId, sourceKey), key(destinationBucket ?? bucketId, destinationKey)];
  if (outage?.(bucketId) || outage?.(destinationBucket)) return outageAnswer();
  const object = objects.get(from);
  if (!object) return noSuchKey();
  if (objects.has(to)) return alreadyExists();
  objects.delete(from);
  objects.set(to, object);
  const interrupted = interruption;
  interruption = null;
  await interrupted?.();
  return Response.json({ message: "Successfully moved" });
}
const outageAnswer = () => refuse(403, "AccessDenied", "sengaja ditolak", "Unauthorized");

/** Jalur yang terbuka tanpa kunci: berkas publik dan alamat bertanda tangan. */
async function openRoute(route: string, url: URL, request: Request): Promise<Response | null> {
  const [, kind, bucket, path] = /^(public|sign|upload\/sign)\/([^/]+)\/(.+)$/.exec(route) ?? [];
  if (kind === "public") {
    return PRIVATE.has(bucket) ? noSuchBucket() : serve(objects.get(key(bucket, path)), request.headers.get("range"));
  }
  const token = url.searchParams.get("token");
  if (kind === "sign" && request.method === "GET") {
    return token === tokenFor("baca", bucket, path)
      ? serve(objects.get(key(bucket, path)), request.headers.get("range"))
      : refuse(400, "InvalidSignature", "Invalid signature");
  }
  if (kind === "upload/sign" && request.method === "PUT") {
    return token === tokenFor("unggah", bucket, path)
      ? save(bucket, path, request)
      : refuse(400, "InvalidSignature", "Invalid signature");
  }
  return null;
}

async function keyedRoute(route: string, request: Request): Promise<Response> {
  const refusal = refusesKey(request.headers);
  if (refusal) return refusal;
  if (route === "move") return move(request);
  const [, action = "", bucket, , path] =
    /^(?:(upload\/sign|sign|info|list)\/)?([^/]+)(\/(.+))?$/.exec(route) ?? [];
  if (!BUCKETS.has(bucket)) return noSuchBucket();
  if (outage?.(bucket)) return outageAnswer();
  const object = path === undefined ? undefined : objects.get(key(bucket, path));

  switch (`${request.method} ${action}`) {
    case "POST upload/sign": {
      if (object) return alreadyExists();
      const token = tokenFor("unggah", bucket, path);
      return Response.json({ url: `/object/upload/sign/${key(bucket, path)}?token=${token}`, token });
    }
    case "POST sign": {
      const { paths } = (await request.json()) as { paths: string[] };
      return Response.json(
        paths.map((name) =>
          objects.has(key(bucket, name))
            ? { path: name, error: null, signedURL: `/object/sign/${key(bucket, name)}?token=${tokenFor("baca", bucket, name)}` }
            : { path: name, error: "Either the object does not exist or you do not have access to it", signedURL: null },
        ),
      );
    }
    case "GET info":
      return object
        ? Response.json({ name: path, size: object.bytes.length, content_type: object.type })
        : noSuchKey();
    case "POST list": {
      const { prefix, limit, offset, sortBy } = await request.json();
      const direction = sortBy.column === "created_at" && sortBy.order === "asc" ? 1 : -1;
      const folder = prefix ? `${bucket}/${prefix}/` : `${bucket}/`;
      const inside = [...objects].filter(([name]) => name.startsWith(folder));
      const direct = inside.filter(([name]) => !name.slice(folder.length).includes("/"));
      return Response.json(
        direct
          .sort(([, a], [, b]) => direction * (a.created.getTime() - b.created.getTime()))
          .slice(offset, offset + limit)
          .map(([name, { created }]) => ({ id: name, name: name.slice(folder.length), created_at: created.toISOString() })),
      );
    }
    case "GET ":
      return serve(object, request.headers.get("range"));
    case "POST ":
      return save(bucket, path, request);
    case "DELETE ": {
      const { prefixes } = (await request.json()) as { prefixes: string[] };
      return Response.json(prefixes.filter((name) => objects.delete(key(bucket, name))).map((name) => ({ name })));
    }
    default:
      return Response.json({ message: `Route ${request.method}:${route} not found` }, { status: 404 });
  }
}

/** Pengganti `fetch` untuk server yang sedang diuji. */
export const storageFetch: typeof fetch = async (input, init) => {
  const request = new Request(input, init);
  request.signal.throwIfAborted();
  const url = new URL(request.url);
  const route = decodeURIComponent(url.pathname.slice(ROOT.length));
  const disturbance = disturbances.shift();
  if (disturbance === "offline") throw new TypeError("fetch failed");
  requests.push({ method: request.method, path: url.pathname, headers: request.headers });
  if (typeof disturbance === "number") return refuse(disturbance, "Gangguan", "sengaja diganggu");
  const answer =
    url.pathname === "/storage/v1/bucket"
      ? (refusesKey(request.headers) ??
        Response.json([...BUCKETS].map((id) => ({ id, name: id, public: !PRIVATE.has(id) }))))
      : ((await openRoute(route, url, request)) ?? (await keyedRoute(route, request)));
  if (disturbance === "lost") throw new TypeError("fetch failed");
  if (disturbance === "silent") return new Promise(() => {});
  return answer;
};
