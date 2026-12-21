import { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { Product, StockMovement, StoreSettings } from '../types/pos';
import {
  downloadTextFile,
  escapeCsvCell,
  formatDateTime,
  formatNumber,
  formatRupiah,
} from '../utils/format';
import { ConfirmModal } from './ConfirmModal';

interface InventoryViewProps {
  products: Product[];
  movements: StockMovement[];
  settings: StoreSettings;
  isAdmin: boolean;
  onSaveProduct: (data: Omit<Product, 'id' | 'updatedAt'>, existingId?: string) => void;
  onDeleteProduct: (id: string) => void;
  onAdjustStock: (
    productId: string,
    mode: 'restock' | 'subtract' | 'set',
    qty: number,
    note: string
  ) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

interface ProductFormState {
  sku: string;
  name: string;
  category: string;
  unit: string;
  costPrice: string;
  price: string;
  stock: string;
  minStock: string;
}

const MOVEMENT_LABELS: Record<StockMovement['type'], string> = {
  sale: 'Penjualan',
  refund: 'Pembatalan',
  restock: 'Restok',
  adjustment: 'Penyesuaian',
  initial: 'Stok Awal',
};

export function InventoryView({
  products,
  movements,
  settings,
  isAdmin,
  onSaveProduct,
  onDeleteProduct,
  onAdjustStock,
  onNotify,
}: InventoryViewProps) {
  const [activeTab, setActiveTab] = useState<'products' | 'movements'>('products');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Semua');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out'>('all');

  // Product modal state
  const [showProductModal, setShowProductModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductFormState>({
    sku: '',
    name: '',
    category: settings.categories[0] || 'Lainnya',
    unit: 'pcs',
    costPrice: '',
    price: '',
    stock: '0',
    minStock: '5',
  });

  // Stock adjustment modal state
  const [adjustTarget, setAdjustTarget] = useState<Product | null>(null);
  const [adjustMode, setAdjustMode] = useState<'restock' | 'subtract' | 'set'>('restock');
  const [adjustQty, setAdjustQty] = useState('10');
  const [adjustNote, setAdjustNote] = useState('');

  // Delete confirm state
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  const summary = useMemo(() => {
    let totalCostValue = 0;
    let totalRetailValue = 0;
    let lowCount = 0;
    let outCount = 0;
    for (const p of products) {
      totalCostValue += p.costPrice * Math.max(0, p.stock);
      totalRetailValue += p.price * Math.max(0, p.stock);
      if (p.stock <= 0) outCount += 1;
      else if (p.stock <= p.minStock) lowCount += 1;
    }
    return {
      totalProducts: products.length,
      totalCostValue,
      totalRetailValue,
      lowCount,
      outCount,
    };
  }, [products]);

  const categories = useMemo(() => {
    const set = new Set<string>(settings.categories);
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return ['Semua', ...Array.from(set)];
  }, [settings.categories, products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      const matchCat = categoryFilter === 'Semua' || p.category === categoryFilter;
      const matchStock =
        stockFilter === 'all'
          ? true
          : stockFilter === 'out'
          ? p.stock <= 0
          : p.stock > 0 && p.stock <= p.minStock;
      return matchQ && matchCat && matchStock;
    });
  }, [products, search, categoryFilter, stockFilter]);

  const filteredMovements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return movements.filter(
      (m) =>
        !q ||
        m.productName.toLowerCase().includes(q) ||
        m.sku.toLowerCase().includes(q) ||
        m.note.toLowerCase().includes(q) ||
        m.actorName.toLowerCase().includes(q)
    );
  }, [movements, search]);

  const openAddModal = () => {
    setEditingId(null);
    const nextIdx = String(products.length + 1).padStart(3, '0');
    setForm({
      sku: `PRD-${nextIdx}`,
      name: '',
      category: settings.categories[0] || 'Lainnya',
      unit: 'pcs',
      costPrice: '',
      price: '',
      stock: '10',
      minStock: '5',
    });
    setShowProductModal(true);
  };

  const openEditModal = (product: Product) => {
    setEditingId(product.id);
    setForm({
      sku: product.sku,
      name: product.name,
      category: product.category,
      unit: product.unit,
      costPrice: String(product.costPrice),
      price: String(product.price),
      stock: String(product.stock),
      minStock: String(product.minStock),
    });
    setShowProductModal(true);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    const sku = form.sku.trim().toUpperCase();
    const name = form.name.trim();
    const costPrice = Math.max(0, Number(form.costPrice) || 0);
    const price = Math.max(0, Number(form.price) || 0);
    const stock = Math.max(0, Math.floor(Number(form.stock) || 0));
    const minStock = Math.max(0, Math.floor(Number(form.minStock) || 0));

    if (!sku || !name || price <= 0) {
      onNotify('SKU, nama produk, dan harga jual wajib diisi dengan benar.', 'error');
      return;
    }

    const duplicateSku = products.some(
      (p) => p.sku.toLowerCase() === sku.toLowerCase() && p.id !== editingId
    );
    if (duplicateSku) {
      onNotify(`SKU "${sku}" sudah digunakan produk lain.`, 'error');
      return;
    }

    onSaveProduct(
      {
        sku,
        name,
        category: form.category.trim() || 'Lainnya',
        unit: form.unit.trim() || 'pcs',
        costPrice,
        price,
        stock,
        minStock,
      },
      editingId ?? undefined
    );
    setShowProductModal(false);
  };

  const handleConfirmAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    const qty = Math.max(0, Math.floor(Number(adjustQty) || 0));
    if (adjustMode !== 'set' && qty <= 0) {
      onNotify('Jumlah perubahan stok harus lebih dari 0.', 'error');
      return;
    }
    onAdjustStock(adjustTarget.id, adjustMode, qty, adjustNote.trim());
    setAdjustTarget(null);
    setAdjustNote('');
    setAdjustQty('10');
  };

  const handleExportProductsCsv = () => {
    if (products.length === 0) {
      onNotify('Belum ada produk untuk diekspor.', 'warning');
      return;
    }
    const header = [
      'SKU',
      'Nama Produk',
      'Kategori',
      'Satuan',
      'HPP (Rp)',
      'Harga Jual (Rp)',
      'Margin (%)',
      'Stok',
      'Stok Minimum',
    ];
    const rows = products.map((p) => {
      const margin = p.price > 0 ? (((p.price - p.costPrice) / p.price) * 100).toFixed(1) : '0';
      return [
        escapeCsvCell(p.sku),
        escapeCsvCell(p.name),
        escapeCsvCell(p.category),
        escapeCsvCell(p.unit),
        p.costPrice,
        p.price,
        margin,
        p.stock,
        p.minStock,
      ].join(',');
    });
    const csv = `\uFEFF${[header.join(','), ...rows].join('\n')}`;
    downloadTextFile('katalog_radena_retail.csv', csv, 'text/csv;charset=utf-8;');
    onNotify('Katalog produk berhasil diekspor ke CSV.', 'success');
  };

  return (
    <div className="space-y-5">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Produk</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {formatNumber(summary.totalProducts)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {summary.outCount} habis · {summary.lowCount} menipis
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Nilai Modal (HPP)</p>
          <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1 truncate">
            {formatRupiah(summary.totalCostValue)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Berdasarkan stok aktif</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Potensi Omzet</p>
          <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1 truncate">
            {formatRupiah(summary.totalRetailValue)}
          </p>
          <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1 font-mono tabular-nums">
            +{formatRupiah(summary.totalRetailValue - summary.totalCostValue)} potensi laba
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Perlu Restok</p>
          <p
            className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
              summary.lowCount + summary.outCount > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {summary.lowCount + summary.outCount}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Stok di bawah batas minimum
          </p>
        </div>
      </div>

      {/* Main Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setActiveTab('products')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === 'products'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Daftar Produk ({products.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('movements')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === 'movements'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Log Mutasi Stok ({movements.length})
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-none sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari produk atau SKU..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>

            {activeTab === 'products' && (
              <>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200"
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat === 'Semua' ? 'Semua Kategori' : cat}
                    </option>
                  ))}
                </select>

                <select
                  value={stockFilter}
                  onChange={(e) => setStockFilter(e.target.value as 'all' | 'low' | 'out')}
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200"
                >
                  <option value="all">Semua Status Stok</option>
                  <option value="low">Stok Menipis</option>
                  <option value="out">Stok Habis</option>
                </select>

                <button
                  type="button"
                  onClick={handleExportProductsCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Ekspor CSV
                </button>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={openAddModal}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    Tambah Produk
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Table Content */}
        {activeTab === 'products' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/50">
                  <th className="py-3 px-4">Produk</th>
                  <th className="py-3 px-3">SKU</th>
                  <th className="py-3 px-3 text-right">HPP</th>
                  <th className="py-3 px-3 text-right">Harga Jual</th>
                  <th className="py-3 px-3 text-right">Margin</th>
                  <th className="py-3 px-3 text-right">Stok</th>
                  <th className="py-3 px-3">Status</th>
                  {isAdmin && <th className="py-3 px-4 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td
                      colSpan={isAdmin ? 8 : 7}
                      className="py-12 text-center text-sm text-slate-500 dark:text-slate-400"
                    >
                      Tidak ada produk yang cocok.
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((p) => {
                    const margin =
                      p.price > 0 ? ((p.price - p.costPrice) / p.price) * 100 : 0;
                    const isOut = p.stock <= 0;
                    const isLow = !isOut && p.stock <= p.minStock;
                    return (
                      <tr
                        key={p.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {p.name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {p.category} · Satuan {p.unit}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {p.sku}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {formatRupiah(p.costPrice)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {formatRupiah(p.price)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                          {margin.toFixed(1)}%
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {p.stock}
                        </td>
                        <td className="py-3 px-3 text-xs whitespace-nowrap">
                          {isOut ? (
                            <span className="font-semibold text-rose-600 dark:text-rose-400">
                              Habis
                            </span>
                          ) : isLow ? (
                            <span className="font-semibold text-amber-600 dark:text-amber-400">
                              Menipis (min {p.minStock})
                            </span>
                          ) : (
                            <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                              Aman
                            </span>
                          )}
                        </td>
                        {isAdmin && (
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setAdjustTarget(p);
                                  setAdjustMode('restock');
                                  setAdjustQty('10');
                                  setAdjustNote('');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
                                title="Sesuaikan stok"
                              >
                                <ArrowDownUp className="w-3.5 h-3.5" />
                                Stok
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(p)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                title="Edit produk"
                                aria-label={`Edit ${p.name}`}
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(p)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                title="Hapus produk"
                                aria-label={`Hapus ${p.name}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/50">
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-3">Produk</th>
                  <th className="py-3 px-3">Jenis</th>
                  <th className="py-3 px-3 text-right">Perubahan</th>
                  <th className="py-3 px-3 text-right">Stok Akhir</th>
                  <th className="py-3 px-3">Keterangan</th>
                  <th className="py-3 px-4">Petugas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredMovements.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-12 text-center text-sm text-slate-500 dark:text-slate-400"
                    >
                      Belum ada catatan mutasi stok. Mutasi akan tercatat otomatis saat transaksi, pembatalan, atau restok.
                    </td>
                  </tr>
                ) : (
                  filteredMovements.slice(0, 120).map((m) => (
                    <tr
                      key={m.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-4 text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatDateTime(m.createdAt)}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                          {m.productName}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          {m.sku}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {MOVEMENT_LABELS[m.type]}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${
                          m.qtyDelta > 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : m.qtyDelta < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-500'
                        }`}
                      >
                        {m.qtyDelta > 0 ? `+${m.qtyDelta}` : m.qtyDelta}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {m.beforeStock} → {m.afterStock}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-400">
                        {m.note || '-'}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {m.actorName}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Product Modal */}
      {showProductModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowProductModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editingId ? 'Edit Produk' : 'Tambah Produk Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setShowProductModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    SKU / Barcode
                  </label>
                  <input
                    type="text"
                    required
                    value={form.sku}
                    onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))}
                    placeholder="MNM-001"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-mono uppercase text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Kategori
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  >
                    {settings.categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nama Produk
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Contoh: Kopi Susu Gula Aren"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Harga Modal / HPP (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={form.costPrice}
                    onChange={(e) => setForm((f) => ({ ...f, costPrice: e.target.value }))}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Harga Jual (Rp)
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.price}
                    onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Satuan
                  </label>
                  <input
                    type="text"
                    required
                    value={form.unit}
                    onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                    placeholder="pcs"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Stok {editingId ? '(Saat Ini)' : 'Awal'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={form.stock}
                    onChange={(e) => setForm((f) => ({ ...f, stock: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Batas Min.
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={form.minStock}
                    onChange={(e) => setForm((f) => ({ ...f, minStock: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {Number(form.price) > 0 && (
                <div className="text-xs text-slate-600 dark:text-slate-400 pt-1">
                  Estimasi laba per unit:{' '}
                  <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {formatRupiah((Number(form.price) || 0) - (Number(form.costPrice) || 0))} (
                    {(
                      (((Number(form.price) || 0) - (Number(form.costPrice) || 0)) /
                        Math.max(1, Number(form.price) || 1)) *
                      100
                    ).toFixed(1)}
                    %)
                  </span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowProductModal(false)}
                  className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white"
                >
                  {editingId ? 'Simpan Perubahan' : 'Tambahkan Produk'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {adjustTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setAdjustTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Penyesuaian Stok
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {adjustTarget.name} · Saat ini {adjustTarget.stock} {adjustTarget.unit}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmAdjust} className="p-5 space-y-4">
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                {[
                  { id: 'restock' as const, label: 'Tambah (+)' },
                  { id: 'subtract' as const, label: 'Kurangi (-)' },
                  { id: 'set' as const, label: 'Opname (=)' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setAdjustMode(m.id)}
                    className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      adjustMode === m.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {adjustMode === 'set' ? 'Stok Fisik Baru' : 'Jumlah Unit'}
                </label>
                <input
                  type="number"
                  min={adjustMode === 'set' ? 0 : 1}
                  required
                  value={adjustQty}
                  onChange={(e) => setAdjustQty(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Keterangan (opsional)
                </label>
                <input
                  type="text"
                  value={adjustNote}
                  onChange={(e) => setAdjustNote(e.target.value)}
                  placeholder="Misal: Barang masuk dari supplier / rusak"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjustTarget(null)}
                  className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white"
                >
                  Simpan Stok
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus produk ini?"
        description={
          deleteTarget
            ? `"${deleteTarget.name}" (${deleteTarget.sku}) akan dihapus dari katalog dan keranjang aktif. Riwayat transaksi lama tetap tersimpan.`
            : ''
        }
        confirmLabel="Ya, Hapus"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) onDeleteProduct(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
