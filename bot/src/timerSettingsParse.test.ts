import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parseMskOffsetInput } from './time';
import { parseTimerSettingsCommand } from './timerSettingsParse';

describe('parseMskOffsetInput', () => {
  it('принимает сдвиг от Москвы', () => {
    assert.equal(parseMskOffsetInput('0'), 0);
    assert.equal(parseMskOffsetInput('+3'), 3);
    assert.equal(parseMskOffsetInput('-1'), -1);
    assert.equal(parseMskOffsetInput('9'), 9);
    assert.equal(parseMskOffsetInput('+09'), 9);
  });

  it('отклоняет неверный диапазон', () => {
    assert.equal(parseMskOffsetInput('10'), null);
    assert.equal(parseMskOffsetInput('abc'), null);
  });
});

describe('parseTimerSettingsCommand', () => {
  it('распознаёт Пояс', () => {
    assert.deepEqual(parseTimerSettingsCommand('Пояс +3'), {
      action: 'time_zone',
      timeZone: 'Asia/Omsk',
    });
    assert.deepEqual(parseTimerSettingsCommand('Пояс 0'), {
      action: 'time_zone',
      timeZone: 'Europe/Moscow',
    });
    assert.deepEqual(parseTimerSettingsCommand('Пояс -1'), {
      action: 'time_zone',
      timeZone: 'Europe/Kaliningrad',
    });
  });
});