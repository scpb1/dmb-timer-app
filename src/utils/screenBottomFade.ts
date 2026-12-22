type Listener = (hidden: boolean) => void;

/** true — пользователь у низа страницы, нижний градиент скрываем. */
let hidden = false;
const listeners = new Set<Listener>();

export function setScreenBottomFadeHidden(value: boolean) {
  if (hidden === value) {
    return;
  }
  hidden = value;
  listeners.forEach((listener) => listener(hidden));
}

export function resetScreenBottomFade() {
  setScreenBottomFadeHidden(false);
}

export function subscribeScreenBottomFade(listener: Listener) {
  listeners.add(listener);
  listener(hidden);
  return () => listeners.delete(listener);
}

const BOTTOM_EPSILON = 6;

export function isScrollAtPageBottom(
  contentHeight: number,
  viewportHeight: number,
  offsetY: number,
): boolean {
  if (contentHeight <= viewportHeight + 1) {
    return true;
  }
  return offsetY + viewportHeight >= contentHeight - BOTTOM_EPSILON;
}