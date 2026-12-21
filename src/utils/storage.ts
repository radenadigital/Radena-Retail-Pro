import type {
  DraftCartState,
  HeldOrder,
  Product,
  SessionUser,
  StockMovement,
  StoreSettings,
  ThemeMode,
  ChromeTheme,
  Transaction,
  UserAccount,
} from '../types/pos';
import { DEFAULT_SETTINGS, createDefaultProducts, createSeedTransactions } from '../data/defaults';

export const STORAGE_KEYS = {
  PRODUCTS: 'radena_pos_v2_products',
  TRANSACTIONS: 'radena_pos_v2_transactions',
  MOVEMENTS: 'radena_pos_v2_movements',
  SETTINGS: 'radena_pos_v2_settings',
  USERS: 'radena_pos_v2_users',
  SESSION: 'radena_pos_v2_session',
  DRAFT_CART: 'radena_pos_v2_draft_cart',
  HELD_ORDERS: 'radena_pos_v2_held_orders',
  THEME: 'radena_pos_v2_theme',
  CHROME_THEME: 'radena_pos_v2_chrome_theme',
  RECEIPT_WIDTH_OVERRIDE: 'radena_pos_v2_receipt_width',
  // Legacy v1 keys from the original HTML prototype
  LEGACY_PRODUCTS: 'radena_pos_products_v1',
  LEGACY_HISTORY: 'radena_pos_history_v1',
} as const;

export function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJSON<T>(key: string, value: T): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadInitialProducts(): Product[] {
  const existing = readJSON<Product[] | null>(STORAGE_KEYS.PRODUCTS, null);
  if (existing && Array.isArray(existing)) return existing;

  // Migrate v1 products if present from the old standalone HTML version
  const legacy = readJSON<Array<{ id: number; name: string; category?: string; price: number; stock: number }> | null>(
    STORAGE_KEYS.LEGACY_PRODUCTS,
    null
  );
  if (legacy && Array.isArray(legacy) && legacy.length > 0) {
    const now = new Date().toISOString();
    const migrated: Product[] = legacy.map((p, idx) => ({
      id: `prod_mig_${p.id ?? idx}`,
      sku: `${(p.category || 'PRD').slice(0, 3).toUpperCase()}-${String(idx + 1).padStart(3, '0')}`,
      name: p.name,
      category: p.category || 'Lainnya',
      unit: 'pcs',
      costPrice: Math.round((Number(p.price) || 0) * 0.6),
      price: Number(p.price) || 0,
      stock: Number(p.stock) || 0,
      minStock: 5,
      updatedAt: now,
    }));
    writeJSON(STORAGE_KEYS.PRODUCTS, migrated);
    return migrated;
  }

  const defaults = createDefaultProducts();
  writeJSON(STORAGE_KEYS.PRODUCTS, defaults);
  return defaults;
}

export function loadInitialTransactions(): Transaction[] {
  const existing = readJSON<Transaction[] | null>(STORAGE_KEYS.TRANSACTIONS, null);
  if (existing && Array.isArray(existing)) return existing;

  const seeded = createSeedTransactions();
  writeJSON(STORAGE_KEYS.TRANSACTIONS, seeded);
  return seeded;
}

export function loadInitialMovements(): StockMovement[] {
  return readJSON<StockMovement[]>(STORAGE_KEYS.MOVEMENTS, []);
}

export function loadInitialSettings(): StoreSettings {
  const existing = readJSON<Partial<StoreSettings> | null>(STORAGE_KEYS.SETTINGS, null);
  if (!existing) return DEFAULT_SETTINGS;
  const migratedAddress =
    existing.storeAddress === 'Jl. Merdeka No. 48, Bandung'
      ? DEFAULT_SETTINGS.storeAddress
      : existing.storeAddress;
  const migratedPhone =
    existing.storePhone === '0812-3456-7890'
      ? DEFAULT_SETTINGS.storePhone
      : existing.storePhone;
  return {
    ...DEFAULT_SETTINGS,
    ...existing,
    storeAddress: migratedAddress ?? DEFAULT_SETTINGS.storeAddress,
    storePhone: migratedPhone ?? DEFAULT_SETTINGS.storePhone,
    categories:
      Array.isArray(existing.categories) && existing.categories.length > 0
        ? existing.categories
        : DEFAULT_SETTINGS.categories,
  };
}

export function loadStoredUsers(): UserAccount[] | null {
  const users = readJSON<UserAccount[] | null>(STORAGE_KEYS.USERS, null);
  return Array.isArray(users) && users.length > 0 ? users : null;
}

export function loadSession(): SessionUser | null {
  return readJSON<SessionUser | null>(STORAGE_KEYS.SESSION, null);
}

export const EMPTY_DRAFT_CART: DraftCartState = {
  items: [],
  discountMode: 'percent',
  discountValue: 0,
  taxEnabled: false,
  customerName: '',
  note: '',
  paymentMethod: 'tunai',
};

export function loadDraftCart(defaultTaxEnabled: boolean): DraftCartState {
  const existing = readJSON<DraftCartState | null>(STORAGE_KEYS.DRAFT_CART, null);
  if (!existing || !Array.isArray(existing.items)) {
    return { ...EMPTY_DRAFT_CART, taxEnabled: defaultTaxEnabled };
  }
  return { ...EMPTY_DRAFT_CART, ...existing };
}

export function loadHeldOrders(): HeldOrder[] {
  return readJSON<HeldOrder[]>(STORAGE_KEYS.HELD_ORDERS, []);
}

export function loadTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.THEME);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore
  }
  return 'light';
}

export function loadChromeTheme(): ChromeTheme {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.CHROME_THEME);
    if (saved === 'maroon-gold' || saved === 'classic') return saved;
  } catch {
    // ignore
  }
  return 'maroon-gold';
}
