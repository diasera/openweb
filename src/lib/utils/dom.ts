/** Elemen yang menerima ketikan: pintasan papan ketik dan gestur tidak boleh mencurinya. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

export const prefersReducedMotion = (): boolean =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Tengahkan `item` di wadah gulirnya. Hanya wadah itu yang bergulir;
 * `scrollIntoView` bisa ikut menggeser halaman.
 */
export function centerInScroller(
  scroller: HTMLElement,
  item: HTMLElement,
  { smooth = true }: { smooth?: boolean } = {},
): void {
  const frame = scroller.getBoundingClientRect();
  const box = item.getBoundingClientRect();
  scroller.scrollTo({
    left: scroller.scrollLeft + box.left - frame.left - (frame.width - box.width) / 2,
    top: scroller.scrollTop + box.top - frame.top - (frame.height - box.height) / 2,
    behavior: smooth && !prefersReducedMotion() ? "smooth" : "instant",
  });
}
