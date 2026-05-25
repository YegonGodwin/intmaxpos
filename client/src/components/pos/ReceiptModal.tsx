import { useRef } from 'react'
import { X, Printer, Download } from 'lucide-react'
import { formatCurrency, formatDate } from '@/lib/utils'
import type { Sale } from '@/types'
import api from '@/lib/api'

interface Props {
  sale: Sale
  change?: number
  onClose: () => void
}

export default function ReceiptModal({ sale, change, onClose }: Props) {
  const printRef = useRef<HTMLDivElement>(null)

  const subtotal = (sale.SaleItems ?? []).reduce((s, i) => s + Number(i.totalPrice), 0)
  const vat = subtotal * 0.12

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
        <div className="flex-1 overflow-y-auto px-6 py-4">
          <div ref={printRef} className="font-mono text-xs text-gray-800 space-y-1">
            {/* Store header */}
            <div className="center text-center space-y-0.5 mb-3">
              <img src="/poslogo.png" alt="Logo" className="h-12 mx-auto mb-2 object-contain grayscale" />
              <p className="bold font-bold text-base text-[var(--sf-blue)]">INTMAX POS</p>
              <p className="text-gray-500 text-[10px]">Your Business Address Here</p>
              <p className="text-gray-500 text-[10px]">Tel: +254 700 000 000</p>
            </div>

            <div className="border-t border-dashed border-gray-300 my-2" />

            {/* Meta */}
            <div className="space-y-0.5 text-[11px]">
              <div className="flex justify-between">
                <span className="text-gray-500">Receipt No:</span>
                <span className="font-bold">#{sale.id.slice(-8).toUpperCase()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Date:</span>
                <span>{formatDate(sale.createdAt)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Cashier:</span>
                <span>{sale.User?.username ?? '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Payment:</span>
                <span className="uppercase font-semibold">{sale.paymentMethod}</span>
              </div>
              {sale.Customer && (
                <div className="flex justify-between">
                  <span className="text-gray-500">Customer:</span>
                  <span>{sale.Customer.name}</span>
                </div>
              )}
            </div>

            <div className="border-t border-dashed border-gray-300 my-2" />

            {/* Items */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-[10px] text-gray-400 font-bold uppercase">
                <span className="flex-1">Item</span>
                <span className="w-8 text-center">Qty</span>
                <span className="w-20 text-right">Total</span>
              </div>
              {(sale.SaleItems ?? []).map((item, i) => (
                <div key={i} className="space-y-0.5">
                  <div className="flex justify-between items-start gap-1">
                    <span className="flex-1 font-medium text-[11px] leading-tight">{item.Product?.name ?? `Product #${item.productId.slice(-6)}`}</span>
                    <span className="w-8 text-center text-[11px] text-gray-500">{item.quantity}</span>
                    <span className="w-20 text-right text-[11px] font-bold">{formatCurrency(Number(item.totalPrice))}</span>
                  </div>
                  <p className="text-[10px] text-gray-400 pl-0">{formatCurrency(Number(item.unitPrice))} each</p>
                </div>
              ))}
            </div>

            <div className="border-t border-dashed border-gray-300 my-2" />

            {/* Totals */}
            <div className="space-y-1 text-[11px]">
              <div className="flex justify-between text-gray-500">
                <span>Subtotal</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              <div className="flex justify-between text-gray-500">
                <span>VAT (12%)</span>
                <span>{formatCurrency(vat)}</span>
              </div>
              <div className="flex justify-between font-black text-sm text-[var(--sf-text)] pt-1 border-t border-gray-200">
                <span>TOTAL</span>
                <span className="text-[var(--sf-orange)]">{formatCurrency(Number(sale.totalAmount))}</span>
              </div>
              {sale.amountTendered && (
                <div className="flex justify-between text-gray-500">
                  <span>Tendered</span>
                  <span>{formatCurrency(Number(sale.amountTendered))}</span>
                </div>
              )}
              {(change ?? 0) > 0 && (
                <div className="flex justify-between font-bold text-green-600">
                  <span>Change</span>
                  <span>{formatCurrency(change ?? 0)}</span>
                </div>
              )}
            </div>

            <div className="border-t border-dashed border-gray-300 my-2" />

            {/* Footer */}
            <div className="text-center text-[10px] text-gray-400 space-y-0.5 pt-1">
              <p>Thank you for shopping with us!</p>
              <p>Goods once sold are not returnable</p>
              <p className="font-bold text-gray-500 mt-1">*** INTMAX POS ***</p>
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
