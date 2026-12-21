import { useEffect, useState } from 'react';
import { Check, Copy, Printer, X } from 'lucide-react';
import type { ReceiptWidth, StoreSettings, Transaction } from '../types/pos';
import {
  buildReceiptPlainText,
  formatDateTime,
  formatRupiah,
  getPaymentLabel,
} from '../utils/format';

interface ReceiptModalProps {
  transaction: Transaction | null;
  settings: StoreSettings;
  onClose: () => void;
  onPrint: (transaction: Transaction) => void;
  onChangeReceiptWidth: (width: ReceiptWidth) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

export function ReceiptModal({
  transaction,
  settings,
  onClose,
  onPrint,
  onChangeReceiptWidth,
  onNotify,
}: ReceiptModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!transaction) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [transaction, onClose]);

  if (!transaction) return null;

  const handleCopyText = async () => {
    const text = buildReceiptPlainText(
      settings.storeName,
      settings.storeAddress,
      settings.storePhone,
      settings.receiptFooter,
      transaction
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onNotify('Teks struk disalin. Siap ditempel ke WhatsApp.', 'success');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Gagal menyalin teks struk.', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Preview Struk Transaksi"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Struk Transaksi
            </h3>
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {transaction.invoiceNo}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
              {(['58', '80'] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => onChangeReceiptWidth(w)}
                  className={`px-2 py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 ${
                    settings.receiptWidth === w
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                  }`}
                >
                  {w}mm
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg transition-colors"
              aria-label="Tutup struk"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Receipt Paper Preview */}
        <div className="p-5 bg-slate-100 dark:bg-slate-950/70 overflow-y-auto custom-scroll flex-1">
          <div
            className={`mx-auto bg-white text-slate-900 rounded-lg border border-slate-200 shadow-sm p-4 font-mono text-xs leading-relaxed ${
              settings.receiptWidth === '58' ? 'max-w-[270px]' : 'max-w-[340px]'
            }`}
          >
            <div className="text-center border-b border-dashed border-slate-300 pb-3 mb-3">
              <p className="font-bold text-sm uppercase tracking-tight">{settings.storeName}</p>
              {settings.storeAddress && (
                <p className="text-[11px] text-slate-600 mt-0.5">{settings.storeAddress}</p>
              )}
              {settings.storePhone && (
                <p className="text-[11px] text-slate-600">Telp: {settings.storePhone}</p>
              )}
            </div>

            <div className="space-y-1 text-[11px] border-b border-dashed border-slate-300 pb-3 mb-3">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">No. Nota</span>
                <span className="font-semibold">{transaction.invoiceNo}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Waktu</span>
                <span>{formatDateTime(transaction.createdAt)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Kasir</span>
                <span>{transaction.cashierName}</span>
              </div>
              {transaction.customerName && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Pelanggan</span>
                  <span>{transaction.customerName}</span>
                </div>
              )}
            </div>

            {transaction.status === 'voided' && (
              <div className="mb-3 py-1.5 text-center text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded">
                TRANSAKSI DIBATALKAN
                {transaction.voidReason && (
                  <div className="font-normal text-[10px] mt-0.5">{transaction.voidReason}</div>
                )}
              </div>
            )}

            <div className="space-y-2 border-b border-dashed border-slate-300 pb-3 mb-3">
              {transaction.items.map((item) => (
                <div key={`${item.productId}-${item.sku}`} className="text-[11px]">
                  <p className="font-semibold text-slate-900">{item.name}</p>
                  <div className="flex justify-between tabular-nums text-slate-700">
                    <span>
                      {item.qty} x {formatRupiah(item.price)}
                    </span>
                    <span>{formatRupiah(item.price * item.qty)}</span>
                  </div>
                  {item.discountAmount > 0 && (
                    <div className="flex justify-between tabular-nums text-rose-600 text-[10px]">
                      <span>Diskon item</span>
                      <span>-{formatRupiah(item.discountAmount)}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="space-y-1 text-[11px] tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-600">Subtotal</span>
                <span>{formatRupiah(transaction.subtotal)}</span>
              </div>
              {transaction.itemDiscountTotal > 0 && (
                <div className="flex justify-between text-rose-600">
                  <span>Diskon Item</span>
                  <span>-{formatRupiah(transaction.itemDiscountTotal)}</span>
                </div>
              )}
              {transaction.cartDiscountAmount > 0 && (
                <div className="flex justify-between text-rose-600">
                  <span>
                    Diskon Nota
                    {transaction.cartDiscountMode === 'percent'
                      ? ` (${transaction.cartDiscountValue}%)`
                      : ''}
                  </span>
                  <span>-{formatRupiah(transaction.cartDiscountAmount)}</span>
                </div>
              )}
              {transaction.taxAmount > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>PPN ({transaction.taxRate}%)</span>
                  <span>{formatRupiah(transaction.taxAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold pt-2 mt-1 border-t border-slate-300">
                <span>TOTAL</span>
                <span>{formatRupiah(transaction.total)}</span>
              </div>
              <div className="flex justify-between pt-1">
                <span className="text-slate-600">
                  Bayar ({getPaymentLabel(transaction.paymentMethod)})
                </span>
                <span>{formatRupiah(transaction.amountPaid)}</span>
              </div>
              {transaction.paymentMethod === 'tunai' && (
                <div className="flex justify-between font-semibold text-emerald-700">
                  <span>Kembalian</span>
                  <span>{formatRupiah(transaction.change)}</span>
                </div>
              )}
            </div>

            {transaction.note && (
              <div className="mt-3 pt-2 border-t border-dashed border-slate-300 text-[10px] text-slate-600">
                Catatan: {transaction.note}
              </div>
            )}

            <p className="text-center text-[10px] text-slate-500 mt-4 pt-3 border-t border-dashed border-slate-300">
              {settings.receiptFooter}
            </p>
            <p className="text-center text-[9px] text-slate-400 mt-2">
              Powered By Radena Digital (mesindigital.web.id) | Your Alternative Digital Solutions
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <button
            type="button"
            onClick={handleCopyText}
            className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Tersalin' : 'Salin Teks'}
          </button>
          <button
            type="button"
            onClick={() => onPrint(transaction)}
            className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Cetak Struk
          </button>
        </div>
      </div>
    </div>
  );
}
