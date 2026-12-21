import type { CartItem, DiscountMode, PaymentMethod } from '../types/pos';

export function formatRupiah(value: number): string {
  const num = Number.isFinite(value) ? Math.round(value) : 0;
  const sign = num < 0 ? '-' : '';
  return `${sign}Rp${Math.abs(num).toLocaleString('id-ID')}`;
}

export function formatNumber(value: number): string {
  const num = Number.isFinite(value) ? value : 0;
  return num.toLocaleString('id-ID');
}

export function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function formatDateShort(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

export function formatTimeOnly(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function formatDayMonth(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
    });
  } catch {
    return iso;
  }
}

export function getPaymentLabel(method: PaymentMethod): string {
  switch (method) {
    case 'tunai':
      return 'Tunai';
    case 'qris':
      return 'QRIS';
    case 'transfer':
      return 'Transfer Bank';
    case 'kartu':
      return 'Kartu Debit/Kredit';
  }
}

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function generateInvoiceNo(existingCountToday: number): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const seq = String(existingCountToday + 1).padStart(4, '0');
  return `RDN-${yy}${mm}${dd}-${seq}`;
}

export function calculateItemDiscount(item: CartItem): number {
  const gross = item.price * item.qty;
  if (item.discountValue <= 0 || gross <= 0) return 0;
  if (item.discountMode === 'percent') {
    const pct = Math.min(100, Math.max(0, item.discountValue));
    return Math.round(gross * (pct / 100));
  }
  return Math.min(gross, Math.round(Math.max(0, item.discountValue)));
}

export function calculateCartTotals(
  items: CartItem[],
  cartDiscountMode: DiscountMode,
  cartDiscountValue: number,
  taxEnabled: boolean,
  taxRate: number
) {
  let subtotal = 0;
  let itemDiscountTotal = 0;
  let totalCost = 0;

  for (const item of items) {
    subtotal += item.price * item.qty;
    itemDiscountTotal += calculateItemDiscount(item);
    totalCost += item.costPrice * item.qty;
  }

  const afterItemDiscount = Math.max(0, subtotal - itemDiscountTotal);
  let cartDiscountAmount = 0;

  if (cartDiscountValue > 0 && afterItemDiscount > 0) {
    if (cartDiscountMode === 'percent') {
      const pct = Math.min(100, Math.max(0, cartDiscountValue));
      cartDiscountAmount = Math.round(afterItemDiscount * (pct / 100));
    } else {
      cartDiscountAmount = Math.min(afterItemDiscount, Math.round(Math.max(0, cartDiscountValue)));
    }
  }

  const taxableBase = Math.max(0, afterItemDiscount - cartDiscountAmount);
  const effectiveTaxRate = taxEnabled ? Math.max(0, taxRate) : 0;
  const taxAmount = Math.round(taxableBase * (effectiveTaxRate / 100));
  const total = taxableBase + taxAmount;
  // Gross profit excludes tax collected for the government
  const profit = taxableBase - totalCost;

  return {
    subtotal,
    itemDiscountTotal,
    cartDiscountAmount,
    taxableBase,
    taxRate: effectiveTaxRate,
    taxAmount,
    total,
    totalCost,
    profit,
    totalQty: items.reduce((s, i) => s + i.qty, 0),
  };
}

/**
 * Prevent CSV formula injection (=, +, -, @, \t, \r) when opened in Excel/Sheets
 */
export function escapeCsvCell(value: string | number): string {
  const raw = String(value ?? '');
  const trimmed = raw.replace(/\r?\n/g, ' ');
  const safe = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Client-side SHA-256 hash using Web Crypto API (with deterministic fallback for non-secure contexts).
 * Note: For real multi-device deployments, authentication should happen server-side.
 */
export async function hashPassword(plain: string): Promise<string> {
  const salted = `radena_pos_v2::${plain}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const encoded = new TextEncoder().encode(salted);
      const buffer = await crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(buffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // fall through
    }
  }
  // Simple deterministic FNV-1a fallback when SubtleCrypto is unavailable
  let hash = 0x811c9dc5;
  for (let i = 0; i < salted.length; i += 1) {
    hash ^= salted.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fnv_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function isSameDay(isoA: string, dateB: Date): boolean {
  const a = new Date(isoA);
  return (
    a.getFullYear() === dateB.getFullYear() &&
    a.getMonth() === dateB.getMonth() &&
    a.getDate() === dateB.getDate()
  );
}

export function isWithinDays(iso: string, days: number): boolean {
  const target = new Date(iso);
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1));
  return target >= start;
}

export function buildReceiptPlainText(
  storeName: string,
  storeAddress: string,
  storePhone: string,
  footer: string,
  tx: {
    invoiceNo: string;
    createdAt: string;
    cashierName: string;
    customerName: string;
    items: { name: string; qty: number; price: number; discountAmount: number; lineTotal: number }[];
    subtotal: number;
    itemDiscountTotal: number;
    cartDiscountAmount: number;
    taxRate: number;
    taxAmount: number;
    total: number;
    paymentMethod: PaymentMethod;
    amountPaid: number;
    change: number;
    status: 'completed' | 'voided';
  }
): string {
  const lines = [
    storeName.toUpperCase(),
    storeAddress,
    storePhone ? `Telp: ${storePhone}` : '',
    '----------------------------',
    `No: ${tx.invoiceNo}`,
    `Tgl: ${formatDateTime(tx.createdAt)}`,
    `Kasir: ${tx.cashierName}`,
    tx.customerName ? `Pelanggan: ${tx.customerName}` : '',
    tx.status === 'voided' ? '*** TRANSAKSI DIBATALKAN ***' : '',
    '----------------------------',
    ...tx.items.flatMap((it) => {
      const row = [`${it.name}`, `  ${it.qty} x ${formatRupiah(it.price)} = ${formatRupiah(it.lineTotal)}`];
      if (it.discountAmount > 0) {
        row.push(`  Diskon item: -${formatRupiah(it.discountAmount)}`);
      }
      return row;
    }),
    '----------------------------',
    `Subtotal: ${formatRupiah(tx.subtotal)}`,
    tx.itemDiscountTotal > 0 ? `Diskon Item: -${formatRupiah(tx.itemDiscountTotal)}` : '',
    tx.cartDiscountAmount > 0 ? `Diskon Nota: -${formatRupiah(tx.cartDiscountAmount)}` : '',
    tx.taxAmount > 0 ? `PPN (${tx.taxRate}%): ${formatRupiah(tx.taxAmount)}` : '',
    `TOTAL: ${formatRupiah(tx.total)}`,
    `Bayar (${getPaymentLabel(tx.paymentMethod)}): ${formatRupiah(tx.amountPaid)}`,
    tx.paymentMethod === 'tunai' ? `Kembali: ${formatRupiah(tx.change)}` : '',
    '----------------------------',
    footer,
    'Powered By Radena Digital (mesindigital.web.id) | Your Alternative Digital Solutions',
  ];
  return lines.filter(Boolean).join('\n');
}
