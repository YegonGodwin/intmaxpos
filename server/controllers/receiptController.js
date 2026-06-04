const PDFDocument = require('pdfkit');
const path        = require('path');
const fs          = require('fs');
const { Sale, SaleItem, Product, User, Customer } = require('../models');

// Load logo into buffer for better reliability
let LOGO_BUFFER = null;
const LOGO_PATH = path.resolve(__dirname, '../../client/public/esna.png');

try {
  if (fs.existsSync(LOGO_PATH)) {
    LOGO_BUFFER = fs.readFileSync(LOGO_PATH);
    console.log('Logo loaded successfully from:', LOGO_PATH);
  } else {
    console.warn('Logo file not found at:', LOGO_PATH);
  }
} catch (err) {
  console.error('Failed to read logo file:', err);
}

const BRAND_NAME   = 'ESNA LIMITED';
const BRAND_ADDR   = 'Your Business Address Here';
const BRAND_PHONE  = '+254 700 000 000';
const BRAND_EMAIL  = 'info@esnalimited.com';
const VAT_RATE     = 0.16;

// ─── Shared: fetch sale with all relations ────────────────────────────────────
async function fetchSale(id) {
  return Sale.findByPk(id, {
    include: [
      { model: SaleItem, include: [Product] },
      { model: User, attributes: ['username'] },
      { model: Customer, attributes: ['id', 'name', 'email', 'phone'], required: false },
    ],
  });
}

// ─── Thermal-style receipt ────────────────────────────────────────────────────
// All coordinates explicit. Receipt column is 340px wide, centered on A4 (595px).
function buildReceipt(doc, sale) {
  const PW  = doc.page.width;   // 420 (A5)
  const W   = 340;
  const L   = (PW - W) / 2;    // 127.5
  const R   = L + W;
  const ROW = 17;
  let   y   = 40;

  // ── Logo (maintained aspect ratio) ──
  if (LOGO_BUFFER) {
    try {
      const maxW = 140;
      const maxH = 60;
      doc.image(LOGO_BUFFER, L + (W - maxW) / 2, y, { 
        fit: [maxW, maxH],
        align: 'center',
        valign: 'center'
      });
      y += maxH + 10;
    } catch (err) {
      console.error('Logo render error:', err);
      doc.fillColor('#1a1a2e').fontSize(18).font('Helvetica-Bold')
         .text(BRAND_NAME, L, y, { width: W, align: 'center', lineBreak: false });
      y += 24;
    }
  } else {
    doc.fillColor('#1a1a2e').fontSize(18).font('Helvetica-Bold')
       .text(BRAND_NAME, L, y, { width: W, align: 'center', lineBreak: false });
    y += 24;
  }

  doc.fillColor('#555555').fontSize(8).font('Helvetica')
     .text(BRAND_ADDR, L, y, { width: W, align: 'center', lineBreak: false });
  y += 12;
  doc.text(`Tel: ${BRAND_PHONE}`, L, y, { width: W, align: 'center', lineBreak: false });
  y += 16;
  dashedLineAt(doc, L, R, y); y += 10;

  // ── Meta ──
  doc.fillColor('#000000').fontSize(8.5).font('Helvetica');
  y = metaRowAt(doc, L, W, y, ROW, 'Receipt No:', `#${sale.id.slice(-8).toUpperCase()}`);
  y = metaRowAt(doc, L, W, y, ROW, 'Date:', new Date(sale.createdAt).toLocaleString('en-KE'));
  y = metaRowAt(doc, L, W, y, ROW, 'Cashier:', sale.User?.username ?? '—');
  y = metaRowAt(doc, L, W, y, ROW, 'Payment:', sale.paymentMethod.toUpperCase());
  if (sale.Customer) {
    y = metaRowAt(doc, L, W, y, ROW, 'Customer:', sale.Customer.name);
  }
  y += 6;
  dashedLineAt(doc, L, R, y); y += 10;

  // ── Table header ──
  // Columns: Item(name) | Qty | Unit Price | Total
  // Fixed pixel positions so nothing overflows
  const C = {
    name:  { x: L,       w: 140 },
    qty:   { x: L + 144, w: 30  },
    price: { x: L + 178, w: 76  },
    total: { x: L + 258, w: 82  },
  };

  doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#000000');
  doc.text('ITEM',       C.name.x,  y, { width: C.name.w,  lineBreak: false });
  doc.text('QTY',        C.qty.x,   y, { width: C.qty.w,   align: 'center', lineBreak: false });
  doc.text('UNIT PRICE', C.price.x, y, { width: C.price.w, align: 'right',  lineBreak: false });
  doc.text('TOTAL',      C.total.x, y, { width: C.total.w, align: 'right',  lineBreak: false });
  y += 12;
  dashedLineAt(doc, L, R, y); y += 7;

  // ── Line items ──
  doc.font('Helvetica').fontSize(8.5).fillColor('#000000');
  let subtotal = 0;
  for (const item of sale.SaleItems) {
    if (y > doc.page.height - 120) {
      doc.addPage(); y = 40;
      dashedLineAt(doc, L, R, y); y += 10;
    }
    const name = item.Product?.name ?? `Product #${item.productId.slice(-6)}`;
    doc.text(name,                    C.name.x,  y, { width: C.name.w,  lineBreak: false });
    doc.text(String(item.quantity),   C.qty.x,   y, { width: C.qty.w,   align: 'center', lineBreak: false });
    doc.text(fmtKsh(item.unitPrice),  C.price.x, y, { width: C.price.w, align: 'right',  lineBreak: false });
    doc.text(fmtKsh(item.totalPrice), C.total.x, y, { width: C.total.w, align: 'right',  lineBreak: false });
    y += ROW;
    subtotal += parseFloat(item.totalPrice);
  }

  const vat   = subtotal * VAT_RATE;
  const total = parseFloat(sale.totalAmount);

  y += 4;
  dashedLineAt(doc, L, R, y); y += 10;

  // ── Totals ──
  doc.font('Helvetica').fontSize(8.5).fillColor('#000000');
  y = metaRowAt(doc, L, W, y, ROW, 'Subtotal:', fmtKsh(subtotal));
  y = metaRowAt(doc, L, W, y, ROW, `VAT (${VAT_RATE * 100}%):`, fmtKsh(vat));

  if (sale.amountTendered && sale.paymentMethod !== 'credit') {
    y = metaRowAt(doc, L, W, y, ROW, 'Tendered:', fmtKsh(sale.amountTendered));
  }
  if (sale.change && parseFloat(sale.change) > 0) {
    y = metaRowAt(doc, L, W, y, ROW, 'Change:', fmtKsh(sale.change));
  }

  y += 4;
  // Total bar
  doc.rect(L, y, W, 22).fill('#1a1a2e');
  doc.fillColor('#ffffff').fontSize(10).font('Helvetica-Bold');
  doc.text('TOTAL', L + 10, y + 6, { width: W * 0.45, lineBreak: false });
  doc.text(fmtKsh(total), L + W * 0.45, y + 6, { width: W * 0.5, align: 'right', lineBreak: false });
  y += 28;

  if (sale.status === 'unpaid' || sale.status === 'partially_paid') {
    doc.rect(L, y, W, 20).fill('#fff3e0');
    doc.fillColor('#e65100').fontSize(9).font('Helvetica-Bold');
    doc.text('BALANCE DUE', L + 10, y + 5, { width: W * 0.5, lineBreak: false });
    doc.text(fmtKsh(sale.balanceDue), L + W * 0.5, y + 5, { width: W * 0.45, align: 'right', lineBreak: false });
    y += 26;
  }

  y += 6;
  dashedLineAt(doc, L, R, y); y += 14;

  // ── Footer ──
  doc.fillColor('#777777').font('Helvetica').fontSize(7.5)
     .text('Thank you for shopping with us!', L, y, { width: W, align: 'center', lineBreak: false });
  y += 12;
  doc.text('Goods once sold are not returnable.', L, y, { width: W, align: 'center', lineBreak: false });
  y += 14;
  doc.fillColor('#1a1a2e').font('Helvetica-Bold').fontSize(8)
     .text(`*** ${BRAND_NAME} ***`, L, y, { width: W, align: 'center', lineBreak: false });
}

// ─── Formal A5 invoice ────────────────────────────────────────────────────────
// A5 portrait: 420 × 595 pt. Margins: L=30, R=390, W=360.
function buildInvoice(doc, sale) {
  const L = 30;
  const R = 390;
  const W = R - L;  // 360

  // ── Header ───────────────────────────────────────────────────────────────
  // Orange accent top border, then logo + brand left, INVOICE title right on white paper
  doc.rect(0, 0, 420, 3).fill('#f26722');

  // Logo
  if (LOGO_BUFFER) {
    try { doc.image(LOGO_BUFFER, L, 10, { fit: [40, 40] }); } catch (_) { /* no logo */ }
  }

  // Brand name + address
  doc.fillColor('#1a1e52').fontSize(13).font('Helvetica-Bold')
     .text(BRAND_NAME, L + 50, 12, { lineBreak: false });
  doc.fillColor('#666666').fontSize(7.5).font('Helvetica')
     .text(BRAND_ADDR, L + 50, 27, { lineBreak: false })
     .text(`${BRAND_PHONE}  ·  ${BRAND_EMAIL}`, L + 50, 37, { lineBreak: false });

  // INVOICE title (right)
  doc.fillColor('#1a1e52').fontSize(22).font('Helvetica-Bold')
     .text('INVOICE', 0, 10, { width: R + 30, align: 'right', lineBreak: false });
  doc.fillColor('#888888').fontSize(8).font('Helvetica')
     .text(`#INV-${sale.id.slice(-8).toUpperCase()}`, 0, 37, { width: R + 30, align: 'right', lineBreak: false })
     .text(new Date(sale.createdAt).toLocaleDateString('en-KE'), 0, 47, { width: R + 30, align: 'right', lineBreak: false });

  // Divider under header
  doc.moveTo(L, 58).lineTo(R, 58).strokeColor('#e2e8f0').lineWidth(0.8).stroke();

  let y = 68;

  // ── Bill-to / Details row ─────────────────────────────────────────────────
  const colW = (W - 16) / 2;

  // Bill To box
  doc.roundedRect(L, y, colW, 60, 3).fill('#f7f8fc');
  doc.fillColor('#1a1e52').fontSize(7).font('Helvetica-Bold')
     .text('BILL TO', L + 8, y + 8, { lineBreak: false });
  doc.moveTo(L + 8, y + 16).lineTo(L + colW - 8, y + 16).strokeColor('#e2e8f0').lineWidth(0.5).stroke();
  doc.fillColor('#1a1a2e').fontSize(9.5).font('Helvetica-Bold')
     .text(sale.Customer?.name ?? 'Walk-in Customer', L + 8, y + 21, { width: colW - 16, lineBreak: false });
  doc.fillColor('#555555').fontSize(8).font('Helvetica');
  let addrY = y + 33;
  if (sale.Customer?.email) { doc.text(sale.Customer.email, L + 8, addrY, { lineBreak: false }); addrY += 12; }
  if (sale.Customer?.phone) { doc.text(sale.Customer.phone, L + 8, addrY, { lineBreak: false }); }

  // Details box
  const dX = L + colW + 16;
  doc.roundedRect(dX, y, colW, 60, 3).fill('#f7f8fc');
  doc.fillColor('#1a1e52').fontSize(7).font('Helvetica-Bold')
     .text('DETAILS', dX + 8, y + 8, { lineBreak: false });
  doc.moveTo(dX + 8, y + 16).lineTo(dX + colW - 8, y + 16).strokeColor('#e2e8f0').lineWidth(0.5).stroke();

  const dRow = (label, val, rowY) => {
    doc.fillColor('#888888').fontSize(7.5).font('Helvetica').text(label, dX + 8, rowY, { lineBreak: false });
    doc.fillColor('#1a1a2e').font('Helvetica-Bold').text(val, dX + 8, rowY, { width: colW - 16, align: 'right', lineBreak: false });
  };
  dRow('Date:',    new Date(sale.createdAt).toLocaleDateString('en-KE'), y + 22);
  dRow('Payment:', sale.paymentMethod.toUpperCase(),                      y + 33);
  dRow('Status:',  sale.status.toUpperCase().replace('_', ' '),           y + 44);
  dRow('Cashier:', sale.User?.username ?? '—',                            y + 55);

  y += 76;

  // ── Line items table ──────────────────────────────────────────────────────
  // Columns: # | Description | Qty | Unit Price | Amount
  const TC = {
    num:   { x: L,       w: 18  },
    desc:  { x: L + 22,  w: 150 },
    qty:   { x: L + 176, w: 30  },
    price: { x: L + 210, w: 72  },
    amt:   { x: L + 286, w: 74  },
  };

  // Table header bar
  doc.rect(L, y, W, 18).fill('#f4f5f9');
  doc.moveTo(L, y).lineTo(R, y).strokeColor('#1a1e52').lineWidth(0.8).stroke();
  doc.fillColor('#1a1e52').fontSize(7).font('Helvetica-Bold');
  doc.text('#',          TC.num.x + 2,  y + 5.5, { lineBreak: false });
  doc.text('DESCRIPTION',TC.desc.x,     y + 5.5, { lineBreak: false });
  doc.text('QTY',        TC.qty.x,      y + 5.5, { width: TC.qty.w,   align: 'center', lineBreak: false });
  doc.text('UNIT PRICE', TC.price.x,    y + 5.5, { width: TC.price.w, align: 'right',  lineBreak: false });
  doc.text('AMOUNT',     TC.amt.x,      y + 5.5, { width: TC.amt.w,   align: 'right',  lineBreak: false });
  y += 18;

  let subtotal = 0;
  sale.SaleItems.forEach((item, i) => {
    if (y > 560) { doc.addPage([420, 595]); y = 30; }
    const rowH = 20;
    if (i % 2 === 1) doc.rect(L, y, W, rowH).fill('#f9fafb');

    const name = item.Product?.name ?? `Product #${item.productId.slice(-6)}`;
    doc.fillColor('#888888').fontSize(8).font('Helvetica').text(String(i + 1), TC.num.x + 2, y + 6, { lineBreak: false });
    doc.fillColor('#1a1a2e').font('Helvetica-Bold').fontSize(8).text(name, TC.desc.x, y + 6, { width: TC.desc.w, lineBreak: false });
    if (item.Product?.sku) {
      doc.fillColor('#aaaaaa').fontSize(6.5).font('Helvetica').text(`SKU: ${item.Product.sku}`, TC.desc.x, y + 15, { lineBreak: false });
    }
    doc.fillColor('#444444').fontSize(8).font('Helvetica');
    doc.text(String(item.quantity),   TC.qty.x,   y + 6, { width: TC.qty.w,   align: 'center', lineBreak: false });
    doc.text(fmtKsh(item.unitPrice),  TC.price.x, y + 6, { width: TC.price.w, align: 'right',  lineBreak: false });
    doc.fillColor('#1a1a2e').font('Helvetica-Bold');
    doc.text(fmtKsh(item.totalPrice), TC.amt.x,   y + 6, { width: TC.amt.w,   align: 'right',  lineBreak: false });

    subtotal += parseFloat(item.totalPrice);
    y += rowH;
  });

  // Bottom table border
  doc.moveTo(L, y).lineTo(R, y).strokeColor('#e2e8f0').lineWidth(0.5).stroke();
  y += 12;

  // ── Totals block ──────────────────────────────────────────────────────────
  const vat   = subtotal * VAT_RATE;
  const total = parseFloat(sale.totalAmount);
  const TX    = R - 170;
  const TLW   = 80;
  const TVW   = 90;

  const tRow = (label, value) => {
    doc.fillColor('#666666').fontSize(8.5).font('Helvetica').text(label, TX, y, { lineBreak: false });
    doc.fillColor('#1a1a2e').font('Helvetica-Bold').text(value, TX, y, { width: TLW + TVW, align: 'right', lineBreak: false });
    y += 15;
  };

  tRow('Subtotal', fmtKsh(subtotal));
  tRow(`VAT (${VAT_RATE * 100}%)`, fmtKsh(vat));

  if (sale.status === 'unpaid' || sale.status === 'partially_paid') {
    tRow('Amount Paid', fmtKsh(sale.paidAmount ?? 0));
  } else {
    if (sale.amountTendered && sale.paymentMethod !== 'credit') tRow('Tendered', fmtKsh(sale.amountTendered));
    if (sale.change && parseFloat(sale.change) > 0) tRow('Change', fmtKsh(sale.change));
  }

  y += 4;
  const isBalance = sale.status === 'unpaid' || sale.status === 'partially_paid';
  const totalLabel = isBalance ? 'BALANCE DUE' : 'TOTAL PAID';
  const totalValue = isBalance ? fmtKsh(sale.balanceDue) : fmtKsh(total);
  const totalBg    = isBalance ? '#fff3e0' : '#1a1e52';
  const totalFg    = isBalance ? '#e65100' : '#ffffff';

  doc.roundedRect(TX, y, TLW + TVW, 22, 3).fill(totalBg);
  doc.fillColor(totalFg).fontSize(9).font('Helvetica-Bold');
  doc.text(totalLabel, TX + 8, y + 7, { lineBreak: false });
  doc.text(totalValue, TX, y + 7, { width: TLW + TVW - 8, align: 'right', lineBreak: false });
  y += 30;

  // ── Footer ────────────────────────────────────────────────────────────────
  const footerY = Math.max(y + 10, 555);
  doc.moveTo(L, footerY).lineTo(R, footerY).strokeColor('#e2e8f0').lineWidth(0.5).stroke();
  doc.fillColor('#aaaaaa').fontSize(7).font('Helvetica')
     .text('Computer-generated invoice — no signature required.', L, footerY + 7, { width: W, align: 'center', lineBreak: false });
  doc.fillColor('#1a1e52').font('Helvetica-Bold').fontSize(7.5)
     .text(`Thank you for your business  ·  ${BRAND_NAME}`, L, footerY + 17, { width: W, align: 'center', lineBreak: false });
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function fmtKsh(val) {
  return 'Ksh ' + Number(val).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function dashedLineAt(doc, x1, x2, y) {
  doc.moveTo(x1, y).lineTo(x2, y).dash(3, { space: 3 }).strokeColor('#cccccc').lineWidth(0.5).stroke().undash();
}

// Two-column label/value row; returns next y
function metaRowAt(doc, L, W, y, rowH, label, value) {
  doc.text(label, L,           y, { width: W * 0.48, lineBreak: false });
  doc.text(value, L + W * 0.48, y, { width: W * 0.52, align: 'right', lineBreak: false });
  return y + rowH;
}

// ─── Controller ───────────────────────────────────────────────────────────────
exports.generateReceipt = async (req, res) => {
  try {
    const sale = await fetchSale(req.params.id);
    if (!sale) return res.status(404).json({ message: 'Sale not found' });

    const isInvoice = req.query.type === 'invoice';
    const filename  = isInvoice
      ? `invoice-INV-${sale.id.slice(-8).toUpperCase()}.pdf`
      : `receipt-${sale.id.slice(-8).toUpperCase()}.pdf`;

    // Both receipt and invoice use A5 portrait (420×595pt).
    const docOptions = { margin: 0, size: [420, 595] };

    const doc = new PDFDocument(docOptions);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    doc.pipe(res);

    if (isInvoice) {
      buildInvoice(doc, sale);
    } else {
      buildReceipt(doc, sale);
    }

    doc.end();
  } catch (error) {
    console.error('Receipt/Invoice generation error:', error);
    res.status(500).json({ message: 'Error generating document' });
  }
};
