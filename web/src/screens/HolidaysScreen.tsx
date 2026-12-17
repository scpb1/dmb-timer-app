import { startOfDay } from 'date-fns';
import { useMemo, useState } from 'react';

import { HOLIDAY_NAME_MAX_LENGTH, PREDEFINED_HOLIDAYS } from '@/types/holidays';
import { buildDisplayHolidays, formatHolidayDate, isValidMonthDay } from '@/utils/holidayCalculations';
import type { HolidaysStorage } from '@/types/holidays';

import { parseStoredDate } from '../storage/dates';
import { ensureFullStorageFields } from '../storage/fullStorage';
import { holidaysStorageForMode, type WebStorage } from '../storage/schema';

interface HolidaysScreenProps {
  storage: WebStorage;
  fullMode: boolean;
  onHolidaysChange?: (holidays: HolidaysStorage) => void;
}

export function HolidaysScreen({ storage, fullMode, onHolidaysChange }: HolidaysScreenProps) {
  const [undoSnapshot, setUndoSnapshot] = useState<HolidaysStorage | null>(null);
  const [undoLabel, setUndoLabel] = useState<string | null>(null);

  const hasDates = Boolean(storage.enlistmentDate && storage.demobilizationDate);

  const holidayStorage = fullMode
    ? ensureFullStorageFields(storage).holidays!
    : holidaysStorageForMode(storage, false);

  const holidays = useMemo(() => {
    if (!hasDates) {
      return [];
    }
    const range = {
      start: parseStoredDate(storage.enlistmentDate!),
      end: parseStoredDate(storage.demobilizationDate!),
    };
    return buildDisplayHolidays(holidayStorage, new Date(), range);
  }, [hasDates, storage.enlistmentDate, storage.demobilizationDate, holidayStorage]);

  const hiddenTemplates = useMemo(() => {
    if (!fullMode) {
      return [];
    }
    const deleted = new Set(holidayStorage.deletedIds);
    return PREDEFINED_HOLIDAYS.filter((t) => deleted.has(t.id));
  }, [fullMode, holidayStorage.deletedIds]);

  if (!hasDates) {
    return null;
  }

  const saveHolidays = (next: HolidaysStorage, undo?: { snapshot: HolidaysStorage; label: string }) => {
    onHolidaysChange?.(next);
    if (undo) {
      setUndoSnapshot(undo.snapshot);
      setUndoLabel(undo.label);
    }
  };

  const byYear = new Map<number, typeof holidays>();
  for (const holiday of holidays) {
    const year = startOfDay(holiday.date).getFullYear();
    const list = byYear.get(year) ?? [];
    list.push(holiday);
    byYear.set(year, list);
  }
  const years = [...byYear.keys()].sort((a, b) => a - b);

  const addCustom = () => {
    const name = window.prompt('Название праздника');
    if (!name?.trim()) {
      return;
    }
    const md = window.prompt('Месяц и день (ММ-ДД)', '06-01');
    if (!md) {
      return;
    }
    const [m, d] = md.split('-').map((v) => Number(v));
    if (!isValidMonthDay(m, d)) {
      return;
    }
    const id = `custom-holiday-${Date.now().toString(36)}`;
    const snapshot = { ...holidayStorage };
    saveHolidays({
      ...holidayStorage,
      customHolidays: [
        ...holidayStorage.customHolidays,
        { id, name: name.trim().slice(0, HOLIDAY_NAME_MAX_LENGTH), month: m, day: d },
      ],
    });
    setUndoSnapshot(snapshot);
    setUndoLabel(null);
  };

  return (
    <div>
      {fullMode ? (
        <div className="chip-row" style={{ marginBottom: 12 }}>
          <button type="button" className="chip" onClick={addCustom}>
            Добавить свой
          </button>
          {undoSnapshot ? (
            <button
              type="button"
              className="chip"
              onClick={() => {
                onHolidaysChange?.(undoSnapshot);
                setUndoSnapshot(null);
                setUndoLabel(null);
              }}
            >
              {undoLabel ? `Отменить: ${undoLabel}` : 'Отменить удаление'}
            </button>
          ) : null}
        </div>
      ) : null}

      {holidays.length === 0 ? (
        <p className="hint">В срок службы нет дат из списка праздников.</p>
      ) : (
        years.map((year) => (
          <section key={year} className="holiday-year">
            <h2 className="holiday-year-title">{year}</h2>
            <ul className="holiday-year-list">
              {byYear.get(year)?.map((holiday) => (
                <li key={`${holiday.id}-${holiday.date.toISOString()}`} className="card">
                  <div className="holiday-name">{holiday.name}</div>
                  <div className="holiday-date">{formatHolidayDate(holiday)}</div>
                  {fullMode ? (
                    <HolidayActions
                      holiday={holiday}
                      storage={holidayStorage}
                      onSave={saveHolidays}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      {fullMode && hiddenTemplates.length > 0 ? (
        <section style={{ marginTop: 24 }}>
          <h2 style={{ margin: '0 0 10px', fontSize: 16 }}>Скрытые</h2>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }}>
            {hiddenTemplates.map((template) => (
              <li key={template.id} className="card">
                <span>{template.defaultName}</span>
                <button
                  type="button"
                  className="chip"
                  style={{ marginTop: 8 }}
                  onClick={() => {
                    saveHolidays({
                      ...holidayStorage,
                      deletedIds: holidayStorage.deletedIds.filter((id) => id !== template.id),
                    });
                  }}
                >
                  Вернуть
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function HolidayActions({
  holiday,
  storage,
  onSave,
}: {
  holiday: ReturnType<typeof buildDisplayHolidays>[number];
  storage: HolidaysStorage;
  onSave: (next: HolidaysStorage, undo?: { snapshot: HolidaysStorage; label: string }) => void;
}) {
  const hide = () => {
    const snapshot = { ...storage };
    if (holiday.isCustom) {
      onSave(
        {
          ...storage,
          customHolidays: storage.customHolidays.filter((c) => c.id !== holiday.id),
        },
        { snapshot, label: holiday.name },
      );
      return;
    }
    onSave(
      {
        ...storage,
        deletedIds: storage.deletedIds.includes(holiday.id)
          ? storage.deletedIds
          : [...storage.deletedIds, holiday.id],
      },
      { snapshot, label: holiday.name },
    );
  };

  const rename = () => {
    const name = window.prompt('Название', holiday.name);
    if (!name?.trim()) {
      return;
    }
    if (holiday.isCustom) {
      onSave({
        ...storage,
        customHolidays: storage.customHolidays.map((c) =>
          c.id === holiday.id
            ? { ...c, name: name.trim().slice(0, HOLIDAY_NAME_MAX_LENGTH) }
            : c,
        ),
      });
      return;
    }
    onSave({
      ...storage,
      overrides: {
        ...storage.overrides,
        [holiday.id]: { ...storage.overrides[holiday.id], name: name.trim() },
      },
    });
  };

  const changeDate = () => {
    const md = window.prompt(
      'Месяц и день (ММ-ДД)',
      `${String(holiday.month).padStart(2, '0')}-${String(holiday.day).padStart(2, '0')}`,
    );
    if (!md) {
      return;
    }
    const [m, d] = md.split('-').map((v) => Number(v));
    if (!isValidMonthDay(m, d)) {
      return;
    }
    if (holiday.isCustom) {
      onSave({
        ...storage,
        customHolidays: storage.customHolidays.map((c) =>
          c.id === holiday.id ? { ...c, month: m, day: d } : c,
        ),
      });
      return;
    }
    onSave({
      ...storage,
      overrides: {
        ...storage.overrides,
        [holiday.id]: { ...storage.overrides[holiday.id], month: m, day: d },
      },
    });
  };

  return (
    <div className="chip-row" style={{ marginTop: 10 }}>
      <button type="button" className="chip" onClick={rename}>
        Название
      </button>
      <button type="button" className="chip" onClick={changeDate}>
        Дата
      </button>
      <button type="button" className="chip" onClick={hide}>
        Скрыть
      </button>
    </div>
  );
}