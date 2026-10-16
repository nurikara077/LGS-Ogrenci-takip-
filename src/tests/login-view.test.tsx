import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';

const state = vi.hoisted(() => ({value: {} as Record<string, unknown>}));
vi.mock('../context/AppContext', () => ({useApp: () => state.value}));

import {LoginView} from '../components/auth/LoginView';

describe('login view', () => {
  it('starts with an empty password and shows a role-neutral portal label', () => {
    state.value = {login: vi.fn()};

    const html = renderToStaticMarkup(<LoginView />);

    expect(html).toContain('Tarhan360 · Akademik takip platformu');
    expect(html).not.toContain('Öğrenci Portalı');
    expect(html).not.toContain('12345');
    expect(html).not.toContain('PBKDF2');
  });
});
