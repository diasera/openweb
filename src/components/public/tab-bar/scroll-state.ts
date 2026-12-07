/**
 * Mesin status murni untuk Scroll-Adaptive Chrome Minimization (optik modern):
 * - Di puncak halaman (`scrollY < 56`): selalu mekar penuh.
 * - Gulir ke bawah (`deltaY > 6` & `scrollY >= 80`): menciut elegan agar konten lega.
 * - Gulir ke atas (`deltaY < -6`): langsung mekar penuh kembali.
 * - Gerakan mikro (|deltaY| <= 6): tahan status sebelumnya (histeresis anti-kedip).
 */
export function resolveTabBarMinimized(
  scrollY: number,
  deltaY: number,
  currentlyMinimized: boolean,
): boolean {
  if (!Number.isFinite(scrollY) || scrollY < 56) return false;
  if (deltaY > 6 && scrollY >= 80) return true;
  if (deltaY < -6) return false;
  return currentlyMinimized;
}
