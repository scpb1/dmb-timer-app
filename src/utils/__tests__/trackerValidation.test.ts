import { validateCallInput, validateMeetingInput } from '@/utils/trackerValidation';

describe('trackerValidation', () => {
  const now = new Date(2026, 8, 19, 16, 0, 0);

  it('не принимает будущий звонок и нулевую длительность', () => {
    expect(validateCallInput('2026-09-20', 30, now)).toBe('Звонок нельзя записать на будущий день');
    expect(validateCallInput('2026-09-19', 0, now)).toBe('Длительность звонка должна быть больше 0');
    expect(validateCallInput('2026-09-19', 90, now)).toBeNull();
  });

  it('режет слишком длинный звонок и битую дату', () => {
    expect(validateCallInput('broken', 30, now)).toBe('Некорректная дата звонка');
    expect(validateCallInput('2026-09-19', 1000 * 60, now)).toBe('Слишком длинный звонок');
  });

  it('проверяет лимиты медиа встречи', () => {
    const photos = Array.from({ length: 13 }, (_, index) => ({
      uri: `file://p${index}.jpg`,
      type: 'photo' as const,
    }));
    expect(validateMeetingInput('2026-09-20', undefined, undefined, photos, now)).toBe(
      'Можно прикрепить не больше 12 фото',
    );
    expect(validateMeetingInput('2026-09-18', '23:00', '01:00', undefined, now)).toBeNull();
  });
});
