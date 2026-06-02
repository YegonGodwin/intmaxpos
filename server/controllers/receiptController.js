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
  const PW  = doc.page.width;   // 595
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

// ─── Formal A4 invoice ────────────────────────────────────────────────────────
// Page margins: L=50, R=545, W=495. All columns verified to stay within R.
function buildInvoice(doc, sale) {
  const L = 50;
  const R = 545;
  const W = R - L;   // 495

  // ── Header band ──
  const BAND_H = 84;
  doc.rect(0, 0, doc.page.width, BAND_H + 20).fill('#1a1a2e');

  if (LOGO_BUFFER) {
    try {
      // White pill behind logo
      doc.roundedRect(L, 14, 64, 64, 8).fill('#ffffff');
      doc.image(LOGO_BUFFER, L + 4, 18, { 
        fit: [56, 56],
        align: 'center',
        valign: 'center'
      });
    } catch (err) {
      console.error('Logo render error:', err);
      doc.fillColor('#ffffff').fontSize(20).font('Helvetica-Bold')
         .text(BRAND_NAME, L, 30, { width: 200, lineBreak: false });
    }
  } else {
    doc.fillColor('#ffffff').fontSize(20).font('Helvetica-Bold')
       .text(BRAND_NAME, L, 30, { width: 200, lineBreak: false });
  }

  // Brand text right of logo
  doc.fillColor('#ffffff').fontSize(13).font('Helvetica-Bold')
     .text(BRAND_NAME, L + 74, 22, { lineBreak: false });
  doc.fillColor('rgba(255,255,255,0.6)').fontSize(7.5).font('Helvetica')
     .text(BRAND_ADDR, L + 74, 38, { lineBreak: false })
     .text(`${BRAND_PHONE}  |  ${BRAND_EMAIL}`, L + 74, 50, { lineBreak: false });

  // INVOICE label — right side of band
  doc.fillColor('#ffffff').fontSize(28).font('Helvetica-Bold')
     .text('INVOICE', R - 160, 20, { width: 160, align: 'right', lineBreak: false });
  doc.fillColor('rgba(255,255,255,0.55)').fontSize(8.5).font('Helvetica')
     .text(`#INV-${sale.id.slice(-8).toUpperCase()}`, R - 160, 58, { width: 160, align: 'right', lineBreak: false });
  doc.fillColor('rgba(255,255,255,0.45)').fontSize(7.5)
     .text(new Date(sale.createdAt).toLocaleDateString('en-KE'), R - 160, 72, { width: 160, align: 'right', lineBreak: false });

  doc.fillColor('#000000');
  let y = BAND_H + 30;

  // ── Bill-to / details cards ──
  const cardH = 88;
  const halfW = (W - 12) / 2;   // 241.5

  doc.roundedRect(L, y, halfW, cardH, 5).fill('#f7f7fa');
  doc.roundedRect(L + halfW + 12, y, halfW, cardH, 5).fill('#f7f7fa');

  // Left card — Bill To
  doc.fillColor('#9999aa').fontSize(7).font('Helvetica-Bold')
     .text('BILL TO', L + 12, y + 10, { lineBreak: false });
  doc.fillColor('#1a1a2e').fontSize(10).font('Helvetica-Bold')
     .text(sale.Customer?.name ?? 'Walk-in Customer', L + 12, y + 22, { width: halfW - 20, lineBreak: false });
  let cardY = y + 36;
  if (sale.Customer?.email) {
    doc.fillColor('#555').fontSize(8).font('Helvetica')
       .text(sale.Customer.email, L + 12, cardY, { width: halfW - 20, lineBreak: false });
    cardY += 13;
  }
  if (sale.Customer?.phone) {
    doc.fillColor('#555').fontSize(8).font('Helvetica')
       .text(sale.Customer.phone, L + 12, cardY, { width: halfW - 20, lineBreak: false });
  }

  // Right card — Invoice Details
  const rx = L + halfW + 24;
  const rvw = halfW - 36;   // value column width
  doc.fillColor('#9999aa').fontSize(7).font('Helvetica-Bold')
     .text('INVOICE DETAILS', rx, y + 10, { lineBreak: false });
  [
    ['Date:',    new Date(sale.createdAt).toLocaleDateString('en-KE')],
    ['Cashier:', sale.User?.username ?? '—'],
    ['Payment:', sale.paymentMethod.toUpperCase()],
    ['Status:',  sale.status.toUpperCase()],
  ].forEach(([lbl, val], i) => {
    const ry = y + 24 + i * 15;
    doc.fillColor('#888').fontSize(7.5).font('Helvetica')
       .text(lbl, rx, ry, { width: 52, lineBreak: false });
    doc.fillColor('#1a1a2e').font('Helvetica-Bold')
       .text(val, rx + 54, ry, { width: rvw, lineBreak: false });
  });

  y += cardH + 18;

  // ── Table ──
  // Columns (all x relative to page, verified: last col ends at L+495=545=R)
  // #(20) | Description(200) | Qty(45) | Unit Price(110) | Amount(110)  → total=485, gap=10 padding
  const TC = {
    num:   { x: L + 8,   w: 20  },
    desc:  { x: L + 32,  w: 200 },
    qty:   { x: L + 240, w: 45  },
    price: { x: L + 290, w: 110 },
    amt:   { x: L + 405, w: 88  },
  };

  doc.rect(L, y, W, 26).fill('#1a1a2e');
  doc.fillColor('#ffffff').fontSize(7.5).font('Helvetica-Bold');
  doc.text('#',           TC.num.x,   y + 9, { width: TC.num.w,   lineBreak: false });
  doc.text('DESCRIPTION', TC.desc.x,  y + 9, { width: TC.desc.w,  lineBreak: false });
  doc.text('QTY',         TC.qty.x,   y + 9, { width: TC.qty.w,   align: 'right', lineBreak: false });
  doc.text('UNIT PRICE',  TC.price.x, y + 9, { width: TC.price.w, align: 'right', lineBreak: false });
  doc.text('AMOUNT',      TC.amt.x,   y + 9, { width: TC.amt.w,   align: 'right', lineBreak: false });
  y += 26;

  let subtotal = 0;
  sale.SaleItems.forEach((item, i) => {
    if (y > doc.page.height - 140) {
      doc.addPage(); y = 40;
    }
    const rowH = 26;
    doc.rect(L, y, W, rowH).fill(i % 2 === 0 ? '#ffffff' : '#f9f9fc');
    const name = item.Product?.name ?? `Product #${item.productId.slice(-6)}`;

    doc.fillColor('#aaa').fontSize(7.5).font('Helvetica')
       .text(String(i + 1), TC.num.x, y + 9, { width: TC.num.w, lineBreak: false });
    doc.fillColor('#1a1a2e').fontSize(8).font('Helvetica-Bold')
       .text(name, TC.desc.x, y + 5, { width: TC.desc.w, lineBreak: false });
    if (item.Product?.sku) {
      doc.fillColor('#bbb').fontSize(6.5).font('Helvetica')
         .text(`SKU: ${item.Product.sku}`, TC.desc.x, y + 16, { width: TC.desc.w, lineBreak: false });
    }
    doc.fillColor('#444').fontSize(8).font('Helvetica');
    doc.text(String(item.quantity),   TC.qty.x,   y + 9, { width: TC.qty.w,   align: 'right', lineBreak: false });
    doc.text(fmtKsh(item.unitPrice),  TC.price.x, y + 9, { width: TC.price.w, align: 'right', lineBreak: false });
    doc.fillColor('#1a1a2e').font('Helvetica-Bold');
    doc.text(fmtKsh(item.totalPrice), TC.amt.x,   y + 9, { width: TC.amt.w,   align: 'right', lineBreak: false });

    subtotal += parseFloat(item.totalPrice);
    y += rowH;
  });

  doc.moveTo(L, y).lineTo(R, y).strokeColor('#dddddd').lineWidth(1).stroke();
  y += 18;

  // ── Totals block ──
  const vat   = subtotal * VAT_RATE;
  const total = parseFloat(sale.totalAmount);
  // Totals sit in right 220px, label 100px + value 110px = 210px + 10px padding
  const TX = R - 220;
  const TLW = 100;
  const TVW = 110;

  const tRow = (label, value, bold = false) => {
    doc.fillColor('#666').fontSize(8.5).font(bold ? 'Helvetica-Bold' : 'Helvetica')
       .text(label, TX, y, { width: TLW, lineBreak: false });
    doc.fillColor('#1a1a2e').font('Helvetica-Bold')
       .text(value, TX + TLW, y, { width: TVW, align: 'right', lineBreak: false });
    y += 16;
  };

  tRow('Subtotal', fmtKsh(subtotal));
  tRow(`VAT (${VAT_RATE * 100}%)`, fmtKsh(vat));

  if (sale.status === 'unpaid' || sale.status === 'partially_paid') {
    tRow('Amount Paid', fmtKsh(sale.paidAmount ?? 0));
  } else if (sale.amountTendered && sale.paymentMethod !== 'credit') {
    tRow('Amount Tendered', fmtKsh(sale.amountTendered));
    if (sale.change && parseFloat(sale.change) > 0) {
      tRow('Change', fmtKsh(sale.change));
    }
  }

  y += 6;
  doc.rect(TX - 10, y, TLW + TVW + 10, 30).fill('#1a1a2e');
  doc.fillColor('#ffffff').fontSize(10).font('Helvetica-Bold');
  const totalLabel = (sale.status === 'unpaid' || sale.status === 'partially_paid') ? 'BALANCE DUE' : 'TOTAL PAID';
  const totalValue = (sale.status === 'unpaid' || sale.status === 'partially_paid') ? fmtKsh(sale.balanceDue) : fmtKsh(total);
  doc.text(totalLabel, TX,        y + 10, { width: TLW, lineBreak: false });
  doc.text(totalValue, TX + TLW,  y + 10, { width: TVW, align: 'right', lineBreak: false });
  y += 46;

  // ── Footer ──
  const footerY = Math.max(y + 20, doc.page.height - 55);
  doc.moveTo(L, footerY).lineTo(R, footerY).strokeColor('#e0e0e0').lineWidth(0.5).stroke();
  doc.fillColor('#aaaaaa').fontSize(7.5).font('Helvetica')
     .text('This is a computer-generated invoice and does not require a signature.', L, footerY + 10, { width: W, align: 'center', lineBreak: false });
  doc.text(`Thank you for your business — ${BRAND_NAME}`, L, footerY + 22, { width: W, align: 'center', lineBreak: false });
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

    const docOptions = { margin: 50, size: 'A4' };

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
