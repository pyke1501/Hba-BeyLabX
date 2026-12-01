import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import {
  BLADE_PARTS,
  BIT_PARTS,
  CX_ASSIST_BLADES,
  CX_LOCK_CHIPS,
  CX_OVER_BLADES,
  RATCHET_PARTS,
  CATALOGUE,
} from '../src/data/parts';
import { createDefaultState } from '../src/db/storage';
import { PART_IMAGES } from '../src/data/partImages';

it('maps catalogue IDs to case-correct, readable WebP assets and tracks missing parts', () => {
  const directory = new URL('../public/part-images/', import.meta.url);
  const catalogue = [
    ...BLADE_PARTS,
    ...CX_LOCK_CHIPS,
    ...CX_OVER_BLADES,
    ...CX_ASSIST_BLADES,
    ...RATCHET_PARTS,
    ...BIT_PARTS,
  ];
  const ids = new Set(catalogue.map((part) => part.id));
  const filenames = new Set<string>();
  const mappings = Object.entries(PART_IMAGES);
  const hashes = new Set<string>();

  for (const [id, path] of mappings) {
    expect(ids.has(id), id).toBe(true);
    expect(path, id).toMatch(/^part-images\/[a-z0-9-]+\.webp$/);
    const filename = path!.slice('part-images/'.length);
    filenames.add(filename);
    const file = readFileSync(fileURLToPath(new URL(filename, directory)));
    const hash = createHash('sha256').update(file).digest('hex');
    expect(hashes.has(hash), id).toBe(false);
    hashes.add(hash);
    expect(file.subarray(0, 4).toString(), id).toBe('RIFF');
    expect(file.subarray(8, 12).toString(), id).toBe('WEBP');
    expect(file.readUInt32LE(4) + 8, id).toBe(file.length);
  }

  expect(readdirSync(directory).sort()).toEqual([...filenames].sort());
  expect(
    catalogue
      .filter((part) => !PART_IMAGES[part.id])
      .map((part) => part.id)
      .sort(),
  ).toEqual([]);
});

it('keeps model IDs, scoped aliases, release evidence and seed references consistent', () => {
  const ids = new Set(CATALOGUE.map(p => p.id));
  expect(ids.size).toBe(CATALOGUE.length);
  const aliases = new Map<string, string>();
  for (const part of CATALOGUE) {
    expect(part.releases.length, part.id).toBeGreaterThan(0);
    for (const name of [part.name, ...part.aliases]) {
      const key = part.kind + ':' + name.trim().toLowerCase();
      expect(aliases.get(key) ?? part.id, key).toBe(part.id);
      aliases.set(key, part.id);
    }
  }
  const state = createDefaultState();
  for (const c of state.combos) {
    for (const id of [c.bladeId, c.ratchetId, c.bitId].filter(Boolean)) expect(ids.has(id), id).toBe(true);
  }
  for (const deck of state.decks) {
    for (const id of deck.comboIds) expect(state.combos.some(c => c.id === id), id).toBe(true);
  }
});
