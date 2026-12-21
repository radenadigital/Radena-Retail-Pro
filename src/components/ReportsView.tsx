import { useMemo, useState } from 'react';
import type { PaymentMethod, Product, Transaction } from '../types/pos';
import {
  formatDayMonth,
  formatRupiah,
  getPaymentLabel,
  isSameDay,
  isWithinDays,
} from '../utils/format';

interface ReportsViewProps {
  transactions: Transaction[];
  products: Product[];
}

type ReportPeriod = 'today' | '7d' | '30d' | 'all';

const PAYMENT_ORDER: PaymentMethod[] = ['tunai', 'qris', 'transfer', 'kartu'];

export function ReportsView({ transactions, products }: ReportsViewProps) {
  const [period, setPeriod] = useState<ReportPeriod>('7d');

  const completed = useMemo(() => {
    const today = new Date();
    return transactions.filter((tx) => {
      if (tx.status !== 'completed') return false;
      if (period === 'today') return isSameDay(tx.createdAt, today);
      if (period === '7d') return isWithinDays(tx.createdAt, 7);
      if (period === '30d') return isWithinDays(tx.createdAt, 30);
      return true;
    });
  }, [transactions, period]);

  const metrics = useMemo(() => {
    let revenue = 0;
    let profit = 0;
    let discountTotal = 0;
    let taxTotal = 0;
    let itemsSold = 0;

    for (const tx of completed) {
      revenue += tx.total;
      profit += tx.profit;
      discountTotal += tx.itemDiscountTotal + tx.cartDiscountAmount;
      taxTotal += tx.taxAmount;
      itemsSold += tx.items.reduce((s, i) => s + i.qty, 0);
    }

    const netSales = Math.max(0, revenue - taxTotal);
    const marginPct = netSales > 0 ? (profit / netSales) * 100 : 0;
    const avgOrder = completed.length > 0 ? revenue / completed.length : 0;

    return {
      txCount: completed.length,
      revenue,
      profit,
      discountTotal,
      taxTotal,
      itemsSold,
      marginPct,
      avgOrder,
    };
  }, [completed]);

  // Daily chart data (always last 7 days when period is 7d or today, last 14 when 30d/all)
  const dailySeries = useMemo(() => {
    const days = period === '30d' || period === 'all' ? 14 : 7;
    const now = new Date();
    const buckets: Array<{ key: string; label: string; revenue: number; profit: number }> = [];

    for (let i = days - 1; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      buckets.push({
        key,
        label: formatDayMonth(d.toISOString()),
        revenue: 0,
        profit: 0,
      });
    }

    const map = new Map(buckets.map((b) => [b.key, b]));
    for (const tx of transactions) {
      if (tx.status !== 'completed') continue;
      const d = new Date(tx.createdAt);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      const bucket = map.get(key);
      if (bucket) {
        bucket.revenue += tx.total;
        bucket.profit += tx.profit;
      }
    }

    return buckets;
  }, [transactions, period]);

  const maxDailyRevenue = useMemo(
    () => Math.max(10000, ...dailySeries.map((d) => d.revenue)),
    [dailySeries]
  );

  // Top 5 Products
  const topProducts = useMemo(() => {
    const map = new Map<string, { name: string; sku: string; qty: number; revenue: number }>();
    for (const tx of completed) {
      for (const item of tx.items) {
        const cur = map.get(item.productId) ?? {
          name: item.name,
          sku: item.sku,
          qty: 0,
          revenue: 0,
        };
        cur.qty += item.qty;
        cur.revenue += item.lineTotal;
        map.set(item.productId, cur);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);
  }, [completed]);

  const maxTopRevenue = topProducts[0]?.revenue ?? 1;

  // Payment breakdown
  const paymentBreakdown = useMemo(() => {
    const totals = new Map<PaymentMethod, { count: number; amount: number }>();
    PAYMENT_ORDER.forEach((m) => totals.set(m, { count: 0, amount: 0 }));
    for (const tx of completed) {
      const cur = totals.get(tx.paymentMethod) ?? { count: 0, amount: 0 };
      cur.count += 1;
      cur.amount += tx.total;
      totals.set(tx.paymentMethod, cur);
    }
    return PAYMENT_ORDER.map((m) => ({
      method: m,
      label: getPaymentLabel(m),
      ...(totals.get(m) ?? { count: 0, amount: 0 }),
      pct: metrics.revenue > 0 ? ((totals.get(m)?.amount ?? 0) / metrics.revenue) * 100 : 0,
    }));
  }, [completed, metrics.revenue]);

  // Category breakdown
  const categoryBreakdown = useMemo(() => {
    const prodCatMap = new Map(products.map((p) => [p.id, p.category]));
    const catTotals = new Map<string, number>();
    for (const tx of completed) {
      for (const item of tx.items) {
        const cat = prodCatMap.get(item.productId) ?? 'Lainnya';
        catTotals.set(cat, (catTotals.get(cat) ?? 0) + item.lineTotal);
      }
    }
    const entries = Array.from(catTotals.entries())
      .map(([category, amount]) => ({
        category,
        amount,
      }))
      .sort((a, b) => b.amount - a.amount);
    const total = entries.reduce((s, e) => s + e.amount, 0) || 1;
    return entries.map((e) => ({ ...e, pct: (e.amount / total) * 100 }));
  }, [completed, products]);

  return (
    <div className="space-y-5">
      {/* Period Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            Ringkasan Penjualan & Laba
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Dihitung dari transaksi berstatus selesai (tidak termasuk yang dibatalkan).
          </p>
        </div>

        <div className="flex items-center p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 self-start sm:self-auto">
          {[
            { id: 'today' as const, label: 'Hari Ini' },
            { id: '7d' as const, label: '7 Hari' },
            { id: '30d' as const, label: '30 Hari' },
            { id: 'all' as const, label: 'Semua' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPeriod(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                period === opt.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Omzet</p>
          <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1 truncate">
            {formatRupiah(metrics.revenue)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {metrics.txCount} transaksi · {metrics.itemsSold} unit
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Laba Kotor</p>
          <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1 truncate">
            {formatRupiah(metrics.profit)}
          </p>
          <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1 font-mono tabular-nums">
            Margin {metrics.marginPct.toFixed(1)}%
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Rata-rata Keranjang</p>
          <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1 truncate">
            {formatRupiah(metrics.avgOrder)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Nilai belanja per nota</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Diskon & PPN</p>
          <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1 truncate">
            {formatRupiah(metrics.discountTotal)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            PPN terkumpul: {formatRupiah(metrics.taxTotal)}
          </p>
        </div>
      </div>

      {/* Daily Revenue & Profit Bar Chart (Native SVG) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Tren Omzet & Laba Harian ({dailySeries.length} Hari Terakhir)
            </h3>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-blue-600 inline-block" />
              Omzet
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
              Laba Kotor
            </span>
          </div>
        </div>

        <div className="w-full overflow-x-auto custom-scroll">
          <div className="min-w-[520px]">
            <svg viewBox={`0 0 ${dailySeries.length * 64} 210`} className="w-full h-56" role="img" aria-label="Grafik omzet dan laba harian">
              {[0, 0.25, 0.5, 0.75, 1].map((step) => {
                const y = 170 - step * 145;
                return (
                  <line
                    key={step}
                    x1={0}
                    y1={y}
                    x2={dailySeries.length * 64}
                    y2={y}
                    stroke="currentColor"
                    className="text-slate-200 dark:text-slate-800"
                    strokeWidth={1}
                  />
                );
              })}

              {dailySeries.map((item, idx) => {
                const xBase = idx * 64 + 14;
                const revH = Math.max(item.revenue > 0 ? 4 : 0, (item.revenue / maxDailyRevenue) * 145);
                const profH = Math.max(item.profit > 0 ? 4 : 0, (Math.max(0, item.profit) / maxDailyRevenue) * 145);
                return (
                  <g key={item.key}>
                    <title>
                      {`${item.label}\nOmzet: ${formatRupiah(item.revenue)}\nLaba: ${formatRupiah(item.profit)}`}
                    </title>
                    <rect
                      x={xBase}
                      y={170 - revH}
                      width={16}
                      height={revH}
                      rx={4}
                      className="fill-blue-600 dark:fill-blue-500"
                    />
                    <rect
                      x={xBase + 20}
                      y={170 - profH}
                      width={16}
                      height={profH}
                      rx={4}
                      className="fill-emerald-500 dark:fill-emerald-400"
                    />
                    <text
                      x={xBase + 18}
                      y={192}
                      textAnchor="middle"
                      className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
                    >
                      {item.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>

      {/* Bottom Breakdown Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Top Products */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            5 Produk Terlaris
          </h3>
          {topProducts.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
              Belum ada data penjualan pada periode ini.
            </p>
          ) : (
            <div className="space-y-3.5">
              {topProducts.map((item, index) => (
                <div key={`${item.sku}-${index}`} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 truncate">
                      <span className="font-mono text-slate-400 mr-2">0{index + 1}.</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {item.name}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 ml-2">
                        {item.qty} terjual
                      </span>
                    </div>
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 shrink-0">
                      {formatRupiah(item.revenue)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-blue-600 dark:bg-blue-500"
                      style={{ width: `${Math.max(4, (item.revenue / maxTopRevenue) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Payment & Category Breakdown */}
        <div className="space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3.5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Metode Pembayaran
            </h3>
            <div className="space-y-3">
              {paymentBreakdown.map((row) => (
                <div key={row.method} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {row.label} ({row.count})
                    </span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatRupiah(row.amount)} · {row.pct.toFixed(0)}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${row.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Kontribusi Kategori
            </h3>
            {categoryBreakdown.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">Belum ada data.</p>
            ) : (
              <div className="space-y-2.5">
                {categoryBreakdown.map((cat) => (
                  <div key={cat.category} className="flex items-center justify-between text-xs">
                    <span className="text-slate-700 dark:text-slate-300">{cat.category}</span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatRupiah(cat.amount)} ({cat.pct.toFixed(0)}%)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
