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
]);
