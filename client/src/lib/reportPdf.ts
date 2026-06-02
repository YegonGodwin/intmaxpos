import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { formatCurrency } from './utils'

const BRAND_PRIMARY = '#222659'   // sf-blue
const BRAND_ACCENT  = '#f26722'   // sf-orange
const BRAND_LIGHT   = '#f8f9fc'
const BRAND_TEXT    = '#1e1e2e'
const GRAY          = '#64748b'
const LIGHT_GRAY    = '#e2e8f0'

function hexToRgb(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return [r, g, b]
}

function setFill(doc: jsPDF, hex: string) {
  doc.setFillColor(...hexToRgb(hex))
}
function setTextColor(doc: jsPDF, hex: string) {
  doc.setTextColor(...hexToRgb(hex))
}
function setDrawColor(doc: jsPDF, hex: string) {
  doc.setDrawColor(...hexToRgb(hex))
}

// ─── Section header ────────────────────────────────────────────────────────────
function sectionHeader(doc: jsPDF, title: string, y: number): number {
  setFill(doc, BRAND_PRIMARY)
  doc.roundedRect(14, y, 182, 8, 2, 2, 'F')
  setTextColor(doc, '#ffffff')
  doc.setFontSize(9)
  doc.setFont('helvetica', 'bold')
  doc.text(title.toUpperCase(), 19, y + 5.5)
  return y + 12
}

// ─── Load image as base64, returns data url + natural dimensions ───────────────
async function loadImageAsBase64(src: string): Promise<{ data: string; w: number; h: number } | null> {
  try {
    const res = await fetch(src)
    const blob = await res.blob()
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onloadend = () => resolve(reader.result as string)
      reader.onerror = reject
      reader.readAsDataURL(blob)
    })
    // Measure natural dimensions via an Image element
    const dims = await new Promise<{ w: number; h: number }>((resolve) => {
      const img = new Image()
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight })
      img.onerror = () => resolve({ w: 1, h: 1 })
      img.src = dataUrl
    })
    return { data: dataUrl, ...dims }
  } catch {
    return null
  }
}

// ─── Place image preserving aspect ratio within a max bounding box ─────────────
function addImageContain(
  doc: jsPDF,
  img: { data: string; w: number; h: number },
  x: number,
  y: number,
  maxW: number,
  maxH: number
): void {
  const scale = Math.min(maxW / img.w, maxH / img.h)
  const drawW = img.w * scale
  const drawH = img.h * scale
  // Centre within the bounding box
  const offX = (maxW - drawW) / 2
  const offY = (maxH - drawH) / 2
  doc.addImage(img.data, 'PNG', x + offX, y + offY, drawW, drawH)
}

// ─── Cover / header band ───────────────────────────────────────────────────────
function drawCover(doc: jsPDF, period: string, branchName: string, logo: { data: string; w: number; h: number } | null): number {
  // Top band — full width dark background
  setFill(doc, BRAND_PRIMARY)
  doc.rect(0, 0, 210, 44, 'F')

  // Accent stripe at bottom of header
  setFill(doc, BRAND_ACCENT)
  doc.rect(0, 44, 210, 2.5, 'F')

  // Logo (left-aligned, vertically centred in band)
  if (logo) {
    // White pill background to make logo pop on dark bg
    setFill(doc, '#ffffff')
    doc.roundedRect(12, 7, 52, 28, 3, 3, 'F')
    addImageContain(doc, logo, 14, 9, 48, 24)
  } else {
    // Fallback text if logo fails to load
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(18)
    setTextColor(doc, '#ffffff')
    doc.text('ESNA LIMITED', 14, 22)
  }

  // Report title block (right of logo)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  setTextColor(doc, '#ffffff')
  doc.text('Business Analytics Report', 72, 18)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.setTextColor(180, 190, 210)
  doc.text('Comprehensive sales & inventory insights', 72, 25)

  // Period + branch pill (right side)
  const periodText = period
  const branchText = branchName ? branchName : 'All Branches'

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  setTextColor(doc, '#ffffff')
  doc.text('PERIOD', 210 - 14, 15, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.text(periodText, 210 - 14, 21, { align: 'right' })

  doc.setFont('helvetica', 'bold')
  doc.text('BRANCH', 210 - 14, 29, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.text(branchText, 210 - 14, 35, { align: 'right' })

  // Generated timestamp — below accent stripe
  doc.setFontSize(7)
  doc.setFont('helvetica', 'italic')
  setTextColor(doc, GRAY)
  doc.text(`Generated: ${new Date().toLocaleString()}`, 210 - 14, 53, { align: 'right' })

  return 58
}

// ─── KPI cards row ─────────────────────────────────────────────────────────────
function drawKpiRow(
  doc: jsPDF,
  y: number,
  kpis: { label: string; value: string; sub?: string }[]
): number {
  const cardW = 42
  const cardH = 22
  const gap   = 4
  const startX = 14

  kpis.forEach((kpi, i) => {
    const x = startX + i * (cardW + gap)
    setFill(doc, BRAND_LIGHT)
    doc.roundedRect(x, y, cardW, cardH, 2, 2, 'F')

    // top accent line
    setFill(doc, BRAND_ACCENT)
    doc.roundedRect(x, y, cardW, 2, 1, 1, 'F')

    setTextColor(doc, GRAY)
    doc.setFontSize(7)
    doc.setFont('helvetica', 'normal')
    doc.text(kpi.label.toUpperCase(), x + 3, y + 7)

    setTextColor(doc, BRAND_TEXT)
    doc.setFontSize(11)
    doc.setFont('helvetica', 'bold')
    doc.text(kpi.value, x + 3, y + 15)

    if (kpi.sub) {
      setTextColor(doc, GRAY)
      doc.setFontSize(7)
      doc.setFont('helvetica', 'normal')
      doc.text(kpi.sub, x + 3, y + 20)
    }
  })

  return y + cardH + 6
}

// ─── Bar chart (horizontal) ────────────────────────────────────────────────────
function drawHorizontalBars(
  doc: jsPDF,
  y: number,
  rows: { label: string; value: number; sub?: string }[],
  maxValue: number,
  formatValue: (v: number) => string,
  color = BRAND_ACCENT
): number {
  const BAR_H = 6
  const GAP   = 3
  const BAR_MAX_W = 100
  const LABEL_W   = 55
  const X = 14

  rows.forEach((row) => {
    const barW = maxValue > 0 ? (row.value / maxValue) * BAR_MAX_W : 0

    // Label
    setTextColor(doc, BRAND_TEXT)
    doc.setFontSize(8)
    doc.setFont('helvetica', 'normal')
    const label = row.label.length > 28 ? row.label.slice(0, 26) + '…' : row.label
    doc.text(label, X, y + BAR_H - 1)

    // Background track
    setFill(doc, LIGHT_GRAY)
    doc.roundedRect(X + LABEL_W, y, BAR_MAX_W, BAR_H, 1, 1, 'F')

    // Filled bar
    if (barW > 0) {
      setFill(doc, color)
      doc.roundedRect(X + LABEL_W, y, barW, BAR_H, 1, 1, 'F')
    }

    // Value label
    setTextColor(doc, BRAND_TEXT)
    doc.setFontSize(8)
    doc.setFont('helvetica', 'bold')
    doc.text(formatValue(row.value), X + LABEL_W + BAR_MAX_W + 3, y + BAR_H - 1)

    if (row.sub) {
      setTextColor(doc, GRAY)
      doc.setFontSize(7)
      doc.setFont('helvetica', 'normal')
      doc.text(row.sub, X + LABEL_W + BAR_MAX_W + 3, y + BAR_H + 3.5)
    }

    y += BAR_H + GAP + (row.sub ? 3 : 0)
  })

  return y + 4
}

// ─── Mini line sparkline ───────────────────────────────────────────────────────
function drawSparkline(
  doc: jsPDF,
  data: { label: string; value: number }[],
  x: number,
  y: number,
  w: number,
  h: number
): void {
  if (data.length < 2) return
  const max = Math.max(...data.map(d => d.value), 1)
  const xStep = w / (data.length - 1)

  // Grid lines
  setDrawColor(doc, LIGHT_GRAY)
  doc.setLineWidth(0.3)
  for (let i = 0; i <= 4; i++) {
    const gy = y + h - (i / 4) * h
    doc.line(x, gy, x + w, gy)
  }

  // Area fill — draw filled polygon under the line
  const pts = data.map((d, i) => ({ px: x + i * xStep, py: y + h - (d.value / max) * h }))
  // light orange tint area
  doc.setFillColor(253, 235, 220)

  // Line
  setDrawColor(doc, BRAND_ACCENT)
  doc.setLineWidth(1.2)
  for (let i = 1; i < pts.length; i++) {
    doc.line(pts[i - 1].px, pts[i - 1].py, pts[i].px, pts[i].py)
  }

  // Dots
  pts.forEach(p => {
    setFill(doc, '#ffffff')
    doc.circle(p.px, p.py, 1, 'F')
    setFill(doc, BRAND_ACCENT)
    doc.circle(p.px, p.py, 0.8, 'F')
  })

  // X-axis labels (every nth)
  const step = Math.ceil(data.length / 8)
  doc.setFontSize(6)
  setTextColor(doc, GRAY)
  data.forEach((d, i) => {
    if (i % step === 0 || i === data.length - 1) {
      doc.text(d.label, x + i * xStep, y + h + 5, { align: 'center' })
    }
  })
}

// ─── Page footer ───────────────────────────────────────────────────────────────
function drawFooter(doc: jsPDF, pageNum: number, totalPages: number, logo: { data: string; w: number; h: number } | null) {
  const pageH = doc.internal.pageSize.height
  const pageW = doc.internal.pageSize.width

  // Footer background
  setFill(doc, BRAND_LIGHT)
  doc.rect(0, pageH - 14, pageW, 14, 'F')

  // Top border line on footer
  setDrawColor(doc, BRAND_ACCENT)
  doc.setLineWidth(0.5)
  doc.line(0, pageH - 14, pageW, pageH - 14)

  // Small logo in footer
  if (logo) {
    addImageContain(doc, logo, 14, pageH - 12, 18, 9)
  }

  // Company name text
  setTextColor(doc, BRAND_PRIMARY)
  doc.setFontSize(7)
  doc.setFont('helvetica', 'bold')
  doc.text('ESNA LIMITED', logo ? 35 : 14, pageH - 7)

  setTextColor(doc, GRAY)
  doc.setFont('helvetica', 'normal')
  doc.text('— Confidential Business Report', logo ? 56 : 38, pageH - 7)

  // Page number (right)
  doc.setFontSize(7)
  doc.text(`Page ${pageNum} of ${totalPages}`, pageW - 14, pageH - 7, { align: 'right' })
}

// ─── Check remaining space, add page if needed ─────────────────────────────────
function checkPage(doc: jsPDF, y: number, needed: number, pageNum: { v: number }): number {
  const pageH = doc.internal.pageSize.height
  if (y + needed > pageH - 20) {
    doc.addPage()
    pageNum.v++
    return 20
  }
  return y
}

// ─── Main export function ──────────────────────────────────────────────────────
export interface ReportData {
  period: string
  branchName: string
  summary: {
    totalRevenue: number
    totalSalesCount: number
    totalDiscount: number
    itemsSold: number
    avgOrderValue: number
  }
  trends: { label: string; value: number }[]
  topProducts: { name: string; sku: string; unitsSold: number; revenue: number }[]
  paymentMethods: { method: string; count: number; revenue: number }[]
  categories: { category: string; revenue: number; unitsSold: number }[]
  lowStock: { name: string; sku: string; stock: number; minStock: number }[]
}

export async function generateReportPDF(data: ReportData): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const pageNum = { v: 1 }

  // Load logo once
  const logo = await loadImageAsBase64('/esna.png')

  // ── Cover ──────────────────────────────────────────────────────────────────
  let y = drawCover(doc, data.period, data.branchName, logo)

  // ── KPIs ───────────────────────────────────────────────────────────────────
  y = drawKpiRow(doc, y, [
    { label: 'Total Revenue',  value: formatCurrency(data.summary.totalRevenue),  sub: `${data.summary.totalSalesCount} orders` },
    { label: 'Avg Order',      value: formatCurrency(data.summary.avgOrderValue), sub: 'per transaction' },
    { label: 'Items Sold',     value: String(data.summary.itemsSold),             sub: 'units total' },
    { label: 'Total Discount', value: formatCurrency(data.summary.totalDiscount), sub: 'given away' },
  ])

  // ── Sales Trend sparkline ──────────────────────────────────────────────────
  y = checkPage(doc, y, 50, pageNum)
  y = sectionHeader(doc, 'Sales Trend', y)

  if (data.trends.length >= 2) {
    drawSparkline(doc, data.trends, 14, y, 182, 35)
    y += 45
  } else {
    setTextColor(doc, GRAY)
    doc.setFontSize(8)
    doc.text('Not enough data for trend chart', 14, y + 5)
    y += 12
  }

  // ── Top Products ───────────────────────────────────────────────────────────
  y = checkPage(doc, y, 10 + data.topProducts.length * 10, pageNum)
  y = sectionHeader(doc, 'Top Selling Products', y)

  if (data.topProducts.length === 0) {
    setTextColor(doc, GRAY); doc.setFontSize(8); doc.text('No sales data', 14, y + 4); y += 10
  } else {
    const maxUnits = data.topProducts[0]?.unitsSold ?? 1
    y = drawHorizontalBars(
      doc, y,
      data.topProducts.map((p, i) => ({
        label: `${i + 1}. ${p.name}`,
        value: p.unitsSold,
        sub: `${formatCurrency(p.revenue)} revenue`,
      })),
      maxUnits,
      v => `${v} units`,
      BRAND_ACCENT
    )
  }

  // ── Payment Methods ────────────────────────────────────────────────────────
  y = checkPage(doc, y, 10 + data.paymentMethods.length * 14, pageNum)
  y = sectionHeader(doc, 'Payment Method Breakdown', y)

  if (data.paymentMethods.length === 0) {
    setTextColor(doc, GRAY); doc.setFontSize(8); doc.text('No payment data', 14, y + 4); y += 10
  } else {
    autoTable(doc, {
      startY: y,
      head: [['Method', 'Orders', 'Revenue', '% of Total']],
      body: (() => {
        const total = data.paymentMethods.reduce((s, p) => s + p.revenue, 0)
        return data.paymentMethods.map(p => [
          p.method.charAt(0).toUpperCase() + p.method.slice(1),
          String(p.count),
          formatCurrency(p.revenue),
          total > 0 ? `${((p.revenue / total) * 100).toFixed(1)}%` : '0%',
        ])
      })(),
      theme: 'striped',
      headStyles: { fillColor: hexToRgb(BRAND_PRIMARY), fontSize: 8, fontStyle: 'bold' },
      bodyStyles: { fontSize: 8 },
      alternateRowStyles: { fillColor: hexToRgb(BRAND_LIGHT) },
      margin: { left: 14, right: 14 },
      tableWidth: 182,
    })
    y = (doc as any).lastAutoTable.finalY + 6
  }

  // ── Category Revenue ───────────────────────────────────────────────────────
  y = checkPage(doc, y, 10 + data.categories.length * 10, pageNum)
  y = sectionHeader(doc, 'Revenue by Category', y)

  if (data.categories.length === 0) {
    setTextColor(doc, GRAY); doc.setFontSize(8); doc.text('No category data', 14, y + 4); y += 10
  } else {
    const maxRev = data.categories[0]?.revenue ?? 1
    y = drawHorizontalBars(
      doc, y,
      data.categories.map(c => ({
        label: c.category,
        value: c.revenue,
        sub: `${c.unitsSold} units`,
      })),
      maxRev,
      formatCurrency,
      BRAND_PRIMARY
    )
  }

  // ── Low Stock Alerts ───────────────────────────────────────────────────────
  if (data.lowStock.length > 0) {
    y = checkPage(doc, y, 10 + Math.min(data.lowStock.length, 20) * 8, pageNum)
    y = sectionHeader(doc, `Low Stock Alerts (${data.lowStock.length} items)`, y)

    autoTable(doc, {
      startY: y,
      head: [['Product', 'SKU', 'Current Stock', 'Min Level', 'Status']],
      body: data.lowStock.slice(0, 30).map(p => [
        p.name,
        p.sku,
        String(p.stock),
        String(p.minStock),
        p.stock === 0 ? 'OUT OF STOCK' : 'LOW STOCK',
      ]),
      theme: 'striped',
      headStyles: { fillColor: hexToRgb(BRAND_PRIMARY), fontSize: 8, fontStyle: 'bold' },
      bodyStyles: { fontSize: 8 },
      alternateRowStyles: { fillColor: hexToRgb(BRAND_LIGHT) },
      didDrawCell: (hookData) => {
        if (hookData.column.index === 4 && hookData.section === 'body') {
          const val = String(hookData.cell.raw)
          if (val === 'OUT OF STOCK') {
            doc.setTextColor(220, 38, 38)
            doc.setFont('helvetica', 'bold')
          } else {
            doc.setTextColor(217, 119, 6)
            doc.setFont('helvetica', 'bold')
          }
        }
      },
      margin: { left: 14, right: 14 },
      tableWidth: 182,
    })
    y = (doc as any).lastAutoTable.finalY + 6
  }

  // ── Footer on all pages ────────────────────────────────────────────────────
  const total = doc.getNumberOfPages()
  for (let i = 1; i <= total; i++) {
    doc.setPage(i)
    drawFooter(doc, i, total, logo)
  }

  // ── Save ───────────────────────────────────────────────────────────────────
  const filename = `esna-report-${new Date().toISOString().slice(0, 10)}.pdf`
  doc.save(filename)
}
