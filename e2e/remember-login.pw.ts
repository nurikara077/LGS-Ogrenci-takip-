import {expect, test} from '@playwright/test';

for (const viewport of [{width: 1440, height: 900}, {width: 390, height: 844}]) {
  test(`Beni hatırla tercihi giriş isteğine aktarılır (${viewport.width})`, async ({page}) => {
    await page.setViewportSize(viewport);
    const attempts: Array<Record<string, unknown>> = [];
    await page.route('**/api/auth', async (route) => {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      if (!body.action || body.action === 'login') attempts.push(body);
      await route.fulfill({status: 401, json: {success: false, error: 'Test giriş yanıtı'}});
    });
    await page.goto('/');
    const remember = page.getByRole('checkbox', {name: 'Beni hatırla'});
    await expect(remember).not.toBeChecked();
    await page.getByLabel('E-Posta Adresi', {exact: true}).fill('ogrenci@example.test');
    await page.getByLabel('Şifre', {exact: true}).fill('test-password');
    await remember.check();
    await page.getByRole('button', {name: 'Oturum Aç', exact: true}).click();
    await expect.poll(() => attempts.length).toBe(1);
    expect(attempts[0]).toMatchObject({email: 'ogrenci@example.test', rememberMe: true});
    await expect(page.getByRole('alert')).toContainText('Test giriş yanıtı');
    await remember.uncheck();
    await page.getByRole('button', {name: 'Oturum Aç', exact: true}).click();
    await expect.poll(() => attempts.length).toBe(2);
    expect(attempts[1].rememberMe).toBe(false);
    const storage = await page.evaluate(() => JSON.stringify({...localStorage, ...sessionStorage}));
    expect(storage).not.toContain('test-password');
  });
}
