import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';

const npmCli = process.env.npm_execpath;

if (!npmCli) {
  throw new Error('Run this script through `npm run test:e2e`.');
}

const env = {
  ...process.env,
  VITE_DATA_STORE_PROVIDER: 'LOCAL_STORAGE',
  PLAYWRIGHT_OUTPUT_DIR: 'test-results-e2e',
  ...(process.env.CI ? {
    PLAYWRIGHT_BASE_URL: 'http://127.0.0.1:4194',
    PLAYWRIGHT_JSON_OUTPUT_FILE: resolve('test-results-e2e/results.json'),
  } : {}),
};

function run(command, args) {
  const result = spawnSync(command, args, {env, stdio: 'inherit'});

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

run(process.execPath, [npmCli, 'run', 'build']);
run(process.execPath, [
  resolve('node_modules', '@playwright', 'test', 'cli.js'),
  'test',
  ...(process.env.CI ? ['--reporter=list,json','--forbid-only'] : []),
]);
