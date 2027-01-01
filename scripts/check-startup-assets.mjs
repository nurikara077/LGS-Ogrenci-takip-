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
const appFiles = [...new Set(source.match(/App-[\w-]+\.js\b/g))];
assert.equal(appFiles.length, 1, 'Expected a single startup App module');
const asset = 'assets/' + appFiles[0];
assert.ok(existsSync(resolve(dist, asset)), asset);
const links = tags.filter(tag => tag.includes('href="/' + asset + '"'));
assert.equal(links.length, 1, 'Expected one startup hint for ' + asset);
assert.match(links[0], /\bcrossorigin\b/);
assert.match(links[0], /rel="modulepreload"/);

const styles = tags.filter(tag => tag.includes('rel="stylesheet"'));
assert.equal(styles.length, 1, 'Expected a single global stylesheet');
const css = styles[0].match(/href="\/(assets\/[^"]+\.css)"/)?.[1];
assert.ok(css, 'Missing global CSS URL');
const rules = readFileSync(resolve(dist, css), 'utf8');
for (const selector of ['.tarhan-main', '.arena-student-countdown', '.arena-student-progress']) {
  assert.ok(rules.includes(selector), 'Missing initial style ' + selector);
}
const app = readFileSync(resolve(dist, asset), 'utf8');
for (const panel of ['Learning', 'Resources', 'AssignmentForm', 'HomeworkPreview']) {
  const name = 'TeacherSchool' + panel + '-';
  assert.ok(app.includes(name), 'Expected a separate teacher module for ' + panel);
  assert.ok(!html.includes(name), 'Teacher subview should not be preloaded: ' + panel);
}
console.log('App preload and combined portal styles verified.');
