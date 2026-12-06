import { Card } from "@/components/ui/card";
import { EcosystemArt, type EcosystemRoomSpec } from "./ecosystem-art";
import { EcosystemLive } from "./ecosystem-live";

/**
 * Figur teknis isometrik terbingkai (arsitektur RSC Art + Client Live controller)
 * yang memperlihatkan keterhubungan 6 ruang publik di Ruang Bersama.
 */
export function EcosystemFigure({
  siteName,
  memberLabel,
  counts,
}: {
  siteName: string;
  memberLabel: string;
  counts: {
    members: number;
    media: number;
    posts: number;
    events: number;
    messages: number;
    tracks: number;
  };
}) {
  const rooms: EcosystemRoomSpec[] = [
    {
      id: "galeri",
      label: "Galeri & Album",
      href: "/galeri",
      summary: "Dokumentasi foto, video, dan album acara dengan moderasi terbuka.",
      metric: `${counts.media} pin`,
      cx: 210,
      cy: 120,
      tone: "rgb(var(--primary))",
    },
    {
      id: "anggota",
      label: memberLabel,
      href: "/anggota",
      summary: "Direktori profil, kartu ID digital holografik 3D, & peta jejak aktivitas.",
      metric: `${counts.members} profil`,
      cx: 426,
      cy: 120,
      tone: "rgb(56 189 248)",
    },
    {
      id: "blog",
      label: "Artikel & Blog",
      href: "/blog",
      summary: "Cerita panjang, panduan, dan dokumentasi tertulis yang ramah indeks.",
      metric: `${counts.posts} tulisan`,
      cx: 172,
      cy: 196,
      tone: "rgb(244 114 182)",
    },
    {
      id: "agenda",
      label: "Agenda",
      href: "/agenda",
      summary: "Jadwal kegiatan lengkap dengan hitung mundur Dynamic Island & ekspor .ics.",
      metric: `${counts.events} agenda`,
      cx: 462,
      cy: 196,
      tone: "rgb(250 204 21)",
    },
    {
      id: "pesan",
      label: "Pesan & Songfess",
      href: "/pesan",
      summary: "Papan pesan anonim dengan lampiran lagu dan kartu Story 9:16.",
      metric: `${counts.messages} pesan`,
      cx: 254,
      cy: 234,
      tone: "rgb(16 185 129)",
    },
    {
      id: "musik",
      label: "Musik & Kilas Balik",
      href: "/kilas-balik",
      summary: "Pemutar audio latar global dan rangkuman perjalanan tahunan komunitas.",
      metric: `${counts.tracks} lagu`,
      cx: 386,
      cy: 234,
      tone: "rgb(168 85 247)",
    },
  ];

  return (
    <Card className="p-5">
      <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-primary-readable text-caption2 font-bold uppercase tracking-wider">
            Anatomi Ruang
          </p>
          <h2 className="font-display text-base font-bold sm:text-lg">
            Bagaimana {siteName} saling terhubung
          </h2>
        </div>
        <p className="text-muted text-caption2">
          Pilih modul di bawah untuk melihat tiap ruang
        </p>
      </div>
      <EcosystemLive rooms={rooms} art={<EcosystemArt />} />
    </Card>
  );
}
