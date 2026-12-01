import { expect, it } from 'vitest';
import { translate } from './translate';
import { LATEST_META_SNAPSHOT } from '../data/meta';

it('uses the selected language for static strings and inserts unchanged values', () => {
  expect(translate('en', 'Ghi trận')).toBe('Log Match');
  expect(translate('vi', 'Lưu trận đấu ({0}–{1})', 4, 2)).toBe('Lưu trận đấu (4–2)');
  expect(translate('en', 'Lưu trận đấu ({0}–{1})', 4, 2)).toBe('Save Match (4–2)');
  expect(translate('en', 'Giải đấu')).toBe('Tournament');
  expect(translate('en', 'Combo tùy chỉnh của tôi')).toBe('Combo tùy chỉnh của tôi');
});

it('localizes a domain error with a dynamic value at the display boundary', () => {
  expect(translate('en', 'Combo “Ragna Rage” thiếu linh kiện hoặc không tương thích.'))
    .toBe('Combo “Ragna Rage” is incomplete or incompatible.');
});

it('translates the built-in Meta descriptions and launch instructions', () => {
  for (const combo of LATEST_META_SNAPSHOT.combos) {
    expect(translate('en', combo.winCondition)).not.toEqual(combo.winCondition);
    expect(translate('en', combo.recommendedLaunch)).not.toEqual(combo.recommendedLaunch);
  }
});
