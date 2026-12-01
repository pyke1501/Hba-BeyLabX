import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { InventoryDataView } from '../src/components/InventoryDataView';
import { createDefaultState, getAllParts } from '../src/db/storage';

it('shows matching Meta names and their own dates in inventory cards', () => {
  const state = createDefaultState();
  const wizard = state.metaSnapshot.combos.find(c => c.bladeName === 'Wizard Rod')!;
  state.metaSnapshot = { ...state.metaSnapshot, combos: [{ ...wizard, updatedAt: '2024-08-02' }] };
  const noop = () => {};
  const markup = renderToStaticMarkup(createElement(InventoryDataView, {
    state, ...getAllParts(state), onQuantity: noop, onToggleOwned: noop, onAddCustomBlade: noop,
    onImportState: noop, onResetSampleData: noop, onClearMatchesOnly: noop,
  }));
  expect(markup.match(/Combo Meta \(1\)/g)).toHaveLength(3);
  expect(markup).toContain(wizard.name);
  expect(markup.match(/dateTime="2024-08-02"/gi)).toHaveLength(3);
  expect(markup).not.toMatch(/Nguồn|Dữ liệu catalogue gốc|part-image-credits/i);
});
