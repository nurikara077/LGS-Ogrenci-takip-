import React, { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { getQuickMenuStudents } from '../../utils/quickMenu';
import {
  mergePreAuthQuickMenuDirectory,
  readStoredPreAuthQuickMenuDirectory,
  refreshPreAuthQuickMenuDirectory,
} from '../../utils/preAuthQuickMenu';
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

export function canUseInitialPasswordQuickLogin(user: {mustChangePassword?: boolean}): boolean {
  return user.mustChangePassword === true;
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
];

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess }) => {
  const { login, users, studentProfiles, classes, teacherStudentRelations } = useApp();
  const [preAuthDirectory, setPreAuthDirectory] = useState(readStoredPreAuthQuickMenuDirectory);
  const [email, setEmail] = useState('nuri.kara@tarhankoleji.k12.tr');
  const [password, setPassword] = useState('12345');
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [activeTabFilter, setActiveTabFilter] = useState<'ALL' | 'ADMIN' | 'TEACHERS' | 'STUDENTS'>('STUDENTS');
  const [quickSearch, setQuickSearch] = useState('');
  const [directoryStatus, setDirectoryStatus] = useState<'LOADING' | 'READY' | 'FAILED'>('LOADING');

  useEffect(() => {
    let isMounted = true;
    void refreshPreAuthQuickMenuDirectory()
      .then((directory) => {
        if (isMounted) {
          setPreAuthDirectory(directory);
          setDirectoryStatus('READY');
        }
      })
      .catch((error: unknown) => {
        if (isMounted) {
          console.error('Quick Menu directory refresh failed.', error);
          setDirectoryStatus('FAILED');
        }
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const quickMenuData = mergePreAuthQuickMenuDirectory(users, studentProfiles, classes, preAuthDirectory);

  // Active accounts for Hızlı Menü
  const activeAdmins = quickMenuData.users.filter((u) => u.role === 'INSTITUTE_ADMIN' && u.isActive !== false);
  const activeTeachers = quickMenuData.users.filter((u) => u.role === 'TEACHER' && u.isActive !== false);
  const activeStudents = getQuickMenuStudents(
    quickMenuData.users,
    quickMenuData.studentProfiles,
    quickMenuData.classes,
    teacherStudentRelations,
  );

  const getStudentInfo = (userId: string) => {
    const profile = quickMenuData.studentProfiles.find((sp) => sp.userId === userId);
    const cls = profile ? quickMenuData.classes.find((c) => c.id === profile.classId) : undefined;
    return {
      studentNumber: profile?.studentNumber || '',
      className: cls?.name || 'Bireysel Özel Ders',
    };
  };

  const filteredQuickAccounts = [
    ...(activeTabFilter === 'ALL' || activeTabFilter === 'ADMIN' ? activeAdmins.map((u) => ({
      user: u,
      roleLabel: 'Kurum Yöneticisi',
      badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
      description: 'Tarhan Koleji Tam Yetkili Yönetici Hesabı',
      icon: Building2,
    })) : []),
    ...(activeTabFilter === 'ALL' || activeTabFilter === 'TEACHERS' ? activeTeachers.map((u) => ({
      user: u,
      roleLabel: 'Öğretmen',
      badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
      description: 'Branş Öğretmeni Hesabı',
      icon: Users,
    })) : []),
    ...(activeTabFilter === 'ALL' || activeTabFilter === 'STUDENTS' ? activeStudents.map((u) => {
      const info = getStudentInfo(u.id);
      return {
        user: u,
        roleLabel: 'Öğrenci',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        description: `${info.className} Sınıfı • No: ${info.studentNumber} • Tarhan Koleji`,
        icon: GraduationCap,
      };
    }) : []),
  ].filter((acc) => {
    if (!quickSearch.trim()) return true;
    const q = quickSearch.toLowerCase().trim();
    return (
      acc.user.fullName.toLowerCase().includes(q) ||
      acc.user.email.toLowerCase().includes(q) ||
      acc.description.toLowerCase().includes(q)
    );
  });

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

  const handleQuickLogin = async (account: (typeof quickMenuData.users)[number]) => {
    setEmail(account.email);
    setErrorMessage('');
    if (account.role !== 'INSTITUTE_ADMIN' && !canUseInitialPasswordQuickLogin(account)) {
      setPassword('');
      setErrorMessage('Bu hesap için güncel şifrenizi girin.');
      return;
    }
    setPassword('12345');
    setIsLoading(true);
    const res = await login(account.email, '12345', account.id);
    setIsLoading(false);
    if (!res.success) {
      setErrorMessage(res.message || 'Geçersiz e-posta adresi veya şifre.');
    } else if (onLoginSuccess) {
      onLoginSuccess();
    }
  };

  return (
    <div className="min-h-[85vh] flex flex-col justify-center items-center py-8 sm:py-10 px-4 sm:px-6 bg-gradient-to-br from-slate-50 via-white to-blue-50/60">
      <div className="max-w-6xl w-full grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-stretch">
        
        {/* Left Column: Form Card */}
        <div className="lg:col-span-5 bg-white/95 p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-xl shadow-slate-200/60 space-y-6">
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

        {/* Right Column: Hızlı Menü & Test Hesapları */}
        <div className="lg:col-span-7 bg-white/95 p-5 sm:p-7 rounded-3xl border border-slate-200 shadow-xl shadow-slate-200/60 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4 gap-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Hızlı Menü & Kullanıcı Seçimi</h2>
                <p className="text-[11px] text-slate-500 mt-0.5">Yetkili hesaplardan hızlıca devam edin</p>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            {/* Filter Tabs */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-medium">
              <button
                type="button"
                onClick={() => setActiveTabFilter('TEACHERS')}
                className={`px-2.5 py-1 rounded-lg transition-colors ${
                  activeTabFilter === 'TEACHERS' ? 'bg-white text-slate-900 shadow-2xs font-semibold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Öğretmenler ({activeTeachers.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTabFilter('STUDENTS')}
                className={`px-2.5 py-1 rounded-lg transition-colors ${
                  activeTabFilter === 'STUDENTS' ? 'bg-white text-slate-900 shadow-2xs font-semibold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Öğrenciler ({activeStudents.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTabFilter('ADMIN')}
                className={`px-2.5 py-1 rounded-lg transition-colors ${
                  activeTabFilter === 'ADMIN' ? 'bg-white text-slate-900 shadow-2xs font-semibold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Yönetici ({activeAdmins.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTabFilter('ALL')}
                className={`px-2.5 py-1 rounded-lg transition-colors ${
                  activeTabFilter === 'ALL' ? 'bg-white text-slate-900 shadow-2xs font-semibold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tümü
              </button>
            </div>

            {/* Quick Search */}
            <div className="relative">
              <input
                type="text"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Kullanıcı ara..."
                className="w-full sm:w-44 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </div>

          <p className="text-xs text-slate-500">
            İlk giriş şifresini kullanan hesaplara tek tıkla erişebilir; şifresi değişen hesaplarda güncel şifreyi girebilirsiniz.
          </p>

          {directoryStatus !== 'READY' && (
            <p role="status" className="text-xs text-slate-500">
              {directoryStatus === 'LOADING'
                ? 'Kullanıcı listesi yükleniyor...'
                : 'Kullanıcı listesi güncellenemedi. E-posta ve şifrenizle giriş yapabilirsiniz.'}
            </p>
          )}
          <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
            {filteredQuickAccounts.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400">
                {directoryStatus === 'LOADING' ? 'Lütfen bekleyiniz...' : directoryStatus === 'FAILED' ? 'Liste şu anda alınamıyor.' : 'Arama kriterine uygun kullanıcı bulunamadı.'}
              </div>
            ) : (
              filteredQuickAccounts.map((acc) => {
                const IconComp = acc.icon;
                return (
                  <button
                    key={acc.user.id}
                    type="button"
                    onClick={() => handleQuickLogin(acc.user)}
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
                            {acc.user.fullName}
                          </span>
                          <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${acc.badgeClass}`}>
                            {acc.roleLabel}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">{acc.description}</p>
                        <p className="text-[10px] text-slate-400 truncate">{acc.user.email}</p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
                  </button>
                );
              })
            )}
          </div>
        </div>

      </div>
    </div>
  );
};
