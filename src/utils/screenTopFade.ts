type Listener = (hidden: boolean) => void;

/** true — прокрутка в самом верху, верхний градиент скрываем. */
let hidden = true;
const listeners = new Set<Listener>();

export function setScreenTopFadeHidden(value: boolean) {
  if (hidden === value) {
    return;
  }
  hidden = value;
  listeners.forEach((listener) => listener(hidden));
}

export function resetScreenTopFade() {
  setScreenTopFadeHidden(true);
}

export function subscribeScreenTopFade(listener: Listener) {
  listeners.add(listener);
  listener(hidden);
  return () => listeners.delete(listener);
}

const TOP_EPSILON = 6;

export function isScrollAtPageTop(offsetY: number): boolean {
  return offsetY <= TOP_EPSILON;
}