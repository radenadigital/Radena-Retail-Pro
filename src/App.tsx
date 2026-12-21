import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  History,
  LogOut,
  Menu,
  Moon,
  Package,
  Palette,
  Settings,
  ShoppingCart,
  Store,
  Sun,
  X,
} from 'lucide-react';
import type {
  AppView,
  BackupPayload,
  DraftCartState,
  HeldOrder,
  PrintPayload,
  Product,
  ReceiptWidth,
  SessionUser,
  StockMovement,
  StoreSettings,
  ThemeMode,
  ChromeTheme,
  ToastMessage,
  Transaction,
  UserAccount,
} from './types/pos';
import {
  DEFAULT_SETTINGS,
  createDefaultProducts,
  createDefaultUsers,
  createSeedTransactions,
} from './data/defaults';
import {
  EMPTY_DRAFT_CART,
  STORAGE_KEYS,
  loadDraftCart,
  loadHeldOrders,
  loadInitialMovements,
  loadInitialProducts,
  loadInitialSettings,
  loadInitialTransactions,
  loadSession,
  loadStoredUsers,
  loadTheme,
  loadChromeTheme,
  writeJSON,
} from './utils/storage';
import {
  calculateCartTotals,
  calculateItemDiscount,
  formatRupiah,
  generateId,
  generateInvoiceNo,
  isSameDay,
} from './utils/format';
import { LoginScreen } from './components/LoginScreen';
import { PosTerminalView } from './components/PosTerminalView';
import { InventoryView } from './components/InventoryView';
import { HistoryView } from './components/HistoryView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { ReceiptModal } from './components/ReceiptModal';
import { PrintPortal } from './components/PrintPortal';
import { ToastContainer } from './components/Toast';

const NAV_ITEMS: Array<{
  id: AppView;
  label: string;
  icon: typeof ShoppingCart;
  adminOnly?: boolean;
}> = [
  { id: 'pos', label: 'Kasir', icon: ShoppingCart },
  { id: 'inventory', label: 'Produk & Stok', icon: Package },
  { id: 'history', label: 'Riwayat', icon: History },
  { id: 'reports', label: 'Laporan', icon: BarChart3 },
  { id: 'settings', label: 'Pengaturan', icon: Settings, adminOnly: true },
];

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [chromeTheme, setChromeTheme] = useState<ChromeTheme>(() => loadChromeTheme());
  const isMaroon = chromeTheme === 'maroon-gold';
  const [settings, setSettings] = useState<StoreSettings>(() => loadInitialSettings());
  const [products, setProducts] = useState<Product[]>(() => loadInitialProducts());
  const [transactions, setTransactions] = useState<Transaction[]>(() =>
    loadInitialTransactions()
  );
  const [stockMovements, setStockMovements] = useState<StockMovement[]>(() =>
    loadInitialMovements()
  );
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [usersReady, setUsersReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<SessionUser | null>(() => loadSession());

  const [draftCart, setDraftCart] = useState<DraftCartState>(() =>
    loadDraftCart(loadInitialSettings().taxEnabledDefault)
  );
  const [heldOrders, setHeldOrders] = useState<HeldOrder[]>(() => loadHeldOrders());

  const [activeView, setActiveView] = useState<AppView>('pos');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [receiptTx, setReceiptTx] = useState<Transaction | null>(null);
  const [printPayload, setPrintPayload] = useState<PrintPayload | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback(
    (message: string, type: ToastMessage['type'] = 'success') => {
      const id = generateId('toast');
      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3000);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Initialize hashed users asynchronously
  useEffect(() => {
    let active = true;
    const init = async () => {
      const stored = loadStoredUsers();
      if (stored) {
        if (active) {
          setUsers(stored);
          setUsersReady(true);
        }
        return;
      }
      const defaults = await createDefaultUsers();
      writeJSON(STORAGE_KEYS.USERS, defaults);
      if (active) {
        setUsers(defaults);
        setUsersReady(true);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, []);

  // Sync dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_KEYS.THEME, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.CHROME_THEME, chromeTheme);
    } catch {
      // ignore
    }
  }, [chromeTheme]);

  // Persist domain states cleanly
  useEffect(() => {
    writeJSON(STORAGE_KEYS.PRODUCTS, products);
  }, [products]);

  useEffect(() => {
    writeJSON(STORAGE_KEYS.TRANSACTIONS, transactions);
  }, [transactions]);

  useEffect(() => {
    writeJSON(STORAGE_KEYS.MOVEMENTS, stockMovements);
  }, [stockMovements]);

  useEffect(() => {
    writeJSON(STORAGE_KEYS.SETTINGS, settings);
  }, [settings]);

  useEffect(() => {
    writeJSON(STORAGE_KEYS.DRAFT_CART, draftCart);
  }, [draftCart]);

  useEffect(() => {
    writeJSON(STORAGE_KEYS.HELD_ORDERS, heldOrders);
  }, [heldOrders]);

  useEffect(() => {
    if (usersReady && users.length > 0) {
      writeJSON(STORAGE_KEYS.USERS, users);
    }
  }, [users, usersReady]);

  // Trigger native print safely once PrintPortal renders the payload
  useEffect(() => {
    if (!printPayload) return;
    const timer = window.setTimeout(() => {
      window.print();
    }, 60);
    const cleanup = () => setPrintPayload(null);
    window.addEventListener('afterprint', cleanup);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', cleanup);
    };
  }, [printPayload]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const toggleChromeTheme = useCallback(() => {
    setChromeTheme((prev) => (prev === 'maroon-gold' ? 'classic' : 'maroon-gold'));
  }, []);

  const handleLogin = useCallback(
    (user: SessionUser) => {
      setCurrentUser(user);
      writeJSON(STORAGE_KEYS.SESSION, user);
      setActiveView('pos');
      notify(`Selamat bertugas, ${user.name}.`, 'success');
    },
    [notify]
  );

  const handleLogout = useCallback(() => {
    setCurrentUser(null);
    try {
      localStorage.removeItem(STORAGE_KEYS.SESSION);
    } catch {
      // ignore
    }
    setActiveView('pos');
    setMobileMenuOpen(false);
    notify('Anda telah keluar dari shift.', 'info');
  }, [notify]);

  const isAdmin = currentUser?.role === 'admin';

  // Ensure cashier cannot remain on admin-only view
  useEffect(() => {
    if (!isAdmin && activeView === 'settings') {
      setActiveView('pos');
    }
  }, [isAdmin, activeView]);

  // Today's quick summary for header
  const todayStats = useMemo(() => {
    const now = new Date();
    let revenue = 0;
    let count = 0;
    for (const tx of transactions) {
      if (tx.status === 'completed' && isSameDay(tx.createdAt, now)) {
        revenue += tx.total;
        count += 1;
      }
    }
    return { revenue, count };
  }, [transactions]);

  const lowStockCount = useMemo(
    () => products.filter((p) => p.stock <= p.minStock).length,
    [products]
  );

  // Cart & Order actions
  const handleAddToCart = useCallback(
    (product: Product) => {
      if (product.stock <= 0) {
        notify(`Stok "${product.name}" sedang habis.`, 'error');
        return;
      }
      setDraftCart((prev) => {
        const existing = prev.items.find((it) => it.productId === product.id);
        if (existing) {
          if (existing.qty >= product.stock) {
            notify(`Stok "${product.name}" hanya tersisa ${product.stock} ${product.unit}.`, 'warning');
            return prev;
          }
          return {
            ...prev,
            items: prev.items.map((it) =>
              it.productId === product.id ? { ...it, qty: it.qty + 1 } : it
            ),
          };
        }
        return {
          ...prev,
          items: [
            ...prev.items,
            {
              productId: product.id,
              sku: product.sku,
              name: product.name,
              unit: product.unit,
              costPrice: product.costPrice,
              price: product.price,
              qty: 1,
              discountMode: 'percent',
              discountValue: 0,
            },
          ],
        };
      });
    },
    [notify]
  );

  const handleHoldCurrentOrder = useCallback(() => {
    if (draftCart.items.length === 0) return;
    const label =
      draftCart.customerName.trim() || `Pesanan #${heldOrders.length + 1}`;
    const order: HeldOrder = {
      id: generateId('hold'),
      label,
      customerName: draftCart.customerName,
      note: draftCart.note,
      items: draftCart.items,
      discountMode: draftCart.discountMode,
      discountValue: draftCart.discountValue,
      taxEnabled: draftCart.taxEnabled,
      createdAt: new Date().toISOString(),
      cashierName: currentUser?.name ?? 'Kasir',
    };
    setHeldOrders((prev) => [order, ...prev]);
    setDraftCart({ ...EMPTY_DRAFT_CART, taxEnabled: settings.taxEnabledDefault });
    notify(`Pesanan "${label}" ditahan sementara.`, 'info');
  }, [draftCart, heldOrders.length, currentUser?.name, settings.taxEnabledDefault, notify]);

  const handleRestoreHeldOrder = useCallback(
    (orderId: string) => {
      const target = heldOrders.find((o) => o.id === orderId);
      if (!target) return;

      // Clamp restored qty against current stock so checkout stays valid
      const stockMap = new Map(products.map((p) => [p.id, p]));
      const validItems = target.items
        .map((it) => {
          const prod = stockMap.get(it.productId);
          if (!prod || prod.stock <= 0) return null;
          return {
            ...it,
            name: prod.name,
            price: prod.price,
            costPrice: prod.costPrice,
            qty: Math.min(it.qty, prod.stock),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      setHeldOrders((prev) => prev.filter((o) => o.id !== orderId));
      setDraftCart({
        items: validItems,
        discountMode: target.discountMode,
        discountValue: target.discountValue,
        taxEnabled: target.taxEnabled,
        customerName: target.customerName,
        note: target.note,
        paymentMethod: 'tunai',
      });
      notify(`Pesanan "${target.label}" dimuat kembali ke keranjang.`, 'success');
    },
    [heldOrders, products, notify]
  );

  const handleDeleteHeldOrder = useCallback(
    (orderId: string) => {
      setHeldOrders((prev) => prev.filter((o) => o.id !== orderId));
      notify('Pesanan tertahan dihapus.', 'info');
    },
    [notify]
  );

  const handleCheckout = useCallback(
    (amountPaidRaw: number): boolean => {
      if (draftCart.items.length === 0) {
        notify('Keranjang masih kosong.', 'error');
        return false;
      }

      const totals = calculateCartTotals(
        draftCart.items,
        draftCart.discountMode,
        draftCart.discountValue,
        draftCart.taxEnabled,
        settings.taxRate
      );

      // Verify stock availability
      const stockMap = new Map(products.map((p) => [p.id, p]));
      for (const item of draftCart.items) {
        const prod = stockMap.get(item.productId);
        if (!prod || prod.stock < item.qty) {
          notify(`Stok "${item.name}" tidak mencukupi.`, 'error');
          return false;
        }
      }

      const amountPaid =
        draftCart.paymentMethod === 'tunai' ? amountPaidRaw : totals.total;
      if (amountPaid < totals.total) {
        notify('Nominal uang bayar kurang dari total belanja.', 'error');
        return false;
      }

      const nowIso = new Date().toISOString();
      const todayCount = transactions.filter((t) => isSameDay(t.createdAt, new Date())).length;
      const invoiceNo = generateInvoiceNo(todayCount);
      const actorName = currentUser?.name ?? 'Kasir';

      const txItems = draftCart.items.map((item) => {
        const disc = calculateItemDiscount(item);
        return {
          productId: item.productId,
          sku: item.sku,
          name: item.name,
          unit: item.unit,
          costPrice: item.costPrice,
          price: item.price,
          qty: item.qty,
          discountAmount: disc,
          lineTotal: item.price * item.qty - disc,
        };
      });

      const newTx: Transaction = {
        id: generateId('tx'),
        invoiceNo,
        createdAt: nowIso,
        cashierId: currentUser?.id ?? 'usr_kasir',
        cashierName: actorName,
        customerName: draftCart.customerName.trim(),
        note: draftCart.note.trim(),
        items: txItems,
        subtotal: totals.subtotal,
        itemDiscountTotal: totals.itemDiscountTotal,
        cartDiscountMode: draftCart.discountMode,
        cartDiscountValue: draftCart.discountValue,
        cartDiscountAmount: totals.cartDiscountAmount,
        taxRate: totals.taxRate,
        taxAmount: totals.taxAmount,
        total: totals.total,
        totalCost: totals.totalCost,
        profit: totals.profit,
        paymentMethod: draftCart.paymentMethod,
        amountPaid,
        change: amountPaid - totals.total,
        status: 'completed',
      };

      // Deduct stock and record stock movements
      const newMovements: StockMovement[] = [];
      const soldMap = new Map(draftCart.items.map((i) => [i.productId, i.qty]));
      setProducts((prev) =>
        prev.map((prod) => {
          const qtySold = soldMap.get(prod.id);
          if (!qtySold) return prod;
          const after = Math.max(0, prod.stock - qtySold);
          newMovements.push({
            id: generateId('mov'),
            productId: prod.id,
            productName: prod.name,
            sku: prod.sku,
            type: 'sale',
            qtyDelta: -qtySold,
            beforeStock: prod.stock,
            afterStock: after,
            note: `Nota ${invoiceNo}`,
            actorName,
            createdAt: nowIso,
          });
          return { ...prod, stock: after, updatedAt: nowIso };
        })
      );

      setStockMovements((prev) => [...newMovements, ...prev].slice(0, 500));
      setTransactions((prev) => [newTx, ...prev]);
      setDraftCart({ ...EMPTY_DRAFT_CART, taxEnabled: settings.taxEnabledDefault });
      setReceiptTx(newTx);
      notify(`Transaksi ${invoiceNo} berhasil disimpan.`, 'success');
      return true;
    },
    [draftCart, settings.taxRate, settings.taxEnabledDefault, products, transactions, currentUser, notify]
  );

  // Inventory actions
  const handleSaveProduct = useCallback(
    (data: Omit<Product, 'id' | 'updatedAt'>, existingId?: string) => {
      const nowIso = new Date().toISOString();
      const actorName = currentUser?.name ?? 'Admin';

      if (existingId) {
        const prevProd = products.find((p) => p.id === existingId);
        setProducts((prev) =>
          prev.map((p) => (p.id === existingId ? { ...p, ...data, updatedAt: nowIso } : p))
        );
        // Sync active cart item details
        setDraftCart((prev) => ({
          ...prev,
          items: prev.items
            .map((it) =>
              it.productId === existingId
                ? {
                    ...it,
                    sku: data.sku,
                    name: data.name,
                    unit: data.unit,
                    costPrice: data.costPrice,
                    price: data.price,
                    qty: Math.min(it.qty, data.stock),
                  }
                : it
            )
            .filter((it) => it.qty > 0),
        }));
        if (prevProd && prevProd.stock !== data.stock) {
          setStockMovements((prev) => [
            {
              id: generateId('mov'),
              productId: existingId,
              productName: data.name,
              sku: data.sku,
              type: 'adjustment',
              qtyDelta: data.stock - prevProd.stock,
              beforeStock: prevProd.stock,
              afterStock: data.stock,
              note: 'Edit produk',
              actorName,
              createdAt: nowIso,
            },
            ...prev,
          ]);
        }
        notify(`Produk "${data.name}" diperbarui.`, 'success');
      } else {
        const newProd: Product = {
          ...data,
          id: generateId('prod'),
          updatedAt: nowIso,
        };
        setProducts((prev) => [newProd, ...prev]);
        if (newProd.stock > 0) {
          setStockMovements((prev) => [
            {
              id: generateId('mov'),
              productId: newProd.id,
              productName: newProd.name,
              sku: newProd.sku,
              type: 'initial',
              qtyDelta: newProd.stock,
              beforeStock: 0,
              afterStock: newProd.stock,
              note: 'Produk baru ditambahkan',
              actorName,
              createdAt: nowIso,
            },
            ...prev,
          ]);
        }
        notify(`Produk "${data.name}" ditambahkan ke katalog.`, 'success');
      }
    },
    [currentUser?.name, products, notify]
  );

  const handleDeleteProduct = useCallback(
    (id: string) => {
      const target = products.find((p) => p.id === id);
      setProducts((prev) => prev.filter((p) => p.id !== id));
      setDraftCart((prev) => ({
        ...prev,
        items: prev.items.filter((it) => it.productId !== id),
      }));
      notify(`Produk "${target?.name ?? ''}" dihapus.`, 'info');
    },
    [products, notify]
  );

  const handleAdjustStock = useCallback(
    (
      productId: string,
      mode: 'restock' | 'subtract' | 'set',
      qty: number,
      note: string
    ) => {
      const target = products.find((p) => p.id === productId);
      if (!target) return;
      const nowIso = new Date().toISOString();
      const actorName = currentUser?.name ?? 'Admin';
      const afterStock =
        mode === 'restock'
          ? target.stock + qty
          : mode === 'subtract'
          ? Math.max(0, target.stock - qty)
          : Math.max(0, qty);
      const delta = afterStock - target.stock;

      setProducts((prev) =>
        prev.map((p) =>
          p.id === productId ? { ...p, stock: afterStock, updatedAt: nowIso } : p
        )
      );
      setStockMovements((prev) => [
        {
          id: generateId('mov'),
          productId: target.id,
          productName: target.name,
          sku: target.sku,
          type: mode === 'restock' ? 'restock' : 'adjustment',
          qtyDelta: delta,
          beforeStock: target.stock,
          afterStock,
          note: note || (mode === 'restock' ? 'Restok masuk' : mode === 'set' ? 'Stok opname' : 'Pengurangan stok'),
          actorName,
          createdAt: nowIso,
        },
        ...prev,
      ]);
      notify(`Stok "${target.name}" diperbarui menjadi ${afterStock} ${target.unit}.`, 'success');
    },
    [products, currentUser?.name, notify]
  );

  // Void / Refund transaction (restores stock)
  const handleVoidTransaction = useCallback(
    (txId: string, reason: string) => {
      const target = transactions.find((t) => t.id === txId);
      if (!target || target.status === 'voided') return;
      const nowIso = new Date().toISOString();
      const actorName = currentUser?.name ?? 'Admin';

      setTransactions((prev) =>
        prev.map((t) =>
          t.id === txId
            ? {
                ...t,
                status: 'voided',
                voidReason: reason,
                voidedAt: nowIso,
                voidedBy: actorName,
              }
            : t
        )
      );

      const refundMap = new Map(target.items.map((i) => [i.productId, i.qty]));
      const newMovements: StockMovement[] = [];
      setProducts((prev) =>
        prev.map((prod) => {
          const qtyBack = refundMap.get(prod.id);
          if (!qtyBack) return prod;
          const after = prod.stock + qtyBack;
          newMovements.push({
            id: generateId('mov'),
            productId: prod.id,
            productName: prod.name,
            sku: prod.sku,
            type: 'refund',
            qtyDelta: qtyBack,
            beforeStock: prod.stock,
            afterStock: after,
            note: `Pembatalan ${target.invoiceNo}: ${reason}`,
            actorName,
            createdAt: nowIso,
          });
          return { ...prod, stock: after, updatedAt: nowIso };
        })
      );
      if (newMovements.length > 0) {
        setStockMovements((prev) => [...newMovements, ...prev].slice(0, 500));
      }
      notify(`Transaksi ${target.invoiceNo} dibatalkan dan stok dikembalikan.`, 'info');
    },
    [transactions, currentUser?.name, notify]
  );

  // Settings & Backup handlers
  const handleSaveSettings = useCallback(
    (next: StoreSettings) => {
      setSettings(next);
      notify('Pengaturan toko berhasil disimpan.', 'success');
    },
    [notify]
  );

  const handleChangeReceiptWidth = useCallback((width: ReceiptWidth) => {
    setSettings((prev) => ({ ...prev, receiptWidth: width }));
  }, []);

  const handleRestoreBackup = useCallback(
    (payload: BackupPayload) => {
      setSettings(payload.settings);
      setProducts(payload.products);
      setTransactions(payload.transactions);
      setStockMovements(payload.stockMovements);
      setUsers(payload.users);
      notify('Seluruh data berhasil dipulihkan dari file backup.', 'success');
    },
    [notify]
  );

  const handleResetHistory = useCallback(() => {
    setTransactions([]);
    notify('Seluruh riwayat transaksi telah dikosongkan.', 'info');
  }, [notify]);

  const handleResetAllDemo = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
    setProducts(createDefaultProducts());
    setTransactions(createSeedTransactions());
    setStockMovements([]);
    setDraftCart({ ...EMPTY_DRAFT_CART, taxEnabled: false });
    setHeldOrders([]);
    notify('Data dikembalikan ke contoh awal.', 'info');
  }, [notify]);

  const handlePrintReceipt = useCallback((tx: Transaction) => {
    setPrintPayload({ kind: 'receipt', transaction: tx });
  }, []);

  const handlePrintReport = useCallback(
    (title: string, periodLabel: string, txs: Transaction[]) => {
      setPrintPayload({ kind: 'report', title, periodLabel, transactions: txs });
    },
    []
  );

  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  const activeNavMeta = visibleNav.find((n) => n.id === activeView) ?? visibleNav[0];

  if (!usersReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center text-sm text-slate-500">
        Memuat aplikasi...
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        <LoginScreen
          settings={settings}
          users={users}
          theme={theme}
          chromeTheme={chromeTheme}
          onToggleTheme={toggleTheme}
          onLogin={handleLogin}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <>
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
        {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 border-r flex flex-col justify-between transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${
          isMaroon
            ? 'bg-gradient-to-b from-maroon-800 via-maroon-900 to-maroon-950 border-gold-500/30 text-white'
            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
        }`}
      >
        <div className="flex flex-col flex-1 min-h-0">
          {/* Brand */}
          <div
            className={`h-16 px-5 border-b flex items-center justify-between gap-2 shrink-0 ${
              isMaroon ? 'border-gold-500/25' : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  isMaroon ? 'bg-gold-500 text-maroon-950' : 'bg-blue-600 text-white'
                }`}
              >
                <Store className="w-4 h-4" />
              </div>
              <span
                className={`text-sm font-bold tracking-tight truncate ${
                  isMaroon ? 'text-gold-200' : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {settings.storeName}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className={`lg:hidden p-1 ${
                isMaroon
                  ? 'text-gold-300 hover:text-white'
                  : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
              }`}
              aria-label="Tutup menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Nav Links */}
          <nav className="p-3 space-y-1 flex-1 overflow-y-auto">
            {visibleNav.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveView(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                    isMaroon
                      ? active
                        ? 'bg-gold-500 text-maroon-950 font-semibold'
                        : 'text-rose-100/85 hover:bg-maroon-700/70 hover:text-gold-200'
                      : active
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </span>
                  {item.id === 'inventory' && lowStockCount > 0 && (
                    <span
                      className={`text-[11px] font-mono tabular-nums font-semibold ${
                        isMaroon
                          ? active
                            ? 'text-maroon-900'
                            : 'text-gold-300'
                          : active
                          ? 'text-blue-100'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {lowStockCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* User Footer */}
        <div
          className={`p-3.5 border-t space-y-3 shrink-0 ${
            isMaroon ? 'border-gold-500/25 bg-maroon-950/40' : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          <div className="px-2">
            <p
              className={`text-xs font-semibold truncate ${
                isMaroon ? 'text-gold-200' : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {currentUser.name}
            </p>
            <p
              className={`text-[11px] ${
                isMaroon ? 'text-rose-100/70' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {isAdmin ? 'Admin' : 'Kasir'} · {currentUser.username}
            </p>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className={`w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              isMaroon
                ? 'text-gold-200 bg-maroon-800/80 border-gold-500/40 hover:bg-maroon-700 hover:border-gold-400'
                : 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-900 hover:bg-rose-100 dark:hover:bg-rose-950'
            }`}
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar Shift
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header
          className={`sticky top-0 z-30 h-16 px-4 sm:px-6 backdrop-blur-sm border-b flex items-center justify-between gap-4 ${
            isMaroon
              ? 'bg-maroon-800/95 border-gold-500/35 text-white'
              : 'bg-white/95 dark:bg-slate-900/95 border-slate-200 dark:border-slate-800'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className={`lg:hidden p-2 -ml-2 rounded-lg ${
                isMaroon
                  ? 'text-gold-300 hover:bg-maroon-700'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1
                className={`text-base font-bold truncate ${
                  isMaroon ? 'text-gold-200' : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {activeNavMeta.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div
              className={`hidden sm:flex items-center gap-2 text-xs ${
                isMaroon ? 'text-rose-100/80' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <span>Hari ini</span>
              <span aria-hidden="true">·</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  isMaroon ? 'text-gold-300' : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {formatRupiah(todayStats.revenue)}
              </span>
              <span
                className={`hidden md:inline ${
                  isMaroon ? 'text-rose-100/65' : 'text-slate-400'
                }`}
              >
                ({todayStats.count} nota)
              </span>
            </div>

            <button
              type="button"
              onClick={toggleChromeTheme}
              className={`p-2 rounded-xl border transition-colors ${
                isMaroon
                  ? 'border-gold-500/40 bg-maroon-900/80 text-gold-300 hover:bg-maroon-700'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title={isMaroon ? 'Ganti panel ke tema Klasik' : 'Ganti panel ke Maroon & Gold'}
              aria-label={isMaroon ? 'Ganti panel ke tema Klasik' : 'Ganti panel ke Maroon & Gold'}
            >
              <Palette className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className={`p-2 rounded-xl border transition-colors ${
                isMaroon
                  ? 'border-gold-500/40 bg-maroon-900/80 text-gold-300 hover:bg-maroon-700'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title={theme === 'dark' ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}
              aria-label={theme === 'dark' ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Active View Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          {activeView === 'pos' && (
            <PosTerminalView
              products={products}
              settings={settings}
              draftCart={draftCart}
              heldOrders={heldOrders}
              chromeTheme={chromeTheme}
              onUpdateDraft={setDraftCart}
              onAddToCart={handleAddToCart}
              onHoldCurrentOrder={handleHoldCurrentOrder}
              onRestoreHeldOrder={handleRestoreHeldOrder}
              onDeleteHeldOrder={handleDeleteHeldOrder}
              onCheckout={handleCheckout}
              onNotify={notify}
            />
          )}

          {activeView === 'inventory' && (
            <InventoryView
              products={products}
              movements={stockMovements}
              settings={settings}
              isAdmin={isAdmin}
              onSaveProduct={handleSaveProduct}
              onDeleteProduct={handleDeleteProduct}
              onAdjustStock={handleAdjustStock}
              onNotify={notify}
            />
          )}

          {activeView === 'history' && (
            <HistoryView
              transactions={transactions}
              isAdmin={isAdmin}
              onViewReceipt={setReceiptTx}
              onVoidTransaction={handleVoidTransaction}
              onPrintReport={handlePrintReport}
              onNotify={notify}
            />
          )}

          {activeView === 'reports' && (
            <ReportsView transactions={transactions} products={products} />
          )}

          {activeView === 'settings' && isAdmin && (
            <SettingsView
              settings={settings}
              users={users}
              currentUser={currentUser}
              products={products}
              transactions={transactions}
              stockMovements={stockMovements}
              theme={theme}
              chromeTheme={chromeTheme}
              onToggleTheme={toggleTheme}
              onToggleChromeTheme={toggleChromeTheme}
              onSaveSettings={handleSaveSettings}
              onSaveUsers={setUsers}
              onRestoreBackup={handleRestoreBackup}
              onResetHistory={handleResetHistory}
              onResetAllDemo={handleResetAllDemo}
              onNotify={notify}
            />
          )}
        </main>

        <footer
          className={`px-4 sm:px-6 py-4 border-t text-center text-xs ${
            isMaroon
              ? 'bg-maroon-900 border-gold-500/35 text-rose-100/85'
              : 'border-slate-200/80 dark:border-slate-800/80 text-slate-500 dark:text-slate-400'
          }`}
        >
          Powered By{' '}
          <a
            href="https://mesindigital.web.id"
            target="_blank"
            rel="noopener noreferrer"
            className={`font-medium underline underline-offset-2 transition-colors ${
              isMaroon
                ? 'text-gold-400 hover:text-gold-300'
                : 'text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400'
            }`}
          >
            Radena Digital (mesindigital.web.id)
          </a>{' '}
          | Your Alternative Digital Solutions
        </footer>
      </div>
      </div>

      {/* Modals & Notifications */}
      <ReceiptModal
        transaction={receiptTx}
        settings={settings}
        onClose={() => setReceiptTx(null)}
        onPrint={handlePrintReceipt}
        onChangeReceiptWidth={handleChangeReceiptWidth}
        onNotify={notify}
      />
      <PrintPortal payload={printPayload} settings={settings} />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
