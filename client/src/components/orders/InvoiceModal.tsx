import { useRef, useState, useEffect } from 'react'
import { X, Printer, Download, Loader2, FileText } from 'lucide-react'
import { formatCurrency, formatDate } from '@/lib/utils'
import type { Sale } from '@/types'
import api from '@/lib/api'

interface Props {
  saleId: string
  onClose: () => void
}

export default function InvoiceModal({ saleId, onClose }: Props) {
  const [sale, setSale] = useState<Sale | null>(null)
  const [loading, setLoading] = useState(true)
  const printRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    api.get(`/sales/${saleId}`)
      .then(({ data }) => setSale(data))
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [saleId])

  const subtotal = sale ? (sale.SaleItems ?? []).reduce((s, i) => s + Number(i.totalPrice), 0) : 0
  const vat = subtotal * 0.12
  const invoiceNo = `INV-${saleId.slice(-8).toUpperCase()}`

  const handlePrint = () => {
    const content = printRef.current
    if (!content) return
    const win = window.open('', '_blank', 'width=800,height=1000')
    if (!win) return
    win.document.write(`
      <html>
        <head>
          <title>${invoiceNo}</title>
          <style>
            * { margin: 0; padding: 0; box-sizing: border-box; }
            body { font-family: Arial, sans-serif; font-size: 13px; color: #1a1a2e; background: #fff; padding: 40px; }
            .invoice-wrap { max-width: 720px; margin: 0 auto; }
          </style>
        </head>
        <body><div class="invoice-wrap">${content.innerHTML}</div></body>
      </html>
    `)
    win.document.close()
    win.focus()
    win.print()
    win.close()
  }

  const handleDownloadPDF = async () => {
    try {
      const res = await api.get(`/receipts/${saleId}?type=invoice`, { responseType: 'blob' })
      const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `${invoiceNo}.pdf`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      console.error('PDF download failed', err)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0">
          <div className="flex items-center gap-2">
            <FileText size={18} className="text-[var(--sf-orange)]" />
            <p className="font-bold text-[var(--sf-text)]">Invoice {sale ? invoiceNo : ''}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 transition-colors">
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {loading ? (
            <div className="flex items-center justify-center py-20 gap-3 text-gray-400">
              <Loader2 size={24} className="animate-spin" />
              <span className="text-sm">Loading invoice…</span>
            </div>
          ) : !sale ? (
            <div className="text-center py-20 text-gray-400 text-sm">Failed to load invoice data.</div>
          ) : (
            <div ref={printRef} className="space-y-6">

              {/* Invoice top bar */}
              <div className="flex justify-between items-start">
                <div className="flex items-start gap-4">
                  <div className="bg-white p-2 rounded-xl shadow-sm border border-gray-100">
                    <img src="/poslogo.png" alt="Logo" className="h-12 w-12 object-contain" />
                  </div>
                  <div>
                    <p className="text-2xl font-black text-[var(--sf-blue)]">INTMAX POS</p>
                    <p className="text-xs text-gray-400 mt-1">Your Business Address Here</p>
                    <p className="text-xs text-gray-400">Tel: +254 700 000 000</p>
                    <p className="text-xs text-gray-400">Email: info@intmaxpos.com</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-3xl font-black text-[var(--sf-orange)] uppercase tracking-tight">Invoice</p>
                  <p className="text-sm font-bold text-[var(--sf-text)] mt-1">{invoiceNo}</p>
                  <p className="text-xs text-gray-400 mt-0.5">Date: {formatDate(sale.createdAt)}</p>
                </div>
              </div>

              {/* Bill to / details */}
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-gray-50 rounded-2xl p-4">
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">Bill To</p>
                  {sale.Customer ? (
                    <div className="space-y-0.5">
                      <p className="font-bold text-[var(--sf-text)]">{sale.Customer.name}</p>
                    </div>
                  ) : (
                    <p className="text-sm text-gray-400 italic">Walk-in Customer</p>
                  )}
                </div>
                <div className="bg-gray-50 rounded-2xl p-4 space-y-1.5">
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">Details</p>
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-500">Cashier</span>
                    <span className="font-semibold">{sale.User?.username ?? '—'}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-500">Payment</span>
                    <span className="font-semibold uppercase">{sale.paymentMethod}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-500">Status</span>
                    <span className={`font-bold uppercase text-[10px] px-2 py-0.5 rounded-full ${
                      sale.status === 'completed' ? 'bg-green-100 text-green-700' :
                      sale.status === 'refunded'  ? 'bg-amber-100 text-amber-700' :
                      'bg-red-100 text-red-600'
                    }`}>{sale.status}</span>
                  </div>
                </div>
              </div>

              {/* Line items table */}
              <div className="border border-gray-100 rounded-2xl overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-[var(--sf-blue)] text-white">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider">#</th>
                      <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider">Description</th>
                      <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-wider">Qty</th>
                      <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-wider">Unit Price</th>
                      <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-wider">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {(sale.SaleItems ?? []).map((item, i) => (
                      <tr key={i} className="hover:bg-gray-50/50">
                        <td className="px-4 py-3 text-gray-400 text-xs">{i + 1}</td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[var(--sf-text)]">{item.Product?.name ?? `Product #${item.productId.slice(-6)}`}</p>
                          {item.Product?.sku && <p className="text-[10px] text-gray-400">SKU: {item.Product.sku}</p>}
                          {item.unitBarcode && <p className="text-[10px] text-gray-400">Barcode: {item.unitBarcode}</p>}
                        </td>
                        <td className="px-4 py-3 text-right text-gray-600">{item.quantity}</td>
                        <td className="px-4 py-3 text-right text-gray-600">{formatCurrency(Number(item.unitPrice))}</td>
                        <td className="px-4 py-3 text-right font-bold text-[var(--sf-text)]">{formatCurrency(Number(item.totalPrice))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totals */}
              <div className="flex justify-end">
                <div className="w-64 space-y-2">
                  <div className="flex justify-between text-sm text-gray-500">
                    <span>Subtotal</span>
                    <span>{formatCurrency(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-sm text-gray-500">
                    <span>VAT (12%)</span>
                    <span>{formatCurrency(vat)}</span>
                  </div>
                  {sale.amountTendered && (
                    <div className="flex justify-between text-sm text-gray-500">
                      <span>Amount Tendered</span>
                      <span>{formatCurrency(Number(sale.amountTendered))}</span>
                    </div>
                  )}
                  {sale.change && Number(sale.change) > 0 && (
                    <div className="flex justify-between text-sm text-green-600 font-semibold">
                      <span>Change</span>
                      <span>{formatCurrency(Number(sale.change))}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-black text-base text-[var(--sf-text)] pt-2 border-t-2 border-[var(--sf-blue)]">
                    <span>TOTAL DUE</span>
                    <span className="text-[var(--sf-orange)]">{formatCurrency(Number(sale.totalAmount))}</span>
                  </div>
                </div>
              </div>

              {/* Footer note */}
              <div className="border-t border-gray-100 pt-4 text-center text-xs text-gray-400 space-y-1">
                <p>This is a computer-generated invoice and does not require a signature.</p>
                <p className="font-semibold text-gray-500">Thank you for your business — INTMAX POS</p>
              </div>
            </div>
          )}
        </div>

        {/* Actions */}
        {!loading && sale && (
          <div className="px-6 py-4 border-t border-gray-100 grid grid-cols-2 gap-2 shrink-0">
            <button
              onClick={handlePrint}
              className="flex items-center justify-center gap-2 bg-[var(--sf-blue)] hover:bg-[#1a1e4a] text-white font-semibold py-3 rounded-xl transition-colors text-xs"
            >
              <Printer size={15} /> Print Invoice
            </button>
            <button
              onClick={handleDownloadPDF}
              className="flex items-center justify-center gap-2 bg-[var(--sf-orange)] hover:bg-[#d95316] text-white font-semibold py-3 rounded-xl transition-colors text-xs"
            >
              <Download size={15} /> Download PDF
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
