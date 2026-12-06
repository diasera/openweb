"use client";

import { useCallback, useEffect, useRef, useState, type MutableRefObject, type Ref } from "react";
import {
  EditorContent,
  useEditor,
  useEditorState,
  type Editor,
} from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import TextAlign from "@tiptap/extension-text-align";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  Code as CodeIcon,
  FileCode2,
  Heading1,
  Heading2,
  Heading3,
  ImageIcon,
  Info,
  Italic,
  Link2,
  Link2Off,
  List,
  ListOrdered,
  LoaderCircle,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  UnderlineIcon,
  Undo2,
  X,
  type LucideIcon,
} from "lucide-react";
import { PhotoEditor } from "@/components/media-editor";
import { LiquidPillScrubber } from "@/components/ui/liquid-pill-scrubber";
import { SkeletonEditor, SkeletonScreen } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { requestJson } from "@/lib/api/client";
import { uploadManagedImageDirect } from "@/lib/uploads/form-images";
import {
  CALLOUT_LABELS,
  CALLOUT_TONES,
  normalizeCalloutTone,
  type CalloutTone,
} from "@/lib/blog/callout";
import { Callout } from "@/lib/blog/callout-extension";
import { isProseMirrorDoc } from "@/lib/blog/doc";
import { IMAGE_UPLOAD_ACCEPT } from "@/lib/constants";
import { canEditPhoto } from "@/lib/media-editor";
import { prepareImageFile } from "@/lib/media-formats";
import { validateImageFile } from "@/lib/uploads/policy";
import { readingTime, wordCount } from "@/lib/utils/reading-time";
import { normalizeArticleResourceHref } from "@/lib/utils/url";
import { cn } from "@/lib/utils/cn";

function safeEditorInitialContent(value: unknown): object | string {
  if (isProseMirrorDoc(value)) return value;
  if (typeof value === "string") return value;
  return "";
}

/**
 * Status aktif tombol toolbar. TipTap v3 tidak lagi merender ulang komponen
 * pada tiap transaksi, jadi status dibaca lewat useEditorState: memindah
 * kursor ke teks tebal/judul langsung memperbarui tombol yang aktif.
 */
function toolbarState(editor: Editor) {
  return {
    heading1: editor.isActive("heading", { level: 1 }),
    heading2: editor.isActive("heading", { level: 2 }),
    heading3: editor.isActive("heading", { level: 3 }),
    bold: editor.isActive("bold"),
    italic: editor.isActive("italic"),
    underline: editor.isActive("underline"),
    strike: editor.isActive("strike"),
    inlineCode: editor.isActive("code"),
    bulletList: editor.isActive("bulletList"),
    orderedList: editor.isActive("orderedList"),
    blockquote: editor.isActive("blockquote"),
    codeBlock: editor.isActive("codeBlock"),
    callout: editor.isActive("callout"),
    calloutTone: editor.isActive("callout")
      ? normalizeCalloutTone(editor.getAttributes("callout").tone)
      : ("info" as CalloutTone),
    alignLeft: editor.isActive({ textAlign: "left" }),
    alignCenter: editor.isActive({ textAlign: "center" }),
    alignRight: editor.isActive({ textAlign: "right" }),
    link: editor.isActive("link"),
    canUndo: editor.can().undo(),
    canRedo: editor.can().redo(),
    words: wordCount(editor.getText()),
  };
}

export type RichEditorSnapshot = { html: string; json: string };

/**
 * Editor artikel admin (TipTap): toolbar kaca menempel saat digulir, bilah
 * tautan inline (pengganti prompt browser), gambar lewat PhotoEditor bersama,
 * dan hitungan kata/waktu baca.
 *
 * `onDirty` dipanggil segera agar tombol Simpan muncul tanpa lag, sementara
 * `onChange` (serialisasi HTML+JSON untuk pratinjau/cadangan) di-debounce 250ms.
 * `snapshotRef` menyediakan pembacaan sinkron langsung saat pengguna menekan Simpan.
 */
export function RichEditor({
  initialContent,
  onChange,
  onDirty,
  onUploadingChange,
  snapshotRef,
}: {
  initialContent?: unknown;
  onChange: (html: string, json: string) => void;
  onDirty?: () => void;
  onUploadingChange?: (uploading: boolean) => void;
  snapshotRef?: MutableRefObject<(() => RichEditorSnapshot) | null>;
}) {
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const imageButtonRef = useRef<HTMLButtonElement>(null);
  const linkInputRef = useRef<HTMLInputElement>(null);
  const operationControllerRef = useRef<AbortController | null>(null);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onChangeRef = useRef(onChange);
  const onDirtyRef = useRef(onDirty);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [linkDraft, setLinkDraft] = useState<string | null>(null);
  const returnImageButton = useCallback(() => imageButtonRef.current, []);

  useEffect(() => {
    onChangeRef.current = onChange;
    onDirtyRef.current = onDirty;
  }, [onChange, onDirty]);

  const beginImageOperation = useCallback(() => {
    operationControllerRef.current?.abort();
    const controller = new AbortController();
    operationControllerRef.current = controller;
    setUploading(true);
    return controller;
  }, []);

  const finishImageOperation = useCallback((controller: AbortController) => {
    if (operationControllerRef.current !== controller) return;
    operationControllerRef.current = null;
    setUploading(false);
  }, []);

  useEffect(
    () => () => {
      const controller = operationControllerRef.current;
      operationControllerRef.current = null;
      controller?.abort();
    },
    [],
  );

  useEffect(() => {
    onUploadingChange?.(uploading);
  }, [onUploadingChange, uploading]);

  useEffect(() => {
    if (linkDraft !== null) linkInputRef.current?.focus();
  }, [linkDraft]);

  const editor = useEditor({
    immediatelyRender: false,
    enableContentCheck: true,
    onContentError: ({ editor: current }) => {
      current.commands.setContent("");
    },
    extensions: [
      StarterKit.configure({ link: { openOnClick: false } }),
      Callout,
      Image,
      Placeholder.configure({ placeholder: "Mulai menulis cerita…" }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
    ],
    content: safeEditorInitialContent(initialContent),
    editorProps: {
      attributes: {
        "aria-label": "Isi artikel",
        class:
          "prose prose-sm sm:prose-base max-w-none min-h-[22rem] px-5 py-5 focus:outline-hidden prose-headings:font-display prose-a:text-primary-readable prose-img:rounded-2xl",
      },
    },
    onUpdate: ({ editor: current }) => {
      onDirtyRef.current?.();
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      syncTimerRef.current = setTimeout(() => {
        syncTimerRef.current = null;
        if (current.isDestroyed) return;
        onChangeRef.current(current.getHTML(), JSON.stringify(current.getJSON()));
      }, 250);
    },
  });

  useEffect(() => {
    if (!snapshotRef) return;
    if (!editor) {
      snapshotRef.current = null;
      return;
    }
    snapshotRef.current = () => ({
      html: editor.getHTML(),
      json: JSON.stringify(editor.getJSON()),
    });
    return () => {
      snapshotRef.current = null;
    };
  }, [editor, snapshotRef]);

  useEffect(
    () => () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    },
    [],
  );
  const watched = useEditorState({
    editor,
    selector: ({ editor: current }) => (current ? toolbarState(current) : null),
  });

  if (!editor) {
    return (
      <SkeletonScreen label="Menyiapkan editor">
        <SkeletonEditor />
      </SkeletonScreen>
    );
  }
  // useEditorState memotret `editor: null` saat render pertama dan baru
  // membaca instance sesudah transaksi pertama (watch() tidak memberi tahu
  // subscriber). Dulu editor menunggu status itu → skeleton selamanya, editor
  // tak pernah tampil. Status awal kini dibaca langsung dari instance.
  const active = watched ?? toolbarState(editor);
  const activeEditor = editor;
  const chain = () => activeEditor.chain().focus();

  async function uploadAndInsertImage(file: File, signal: AbortSignal) {
    const validation = validateImageFile(file);
    if (!validation.ok) throw new Error(validation.error);
    const ticket = await uploadManagedImageDirect("blog-inline", file);
    if (signal.aborted) return;
    const data = await requestJson<{ url?: string }>(
      "/api/blog-image",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticket }),
        signal,
      },
      "Gambar gagal diunggah.",
    );
    if (!data.url) throw new Error("Respons unggahan gambar tidak lengkap.");
    if (activeEditor.isDestroyed) throw new Error("Editor artikel sudah ditutup.");
    const inserted = activeEditor.chain().focus().setImage({ src: data.url }).run();
    if (!inserted) throw new Error("Gambar gagal dimasukkan ke artikel.");
    toast.success("Gambar ditambahkan ke artikel.");
  }

  async function selectImage(file: File | undefined) {
    if (!file || uploading) return;
    const controller = beginImageOperation();
    try {
      const prepared = await prepareImageFile(file, controller.signal);
      const validation = validateImageFile(prepared.file);
      if (!validation.ok) throw new Error(validation.error);

      setPendingFile(prepared.file);
      if (canEditPhoto(prepared.file) && !prepared.animated) {
        setEditorOpen(true);
        if (prepared.notice) toast.success(prepared.notice);
        return;
      }
      await uploadAndInsertImage(prepared.file, controller.signal);
      setPendingFile(null);
    } catch (cause) {
      if (controller.signal.aborted) return;
      setPendingFile(null);
      toast.error(cause instanceof Error ? cause.message : "Gambar tidak dapat dipersiapkan.");
    } finally {
      finishImageOperation(controller);
    }
  }

  function openLinkBar() {
    setLinkDraft((activeEditor.getAttributes("link").href as string | undefined) ?? "");
  }

  function applyLink() {
    const value = linkDraft?.trim() ?? "";
    if (!value) {
      chain().extendMarkRange("link").unsetLink().run();
      setLinkDraft(null);
      return;
    }
    const href = normalizeArticleResourceHref(value, { autoHttps: true });
    if (!href) {
      toast.error("Tautan harus berupa URL web atau path internal.");
      return;
    }
    chain().extendMarkRange("link").setLink({ href }).run();
    setLinkDraft(null);
  }

  return (
    <>
      {/* overflow-clip (bukan hidden): tidak membuat wadah gulir, jadi
          toolbar sticky tetap menempel saat halaman digulir. */}
      <div className="glass-card relative overflow-clip rounded-card">
        <div className="glass-material sticky-below-island z-10 border-x-0 border-t-0 [--sticky-gap:0.25rem]">
          <div
            role="toolbar"
            aria-label="Format artikel"
            className="no-scrollbar flex items-center gap-0.5 overflow-x-auto p-1.5"
          >
            <ToolGroup>
              <Tool icon={Undo2} title="Urungkan" disabled={!active.canUndo} onClick={() => chain().undo().run()} />
              <Tool icon={Redo2} title="Ulangi" disabled={!active.canRedo} onClick={() => chain().redo().run()} />
            </ToolGroup>
            <ToolGroup>
              <Tool icon={Heading1} title="Judul 1" active={active.heading1} onClick={() => chain().toggleHeading({ level: 1 }).run()} />
              <Tool icon={Heading2} title="Judul 2" active={active.heading2} onClick={() => chain().toggleHeading({ level: 2 }).run()} />
              <Tool icon={Heading3} title="Judul 3" active={active.heading3} onClick={() => chain().toggleHeading({ level: 3 }).run()} />
            </ToolGroup>
            <ToolGroup>
              <Tool icon={Bold} title="Tebal" active={active.bold} onClick={() => chain().toggleBold().run()} />
              <Tool icon={Italic} title="Miring" active={active.italic} onClick={() => chain().toggleItalic().run()} />
              <Tool icon={UnderlineIcon} title="Garis bawah" active={active.underline} onClick={() => chain().toggleUnderline().run()} />
              <Tool icon={Strikethrough} title="Coret" active={active.strike} onClick={() => chain().toggleStrike().run()} />
              <Tool icon={CodeIcon} title="Kode sebaris" active={active.inlineCode} onClick={() => chain().toggleCode().run()} />
            </ToolGroup>
            <ToolGroup>
              <Tool icon={List} title="Poin" active={active.bulletList} onClick={() => chain().toggleBulletList().run()} />
              <Tool icon={ListOrdered} title="Bernomor" active={active.orderedList} onClick={() => chain().toggleOrderedList().run()} />
              <Tool icon={Quote} title="Kutipan" active={active.blockquote} onClick={() => chain().toggleBlockquote().run()} />
              <Tool icon={Info} title="Kotak sorotan" active={active.callout} onClick={() => chain().toggleCallout("info").run()} />
              <Tool icon={FileCode2} title="Blok kode" active={active.codeBlock} onClick={() => chain().toggleCodeBlock().run()} />
              <Tool icon={Minus} title="Garis pemisah" onClick={() => chain().setHorizontalRule().run()} />
            </ToolGroup>
            <ToolGroup>
              <Tool icon={AlignLeft} title="Rata kiri" active={active.alignLeft} onClick={() => chain().setTextAlign("left").run()} />
              <Tool icon={AlignCenter} title="Rata tengah" active={active.alignCenter} onClick={() => chain().setTextAlign("center").run()} />
              <Tool icon={AlignRight} title="Rata kanan" active={active.alignRight} onClick={() => chain().setTextAlign("right").run()} />
            </ToolGroup>
            <ToolGroup last>
              <Tool icon={Link2} title="Tautan" active={active.link || linkDraft !== null} onClick={openLinkBar} />
              <Tool
                buttonRef={imageButtonRef}
                icon={uploading ? LoaderCircle : ImageIcon}
                title={uploading ? "Mengunggah gambar" : "Sisipkan gambar"}
                disabled={uploading}
                busy={uploading}
                onClick={() => fileRef.current?.click()}
              />
            </ToolGroup>
            <input
              ref={fileRef}
              type="file"
              accept={IMAGE_UPLOAD_ACCEPT}
              disabled={uploading}
              className="hidden"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                void selectImage(file);
              }}
            />
          </div>

          {linkDraft !== null && (
            <div className="animate-fade-in flex items-center gap-1.5 border-t border-white/40 p-1.5 dark:border-white/10">
              <Link2 className="text-muted ml-2 size-4 shrink-0" aria-hidden="true" />
              <input
                ref={linkInputRef}
                value={linkDraft}
                onChange={(event) => setLinkDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !event.nativeEvent.isComposing &&
                    event.keyCode !== 229
                  ) {
                    event.preventDefault();
                    applyLink();
                  }
                  if (event.key === "Escape") {
                    event.preventDefault();
                    setLinkDraft(null);
                    activeEditor.commands.focus();
                  }
                }}
                aria-label="Alamat tautan"
                placeholder="https://… atau /blog/…"
                className="placeholder:text-muted min-w-0 flex-1 bg-transparent px-1 text-base outline-hidden sm:text-sm"
              />
              <Tool icon={Check} title="Terapkan tautan" onClick={applyLink} />
              {active.link && (
                <Tool
                  icon={Link2Off}
                  title="Hapus tautan"
                  onClick={() => {
                    chain().extendMarkRange("link").unsetLink().run();
                    setLinkDraft(null);
                  }}
                />
              )}
              <Tool icon={X} title="Tutup" onClick={() => setLinkDraft(null)} />
            </div>
          )}

          {active.callout && (
            <div
              onMouseDown={(event) => event.preventDefault()}
              className="animate-fade-in flex flex-wrap items-center gap-2 border-t border-white/40 px-3 py-1.5 dark:border-white/10"
            >
              <span className="text-muted text-caption2 font-semibold uppercase tracking-wide">
                Gaya sorotan:
              </span>
              <LiquidPillScrubber
                size="xs"
                role="radiogroup"
                ariaLabel="Gaya kotak sorotan"
                value={active.calloutTone}
                onChange={(tone) => chain().setCalloutTone(tone).run()}
                options={CALLOUT_TONES.map((tone) => ({
                  value: tone,
                  label: CALLOUT_LABELS[tone],
                }))}
              />
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => chain().unsetCallout().run()}
                className="glass-pill-subtle motion-pressable text-muted hover:text-foreground ml-auto rounded-full px-2.5 py-1 text-caption1 font-medium"
              >
                Lepas kotak
              </button>
            </div>
          )}
        </div>

        <EditorContent editor={editor} />

        <div className="text-muted flex items-center justify-between border-t border-white/40 px-4 py-2 text-caption1 tabular-nums dark:border-white/10">
          <span>{active.words} kata</span>
          <span>±{readingTime(editor.getText())} mnt baca</span>
        </div>
      </div>

      <PhotoEditor
        open={editorOpen}
        file={pendingFile}
        profile="article-image"
        returnFocus={returnImageButton}
        onCancel={() => {
          setEditorOpen(false);
          setPendingFile(null);
        }}
        onSave={async (result) => {
          const controller = beginImageOperation();
          try {
            await uploadAndInsertImage(result.file, controller.signal);
            setEditorOpen(false);
            setPendingFile(null);
          } catch (cause) {
            if (!controller.signal.aborted) {
              const message = cause instanceof Error ? cause.message : "Gambar gagal diunggah.";
              toast.error(message);
              throw cause instanceof Error ? cause : new Error(message);
            }
          } finally {
            finishImageOperation(controller);
          }
        }}
      />
    </>
  );
}

function ToolGroup({ children, last = false }: { children: React.ReactNode; last?: boolean }) {
  return (
    <div className={cn("flex shrink-0 items-center gap-0.5", !last && "mr-1 border-r border-white/40 pr-1 dark:border-white/12")}>
      {children}
    </div>
  );
}

function Tool({
  icon: Icon,
  title,
  active,
  disabled,
  busy,
  buttonRef,
  onClick,
}: {
  icon: LucideIcon;
  title: string;
  active?: boolean;
  disabled?: boolean;
  busy?: boolean;
  buttonRef?: Ref<HTMLButtonElement>;
  onClick: () => void;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active === undefined ? undefined : active}
      aria-busy={busy || undefined}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cn(
        "motion-pressable grid size-9 shrink-0 place-items-center rounded-xl border border-transparent transition-colors disabled:opacity-35",
        active
          ? "border-primary/30 bg-primary/14 text-primary-readable shadow-[inset_0_1px_0_rgb(255_255_255/0.6)] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.14)]"
          : "text-muted hover:bg-foreground/6 hover:text-foreground",
      )}
    >
      <Icon aria-hidden="true" className={cn("size-[17px]", busy && "animate-spin")} />
    </button>
  );
}
