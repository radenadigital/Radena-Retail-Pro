import type { Product, StoreSettings, Transaction, UserAccount } from '../types/pos';
import { hashPassword } from '../utils/format';

export const DEFAULT_CATEGORIES = ['Minuman', 'Makanan', 'Snack', 'Sembako', 'Lainnya'];

export const DEFAULT_SETTINGS: StoreSettings = {
  storeName: 'Radena Retail Pro',
  storeAddress: 'Jl. Mayjen HR. Edi Sukma KM. 17 Bogor - Jawa Barat',
  storePhone: '0858-1139-1953',
  receiptFooter: 'Terima kasih telah berbelanja! Barang yang sudah dibeli tidak dapat ditukar.',
  taxEnabledDefault: false,
  taxRate: 11,
  receiptWidth: '58',
  categories: DEFAULT_CATEGORIES,
};

export function createDefaultProducts(): Product[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'prod_1',
      sku: 'MNM-001',
      name: 'Kopi Susu Gula Aren',
      category: 'Minuman',
      unit: 'cup',
      costPrice: 9500,
      price: 18000,
      stock: 25,
      minStock: 8,
      updatedAt: now,
    },
    {
      id: 'prod_2',
      sku: 'MNM-002',
      name: 'Es Teh Manis',
      category: 'Minuman',
      unit: 'cup',
      costPrice: 3000,
      price: 8000,
      stock: 40,
      minStock: 10,
      updatedAt: now,
    },
    {
      id: 'prod_3',
      sku: 'MNM-003',
      name: 'Matcha Latte Dingin',
      category: 'Minuman',
      unit: 'cup',
      costPrice: 12000,
      price: 22000,
      stock: 6,
      minStock: 8,
      updatedAt: now,
    },
    {
      id: 'prod_4',
      sku: 'MKN-001',
      name: 'Nasi Goreng Spesial',
      category: 'Makanan',
      unit: 'porsi',
      costPrice: 12500,
      price: 24000,
      stock: 18,
      minStock: 5,
      updatedAt: now,
    },
    {
      id: 'prod_5',
      sku: 'MKN-002',
      name: 'Mie Ayam Bakso',
      category: 'Makanan',
      unit: 'porsi',
      costPrice: 9500,
      price: 18000,
      stock: 20,
      minStock: 6,
      updatedAt: now,
    },
    {
      id: 'prod_6',
      sku: 'MKN-003',
      name: 'Rice Bowl Chicken Katsu',
      category: 'Makanan',
      unit: 'porsi',
      costPrice: 14000,
      price: 26000,
      stock: 12,
      minStock: 5,
      updatedAt: now,
    },
    {
      id: 'prod_7',
      sku: 'SNK-001',
      name: 'Kentang Goreng Original',
      category: 'Snack',
      unit: 'porsi',
      costPrice: 7000,
      price: 14000,
      stock: 30,
      minStock: 8,
      updatedAt: now,
    },
    {
      id: 'prod_8',
      sku: 'SNK-002',
      name: 'Keripik Singkong Balado',
      category: 'Snack',
      unit: 'pcs',
      costPrice: 5500,
      price: 10000,
      stock: 4,
      minStock: 10,
      updatedAt: now,
    },
    {
      id: 'prod_9',
      sku: 'SMB-001',
      name: 'Air Mineral 600ml',
      category: 'Sembako',
      unit: 'btl',
      costPrice: 2500,
      price: 5000,
      stock: 50,
      minStock: 12,
      updatedAt: now,
    },
    {
      id: 'prod_10',
      sku: 'SMB-002',
      name: 'Roti Tawar Kupas',
      category: 'Sembako',
      unit: 'bks',
      costPrice: 11000,
      price: 16500,
      stock: 0,
      minStock: 5,
      updatedAt: now,
    },
  ];
}

export async function createDefaultUsers(): Promise<UserAccount[]> {
  const now = new Date().toISOString();
  const [adminHash, kasirHash] = await Promise.all([
    hashPassword('admin123'),
    hashPassword('kasir123'),
  ]);
  return [
    {
      id: 'usr_admin',
      username: 'admin',
      name: 'Admin Radena',
      role: 'admin',
      passwordHash: adminHash,
      createdAt: now,
    },
    {
      id: 'usr_kasir',
      username: 'kasir',
      name: 'Kasir 1',
      role: 'kasir',
      passwordHash: kasirHash,
      createdAt: now,
    },
  ];
}

/**
 * Generates realistic recent sample transactions so History & Reports render
 * immediately on first launch with meaningful profit/loss and payment breakdowns.
 */
export function createSeedTransactions(): Transaction[] {
  const makeDate = (daysAgo: number, hour: number, minute: number) => {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    d.setHours(hour, minute, 0, 0);
    return d.toISOString();
  };

  const makeInv = (iso: string, seq: number) => {
    const d = new Date(iso);
    const yy = String(d.getFullYear()).slice(-2);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `RDN-${yy}${mm}${dd}-${String(seq).padStart(4, '0')}`;
  };

  const specs: Array<{
    daysAgo: number;
    hour: number;
    min: number;
    seq: number;
    cashier: string;
    customer: string;
    method: Transaction['paymentMethod'];
    items: Array<{ id: string; sku: string; name: string; unit: string; cost: number; price: number; qty: number }>;
  }> = [
    {
      daysAgo: 4,
      hour: 10,
      min: 15,
      seq: 1,
      cashier: 'Kasir 1',
      customer: 'Budi Santoso',
      method: 'tunai',
      items: [
        { id: 'prod_1', sku: 'MNM-001', name: 'Kopi Susu Gula Aren', unit: 'cup', cost: 9500, price: 18000, qty: 2 },
        { id: 'prod_7', sku: 'SNK-001', name: 'Kentang Goreng Original', unit: 'porsi', cost: 7000, price: 14000, qty: 1 },
      ],
    },
    {
      daysAgo: 3,
      hour: 13,
      min: 40,
      seq: 1,
      cashier: 'Kasir 1',
      customer: 'Rina Wijaya',
      method: 'qris',
      items: [
        { id: 'prod_4', sku: 'MKN-001', name: 'Nasi Goreng Spesial', unit: 'porsi', cost: 12500, price: 24000, qty: 2 },
        { id: 'prod_2', sku: 'MNM-002', name: 'Es Teh Manis', unit: 'cup', cost: 3000, price: 8000, qty: 2 },
      ],
    },
    {
      daysAgo: 2,
      hour: 16,
      min: 20,
      seq: 1,
      cashier: 'Admin Radena',
      customer: 'Dina Putri',
      method: 'transfer',
      items: [
        { id: 'prod_6', sku: 'MKN-003', name: 'Rice Bowl Chicken Katsu', unit: 'porsi', cost: 14000, price: 26000, qty: 3 },
        { id: 'prod_3', sku: 'MNM-003', name: 'Matcha Latte Dingin', unit: 'cup', cost: 12000, price: 22000, qty: 2 },
      ],
    },
    {
      daysAgo: 1,
      hour: 12,
      min: 5,
      seq: 1,
      cashier: 'Kasir 1',
      customer: 'Andi Pratama',
      method: 'kartu',
      items: [
        { id: 'prod_5', sku: 'MKN-002', name: 'Mie Ayam Bakso', unit: 'porsi', cost: 9500, price: 18000, qty: 2 },
        { id: 'prod_1', sku: 'MNM-001', name: 'Kopi Susu Gula Aren', unit: 'cup', cost: 9500, price: 18000, qty: 2 },
        { id: 'prod_8', sku: 'SNK-002', name: 'Keripik Singkong Balado', unit: 'pcs', cost: 5500, price: 10000, qty: 1 },
      ],
    },
    {
      daysAgo: 0,
      hour: 9,
      min: 30,
      seq: 1,
      cashier: 'Kasir 1',
      customer: 'Siti Rahma',
      method: 'qris',
      items: [
        { id: 'prod_1', sku: 'MNM-001', name: 'Kopi Susu Gula Aren', unit: 'cup', cost: 9500, price: 18000, qty: 3 },
        { id: 'prod_9', sku: 'SMB-001', name: 'Air Mineral 600ml', unit: 'btl', cost: 2500, price: 5000, qty: 2 },
      ],
    },
    {
      daysAgo: 0,
      hour: 11,
      min: 45,
      seq: 2,
      cashier: 'Kasir 1',
      customer: 'Umum',
      method: 'tunai',
      items: [
        { id: 'prod_4', sku: 'MKN-001', name: 'Nasi Goreng Spesial', unit: 'porsi', cost: 12500, price: 24000, qty: 1 },
        { id: 'prod_7', sku: 'SNK-001', name: 'Kentang Goreng Original', unit: 'porsi', cost: 7000, price: 14000, qty: 1 },
        { id: 'prod_2', sku: 'MNM-002', name: 'Es Teh Manis', unit: 'cup', cost: 3000, price: 8000, qty: 1 },
      ],
    },
  ];

  return specs
    .map((s, idx) => {
      const createdAt = makeDate(s.daysAgo, s.hour, s.min);
      const items = s.items.map((it) => ({
        productId: it.id,
        sku: it.sku,
        name: it.name,
        unit: it.unit,
        costPrice: it.cost,
        price: it.price,
        qty: it.qty,
        discountAmount: 0,
        lineTotal: it.price * it.qty,
      }));
      const subtotal = items.reduce((sum, i) => sum + i.lineTotal, 0);
      const totalCost = items.reduce((sum, i) => sum + i.costPrice * i.qty, 0);
      const total = subtotal;
      const amountPaid = s.method === 'tunai' ? Math.ceil(total / 50000) * 50000 : total;
      return {
        id: `tx_seed_${idx + 1}`,
        invoiceNo: makeInv(createdAt, s.seq),
        createdAt,
        cashierId: s.cashier === 'Admin Radena' ? 'usr_admin' : 'usr_kasir',
        cashierName: s.cashier,
        customerName: s.customer,
        note: '',
        items,
        subtotal,
        itemDiscountTotal: 0,
        cartDiscountMode: 'percent' as const,
        cartDiscountValue: 0,
        cartDiscountAmount: 0,
        taxRate: 0,
        taxAmount: 0,
        total,
        totalCost,
        profit: total - totalCost,
        paymentMethod: s.method,
        amountPaid,
        change: amountPaid - total,
        status: 'completed' as const,
      };
    })
    .reverse();
}
