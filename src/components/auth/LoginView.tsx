import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { 
  GraduationCap, 
  LogIn, 
  ShieldCheck, 
  Lock, 
  Mail, 
  AlertCircle,
  Users,
  Building2,
  ArrowRight,
  Sparkles
} from 'lucide-react';

interface LoginViewProps {
  onLoginSuccess?: () => void;
}

const TEST_ACCOUNTS = [
  {
    roleLabel: 'Kurum Yöneticisi',
    name: 'Nuri Kara',
    email: 'nuri.kara@tarhankoleji.k12.tr',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
    description: 'Tarhan Koleji Tam Yönetici Yetkisi',
    icon: Building2,
  },
  {
    roleLabel: 'Branş Öğretmeni',
    name: 'Ahmet Yılmaz',
    email: 'ahmet.yilmaz@tarhankoleji.k12.tr',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    description: 'Matematik Zümresi • 8-A & 8-B',
    icon: Users,
  },
  {
    roleLabel: 'Branş Öğretmeni',
    name: 'Ayşe Demir',
    email: 'ayse.demir@tarhankoleji.k12.tr',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    description: 'Fen Bilimleri Zümresi • 8-A',
    icon: Users,
  },
  {
    roleLabel: 'LGS Öğrencisi',
    name: 'Mehmet Demir',
    email: 'mehmet.ogrenci@okul.k12.tr',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    description: '8-A Sınıfı • No: 104',
    icon: GraduationCap,
  },
  {
    roleLabel: 'LGS Öğrencisi',
    name: 'Zeynep Çelik',
    email: 'zeynep.ogrenci@okul.k12.tr',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    description: '8-A Sınıfı • No: 108',
    icon: GraduationCap,
  },
];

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

    setTimeout(async () => {
      const res = await login(email.trim(), password);
      setIsLoading(false);
      if (!res.success) {
        setErrorMessage(res.message || 'Geçersiz e-posta adresi veya şifre.');
      } else if (onLoginSuccess) {
        onLoginSuccess();
      }
    }, 250);
  };

  const handleQuickLogin = async (accountEmail: string) => {
    setEmail(accountEmail);
    setPassword('12345');
    setErrorMessage('');
    setIsLoading(true);
    const res = await login(accountEmail, '12345');
    setIsLoading(false);
    if (!res.success) {
      setErrorMessage(res.message || 'Geçersiz e-posta adresi veya şifre.');
    } else if (onLoginSuccess) {
      onLoginSuccess();
    }
  };

  return (
    <div className="min-h-[85vh] flex flex-col justify-center items-center py-10 px-4 sm:px-6">
      <div className="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        
        {/* Left Column: Form Card */}
        <div className="lg:col-span-6 bg-white p-7 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-6">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
                <GraduationCap className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900 tracking-tight">Giriş Yap</h1>
                <p className="text-xs text-slate-500">Öğrenci Takip Platformu</p>
              </div>
            </div>
            <p className="text-sm text-slate-600 pt-1">
              Platforma erişmek için e-posta ve şifrenizle giriş yapın veya yandaki test hesaplarını seçin.
            </p>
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
              className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              {isLoading ? 'Giriş Yapılıyor...' : 'Oturum Aç'}
            </button>
          </form>

          {/* Security & Scope info */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 text-[11px] text-slate-600 space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
              <span>Yetkilendirme ve Rol İzolasyonu</span>
            </div>
            <p className="text-slate-500 leading-relaxed">
              Öğretmenler yalnızca yetkili oldukları öğrencileri ve kendi atadıkları görevleri yönetebilir. 
              Öğrenciler yalnızca kendi çalışma kayıtlarını görebilir ve düzenleyebilir.
            </p>
          </div>
        </div>

        {/* Right Column: Test Accounts */}
        <div className="lg:col-span-6 bg-white p-7 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <h2 className="text-sm font-bold text-slate-900">Hızlı Test Hesapları</h2>
            </div>
            <span className="text-[11px] text-slate-400">Şifre: 12345</span>
          </div>
          <p className="text-xs text-slate-500">
            Rol bazlı işlevleri doğrudan test etmek için aşağıdaki hesaplardan birine tıklayarak hemen oturum açabilirsiniz:
          </p>

          <div className="space-y-2.5 pt-1">
            {TEST_ACCOUNTS.map((acc) => {
              const IconComp = acc.icon;
              return (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => handleQuickLogin(acc.email)}
                  disabled={isLoading}
                  className="w-full text-left p-3 rounded-xl border border-slate-200 hover:border-blue-400 hover:bg-blue-50/40 transition-all flex items-center justify-between group cursor-pointer disabled:opacity-50"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 group-hover:bg-blue-100 text-slate-600 group-hover:text-blue-600 flex items-center justify-center shrink-0 transition-colors">
                      <IconComp className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-900 group-hover:text-blue-700 truncate">
                          {acc.name}
                        </span>
                        <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${acc.badgeClass}`}>
                          {acc.roleLabel}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">{acc.description}</p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
                </button>
              );
            })}
          </div>
        </div>

      </div>
    </div>
  );
};

