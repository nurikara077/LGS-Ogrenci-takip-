import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { getQuickMenuStudents } from '../../utils/quickMenu';
import { 
  Sparkles, 
  X, 
  Search, 
  Check, 
  Building2, 
  GraduationCap, 
  ArrowRight,
  ShieldCheck
} from 'lucide-react';

interface QuickSwitchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const QuickSwitchModal: React.FC<QuickSwitchModalProps> = ({ isOpen, onClose }) => {
  const { users, currentUser, login, studentProfiles, classes } = useApp();
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState<'STUDENTS' | 'ADMIN' | 'ALL'>('STUDENTS');

  const [targetUserId, setTargetUserId] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  if (!isOpen) return null;

  const activeAdmins = users.filter((u) => u.role === 'INSTITUTE_ADMIN' && u.isActive !== false);
  const activeStudents = getQuickMenuStudents(users, studentProfiles, classes);

  const getStudentInfo = (userId: string) => {
    const profile = studentProfiles.find((sp) => sp.userId === userId);
    const cls = profile ? classes.find((c) => c.id === profile.classId) : undefined;
    return {
      studentNumber: profile?.studentNumber || '',
      className: cls?.name || 'Bireysel Özel Ders',
    };
  };

  const accounts = [
    ...(activeTab === 'ALL' || activeTab === 'ADMIN' ? activeAdmins.map((u) => ({
      user: u,
      roleLabel: 'Kurum Yöneticisi',
      badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
      description: 'Tarhan Koleji Tam Yetkili Yönetici',
      icon: Building2,
    })) : []),
    ...(activeTab === 'ALL' || activeTab === 'STUDENTS' ? activeStudents.map((u) => {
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
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase().trim();
    return (
      acc.user.fullName.toLowerCase().includes(q) ||
      acc.user.email.toLowerCase().includes(q) ||
      acc.description.toLowerCase().includes(q)
    );
  });

  const handleSelect = (userId: string) => {
    if (userId === currentUser.id) { onClose(); return; }
    setTargetUserId(userId); setPassword(''); setLoginError('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white w-full max-w-xl rounded-2xl shadow-xl border border-slate-200 overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-600 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Hızlı Menü • Kullanıcı Değiştir</h2>
              <p className="text-xs text-slate-500">
                Hesap seçip şifresiyle güvenli giriş yapın
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            aria-label="Kapat"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter and Search */}
        <div className="p-4 border-b border-slate-100 space-y-3 bg-white">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-medium">
              <button
                type="button"
                onClick={() => setActiveTab('STUDENTS')}
                className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                  activeTab === 'STUDENTS' ? 'bg-white text-slate-900 shadow-2xs font-semibold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Öğrenciler ({activeStudents.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ADMIN')}
                className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                  activeTab === 'ADMIN' ? 'bg-white text-slate-900 shadow-2xs font-semibold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Yönetici ({activeAdmins.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ALL')}
                className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                  activeTab === 'ALL' ? 'bg-white text-slate-900 shadow-2xs font-semibold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tümü
              </button>
            </div>
            <span className="text-[11px] text-slate-500 hidden sm:inline">
              Aktif: <strong className="text-slate-800">{currentUser.fullName}</strong>
            </span>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Öğrenci adı veya numarası ile ara..."
              className="w-full pl-9 pr-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>
        </div>

        {/* List of Accounts */}
        <div className="p-4 space-y-2 overflow-y-auto flex-1 max-h-[50vh]">
          {accounts.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-400">
              Arama kriterinize uygun öğrenci bulunamadı.
            </div>
          ) : (
            accounts.map((acc) => {
              const IconComp = acc.icon;
              const isCurrent = acc.user.id === currentUser.id;
              return (
                <button
                  key={acc.user.id}
                  type="button"
                  onClick={() => handleSelect(acc.user.id)}
                  className={`w-full text-left p-3 rounded-xl border transition-all flex items-center justify-between group cursor-pointer ${
                    isCurrent
                      ? 'bg-blue-50/70 border-blue-300 ring-1 ring-blue-300'
                      : 'bg-white border-slate-200 hover:border-blue-300 hover:bg-blue-50/30'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                      isCurrent ? 'bg-blue-600 text-white' : 'bg-slate-100 group-hover:bg-blue-100 text-slate-600 group-hover:text-blue-600'
                    }`}>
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
                        {isCurrent && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-100 text-blue-700">
                            Aktif Oturum
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">{acc.description}</p>
                      <p className="text-[10px] text-slate-400 truncate">{acc.user.email}</p>
                    </div>
                  </div>

                  <div className="shrink-0 ml-2">
                    {isCurrent ? (
                      <Check className="w-4 h-4 text-blue-600" />
                    ) : (
                      <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all" />
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {targetUserId && <form className="p-4 border-t space-y-3" onSubmit={async (event) => {
          event.preventDefault(); if (isLoggingIn) return;
          const target = users.find((user) => user.id === targetUserId); if (!target) return;
          setIsLoggingIn(true); setLoginError('');
          try {
            const result = await login(target.email, password, target.id);
            if (result.success) { setPassword(''); setTargetUserId(''); onClose(); }
            else setLoginError(result.message || 'Giriş yapılamadı.');
          } catch { setLoginError('Giriş yapılamadı.'); }
          finally { setIsLoggingIn(false); }
        }}>
          <p>{users.find((user) => user.id === targetUserId)?.fullName} hesabına giriş</p>
          <input aria-label="Seçilen hesabın şifresi" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="border rounded-xl p-2 w-full" />
          {loginError && <p role="alert">{loginError}</p>}
          <button disabled={isLoggingIn} className="bg-blue-600 text-white rounded-xl px-4 py-2">{isLoggingIn ? 'Giriş yapılıyor...' : 'Seçilen Hesaba Giriş Yap'}</button>
        </form>}
        {/* Footer info */}
        <div className="p-3 bg-slate-50 border-t border-slate-100 text-center text-[11px] text-slate-500 flex items-center justify-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
          <span>Kurum öğrencileri PBKDF2 şifreleme ile korunur.</span>
        </div>
      </div>
    </div>
  );
};
