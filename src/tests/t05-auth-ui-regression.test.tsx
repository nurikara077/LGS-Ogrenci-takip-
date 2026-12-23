import React from 'react';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';

const state = vi.hoisted(() => ({value: {} as Record<string, unknown>}));
vi.mock('../context/AppContext', () => ({useApp: () => state.value}));

import {getLoginValidationMessage, LoginView} from '../components/auth/LoginView';
import {ForcePasswordChangeView} from '../components/auth/ForcePasswordChangeView';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');
const appSource = read('src/App.tsx');
const contextSource = read('src/context/AppContext.tsx');
const loginSource = read('src/components/auth/LoginView.tsx');
const passwordChangeSource = read('src/components/auth/ForcePasswordChangeView.tsx');

describe('T05 authentication UI regressions', () => {
  it('offers an accessible opt-in remembered login without storing a password', () => {
    state.value = {login: vi.fn()};
    const html = renderToStaticMarkup(<LoginView />);
    expect(html).toContain('Beni hatırla');
    expect(html).toMatch(/<input[^>]*id="login-remember-me"[^>]*type="checkbox"/);
    expect(html).toContain('aria-describedby="login-remember-help"');
    expect(html.match(/<input[^>]*id="login-remember-me"[^>]*>/)?.[0]).not.toContain('checked');
    expect(html).toContain('30 gün');
    expect(loginSource).not.toContain('localStorage');
    expect(loginSource).not.toContain('sessionStorage');
    expect(html).toMatch(/<form[^>]*autocomplete="off"/i);
    expect(html.match(/<input[^>]*id="login-email"[^>]*>/)?.[0]).toContain('autoComplete="off"');
    expect(html.match(/<input[^>]*id="login-password"[^>]*>/)?.[0]).toContain('autoComplete="off"');
  });

  it('connects visible login labels to their inputs and keeps a shared role-neutral login', () => {
    state.value = {login: vi.fn()};
    const html = renderToStaticMarkup(<LoginView />);

    expect(html).toMatch(/<label[^>]*for="login-email"[^>]*>E-Posta Adresi<\/label>/);
    expect(html).toMatch(/<input[^>]*id="login-email"/);
    expect(html).toMatch(/<label[^>]*for="login-password"[^>]*>Şifre<\/label>/);
    expect(html).toMatch(/<input[^>]*id="login-password"/);
    expect(appSource.match(/<LoginView\s*\/>/g)).toHaveLength(1);
    expect(html).toContain('Tarhan360 · Akademik takip platformu');
  });

  it('provides an accessible login password toggle that changes the input type', () => {
    expect(loginSource).toContain("const [showPassword, setShowPassword] = useState(false)");
    expect(loginSource).toContain("type={showPassword ? 'text' : 'password'}");
    expect(loginSource).toMatch(/type="button"[\s\S]*?aria-label=\{showPassword \?/);
    expect(loginSource).toContain('setShowPassword((visible) => !visible)');
  });

  it('announces login failures and provides specific Turkish validation for empty and invalid fields', () => {
    state.value = {login: vi.fn()};
    const html = renderToStaticMarkup(<LoginView />);

    expect(loginSource).toContain('role="alert"');
    expect(loginSource).toContain('Lütfen e-posta adresinizi girin.');
    expect(loginSource).toContain('Geçerli bir e-posta adresi girin.');
    expect(loginSource).toContain('Lütfen şifrenizi girin.');
    expect(html).toMatch(/noValidate=/i);
    expect(getLoginValidationMessage('', '')).toBe('Lütfen e-posta adresinizi girin.');
    expect(getLoginValidationMessage('ogrenci@', 'secret')).toBe('Geçerli bir e-posta adresi girin.');
    expect(getLoginValidationMessage('ogrenci@example.test', '')).toBe('Lütfen şifrenizi girin.');
    expect(getLoginValidationMessage(' ogrenci@example.test ', 'secret')).toBeUndefined();
  });

  it('shows an expired-session notice only for a confirmed expired restore session', () => {
    expect(contextSource).toContain("payload.error === 'Oturum süresi dolmuş.'");
    expect(contextSource).toContain('hadStoredSession');
    expect(contextSource).toContain('setLoginNotice(expiredSession ?');
    expect(loginSource).toContain('Oturumunuz sona erdi. Lütfen tekrar giriş yapın.');
  });

  it('connects password-change labels and provides independent accessible visibility controls', () => {
    state.value = {
      currentUser: {fullName: 'Test Kullanıcı', email: 'test@example.test'},
      changePassword: vi.fn(),
      logout: vi.fn(),
    };
    const html = renderToStaticMarkup(<ForcePasswordChangeView />);

    expect(html).toMatch(/<label[^>]*for="new-password"[^>]*>Yeni Şifre<\/label>/);
    expect(html).toContain('for="temporary-password"');
    const temporaryField = html.match(/<input[^>]*id="temporary-password"[^>]*>/)?.[0];
    expect(temporaryField).toContain('type="password"');
    expect(temporaryField).toMatch(/autocomplete="current-password"/i);
    expect(temporaryField).toContain('required');
    expect(html).not.toContain('12345');
    expect(html).toMatch(/<input[^>]*id="new-password"/);
    expect(html).toMatch(/<label[^>]*for="confirm-password"[^>]*>Yeni Şifre \(Tekrar\)<\/label>/);
    expect(html).toMatch(/<input[^>]*id="confirm-password"/);
    expect(passwordChangeSource).toContain('showNewPassword');
    expect(passwordChangeSource).toContain('showConfirmPassword');
    expect(passwordChangeSource).toContain('aria-label={showNewPassword ?');
    expect(passwordChangeSource).toContain('aria-label={showConfirmPassword ?');
    expect(passwordChangeSource).toContain('role="alert"');
  });

  it('keeps the password-change card usable without horizontal overflow on narrow screens', () => {
    expect(passwordChangeSource).toContain('min-h-[100dvh]');
    expect(passwordChangeSource).toContain('overflow-x-hidden');
    expect(passwordChangeSource).toContain('w-full min-w-0 max-w-md');
    expect(passwordChangeSource).toContain('p-5 sm:p-8');
    expect(passwordChangeSource).toContain('break-words');
  });
});
