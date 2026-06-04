import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { formatCurrency } from './utils'

// A5 portrait: 148 × 210 mm. Content margins: L=10, R=138, W=128.
const PW = 148
const PH = 210
const ML = 10   // margin left
const MR = 138  // margin right
const MW = MR - ML  // 128

const BRAND_PRIMARY = '#1a1e52'
const BRAND_ACCENT  = '#f26722'
const BRAND_LIGHT   = '#f7f8fc'
const BRAND_TEXT    = '#1e1e2e'
const GRAY          = '#64748b'
const LIGHT_GRAY    = '#e2e8f0'

function rgb(hex: string): [number, number, number] {
  return [parseInt(hex.slice(1,3),16), parseInt(hex.slice(3,5),16), parseInt(hex.slice(5,7),16)]
}
const setFill  = (doc: jsPDF, hex: string) => doc.setFillColor(...rgb(hex))
const setColor = (doc: jsPDF, hex: string) => doc.setTextColor(...rgb(hex))
const setDraw  = (doc: jsPDF, hex: string) => doc.setDrawColor(...rgb(hex))

// ─── Image helpers ─────────────────────────────────────────────────────────────
async function loadImg(src: string): Promise<{ data: string; w: number; h: number } | null> {
  try {
    const blob = await (await fetch(src)).blob()
    const data = await new Promise<string>((res, rej) => {
      const r = new FileReader(); r.onloadend = () => res(r.result as string); r.onerror = rej; r.readAsDataURL(blob)
    })
    const dims = await new Promise<{w:number;h:number}>(res => {
      const img = new Image(); img.onload = () => res({w: img.naturalWidth, h: img.naturalHeight}); img.onerror = () => res({w:1,h:1}); img.src = data
    })
    return { data, ...dims }
  } catch { return null }
}

function addImgContain(doc: jsPDF, img: {data:string;w:number;h:number}, x:number, y:number, maxW:number, maxH:number) {
  const s = Math.min(maxW/img.w, maxH/img.h)
  doc.addImage(img.data, 'PNG', x + (maxW - img.w*s)/2, y + (maxH - img.h*s)/2, img.w*s, img.h*s)
}

// ─── Header band ───────────────────────────────────────────────────────────────
function drawHeader(doc: jsPDF, period: string, branchName: string, logo: {data:string;w:number;h:number}|null): number {
  const BAND = 30
  setFill(doc, BRAND_PRIMARY); doc.rect(0, 0, PW, BAND, 'F')
  setFill(doc, BRAND_ACCENT);  doc.rect(0, BAND, PW, 2, 'F')

  // Logo pill
  if (logo) {
    setFill(doc, '#ffffff'); doc.roundedRect(ML, 4, 30, 20, 2, 2, 'F')
    addImgContain(doc, logo, ML+1, 5, 28, 18)
  } else {
    doc.setFont('helvetica','bold'); doc.setFontSize(9)
    setColor(doc, '#ffffff'); doc.text('ESNA LIMITED', ML, 16)
  }

  // Title block (right of logo)
  doc.setFont('helvetica','bold'); doc.setFontSize(10); setColor(doc, '#ffffff')
  doc.text('Analytics Report', ML+35, 12)
  doc.setFont('helvetica','normal'); doc.setFontSize(6.5); doc.setTextColor(190,200,220)
  doc.text('Comprehensive sales & inventory insights', ML+35, 17)

  // Period / branch (far right)
  doc.setFont('helvetica','bold'); doc.setFontSize(6.5); setColor(doc, '#ffffff')
  doc.text('PERIOD', MR, 10, { align: 'right' })
  doc.setFont('helvetica','normal'); doc.setFontSize(6); doc.setTextColor(190,200,220)
  doc.text(period, MR, 14.5, { align: 'right' })
  doc.setFont('helvetica','bold'); doc.setFontSize(6.5); setColor(doc, '#ffffff')
  doc.text('BRANCH', MR, 20, { align: 'right' })
  doc.setFont('helvetica','normal'); doc.setFontSize(6); doc.setTextColor(190,200,220)
  doc.text(branchName || 'All Branches', MR, 24.5, { align: 'right' })

  // Timestamp
  doc.setFontSize(6); doc.setFont('helvetica','italic'); setColor(doc, GRAY)
  doc.text(`Generated: ${new Date().toLocaleString()}`, MR, BAND+6, { align: 'right' })

  return BAND + 10
}

// ─── Section label ─────────────────────────────────────────────────────────────
function section(doc: jsPDF, title: string, y: number): number {
  setFill(doc, BRAND_PRIMARY); doc.roundedRect(ML, y, MW, 6.5, 1, 1, 'F')
  setColor(doc, '#ffffff'); doc.setFontSize(6.5); doc.setFont('helvetica','bold')
  doc.text(title.toUpperCase(), ML+3, y+4.5)
  return y + 10
}

// ─── KPI cards (2 × 2 grid) ────────────────────────────────────────────────────
function drawKpis(doc: jsPDF, y: number, kpis: {label:string;value:string;sub?:string}[]): number {
  const cW = (MW - 4) / 2   // ~62mm each, gap 4mm
  const cH = 17

  kpis.forEach((k, i) => {
    const x = ML + (i % 2) * (cW + 4)
    const ky = y + Math.floor(i / 2) * (cH + 3)
    setFill(doc, BRAND_LIGHT); doc.roundedRect(x, ky, cW, cH, 1.5, 1.5, 'F')
    setFill(doc, BRAND_ACCENT); doc.roundedRect(x, ky, cW, 1.5, 0.5, 0.5, 'F')
    setColor(doc, GRAY); doc.setFontSize(5.5); doc.setFont('helvetica','normal')
    doc.text(k.label.toUpperCase(), x+3, ky+5.5)
    setColor(doc, BRAND_TEXT); doc.setFontSize(9); doc.setFont('helvetica','bold')
    doc.text(k.value, x+3, ky+12)
    if (k.sub) {
      setColor(doc, GRAY); doc.setFontSize(5); doc.setFont('helvetica','normal')
      doc.text(k.sub, x+3, ky+16)
    }
  })

  const rows = Math.ceil(kpis.length / 2)
  return y + rows * (cH + 3) + 3
}

// ─── Horizontal bar chart ──────────────────────────────────────────────────────
function drawBars(
  doc: jsPDF, y: number,
  rows: {label:string;value:number;sub?:string}[],
  maxVal: number,
  fmt: (v:number)=>string,
  color = BRAND_ACCENT
): number {
  const BAR_H   = 4.5
  const GAP     = 3
  const LABEL_W = 38
  const BAR_W   = 55
  const X       = ML

  rows.forEach(row => {
    const filled = maxVal > 0 ? (row.value / maxVal) * BAR_W : 0
    const label = row.label.length > 22 ? row.label.slice(0,20)+'…' : row.label

    setColor(doc, BRAND_TEXT); doc.setFontSize(6.5); doc.setFont('helvetica','normal')
    doc.text(label, X, y + BAR_H - 0.5)

    setFill(doc, LIGHT_GRAY);  doc.roundedRect(X+LABEL_W, y, BAR_W, BAR_H, 1, 1, 'F')
    if (filled > 0) { setFill(doc, color); doc.roundedRect(X+LABEL_W, y, filled, BAR_H, 1, 1, 'F') }

    setColor(doc, BRAND_TEXT); doc.setFontSize(6.5); doc.setFont('helvetica','bold')
    doc.text(fmt(row.value), X+LABEL_W+BAR_W+2, y + BAR_H - 0.5)

    if (row.sub) {
      setColor(doc, GRAY); doc.setFontSize(5.5); doc.setFont('helvetica','normal')
      doc.text(row.sub, X+LABEL_W+BAR_W+2, y + BAR_H + 3)
    }
    y += BAR_H + GAP + (row.sub ? 3 : 0)
  })
  return y + 3
}

// ─── Sparkline ────────────────────────────────────────────────────────────────
function drawSparkline(doc: jsPDF, data: {label:string;value:number}[], x:number, y:number, w:number, h:number) {
  if (data.length < 2) return
  const max = Math.max(...data.map(d=>d.value), 1)
  const xStep = w / (data.length - 1)

  setDraw(doc, LIGHT_GRAY); doc.setLineWidth(0.2)
  for (let i=0;i<=3;i++) { const gy = y+h-(i/3)*h; doc.line(x,gy,x+w,gy) }

  const pts = data.map((d,i) => ({ px: x + i*xStep, py: y+h-(d.value/max)*h }))

  setDraw(doc, BRAND_ACCENT); doc.setLineWidth(0.8)
  for (let i=1;i<pts.length;i++) doc.line(pts[i-1].px, pts[i-1].py, pts[i].px, pts[i].py)

  pts.forEach(p => {
    setFill(doc,'#ffffff'); doc.circle(p.px, p.py, 0.8,'F')
    setFill(doc, BRAND_ACCENT); doc.circle(p.px, p.py, 0.6,'F')
  })

  const step = Math.ceil(data.length / 6)
  doc.setFontSize(5); setColor(doc, GRAY)
  data.forEach((d,i) => {
    if (i%step===0 || i===data.length-1) doc.text(d.label, x+i*xStep, y+h+4, {align:'center'})
  })
}

// ─── Footer ───────────────────────────────────────────────────────────────────
function drawFooter(doc: jsPDF, page: number, total: number, logo: {data:string;w:number;h:number}|null) {
  setFill(doc, BRAND_LIGHT); doc.rect(0, PH-10, PW, 10, 'F')
  setDraw(doc, BRAND_ACCENT); doc.setLineWidth(0.4); doc.line(0, PH-10, PW, PH-10)

  if (logo) addImgContain(doc, logo, ML, PH-9, 14, 7)
  setColor(doc, BRAND_PRIMARY); doc.setFontSize(5.5); doc.setFont('helvetica','bold')
  doc.text('ESNA LIMITED', logo ? ML+16 : ML, PH-5)
  setColor(doc, GRAY); doc.setFont('helvetica','normal')
  doc.text('— Confidential Business Report', logo ? ML+37 : ML+27, PH-5)
  doc.setFontSize(5.5); doc.text(`Page ${page} of ${total}`, MR, PH-5, {align:'right'})
}

// ─── Page overflow guard ──────────────────────────────────────────────────────
function guard(doc: jsPDF, y: number, need: number, pn: {v:number}): number {
  if (y + need > PH - 14) { doc.addPage(); pn.v++; return 40 }
  return y
}

// ─── Types ────────────────────────────────────────────────────────────────────
export interface ReportData {
  period: string
  branchName: string
  summary: { totalRevenue:number; totalSalesCount:number; totalDiscount:number; itemsSold:number; avgOrderValue:number }
  trends: { label:string; value:number }[]
  topProducts: { name:string; sku:string; unitsSold:number; revenue:number }[]
  paymentMethods: { method:string; count:number; revenue:number }[]
  categories: { category:string; revenue:number; unitsSold:number }[]
  lowStock: { name:string; sku:string; stock:number; minStock:number }[]
}

// ─── Main ─────────────────────────────────────────────────────────────────────
export async function generateReportPDF(data: ReportData): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a5' })
  const pn  = { v: 1 }
  const logo = await loadImg('/esna.png')

  // ── Header ────────────────────────────────────────────────────────────────
  let y = drawHeader(doc, data.period, data.branchName, logo)

  // ── KPIs ──────────────────────────────────────────────────────────────────
  y = drawKpis(doc, y, [
    { label: 'Total Revenue',  value: formatCurrency(data.summary.totalRevenue),  sub: `${data.summary.totalSalesCount} orders` },
    { label: 'Avg Order',      value: formatCurrency(data.summary.avgOrderValue), sub: 'per transaction' },
    { label: 'Items Sold',     value: String(data.summary.itemsSold),             sub: 'units total' },
    { label: 'Total Discount', value: formatCurrency(data.summary.totalDiscount), sub: 'given away' },
  ])

  // ── Sales Trend ──────────────────────────────────────────────────────────
  y = guard(doc, y, 44, pn)
  y = section(doc, 'Sales Trend', y)
  if (data.trends.length >= 2) {
    drawSparkline(doc, data.trends, ML, y, MW, 26)
    y += 33
  } else {
    setColor(doc, GRAY); doc.setFontSize(7); doc.text('Not enough data', ML, y+5); y += 10
  }

  // ── Top Products ─────────────────────────────────────────────────────────
  y = guard(doc, y, 12 + data.topProducts.length * 8, pn)
  y = section(doc, 'Top Selling Products', y)
  if (data.topProducts.length === 0) {
    setColor(doc, GRAY); doc.setFontSize(7); doc.text('No sales data', ML, y+5); y += 10
  } else {
    const maxU = data.topProducts[0]?.unitsSold ?? 1
    y = drawBars(doc, y, data.topProducts.map((p,i)=>({ label:`${i+1}. ${p.name}`, value:p.unitsSold, sub:formatCurrency(p.revenue) })), maxU, v=>`${v} u`, BRAND_ACCENT)
  }

  // ── Payment Methods ──────────────────────────────────────────────────────
  y = guard(doc, y, 14 + data.paymentMethods.length * 7, pn)
  y = section(doc, 'Payment Breakdown', y)
  if (data.paymentMethods.length === 0) {
    setColor(doc, GRAY); doc.setFontSize(7); doc.text('No data', ML, y+5); y += 10
  } else {
    const tot = data.paymentMethods.reduce((s,p)=>s+p.revenue, 0)
    autoTable(doc, {
      startY: y,
      head: [['Method','Orders','Revenue','%']],
      body: data.paymentMethods.map(p => [
        p.method.charAt(0).toUpperCase()+p.method.slice(1),
        String(p.count),
        formatCurrency(p.revenue),
        tot>0 ? `${((p.revenue/tot)*100).toFixed(1)}%` : '0%',
      ]),
      theme: 'striped',
      headStyles: { fillColor: rgb(BRAND_PRIMARY), fontSize: 6.5, fontStyle: 'bold' },
      bodyStyles: { fontSize: 6.5 },
      alternateRowStyles: { fillColor: rgb(BRAND_LIGHT) },
      margin: { left: ML, right: PW - MR },
      tableWidth: MW,
    })
    y = (doc as any).lastAutoTable.finalY + 5
  }

  // ── Category Revenue ─────────────────────────────────────────────────────
  y = guard(doc, y, 12 + data.categories.length * 8, pn)
  y = section(doc, 'Revenue by Category', y)
  if (data.categories.length === 0) {
    setColor(doc, GRAY); doc.setFontSize(7); doc.text('No data', ML, y+5); y += 10
  } else {
    const maxR = data.categories[0]?.revenue ?? 1
    y = drawBars(doc, y, data.categories.map(c=>({ label:c.category, value:c.revenue, sub:`${c.unitsSold} units` })), maxR, formatCurrency, BRAND_PRIMARY)
  }

  // ── Low Stock ─────────────────────────────────────────────────────────────
  if (data.lowStock.length > 0) {
    y = guard(doc, y, 14 + Math.min(data.lowStock.length,20)*6, pn)
    y = section(doc, `Low Stock Alerts (${data.lowStock.length})`, y)
    autoTable(doc, {
      startY: y,
      head: [['Product','SKU','Stock','Min','Status']],
      body: data.lowStock.slice(0,30).map(p=>[p.name, p.sku, String(p.stock), String(p.minStock), p.stock===0?'OUT':'LOW']),
      theme: 'striped',
      headStyles: { fillColor: rgb(BRAND_PRIMARY), fontSize: 6.5, fontStyle: 'bold' },
      bodyStyles: { fontSize: 6.5 },
      alternateRowStyles: { fillColor: rgb(BRAND_LIGHT) },
      didDrawCell: (h) => {
        if (h.column.index===4 && h.section==='body') {
          doc.setTextColor(h.cell.raw==='OUT' ? 220 : 217, h.cell.raw==='OUT' ? 38 : 119, h.cell.raw==='OUT' ? 38 : 6)
          doc.setFont('helvetica','bold')
        }
      },
      margin: { left: ML, right: PW - MR },
      tableWidth: MW,
    })
    y = (doc as any).lastAutoTable.finalY + 5
  }

  // ── Footers on all pages ─────────────────────────────────────────────────
  const totalPages = doc.getNumberOfPages()
  for (let i=1;i<=totalPages;i++) { doc.setPage(i); drawFooter(doc, i, totalPages, logo) }

  doc.save(`esna-report-${new Date().toISOString().slice(0,10)}.pdf`)
}
