export type UserRole = 'admin' | 'kasir';

export type PaymentMethod = 'tunai' | 'qris' | 'transfer' | 'kartu';

export type DiscountMode = 'percent' | 'nominal';

export type ReceiptWidth = '58' | '80';

export type StockMovementType = 'sale' | 'refund' | 'restock' | 'adjustment' | 'initial';

export type AppView = 'pos' | 'inventory' | 'history' | 'reports' | 'settings';

export type ThemeMode = 'light' | 'dark';

export type ChromeTheme = 'maroon-gold' | 'classic';

export interface UserAccount {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  passwordHash: string;
  createdAt: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SessionUser {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  email?: string;
  photoURL?: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  costPrice: number; // HPP
  price: number;     // Harga Jual
  stock: number;
  minStock: number;
  createdBy?: string;
  updatedAt: string;
}

export interface CartItem {
  productId: string;
  sku: string;
  name: string;
  unit: string;
  costPrice: number;
  price: number;
  qty: number;
  discountMode: DiscountMode;
  discountValue: number;
}

export interface HeldOrder {
  id: string;
  label: string;
  customerName: string;
  note: string;
  items: CartItem[];
  discountMode: DiscountMode;
  discountValue: number;
  taxEnabled: boolean;
  createdAt: string;
  cashierName: string;
}

export interface TransactionItem {
  productId: string;
  sku: string;
  name: string;
  unit: string;
  costPrice: number;
  price: number;
  qty: number;
  discountAmount: number;
  lineTotal: number;
}

export interface Transaction {
  id: string;
  invoiceNo: string;
  createdAt: string; // ISO string
  cashierId: string;
  cashierName: string;
  customerName: string;
  note: string;
  items: TransactionItem[];
  subtotal: number;
  itemDiscountTotal: number;
  cartDiscountMode: DiscountMode;
  cartDiscountValue: number;
  cartDiscountAmount: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  totalCost: number;
  profit: number;
  paymentMethod: PaymentMethod;
  amountPaid: number;
  change: number;
  status: 'completed' | 'voided';
  voidReason?: string;
  voidedAt?: string;
  voidedBy?: string;
}

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  type: StockMovementType;
  qtyDelta: number;
  beforeStock: number;
  afterStock: number;
  note: string;
  actorId?: string;
  actorName: string;
  createdAt: string;
}

export interface StoreSettings {
  storeName: string;
  storeAddress: string;
  storePhone: string;
  receiptFooter: string;
  taxEnabledDefault: boolean;
  taxRate: number;
  receiptWidth: ReceiptWidth;
  categories: string[];
}

export interface DraftCartState {
  items: CartItem[];
  discountMode: DiscountMode;
  discountValue: number;
  taxEnabled: boolean;
  customerName: string;
  note: string;
  paymentMethod: PaymentMethod;
}

export interface BackupPayload {
  app: 'radena-retail-pro';
  version: 2;
  exportedAt: string;
  settings: StoreSettings;
  products: Product[];
  transactions: Transaction[];
  stockMovements: StockMovement[];
  users?: UserAccount[];
}

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info' | 'warning';
}

export type PrintPayload =
  | { kind: 'receipt'; transaction: Transaction }
  | { kind: 'report'; title: string; periodLabel: string; transactions: Transaction[] };
