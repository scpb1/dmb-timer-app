import { DIARY_THEME_SPIN_TICKS, type LetterTheme } from '@/types/diary';

/** Фильтр каталога тем по подстроке. Пустой запрос возвращает весь список. */
export function filterLetterThemes(themes: LetterTheme[], query: string): LetterTheme[] {
  const needle = query.replace(/\s+/g, ' ').trim().toLocaleLowerCase('ru');
  if (!needle) {
    return themes;
  }

  return themes.filter((theme) => theme.title.toLocaleLowerCase('ru').includes(needle));
}

/** Свободные темы выше уже использованных, порядок внутри групп как в каталоге. */
export function sortLetterThemesForPicker(
  themes: LetterTheme[],
  usedThemeIds: string[],
): LetterTheme[] {
  const used = new Set(usedThemeIds);
  const unused: LetterTheme[] = [];
  const spent: LetterTheme[] = [];
  for (const theme of themes) {
    if (used.has(theme.id)) {
      spent.push(theme);
    } else {
      unused.push(theme);
    }
  }
  return [...unused, ...spent];
}

/** Лента барабана тем: случайные свободные, последняя — выбранная. */
export function buildThemeSpinSequence(
  pool: LetterTheme[],
  winner: LetterTheme,
  ticks: number = DIARY_THEME_SPIN_TICKS,
  random: () => number = Math.random,
): LetterTheme[] {
  const count = Math.max(1, Math.floor(ticks));
  if (count === 1) {
    return [winner];
  }

  const others = pool.filter((theme) => theme.id !== winner.id);
  const source = others.length > 0 ? others : pool.length > 0 ? pool : [winner];
  const sequence: LetterTheme[] = [];

  for (let index = 0; index < count - 1; index += 1) {
    let candidate = source[Math.floor(random() * source.length)] ?? winner;
    const previous = sequence[index - 1];
    if (previous && source.length > 1 && candidate.id === previous.id) {
      const currentIndex = source.findIndex((theme) => theme.id === candidate.id);
      candidate = source[(currentIndex + 1) % source.length] ?? candidate;
    }
    sequence.push(candidate);
  }

  sequence.push(winner);
  return sequence;
}
