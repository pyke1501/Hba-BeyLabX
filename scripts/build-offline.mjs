import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';

const dist = new URL('../dist/', import.meta.url);
const files = [
  'index.html', 'meta-latest.json', 'hba-logo.png', 'hoa_tiet_trong_dong_2400.webp',
  ...(await Promise.all(['assets', 'fonts', 'part-images'].map(async (dir) =>
    (await readdir(new URL(dir, dist), { withFileTypes: true }))
      .filter((entry) => entry.isFile())
      .map((entry) => `${dir}/${entry.name}`),
  ))).flat(),
].sort();

const worker = await readFile(new URL('./offline-worker.js', import.meta.url), 'utf8');
const hash = createHash('sha256').update(worker).update(JSON.stringify(files));
for (const file of files) hash.update(await readFile(new URL(file, dist)));
const version = hash.digest('hex').slice(0, 16);
await writeFile(new URL('sw.js', dist),
  `const VERSION = ${JSON.stringify(version)};\nconst FILES = ${JSON.stringify(files)};\n${worker}`);
