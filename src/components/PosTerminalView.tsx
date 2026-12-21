import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote,
  CreditCard,
  LayoutGrid,
  List,
  Minus,
  PauseCircle,
  Play,
  Plus,
  QrCode,
  Search,
  ShoppingCart,
  Tag,
  Trash2,
  User,
  Wallet,
  X,
} from 'lucide-react';
import type {
  CartItem,
  DiscountMode,
  DraftCartState,
  HeldOrder,
  PaymentMethod,
  Product,
  StoreSettings,
  ChromeTheme,
} from '../types/pos';
import {
  calculateCartTotals,
  calculateItemDiscount,
  formatRupiah,
  formatTimeOnly,
} from '../utils/format';

interface PosTerminalViewProps {
  products: Product[];
  settings: StoreSettings;
  draftCart: DraftCartState;
  heldOrders: HeldOrder[];
  chromeTheme: ChromeTheme;
  onUpdateDraft: (updater: (prev: DraftCartState) => DraftCartState) => void;
  onAddToCart: (product: Product) => void;
  onHoldCurrentOrder: () => void;
  onRestoreHeldOrder: (orderId: string) => void;
  onDeleteHeldOrder: (orderId: string) => void;
  onCheckout: (amountPaid: number) => boolean;
  onNotify: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

const PAYMENT_OPTIONS: Array<{ id: PaymentMethod; label: string; icon: typeof Banknote }> = [
  { id: 'tunai', label: 'Tunai', icon: Banknote },
  { id: 'qris', label: 'QRIS', icon: QrCode },
  { id: 'transfer', label: 'Transfer', icon: Wallet },
  { id: 'kartu', label: 'Kartu', icon: CreditCard },
];

export function PosTerminalView({
  products,
  settings,
  draftCart,
  heldOrders,
  chromeTheme,
  onUpdateDraft,
  onAddToCart,
  onHoldCurrentOrder,
  onRestoreHeldOrder,
  onDeleteHeldOrder,
  onCheckout,
  onNotify,
}: PosTerminalViewProps) {
  const isMaroon = chromeTheme === 'maroon-gold';
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [cashInput, setCashInput] = useState<string>('');
  const [showMeta, setShowMeta] = useState(false);
  const [showHeldDrawer, setShowHeldDrawer] = useState(false);
  const [editingItemDiscountId, setEditingItemDiscountId] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<'catalog' | 'cart'>('catalog');

  const searchRef = useRef<HTMLInputElement>(null);

  const totals = useMemo(
    () =>
      calculateCartTotals(
        draftCart.items,
        draftCart.discountMode,
        draftCart.discountValue,
        draftCart.taxEnabled,
        settings.taxRate
      ),
    [draftCart.items, draftCart.discountMode, draftCart.discountValue, draftCart.taxEnabled, settings.taxRate]
  );

  // Sync cash input default cleanly when switching payment method
  useEffect(() => {
    if (draftCart.paymentMethod !== 'tunai') {
      setCashInput(totals.total > 0 ? String(totals.total) : '');
    }
  }, [draftCart.paymentMethod, totals.total]);

  const numericCash =
    draftCart.paymentMethod === 'tunai'
      ? Number(cashInput.replace(/[^\d]/g, '')) || 0
      : totals.total;
  const change = numericCash - totals.total;

  // Smart quick cash suggestions
  const cashSuggestions = useMemo(() => {
    const base = [20000, 50000, 100000, 200000];
    if (totals.total <= 0) return base.slice(0, 3);
    const rounded50 = Math.ceil(totals.total / 50000) * 50000;
    const rounded100 = Math.ceil(totals.total / 100000) * 100000;
    const set = new Set<number>([rounded50, rounded100, ...base].filter((v) => v >= totals.total));
    return Array.from(set).sort((a, b) => a - b).slice(0, 3);
  }, [totals.total]);

  // Categories list from settings + any custom category present on products
  const categories = useMemo(() => {
    const set = new Set<string>(settings.categories);
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return ['Semua', ...Array.from(set)];
  }, [settings.categories, products]);

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    draftCart.items.forEach((it) => map.set(it.productId, it.qty));
    return map;
  }, [draftCart.items]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat = selectedCategory === 'Semua' || p.category === selectedCategory;
      const matchAvail = !onlyAvailable || p.stock > 0;
      const matchQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return matchCat && matchAvail && matchQuery;
    });
  }, [products, search, selectedCategory, onlyAvailable]);

  // Handle Enter in search/barcode scanner field
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const q = search.trim().toLowerCase();
    if (!q) return;

    const exactSku = products.find((p) => p.sku.toLowerCase() === q);
    if (exactSku) {
      onAddToCart(exactSku);
      setSearch('');
      return;
    }

    if (filteredProducts.length === 1) {
      onAddToCart(filteredProducts[0]);
      setSearch('');
    } else if (filteredProducts.length === 0) {
      onNotify(`Produk atau SKU "${search}" tidak ditemukan.`, 'warning');
    }
  };

  // Keyboard shortcuts: / or Ctrl+K to search, F9 or Ctrl+Enter to checkout
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (e.key === '/' && !isInput) {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'F9' || ((e.ctrlKey || e.metaKey) && e.key === 'Enter')) {
        if (draftCart.items.length > 0) {
          e.preventDefault();
          const paid = draftCart.paymentMethod === 'tunai' ? numericCash : totals.total;
          const ok = onCheckout(paid);
          if (ok) {
            setCashInput('');
            setShowMeta(false);
            setEditingItemDiscountId(null);
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [draftCart.items.length, draftCart.paymentMethod, numericCash, totals.total, onCheckout]);

  const updateItemQty = (productId: string, nextQtyRaw: number) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    if (nextQtyRaw <= 0) {
      onUpdateDraft((prev) => ({
        ...prev,
        items: prev.items.filter((it) => it.productId !== productId),
      }));
      return;
    }
    if (nextQtyRaw > prod.stock) {
      onNotify(`Stok ${prod.name} tersisa ${prod.stock} ${prod.unit}.`, 'warning');
      return;
    }
    onUpdateDraft((prev) => ({
      ...prev,
      items: prev.items.map((it) => (it.productId === productId ? { ...it, qty: nextQtyRaw } : it)),
    }));
  };

  const updateItemDiscount = (
    productId: string,
    discountMode: DiscountMode,
    discountValue: number
  ) => {
    const safeVal = Math.max(0, Number.isFinite(discountValue) ? discountValue : 0);
    onUpdateDraft((prev) => ({
      ...prev,
      items: prev.items.map((it) =>
        it.productId === productId ? { ...it, discountMode, discountValue: safeVal } : it
      ),
    }));
  };

  const removeItem = (productId: string) => {
    onUpdateDraft((prev) => ({
      ...prev,
      items: prev.items.filter((it) => it.productId !== productId),
    }));
  };

  const handleClearCart = () => {
    onUpdateDraft((prev) => ({
      ...prev,
      items: [],
      discountValue: 0,
      customerName: '',
      note: '',
    }));
    setCashInput('');
    setShowMeta(false);
    setEditingItemDiscountId(null);
  };

  const handleSubmitCheckout = () => {
    const ok = onCheckout(numericCash);
    if (ok) {
      setCashInput('');
      setShowMeta(false);
      setEditingItemDiscountId(null);
      setMobileTab('catalog');
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Mobile Catalog / Cart Switcher */}
      <div className="lg:hidden mb-3 grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80">
        <button
          type="button"
          onClick={() => setMobileTab('catalog')}
          className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
            mobileTab === 'catalog'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Katalog ({filteredProducts.length})
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('cart')}
          className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
            mobileTab === 'cart'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Keranjang ({totals.totalQty}) · {formatRupiah(totals.total)}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT: Product Catalog */}
        <section
          className={`lg:col-span-7 xl:col-span-8 space-y-4 ${
            mobileTab === 'cart' ? 'hidden lg:block' : 'block'
          }`}
        >
          {/* Search & Toolbar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchRef}
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Cari nama produk atau scan SKU/barcode (Enter untuk tambah)..."
                  className="w-full pl-10 pr-20 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-colors"
                />
                {search ? (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
                    aria-label="Hapus pencarian"
                  >
                    <X className="w-4 h-4" />
                  </button>
                ) : (
                  <span className="hidden sm:inline-block absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono text-slate-400 border border-slate-200 dark:border-slate-700 rounded px-1.5 py-0.5">
                    Ctrl+K
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setOnlyAvailable((v) => !v)}
                  className={`px-3 py-2.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    onlyAvailable
                      ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Stok Tersedia
                </button>

                <div className="flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    className={`p-1.5 rounded-lg transition-colors ${
                      viewMode === 'grid'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                    aria-label="Tampilan grid"
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    className={`p-1.5 rounded-lg transition-colors ${
                      viewMode === 'list'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                    aria-label="Tampilan daftar"
                  >
                    <List className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Category Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 custom-scroll">
              {categories.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-slate-900 dark:bg-blue-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Product Grid / List */}
          {filteredProducts.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Tidak ada produk yang cocok dengan filter.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Coba ubah kata kunci pencarian atau pilih kategori lain.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSelectedCategory('Semua');
                  setOnlyAvailable(false);
                }}
                className="mt-4 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
              >
                Reset Filter
              </button>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {filteredProducts.map((product) => {
                const inCartQty = cartQtyMap.get(product.id) ?? 0;
                const isOut = product.stock <= 0;
                const isLow = !isOut && product.stock <= product.minStock;

                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={isOut}
                    onClick={() => onAddToCart(product)}
                    className={`group text-left p-4 rounded-2xl border transition-colors flex flex-col justify-between min-h-[132px] ${
                      isOut
                        ? 'bg-slate-100/70 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800/70 opacity-65 cursor-not-allowed'
                        : inCartQty > 0
                        ? 'bg-blue-50/60 dark:bg-blue-950/30 border-blue-400 dark:border-blue-600'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="truncate">
                          {product.category}
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono">{product.sku}</span>
                        </span>
                        {inCartQty > 0 && (
                          <span className="font-mono font-bold text-blue-700 dark:text-blue-300 shrink-0 tabular-nums">
                            {inCartQty}x
                          </span>
                        )}
                      </div>

                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1.5 leading-snug line-clamp-2">
                        {product.name}
                      </h3>
                    </div>

                    <div className="flex items-end justify-between gap-2 pt-4 mt-2 border-t border-slate-100 dark:border-slate-800/80">
                      <div>
                        <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          {formatRupiah(product.price)}
                        </p>
                        <p
                          className={`text-[11px] font-medium tabular-nums mt-0.5 ${
                            isOut
                              ? 'text-rose-600 dark:text-rose-400'
                              : isLow
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {isOut
                            ? 'Stok habis'
                            : isLow
                            ? `Menipis: ${product.stock} ${product.unit}`
                            : `Stok ${product.stock} ${product.unit}`}
                        </p>
                      </div>

                      {!isOut && (
                        <span className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 group-hover:bg-blue-600 text-slate-600 dark:text-slate-300 group-hover:text-white flex items-center justify-center transition-colors shrink-0">
                          <Plus className="w-4 h-4" />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/50">
                      <th className="py-2.5 px-4">Produk</th>
                      <th className="py-2.5 px-3">SKU</th>
                      <th className="py-2.5 px-3 text-right">Stok</th>
                      <th className="py-2.5 px-4 text-right">Harga</th>
                      <th className="py-2.5 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredProducts.map((product) => {
                      const inCartQty = cartQtyMap.get(product.id) ?? 0;
                      const isOut = product.stock <= 0;
                      const isLow = !isOut && product.stock <= product.minStock;
                      return (
                        <tr
                          key={product.id}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-slate-900 dark:text-slate-100">
                              {product.name}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {product.category}
                              {inCartQty > 0 ? ` · ${inCartQty} di keranjang` : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {product.sku}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap ${
                              isOut
                                ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                : isLow
                                ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {isOut ? 'Habis' : `${product.stock} ${product.unit}`}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {formatRupiah(product.price)}
                          </td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              disabled={isOut}
                              onClick={() => onAddToCart(product)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 text-white disabled:text-slate-400 transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Tambah
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        {/* RIGHT: Sticky Cashier Cart */}
        <aside
          className={`lg:col-span-5 xl:col-span-4 lg:sticky lg:top-20 border rounded-2xl flex flex-col overflow-hidden ${
            isMaroon
              ? 'bg-gradient-to-b from-maroon-800 via-maroon-900 to-maroon-950 border-gold-500/35 text-white'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
          } ${mobileTab === 'catalog' ? 'hidden lg:flex' : 'flex'}`}
        >
          {/* Cart Header */}
          <div
            className={`px-4 py-3.5 border-b flex items-center justify-between gap-2 ${
              isMaroon ? 'border-gold-500/25' : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <ShoppingCart
                className={`w-4 h-4 shrink-0 ${
                  isMaroon ? 'text-gold-400' : 'text-slate-700 dark:text-slate-300'
                }`}
              />
              <h2
                className={`text-sm font-semibold truncate ${
                  isMaroon ? 'text-gold-200' : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                Keranjang
              </h2>
              <span
                className={`text-xs font-mono tabular-nums ${
                  isMaroon ? 'text-rose-100/75' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                ({totals.totalQty} item)
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowHeldDrawer((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  isMaroon
                    ? heldOrders.length > 0
                      ? 'border-gold-400 bg-gold-500/20 text-gold-200'
                      : 'border-gold-500/30 bg-maroon-900/60 text-rose-100/85 hover:border-gold-400/60 hover:text-gold-200'
                    : heldOrders.length > 0
                    ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                Tertahan ({heldOrders.length})
              </button>
              {draftCart.items.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={onHoldCurrentOrder}
                    title="Tahan transaksi sementara"
                    className={`p-1.5 rounded-lg transition-colors ${
                      isMaroon
                        ? 'text-gold-300 hover:text-gold-200 hover:bg-maroon-700/70'
                        : 'text-slate-500 hover:text-amber-600 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                    aria-label="Tahan transaksi"
                  >
                    <PauseCircle className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleClearCart}
                    title="Kosongkan keranjang"
                    className={`p-1.5 rounded-lg transition-colors ${
                      isMaroon
                        ? 'text-rose-200/80 hover:text-rose-100 hover:bg-maroon-700/70'
                        : 'text-slate-500 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                    aria-label="Kosongkan keranjang"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Held Orders Panel */}
          {showHeldDrawer && (
            <div
              className={`px-4 py-3 border-b space-y-2 ${
                isMaroon
                  ? 'bg-maroon-950/60 border-gold-500/25'
                  : 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/60'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`text-xs font-semibold ${
                    isMaroon ? 'text-gold-300' : 'text-amber-900 dark:text-amber-200'
                  }`}
                >
                  Pesanan Tertahan
                </span>
                <button
                  type="button"
                  onClick={() => setShowHeldDrawer(false)}
                  className={`text-xs hover:underline ${
                    isMaroon ? 'text-gold-200/80' : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  Tutup
                </button>
              </div>
              {heldOrders.length === 0 ? (
                <p
                  className={`text-xs py-1 ${
                    isMaroon ? 'text-rose-100/70' : 'text-amber-800/70 dark:text-amber-300/70'
                  }`}
                >
                  Belum ada pesanan yang ditahan.
                </p>
              ) : (
                <div className="space-y-2 max-h-40 overflow-y-auto custom-scroll">
                  {heldOrders.map((order) => {
                    const orderTotal = calculateCartTotals(
                      order.items,
                      order.discountMode,
                      order.discountValue,
                      order.taxEnabled,
                      settings.taxRate
                    ).total;
                    return (
                      <div
                        key={order.id}
                        className={`flex items-center justify-between gap-2 border rounded-xl px-3 py-2 ${
                          isMaroon
                            ? 'bg-maroon-900/80 border-gold-500/30'
                            : 'bg-white dark:bg-slate-900 border-amber-200 dark:border-amber-800/60'
                        }`}
                      >
                        <div className="min-w-0">
                          <div
                            className={`text-xs font-semibold truncate ${
                              isMaroon ? 'text-white' : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {order.label}
                          </div>
                          <div
                            className={`text-[11px] tabular-nums ${
                              isMaroon ? 'text-rose-100/75' : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {formatTimeOnly(order.createdAt)} · {order.items.reduce((s, i) => s + i.qty, 0)} item ·{' '}
                            {formatRupiah(orderTotal)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              onRestoreHeldOrder(order.id);
                              setShowHeldDrawer(false);
                            }}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold ${
                              isMaroon
                                ? 'bg-gold-500 hover:bg-gold-400 text-maroon-950'
                                : 'bg-amber-600 hover:bg-amber-700 text-white'
                            }`}
                          >
                            <Play className="w-3 h-3" />
                            Muat
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteHeldOrder(order.id)}
                            className={`p-1 rounded-md ${
                              isMaroon
                                ? 'text-rose-200/70 hover:text-white'
                                : 'text-slate-400 hover:text-rose-600'
                            }`}
                            aria-label="Hapus pesanan tertahan"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Customer / Note toggle */}
          <div
            className={`px-4 py-2 border-b ${
              isMaroon ? 'border-gold-500/20' : 'border-slate-100 dark:border-slate-800/80'
            }`}
          >
            <button
              type="button"
              onClick={() => setShowMeta((v) => !v)}
              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                isMaroon
                  ? 'text-rose-100/85 hover:text-gold-200'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              {draftCart.customerName || draftCart.note
                ? `Pelanggan: ${draftCart.customerName || 'Umum'}${draftCart.note ? ' · Ada catatan' : ''}`
                : 'Tambah nama pelanggan atau catatan'}
            </button>
            {showMeta && (
              <div className="grid grid-cols-1 gap-2 mt-2 pb-1">
                <input
                  type="text"
                  value={draftCart.customerName}
                  onChange={(e) =>
                    onUpdateDraft((prev) => ({ ...prev, customerName: e.target.value }))
                  }
                  placeholder="Nama pelanggan (opsional)"
                  className={`w-full px-3 py-1.5 rounded-lg border text-xs focus:outline-none focus:ring-2 ${
                    isMaroon
                      ? 'bg-maroon-950/75 border-gold-500/30 text-white placeholder:text-rose-200/45 focus:ring-gold-500/40 focus:border-gold-400'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:ring-blue-500/30'
                  }`}
                />
                <input
                  type="text"
                  value={draftCart.note}
                  onChange={(e) => onUpdateDraft((prev) => ({ ...prev, note: e.target.value }))}
                  placeholder="Catatan pesanan (misal: sedikit es)"
                  className={`w-full px-3 py-1.5 rounded-lg border text-xs focus:outline-none focus:ring-2 ${
                    isMaroon
                      ? 'bg-maroon-950/75 border-gold-500/30 text-white placeholder:text-rose-200/45 focus:ring-gold-500/40 focus:border-gold-400'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:ring-blue-500/30'
                  }`}
                />
              </div>
            )}
          </div>

          {/* Cart Items */}
          <div className="px-4 py-3 space-y-2.5 max-h-[300px] overflow-y-auto custom-scroll flex-1">
            {draftCart.items.length === 0 ? (
              <div className="py-10 text-center">
                <p
                  className={`text-sm font-medium ${
                    isMaroon ? 'text-gold-200/90' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Keranjang masih kosong
                </p>
                <p
                  className={`text-xs mt-1 ${
                    isMaroon ? 'text-rose-100/60' : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  Pilih produk dari katalog atau scan SKU.
                </p>
              </div>
            ) : (
              draftCart.items.map((item: CartItem) => {
                const itemDiscount = calculateItemDiscount(item);
                const lineNet = item.price * item.qty - itemDiscount;
                const isEditingDisc = editingItemDiscountId === item.productId;

                return (
                  <div
                    key={item.productId}
                    className={`pb-2.5 border-b last:border-b-0 last:pb-0 space-y-2 ${
                      isMaroon
                        ? 'border-gold-500/15'
                        : 'border-slate-100 dark:border-slate-800/80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-xs font-semibold truncate ${
                            isMaroon ? 'text-white' : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {item.name}
                        </p>
                        <div
                          className={`flex items-center gap-2 mt-0.5 text-[11px] font-mono tabular-nums ${
                            isMaroon ? 'text-rose-100/75' : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          <span>{formatRupiah(item.price)}</span>
                          {itemDiscount > 0 && (
                            <span
                              className={
                                isMaroon ? 'text-gold-300' : 'text-rose-600 dark:text-rose-400'
                              }
                            >
                              -{formatRupiah(itemDiscount)}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p
                          className={`text-xs font-semibold font-mono tabular-nums ${
                            isMaroon ? 'text-gold-200' : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {formatRupiah(lineNet)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => updateItemQty(item.productId, item.qty - 1)}
                          className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                            isMaroon
                              ? 'bg-maroon-800 hover:bg-maroon-700 border border-gold-500/25 text-gold-200'
                              : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                          }`}
                          aria-label={`Kurangi jumlah ${item.name}`}
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          value={item.qty}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            if (Number.isFinite(val)) updateItemQty(item.productId, val);
                          }}
                          className={`w-11 h-7 text-center rounded-lg border text-xs font-mono font-semibold tabular-nums focus:outline-none focus:ring-2 ${
                            isMaroon
                              ? 'bg-maroon-950/75 border-gold-500/30 text-white focus:ring-gold-500/40'
                              : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:ring-blue-500/30'
                          }`}
                          aria-label={`Jumlah ${item.name}`}
                        />
                        <button
                          type="button"
                          onClick={() => updateItemQty(item.productId, item.qty + 1)}
                          className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                            isMaroon
                              ? 'bg-maroon-800 hover:bg-maroon-700 border border-gold-500/25 text-gold-200'
                              : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                          }`}
                          aria-label={`Tambah jumlah ${item.name}`}
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setEditingItemDiscountId(isEditingDisc ? null : item.productId)
                          }
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                            isMaroon
                              ? itemDiscount > 0 || isEditingDisc
                                ? 'bg-gold-500/20 text-gold-300'
                                : 'text-rose-100/75 hover:bg-maroon-700/70 hover:text-gold-200'
                              : itemDiscount > 0 || isEditingDisc
                              ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                              : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Tag className="w-3 h-3" />
                          Diskon
                        </button>
                        <button
                          type="button"
                          onClick={() => removeItem(item.productId)}
                          className={`p-1 transition-colors ${
                            isMaroon
                              ? 'text-rose-200/65 hover:text-white'
                              : 'text-slate-400 hover:text-rose-600'
                          }`}
                          aria-label={`Hapus ${item.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isEditingDisc && (
                      <div className="flex items-center gap-1.5 pt-1">
                        <select
                          value={item.discountMode}
                          onChange={(e) =>
                            updateItemDiscount(
                              item.productId,
                              e.target.value as DiscountMode,
                              item.discountValue
                            )
                          }
                          className={`px-2 py-1 rounded-lg border text-xs ${
                            isMaroon
                              ? 'bg-maroon-950/80 border-gold-500/30 text-white'
                              : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          <option value="percent">%</option>
                          <option value="nominal">Rp</option>
                        </select>
                        <input
                          type="number"
                          min={0}
                          max={item.discountMode === 'percent' ? 100 : item.price * item.qty}
                          value={item.discountValue || ''}
                          onChange={(e) =>
                            updateItemDiscount(
                              item.productId,
                              item.discountMode,
                              Number(e.target.value) || 0
                            )
                          }
                          placeholder={item.discountMode === 'percent' ? '0 - 100%' : 'Nominal Rp'}
                          className={`flex-1 px-2.5 py-1 rounded-lg border text-xs font-mono tabular-nums ${
                            isMaroon
                              ? 'bg-maroon-950/80 border-gold-500/30 text-white placeholder:text-rose-200/45'
                              : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setEditingItemDiscountId(null)}
                          className={`px-2 py-1 rounded-lg text-xs font-semibold ${
                            isMaroon
                              ? 'bg-gold-500 hover:bg-gold-400 text-maroon-950'
                              : 'bg-slate-900 dark:bg-slate-700 text-white'
                          }`}
                        >
                          OK
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Calculation & Payment Footer */}
          <div
            className={`px-4 py-3.5 border-t space-y-3 ${
              isMaroon
                ? 'bg-maroon-950/55 border-gold-500/25'
                : 'bg-slate-50/70 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800'
            }`}
          >
            <div className="space-y-2 text-xs">
              <div
                className={`flex justify-between tabular-nums ${
                  isMaroon ? 'text-rose-100/80' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <span>Subtotal</span>
                <span
                  className={`font-mono font-medium ${
                    isMaroon ? 'text-white' : 'text-slate-900 dark:text-slate-200'
                  }`}
                >
                  {formatRupiah(totals.subtotal)}
                </span>
              </div>

              {totals.itemDiscountTotal > 0 && (
                <div
                  className={`flex justify-between tabular-nums ${
                    isMaroon ? 'text-gold-300' : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  <span>Diskon item</span>
                  <span className="font-mono font-medium">
                    -{formatRupiah(totals.itemDiscountTotal)}
                  </span>
                </div>
              )}

              {/* Cart Discount */}
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`whitespace-nowrap ${
                    isMaroon ? 'text-rose-100/80' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Diskon nota
                </span>
                <div className="flex items-center gap-1">
                  <div
                    className={`flex rounded-lg border overflow-hidden ${
                      isMaroon
                        ? 'border-gold-500/30 bg-maroon-950/70'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateDraft((prev) => ({ ...prev, discountMode: 'percent' }))
                      }
                      className={`px-2 py-1 text-[11px] font-medium transition-colors ${
                        draftCart.discountMode === 'percent'
                          ? isMaroon
                            ? 'bg-gold-500 text-maroon-950 font-semibold'
                            : 'bg-slate-900 dark:bg-blue-600 text-white'
                          : isMaroon
                          ? 'text-rose-100/75'
                          : 'text-slate-500'
                      }`}
                    >
                      %
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateDraft((prev) => ({ ...prev, discountMode: 'nominal' }))
                      }
                      className={`px-2 py-1 text-[11px] font-medium transition-colors ${
                        draftCart.discountMode === 'nominal'
                          ? isMaroon
                            ? 'bg-gold-500 text-maroon-950 font-semibold'
                            : 'bg-slate-900 dark:bg-blue-600 text-white'
                          : isMaroon
                          ? 'text-rose-100/75'
                          : 'text-slate-500'
                      }`}
                    >
                      Rp
                    </button>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={draftCart.discountMode === 'percent' ? 100 : undefined}
                    value={draftCart.discountValue || ''}
                    onChange={(e) =>
                      onUpdateDraft((prev) => ({
                        ...prev,
                        discountValue: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    placeholder="0"
                    className={`w-20 px-2 py-1 rounded-lg border text-right font-mono text-xs tabular-nums focus:outline-none focus:ring-2 ${
                      isMaroon
                        ? 'bg-maroon-950/75 border-gold-500/30 text-white placeholder:text-rose-200/40 focus:ring-gold-500/40'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:ring-blue-500/30'
                    }`}
                    aria-label="Diskon nota"
                  />
                </div>
              </div>

              {/* Tax Toggle */}
              <div className="flex items-center justify-between">
                <label
                  className={`inline-flex items-center gap-2 cursor-pointer select-none ${
                    isMaroon ? 'text-rose-100/80' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={draftCart.taxEnabled}
                    onChange={(e) =>
                      onUpdateDraft((prev) => ({ ...prev, taxEnabled: e.target.checked }))
                    }
                    className={`rounded ${
                      isMaroon
                        ? 'border-gold-500/50 text-gold-500 focus:ring-gold-400 accent-gold-500'
                        : 'border-slate-300 text-blue-600 focus:ring-blue-500'
                    }`}
                  />
                  PPN ({settings.taxRate}%)
                </label>
                <span
                  className={`font-mono tabular-nums ${
                    isMaroon ? 'text-rose-100' : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {formatRupiah(totals.taxAmount)}
                </span>
              </div>

              {/* Grand Total */}
              <div
                className={`flex items-baseline justify-between pt-2.5 border-t border-dashed ${
                  isMaroon ? 'border-gold-500/35' : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                <span
                  className={`text-sm font-semibold ${
                    isMaroon ? 'text-white' : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  Total Bayar
                </span>
                <span
                  className={`text-xl font-bold font-mono tabular-nums ${
                    isMaroon ? 'text-gold-300' : 'text-blue-600 dark:text-blue-400'
                  }`}
                >
                  {formatRupiah(totals.total)}
                </span>
              </div>
            </div>

            {/* Payment Method */}
            <div className="grid grid-cols-4 gap-1.5">
              {PAYMENT_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = draftCart.paymentMethod === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onUpdateDraft((prev) => ({ ...prev, paymentMethod: opt.id }))
                    }
                    className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border text-[11px] font-medium transition-colors whitespace-nowrap ${
                      isMaroon
                        ? active
                          ? 'bg-gold-500 border-gold-500 text-maroon-950 font-semibold'
                          : 'bg-maroon-900/80 border-gold-500/25 text-rose-100/85 hover:border-gold-400/60 hover:text-gold-200'
                        : active
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* Cash Input & Change */}
            {draftCart.paymentMethod === 'tunai' ? (
              <div className="space-y-2">
                <div className="relative">
                  <span
                    className={`absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono ${
                      isMaroon ? 'text-gold-300' : 'text-slate-400'
                    }`}
                  >
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={cashInput}
                    onChange={(e) => setCashInput(e.target.value.replace(/[^\d]/g, ''))}
                    placeholder="Nominal uang diterima"
                    className={`w-full pl-9 pr-3 py-2 rounded-xl border text-sm font-mono font-semibold tabular-nums focus:outline-none focus:ring-2 ${
                      isMaroon
                        ? 'bg-maroon-950/80 border-gold-500/35 text-white placeholder:text-rose-200/45 focus:ring-gold-500/40 focus:border-gold-400'
                        : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:ring-emerald-500/40 focus:border-emerald-500'
                    }`}
                    aria-label="Uang diterima"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCashInput(String(totals.total))}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border whitespace-nowrap transition-colors ${
                      isMaroon
                        ? 'bg-maroon-900/80 border-gold-500/30 hover:border-gold-400 text-gold-200'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-emerald-400 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    Uang Pas
                  </button>
                  {cashSuggestions.map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setCashInput(String(val))}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-medium border tabular-nums whitespace-nowrap transition-colors ${
                        isMaroon
                          ? 'bg-maroon-900/80 border-gold-500/30 hover:border-gold-400 text-gold-200'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-emerald-400 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {val / 1000}rb
                    </button>
                  ))}
                </div>
                <div className="flex justify-between items-center text-xs pt-0.5 tabular-nums">
                  <span
                    className={
                      isMaroon ? 'text-rose-100/80' : 'text-slate-600 dark:text-slate-400'
                    }
                  >
                    {change < 0 ? 'Kurang bayar' : 'Kembalian'}
                  </span>
                  <span
                    className={`font-mono font-bold ${
                      change < 0
                        ? isMaroon
                          ? 'text-rose-300'
                          : 'text-rose-600 dark:text-rose-400'
                        : isMaroon
                        ? 'text-emerald-300'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {formatRupiah(Math.abs(change))}
                  </span>
                </div>
              </div>
            ) : (
              <div
                className={`flex items-center justify-between text-xs px-3 py-2 rounded-xl border ${
                  isMaroon
                    ? 'bg-maroon-900/70 border-gold-500/25'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                }`}
              >
                <span
                  className={isMaroon ? 'text-rose-100/75' : 'text-slate-500 dark:text-slate-400'}
                >
                  Nominal tagihan pas
                </span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    isMaroon ? 'text-gold-200' : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {formatRupiah(totals.total)}
                </span>
              </div>
            )}

            <button
              type="button"
              disabled={draftCart.items.length === 0 || (draftCart.paymentMethod === 'tunai' && numericCash < totals.total)}
              onClick={handleSubmitCheckout}
              className={`w-full py-3 px-4 rounded-xl text-sm font-semibold transition-colors flex items-center justify-center gap-2 ${
                isMaroon
                  ? 'bg-gold-500 hover:bg-gold-400 disabled:bg-maroon-800/80 disabled:text-rose-200/40 text-maroon-950 font-bold'
                  : 'bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 text-white'
              }`}
            >
              <span>Bayar & Cetak Struk</span>
              <span className="hidden sm:inline text-[10px] font-mono opacity-80">(F9)</span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
