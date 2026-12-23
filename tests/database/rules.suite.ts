import type { DatabaseError } from "pg";
import { describe, expect, it } from "vitest";
import { STORAGE_BUCKETS, UPLOAD_LIMITS } from "@/lib/constants";
import { MEDIA_FORMATS, type MediaFormatKind } from "@/lib/media-formats/registry";
import { RESERVED_MEMBER_SLUGS } from "@/lib/members/slug";
import { PIN_MUSIC_MAX_START_SECONDS } from "@/lib/music/pin-music";
import { APP_TAB_SLOTS } from "@/lib/navigation/app-routes";
import { REACTION_KEYS } from "@/lib/reactions";
import { plainText, readingTime } from "@/lib/utils/reading-time";
import { normalizeNotificationHref } from "@/lib/utils/url";
import { file, PIN, type Site } from "./site";

const quoted = (rule: string) => [...rule.matchAll(/'([^']+)'/g)].map((match) => match[1]!);

const directMimes = (kind: MediaFormatKind) =>
  MEDIA_FORMATS.filter((format) => format.kind === kind && format.preparation === "direct").map(
    (format) => format.canonicalMime,
  );

/**
 * Aturan yang dijaga PostgreSQL sendiri. Yang juga ada di kode harus sama
 * persis: bila tidak, isi yang lolos formulir baru gagal saat disimpan.
 */
export function describeRules(site: Site) {
  /** Jalankan perubahan lalu batalkan, jadi isi situsnya tetap utuh. */
  async function undone<T>(work: () => Promise<T>): Promise<T> {
    await site.query("begin");
    try {
      return await work();
    } finally {
      await site.query("rollback");
    }
  }

  /** Aturan yang menolak sebuah perubahan, atau `null` bila diterima. */
  const refusedBy = (sql: string, values?: unknown[]) =>
    undone(() =>
      site.query(sql, values).then(
        () => null,
        (error: DatabaseError) => error.constraint ?? error.message,
      ),
    );

  /** Nilai yang disebut sebuah constraint `kolom in (…)`. */
  async function listedIn(constraint: string): Promise<Set<string>> {
    const [found] = await site.query<{ rule: string }>(
      "select pg_get_constraintdef(oid) as rule from pg_constraint where conname = $1",
      [constraint],
    );
    return new Set(quoted(found.rule));
  }

  describe("aturan database sama dengan kodenya", () => {
    it("alamat profil yang terpesan untuk halaman kelola", async () => {
      const [{ slugs }] = await site.query<{ slugs: string[] }>(
        "select public.member_reserved_slugs() as slugs",
      );
      expect(new Set(slugs)).toEqual(RESERVED_MEMBER_SLUGS);
      expect(slugs).toEqual(expect.arrayContaining(["login", "setup", "ringkasan"]));
    });

    it("bucket: siapa yang boleh membukanya, ukuran, dan jenis berkasnya", async () => {
      const { imageMaxBytes, videoMaxBytes, audioMaxBytes, pinAudioMaxBytes } = UPLOAD_LIMITS;
      const images = { size: imageMaxBytes, mimes: new Set(UPLOAD_LIMITS.imageMime) };
      const media = {
        size: Math.max(imageMaxBytes, videoMaxBytes),
        mimes: new Set([...UPLOAD_LIMITS.imageMime, ...UPLOAD_LIMITS.videoMime]),
      };
      const mimes = new Set(UPLOAD_LIMITS.audioMime);

      const buckets = await site.query<{ id: string; public: boolean; size: number; mimes: string[] }>(
        "select id, public, file_size_limit::int as size, allowed_mime_types as mimes from storage.buckets",
      );
      expect(
        Object.fromEntries(buckets.map(({ id, ...rest }) => [id, { ...rest, mimes: new Set(rest.mimes) }])),
      ).toEqual({
        [STORAGE_BUCKETS.media]: { public: true, ...media },
        [STORAGE_BUCKETS.mediaInbox]: { public: false, ...media },
        [STORAGE_BUCKETS.music]: { public: true, size: audioMaxBytes, mimes },
        [STORAGE_BUCKETS.musicInbox]: { public: false, size: pinAudioMaxBytes, mimes },
        [STORAGE_BUCKETS.members]: { public: true, ...images },
        [STORAGE_BUCKETS.blog]: { public: true, ...images },
        [STORAGE_BUCKETS.site]: { public: true, ...images },
      });
    });

    it.each([
      ["photo", "image"],
      ["video", "video"],
    ] as const)("jenis berkas Pin: %s", async (type, kind) => {
      const [{ rule }] = await site.query<{ rule: string }>(
        "select prosrc as rule from pg_proc where oid = 'public.media_mime_matches_type'::regproc",
      );
      const known = MEDIA_FORMATS.flatMap((format) => [format.canonicalMime, ...format.mimeAliases]);
      const accepted = await site.query<{ mime: string }>(
        "select mime from unnest($1::text[]) as mime where public.media_mime_matches_type($2, mime)",
        [[...known, ...quoted(rule)], type],
      );
      expect(new Set(accepted.map((row) => row.mime))).toEqual(new Set(directMimes(kind)));
    });

    it("jenis berkas lagu, reaksi, dan tujuan tab ke-4", async () => {
      expect(await listedIn("music_tracks_mime_type_check")).toEqual(new Set(directMimes("audio")));
      expect(await listedIn("content_reactions_emoji_check")).toEqual(new Set(REACTION_KEYS));
      expect(await listedIn("site_settings_nav_tab_check")).toEqual(new Set(APP_TAB_SLOTS));
    });

    it.each([
      [
        // Sampulnya item pertama, jadi slide terakhir satu nomor di bawahnya.
        "item per Pin",
        UPLOAD_LIMITS.mediaPerPost - 1,
        "media_slides_position_check",
        `insert into public.media_slides (media_id, position, type, url) values ('${PIN(4)}', $1, 'photo', '${file("baru.jpg")}')`,
      ],
      [
        "titik mulai lagu",
        PIN_MUSIC_MAX_START_SECONDS,
        "media_music_start_range",
        "update public.media set music_start_seconds = $1",
      ],
      [
        "ukuran foto utama",
        UPLOAD_LIMITS.mediaMaxDimension,
        "site_settings_hero_image_dimensions_check",
        `update public.site_settings set hero_image_url = '${file("utama.jpg")}', hero_image_width = $1, hero_image_height = 1`,
      ],
    ])("batas %s", async (_limit, highest, rule, sql) => {
      expect(await refusedBy(sql, [highest])).toBeNull();
      expect(await refusedBy(sql, [highest + 1])).toBe(rule);
    });

    it("tautan yang lolos formulir selalu bisa disimpan", async () => {
      const links = [
        "/",
        "/agenda?tab=aktif#atas",
        "/a/..//lain.contoh/x",
        `/${"é".repeat(299)}`,
        "https://contoh.id",
        "https://contoh.id/dengan spasi",
        "https://contoh.id:8443/x",
        "https://münchen.example/",
        "https://[::1]/x",
      ].flatMap((link) => normalizeNotificationHref(link) ?? []);
      expect(links.length).toBeGreaterThan(0);
      expect(
        await site.query(
          "select link from unnest($1::text[]) as link where not public.is_safe_notification_url(link)",
          [links],
        ),
      ).toEqual([]);
    });
  });

  describe("database menolak sendiri", () => {
    const insert = (table: string, row: Record<string, string>) =>
      `insert into public.${table} (${Object.keys(row).join(", ")}) values (${Object.values(row).join(", ")})`;
    const url = (name: string) => `'${file(name)}'`;

    const event = (row: Record<string, string>) =>
      insert("events", { title: "'Uji'", starts_at: "now()", ...row });
    const pin = (row: Record<string, string>) =>
      insert("media", { type: "'photo'", url: url("baru.jpg"), ...row });
    // Pin 1 sudah punya slide di posisi 1 dan 2.
    const slide = (row: Record<string, string>) =>
      insert("media_slides", {
        media_id: `'${PIN(1)}'`,
        position: "3",
        type: "'photo'",
        url: url("baru.jpg"),
        ...row,
      });
    const song = (row: Record<string, string>) =>
      insert("music_tracks", { title: "'Uji'", audio_url: "'x'", storage_path: "'uji.mp3'", ...row });
    const taken = "media object already referenced";

    it("menerima contoh yang sah, jadi penolakannya memang karena satu nilai", async () => {
      for (const sql of [event({}), pin({}), slide({}), song({})]) {
        expect([sql, await refusedBy(sql)]).toEqual([sql, null]);
      }
    });

    it.each([
      ["tautan acara yang berbahaya", event({ url: "'data:text/html,1'" }), "events_url_safe_check"],
      [
        "tautan pengumuman yang berbahaya",
        insert("notifications", { title: "'Uji'", url: "'javascript:alert(1)'" }),
        "notifications_url_safe_check",
      ],
      [
        "acara yang selesai sebelum mulai",
        event({ ends_at: "now() - interval '1 hour'" }),
        "events_time_order",
      ],
      [
        "perangkat push di luar HTTPS",
        insert("push_subscriptions", {
          visitor_id: "'a'",
          endpoint: "'http://127.0.0.1/x'",
          p256dh: "'k'",
          auth: "'a'",
        }),
        "push_subscriptions_endpoint_https_check",
      ],
      [
        "nama pengguna berhuruf besar",
        insert("admins", { name: "'Uji'", username: "'AdminBesar'", password_hash: "'x'" }),
        "admins_username_lowercase_check",
      ],
      [
        "profil di alamat halaman kelola",
        insert("members", { name: "'Login'", slug: "'login'" }),
        "members_slug_canonical_check",
      ],
      ["foto berjenis berkas video", pin({ mime_type: "'video/mp4'" }), "media_mime_type_matches_type"],
      [
        "slide berjenis berkas lain",
        slide({ mime_type: "'video/mp4'" }),
        "media_slides_mime_type_matches_type",
      ],
      ["dua slide di posisi yang sama", slide({ position: "1" }), "media_slides_position_unique"],
      ["satu berkas menjadi dua Pin", pin({ url: url("2.jpg") }), "media_url_unique_idx"],
      ["berkas slide dipakai sebagai sampul", pin({ url: url("1b.jpg") }), taken],
      ["berkas sampul dipakai sebagai slide", slide({ url: url("2.jpg") }), taken],
      [
        "sampul diganti dengan slide Pin lain",
        `update public.media set url = ${url("1b.jpg")} where id = '${PIN(2)}'`,
        taken,
      ],
      [
        "lagu kiriman yang langsung tayang",
        song({ is_active: "true", pending_media_id: `'${PIN(8)}'` }),
        "music_tracks_pending_hidden",
      ],
      [
        "sidik berkas yang bukan SHA-256",
        song({ content_hash: "'bukan-sidik'" }),
        "music_tracks_content_hash_format",
      ],
      [
        "reaksi tanpa konten",
        insert("content_reactions", { visitor_id: "'a'", emoji: "'heart'" }),
        "content_reactions_target_check",
      ],
    ])("%s", async (_what, sql, rule) => {
      expect(await refusedBy(sql)).toBe(rule);
    });
  });

  describe("nilai yang diisi database sendiri", () => {
    it("tanggal pembaruan Pin mengikuti isinya, bukan sorotannya", () =>
      undone(async () => {
        const dateAfter = async (change: string) => {
          const [pin] = await site.query<{ date: string }>(
            `update public.media set ${change} where id = $1 returning updated_at::text as date`,
            [PIN(1)],
          );
          return pin.date;
        };
        const old = await dateAfter("updated_at = '2020-01-01'");
        expect(await dateAfter("is_pinned = not is_pinned")).toBe(old);
        expect(await dateAfter("caption = 'Keterangan baru'")).not.toBe(old);
      }));

    it("teks polos dan lama baca artikel sama dengan hitungan editornya", () =>
      undone(async () => {
        const html = `<p>Kemah <img src="tenda.webp"> &amp; ${"kata ".repeat(500)}</p>`;
        const [post] = await site.query(
          "insert into public.blog_posts (title, slug, content_html) values ('Uji', 'uji', $1) returning content_text, reading_minutes",
          [html],
        );
        expect(post).toEqual({
          content_text: plainText(html, html.length),
          reading_minutes: readingTime(html),
        });
      }));
  });
}
