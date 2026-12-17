/** Полная версия: PWA на телефоне или ?full=1 при локальной разработке. */
export function isFullVersion(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  if (import.meta.env.DEV) {
    const params = new URLSearchParams(window.location.search);
    if (params.get('full') === '1') {
      return true;
    }
  }

  const standalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches;
  const narrow = window.matchMedia('(max-width: 768px)').matches;
  const touch = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

  return standalone && narrow && touch;
}

export function isPhoneBrowser(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const narrow = window.matchMedia('(max-width: 768px)').matches;
  const touch = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  return narrow && touch;
}