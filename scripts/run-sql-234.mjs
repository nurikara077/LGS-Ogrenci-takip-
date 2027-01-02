// Only audited in-memory fixtures belong here. Never execute arbitrary .sql files.
import {spawnSync} from 'node:child_process';
import {appendFileSync} from 'node:fs';

const fixtures = [
  'class-decisions-195', 'exam-reconciliation-196', 'exam-sitting-198',
  'exam-import-200', 'admin-class-detail-202', 'student-retry-214', 'assignment-retry-215',
];
const failed = [], skipped = [];
for (const name of fixtures) {
  const result = spawnSync(process.execPath, ['tests/sql/' + name + '.cjs'], {
    stdio: 'inherit', timeout: 120_000,
  });
  if (result.error) console.error(result.error.message);
  if (result.status === 77) skipped.push(name);
  else if (result.error || result.status !== 0) failed.push(name);
  console.log(name, result.status === 0 ? 'PASS' : result.status === 77 ? 'SKIP' : 'FAIL');
}
const passed = fixtures.length - failed.length - skipped.length;
const summary = [
  '## Bellek içi SQL kontrolleri',
  '- Geçti ' + passed,
  '- Atlandı ' + skipped.length + ' ' + skipped.join(', '),
  '- Başarısız ' + failed.length + ' ' + failed.join(', '),
].join('\n') + '\n';
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
if (failed.length || !passed) process.exitCode = 1;
