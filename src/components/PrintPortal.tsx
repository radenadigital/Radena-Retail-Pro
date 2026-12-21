import type { PrintPayload, StoreSettings } from '../types/pos';
import { formatDateTime, formatRupiah, getPaymentLabel } from '../utils/format';

interface PrintPortalProps {
  payload: PrintPayload | null;
  settings: StoreSettings;
}

export function PrintPortal({ payload, settings }: PrintPortalProps) {
  if (!payload) return <div id="print-root" />;

  if (payload.kind === 'receipt') {
    const tx = payload.transaction;
    const widthClass = settings.receiptWidth === '80' ? 'receipt-80' : 'receipt-58';

    return (
      <div id="print-root">
        <div className={`${widthClass} font-mono text-slate-900 leading-snug`}>
          <div className="text-center border-b border-dashed border-slate-400 pb-2 mb-2">
            <div className="font-bold text-sm uppercase tracking-tight">{settings.storeName}</div>
            {settings.storeAddress && <div className="text-[10px] mt-0.5">{settings.storeAddress}</div>}
            {settings.storePhone && <div className="text-[10px]">Telp: {settings.storePhone}</div>}
          </div>

          <div className="text-[10px] space-y-0.5 border-b border-dashed border-slate-400 pb-2 mb-2">
            <div className="flex justify-between gap-2">
              <span>No. Nota</span>
              <span className="font-semibold">{tx.invoiceNo}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Waktu</span>
              <span>{formatDateTime(tx.createdAt)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Kasir</span>
              <span>{tx.cashierName}</span>
            </div>
            {tx.customerName && (
              <div className="flex justify-between gap-2">
                <span>Pelanggan</span>
                <span>{tx.customerName}</span>
              </div>
            )}
          </div>

          {tx.status === 'voided' && (
            <div className="text-center font-bold border border-slate-900 py-1 mb-2 text-[10px]">
              TRANSAKSI DIBATALKAN
            </div>
          )}

          <div className="space-y-1.5 border-b border-dashed border-slate-400 pb-2 mb-2">
            {tx.items.map((item) => (
              <div key={`${item.productId}-${item.sku}`} className="text-[10px]">
                <div className="font-semibold">{item.name}</div>
                <div className="flex justify-between gap-2 tabular-nums">
                  <span>
                    {item.qty} x {formatRupiah(item.price)}
                  </span>
                  <span>{formatRupiah(item.price * item.qty)}</span>
                </div>
                {item.discountAmount > 0 && (
                  <div className="flex justify-between gap-2 tabular-nums text-slate-600">
                    <span>  Diskon item</span>
                    <span>-{formatRupiah(item.discountAmount)}</span>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="space-y-0.5 text-[10px] tabular-nums">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{formatRupiah(tx.subtotal)}</span>
            </div>
            {tx.itemDiscountTotal > 0 && (
              <div className="flex justify-between">
                <span>Diskon Item</span>
                <span>-{formatRupiah(tx.itemDiscountTotal)}</span>
              </div>
            )}
            {tx.cartDiscountAmount > 0 && (
              <div className="flex justify-between">
                <span>
                  Diskon Nota
                  {tx.cartDiscountMode === 'percent' ? ` (${tx.cartDiscountValue}%)` : ''}
                </span>
                <span>-{formatRupiah(tx.cartDiscountAmount)}</span>
              </div>
            )}
            {tx.taxAmount > 0 && (
              <div className="flex justify-between">
                <span>PPN ({tx.taxRate}%)</span>
                <span>{formatRupiah(tx.taxAmount)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-xs pt-1 mt-1 border-t border-slate-400">
              <span>TOTAL</span>
              <span>{formatRupiah(tx.total)}</span>
            </div>
            <div className="flex justify-between pt-0.5">
              <span>Bayar ({getPaymentLabel(tx.paymentMethod)})</span>
              <span>{formatRupiah(tx.amountPaid)}</span>
            </div>
            {tx.paymentMethod === 'tunai' && (
              <div className="flex justify-between font-semibold">
                <span>Kembalian</span>
                <span>{formatRupiah(tx.change)}</span>
              </div>
            )}
          </div>

          {tx.note && (
            <div className="mt-2 pt-1.5 border-t border-dashed border-slate-400 text-[10px]">
              Catatan: {tx.note}
            </div>
          )}

          <div className="text-center text-[10px] mt-3 pt-2 border-t border-dashed border-slate-400">
            <div>{settings.receiptFooter}</div>
            <div className="text-[8px] text-slate-500 mt-1.5">
              Powered By Radena Digital (mesindigital.web.id) | Your Alternative Digital Solutions
            </div>
          </div>
        </div>
      </div>
    );
  }

  // A4 Report print
  const completed = payload.transactions.filter((t) => t.status === 'completed');
  const totalRevenue = completed.reduce((s, t) => s + t.total, 0);
  const totalProfit = completed.reduce((s, t) => s + t.profit, 0);
  const totalTax = completed.reduce((s, t) => s + t.taxAmount, 0);

  return (
    <div id="print-root">
      <div className="report-a4 text-slate-900">
        <div className="flex items-start justify-between border-b-2 border-slate-900 pb-3 mb-4">
          <div>
            <h1 className="text-lg font-bold">{payload.title}</h1>
            <p className="text-xs text-slate-600">{settings.storeName} · {settings.storeAddress}</p>
            {settings.storePhone && <p className="text-xs text-slate-600">Telp: {settings.storePhone}</p>}
          </div>
          <div className="text-right text-xs text-slate-600">
            <div className="font-semibold text-slate-900">Periode: {payload.periodLabel}</div>
            <div>Dicetak: {formatDateTime(new Date().toISOString())}</div>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-3 mb-5 text-xs">
          <div className="border border-slate-300 rounded p-2.5">
            <div className="text-slate-500">Transaksi Selesai</div>
            <div className="font-bold font-mono text-sm mt-0.5 tabular-nums">{completed.length}</div>
          </div>
          <div className="border border-slate-300 rounded p-2.5">
            <div className="text-slate-500">Total Omzet</div>
            <div className="font-bold font-mono text-sm mt-0.5 tabular-nums">{formatRupiah(totalRevenue)}</div>
          </div>
          <div className="border border-slate-300 rounded p-2.5">
            <div className="text-slate-500">Laba Kotor</div>
            <div className="font-bold font-mono text-sm mt-0.5 tabular-nums">{formatRupiah(totalProfit)}</div>
          </div>
          <div className="border border-slate-300 rounded p-2.5">
            <div className="text-slate-500">Total PPN</div>
            <div className="font-bold font-mono text-sm mt-0.5 tabular-nums">{formatRupiah(totalTax)}</div>
          </div>
        </div>

        <table className="w-full text-[11px] border-collapse">
          <thead>
            <tr className="border-b-2 border-slate-800 text-left">
              <th className="py-1.5 pr-2">No. Nota</th>
              <th className="py-1.5 pr-2">Waktu</th>
              <th className="py-1.5 pr-2">Kasir</th>
              <th className="py-1.5 pr-2">Pelanggan</th>
              <th className="py-1.5 pr-2">Metode</th>
              <th className="py-1.5 pr-2">Status</th>
              <th className="py-1.5 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {payload.transactions.map((tx) => (
              <tr key={tx.id} className="border-b border-slate-200">
                <td className="py-1.5 pr-2 font-mono">{tx.invoiceNo}</td>
                <td className="py-1.5 pr-2 whitespace-nowrap">{formatDateTime(tx.createdAt)}</td>
                <td className="py-1.5 pr-2">{tx.cashierName}</td>
                <td className="py-1.5 pr-2">{tx.customerName || 'Umum'}</td>
                <td className="py-1.5 pr-2">{getPaymentLabel(tx.paymentMethod)}</td>
                <td className="py-1.5 pr-2">{tx.status === 'voided' ? 'Dibatalkan' : 'Selesai'}</td>
                <td className="py-1.5 text-right font-mono tabular-nums">
                  {tx.status === 'voided' ? `(${formatRupiah(tx.total)})` : formatRupiah(tx.total)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="text-center text-[10px] text-slate-500 mt-6 pt-3 border-t border-slate-300">
          Powered By Radena Digital (mesindigital.web.id) | Your Alternative Digital Solutions
        </div>
      </div>
    </div>
  );
}
