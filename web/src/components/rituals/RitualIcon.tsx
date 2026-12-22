/** Контурные значки в цвет текста. На сайте нет набора Expo, поэтому пути свои. */
const PATHS: Record<string, string> = {
  alarm: 'M12 8v5l3 2M6 4 4 6M18 4l2 2M6 20h12a6 6 0 0 0 0-12H6a6 6 0 0 0 0 12z',
  anchor: 'M12 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 8v13M5 13H2a10 10 0 0 0 20 0h-3',
  broom: 'M14 4l6 6M4 20l8-8M9 15l6 6',
  calendar: 'M5 5h14v15H5zM8 3v4M16 3v4M5 10h14',
  'calendar-blank': 'M5 5h14v15H5zM8 3v4M16 3v4',
  'calendar-check': 'M5 5h14v15H5zM8 3v4M16 3v4M9 15l2 2 4-4',
  'calendar-today': 'M5 5h14v15H5zM8 3v4M16 3v4M5 10h14M12 13v4',
  cellphone: 'M8 3h8v18H8zM11 18h2',
  check: 'M5 12l5 5L20 6',
  circle: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16z',
  'circle-outline': 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16z',
  'clipboard-text-outline': 'M9 4h6v3H9zM8 5H6v16h12V5h-2M9 12h6M9 16h4',
  'clock-outline': 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v6l4 2',
  'coffee-outline': 'M5 8h11v6a5 5 0 0 1-5 5H9a5 5 0 0 1-4-5zM16 9h2a3 3 0 0 1 0 6h-2M7 21h8',
  'content-cut': 'M7 7a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM7 23a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM20 4L9 15M20 20L9 9',
  feather: 'M20 4s-7 1-12 8-4 8-4 8 1 1 4-2 8-7 12-14zM4 20l6-6',
  fire: 'M12 21c4 0 6-3 6-6 0-4-3-5-3-8 0 3-2 4-3 4-2-3-1-7-1-7-4 3-5 7-5 10 0 4 3 7 6 7z',
  'flag-outline': 'M5 21V4h9l-1 4 1 4H5',
  flash: 'M13 2L4 14h7l-1 8 9-12h-7z',
  'flower-outline': 'M12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM12 3c2 3 2 5 0 6-2-1-2-3 0-6zM12 21c-2-3-2-5 0-6 2 1 2 3 0 6zM3 12c3-2 5-2 6 0-1 2-3 2-6 0zM21 12c-3 2-5 2-6 0 1-2 3-2 6 0z',
  'food-outline': 'M5 3v8a3 3 0 0 0 3 3V21M8 3v6M19 3c-2 4-2 7 0 10v8M16 3v8',
  'heart-outline': 'M12 19s-7-4.4-7-9a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 4.6-7 9-7 9z',
  home: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6',
  'layers-outline': 'M12 4l9 5-9 5-9-5 9-5zM3 13l9 5 9-5',
  'lock-outline': 'M8 11V8a4 4 0 0 1 8 0v3M6 11h12v9H6z',
  'medal-outline': 'M8 4h8l-1 6a4 4 0 1 1-6 0zM9 14l-2 6 5-2 5 2-2-6',
  refresh: 'M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5',
  rocket: 'M12 19s6-3 6-10c-3 0-6 1-6 1S9 9 6 9c0 7 6 10 6 10zM12 11a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM8 16l-2 4M16 16l2 4',
  run: 'M14 5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM4 21l4-6 3 2 2-4 4 2M8 10l3 2 3-3 4 1',
  'scale-balance': 'M12 3v18M8 21h8M12 6l-6 7h6l6-7M6 13a3 3 0 1 0 6 0M12 13a3 3 0 1 0 6 0',
  'shield-outline': 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  'silverware-fork-knife': 'M7 3v8a2 2 0 0 0 2 2V21M7 7h2M16 3v18M16 3c2 2 2 5 0 7',
  'star-half-full': 'M12 3l2 6h6l-5 4 2 6-5-4V3z',
  'star-outline': 'M12 3l2.2 6.2H21l-5 4 2 6.3L12 16l-6 3.5 2-6.3-5-4h6.8z',
  'timer-outline': 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4M9 3h6',
  'timer-sand': 'M7 4h10M7 20h10M8 4c0 5 8 6 8 11M16 4C16 9 8 10 8 15M8 20c0-5 8-6 8-11',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v3M9 20h6M10 17h4',
  'trophy-outline': 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v3M9 20h6',
  walk: 'M13 5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM7 21l3-6 2 2 3-1M10 11l2 3 4-2M14 11l2 2',
  'water-outline': 'M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z',
  'weather-night': 'M16 3a8 8 0 1 0 5 14A8 8 0 0 1 16 3z',
  'weather-sunset': 'M3 18h18M5 18a7 7 0 0 1 14 0M12 4v3M5 9l2 2M19 9l-2 2',
  weight: 'M6 8h12v12H6zM9 8V6a3 3 0 0 1 6 0v2',
  'white-balance-sunny': 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19',
  'wrench-outline': 'M14 6a4 4 0 0 0-5 5L4 16l4 4 5-5a4 4 0 0 0 5-5l-3 1-2-2z',
  'book-open-variant': 'M12 6c-2-2-6-2-8 0v14c2-2 6-2 8 0 2-2 6-2 8 0V6c-2-2-6-2-8 0zM12 6v14',
  'briefcase-outline': 'M4 8h16v12H4zM9 8V6h6v2M4 13h16',
  'chart-donut': 'M12 21a9 9 0 1 0-8-13M12 12l7-4',
};

export function RitualIcon({ name, size = 22 }: { name: string; size?: number }) {
  const d = PATHS[name] ?? PATHS['circle-outline'];
  const filled = name === 'circle';
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="ritual-icon">
      <path
        d={d}
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
