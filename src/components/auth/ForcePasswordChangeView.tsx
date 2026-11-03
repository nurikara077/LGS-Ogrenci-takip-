import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { KeyRound, ShieldAlert, Check, Eye, EyeOff, LogOut, ArrowRight } from 'lucide-react';

export const ForcePasswordChangeView: React.FC = () => {
  const { currentUser, changePassword, logout } = useApp();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const trimmedNew = newPassword.trim();
    const trimmedConfirm = confirmPassword.trim();
    const trimmedCurrent = currentPassword;

    if (!trimmedCurrent) {
      setError('Lütfen mevcut başlangıç şifrenizi girin.');
      return;
    }

    if (!trimmedNew) {
      setError('Lütfen yeni bir şifre belirleyin.');
      return;
    }

    if (trimmedNew.length < 5) {
      setError('Yeni şifreniz en az 5 karakter olmalıdır.');
      return;
    }

    if (trimmedNew === trimmedCurrent) {
      setError('Yeni şifreniz mevcut şifrenizden farklı olmalıdır.');
      return;
    }

    if (trimmedNew !== trimmedConfirm) {
      setError('Girdiğiniz şifreler birbiriyle eşleşmiyor. Lütfen kontrol edin.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await changePassword(trimmedNew, trimmedCurrent);
      if (!result.success) {
        setError(result.message || 'Şifre güncellenirken bir hata oluştu.');
      } else {
        setSuccess('Şifreniz başarıyla güncellendi! Yönlendiriliyorsunuz...');
      }
    } catch {
      setError('Şifre değiştirme servisine ulaşılamadı. Lütfen tekrar deneyin.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full overflow-x-hidden bg-slate-100 flex items-center justify-center p-4 selection:bg-blue-100 selection:text-blue-900 font-sans">
      <div className="w-full min-w-0 max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl p-5 sm:p-8 space-y-6 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 bg-amber-50 rounded-2xl border border-amber-200 text-amber-600 mb-2">
            <KeyRound className="w-7 h-7" />
          </div>
          <h1 className="break-words text-2xl font-bold text-slate-900 tracking-tight">Parola Değişikliği Gerekli</h1>
          <p className="break-words text-xs text-slate-500 leading-relaxed max-w-xs mx-auto">
            Sayın <strong className="text-slate-800">{currentUser?.fullName}</strong>, hesabınızın güvenliği için mevcut parolanızı farklı bir parolayla değiştirmeniz gerekmektedir.
          </p>
          <div className="inline-block max-w-full break-all px-3 py-1 bg-slate-100 rounded-full text-[11px] font-medium text-slate-600 border border-slate-200">
            {currentUser?.email}
          </div>
        </div>

        {/* Error Alert */}
        {error && (
          <div role="alert" className="bg-rose-50 border border-rose-200 text-rose-700 text-xs px-4 py-3 rounded-xl flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="min-w-0 break-words leading-snug">{error}</div>
          </div>
        )}

        {/* Success Alert */}
        {success && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-3 rounded-xl flex items-center gap-2.5">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <div className="font-semibold">{success}</div>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="current-password" className="block text-xs font-semibold text-slate-700 mb-1.5">Mevcut Şifre</label>
            <input
              id="current-password"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              className="w-full min-w-0 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent transition-all"
            />
          </div>
          <div>
            <label htmlFor="new-password" className="block text-xs font-semibold text-slate-700 mb-1.5">Yeni Şifre</label>
            <div className="relative">
              <input
                id="new-password"
                type={showNewPassword ? 'text' : 'password'}
                required
                minLength={5}
                placeholder="En az 5 karakterli yeni şifreniz"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                className="w-full min-w-0 pl-3.5 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent transition-all"
              />
              <button
                type="button"
                aria-label={showNewPassword ? 'Yeni şifreyi gizle' : 'Yeni şifreyi göster'}
                onClick={() => setShowNewPassword((visible) => !visible)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded"
              >
                {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">En az 5 karakter içermelidir.</p>
          </div>

          <div>
            <label htmlFor="confirm-password" className="block text-xs font-semibold text-slate-700 mb-1.5">Yeni Şifre (Tekrar)</label>
            <div className="relative">
              <input
                id="confirm-password"
                type={showConfirmPassword ? 'text' : 'password'}
                required
                minLength={5}
                placeholder="Yeni şifrenizi tekrar girin"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                className="w-full min-w-0 pl-3.5 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent transition-all"
              />
              <button
                type="button"
                aria-label={showConfirmPassword ? 'Tekrar şifreyi gizle' : 'Tekrar şifreyi göster'}
                onClick={() => setShowConfirmPassword((visible) => !visible)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded"
              >
                {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-semibold text-sm rounded-xl shadow-xs flex items-center justify-center gap-2 transition-all mt-2"
          >
            {isSubmitting ? (
              <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <span>Şifremi Güncelle ve Panele Geç</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Footer: Logout */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <span>Bu ekran zorunludur.</span>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 text-slate-600 hover:text-rose-600 font-medium transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Farklı hesapla giriş yap</span>
          </button>
        </div>
      </div>
    </div>
  );
};
