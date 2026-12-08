// Writes dist/sw.js (see scripts/service-worker.js) listing every file of the web export, with a
// version that changes whenever any of them does. Run after `expo export --platform web`.
//   node scripts/write-service-worker.mjs [dist]
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const dist = process.argv[2] ?? 'dist';
const SKIP = new Set(['sw.js', 'metadata.json']);

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
}

const files = walk(dist)
  .map((path) => ({ path, url: '/' + relative(dist, path).split(sep).join('/') }))
  .filter((f) => !SKIP.has(f.url.slice(1)))
  .sort((a, b) => a.url.localeCompare(b.url));
if (!files.some((f) => f.url === '/index.html')) throw new Error(`${dist}/index.html not found: run expo export first`);

const hash = createHash('sha256');
for (const f of files) hash.update(f.url).update(readFileSync(f.path));
// Build time first, so cache names sort oldest to newest.
const version = `${Date.now()}-${hash.digest('hex').slice(0, 12)}`;

const template = readFileSync(new URL('./service-worker.js', import.meta.url), 'utf8');
const out = template
  .replace("'__VERSION__'", JSON.stringify(version))
  .replace('[]; /* __FILES__ */', JSON.stringify(files.map((f) => encodeURI(f.url))) + ';');
if (out.includes('__VERSION__') || out.includes('__FILES__')) throw new Error('service-worker.js placeholders not found');
writeFileSync(join(dist, 'sw.js'), out);
console.log(`sw.js: ${files.length} files, version ${version}`);
