import { format, isValid, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';

import { APP_NAME } from '@/constants';
import type { DiaryDocument, DiaryListKind, DiaryTextSpan } from '@/types/diary';
import { DEFAULT_DIARY_TEXT_COLOR, DEFAULT_DIARY_TEXT_STYLE } from '@/types/diary';
import { normalizeHex } from '@/utils/color';
import { diaryFontWeight } from '@/utils/diaryFonts';
import type { LetterBookVariantId } from '@/types/letterBook';
import { getLetterBookVariant } from '@/types/letterBook';
import type { ServiceSummary } from '@/utils/serviceSummary';
import { serviceSummaryHeroCaption } from '@/utils/serviceSummary';
import type { TrackerStatItem } from '@/utils/trackerCalculations';

import { LETTER_BOOK_PHOTO_WIDTH_PERCENT, albumCss, classicCss, journalCss } from '@/utils/letterBookCss';
export { LETTER_BOOK_PHOTO_WIDTH_PERCENT };

export interface LetterBookLetter {
  date: string;
  dateLabel: string;
  weekdayLabel: string;
  monthKey: string;
  monthLabel: string;
  themeTitle: string;
  document: DiaryDocument;
}

export interface LetterBookPayload {
  userName: string;
  partnerName: string;
  summary: ServiceSummary | null;
  letters: LetterBookLetter[];
  images: Record<string, string>;
  includePhotos: boolean;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function capitalize(value: string): string {
  if (!value) {
    return value;
  }
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function formatLetterDate(dateKey: string): {
  dateLabel: string;
  weekdayLabel: string;
  monthKey: string;
  monthLabel: string;
} {
  const date = parseISO(dateKey);
  if (!isValid(date)) {
    const label = dateKey.trim() || 'Без даты';
    return {
      dateLabel: label,
      weekdayLabel: '',
      monthKey: 'invalid',
      monthLabel: label,
    };
  }
  return {
    dateLabel: format(date, 'd MMMM yyyy', { locale: ru }),
    weekdayLabel: capitalize(format(date, 'EEEE', { locale: ru })),
    monthKey: format(date, 'yyyy-MM'),
    monthLabel: capitalize(format(date, 'LLLL yyyy', { locale: ru })),
  };
}

function spanToHtml(span: DiaryTextSpan): string {
  const style = span.style ?? DEFAULT_DIARY_TEXT_STYLE;
  const fontSize = Number(style.fontSize) > 0 ? Number(style.fontSize) : DEFAULT_DIARY_TEXT_STYLE.fontSize;
  const color = normalizeHex(style.color) ?? DEFAULT_DIARY_TEXT_COLOR;
  const highlight = style.highlight && normalizeHex(style.highlight);
  const css = [
    `color:${color}`,
    `font-size:${fontSize}px`,
    `line-height:${Math.round(fontSize * 1.45)}px`,
    `font-weight:${diaryFontWeight(style.fontId)}`,
    `font-style:${style.italic ? 'italic' : 'normal'}`,
    `text-decoration:${style.underline ? 'underline' : 'none'}`,
    highlight ? `background:${highlight}` : '',
  ]
    .filter(Boolean)
    .join(';');
  const text = escapeHtml(span.text).replace(/\n/g, '<br/>');
  return `<span style="${css}">${text}</span>`;
}

function paragraphInnerHtml(spans: DiaryTextSpan[]): string {
  return spans.map(spanToHtml).join('');
}

function isBlankParagraphHtml(html: string): boolean {
  return !html.replace(/<[^>]+>/g, '').trim();
}

function renderImageBlock(
  uri: string,
  aspectRatio: number,
  images: Record<string, string>,
  includePhotos: boolean,
): string {
  if (!includePhotos) {
    return '';
  }
  const src = images[uri];
  if (!src) {
    return '';
  }
  const ratio = aspectRatio > 0 ? aspectRatio : 4 / 3;
  return `<figure class="photo"><img src="${src}" alt="" style="aspect-ratio:${ratio};" /></figure>`;
}

function renderLetterBody(
  document: DiaryDocument,
  images: Record<string, string>,
  includePhotos: boolean,
): string {
  const parts: string[] = [];
  let index = 0;
  const blocks = document.blocks;

  while (index < blocks.length) {
    const block = blocks[index];
    if (block.type === 'image') {
      parts.push(renderImageBlock(block.uri, block.aspectRatio, images, includePhotos));
      index += 1;
      continue;
    }

    const listKind: DiaryListKind | undefined =
      block.list === 'bullet' || block.list === 'numbered' ? block.list : undefined;
    if (listKind) {
      const items: string[] = [];
      while (index < blocks.length) {
        const item = blocks[index];
        if (item.type !== 'paragraph' || item.list !== listKind) {
          break;
        }
        const html = paragraphInnerHtml(item.spans);
        if (!isBlankParagraphHtml(html)) {
          items.push(`<li>${html}</li>`);
        }
        index += 1;
      }
      if (items.length > 0) {
        const tag = listKind === 'bullet' ? 'ul' : 'ol';
        parts.push(`<${tag} class="letter-list">${items.join('')}</${tag}>`);
      }
      continue;
    }

    const spans = paragraphInnerHtml(block.spans);
    if (!isBlankParagraphHtml(spans)) {
      parts.push(`<p class="letter-p">${spans}</p>`);
    }
    index += 1;
  }

  return `<div class="letter-body">${parts.join('')}</div>`;
}

function renderStatCards(items: TrackerStatItem[], extraClass = ''): string {
  return `<div class="stat-grid ${extraClass}">${items
    .map(
      (item) =>
        `<div class="stat-card">
          <div class="stat-label">${escapeHtml(item.label)}</div>
          <div class="stat-value">${escapeHtml(item.value)}</div>
          ${item.subValue ? `<div class="stat-sub">${escapeHtml(item.subValue)}</div>` : ''}
        </div>`,
    )
    .join('')}</div>`;
}

function renderSummarySections(summary: ServiceSummary, headingTag: 'h2' | 'h3' = 'h2'): string {
  return `
    <section class="stats-block">
      <${headingTag}>Служба</${headingTag}>
      ${renderStatCards([
        {
          label: 'Срок службы',
          value: String(summary.totalDays),
          subValue: serviceSummaryHeroCaption(summary.totalDays),
        },
        {
          label: 'Призыв',
          value: summary.enlistmentLabel || '—',
        },
        {
          label: 'Дембель',
          value: summary.demobilizationLabel || '—',
        },
        {
          label: 'Период',
          value: summary.dateRangeLabel || '—',
        },
      ])}
    </section>
    <section class="stats-block">
      <${headingTag}>Звонки</${headingTag}>
      ${renderStatCards(summary.callStats)}
    </section>
    <section class="stats-block">
      <${headingTag}>Встречи</${headingTag}>
      ${renderStatCards(summary.meetingStats)}
    </section>
    <section class="stats-block">
      <${headingTag}>Дневник</${headingTag}>
      ${renderStatCards(summary.diaryStats)}
    </section>
  `;
}

function namesLine(payload: LetterBookPayload): string {
  const from = payload.userName || 'Я';
  const to = payload.partnerName || 'тебе';
  return `${escapeHtml(from)} → ${escapeHtml(to)}`;
}

function colophon(): string {
  return `<p class="colophon">Собрано в приложении «${APP_NAME}»</p>`;
}

function wrapHtml(title: string, css: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>${css}</style>
</head>
<body>${body}</body>
</html>`;
}

function buildClassic(payload: LetterBookPayload): string {
  const variant = getLetterBookVariant('classic');
  const summary = payload.summary;
  const cover = `
    <section class="cover">
      <div class="kicker">Дневник девушки солдата</div>
      <div class="ornament">◆ ◆ ◆</div>
      <h1>${escapeHtml(variant.title)}</h1>
      <p class="cover-sub">Письма, которые ждали своего читателя</p>
      ${summary ? `<div class="hero-number">${summary.totalDays}</div><div>${escapeHtml(serviceSummaryHeroCaption(summary.totalDays))}</div>` : ''}
      <div class="cover-names">${namesLine(payload)}</div>
      ${summary?.dateRangeLabel ? `<div class="cover-dates">${escapeHtml(summary.dateRangeLabel)}</div>` : ''}
    </section>
  `;

  const contents = `
    <section class="contents">
      <h2>Содержание</h2>
      <ol class="toc">
        ${payload.letters
          .map(
            (letter) =>
              `<li><span class="theme">${escapeHtml(letter.themeTitle)}</span><span class="date">${escapeHtml(letter.dateLabel)}</span></li>`,
          )
          .join('')}
      </ol>
    </section>
  `;

  const letters = payload.letters
    .map(
      (letter) => `
      <article class="letter">
        <div class="letter-date">${escapeHtml(letter.dateLabel)}</div>
        <h2>${escapeHtml(letter.themeTitle)}</h2>
        ${renderLetterBody(letter.document, payload.images, payload.includePhotos)}
      </article>
    `,
    )
    .join('');

  const afterword = summary
    ? `<section class="afterword">
        <h2>Послесловие. Итоги</h2>
        <p>Те же цифры, что в итогах на дембель: служба, звонки, встречи и дневник.</p>
        ${renderSummarySections(summary)}
        ${colophon()}
      </section>`
    : `<section class="afterword">${colophon()}</section>`;

  return wrapHtml(variant.title, classicCss(), cover + contents + letters + afterword);
}

function groupByMonth(
  letters: LetterBookLetter[],
): { monthLabel: string; letters: LetterBookLetter[] }[] {
  const groups: { monthKey: string; monthLabel: string; letters: LetterBookLetter[] }[] = [];
  for (const letter of letters) {
    const last = groups[groups.length - 1];
    if (last && last.monthKey === letter.monthKey) {
      last.letters.push(letter);
    } else {
      groups.push({
        monthKey: letter.monthKey,
        monthLabel: letter.monthLabel,
        letters: [letter],
      });
    }
  }
  return groups;
}

function buildJournal(payload: LetterBookPayload): string {
  const variant = getLetterBookVariant('journal');
  const summary = payload.summary;
  const foreword = `
    <section class="foreword">
      <div class="kicker">${escapeHtml(variant.subtitle)}</div>
      <h1>${escapeHtml(variant.title)}</h1>
      <p class="foreword-names">${namesLine(payload)}</p>
      ${
        summary
          ? `<div class="log-hero"><div class="num">${summary.totalDays}</div><div class="cap">${escapeHtml(serviceSummaryHeroCaption(summary.totalDays))}</div></div>
             <div class="dates">${escapeHtml(summary.dateRangeLabel)}</div>
             ${renderSummarySections(summary, 'h3')}`
          : ''
      }
    </section>
  `;

  const months = groupByMonth(payload.letters)
    .map(
      (group) => `
      <section class="month">
        <h2 class="month-title">${escapeHtml(group.monthLabel)}</h2>
        ${group.letters
          .map(
            (letter) => `
          <article class="entry">
            <div class="rail">
              <div class="day">${escapeHtml(String(Number(letter.date.slice(8))))}</div>
              <div class="wd">${escapeHtml(letter.weekdayLabel)}</div>
            </div>
            <div class="entry-body">
              <div class="theme">${escapeHtml(letter.themeTitle)}</div>
              ${renderLetterBody(letter.document, payload.images, payload.includePhotos)}
            </div>
          </article>
        `,
          )
          .join('')}
      </section>
    `,
    )
    .join('');

  return wrapHtml(variant.title, journalCss(), foreword + months + colophon());
}

function buildAlbum(payload: LetterBookPayload): string {
  const variant = getLetterBookVariant('album');
  const summary = payload.summary;
  const splash = `
    <section class="splash">
      <div class="kicker">Книга ожидания</div>
      <h1>${escapeHtml(variant.title)}</h1>
      ${
        summary
          ? `<div class="giant">${summary.totalDays}</div><div class="giant-cap">${escapeHtml(serviceSummaryHeroCaption(summary.totalDays))}</div>`
          : ''
      }
      <div class="splash-names">${namesLine(payload)}</div>
      ${summary?.dateRangeLabel ? `<div class="dates">${escapeHtml(summary.dateRangeLabel)}</div>` : ''}
    </section>
  `;

  const statsPage = summary
    ? `<section class="stats-page">
        <h2>Итоги</h2>
        ${renderSummarySections(summary, 'h3')}
      </section>`
    : '';

  const cards = payload.letters
    .map(
      (letter) => `
      <article class="postcard">
        <div class="meta">${escapeHtml(letter.dateLabel)}</div>
        <h3>${escapeHtml(letter.themeTitle)}</h3>
        ${renderLetterBody(letter.document, payload.images, payload.includePhotos)}
      </article>
    `,
    )
    .join('');

  return wrapHtml(variant.title, albumCss(), splash + statsPage + cards + colophon());
}

export function buildLetterBookHtml(
  variantId: LetterBookVariantId,
  payload: LetterBookPayload,
): string {
  if (variantId === 'journal') {
    return buildJournal(payload);
  }
  if (variantId === 'album') {
    return buildAlbum(payload);
  }
  return buildClassic(payload);
}
