import {expect, it} from 'vitest';
import {previewTeacherPasswordReset,executeTeacherPasswordReset} from './supabaseTeacherPasswordReset.js';

it('rejects retired teacher reset requests before any account access', async () => {
  await expect(previewTeacherPasswordReset('admin','t')).rejects.toMatchObject({statusCode:403});
  await expect(executeTeacherPasswordReset('admin','t','legacy','old-plan')).rejects.toMatchObject({statusCode:403});
});
