import { useState } from 'react';
import { Eye, EyeOff, Moon, Store, Sun } from 'lucide-react';
import type { ChromeTheme, SessionUser, StoreSettings, ThemeMode, UserAccount } from '../types/pos';
import { hashPassword } from '../utils/format';

interface LoginScreenProps {
  settings: StoreSettings;
  users: UserAccount[];
  theme: ThemeMode;
  chromeTheme: ChromeTheme;
  onToggleTheme: () => void;
  onLogin: (user: SessionUser) => void;
}

export function LoginScreen({
  settings,
  users,
  theme,
  chromeTheme,
  onToggleTheme,
  onLogin,
}: LoginScreenProps) {
  const isMaroon = chromeTheme === 'maroon-gold';
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const trimmed = username.trim().toLowerCase();
    if (!trimmed || !password) {
      setError('Masukkan username dan password.');
      return;
    }

    setSubmitting(true);
    try {
      const target = users.find((u) => u.username.toLowerCase() === trimmed);
      const hashed = await hashPassword(password);
      if (!target || target.passwordHash !== hashed) {
        setError('Username atau password tidak sesuai.');
        return;
      }
      onLogin({
        id: target.id,
        username: target.username,
        name: target.name,
        role: target.role,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const quickFill = (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
    setError('');
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col lg:flex-row">
      {/* Left Brand / Overview Panel (Desktop) */}
      <div
        className={`hidden lg:flex lg:w-[46%] text-white p-12 flex-col justify-between border-r ${
          isMaroon
            ? 'bg-gradient-to-b from-maroon-800 via-maroon-900 to-maroon-950 border-gold-500/30'
            : 'bg-slate-900 dark:bg-slate-900/90 border-slate-800'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center ${
              isMaroon ? 'bg-gold-500 text-maroon-950' : 'bg-blue-600 text-white'
            }`}
          >
            <Store className="w-5 h-5" />
          </div>
          <span
            className={`text-lg font-bold tracking-tight ${
              isMaroon ? 'text-gold-200' : 'text-white'
            }`}
          >
            {settings.storeName}
          </span>
        </div>

        <div className="max-w-md space-y-6">
          <h1 className="text-4xl font-bold tracking-tight leading-[1.15] [text-wrap:balance]">
            Kasir cepat, stok terkendali, laporan langsung terbaca.
          </h1>
          <p
            className={`text-base leading-relaxed ${
              isMaroon ? 'text-rose-100/80' : 'text-slate-400'
            }`}
          >
            Kelola transaksi harian, dukungan barcode/SKU, multi-pembayaran, cetak struk thermal 58mm/80mm, serta pantau laba kotor secara real-time di perangkat Anda.
          </p>

          <div
            className={`grid grid-cols-2 gap-6 pt-6 border-t ${
              isMaroon ? 'border-gold-500/25' : 'border-slate-800'
            }`}
          >
            <div>
              <p
                className={`text-2xl font-bold font-mono tabular-nums ${
                  isMaroon ? 'text-gold-400' : 'text-white'
                }`}
              >
                4 Metode
              </p>
              <p
                className={`text-xs mt-1 ${
                  isMaroon ? 'text-rose-100/70' : 'text-slate-400'
                }`}
              >
                Tunai, QRIS, Transfer & Kartu
              </p>
            </div>
            <div>
              <p
                className={`text-2xl font-bold font-mono tabular-nums ${
                  isMaroon ? 'text-gold-400' : 'text-white'
                }`}
              >
                58 / 80mm
              </p>
              <p
                className={`text-xs mt-1 ${
                  isMaroon ? 'text-rose-100/70' : 'text-slate-400'
                }`}
              >
                Format struk thermal & A4
              </p>
            </div>
          </div>
        </div>

        <div
          className={`space-y-1 text-xs ${
            isMaroon ? 'text-rose-100/70' : 'text-slate-500'
          }`}
        >
          <div>
            {settings.storeAddress}
            {settings.storePhone ? ` · ${settings.storePhone}` : ''}
          </div>
          <div>
            Powered By{' '}
            <a
              href="https://mesindigital.web.id"
              target="_blank"
              rel="noopener noreferrer"
              className={`underline underline-offset-2 transition-colors ${
                isMaroon
                  ? 'text-gold-400 hover:text-gold-300 font-medium'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Radena Digital (mesindigital.web.id)
            </a>{' '}
            | Your Alternative Digital Solutions
          </div>
        </div>
      </div>

      {/* Right Login Form */}
      <div className="flex-1 flex flex-col p-6 sm:p-10">
        <div className="flex items-center justify-between lg:justify-end">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                isMaroon ? 'bg-maroon-800 text-gold-400' : 'bg-blue-600 text-white'
              }`}
            >
              <Store className="w-4 h-4" />
            </div>
            <span className="text-base font-bold text-slate-900 dark:text-slate-100">
              {settings.storeName}
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            {theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
          </button>
        </div>

        <div className="flex-1 flex items-center justify-center py-10">
          <div className="w-full max-w-sm space-y-6">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Masuk ke Kasir
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5">
                Gunakan akun Admin atau Kasir untuk memulai shift.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-username"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Username
                </label>
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Contoh: admin atau kasir"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 rounded-xl px-3.5 py-2.5">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
              >
                {submitting ? 'Memeriksa...' : 'Masuk'}
              </button>
            </form>

            <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Isi cepat akun bawaan:
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => quickFill('admin', 'admin123')}
                  className="px-3 py-2.5 rounded-xl text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 transition-colors"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">Admin</div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                    admin / admin123
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => quickFill('kasir', 'kasir123')}
                  className="px-3 py-2.5 rounded-xl text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 transition-colors"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">Kasir</div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                    kasir / kasir123
                  </div>
                </button>
              </div>
              <p className="text-[11px] text-slate-400 dark:text-slate-500">
                Data tersimpan lokal di browser ini. Anda dapat mengubah password di menu Pengaturan.
              </p>
            </div>
          </div>
        </div>

        <p className="text-center text-[11px] text-slate-400 dark:text-slate-500 pt-4 lg:hidden">
          Powered By{' '}
          <a
            href="https://mesindigital.web.id"
            target="_blank"
            rel="noopener noreferrer"
            className="text-slate-600 dark:text-slate-300 hover:underline underline-offset-2"
          >
            Radena Digital (mesindigital.web.id)
          </a>{' '}
          | Your Alternative Digital Solutions
        </p>
      </div>
    </div>
  );
}
