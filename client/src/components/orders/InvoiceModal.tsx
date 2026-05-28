import { useRef, useState, useEffect } from 'react'
import { X, Printer, Download, Loader2, FileText } from 'lucide-react'
import { cn, formatCurrency, formatDate } from '@/lib/utils'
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
  const vat = subtotal * 0.16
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
              <div className="flex justify-between items-start bg-[#222659] p-6 rounded-2xl text-white">
                <div className="flex items-start gap-4">
                  <div className="bg-white p-2 rounded-xl shadow-inner">
                    <img src="/esna.png" alt="Logo" className="h-12 w-12 object-contain" />
                  </div>
                  <div>
                    <p className="text-2xl font-black tracking-tight">ESNA LIMITED</p>
                    <p className="text-[10px] text-white/70 mt-1 uppercase tracking-wide">Your Business Address Here</p>
                    <p className="text-[10px] text-white/70">Tel: +254 700 000 000</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-3xl font-black uppercase tracking-tighter text-white/90">Invoice</p>
                  <p className="text-xs font-bold text-white/60 mt-1">#{invoiceNo}</p>
                  <p className="text-[10px] text-white/50">Date: {formatDate(sale.createdAt)}</p>
                </div>
              </div>

              {/* Bill to / details */}
              <div className="grid grid-cols-2 gap-6 px-2">
                <div className="space-y-3">
                  <p className="text-[10px] font-black text-[#222659] uppercase tracking-widest border-b border-gray-100 pb-1">Bill To</p>
                  {sale.Customer ? (
                    <div className="space-y-0.5">
                      <p className="font-bold text-[var(--sf-text)]">{sale.Customer.name}</p>
                      {sale.Customer.email && <p className="text-xs text-gray-500">{sale.Customer.email}</p>}
                      {sale.Customer.phone && <p className="text-xs text-gray-500">{sale.Customer.phone}</p>}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-400 italic">Walk-in Customer</p>
                  )}
                </div>
                <div className="space-y-3">
                  <p className="text-[10px] font-black text-[#222659] uppercase tracking-widest border-b border-gray-100 pb-1">Invoice Details</p>
                  <div className="grid grid-cols-2 gap-y-1.5 text-xs">
                    <span className="text-gray-400 font-medium">Cashier:</span>
                    <span className="font-bold text-right">{sale.User?.username ?? '—'}</span>
                    <span className="text-gray-400 font-medium">Payment:</span>
                    <span className="font-bold text-right uppercase">{sale.paymentMethod}</span>
                    <span className="text-gray-400 font-medium">Status:</span>
                    <div className="text-right">
                      <span className={`font-black uppercase text-[9px] px-2 py-0.5 rounded-full ${
                        sale.status === 'completed' ? 'bg-green-50 text-green-700' :
                        sale.status === 'refunded'  ? 'bg-amber-50 text-amber-700' :
                        'bg-red-50 text-red-600'
                      }`}>{sale.status}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Line items table */}
              <div className="border border-gray-100 rounded-2xl overflow-hidden shadow-sm">
                <table className="w-full text-sm">
                  <thead className="bg-[#222659] text-white">
                    <tr>
                      <th className="px-4 py-3.5 text-left text-[10px] font-black uppercase tracking-widest">#</th>
                      <th className="px-4 py-3.5 text-left text-[10px] font-black uppercase tracking-widest">Description</th>
                      <th className="px-4 py-3.5 text-right text-[10px] font-black uppercase tracking-widest">Qty</th>
                      <th className="px-4 py-3.5 text-right text-[10px] font-black uppercase tracking-widest">Unit Price</th>
                      <th className="px-4 py-3.5 text-right text-[10px] font-black uppercase tracking-widest">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {(sale.SaleItems ?? []).map((item, i) => (
                      <tr key={i} className={cn('hover:bg-gray-50/50 transition-colors', i % 2 === 1 ? 'bg-gray-50/30' : 'bg-white')}>
                        <td className="px-4 py-3 text-gray-400 text-[10px] font-bold">{i + 1}</td>
                        <td className="px-4 py-3">
                          <p className="font-bold text-[var(--sf-text)] text-xs">{item.Product?.name ?? `Product #${item.productId.slice(-6)}`}</p>
                          {item.Product?.sku && <p className="text-[9px] text-gray-400 font-medium mt-0.5">SKU: {item.Product.sku}</p>}
                        </td>
                        <td className="px-4 py-3 text-right text-gray-600 font-medium text-xs">{item.quantity}</td>
                        <td className="px-4 py-3 text-right text-gray-600 font-medium text-xs">{formatCurrency(Number(item.unitPrice))}</td>
                        <td className="px-4 py-3 text-right font-bold text-[var(--sf-text)] text-xs">{formatCurrency(Number(item.totalPrice))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totals */}
              <div className="flex justify-end pr-2">
                <div className="w-72 space-y-2.5">
                  <div className="flex justify-between text-xs text-gray-500 font-medium">
                    <span>Subtotal</span>
                    <span className="text-[var(--sf-text)]">{formatCurrency(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-xs text-gray-500 font-medium">
                    <span>VAT (16%)</span>
                    <span className="text-[var(--sf-text)]">{formatCurrency(vat)}</span>
                  </div>
                  
                  {sale.status === 'unpaid' || sale.status === 'partially_paid' ? (
                    <div className="space-y-1 pt-1 border-t border-gray-100">
                      <div className="flex justify-between text-xs text-orange-600 font-bold">
                        <span>Amount Paid</span>
                        <span>{formatCurrency(Number(sale.paidAmount))}</span>
                      </div>
                      <div className="flex justify-between font-black text-lg text-[#222659] pt-2 bg-orange-50 px-3 py-2 rounded-xl border border-orange-100">
                        <span className="text-xs uppercase tracking-widest mt-1">Balance Due</span>
                        <span>{formatCurrency(Number(sale.balanceDue))}</span>
                      </div>
                    </div>
                  ) : (
                    <>
                      {sale.amountTendered && sale.paymentMethod !== 'credit' && (
                        <div className="flex justify-between text-xs text-gray-400">
                          <span>Amount Tendered</span>
                          <span>{formatCurrency(Number(sale.amountTendered))}</span>
                        </div>
                      )}
                      {sale.change && Number(sale.change) > 0 && (
                        <div className="flex justify-between text-xs text-green-600 font-bold">
                          <span>Change</span>
                          <span>{formatCurrency(Number(sale.change))}</span>
                        </div>
                      )}
                      <div className="flex justify-between font-black text-lg text-white bg-[#222659] px-4 py-3 rounded-2xl shadow-lg shadow-[#222659]/10">
                        <span className="text-xs uppercase tracking-widest mt-1">Total Paid</span>
                        <span>{formatCurrency(Number(sale.totalAmount))}</span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Footer note */}
              <div className="border-t border-gray-100 pt-6 text-center space-y-1.5">
                <p className="text-[10px] text-gray-400 font-medium">This is a computer-generated invoice and does not require a signature.</p>
                <p className="text-xs font-black text-[#222659] uppercase tracking-tighter italic">Thank you for your business — ESNA LIMITED</p>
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
