import {appendFileSync, readFileSync} from 'node:fs';

const lines = ['## Tarayıcı kontrolleri'];
try {
  const report = JSON.parse(readFileSync('test-results-e2e/results.json', 'utf8'));
  const skipped = [], failed = [], flaky = [];
  let passed = 0;
  function visit(suite) {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests) {
        const name = spec.file + ' — ' + spec.title;
        if (test.status === 'expected') passed++;
        else if (test.status === 'skipped') {
          const reason = test.annotations?.find(a => a.type === 'skip')?.description;
          skipped.push(name + (reason ? ' (' + reason + ')' : ''));
        } else if (test.status === 'flaky') flaky.push(name);
        else failed.push(name);
      }
    }
    suite.suites?.forEach(visit);
  }
  visit(report);
  lines.push('- Geçti ' + passed);
  for (const [label, items] of [['Atlandı', skipped], ['Başarısız', failed], ['Tekrarda geçti', flaky]]) {
    lines.push('- ' + label + ' ' + items.length, ...items.map(name => '  - ' + name));
  }
  const errors = report.errors?.length ?? 0;
  lines.push('- Çalıştırma hatası ' + errors);
  if (!passed || failed.length || errors) process.exitCode = 1;
} catch {
  lines.push('Playwright raporu yok veya okunamadı. Çalıştırma başarısız.');
  process.exitCode = 1;
}
const summary = lines.join('\n') + '\n';
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
