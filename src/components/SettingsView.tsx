import { useRef, useState } from 'react';
import {
  Download,
  KeyRound,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import type {
  BackupPayload,
  Product,
  ReceiptWidth,
  SessionUser,
  StockMovement,
  StoreSettings,
  ThemeMode,
  ChromeTheme,
  Transaction,
  UserAccount,
  UserRole,
} from '../types/pos';
import { downloadTextFile, generateId, hashPassword } from '../utils/format';
import { ConfirmModal } from './ConfirmModal';

interface SettingsViewProps {
  settings: StoreSettings;
  users: UserAccount[];
  currentUser: SessionUser;
  products: Product[];
  transactions: Transaction[];
  stockMovements: StockMovement[];
  theme: ThemeMode;
  chromeTheme: ChromeTheme;
  onToggleTheme: () => void;
  onToggleChromeTheme: () => void;
  onSaveSettings: (next: StoreSettings) => void;
  onSaveUsers: (next: UserAccount[]) => void;
  onRestoreBackup: (payload: BackupPayload) => void;
  onResetHistory: () => void;
  onResetAllDemo: () => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

export function SettingsView({
  settings,
  users,
  currentUser,
  products,
  transactions,
  stockMovements,
  theme,
  chromeTheme,
  onToggleTheme,
  onToggleChromeTheme,
  onSaveSettings,
  onSaveUsers,
  onRestoreBackup,
  onResetHistory,
  onResetAllDemo,
  onNotify,
}: SettingsViewProps) {
  const [form, setForm] = useState<StoreSettings>(settings);
  const [newCategory, setNewCategory] = useState('');

  // Add user state
  const [newUsername, setNewUsername] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('kasir');
  const [newPassword, setNewPassword] = useState('');

  // Change password state
  const [passwordTarget, setPasswordTarget] = useState<UserAccount | null>(null);
  const [nextPassword, setNextPassword] = useState('');

  // Confirmations
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<UserAccount | null>(null);
  const [confirmResetHistory, setConfirmResetHistory] = useState(false);
  const [confirmResetDemo, setConfirmResetDemo] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const storeName = form.storeName.trim();
    if (!storeName) {
      onNotify('Nama toko tidak boleh kosong.', 'error');
      return;
    }
    const taxRate = Math.min(100, Math.max(0, Number(form.taxRate) || 0));
    onSaveSettings({
      ...form,
      storeName,
      storeAddress: form.storeAddress.trim(),
      storePhone: form.storePhone.trim(),
      receiptFooter: form.receiptFooter.trim(),
      taxRate,
      categories: form.categories.length > 0 ? form.categories : ['Lainnya'],
    });
  };

  const handleAddCategory = () => {
    const clean = newCategory.trim();
    if (!clean) return;
    if (form.categories.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      onNotify('Kategori tersebut sudah ada.', 'warning');
      return;
    }
    setForm((prev) => ({ ...prev, categories: [...prev.categories, clean] }));
    setNewCategory('');
  };

  const handleRemoveCategory = (cat: string) => {
    if (form.categories.length <= 1) {
      onNotify('Minimal harus ada 1 kategori.', 'warning');
      return;
    }
    setForm((prev) => ({ ...prev, categories: prev.categories.filter((c) => c !== cat) }));
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const username = newUsername.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
    const name = newName.trim();
    if (!username || !name || newPassword.length < 4) {
      onNotify('Username, nama, dan password (minimal 4 karakter) wajib diisi.', 'error');
      return;
    }
    if (users.some((u) => u.username.toLowerCase() === username)) {
      onNotify(`Username "${username}" sudah digunakan.`, 'error');
      return;
    }
    const passwordHash = await hashPassword(newPassword);
    const created: UserAccount = {
      id: generateId('usr'),
      username,
      name,
      role: newRole,
      passwordHash,
      createdAt: new Date().toISOString(),
    };
    onSaveUsers([...users, created]);
    setNewUsername('');
    setNewName('');
    setNewPassword('');
    setNewRole('kasir');
    onNotify(`Akun "${name}" berhasil ditambahkan.`, 'success');
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordTarget) return;
    if (nextPassword.length < 4) {
      onNotify('Password baru minimal 4 karakter.', 'error');
      return;
    }
    const passwordHash = await hashPassword(nextPassword);
    onSaveUsers(
      users.map((u) => (u.id === passwordTarget.id ? { ...u, passwordHash } : u))
    );
    setPasswordTarget(null);
    setNextPassword('');
    onNotify('Password berhasil diperbarui.', 'success');
  };

  const handleExportBackup = () => {
    const payload: BackupPayload = {
      app: 'radena-retail-pro',
      version: 2,
      exportedAt: new Date().toISOString(),
      settings,
      products,
      transactions,
      stockMovements,
      users,
    };
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `backup_radena_retail_${dateStamp}.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
    onNotify('File backup JSON berhasil diunduh.', 'success');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}')) as Partial<BackupPayload>;
        if (
          parsed.app !== 'radena-retail-pro' ||
          !Array.isArray(parsed.products) ||
          !Array.isArray(parsed.transactions) ||
          !parsed.settings
        ) {
          onNotify('Format file backup tidak valid.', 'error');
          return;
        }
        onRestoreBackup({
          app: 'radena-retail-pro',
          version: 2,
          exportedAt: parsed.exportedAt || new Date().toISOString(),
          settings: parsed.settings,
          products: parsed.products,
          transactions: parsed.transactions,
          stockMovements: Array.isArray(parsed.stockMovements) ? parsed.stockMovements : [],
          users: Array.isArray(parsed.users) && parsed.users.length > 0 ? parsed.users : users,
        });
        setForm(parsed.settings);
      } catch {
        onNotify('Gagal membaca file JSON backup.', 'error');
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
      {/* LEFT: Store Profile & POS Preferences */}
      <form
        onSubmit={handleSaveProfile}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-5"
      >
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Profil Toko & Struk
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Muncul pada bagian kepala/kaki struk dan laporan cetak.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleChromeTheme}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap border transition-colors ${
                chromeTheme === 'maroon-gold'
                  ? 'bg-maroon-800 border-gold-500/60 text-gold-300'
                  : 'bg-slate-100 dark:bg-slate-800 border-transparent text-slate-700 dark:text-slate-300'
              }`}
            >
              Panel: {chromeTheme === 'maroon-gold' ? 'Maroon & Gold' : 'Klasik'}
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 whitespace-nowrap"
            >
              Tema: {theme === 'dark' ? 'Gelap' : 'Terang'}
            </button>
          </div>
        </div>

        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Nama Toko
            </label>
            <input
              type="text"
              required
              value={form.storeName}
              onChange={(e) => setForm((f) => ({ ...f, storeName: e.target.value }))}
              className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Alamat Toko
              </label>
              <input
                type="text"
                value={form.storeAddress}
                onChange={(e) => setForm((f) => ({ ...f, storeAddress: e.target.value }))}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                No. Telepon / WA
              </label>
              <input
                type="text"
                value={form.storePhone}
                onChange={(e) => setForm((f) => ({ ...f, storePhone: e.target.value }))}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Pesan Footer Struk
            </label>
            <textarea
              rows={2}
              value={form.receiptFooter}
              onChange={(e) => setForm((f) => ({ ...f, receiptFooter: e.target.value }))}
              className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Tarif PPN (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step={0.5}
                value={form.taxRate}
                onChange={(e) => setForm((f) => ({ ...f, taxRate: Number(e.target.value) || 0 }))}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Lebar Kertas Thermal
              </label>
              <select
                value={form.receiptWidth}
                onChange={(e) =>
                  setForm((f) => ({ ...f, receiptWidth: e.target.value as ReceiptWidth }))
                }
                className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="58">58 mm (Kecil)</option>
                <option value="80">80 mm (Standar)</option>
              </select>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={form.taxEnabledDefault}
              onChange={(e) =>
                setForm((f) => ({ ...f, taxEnabledDefault: e.target.checked }))
              }
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            Aktifkan PPN secara otomatis pada keranjang baru
          </label>
        </div>

        {/* Categories */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Kategori Produk
          </label>
          <div className="flex flex-wrap gap-1.5">
            {form.categories.map((cat) => (
              <span
                key={cat}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200"
              >
                {cat}
                <button
                  type="button"
                  onClick={() => handleRemoveCategory(cat)}
                  className="text-slate-400 hover:text-rose-600"
                  aria-label={`Hapus kategori ${cat}`}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCategory();
                }
              }}
              placeholder="Tambah kategori baru..."
              className="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={handleAddCategory}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-900 dark:bg-slate-700 text-white"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah
            </button>
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors"
          >
            <Save className="w-4 h-4" />
            Simpan Pengaturan
          </button>
        </div>
      </form>

      {/* RIGHT: Users & Data Management */}
      <div className="space-y-5">
        {/* User Accounts */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Manajemen Pengguna
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Password disimpan dalam bentuk hash SHA-256 di penyimpanan lokal browser.
            </p>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {users.map((u) => (
              <div key={u.id} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {u.name}
                    {u.id === currentUser.id && (
                      <span className="text-xs text-blue-600 dark:text-blue-400 ml-1.5">
                        (Anda)
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    {u.username} · {u.role === 'admin' ? 'Admin' : 'Kasir'}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setPasswordTarget(u);
                      setNextPassword('');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    Password
                  </button>
                  {u.id !== currentUser.id && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteUser(u)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                      aria-label={`Hapus pengguna ${u.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddUser}
            className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
          >
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Tambah Akun Baru
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nama lengkap (Kasir 2)"
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                required
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="Username (kasir2)"
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-slate-100"
              />
              <input
                type="password"
                required
                minLength={4}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Password (min 4 kar.)"
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
              />
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as UserRole)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="kasir">Kasir</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Tambah Akun
            </button>
          </form>
        </div>

        {/* Backup & Danger Zone */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Cadangan & Pemulihan Data
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Unduh seluruh produk, transaksi, log stok, dan pengaturan ke file JSON agar aman saat pindah perangkat.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleExportBackup}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
            >
              <Download className="w-4 h-4" />
              Unduh Backup JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-colors"
            >
              <Upload className="w-4 h-4" />
              Pulihkan dari JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => setConfirmResetHistory(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 hover:bg-rose-100 dark:hover:bg-rose-950"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Kosongkan Riwayat Transaksi
            </button>
            <button
              type="button"
              onClick={() => setConfirmResetDemo(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset ke Data Contoh
            </button>
          </div>
        </div>
      </div>

      {/* Change Password Modal */}
      <ConfirmModal
        open={Boolean(passwordTarget)}
        title={`Ganti password: ${passwordTarget?.name ?? ''}`}
        description="Masukkan password baru minimal 4 karakter."
        confirmLabel="Simpan Password"
        variant="primary"
        onCancel={() => setPasswordTarget(null)}
        onConfirm={() => {
          const fakeEvent = { preventDefault: () => {} } as React.FormEvent;
          void handleUpdatePassword(fakeEvent);
        }}
      >
        <input
          type="password"
          value={nextPassword}
          onChange={(e) => setNextPassword(e.target.value)}
          placeholder="Password baru"
          className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
        />
      </ConfirmModal>

      <ConfirmModal
        open={Boolean(confirmDeleteUser)}
        title="Hapus akun pengguna?"
        description={
          confirmDeleteUser
            ? `Akun "${confirmDeleteUser.name}" (${confirmDeleteUser.username}) tidak akan bisa login lagi.`
            : ''
        }
        confirmLabel="Ya, Hapus"
        onCancel={() => setConfirmDeleteUser(null)}
        onConfirm={() => {
          if (confirmDeleteUser) {
            onSaveUsers(users.filter((u) => u.id !== confirmDeleteUser.id));
            onNotify(`Akun "${confirmDeleteUser.name}" dihapus.`, 'info');
          }
          setConfirmDeleteUser(null);
        }}
      />

      <ConfirmModal
        open={confirmResetHistory}
        title="Kosongkan seluruh riwayat transaksi?"
        description="Semua catatan transaksi dan laporan omzet akan dihapus permanen. Sebaiknya unduh backup JSON terlebih dahulu."
        confirmLabel="Ya, Hapus Semua"
        onCancel={() => setConfirmResetHistory(false)}
        onConfirm={() => {
          onResetHistory();
          setConfirmResetHistory(false);
        }}
      />

      <ConfirmModal
        open={confirmResetDemo}
        title="Reset ke data contoh awal?"
        description="Produk, transaksi, dan pengaturan toko akan dikembalikan ke data awal Radena Retail Pro."
        confirmLabel="Reset Data"
        onCancel={() => setConfirmResetDemo(false)}
        onConfirm={() => {
          onResetAllDemo();
          setConfirmResetDemo(false);
        }}
      />
    </div>
  );
}
