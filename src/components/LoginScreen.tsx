import { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import {
  Cloud,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Store,
  Sun,
  User,
} from 'lucide-react';
import type { ChromeTheme, StoreSettings, ThemeMode } from '../types/pos';
import { auth, googleProvider } from '../firebase';

interface LoginScreenProps {
  settings: StoreSettings;
  theme: ThemeMode;
  chromeTheme: ChromeTheme;
  onToggleTheme: () => void;
  authError?: string;
}

function getFriendlyAuthError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code: string }).code) : '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Login Google dibatalkan. Silakan coba kembali.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Popup login diblokir oleh browser. Izinkan popup untuk situs ini lalu coba lagi.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Domain ini belum terdaftar di Firebase Console → Authentication → Settings → Authorized domains.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Metode login Email/Password belum diaktifkan. Aktifkan di Firebase Console → Authentication → Sign-in method → Email/Password.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/user-not-found' ||
    code === 'auth/wrong-password'
  ) {
    return 'Email atau password tidak sesuai. Periksa kembali lalu coba lagi.';
  }
  if (code === 'auth/invalid-email') {
    return 'Format email tidak valid. Gunakan alamat email terdaftar (contoh: kasir@toko.com).';
  }
  if (code === 'auth/email-already-in-use') {
    return 'Email tersebut sudah terdaftar. Silakan pilih tab Masuk atau gunakan fitur Lupa password.';
  }
  if (code === 'auth/weak-password') {
    return 'Password terlalu lemah. Gunakan minimal 6 karakter.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Terlalu banyak percobaan login. Tunggu beberapa saat lalu coba kembali.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Koneksi internet bermasalah. Periksa jaringan Anda lalu coba lagi.';
  }
  return 'Gagal masuk. Pastikan koneksi stabil dan data sudah benar.';
}

export function LoginScreen({
  settings,
  theme,
  chromeTheme,
  onToggleTheme,
  authError,
}: LoginScreenProps) {
  const isMaroon = chromeTheme === 'maroon-gold';
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [displayName, setDisplayName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  const busy = submitting || googleSubmitting;

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');

    const trimmedEmail = identifier.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      setError('Masukkan username/email dan password.');
      return;
    }
    if (!trimmedEmail.includes('@')) {
      setError(
        'Masukkan alamat email lengkap yang terdaftar (contoh: kasir@toko.com), atau gunakan tombol Masuk dengan Google.'
      );
      return;
    }
    if (mode === 'register') {
      if (!displayName.trim()) {
        setError('Masukkan nama lengkap Anda.');
        return;
      }
      if (password.length < 6) {
        setError('Password minimal 6 karakter.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
      } else {
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        await updateProfile(cred.user, {
          displayName: displayName.trim().slice(0, 120),
        });
        await sendEmailVerification(cred.user);
        setInfo(
          'Akun berhasil dibuat. Link verifikasi telah dikirim ke email Anda. Silakan cek kotak masuk/spam.'
        );
      }
    } catch (err) {
      setError(getFriendlyAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    setError('');
    setInfo('');
    const trimmedEmail = identifier.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Masukkan alamat email terdaftar terlebih dahulu untuk mengirim link reset password.');
      return;
    }
    setSubmitting(true);
    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      setInfo(`Link reset password telah dikirim ke ${trimmedEmail}. Periksa kotak masuk atau folder spam.`);
    } catch (err) {
      setError(getFriendlyAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setInfo('');
    setGoogleSubmitting(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(getFriendlyAuthError(err));
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const displayError = error || authError || '';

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
            Kasir cepat, stok terkendali, tersinkronisasi cloud.
          </h1>
          <p
            className={`text-base leading-relaxed ${
              isMaroon ? 'text-rose-100/80' : 'text-slate-400'
            }`}
          >
            Kelola transaksi harian, barcode/SKU, multi-pembayaran, cetak struk thermal 58mm/80mm, serta pantau stok dan laba kotor secara real-time dari laptop maupun HP.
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
                Cloud Sync
              </p>
              <p
                className={`text-xs mt-1 ${
                  isMaroon ? 'text-rose-100/70' : 'text-slate-400'
                }`}
              >
                Multi-perangkat & real-time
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

        <div className="flex-1 flex items-center justify-center py-8">
          <div className="w-full max-w-sm space-y-5">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Masuk ke Kasir
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5">
                Masuk dengan username/email & password atau akun Google Anda untuk mengakses data toko secara real-time.
              </p>
            </div>

            {/* Mode Switcher */}
            <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                  setInfo('');
                }}
                className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'login'
                    ? isMaroon
                      ? 'bg-maroon-800 text-gold-200 shadow-sm'
                      : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Masuk
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                  setInfo('');
                }}
                className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'register'
                    ? isMaroon
                      ? 'bg-maroon-800 text-gold-200 shadow-sm'
                      : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Daftar Akun
              </button>
            </div>

            {/* Username / Email & Password Form */}
            <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3.5">
              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="login-fullname"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Nama Lengkap
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-fullname"
                      type="text"
                      autoComplete="name"
                      maxLength={120}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Contoh: Budi Santoso"
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-maroon-700/30 dark:focus:ring-gold-500/30 focus:border-maroon-700 dark:focus:border-gold-500 transition-colors"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="login-identifier"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Username / Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-identifier"
                    type="text"
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Contoh: kasir@toko.com"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-maroon-700/30 dark:focus:ring-gold-500/30 focus:border-maroon-700 dark:focus:border-gold-500 transition-colors"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Password
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleForgotPassword()}
                      className={`text-[11px] font-medium hover:underline underline-offset-2 disabled:opacity-50 ${
                        isMaroon
                          ? 'text-maroon-800 dark:text-gold-400'
                          : 'text-blue-600 dark:text-blue-400'
                      }`}
                    >
                      Lupa password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'login' ? 'Masukkan password' : 'Minimal 6 karakter'}
                    className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-maroon-700/30 dark:focus:ring-gold-500/30 focus:border-maroon-700 dark:focus:border-gold-500 transition-colors"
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

              {displayError && (
                <div className="text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 rounded-xl px-3.5 py-2.5 leading-relaxed">
                  {displayError}
                </div>
              )}

              {info && (
                <div className="text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 rounded-xl px-3.5 py-2.5 leading-relaxed">
                  {info}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className={`w-full py-2.5 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 ${
                  isMaroon
                    ? 'bg-maroon-800 hover:bg-maroon-700 text-gold-200 border border-gold-500/30'
                    : 'bg-blue-600 hover:bg-blue-700 text-white'
                }`}
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {submitting
                  ? mode === 'login'
                    ? 'Memeriksa...'
                    : 'Mendaftarkan...'
                  : mode === 'login'
                  ? 'Masuk'
                  : 'Daftar Akun'}
              </button>
            </form>

            {/* Divider */}
            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center" aria-hidden="true">
                <div className="w-full border-t border-slate-200 dark:border-slate-800" />
              </div>
              <div className="relative flex justify-center">
                <span className="px-3 bg-slate-50 dark:bg-slate-950 text-[11px] font-medium text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                  atau
                </span>
              </div>
            </div>

            {/* Google Sign-In Button */}
            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              disabled={busy}
              className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-3 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 transition-colors disabled:opacity-60"
            >
              {googleSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
                  />
                  <path
                    fill="#34A853"
                    d="M3.5 7.3l3.2 2.4C7.6 7.5 9.6 6 12 6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.4 12 2.4 8.3 2.4 5.1 4.4 3.5 7.3z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M12 21.6c2.6 0 4.8-.9 6.4-2.4l-3-2.5c-.8.6-1.9 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1l-3.3 2.5C4.7 19.3 8.1 21.6 12 21.6z"
                  />
                  <path
                    fill="#4285F4"
                    d="M21.2 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.5c-.3 1.2-1 2.2-2.1 2.9l3 2.5c1.8-1.6 2.8-4.1 2.8-7.7z"
                  />
                </svg>
              )}
              {googleSubmitting ? 'Menghubungkan ke Google...' : 'Masuk dengan Google'}
            </button>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex items-start gap-2.5">
                <Cloud className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                <p>
                  Produk, stok, transaksi, dan pengaturan toko tersimpan aman di database cloud dan tersinkronisasi otomatis antar perangkat.
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <p>
                  Staf baru yang pertama kali masuk akan otomatis terdaftar sebagai <strong className="text-slate-700 dark:text-slate-200">Kasir</strong>. Admin dapat mengatur peran atau menonaktifkan akses di menu Pengaturan.
                </p>
              </div>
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
