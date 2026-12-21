import { useEffect, useRef, useState } from 'react';
import {
  Cloud,
  Database,
  Download,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Shield,
  Trash2,
  Upload,
  UserCheck,
  UserX,
} from 'lucide-react';
import type {
  BackupPayload,
  ChromeTheme,
  Product,
  ReceiptWidth,
  SessionUser,
  StockMovement,
  StoreSettings,
  ThemeMode,
  Transaction,
  UserProfile,
  UserRole,
} from '../types/pos';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../firebase';
import { downloadTextFile } from '../utils/format';
import { ConfirmModal } from './ConfirmModal';

interface LocalMigrationSummary {
  productsCount: number;
  transactionsCount: number;
  movementsCount: number;
}

interface SettingsViewProps {
  settings: StoreSettings;
  staffProfiles: UserProfile[];
  currentUser: SessionUser;
  products: Product[];
  transactions: Transaction[];
  stockMovements: StockMovement[];
  theme: ThemeMode;
  chromeTheme: ChromeTheme;
  storeInitialized: boolean;
  localMigrationSummary: LocalMigrationSummary;
  cloudBusy: boolean;
  onToggleTheme: () => void;
  onToggleChromeTheme: () => void;
  onSaveSettings: (next: StoreSettings) => Promise<void> | void;
  onUpdateStaffProfile: (uid: string, patch: { role: UserRole; active: boolean }) => Promise<void> | void;
  onMigrateLocalData: () => Promise<void> | void;
  onRestoreBackup: (payload: BackupPayload) => Promise<void> | void;
  onResetHistory: () => Promise<void> | void;
  onLoadDemoData: () => Promise<void> | void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

export function SettingsView({
  settings,
  staffProfiles,
  currentUser,
  products,
  transactions,
  stockMovements,
  theme,
  chromeTheme,
  storeInitialized,
  localMigrationSummary,
  cloudBusy,
  onToggleTheme,
  onToggleChromeTheme,
  onSaveSettings,
  onUpdateStaffProfile,
  onMigrateLocalData,
  onRestoreBackup,
  onResetHistory,
  onLoadDemoData,
  onNotify,
}: SettingsViewProps) {
  const [form, setForm] = useState<StoreSettings>(settings);
  const [newCategory, setNewCategory] = useState('');
  const [confirmResetHistory, setConfirmResetHistory] = useState(false);
  const [confirmLoadDemo, setConfirmLoadDemo] = useState(false);
  const [confirmMigrate, setConfirmMigrate] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const hasLocalData =
    localMigrationSummary.productsCount > 0 || localMigrationSummary.transactionsCount > 0;

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const storeName = form.storeName.trim();
    if (!storeName) {
      onNotify('Nama toko tidak boleh kosong.', 'error');
      return;
    }
    const taxRate = Math.min(100, Math.max(0, Number(form.taxRate) || 0));
    void onSaveSettings({
      ...form,
      storeName: storeName.slice(0, 120),
      storeAddress: form.storeAddress.trim().slice(0, 300),
      storePhone: form.storePhone.trim().slice(0, 40),
      receiptFooter: form.receiptFooter.trim().slice(0, 300),
      taxRate,
      categories:
        form.categories.length > 0
          ? form.categories.map((c) => c.trim().slice(0, 80)).filter(Boolean).slice(0, 50)
          : ['Lainnya'],
    });
  };

  const handleAddCategory = () => {
    const clean = newCategory.trim().slice(0, 80);
    if (!clean) return;
    if (form.categories.length >= 50) {
      onNotify('Maksimal 50 kategori produk.', 'warning');
      return;
    }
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

  const handleExportBackup = () => {
    const payload: BackupPayload = {
      app: 'radena-retail-pro',
      version: 2,
      exportedAt: new Date().toISOString(),
      settings,
      products,
      transactions,
      stockMovements,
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
        void onRestoreBackup({
          app: 'radena-retail-pro',
          version: 2,
          exportedAt: parsed.exportedAt || new Date().toISOString(),
          settings: parsed.settings,
          products: parsed.products,
          transactions: parsed.transactions,
          stockMovements: Array.isArray(parsed.stockMovements) ? parsed.stockMovements : [],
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
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Profil Toko & Struk
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Disimpan di cloud dan otomatis berlaku di seluruh perangkat.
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
              maxLength={120}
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
                maxLength={300}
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
                maxLength={40}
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
              maxLength={300}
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
            Kategori Produk ({form.categories.length}/50)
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
              maxLength={80}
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
            disabled={cloudBusy}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white transition-colors"
          >
            {cloudBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Simpan Pengaturan ke Cloud
          </button>
        </div>
      </form>

      {/* RIGHT: Cloud Staff Management & Data Backup/Migration */}
      <div className="space-y-5">
        {/* Cloud Staff (Google Auth) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Shield className="w-4 h-4 text-maroon-700 dark:text-gold-400" />
                Manajemen Staf (Google)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Minta kasir login sekali menggunakan akun Google mereka, lalu atur peran atau status aktifnya di sini.
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {staffProfiles.length === 0 ? (
              <p className="py-4 text-xs text-slate-500 dark:text-slate-400">
                Belum ada staf yang tercatat.
              </p>
            ) : (
              staffProfiles.map((member) => {
                const isSelf = member.uid === currentUser.id;
                const isOwnerEmail =
                  member.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
                const locked = isSelf || isOwnerEmail;

                return (
                  <div
                    key={member.uid}
                    className="py-3 flex flex-wrap items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {member.displayName}
                        {isSelf && (
                          <span className="text-xs text-blue-600 dark:text-blue-400 ml-1.5">
                            (Anda)
                          </span>
                        )}
                        {isOwnerEmail && (
                          <span className="text-xs text-amber-600 dark:text-gold-400 ml-1.5">
                            (Pemilik)
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {member.email} · {member.active ? 'Aktif' : 'Nonaktif'}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <select
                        disabled={locked || cloudBusy}
                        value={member.role}
                        onChange={(e) => {
                          const nextRole = e.target.value as UserRole;
                          void onUpdateStaffProfile(member.uid, {
                            role: nextRole,
                            active: member.active,
                          });
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-50"
                        aria-label={`Peran ${member.displayName}`}
                      >
                        <option value="kasir">Kasir</option>
                        <option value="admin">Admin</option>
                      </select>

                      <button
                        type="button"
                        disabled={locked || cloudBusy}
                        onClick={() =>
                          void onUpdateStaffProfile(member.uid, {
                            role: member.role,
                            active: !member.active,
                          })
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors disabled:opacity-50 ${
                          member.active
                            ? 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 hover:bg-rose-100'
                            : 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 hover:bg-emerald-100'
                        }`}
                      >
                        {member.active ? (
                          <>
                            <UserX className="w-3.5 h-3.5" />
                            Nonaktifkan
                          </>
                        ) : (
                          <>
                            <UserCheck className="w-3.5 h-3.5" />
                            Aktifkan
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Cloud Sync, Migration & Backup */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Cloud className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Database Cloud & Migrasi Data
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {storeInitialized
                ? 'Toko sudah terhubung ke database cloud Firestore. Semua perubahan tersinkronisasi otomatis.'
                : 'Database toko belum diinisialisasi. Muat data contoh atau migrasikan data lokal Anda.'}
            </p>
          </div>

          {hasLocalData && (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/70 space-y-2.5">
              <div className="text-xs text-amber-900 dark:text-amber-200">
                Ditemukan data lokal di browser ini:{' '}
                <strong>{localMigrationSummary.productsCount} produk</strong>,{' '}
                <strong>{localMigrationSummary.transactionsCount} transaksi</strong>, dan{' '}
                <strong>{localMigrationSummary.movementsCount} log stok</strong>.
              </div>
              <button
                type="button"
                disabled={cloudBusy}
                onClick={() => setConfirmMigrate(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-maroon-800 hover:bg-maroon-700 text-gold-300 disabled:opacity-60 transition-colors"
              >
                <Database className="w-3.5 h-3.5" />
                Migrasi Data Lokal ke Cloud
              </button>
            </div>
          )}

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
              disabled={cloudBusy}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 disabled:opacity-60 transition-colors"
            >
              <Upload className="w-4 h-4" />
              Pulihkan dari JSON ke Cloud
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
              disabled={cloudBusy}
              onClick={() => setConfirmResetHistory(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 hover:bg-rose-100 dark:hover:bg-rose-950 disabled:opacity-60"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Kosongkan Riwayat Transaksi
            </button>
            <button
              type="button"
              disabled={cloudBusy}
              onClick={() => setConfirmLoadDemo(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-60"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Muat Data Contoh
            </button>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={confirmMigrate}
        title="Migrasi data lokal ke database cloud?"
        description={`Akan mengunggah ${localMigrationSummary.productsCount} produk, ${localMigrationSummary.transactionsCount} transaksi, dan ${localMigrationSummary.movementsCount} log stok ke Firestore.`}
        confirmLabel="Mulai Migrasi"
        variant="primary"
        onCancel={() => setConfirmMigrate(false)}
        onConfirm={() => {
          void onMigrateLocalData();
          setConfirmMigrate(false);
        }}
      />

      <ConfirmModal
        open={confirmResetHistory}
        title="Kosongkan seluruh riwayat transaksi?"
        description="Semua catatan transaksi di database cloud akan dihapus permanen. Sebaiknya unduh backup JSON terlebih dahulu."
        confirmLabel="Ya, Hapus Semua"
        onCancel={() => setConfirmResetHistory(false)}
        onConfirm={() => {
          void onResetHistory();
          setConfirmResetHistory(false);
        }}
      />

      <ConfirmModal
        open={confirmLoadDemo}
        title="Muat 10 produk contoh ke cloud?"
        description="Akan menambahkan/memperbarui 10 produk contoh Radena Retail Pro beserta pengaturan default ke database Firestore."
        confirmLabel="Muat Data Contoh"
        variant="primary"
        onCancel={() => setConfirmLoadDemo(false)}
        onConfirm={() => {
          void onLoadDemoData();
          setConfirmLoadDemo(false);
        }}
      />
    </div>
  );
}
