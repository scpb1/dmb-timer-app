type RitualTab = 'Medals' | 'Centimeter' | 'Pack';

let openTab: ((name: RitualTab) => void) | null = null;

export function bindRitualTabNavigation(open: ((name: RitualTab) => void) | null): void {
  openTab = open;
}

export function openRitualTab(name: RitualTab): void {
  openTab?.(name);
}
