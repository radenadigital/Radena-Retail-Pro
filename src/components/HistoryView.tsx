import { useMemo, useState } from 'react';
import {
  Download,
  Printer,
  ReceiptText,
  RotateCcw,
  Search,
} from 'lucide-react';
import type { PaymentMethod, Transaction } from '../types/pos';
import {
  downloadTextFile,
  escapeCsvCell,
  formatDateTime,
  formatRupiah,
  getPaymentLabel,
  isSameDay,
  isWithinDays,
} from '../utils/format';
import { ConfirmModal } from './ConfirmModal';

interface HistoryViewProps {
  transactions: Transaction[];
  isAdmin: boolean;
  onViewReceipt: (tx: Transaction) => void;
  onVoidTransaction: (txId: string, reason: string) => void;
  onPrintReport: (title: string, periodLabel: string, txs: Transaction[]) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

type DatePeriod = 'today' | '7d' | '30d' | 'all';

const PERIOD_LABELS: Record<DatePeriod, string> = {
  today: 'Hari Ini',
  '7d': '7 Hari Terakhir',
  '30d': '30 Hari Terakhir',
  all: 'Semua Waktu',
};

export function HistoryView({
  transactions,
  isAdmin,
  onViewReceipt,
  onVoidTransaction,
  onPrintReport,
  onNotify,
}: HistoryViewProps) {
  const [search, setSearch] = useState('');
  const [period, setPeriod] = useState<DatePeriod>('all');
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentMethod>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'voided'>('all');

  const [voidTarget, setVoidTarget] = useState<Transaction | null>(null);
  const [voidReason, setVoidReason] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const today = new Date();
    return transactions.filter((tx) => {
      if (period === 'today' && !isSameDay(tx.createdAt, today)) return false;
      if (period === '7d' && !isWithinDays(tx.createdAt, 7)) return false;
      if (period === '30d' && !isWithinDays(tx.createdAt, 30)) return false;
      if (paymentFilter !== 'all' && tx.paymentMethod !== paymentFilter) return false;
      if (statusFilter !== 'all' && tx.status !== statusFilter) return false;
      if (q) {
        const inInv = tx.invoiceNo.toLowerCase().includes(q);
        const inCustomer = tx.customerName.toLowerCase().includes(q);
        const inCashier = tx.cashierName.toLowerCase().includes(q);
        const inItems = tx.items.some((i) => i.name.toLowerCase().includes(q));
        if (!inInv && !inCustomer && !inCashier && !inItems) return false;
      }
      return true;
    });
  }, [transactions, search, period, paymentFilter, statusFilter]);

  const summary = useMemo(() => {
    const completed = filtered.filter((t) => t.status === 'completed');
    const revenue = completed.reduce((s, t) => s + t.total, 0);
    const profit = completed.reduce((s, t) => s + t.profit, 0);
    const voidedCount = filtered.length - completed.length;
    return {
      completedCount: completed.length,
      voidedCount,
      revenue,
      profit,
    };
  }, [filtered]);

  const handleExportCsv = () => {
    if (filtered.length === 0) {
      onNotify('Tidak ada transaksi yang cocok untuk diekspor.', 'warning');
      return;
    }
    const header = [
      'No. Nota',
      'Waktu',
      'Kasir',
      'Pelanggan',
      'Metode Pembayaran',
      'Status',
      'Ringkasan Item',
      'Subtotal (Rp)',
      'Diskon Total (Rp)',
      'PPN (Rp)',
      'Total (Rp)',
      'Laba Kotor (Rp)',
    ];
    const rows = filtered.map((tx) => {
      const itemSummary = tx.items.map((i) => `${i.name} (${i.qty})`).join('; ');
      return [
        escapeCsvCell(tx.invoiceNo),
        escapeCsvCell(formatDateTime(tx.createdAt)),
        escapeCsvCell(tx.cashierName),
        escapeCsvCell(tx.customerName || 'Umum'),
        escapeCsvCell(getPaymentLabel(tx.paymentMethod)),
        escapeCsvCell(tx.status === 'voided' ? 'Dibatalkan' : 'Selesai'),
        escapeCsvCell(itemSummary),
        tx.subtotal,
        tx.itemDiscountTotal + tx.cartDiscountAmount,
        tx.taxAmount,
        tx.total,
        tx.status === 'completed' ? tx.profit : 0,
      ].join(',');
    });
    const csv = `\uFEFF${[header.join(','), ...rows].join('\n')}`;
    downloadTextFile(`riwayat_radena_${period}.csv`, csv, 'text/csv;charset=utf-8;');
    onNotify('Riwayat transaksi berhasil diekspor ke CSV.', 'success');
  };

  return (
    <div className="space-y-5">
      {/* Compact Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Transaksi Selesai</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {summary.completedCount}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {summary.voidedCount} dibatalkan
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Omzet Filter Ini</p>
          <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1 truncate">
            {formatRupiah(summary.revenue)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{PERIOD_LABELS[period]}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Laba Kotor</p>
          <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1 truncate">
            {formatRupiah(summary.profit)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Setelah diskon, non-PPN</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Rata-rata Nota</p>
          <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1 truncate">
            {formatRupiah(
              summary.completedCount > 0 ? summary.revenue / summary.completedCount : 0
            )}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Per transaksi selesai</p>
        </div>
      </div>

      {/* Table Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-60">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari no. nota, pelanggan, item..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>

            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as DatePeriod)}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="today">Hari Ini</option>
              <option value="7d">7 Hari Terakhir</option>
              <option value="30d">30 Hari Terakhir</option>
              <option value="all">Semua Waktu</option>
            </select>

            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value as 'all' | PaymentMethod)}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="all">Semua Metode</option>
              <option value="tunai">Tunai</option>
              <option value="qris">QRIS</option>
              <option value="transfer">Transfer</option>
              <option value="kartu">Kartu</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'completed' | 'voided')}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="all">Semua Status</option>
              <option value="completed">Selesai</option>
              <option value="voided">Dibatalkan</option>
            </select>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor CSV
            </button>
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={() =>
                onPrintReport('Laporan Riwayat Transaksi', PERIOD_LABELS[period], filtered)
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak Laporan
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/50">
                <th className="py-3 px-4">No. Nota</th>
                <th className="py-3 px-3">Item</th>
                <th className="py-3 px-3">Metode</th>
                <th className="py-3 px-3">Kasir</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Total</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-12 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    Belum ada transaksi yang sesuai filter.
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => {
                  const itemText = tx.items.map((i) => `${i.name} (${i.qty})`).join(', ');
                  const isVoid = tx.status === 'voided';
                  return (
                    <tr
                      key={tx.id}
                      className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${
                        isVoid ? 'opacity-70' : ''
                      }`}
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {tx.invoiceNo}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {formatDateTime(tx.createdAt)}
                        </div>
                      </td>
                      <td className="py-3 px-3 max-w-[260px]">
                        <div className="text-xs text-slate-800 dark:text-slate-200 truncate" title={itemText}>
                          {itemText}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Pelanggan: {tx.customerName || 'Umum'}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {getPaymentLabel(tx.paymentMethod)}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {tx.cashierName}
                      </td>
                      <td className="py-3 px-3 text-xs whitespace-nowrap">
                        {isVoid ? (
                          <span className="font-semibold text-rose-600 dark:text-rose-400">
                            Dibatalkan
                          </span>
                        ) : (
                          <span className="font-medium text-emerald-600 dark:text-emerald-400">
                            Selesai
                          </span>
                        )}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${
                          isVoid
                            ? 'line-through text-slate-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {formatRupiah(tx.total)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onViewReceipt(tx)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
                          >
                            <ReceiptText className="w-3.5 h-3.5" />
                            Struk
                          </button>
                          {isAdmin && !isVoid && (
                            <button
                              type="button"
                              onClick={() => {
                                setVoidTarget(tx);
                                setVoidReason('');
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors"
                              title="Batalkan / refund transaksi"
                              aria-label={`Batalkan transaksi ${tx.invoiceNo}`}
                            >
                              <RotateCcw className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Void / Refund Confirmation Modal */}
      <ConfirmModal
        open={Boolean(voidTarget)}
        title="Batalkan transaksi ini?"
        description={
          voidTarget
            ? `Transaksi ${voidTarget.invoiceNo} senilai ${formatRupiah(
                voidTarget.total
              )} akan ditandai dibatalkan dan seluruh stok item akan dikembalikan otomatis.`
            : ''
        }
        confirmLabel="Ya, Batalkan & Kembalikan Stok"
        onCancel={() => setVoidTarget(null)}
        onConfirm={() => {
          if (voidTarget) {
            onVoidTransaction(voidTarget.id, voidReason.trim() || 'Dibatalkan oleh admin');
          }
          setVoidTarget(null);
        }}
      >
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Alasan pembatalan (opsional)
          </label>
          <input
            type="text"
            value={voidReason}
            onChange={(e) => setVoidReason(e.target.value)}
            placeholder="Misal: Salah input qty / retur pelanggan"
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
          />
        </div>
      </ConfirmModal>
    </div>
  );
}
