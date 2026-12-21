import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { LogIn, Lock, Mail, AlertCircle, Eye, EyeOff } from 'lucide-react';

interface LoginViewProps {
  onLoginSuccess?: () => void;
}

export function canUseInitialPasswordQuickLogin(user: {mustChangePassword?: boolean}): boolean {
  return user.mustChangePassword === true;
}

export function getLoginValidationMessage(email: string, password: string): string | undefined {
  const normalizedEmail = email.trim();
  if (!normalizedEmail) return 'Lütfen e-posta adresinizi girin.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) return 'Geçerli bir e-posta adresi girin.';
  if (!password) return 'Lütfen şifrenizi girin.';
  return undefined;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess }) => {
  const { login, loginNotice } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    const validationMessage = getLoginValidationMessage(email, password);
    if (validationMessage) {
      setErrorMessage(validationMessage);
      return;
    }
    setIsLoading(true);
    try {
      const res = await login(email.trim(), password, undefined, rememberMe);
      if (!res.success) {
        setErrorMessage(res.message || 'Geçersiz e-posta adresi veya şifre.');
      } else {
        setEmail('');
        setPassword('');
        setRememberMe(false);
        setShowPassword(false);
        onLoginSuccess?.();
      }
    } catch {
      setErrorMessage('Giriş sırasında bir hata oluştu. Lütfen tekrar deneyin.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[85vh] flex flex-col justify-center items-center py-8 sm:py-10 px-4 sm:px-6 bg-gradient-to-br from-slate-50 via-white to-blue-50/60">
      <div className="max-w-lg w-full">
        
        {/* Left Column: Form Card */}
        <div className="bg-white/95 p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-xl shadow-slate-200/60 space-y-6">
          <div className="space-y-5">
            <div className="flex items-center gap-3.5">
              <img
                src="/images/tarhan-logo-384.webp"
                alt="Özel Tarhan Koleji 1959"
                className="w-16 h-16 sm:w-[4.5rem] sm:h-[4.5rem] object-contain shrink-0"
              />
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-extrabold text-slate-950 tracking-tight leading-tight">BAŞAKŞEHİR TARHAN KOLEJİ</h1>
                <p className="text-xs text-slate-500">Tarhan360 · Akademik takip platformu</p>
              </div>
            </div>
            <div>
              <h2 className="text-2xl font-bold text-slate-950 tracking-tight">Giriş Yap</h2>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                Platforma erişmek için e-posta ve şifrenizle giriş yapın.
              </p>
            </div>
          </div>

          {errorMessage && (
            <div role="alert" className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span className="min-w-0 break-words">{errorMessage}</span>
            </div>
          )}
          {loginNotice && (
            <div role="status" className="min-w-0 break-words p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
              Oturumunuz sona erdi. Lütfen tekrar giriş yapın.
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate autoComplete="off" className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="text-xs font-semibold text-slate-700 block">E-Posta Adresi</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  id="login-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ornek@tarhankoleji.k12.tr"
                  autoComplete="off"
                  className="w-full min-w-0 pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-colors"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="text-xs font-semibold text-slate-700">Şifre</label>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="off"
                  className="w-full min-w-0 pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-colors"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                  onClick={() => setShowPassword((visible) => !visible)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  id="login-remember-me"
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  disabled={isLoading}
                  aria-describedby="login-remember-help"
                  className="h-4 w-4 rounded border-slate-300 accent-blue-600"
                />
                Beni hatırla
              </label>
              <p id="login-remember-help" className="text-xs text-slate-500">Bu cihazda 30 gün boyunca oturumunuz açık kalır. Ortak cihazlarda seçmeyin.</p>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="tarhan-button tarhan-button-primary w-full py-3 px-4 text-xs shadow-lg shadow-slate-900/10 transition-colors flex items-center justify-center disabled:opacity-50"
            >
              <LogIn className="w-4 h-4" />
              {isLoading ? 'Giriş Yapılıyor...' : 'Oturum Aç'}
            </button>
          </form>

        </div>

      </div>
    </div>
  );
};
