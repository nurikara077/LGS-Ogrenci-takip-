import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {
  runStagingSupabasePreflight,
  type StagingPreflightStatus,
} from './staging-supabase-preflight.js';

const STAGING_VERCEL_PROJECT_ID = 'prj_AcaZNUogGu4WCmt7aP1fQDcXObpV';

function runApplicationBuild(): number {
  const result = spawnSync(
    process.platform === 'win32' ? 'npm.cmd' : 'npm',
    ['run', 'build'],
    {stdio: 'inherit', shell: process.platform === 'win32'},
  );

  return result.error || result.status === null ? 1 : result.status;
}

export async function runStagingPreviewBuild(
  environment: NodeJS.ProcessEnv = process.env,
  request: typeof fetch = globalThis.fetch,
  build: () => number = runApplicationBuild,
): Promise<StagingPreflightStatus> {
  if (environment.VERCEL !== '1') {
    return 'BLOCKED_VERCEL_CONTEXT';
  }
  if (environment.VERCEL_PROJECT_ID?.trim() !== STAGING_VERCEL_PROJECT_ID) {
    return 'BLOCKED_PROJECT_ID';
  }

  const vercelEnvironment = environment.VERCEL_ENV?.trim();
  const targetEnvironment = environment.VERCEL_TARGET_ENV?.trim();

  if (vercelEnvironment === 'preview' && targetEnvironment === 'preview') {
    const preflight = await runStagingSupabasePreflight(environment, request);
    if (preflight !== 'PASS') {
      return preflight;
    }
  } else if (vercelEnvironment !== 'production' || targetEnvironment !== 'production') {
    return 'BLOCKED_PREVIEW_TARGET';
  }

  return build() === 0 ? 'PASS' : 'FAIL_BUILD';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await runStagingPreviewBuild();
  process.stdout.write(`${result}\n`);
  if (result !== 'PASS') {
    process.exitCode = 1;
  }
}
