export function testHomeworkEnabled(environment: NodeJS.ProcessEnv = process.env): boolean {
  return environment.TEST_HOMEWORK_ENABLED === 'true';
}

export function testHomeworkSchemaReady(environment: NodeJS.ProcessEnv = process.env): boolean {
  return testHomeworkEnabled(environment) || environment.TEST_HOMEWORK_SCHEMA_READY === 'true';
}

export function legacyHomeworkSubmitEnabled(environment: NodeJS.ProcessEnv = process.env): boolean {
  return testHomeworkEnabled(environment) && environment.TEST_HOMEWORK_LEGACY_SUBMIT_ENABLED === 'true';
}
