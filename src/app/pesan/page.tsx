import type { Metadata } from "next";
import { getPublicMessages, getSettings } from "@/lib/data";
import {
  MESSAGE_BOARD_SUBTITLE,
  MESSAGE_BOARD_TITLE,
} from "@/components/public/message-board";
import { MessageComposer } from "@/components/public/message-composer";
import { MessageFeedBrowser } from "@/components/public/message-feed-browser";
import { PageShell } from "@/components/public/page-shell";
import { PageHeader } from "@/components/ui/page-header";
import { JsonLd } from "@/components/seo/json-ld";
import { buildPageMetadata, PUBLIC_PAGE_SEO } from "@/lib/seo";
import { breadcrumbStructuredData } from "@/lib/seo/structured-data";

export const revalidate = 120;
export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata(await getSettings(), PUBLIC_PAGE_SEO.pesan);
}

export default async function PesanPage() {
  const [settings, messages] = await Promise.all([
    getSettings(),
    getPublicMessages({ limit: 100 }),
  ]);

  return (
    <PageShell
      header={{ variant: "sub", title: MESSAGE_BOARD_TITLE, backHref: "/" }}
    >
      <JsonLd
        data={breadcrumbStructuredData(settings, [
          { name: "Beranda", path: "/" },
          { name: MESSAGE_BOARD_TITLE, path: "/pesan" },
        ])}
      />
      <section id="pesan" className="relative scroll-mt-24 overflow-x-clip">
        <PageHeader
          size="large"
          title={MESSAGE_BOARD_TITLE}
          description={MESSAGE_BOARD_SUBTITLE}
        />
        <div className="mb-3">
          <MessageComposer />
        </div>
        <MessageFeedBrowser
          messages={messages}
          emptyDescription="Belum ada pesan anonim. Jadilah yang pertama mengirim."
        />
      </section>
    </PageShell>
  );
}
