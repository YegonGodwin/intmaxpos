import { useRef } from 'react'
import { X, Printer, Download } from 'lucide-react'
import { formatCurrency, formatDate } from '@/lib/utils'
import type { Sale } from '@/types'
import api from '@/lib/api'

const BRAND_ADDR = 'Your Business Address Here'
const BRAND_PHONE = '+254 700 000 000'

interface Props {
  sale: Sale
  change?: number
  onClose: () => void
}

export default function ReceiptModal({ sale, change, onClose }: Props) {
  const printRef = useRef<HTMLDivElement>(null)

  const subtotal = (sale.SaleItems ?? []).reduce((s, i) => s + Number(i.totalPrice), 0)
  const vat = Number(sale.taxAmount) || 0
  const vatRate = Number(sale.taxRate) || 0

  const handlePrint = () => {
    const content = printRef.current
    if (!content) return
    const win = window.open('', '_blank', 'width=400,height=700')
    if (!win) return
    win.document.write(`
      <html>
        <head>
          <title>Receipt #${sale.id.slice(-8).toUpperCase()}</title>
          <style>
            * { margin: 0; padding: 0; box-sizing: border-box; }
            body { font-family: 'Courier New', monospace; font-size: 12px; color: #000; background: #fff; padding: 16px; width: 300px; }
            .center { text-align: center; }
            .bold { font-weight: bold; }
            .divider { border-top: 1px dashed #000; margin: 8px 0; }
            .row { display: flex; justify-content: space-between; margin: 3px 0; }
            .total-row { font-size: 14px; font-weight: bold; }
            .header { margin-bottom: 12px; }
            .footer { margin-top: 12px; }
            .item-name { flex: 1; margin-right: 8px; }
          </style>
        </head>
        <body>${content.innerHTML}</body>
      </html>
    `)
    win.document.close()
    win.focus()
    win.print()
    win.close()
  }

  const handleDownloadPDF = async () => {
    try {
      const res = await api.get(`/receipts/${sale.id}`, { responseType: 'blob' })
      const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `receipt-${sale.id.slice(-8).toUpperCase()}.pdf`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      console.error('PDF download failed', err)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0">
          <p className="font-bold text-[var(--sf-text)]">Receipt</p>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 transition-colors">
            <X size={18} />
          </button>
        </div>

        {/* Receipt body */}
        <div className="flex-1 overflow-y-auto px-6 py-6 bg-gray-50/30">
          <div ref={printRef} className="bg-white p-6 shadow-sm border border-gray-100 rounded-xl font-mono text-[10px] text-gray-800 space-y-3">
            {/* Store header */}
            <div className="center text-center space-y-1">
              <div className="flex justify-center mb-1">
                <img src="/esna.png" alt="Logo" className="max-h-12 w-auto object-contain" />
              </div>
              <p className="bold font-bold text-sm text-[#222659] tracking-tight uppercase">ESNA LIMITED</p>
              <p className="text-gray-400 text-[9px] uppercase tracking-wider">{BRAND_ADDR}</p>
              <p className="text-gray-400 text-[9px]">Tel: {BRAND_PHONE}</p>
            </div>

            <div className="border-t border-dashed border-gray-200 my-3" />

            {/* Meta */}
            <div className="space-y-1 text-[10px]">
              <div className="flex justify-between">
                <span className="text-gray-400">Receipt No:</span>
                <span className="font-bold text-[var(--sf-text)]">#{sale.id.slice(-8).toUpperCase()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Date:</span>
                <span className="text-[var(--sf-text)]">{formatDate(sale.createdAt)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Cashier:</span>
                <span className="text-[var(--sf-text)]">{sale.User?.username ?? '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Payment:</span>
                <span className="uppercase font-bold text-[var(--sf-text)]">{sale.paymentMethod}</span>
              </div>
              {sale.Customer && (
                <div className="flex justify-between">
                  <span className="text-gray-400">Customer:</span>
                  <span className="text-[var(--sf-text)] font-bold">{sale.Customer.name}</span>
                </div>
              )}
            </div>

            <div className="border-t border-dashed border-gray-200 my-3" />

            {/* Items */}
            <div className="space-y-2">
              <div className="flex justify-between text-[9px] text-gray-400 font-black uppercase tracking-widest pb-1 border-b border-gray-50">
                <span className="flex-1">Item Description</span>
                <span className="w-8 text-center">Qty</span>
                <span className="w-20 text-right">Amount</span>
              </div>
              {(sale.SaleItems ?? []).map((item, i) => (
                <div key={i} className="space-y-0.5">
                  <div className="flex justify-between items-start gap-1">
                    <span className="flex-1 font-bold text-[10px] leading-tight text-[var(--sf-text)]">{item.Product?.name ?? `Product #${item.productId.slice(-6)}`}</span>
                    <span className="w-8 text-center text-gray-500 font-bold">{item.quantity}</span>
                    <span className="w-20 text-right font-black text-[var(--sf-text)]">{formatCurrency(Number(item.totalPrice))}</span>
                  </div>
                  <p className="text-[9px] text-gray-400">{formatCurrency(Number(item.unitPrice))} each</p>
                </div>
              ))}
            </div>

            <div className="border-t border-dashed border-gray-200 my-3" />

            {/* Totals */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-gray-400 font-bold">
                <span>Subtotal</span>
                <span className="text-[var(--sf-text)]">{formatCurrency(subtotal)}</span>
              </div>
              {vat > 0 && (
                <div className="flex justify-between text-gray-400 font-bold">
                  <span>VAT ({(vatRate * 100).toFixed(0)}%)</span>
                  <span className="text-[var(--sf-text)]">{formatCurrency(vat)}</span>
                </div>
              )}
              
              <div className="flex justify-between font-black text-xs text-white bg-[#222659] px-2 py-1.5 rounded-lg mt-2">
                <span>TOTAL</span>
                <span>{formatCurrency(Number(sale.totalAmount))}</span>
              </div>

              {sale.status === 'unpaid' || sale.status === 'partially_paid' ? (
                <div className="flex justify-between font-black text-orange-600 bg-orange-50 px-2 py-1.5 rounded-lg border border-orange-100">
                  <span className="text-[9px] uppercase mt-0.5">Balance Due</span>
                  <span>{formatCurrency(Number(sale.balanceDue))}</span>
                </div>
              ) : (
                <>
                  {sale.amountTendered && sale.paymentMethod !== 'credit' && (
                    <div className="flex justify-between text-gray-400 font-bold text-[9px]">
                      <span>Tendered</span>
                      <span className="text-[var(--sf-text)]">{formatCurrency(Number(sale.amountTendered))}</span>
                    </div>
                  )}
                  {(change ?? 0) > 0 && (
                    <div className="flex justify-between font-black text-green-600">
                      <span>Change Due</span>
                      <span>{formatCurrency(change ?? 0)}</span>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="border-t border-dashed border-gray-200 my-4" />

            {/* Footer */}
            <div className="text-center text-[9px] text-gray-400 space-y-1 pt-1 italic">
              <p>Thank you for shopping with us!</p>
              <p>Goods once sold are not returnable</p>
              <p className="font-black text-[#222659] not-italic mt-2 tracking-tighter">*** ESNA LIMITED ***</p>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="px-6 py-4 border-t border-gray-100 grid grid-cols-2 gap-2 shrink-0">
          <button
            onClick={handlePrint}
            className="flex items-center justify-center gap-2 bg-[var(--sf-blue)] hover:bg-[#1a1e4a] text-white font-semibold py-3 rounded-xl transition-colors text-xs"
          >
            <Printer size={15} /> Print Receipt
          </button>
          <button
            onClick={handleDownloadPDF}
            className="flex items-center justify-center gap-2 bg-[var(--sf-orange)] hover:bg-[#d95316] text-white font-semibold py-3 rounded-xl transition-colors text-xs"
          >
            <Download size={15} /> Download PDF
          </button>
        </div>
      </div>
    </div>
  )
}
