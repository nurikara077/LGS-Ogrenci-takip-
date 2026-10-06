import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { LogIn, ShieldCheck, Lock, Mail, AlertCircle } from 'lucide-react';

interface LoginViewProps {
  onLoginSuccess?: () => void;
}

export function canUseInitialPasswordQuickLogin(user: {mustChangePassword?: boolean}): boolean {
  return user.mustChangePassword === true;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess }) => {
  const { login } = useApp();
  const [email, setEmail] = useState('nuri.kara@tarhankoleji.k12.tr');
  const [password, setPassword] = useState('12345');
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setIsLoading(true);
    try {
      const res = await login(email.trim(), password);
      if (!res.success) {
        setErrorMessage(res.message || 'Geçersiz e-posta adresi veya şifre.');
      } else if (onLoginSuccess) {
        onLoginSuccess();
      }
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
                src="/images/tarhan-logo.png"
                alt="Özel Tarhan Koleji 1959"
                className="w-16 h-16 sm:w-[4.5rem] sm:h-[4.5rem] object-contain shrink-0"
              />
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-extrabold text-slate-950 tracking-tight leading-tight">BAŞAKŞEHİR TARHAN KOLEJİ</h1>
                <p className="text-xs text-slate-500">Öğrenci Takip Platformu</p>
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
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 block">E-Posta Adresi</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ornek@tarhankoleji.k12.tr"
                  className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-colors"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">Şifre</label>
                <span className="text-[11px] text-slate-400">Varsayılan: 12345</span>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-colors"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 px-4 bg-blue-700 hover:bg-blue-800 active:bg-blue-900 text-white text-xs font-semibold rounded-xl shadow-lg shadow-blue-700/20 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              {isLoading ? 'Giriş Yapılıyor...' : 'Oturum Aç'}
            </button>
          </form>

          {/* Security & Scope info */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 text-[11px] text-slate-600 space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
              <span>Güvenli PBKDF2 Şifreleme</span>
            </div>
            <p className="text-slate-500 leading-relaxed">
              Tüm kullanıcı parolaları 120.000 iterasyonlu PBKDF2-SHA256 ve benzersiz tuzlama (salt) ile korunmaktadır.
            </p>
          </div>
        </div>

      </div>
    </div>
  );
};
