import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  sendEmailVerification,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BarChart3,
  Cloud,
  Database,
  History,
  Loader2,
  LogOut,
  MailCheck,
  Menu,
  Moon,
  Package,
  Palette,
  RefreshCw,
  Settings,
  ShoppingCart,
  Store,
  Sun,
  UserX,
  X,
} from 'lucide-react';
import type {
  AppView,
  BackupPayload,
  ChromeTheme,
  DraftCartState,
  HeldOrder,
  PrintPayload,
  Product,
  ReceiptWidth,
  SessionUser,
  StockMovement,
  StoreSettings,
  ThemeMode,
  ToastMessage,
  Transaction,
  UserProfile,
  UserRole,
} from './types/pos';
import { DEFAULT_SETTINGS, createDefaultProducts } from './data/defaults';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  STORE_ID,
  auth,
  clampNumber,
  clampText,
  db,
  handleFirestoreError,
  isQuotaExceededError,
  sanitizeFirestoreId,
  testConnection,
  toIsoString,
} from './firebase';
import {
  EMPTY_DRAFT_CART,
  STORAGE_KEYS,
  loadChromeTheme,
  loadDraftCart,
  loadHeldOrders,
  loadInitialSettings,
  loadTheme,
  readJSON,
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

const BATCH_LIMIT = 400;

function readSavedReceiptWidth(): ReceiptWidth | null {
  try {
    const val = localStorage.getItem(STORAGE_KEYS.RECEIPT_WIDTH_OVERRIDE);
    if (val === '58' || val === '80') return val;
  } catch {
    // ignore
  }
  return null;
}

function readLocalMigrationData() {
  const products = readJSON<Product[]>(STORAGE_KEYS.PRODUCTS, []);
  const transactions = readJSON<Transaction[]>(STORAGE_KEYS.TRANSACTIONS, []);
  const movements = readJSON<StockMovement[]>(STORAGE_KEYS.MOVEMENTS, []);
  const settings = readJSON<StoreSettings | null>(STORAGE_KEYS.SETTINGS, null);
  return {
    products: Array.isArray(products) ? products : [],
    transactions: Array.isArray(transactions) ? transactions : [],
    movements: Array.isArray(movements) ? movements : [],
    settings,
  };
}

function sanitizeProductPayload(
  data: Omit<Product, 'id' | 'updatedAt' | 'createdBy'>,
  actorUid: string,
  includeCreateFields: boolean
) {
  const base = {
    sku: clampText(data.sku, 64) || 'SKU-001',
    name: clampText(data.name, 160) || 'Produk',
    category: clampText(data.category, 80) || 'Lainnya',
    unit: clampText(data.unit, 32) || 'pcs',
    costPrice: clampNumber(data.costPrice, 0, 1_000_000_000),
    price: clampNumber(data.price, 0, 1_000_000_000),
    stock: clampNumber(data.stock, 0, 100_000_000),
    minStock: clampNumber(data.minStock, 0, 100_000_000),
    updatedAt: serverTimestamp(),
  };
  if (includeCreateFields) {
    return {
      ...base,
      createdBy: sanitizeFirestoreId(actorUid, 'usr'),
      createdAt: serverTimestamp(),
    };
  }
  return base;
}

function sanitizeSettingsPayload(next: StoreSettings, actorUid: string, seeded = true) {
  const cleanCategories = Array.isArray(next.categories)
    ? next.categories
        .map((c) => clampText(c, 80))
        .filter((c) => c.length > 0)
        .slice(0, 50)
    : [];
  return {
    storeName: clampText(next.storeName, 120) || DEFAULT_SETTINGS.storeName,
    storeAddress: clampText(next.storeAddress, 300),
    storePhone: clampText(next.storePhone, 40),
    receiptFooter: clampText(next.receiptFooter, 300),
    taxEnabledDefault: Boolean(next.taxEnabledDefault),
    taxRate: clampNumber(next.taxRate, 0, 100),
    receiptWidth: next.receiptWidth === '80' ? '80' : '58',
    categories: cleanCategories.length > 0 ? cleanCategories : ['Lainnya'],
    seeded,
    updatedBy: sanitizeFirestoreId(actorUid, 'usr'),
    updatedAt: serverTimestamp(),
  };
}

function sanitizeMovementPayload(
  mov: {
    productId: string;
    productName: string;
    sku: string;
    type: StockMovement['type'];
    qtyDelta: number;
    beforeStock: number;
    afterStock: number;
    note: string;
    actorName: string;
    occurredAt: string;
  },
  actorUid: string
) {
  return {
    productId: sanitizeFirestoreId(mov.productId, 'prod'),
    productName: clampText(mov.productName, 160) || 'Produk',
    sku: clampText(mov.sku, 64) || 'SKU',
    type: mov.type,
    qtyDelta: clampNumber(mov.qtyDelta, -100_000_000, 100_000_000),
    beforeStock: clampNumber(mov.beforeStock, 0, 100_000_000),
    afterStock: clampNumber(mov.afterStock, 0, 100_000_000),
    note: clampText(mov.note, 300),
    actorId: sanitizeFirestoreId(actorUid, 'usr'),
    actorName: clampText(mov.actorName, 120) || 'Kasir',
    occurredAt: clampText(mov.occurredAt, 40) || new Date().toISOString(),
    createdAt: serverTimestamp(),
  };
}

function sanitizeCompletedTxPayload(tx: Transaction, cashierUid: string) {
  const safeItems = (Array.isArray(tx.items) ? tx.items : []).slice(0, 100).map((item) => ({
    productId: sanitizeFirestoreId(item.productId, 'prod'),
    sku: clampText(item.sku, 64) || 'SKU',
    name: clampText(item.name, 160) || 'Produk',
    unit: clampText(item.unit, 32) || 'pcs',
    costPrice: clampNumber(item.costPrice, 0, 1_000_000_000),
    price: clampNumber(item.price, 0, 1_000_000_000),
    qty: clampNumber(item.qty, 1, 1_000_000, 1),
    discountAmount: clampNumber(item.discountAmount, 0, 1_000_000_000),
    lineTotal: clampNumber(item.lineTotal, 0, 1_000_000_000),
  }));
  const total = clampNumber(tx.total, 0, 10_000_000_000);
  const amountPaid = Math.max(total, clampNumber(tx.amountPaid, 0, 10_000_000_000));
  return {
    invoiceNo: clampText(tx.invoiceNo, 64) || generateInvoiceNo(0),
    occurredAt: clampText(tx.createdAt, 40) || new Date().toISOString(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    cashierId: sanitizeFirestoreId(cashierUid, 'usr'),
    cashierName: clampText(tx.cashierName, 120) || 'Kasir',
    customerName: clampText(tx.customerName, 120),
    note: clampText(tx.note, 300),
    items: safeItems,
    subtotal: clampNumber(tx.subtotal, 0, 10_000_000_000),
    itemDiscountTotal: clampNumber(tx.itemDiscountTotal, 0, 10_000_000_000),
    cartDiscountMode: tx.cartDiscountMode === 'nominal' ? 'nominal' : 'percent',
    cartDiscountValue: clampNumber(tx.cartDiscountValue, 0, 10_000_000_000),
    cartDiscountAmount: clampNumber(tx.cartDiscountAmount, 0, 10_000_000_000),
    taxRate: clampNumber(tx.taxRate, 0, 100),
    taxAmount: clampNumber(tx.taxAmount, 0, 10_000_000_000),
    total,
    totalCost: clampNumber(tx.totalCost, 0, 10_000_000_000),
    profit: clampNumber(tx.profit, -10_000_000_000, 10_000_000_000),
    paymentMethod: (['tunai', 'qris', 'transfer', 'kartu'] as const).includes(tx.paymentMethod)
      ? tx.paymentMethod
      : 'tunai',
    amountPaid,
    change: clampNumber(amountPaid - total, 0, 10_000_000_000),
    status: 'completed' as const,
  };
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [chromeTheme, setChromeTheme] = useState<ChromeTheme>(() => loadChromeTheme());
  const isMaroon = chromeTheme === 'maroon-gold';

  // Auth & Profile state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [needsVerification, setNeedsVerification] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);

  // Store & Firestore live data
  const [settings, setSettings] = useState<StoreSettings>(() => {
    const initial = loadInitialSettings();
    const override = readSavedReceiptWidth();
    return override ? { ...initial, receiptWidth: override } : initial;
  });
  const [storeInitialized, setStoreInitialized] = useState(true);
  const [products, setProducts] = useState<Product[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [staffProfiles, setStaffProfiles] = useState<UserProfile[]>([]);
  const [cloudBusy, setCloudBusy] = useState(false);

  // Per-device UI / Draft state (stays in localStorage for instant responsiveness & zero quota waste)
  const [draftCart, setDraftCart] = useState<DraftCartState>(() =>
    loadDraftCart(DEFAULT_SETTINGS.taxEnabledDefault)
  );
  const [heldOrders, setHeldOrders] = useState<HeldOrder[]>(() => loadHeldOrders());
  const [activeView, setActiveView] = useState<AppView>('pos');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [receiptTx, setReceiptTx] = useState<Transaction | null>(null);
  const [printPayload, setPrintPayload] = useState<PrintPayload | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [localSnapshotTick, setLocalSnapshotTick] = useState(0);
  const localMigrationSummary = useMemo(() => {
    const data = readLocalMigrationData();
    return {
      productsCount: data.products.length,
      transactionsCount: data.transactions.length,
      movementsCount: data.movements.length,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localSnapshotTick]);

  const notify = useCallback(
    (message: string, type: ToastMessage['type'] = 'success') => {
      const id = generateId('toast');
      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const reportError = useCallback(
    (error: unknown, op: OperationType, path: string, friendlyMessage: string) => {
      if (isQuotaExceededError(error)) {
        notify(
          'Kuota harian database cloud sudah tercapai. Kuota akan reset otomatis besok.',
          'error'
        );
      } else {
        notify(friendlyMessage, 'error');
      }
      try {
        handleFirestoreError(error, op, path);
      } catch {
        // Error already logged cleanly as structured FirestoreErrorInfo JSON
      }
    },
    [notify]
  );

  // Startup Firestore connectivity probe
  useEffect(() => {
    void testConnection();
  }, []);

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setUserProfile(null);
        setProducts([]);
        setTransactions([]);
        setStockMovements([]);
        setStaffProfiles([]);
        setProfileLoading(false);
        setNeedsVerification(false);
      } else {
        setAuthError('');
      }
    });
    return unsubscribe;
  }, []);

  // Ensure & subscribe to current user's /users/{uid} profile
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    const uid = firebaseUser.uid;
    const userPath = `users/${uid}`;
    const userRef = doc(db, 'users', uid);
    const isOwnerEmail =
      Boolean(firebaseUser.emailVerified) &&
      firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

    if (!firebaseUser.emailVerified) {
      setNeedsVerification(true);
      setProfileLoading(false);
      return;
    }
    setNeedsVerification(false);

    let active = true;
    let unsubscribeSnapshot: (() => void) | null = null;
    setProfileLoading(true);

    const bootstrapProfile = async () => {
      try {
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          await setDoc(userRef, {
            email: clampText(firebaseUser.email, 254),
            displayName: clampText(
              firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Pengguna',
              120
            ),
            photoURL: clampText(firebaseUser.photoURL || '', 500),
            role: isOwnerEmail ? 'admin' : 'kasir',
            active: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        if (active) {
          reportError(err, OperationType.WRITE, userPath, 'Gagal memuat profil akun.');
          setProfileLoading(false);
        }
        return;
      }

      if (!active) return;

      unsubscribeSnapshot = onSnapshot(
        userRef,
        (docSnap) => {
          if (!docSnap.exists()) {
            setUserProfile(null);
          } else {
            const d = docSnap.data();
            const roleValue: UserRole =
              isOwnerEmail || d.role === 'admin' ? 'admin' : 'kasir';
            setUserProfile({
              uid: docSnap.id,
              email: String(d.email ?? firebaseUser.email ?? ''),
              displayName: String(d.displayName ?? firebaseUser.displayName ?? 'Pengguna'),
              photoURL: String(d.photoURL ?? ''),
              role: roleValue,
              active: isOwnerEmail ? true : Boolean(d.active),
              createdAt: toIsoString(d.createdAt),
              updatedAt: toIsoString(d.updatedAt),
            });
          }
          setProfileLoading(false);
        },
        (err) => {
          setProfileLoading(false);
          reportError(err, OperationType.GET, userPath, 'Gagal menyinkronkan profil pengguna.');
        }
      );
    };

    void bootstrapProfile();

    return () => {
      active = false;
      if (unsubscribeSnapshot) unsubscribeSnapshot();
    };
  }, [authReady, firebaseUser, needsVerification, reportError]);

  const isBootstrappedAdmin =
    Boolean(firebaseUser?.emailVerified) &&
    firebaseUser?.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
  const isAdmin = isBootstrappedAdmin || userProfile?.role === 'admin';
  const isActiveStaff = Boolean(userProfile && (userProfile.active || isBootstrappedAdmin));
  const currentUid = firebaseUser?.uid ?? '';

  const currentUser: SessionUser | null = useMemo(() => {
    if (!firebaseUser || !userProfile) return null;
    return {
      id: firebaseUser.uid,
      username: userProfile.email.split('@')[0] || 'staf',
      name: userProfile.displayName,
      role: isAdmin ? 'admin' : 'kasir',
      email: userProfile.email,
      photoURL: userProfile.photoURL,
    };
  }, [firebaseUser, userProfile, isAdmin]);

  // Live Firestore subscriptions (gated on authReady + active staff + bounded limits)
  useEffect(() => {
    if (!authReady || !currentUid || !isActiveStaff) return;

    const storePath = `stores/${STORE_ID}`;
    const unsubStore = onSnapshot(
      doc(db, 'stores', STORE_ID),
      (snap) => {
        if (!snap.exists()) {
          setStoreInitialized(false);
          return;
        }
        setStoreInitialized(true);
        const d = snap.data();
        const widthOverride = readSavedReceiptWidth();
        setSettings({
          storeName: String(d.storeName ?? DEFAULT_SETTINGS.storeName),
          storeAddress: String(d.storeAddress ?? DEFAULT_SETTINGS.storeAddress),
          storePhone: String(d.storePhone ?? DEFAULT_SETTINGS.storePhone),
          receiptFooter: String(d.receiptFooter ?? DEFAULT_SETTINGS.receiptFooter),
          taxEnabledDefault: Boolean(d.taxEnabledDefault),
          taxRate: Number(d.taxRate ?? 11),
          receiptWidth: widthOverride ?? (d.receiptWidth === '80' ? '80' : '58'),
          categories:
            Array.isArray(d.categories) && d.categories.length > 0
              ? d.categories.map(String)
              : DEFAULT_SETTINGS.categories,
        });
      },
      (err) => {
        reportError(err, OperationType.GET, storePath, 'Gagal memuat pengaturan toko.');
      }
    );

    const productsPath = `stores/${STORE_ID}/products`;
    const unsubProducts = onSnapshot(
      query(collection(db, 'stores', STORE_ID, 'products'), limit(200)),
      (snap) => {
        const list: Product[] = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              sku: String(d.sku ?? ''),
              name: String(d.name ?? ''),
              category: String(d.category ?? 'Lainnya'),
              unit: String(d.unit ?? 'pcs'),
              costPrice: Number(d.costPrice ?? 0),
              price: Number(d.price ?? 0),
              stock: Number(d.stock ?? 0),
              minStock: Number(d.minStock ?? 0),
              createdBy: String(d.createdBy ?? ''),
              updatedAt: toIsoString(d.updatedAt),
            };
          })
          .sort((a, b) => a.name.localeCompare(b.name, 'id'));
        setProducts(list);
      },
      (err) => {
        reportError(err, OperationType.LIST, productsPath, 'Gagal memuat katalog produk.');
      }
    );

    const txPath = `stores/${STORE_ID}/transactions`;
    const txQuery = isAdmin
      ? query(collection(db, 'stores', STORE_ID, 'transactions'), orderBy('createdAt', 'desc'), limit(200))
      : query(
          collection(db, 'stores', STORE_ID, 'transactions'),
          where('cashierId', '==', currentUid),
          limit(200)
        );
    const unsubTransactions = onSnapshot(
      txQuery,
      (snap) => {
        const list: Transaction[] = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            const occurred =
              typeof d.occurredAt === 'string' && d.occurredAt.length >= 10
                ? d.occurredAt
                : toIsoString(d.createdAt);
            return {
              id: docSnap.id,
              invoiceNo: String(d.invoiceNo ?? ''),
              createdAt: occurred,
              cashierId: String(d.cashierId ?? ''),
              cashierName: String(d.cashierName ?? 'Kasir'),
              customerName: String(d.customerName ?? ''),
              note: String(d.note ?? ''),
              items: Array.isArray(d.items) ? d.items : [],
              subtotal: Number(d.subtotal ?? 0),
              itemDiscountTotal: Number(d.itemDiscountTotal ?? 0),
              cartDiscountMode: (d.cartDiscountMode === 'nominal' ? 'nominal' : 'percent') as 'nominal' | 'percent',
              cartDiscountValue: Number(d.cartDiscountValue ?? 0),
              cartDiscountAmount: Number(d.cartDiscountAmount ?? 0),
              taxRate: Number(d.taxRate ?? 0),
              taxAmount: Number(d.taxAmount ?? 0),
              total: Number(d.total ?? 0),
              totalCost: Number(d.totalCost ?? 0),
              profit: Number(d.profit ?? 0),
              paymentMethod: (['tunai', 'qris', 'transfer', 'kartu'] as const).includes(
                d.paymentMethod
              )
                ? d.paymentMethod
                : 'tunai',
              amountPaid: Number(d.amountPaid ?? 0),
              change: Number(d.change ?? 0),
              status: (d.status === 'voided' ? 'voided' : 'completed') as 'voided' | 'completed',
              voidReason: d.voidReason ? String(d.voidReason) : undefined,
              voidedAt: d.voidedAt ? toIsoString(d.voidedAt) : undefined,
              voidedBy: d.voidedBy ? String(d.voidedBy) : undefined,
            };
          })
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setTransactions(list);
      },
      (err) => {
        reportError(err, OperationType.LIST, txPath, 'Gagal memuat riwayat transaksi.');
      }
    );

    const movPath = `stores/${STORE_ID}/stockMovements`;
    const movQuery = isAdmin
      ? query(
          collection(db, 'stores', STORE_ID, 'stockMovements'),
          orderBy('createdAt', 'desc'),
          limit(200)
        )
      : query(
          collection(db, 'stores', STORE_ID, 'stockMovements'),
          where('actorId', '==', currentUid),
          limit(200)
        );
    const unsubMovements = onSnapshot(
      movQuery,
      (snap) => {
        const list: StockMovement[] = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            const occurred =
              typeof d.occurredAt === 'string' && d.occurredAt.length >= 10
                ? d.occurredAt
                : toIsoString(d.createdAt);
            return {
              id: docSnap.id,
              productId: String(d.productId ?? ''),
              productName: String(d.productName ?? ''),
              sku: String(d.sku ?? ''),
              type: (['sale', 'refund', 'restock', 'adjustment', 'initial'] as const).includes(
                d.type
              )
                ? d.type
                : 'adjustment',
              qtyDelta: Number(d.qtyDelta ?? 0),
              beforeStock: Number(d.beforeStock ?? 0),
              afterStock: Number(d.afterStock ?? 0),
              note: String(d.note ?? ''),
              actorId: String(d.actorId ?? ''),
              actorName: String(d.actorName ?? ''),
              createdAt: occurred,
            };
          })
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setStockMovements(list);
      },
      (err) => {
        reportError(err, OperationType.LIST, movPath, 'Gagal memuat log mutasi stok.');
      }
    );

    return () => {
      unsubStore();
      unsubProducts();
      unsubTransactions();
      unsubMovements();
    };
  }, [authReady, currentUid, isActiveStaff, isAdmin, reportError]);

  // Admin-only staff directory listener
  useEffect(() => {
    if (!authReady || !currentUid || !isAdmin || !isActiveStaff) {
      setStaffProfiles([]);
      return;
    }
    const unsubStaff = onSnapshot(
      query(collection(db, 'users'), limit(100)),
      (snap) => {
        const list: UserProfile[] = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              uid: docSnap.id,
              email: String(d.email ?? ''),
              displayName: String(d.displayName ?? 'Pengguna'),
              photoURL: String(d.photoURL ?? ''),
              role: (d.role === 'admin' ? 'admin' : 'kasir') as UserRole,
              active: Boolean(d.active),
              createdAt: toIsoString(d.createdAt),
              updatedAt: toIsoString(d.updatedAt),
            };
          })
          .sort((a, b) => a.displayName.localeCompare(b.displayName, 'id'));
        setStaffProfiles(list);
      },
      (err) => {
        reportError(err, OperationType.LIST, 'users', 'Gagal memuat daftar staf.');
      }
    );
    return unsubStaff;
  }, [authReady, currentUid, isAdmin, isActiveStaff, reportError]);

  // Sync dark class & chrome theme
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

  // Persist per-device draft cart & held orders only
  useEffect(() => {
    writeJSON(STORAGE_KEYS.DRAFT_CART, draftCart);
  }, [draftCart]);

  useEffect(() => {
    writeJSON(STORAGE_KEYS.HELD_ORDERS, heldOrders);
  }, [heldOrders]);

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

  const handleLogout = useCallback(async () => {
    try {
      await signOut(auth);
      setActiveView('pos');
      setMobileMenuOpen(false);
      notify('Anda telah keluar dari shift.', 'info');
    } catch {
      notify('Gagal keluar akun. Coba muat ulang halaman.', 'error');
    }
  }, [notify]);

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
            notify(
              `Stok "${product.name}" hanya tersisa ${product.stock} ${product.unit}.`,
              'warning'
            );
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
    const label = draftCart.customerName.trim() || `Pesanan #${heldOrders.length + 1}`;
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

  // Atomic Firestore checkout via writeBatch
  const handleCheckout = useCallback(
    (amountPaidRaw: number): boolean => {
      if (!currentUid || !currentUser) {
        notify('Silakan login terlebih dahulu.', 'error');
        return false;
      }
      if (!storeInitialized) {
        notify('Database toko belum diinisialisasi oleh Admin.', 'warning');
        return false;
      }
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
      const actorName = currentUser.name;
      const txId = sanitizeFirestoreId(generateId('tx'), 'tx');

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
        id: txId,
        invoiceNo,
        createdAt: nowIso,
        cashierId: currentUid,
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

      const batch = writeBatch(db);
      const txRef = doc(db, 'stores', STORE_ID, 'transactions', txId);
      batch.set(txRef, sanitizeCompletedTxPayload(newTx, currentUid));

      for (const item of draftCart.items) {
        const prod = stockMap.get(item.productId);
        if (!prod) continue;
        const afterStock = Math.max(0, prod.stock - item.qty);
        batch.update(doc(db, 'stores', STORE_ID, 'products', prod.id), {
          stock: afterStock,
          updatedAt: serverTimestamp(),
        });
        const movId = sanitizeFirestoreId(generateId('mov'), 'mov');
        batch.set(
          doc(db, 'stores', STORE_ID, 'stockMovements', movId),
          sanitizeMovementPayload(
            {
              productId: prod.id,
              productName: prod.name,
              sku: prod.sku,
              type: 'sale',
              qtyDelta: -item.qty,
              beforeStock: prod.stock,
              afterStock,
              note: `Nota ${invoiceNo}`,
              actorName,
              occurredAt: nowIso,
            },
            currentUid
          )
        );
      }

      setDraftCart({ ...EMPTY_DRAFT_CART, taxEnabled: settings.taxEnabledDefault });
      setReceiptTx(newTx);

      void batch
        .commit()
        .then(() => {
          notify(`Transaksi ${invoiceNo} tersimpan ke cloud.`, 'success');
        })
        .catch((err) => {
          reportError(
            err,
            OperationType.WRITE,
            `stores/${STORE_ID}/transactions/${txId}`,
            `Gagal menyimpan transaksi ${invoiceNo} ke cloud. Periksa koneksi & stok terbaru.`
          );
        });

      return true;
    },
    [
      currentUid,
      currentUser,
      storeInitialized,
      draftCart,
      settings.taxRate,
      settings.taxEnabledDefault,
      products,
      transactions,
      notify,
      reportError,
    ]
  );

  // Admin: ensure store doc exists helper before writing products
  const ensureStoreBatchDoc = useCallback(
    (batch: ReturnType<typeof writeBatch>) => {
      if (!storeInitialized && currentUid) {
        batch.set(
          doc(db, 'stores', STORE_ID),
          sanitizeSettingsPayload(settings, currentUid, true)
        );
      }
    },
    [storeInitialized, currentUid, settings]
  );

  // Inventory actions (Admin only)
  const handleSaveProduct = useCallback(
    (data: Omit<Product, 'id' | 'updatedAt'>, existingId?: string) => {
      if (!isAdmin || !currentUid || !currentUser) return;
      const nowIso = new Date().toISOString();
      const actorName = currentUser.name;
      const batch = writeBatch(db);
      ensureStoreBatchDoc(batch);

      if (existingId) {
        const prevProd = products.find((p) => p.id === existingId);
        const prodRef = doc(db, 'stores', STORE_ID, 'products', existingId);
        batch.update(prodRef, sanitizeProductPayload(data, currentUid, false));

        if (prevProd && prevProd.stock !== data.stock) {
          const movId = sanitizeFirestoreId(generateId('mov'), 'mov');
          batch.set(
            doc(db, 'stores', STORE_ID, 'stockMovements', movId),
            sanitizeMovementPayload(
              {
                productId: existingId,
                productName: data.name,
                sku: data.sku,
                type: 'adjustment',
                qtyDelta: data.stock - prevProd.stock,
                beforeStock: prevProd.stock,
                afterStock: data.stock,
                note: 'Edit produk',
                actorName,
                occurredAt: nowIso,
              },
              currentUid
            )
          );
        }

        // Sync active draft cart item details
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

        void batch
          .commit()
          .then(() => notify(`Produk "${data.name}" diperbarui.`, 'success'))
          .catch((err) =>
            reportError(
              err,
              OperationType.UPDATE,
              `stores/${STORE_ID}/products/${existingId}`,
              'Gagal memperbarui produk.'
            )
          );
      } else {
        const newId = sanitizeFirestoreId(generateId('prod'), 'prod');
        const prodRef = doc(db, 'stores', STORE_ID, 'products', newId);
        batch.set(prodRef, sanitizeProductPayload(data, currentUid, true));

        if (data.stock > 0) {
          const movId = sanitizeFirestoreId(generateId('mov'), 'mov');
          batch.set(
            doc(db, 'stores', STORE_ID, 'stockMovements', movId),
            sanitizeMovementPayload(
              {
                productId: newId,
                productName: data.name,
                sku: data.sku,
                type: 'initial',
                qtyDelta: data.stock,
                beforeStock: 0,
                afterStock: data.stock,
                note: 'Produk baru ditambahkan',
                actorName,
                occurredAt: nowIso,
              },
              currentUid
            )
          );
        }

        void batch
          .commit()
          .then(() => notify(`Produk "${data.name}" ditambahkan ke katalog.`, 'success'))
          .catch((err) =>
            reportError(
              err,
              OperationType.CREATE,
              `stores/${STORE_ID}/products/${newId}`,
              'Gagal menambahkan produk.'
            )
          );
      }
    },
    [isAdmin, currentUid, currentUser, products, ensureStoreBatchDoc, notify, reportError]
  );

  const handleDeleteProduct = useCallback(
    (id: string) => {
      if (!isAdmin) return;
      const target = products.find((p) => p.id === id);
      void deleteDoc(doc(db, 'stores', STORE_ID, 'products', id))
        .then(() => {
          setDraftCart((prev) => ({
            ...prev,
            items: prev.items.filter((it) => it.productId !== id),
          }));
          notify(`Produk "${target?.name ?? ''}" dihapus.`, 'info');
        })
        .catch((err) =>
          reportError(
            err,
            OperationType.DELETE,
            `stores/${STORE_ID}/products/${id}`,
            'Gagal menghapus produk.'
          )
        );
    },
    [isAdmin, products, notify, reportError]
  );

  const handleAdjustStock = useCallback(
    (productId: string, mode: 'restock' | 'subtract' | 'set', qty: number, note: string) => {
      if (!isAdmin || !currentUid || !currentUser) return;
      const target = products.find((p) => p.id === productId);
      if (!target) return;
      const nowIso = new Date().toISOString();
      const afterStock =
        mode === 'restock'
          ? target.stock + qty
          : mode === 'subtract'
          ? Math.max(0, target.stock - qty)
          : Math.max(0, qty);
      const delta = afterStock - target.stock;

      const batch = writeBatch(db);
      batch.update(doc(db, 'stores', STORE_ID, 'products', productId), {
        stock: clampNumber(afterStock, 0, 100_000_000),
        updatedAt: serverTimestamp(),
      });
      const movId = sanitizeFirestoreId(generateId('mov'), 'mov');
      batch.set(
        doc(db, 'stores', STORE_ID, 'stockMovements', movId),
        sanitizeMovementPayload(
          {
            productId: target.id,
            productName: target.name,
            sku: target.sku,
            type: mode === 'restock' ? 'restock' : 'adjustment',
            qtyDelta: delta,
            beforeStock: target.stock,
            afterStock,
            note:
              note ||
              (mode === 'restock'
                ? 'Restok masuk'
                : mode === 'set'
                ? 'Stok opname'
                : 'Pengurangan stok'),
            actorName: currentUser.name,
            occurredAt: nowIso,
          },
          currentUid
        )
      );

      void batch
        .commit()
        .then(() =>
          notify(`Stok "${target.name}" diperbarui menjadi ${afterStock} ${target.unit}.`, 'success')
        )
        .catch((err) =>
          reportError(
            err,
            OperationType.WRITE,
            `stores/${STORE_ID}/products/${productId}`,
            'Gagal memperbarui stok produk.'
          )
        );
    },
    [isAdmin, currentUid, currentUser, products, notify, reportError]
  );

  // Admin: Void / Refund transaction (atomic terminal lock + stock restore)
  const handleVoidTransaction = useCallback(
    (txId: string, reason: string) => {
      if (!isAdmin || !currentUid || !currentUser) return;
      const target = transactions.find((t) => t.id === txId);
      if (!target || target.status === 'voided') return;
      const nowIso = new Date().toISOString();
      const actorName = currentUser.name;
      const cleanReason = clampText(reason, 300) || 'Dibatalkan oleh Admin';

      const batch = writeBatch(db);
      batch.update(doc(db, 'stores', STORE_ID, 'transactions', txId), {
        status: 'voided',
        voidReason: cleanReason,
        voidedAt: serverTimestamp(),
        voidedBy: clampText(actorName, 120),
        updatedAt: serverTimestamp(),
      });

      const refundMap = new Map(target.items.map((i) => [i.productId, i.qty]));
      for (const prod of products) {
        const qtyBack = refundMap.get(prod.id);
        if (!qtyBack) continue;
        const afterStock = clampNumber(prod.stock + qtyBack, 0, 100_000_000);
        batch.update(doc(db, 'stores', STORE_ID, 'products', prod.id), {
          stock: afterStock,
          updatedAt: serverTimestamp(),
        });
        const movId = sanitizeFirestoreId(generateId('mov'), 'mov');
        batch.set(
          doc(db, 'stores', STORE_ID, 'stockMovements', movId),
          sanitizeMovementPayload(
            {
              productId: prod.id,
              productName: prod.name,
              sku: prod.sku,
              type: 'refund',
              qtyDelta: qtyBack,
              beforeStock: prod.stock,
              afterStock,
              note: `Pembatalan ${target.invoiceNo}: ${cleanReason}`,
              actorName,
              occurredAt: nowIso,
            },
            currentUid
          )
        );
      }

      void batch
        .commit()
        .then(() =>
          notify(`Transaksi ${target.invoiceNo} dibatalkan dan stok dikembalikan.`, 'info')
        )
        .catch((err) =>
          reportError(
            err,
            OperationType.UPDATE,
            `stores/${STORE_ID}/transactions/${txId}`,
            'Gagal membatalkan transaksi.'
          )
        );
    },
    [isAdmin, currentUid, currentUser, transactions, products, notify, reportError]
  );

  // Settings & Staff role handlers
  const handleSaveSettings = useCallback(
    async (next: StoreSettings) => {
      if (!isAdmin || !currentUid) return;
      setCloudBusy(true);
      try {
        await setDoc(
          doc(db, 'stores', STORE_ID),
          sanitizeSettingsPayload(next, currentUid, true)
        );
        try {
          localStorage.setItem(STORAGE_KEYS.RECEIPT_WIDTH_OVERRIDE, next.receiptWidth);
        } catch {
          // ignore
        }
        notify('Pengaturan toko berhasil disimpan ke cloud.', 'success');
      } catch (err) {
        reportError(
          err,
          OperationType.WRITE,
          `stores/${STORE_ID}`,
          'Gagal menyimpan pengaturan toko.'
        );
      } finally {
        setCloudBusy(false);
      }
    },
    [isAdmin, currentUid, notify, reportError]
  );

  const handleChangeReceiptWidth = useCallback(
    (width: ReceiptWidth) => {
      setSettings((prev) => ({ ...prev, receiptWidth: width }));
      try {
        localStorage.setItem(STORAGE_KEYS.RECEIPT_WIDTH_OVERRIDE, width);
      } catch {
        // ignore
      }
    },
    []
  );

  const handleUpdateStaffProfile = useCallback(
    async (uid: string, patch: { role: UserRole; active: boolean }) => {
      if (!isAdmin) return;
      setCloudBusy(true);
      try {
        await updateDoc(doc(db, 'users', uid), {
          role: patch.role,
          active: patch.active,
          updatedAt: serverTimestamp(),
        });
        notify('Hak akses staf berhasil diperbarui.', 'success');
      } catch (err) {
        reportError(err, OperationType.UPDATE, `users/${uid}`, 'Gagal memperbarui akses staf.');
      } finally {
        setCloudBusy(false);
      }
    },
    [isAdmin, notify, reportError]
  );

  // Helper to commit an array of batch operations in chunks of 400
  const uploadDatasetToCloud = useCallback(
    async (
      nextSettings: StoreSettings,
      incomingProducts: Product[],
      incomingTxs: Transaction[],
      incomingMovements: StockMovement[],
      successMsg: string
    ) => {
      if (!isAdmin || !currentUid) return;
      setCloudBusy(true);
      try {
        // Pass 1: Store settings + products + movements + transactions (as completed)
        const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
        ops.push((batch) =>
          batch.set(
            doc(db, 'stores', STORE_ID),
            sanitizeSettingsPayload(nextSettings, currentUid, true)
          )
        );
        for (const p of incomingProducts) {
          const id = sanitizeFirestoreId(p.id, 'prod');
          ops.push((batch) =>
            batch.set(
              doc(db, 'stores', STORE_ID, 'products', id),
              sanitizeProductPayload(p, currentUid, true)
            )
          );
        }
        for (const m of incomingMovements.slice(0, 200)) {
          const id = sanitizeFirestoreId(m.id, 'mov');
          ops.push((batch) =>
            batch.set(
              doc(db, 'stores', STORE_ID, 'stockMovements', id),
              sanitizeMovementPayload(
                {
                  productId: m.productId,
                  productName: m.productName,
                  sku: m.sku,
                  type: m.type,
                  qtyDelta: m.qtyDelta,
                  beforeStock: m.beforeStock,
                  afterStock: m.afterStock,
                  note: m.note,
                  actorName: m.actorName,
                  occurredAt: m.createdAt,
                },
                currentUid
              )
            )
          );
        }
        const voidedTxs: Transaction[] = [];
        for (const tx of incomingTxs.slice(0, 200)) {
          const id = sanitizeFirestoreId(tx.id, 'tx');
          ops.push((batch) =>
            batch.set(
              doc(db, 'stores', STORE_ID, 'transactions', id),
              sanitizeCompletedTxPayload({ ...tx, id }, currentUid)
            )
          );
          if (tx.status === 'voided') {
            voidedTxs.push({ ...tx, id });
          }
        }

        for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
          const batch = writeBatch(db);
          for (const op of ops.slice(i, i + BATCH_LIMIT)) {
            op(batch);
          }
          await batch.commit();
        }

        // Pass 2: Mark voided transactions via state machine completed -> voided
        if (voidedTxs.length > 0) {
          for (let i = 0; i < voidedTxs.length; i += BATCH_LIMIT) {
            const batch = writeBatch(db);
            for (const tx of voidedTxs.slice(i, i + BATCH_LIMIT)) {
              batch.update(doc(db, 'stores', STORE_ID, 'transactions', tx.id), {
                status: 'voided',
                voidReason: clampText(tx.voidReason, 300) || 'Dibatalkan',
                voidedAt: serverTimestamp(),
                voidedBy: clampText(tx.voidedBy || currentUser?.name || 'Admin', 120),
                updatedAt: serverTimestamp(),
              });
            }
            await batch.commit();
          }
        }

        notify(successMsg, 'success');
      } catch (err) {
        reportError(
          err,
          OperationType.WRITE,
          `stores/${STORE_ID}`,
          'Gagal mengunggah data ke database cloud.'
        );
      } finally {
        setCloudBusy(false);
      }
    },
    [isAdmin, currentUid, currentUser?.name, notify, reportError]
  );

  const handleLoadDemoData = useCallback(async () => {
    const demoProducts = createDefaultProducts();
    await uploadDatasetToCloud(
      settings.storeName ? settings : DEFAULT_SETTINGS,
      demoProducts,
      [],
      [],
      '10 produk contoh berhasil dimuat ke cloud.'
    );
  }, [uploadDatasetToCloud, settings]);

  const handleMigrateLocalData = useCallback(async () => {
    const local = readLocalMigrationData();
    await uploadDatasetToCloud(
      local.settings ?? settings,
      local.products,
      local.transactions,
      local.movements,
      'Data lokal berhasil dimigrasikan ke database cloud.'
    );
    setLocalSnapshotTick((t) => t + 1);
  }, [uploadDatasetToCloud, settings]);

  const handleRestoreBackup = useCallback(
    async (payload: BackupPayload) => {
      await uploadDatasetToCloud(
        payload.settings,
        payload.products,
        payload.transactions,
        payload.stockMovements,
        'Data backup JSON berhasil dipulihkan ke database cloud.'
      );
    },
    [uploadDatasetToCloud]
  );

  const handleResetHistory = useCallback(async () => {
    if (!isAdmin) return;
    setCloudBusy(true);
    try {
      for (let i = 0; i < transactions.length; i += BATCH_LIMIT) {
        const batch = writeBatch(db);
        for (const tx of transactions.slice(i, i + BATCH_LIMIT)) {
          batch.delete(doc(db, 'stores', STORE_ID, 'transactions', tx.id));
        }
        await batch.commit();
      }
      notify('Riwayat transaksi berhasil dikosongkan.', 'info');
    } catch (err) {
      reportError(
        err,
        OperationType.DELETE,
        `stores/${STORE_ID}/transactions`,
        'Gagal mengosongkan riwayat transaksi.'
      );
    } finally {
      setCloudBusy(false);
    }
  }, [isAdmin, transactions, notify, reportError]);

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

  if (!authReady || (firebaseUser && profileLoading)) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center gap-3 text-sm text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin text-maroon-700 dark:text-gold-400" />
        <span>Menghubungkan ke database cloud...</span>
      </div>
    );
  }

  if (firebaseUser && needsVerification) {
    const handleResendVerification = async () => {
      setVerifyBusy(true);
      try {
        await sendEmailVerification(firebaseUser);
        notify('Email verifikasi berhasil dikirim ulang. Cek kotak masuk atau folder spam.', 'success');
      } catch {
        notify('Gagal mengirim ulang email verifikasi. Tunggu sebentar lalu coba lagi.', 'error');
      } finally {
        setVerifyBusy(false);
      }
    };

    const handleCheckVerified = async () => {
      setVerifyBusy(true);
      try {
        await firebaseUser.reload();
        if (auth.currentUser?.emailVerified) {
          await auth.currentUser.getIdToken(true);
          setNeedsVerification(false);
          setFirebaseUser(auth.currentUser);
          notify('Email berhasil diverifikasi! Membuka aplikasi...', 'success');
        } else {
          notify('Email belum terverifikasi. Klik link di email Anda terlebih dahulu.', 'warning');
        }
      } catch {
        notify('Gagal memeriksa status verifikasi. Coba muat ulang halaman.', 'error');
      } finally {
        setVerifyBusy(false);
      }
    };

    return (
      <>
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-gold-400 flex items-center justify-center mx-auto">
              <MailCheck className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Verifikasi Email Diperlukan
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Kami telah mengirim link verifikasi ke{' '}
                <strong className="text-slate-700 dark:text-slate-200">
                  {firebaseUser.email}
                </strong>
                . Buka link tersebut untuk mengaktifkan akses cloud kasir.
              </p>
            </div>
            <div className="space-y-2 pt-1">
              <button
                type="button"
                disabled={verifyBusy}
                onClick={() => void handleCheckVerified()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-maroon-800 hover:bg-maroon-700 text-gold-200 text-sm font-semibold transition-colors disabled:opacity-60"
              >
                {verifyBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                Saya Sudah Verifikasi
              </button>
              <button
                type="button"
                disabled={verifyBusy}
                onClick={() => void handleResendVerification()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors disabled:opacity-60"
              >
                Kirim Ulang Email Verifikasi
              </button>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-medium transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar / Ganti Akun
              </button>
            </div>
          </div>
        </div>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  if (!firebaseUser || !currentUser) {
    return (
      <>
        <LoginScreen
          settings={settings}
          theme={theme}
          chromeTheme={chromeTheme}
          onToggleTheme={toggleTheme}
          authError={authError}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  if (!isActiveStaff) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
            <UserX className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Akun Staf Dinonaktifkan
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Akun Google <strong>{currentUser.email}</strong> saat ini berstatus nonaktif. Hubungi Admin toko untuk mengaktifkan kembali akses Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-maroon-800 hover:bg-maroon-700 text-gold-300 text-sm font-semibold transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Keluar Akun
          </button>
        </div>
      </div>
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
              isMaroon
                ? 'border-gold-500/25 bg-maroon-950/40'
                : 'border-slate-200 dark:border-slate-800'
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
                className={`text-[11px] truncate ${
                  isMaroon ? 'text-rose-100/70' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {isAdmin ? 'Admin' : 'Kasir'} · {currentUser.email || currentUser.username}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleLogout()}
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
                aria-label={
                  isMaroon ? 'Ganti panel ke tema Klasik' : 'Ganti panel ke Maroon & Gold'
                }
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
          <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto space-y-4">
            {!storeInitialized && (
              <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/70 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <Cloud className="w-5 h-5 text-amber-700 dark:text-gold-400 shrink-0 mt-0.5" />
                  <div className="text-xs text-amber-900 dark:text-amber-100 space-y-0.5">
                    <p className="font-semibold">Database cloud toko belum diinisialisasi</p>
                    <p className="text-amber-800/80 dark:text-amber-200/80">
                      {isAdmin
                        ? 'Muat 10 produk contoh atau migrasikan data lokal browser ini agar semua kasir dapat mulai bertransaksi.'
                        : 'Mohon tunggu Admin menginisialisasi pengaturan dan katalog produk toko.'}
                    </p>
                  </div>
                </div>
                {isAdmin && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {(localMigrationSummary.productsCount > 0 ||
                      localMigrationSummary.transactionsCount > 0) && (
                      <button
                        type="button"
                        disabled={cloudBusy}
                        onClick={() => void handleMigrateLocalData()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-maroon-800 hover:bg-maroon-700 text-gold-300 disabled:opacity-60 transition-colors"
                      >
                        <Database className="w-3.5 h-3.5" />
                        Migrasi Data Lokal
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={cloudBusy}
                      onClick={() => void handleLoadDemoData()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-amber-700 hover:bg-amber-800 text-white disabled:opacity-60 transition-colors"
                    >
                      {cloudBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Cloud className="w-3.5 h-3.5" />
                      )}
                      Muat 10 Produk Contoh
                    </button>
                  </div>
                )}
              </div>
            )}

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
                staffProfiles={staffProfiles}
                currentUser={currentUser}
                products={products}
                transactions={transactions}
                stockMovements={stockMovements}
                theme={theme}
                chromeTheme={chromeTheme}
                storeInitialized={storeInitialized}
                localMigrationSummary={localMigrationSummary}
                cloudBusy={cloudBusy}
                onToggleTheme={toggleTheme}
                onToggleChromeTheme={toggleChromeTheme}
                onSaveSettings={handleSaveSettings}
                onUpdateStaffProfile={handleUpdateStaffProfile}
                onMigrateLocalData={handleMigrateLocalData}
                onRestoreBackup={handleRestoreBackup}
                onResetHistory={handleResetHistory}
                onLoadDemoData={handleLoadDemoData}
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
