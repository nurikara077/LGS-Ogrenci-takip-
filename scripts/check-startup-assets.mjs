import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {resolve} from 'node:path';

// Run after vite build. Verify emitted URLs, including the generated hashes.
const dist = resolve(process.argv[2] ?? 'dist');
const html = readFileSync(resolve(dist, 'index.html'), 'utf8');
const entry = html.match(/<script[^>]+src="\/(assets\/index-[^"]+\.js)"/)?.[1];
assert.ok(entry, 'Missing application entry');
const source = readFileSync(resolve(dist, entry), 'utf8');
const tags = html.match(/<link\b[^>]*>/g) ?? [];
for (const extension of ['js', 'css']) {
  const files = [...new Set(source.match(/App-[\w-]+\.(?:js|css)\b/g))].filter(file => file.endsWith('.' + extension));
  assert.equal(files.length, 1, 'Expected a single startup ' + extension + ' asset');
  const asset = 'assets/' + files[0];
  assert.ok(existsSync(resolve(dist, asset)), asset);
  const links = tags.filter(tag => tag.includes('href="/' + asset + '"'));
  assert.equal(links.length, 1, 'Expected one startup hint for ' + asset);
  assert.match(links[0], /\bcrossorigin\b/);
  if (extension === 'js') assert.match(links[0], /rel="modulepreload"/);
  else {
    assert.match(links[0], /rel="preload"/);
    assert.match(links[0], /as="style"/);
  }
}
console.log('Startup JS and CSS hints match the built entry.');
