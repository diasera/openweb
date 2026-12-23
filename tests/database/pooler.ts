import { createHash, createHmac, randomBytes } from "node:crypto";
import { type AddressInfo, createServer, type Socket } from "node:net";
import { scramVerifier } from "@/lib/db/connection.mts";
import { OWNER, OWNER_PASSWORD, type Project } from "./engines";

/**
 * Transaction pooler tiruan di atas PGlite, untuk menguji sambungan sungguhan:
 * kliennya `pg` lewat jaringan, sandinya diperiksa dengan SCRAM, dan sambungan
 * bergantian per transaksi. Seperti di Supabase, pengaturan sesi tidak pernah
 * terbawa ke transaksi berikutnya, prepared statement bernama ditolak, dan
 * login yang terus gagal memblokir semua orang untuk sementara.
 */

/** Akun bawaan PGlite. */
const SUPERUSER = "postgres";
const IDLE = "I".charCodeAt(0);

/** Pemblokiran sementara, dengan angka dan pesan dari kode sumber Supavisor. */
const BLOCKS = {
  unknownAccount: {
    limit: 5,
    seconds: 30,
    reason: "failed to retrieve database credentials after multiple attempts",
  },
  wrongPassword: { limit: 10, seconds: 120, reason: "too many authentication failures" },
};
type LoginFailure = keyof typeof BLOCKS;

export interface Pooler {
  /** Alamat pemilik database, seperti yang disalin dari dasbor. */
  url: string;
  /** Ganti sandi pemilik seperti dari dasbor; hasilnya alamat yang baru. */
  setOwnerPassword(password: string): Promise<string>;
  /** Sambungan yang pernah diterima. */
  accepted(): number;
  /** Sambungan yang masih terbuka. */
  open(): number;
  /** Putuskan semuanya, seperti pooler yang menutup sesi menganggur. */
  dropAll(): void;
  /** Percobaan masuk dengan akun atau sandi yang salah, atau selama diblokir. */
  refusedLogins(): number;
  /** Tolak sejumlah sambungan berikutnya. */
  refuseNext(count: number): void;
  /** Diam: kueri diterima tetapi tidak pernah dijawab, seperti jaringan yang macet. */
  setSilent(silent: boolean): void;
  close(): Promise<void>;
}

const int32 = (value: number) => {
  const bytes = Buffer.alloc(4);
  bytes.writeInt32BE(value);
  return bytes;
};

/** Satu pesan server: huruf jenis, panjang, isi. */
function message(type: string, ...parts: (Buffer | string)[]): Buffer {
  const body = Buffer.concat(parts.map((part) => Buffer.from(part as string)));
  return Buffer.concat([Buffer.from(type), int32(body.length + 4), body]);
}

const failure = (code: string, text: string) =>
  message("E", `SERROR\0VERROR\0C${code}\0M${text}\0\0`);

/** Pesan pertama tidak punya huruf jenis; sesudahnya selalu ada. */
async function* readMessages(socket: Socket): AsyncGenerator<Buffer> {
  let input = Buffer.alloc(0);
  let prefix = 0;
  for await (const chunk of socket) {
    input = Buffer.concat([input, chunk]);
    while (input.length >= prefix + 4) {
      const length = prefix + input.readInt32BE(prefix);
      if (input.length < length) break;
      yield input.subarray(0, length);
      input = input.subarray(length);
      prefix = 1;
    }
  }
}

/** Setelah ini database proyeknya hanya dipakai lewat pooler. */
export async function startPooler({ db }: Project): Promise<Pooler> {
  const sockets = new Set<Socket>();
  let accepted = 0;
  let refusals = 0;
  let refusedLogins = 0;
  const failures = { unknownAccount: 0, wrongPassword: 0 };
  let blocked = { until: 0, reason: "" };
  let silent = false;
  let turn = Promise.resolve();

  await db.exec("reset role");

  /** Tunggu giliran, lalu buka sesi baru sebagai `role` beserta pengaturan bawaannya. */
  async function startSession(role: string): Promise<() => Promise<void>> {
    let finish = () => {};
    const previous = turn;
    turn = new Promise((resolve) => {
      finish = resolve;
    });
    await previous;
    await db.exec(`
      select set_config(split_part(setting, '=', 1), substr(setting, strpos(setting, '=') + 1), false)
      from pg_db_role_setting, unnest(setconfig) as setting where setrole = '${role}'::regrole;
      set session authorization ${role};
    `);
    return async () => {
      // `reset session authorization` tidak berpengaruh di PGlite.
      await db.exec(`reset all; set session authorization ${SUPERUSER}`);
      finish();
    };
  }

  async function storedPassword(role: string): Promise<string | undefined> {
    const finish = await startSession(SUPERUSER);
    const { rows } = await db.query<{ password: string }>(
      "select rolpassword as password from pg_authid where rolname = $1 and rolcanlogin",
      [role],
    );
    await finish();
    return rows[0]?.password;
  }

  /** Sisi server dari SCRAM-SHA-256 (RFC 5802); `null` = berhasil. */
  async function signIn(
    socket: Socket,
    read: () => Promise<Buffer>,
    role: string,
  ): Promise<LoginFailure | null> {
    const verifier = /^SCRAM-SHA-256\$(\d+):(.+)\$(.+):(.+)$/.exec((await storedPassword(role)) ?? "");
    if (!verifier) return "unknownAccount";
    const [, iterations, salt, storedKey, serverKey] = verifier;
    const sign = (key: string, text: string) =>
      createHmac("sha256", Buffer.from(key, "base64")).update(text).digest();

    socket.write(message("R", int32(10), "SCRAM-SHA-256\0\0"));
    const initial = await read();
    const clientFirst = initial.subarray(initial.indexOf(0, 5) + 5).toString().replace(/^n,,/, "");
    const nonce = `${/r=([^,]+)/.exec(clientFirst)![1]}${randomBytes(12).toString("base64")}`;
    const serverFirst = `r=${nonce},s=${salt},i=${iterations}`;
    socket.write(message("R", int32(11), serverFirst));

    const [clientFinal, proof] = (await read()).subarray(5).toString().split(",p=");
    const conversation = `${clientFirst},${serverFirst},${clientFinal}`;
    const signature = sign(storedKey, conversation);
    const clientKey = Buffer.from(proof, "base64").map((byte, index) => byte ^ signature[index]);
    if (createHash("sha256").update(clientKey).digest("base64") !== storedKey) return "wrongPassword";
    socket.write(message("R", int32(12), `v=${sign(serverKey, conversation).toString("base64")}`));
    return null;
  }

  /** Tolak login ini, dan blokir yang berikutnya bila sudah terlalu sering. */
  function refuseLogin(failed: LoginFailure): Buffer {
    const { limit, seconds, reason } = BLOCKS[failed];
    failures[failed] += 1;
    if (failures[failed] >= limit) {
      failures[failed] = 0;
      blocked = { until: Date.now() + seconds * 1000, reason };
    }
    return failed === "wrongPassword"
      ? failure("28P01", "password authentication failed")
      : failure("XX000", "(EAUTHQUERY) user not found in the database");
  }

  async function serve(socket: Socket) {
    const messages = readMessages(socket);
    const read = async () => (await messages.next()).value as Buffer;
    const parameters = (await read()).subarray(8).toString().split("\0");
    // Pooler mengenali proyek dari akhiran nama: `web_reader.<proyek>`.
    const role = parameters[parameters.indexOf("user") + 1].split(".")[0];
    if (Date.now() < blocked.until) {
      refusedLogins += 1;
      const reason = `${blocked.reason}, new connections are temporarily blocked`;
      socket.end(failure("XX000", `(ECIRCUITBREAKER) ${reason}`));
      return;
    }
    const failed = await signIn(socket, read, role);
    if (failed) {
      refusedLogins += 1;
      socket.end(refuseLogin(failed));
      return;
    }
    const ready = message("Z", "I");
    socket.write(Buffer.concat([message("R", int32(0)), message("S", "client_encoding\0UTF8\0"), ready]));

    let batch: Buffer[] = [];
    let finish: (() => Promise<void>) | undefined;
    try {
      for await (const received of messages) {
        const type = String.fromCharCode(received[0]);
        if (type === "X") break;
        if (silent) continue;
        batch.push(Buffer.from(received));
        if (type !== "S" && type !== "Q") continue;
        const request = batch;
        batch = [];
        if (request.some((part) => part[0] === "P".charCodeAt(0) && part[5] !== 0)) {
          socket.write(Buffer.concat([failure("26000", "prepared statement does not exist"), ready]));
          continue;
        }
        finish ??= await startSession(role);
        const reply = await db.execProtocolRaw(Buffer.concat(request));
        socket.write(reply);
        if (reply.at(-1) === IDLE) {
          await finish();
          finish = undefined;
        }
      }
    } finally {
      if (finish) {
        await db.exec("rollback");
        await finish();
      }
      socket.end();
    }
  }

  const server = createServer((socket) => {
    if (refusals > 0) {
      refusals -= 1;
      socket.destroy();
      return;
    }
    accepted += 1;
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    // Klien yang pergi tanpa pamit bukan kegagalan server.
    serve(socket).catch(() => socket.destroy());
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;

  async function setOwnerPassword(password: string): Promise<string> {
    const finish = await startSession(SUPERUSER);
    await db.exec(
      `alter role ${OWNER} login password '${scramVerifier(password, randomBytes(16))}'`,
    );
    await finish();
    return `postgresql://${OWNER}.proyek:${password}@127.0.0.1:${port}/postgres`;
  }

  return {
    url: await setOwnerPassword(OWNER_PASSWORD),
    setOwnerPassword,
    accepted: () => accepted,
    open: () => sockets.size,
    dropAll: () => sockets.forEach((socket) => socket.destroy()),
    refusedLogins: () => refusedLogins,
    refuseNext: (count) => {
      refusals = count;
    },
    setSilent: (value) => {
      silent = value;
    },
    close: async () => {
      sockets.forEach((socket) => socket.destroy());
      await new Promise((resolve) => server.close(resolve));
    },
  };
}
