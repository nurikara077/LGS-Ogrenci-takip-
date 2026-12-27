import {expect,test} from '@playwright/test';
import {randomUUID} from 'node:crypto';

for (const remember of [false,true]) {
  test('Zorunlu ilk giriş ve çıkış sonrası boş form · hatırla=' + remember, async ({page}) => {
    test.skip(process.env.VITE_DATA_STORE_PROVIDER !== 'SUPABASE', 'Requires the Supabase-provider build.');
    const temporary = randomUUID(), chosen = randomUUID();
    const user = {id:'synthetic-136',email:'pupil@example.invalid',role:'STUDENT',fullName:'Test Student',
      organizationId:'org-136',isActive:true,createdAt:'2026-01-01T00:00:00Z',mustChangePassword:true};
    let active = false, changes = 0, logouts = 0;
    await page.route('**/api/data', route => route.fulfill({status:403,json:{success:false}}));
    await page.route('**/api/auth', async route => {
      const body = route.request().postDataJSON();
      if (body.action === 'logout') {
        active = false;
        logouts++;
        return route.fulfill({json:{success:true}});
      }
      if (body.action === 'change-password') {
        expect(active && body.currentPassword === temporary && body.newPassword === chosen).toBe(true);
        user.mustChangePassword = false;
        changes++;
      } else if (body.action !== 'restore-session') {
        expect(body.email === user.email && body.password === temporary && body.rememberMe === remember).toBe(true);
        active = true;
      }
      return active ? route.fulfill({json:{success:true,user,studentSchoolPortalPreview:true}})
        : route.fulfill({status:401,json:{success:false}});
    });
    await page.goto('/');
    const email = page.locator('#login-email'), password = page.locator('#login-password');
    const checkbox = page.locator('#login-remember-me');
    const login = async () => {
      await email.fill(user.email);
      await password.fill(temporary);
      await checkbox.setChecked(remember);
      await page.getByRole('button',{name:'Oturum Aç',exact:true}).click();
      await expect(page.locator('#temporary-password')).toBeVisible();
    };
    const empty = async () => {
      await expect(email).toHaveValue('');
      await expect(password).toHaveValue('');
      await expect(checkbox).not.toBeChecked();
      const stored = await page.evaluate(()=>JSON.stringify({...localStorage,...sessionStorage}));
      expect(stored.includes(temporary) || stored.includes(chosen)).toBe(false);
    };
    await login();
    await page.getByText('Farklı hesapla giriş yap').click();
    await empty();
    await login();
    await page.locator('#temporary-password').fill(temporary);
    await page.locator('#new-password').fill(chosen);
    await page.locator('#confirm-password').fill(temporary);
    const submit = page.getByRole('button',{name:'Şifremi Güncelle ve Panele Geç'});
    await submit.click();
    await expect(page.getByText(/eşleşmiyor/)).toBeVisible();
    expect(changes).toBe(0);
    await page.locator('#confirm-password').fill(chosen);
    await submit.click();
    await expect(page.locator('#temporary-password')).toHaveCount(0);
    expect(changes).toBe(1);
    await page.getByRole('button',{name:'Çıkış',exact:true}).click();
    await empty();
    await page.reload();
    await empty();
    expect(logouts).toBe(2);
  });
}
