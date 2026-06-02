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

  // ── Header ──
  let y = 40;
  
  // Left side: Logo & Brand
  if (LOGO_BUFFER) {
    try {
      doc.image(LOGO_BUFFER, L, y, { fit: [60, 60] });
      y += 65;
    } catch (err) {
      console.error('Logo render error:', err);
      doc.fillColor('#1a1a2e').fontSize(20).font('Helvetica-Bold')
         .text(BRAND_NAME, L, y);
      y += 25;
    }
  } else {
    doc.fillColor('#1a1a2e').fontSize(20).font('Helvetica-Bold')
       .text(BRAND_NAME, L, y);
    y += 25;
  }

  const brandY = 40;
  doc.fillColor('#1a1a2e').fontSize(14).font('Helvetica-Bold')
     .text(BRAND_NAME, L + 75, brandY);
  doc.fillColor('#555555').fontSize(8).font('Helvetica')
     .text(BRAND_ADDR, L + 75, brandY + 18)
     .text(`${BRAND_PHONE}  |  ${BRAND_EMAIL}`, L + 75, brandY + 30);

  // Right side: Invoice Title
  doc.fillColor('#1a1a2e').fontSize(24).font('Helvetica-Bold')
     .text('INVOICE', R - 150, 40, { width: 150, align: 'right' });
  doc.fillColor('#888888').fontSize(9).font('Helvetica')
     .text(`#INV-${sale.id.slice(-8).toUpperCase()}`, R - 150, 68, { width: 150, align: 'right' });
  doc.text(new Date(sale.createdAt).toLocaleDateString('en-KE'), R - 150, 80, { width: 150, align: 'right' });

  y = Math.max(y, 110);
  doc.moveTo(L, y).lineTo(R, y).strokeColor('#eeeeee').lineWidth(1).stroke();
  y += 20;

  // ── Bill-to / details cards ──
  const colW = (W - 20) / 2;
  
  // Bill To
  const billToY = y;
  doc.fillColor('#1a1a2e').fontSize(8).font('Helvetica-Bold')
     .text('BILL TO', L, y);
  doc.fontSize(11).text(sale.Customer?.name ?? 'Walk-in Customer', L, y + 14);
  doc.fillColor('#555555').fontSize(9).font('Helvetica');
  let addrY = y + 28;
  if (sale.Customer?.email) {
    doc.text(sale.Customer.email, L, addrY);
    addrY += 14;
  }
  if (sale.Customer?.phone) {
    doc.text(sale.Customer.phone, L, addrY);
  }

  // Invoice Details
  const detailsX = L + colW + 20;
  doc.fillColor('#1a1a2e').fontSize(8).font('Helvetica-Bold')
     .text('INVOICE DETAILS', detailsX, y);
  
  const detailRow = (lbl, val, rowY) => {
    doc.fillColor('#888888').fontSize(8).font('Helvetica').text(lbl, detailsX, rowY);
    doc.fillColor('#1a1a2e').font('Helvetica-Bold').text(val, detailsX + 70, rowY, { width: colW - 70, align: 'right' });
  };

  detailRow('Date:',    new Date(sale.createdAt).toLocaleDateString('en-KE'), y + 14);
  detailRow('Payment:', sale.paymentMethod.toUpperCase(), y + 28);
  detailRow('Status:',  sale.status.toUpperCase().replace('_', ' '), y + 42);
  detailRow('Cashier:', sale.User?.username ?? '—', y + 56);

  y += 85;

  // ── Table ──
  const TC = {
    num:   { x: L,       w: 25  },
    desc:  { x: L + 30,  w: 210 },
    qty:   { x: L + 245, w: 40  },
    price: { x: L + 290, w: 100 },
    amt:   { x: L + 395, w: 100 },
  };

  // Header
  doc.moveTo(L, y).lineTo(R, y).strokeColor('#1a1a2e').lineWidth(1.5).stroke();
  y += 6;
  doc.fillColor('#1a1a2e').fontSize(8).font('Helvetica-Bold');
  doc.text('#',           TC.num.x,   y);
  doc.text('DESCRIPTION', TC.desc.x,  y);
  doc.text('QTY',         TC.qty.x,   y, { width: TC.qty.w, align: 'right' });
  doc.text('UNIT PRICE',  TC.price.x, y, { width: TC.price.w, align: 'right' });
  doc.text('AMOUNT',      TC.amt.x,   y, { width: TC.amt.w, align: 'right' });
  y += 14;
  doc.moveTo(L, y).lineTo(R, y).strokeColor('#dddddd').lineWidth(0.5).stroke();
  y += 10;

  // Rows
  let subtotal = 0;
  sale.SaleItems.forEach((item, i) => {
    if (y > doc.page.height - 100) {
      doc.addPage(); y = 50;
    }
    const name = item.Product?.name ?? `Product #${item.productId.slice(-6)}`;
    
    doc.fillColor('#888888').fontSize(8).font('Helvetica').text(String(i + 1), TC.num.x, y);
    doc.fillColor('#1a1a2e').font('Helvetica-Bold').text(name, TC.desc.x, y);
    if (item.Product?.sku) {
      doc.fillColor('#aaaaaa').fontSize(7).font('Helvetica').text(`SKU: ${item.Product.sku}`, TC.desc.x, y + 10);
    }
    
    doc.fillColor('#1a1a2e').fontSize(8).font('Helvetica');
    doc.text(String(item.quantity), TC.qty.x, y, { width: TC.qty.w, align: 'right' });
    doc.text(fmtKsh(item.unitPrice), TC.price.x, y, { width: TC.price.w, align: 'right' });
    doc.font('Helvetica-Bold').text(fmtKsh(item.totalPrice), TC.amt.x, y, { width: TC.amt.w, align: 'right' });

    subtotal += parseFloat(item.totalPrice);
    y += 28;
  });

  doc.moveTo(L, y).lineTo(R, y).strokeColor('#eeeeee').lineWidth(1).stroke();
  y += 15;

  // ── Totals ──
  const vat   = subtotal * VAT_RATE;
  const total = parseFloat(sale.totalAmount);
  const TX = R - 200;
  const TLW = 90;
  const TVW = 110;

  const tRow = (label, value, bold = false) => {
    doc.fillColor('#666666').fontSize(9).font(bold ? 'Helvetica-Bold' : 'Helvetica').text(label, TX, y);
    doc.fillColor('#1a1a2e').font('Helvetica-Bold').text(value, TX + TLW, y, { width: TVW, align: 'right' });
    y += 18;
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

  y += 4;
  doc.moveTo(TX, y).lineTo(R, y).strokeColor('#1a1a2e').lineWidth(1).stroke();
  y += 8;

  const totalLabel = (sale.status === 'unpaid' || sale.status === 'partially_paid') ? 'BALANCE DUE' : 'TOTAL PAID';
  const totalValue = (sale.status === 'unpaid' || sale.status === 'partially_paid') ? fmtKsh(sale.balanceDue) : fmtKsh(total);
  
  doc.fillColor('#1a1a2e').fontSize(11).font('Helvetica-Bold').text(totalLabel, TX, y);
  doc.text(totalValue, TX + TLW, y, { width: TVW, align: 'right' });
  y += 40;

  // ── Footer ──
  const footerY = Math.max(y, doc.page.height - 70);
  doc.moveTo(L, footerY).lineTo(R, footerY).strokeColor('#eeeeee').lineWidth(0.5).stroke();
  doc.fillColor('#aaaaaa').fontSize(8).font('Helvetica')
     .text('Thank you for your business. This is a computer-generated invoice.', L, footerY + 15, { width: W, align: 'center' });
  doc.fillColor('#1a1a2e').font('Helvetica-Bold')
     .text(`*** ${BRAND_NAME} ***`, L, footerY + 28, { width: W, align: 'center' });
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

    // Use margin: 0 to prevent PDFKit from auto-paging when we use absolute positioning near edges.
    // We handle all margins and paging manually in buildInvoice/buildReceipt.
    const docOptions = { margin: 0, size: 'A4' };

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
