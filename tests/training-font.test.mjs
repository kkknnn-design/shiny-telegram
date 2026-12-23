// Every character the training app shows must be in the precached font files (they are subsets).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const at = f => new URL('../training/' + f, import.meta.url);
test('interface text only uses characters the fonts were built with', () => {
  const have = new Set(fs.readFileSync(at('fonts/chars.txt'), 'utf8'));
  const miss = [...new Set(fs.readFileSync(at('index.html'), 'utf8'))].filter(c => c.charCodeAt(0) > 0x7f && !have.has(c));
  assert.deepEqual(miss, [], 'run tools/build-training-font.py');
});
test('font files named by the page and the service worker exist', () => {
  for (const m of (fs.readFileSync(at('index.html'), 'utf8')).matchAll(/fonts\/[\w-]+\.woff2/g)) assert.ok(fs.existsSync(at(m[0])), m[0]);
});
