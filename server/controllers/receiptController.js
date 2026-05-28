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

const BRAND_NAME   = 'INTMAX POS';
const BRAND_ADDR   = 'Your Business Address Here';
const BRAND_PHONE  = '+254 700 000 000';
const BRAND_EMAIL  = 'info@intmaxpos.com';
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
// Fully explicit Y coordinates — zero reliance on PDFKit cursor state.
function buildReceipt(doc, sale) {
  const PW  = doc.page.width;  // 595 for A4
  const L   = 148;             // left edge of receipt column (centered)
  const W   = PW - L * 2;     // ~299 wide
  const R   = L + W;
  const ROW = 16;              // standard row height
  let   y   = 50;

  // ── Header ──
  const logoW = 100;
  const logoH = 40;
  const logoX = L + (W - logoW) / 2;

  if (LOGO_BUFFER) {
    try {
      doc.roundedRect(logoX - 8, y, logoW + 16, logoH + 16, 8).fill('#222659');
      doc.image(LOGO_BUFFER, logoX, y + 8, { width: logoW, height: logoH });
      y += logoH + 32;
    } catch (err) {
      console.error('Error rendering logo buffer in buildReceipt:', err);
      doc.fillColor('#000000').fontSize(18).font('Helvetica-Bold')
         .text(BRAND_NAME, L, y, { width: W, align: 'center', lineBreak: false });
      y += 24;
    }
  } else {
    doc.fillColor('#000000').fontSize(18).font('Helvetica-Bold')
       .text(BRAND_NAME, L, y, { width: W, align: 'center', lineBreak: false });
    y += 24;
  }

  doc.fillColor('#000000').fontSize(9).font('Helvetica')
     .text(BRAND_ADDR, L, y, { width: W, align: 'center', lineBreak: false });
  y += 13;
  doc.text(`Tel: ${BRAND_PHONE}`, L, y, { width: W, align: 'center', lineBreak: false });
  y += 18;
  dashedLineAt(doc, L, R, y); y += 10;

  // ── Meta rows ──
  doc.fontSize(9).font('Helvetica');
  y = metaRowAt(doc, L, W, y, ROW, 'Receipt No:', `#${sale.id.slice(-8).toUpperCase()}`);
  y = metaRowAt(doc, L, W, y, ROW, 'Date:', sale.createdAt.toLocaleString('en-KE'));
  y = metaRowAt(doc, L, W, y, ROW, 'Cashier:', sale.User?.username ?? '—');
  y = metaRowAt(doc, L, W, y, ROW, 'Payment:', sale.paymentMethod.toUpperCase());
  if (sale.Customer) {
    y = metaRowAt(doc, L, W, y, ROW, 'Customer:', sale.Customer.name);
  }
  y += 6;
  dashedLineAt(doc, L, R, y); y += 10;

  // ── Table header ──
  const CX = { item: L, qty: L + W * 0.52, price: L + W * 0.67, total: L + W * 0.82 };
  const CW = { item: W * 0.50, qty: W * 0.13, price: W * 0.13, total: W * 0.18 };

  doc.font('Helvetica-Bold').fontSize(8);
  doc.text('ITEM',  CX.item,  y, { width: CW.item,  lineBreak: false });
  doc.text('QTY',   CX.qty,   y, { width: CW.qty,   align: 'center', lineBreak: false });
  doc.text('PRICE', CX.price, y, { width: CW.price, align: 'right',  lineBreak: false });
  doc.text('TOTAL', CX.total, y, { width: CW.total, align: 'right',  lineBreak: false });
  y += 13;
  dashedLineAt(doc, L, R, y); y += 8;

  // ── Line items ──
  doc.font('Helvetica').fontSize(9);
  let subtotal = 0;
  for (const item of sale.SaleItems) {
    const name = item.Product?.name ?? `Product #${item.productId.slice(-6)}`;
    
    // Check for page overflow
    if (y > doc.page.height - 100) {
      doc.addPage();
      y = 50;
      // Repeat header or just line?
      dashedLineAt(doc, L, R, y); y += 10;
    }

    doc.text(name,                    CX.item,  y, { width: CW.item,  lineBreak: false });
    doc.text(String(item.quantity),   CX.qty,   y, { width: CW.qty,   align: 'center', lineBreak: false });
    doc.text(fmtKsh(item.unitPrice),  CX.price, y, { width: CW.price, align: 'right',  lineBreak: false });
    doc.text(fmtKsh(item.totalPrice), CX.total, y, { width: CW.total, align: 'right',  lineBreak: false });
    y += ROW;
    subtotal += parseFloat(item.totalPrice);
  }

  const vat   = subtotal * VAT_RATE;
  const total = parseFloat(sale.totalAmount);

  y += 4;
  dashedLineAt(doc, L, R, y); y += 10;

  // ── Totals ──
  doc.font('Helvetica').fontSize(9);
  y = metaRowAt(doc, L, W, y, ROW, 'Subtotal:', fmtKsh(subtotal));
  y = metaRowAt(doc, L, W, y, ROW, `VAT (${VAT_RATE * 100}%):`, fmtKsh(vat));
  
  y += 5;
  doc.font('Helvetica-Bold').fontSize(11);
  y = metaRowAt(doc, L, W, y, 20, 'TOTAL:', fmtKsh(total));
  
  doc.font('Helvetica').fontSize(9);
  if (sale.status === 'unpaid' || sale.status === 'partially_paid') {
    doc.fillColor('#e65100').font('Helvetica-Bold');
    y = metaRowAt(doc, L, W, y, ROW, 'BALANCE DUE:', fmtKsh(sale.balanceDue));
    doc.fillColor('#000000').font('Helvetica');
  }

  if (sale.amountTendered && sale.paymentMethod !== 'credit') {
    y = metaRowAt(doc, L, W, y, ROW, 'Tendered:', fmtKsh(sale.amountTendered));
  }
  if (sale.change && parseFloat(sale.change) > 0) {
    y = metaRowAt(doc, L, W, y, ROW, 'Change:', fmtKsh(sale.change));
  }

  y += 8;
  dashedLineAt(doc, L, R, y); y += 16;

  // ── Footer ──
  doc.font('Helvetica').fontSize(8)
     .text('Thank you for shopping with us!', L, y, { width: W, align: 'center', lineBreak: false });
  y += 13;
  doc.text('Goods once sold are not returnable.', L, y, { width: W, align: 'center', lineBreak: false });
  y += 16;
  doc.font('Helvetica-Bold')
     .text(`*** ${BRAND_NAME} ***`, L, y, { width: W, align: 'center', lineBreak: false });
}

// ─── Formal A4 invoice ────────────────────────────────────────────────────────
function buildInvoice(doc, sale) {
  const L = 50;
  const R = 545;
  const W = R - L;

  // Header band — tall enough to contain logo + two lines of text
  doc.rect(L, 40, W, 80).fill('#222659');

  if (LOGO_BUFFER) {
    try {
      doc.roundedRect(L + 12, 50, 60, 60, 6).fill('#ffffff');
      doc.image(LOGO_BUFFER, L + 14, 54, { width: 56, height: 52 });
    } catch (err) {
      console.error('Error rendering logo buffer in buildInvoice:', err);
      doc.fillColor('#ffffff').fontSize(22).font('Helvetica-Bold')
         .text(BRAND_NAME, L + 16, 62, { width: 200 });
    }
  } else {
    doc.fillColor('#ffffff').fontSize(22).font('Helvetica-Bold')
       .text(BRAND_NAME, L + 16, 62, { width: 200 });
  }

  // Brand text — starts after logo box (L + 12 + 60 + 10 = L + 82)
  doc.fontSize(8).font('Helvetica').fillColor('rgba(255,255,255,0.75)')
     .text(BRAND_ADDR,                          L + 84, 60, { lineBreak: false })
     .text(`${BRAND_PHONE}  |  ${BRAND_EMAIL}`, L + 84, 74, { lineBreak: false });

  // INVOICE label — right-aligned inside band
  doc.fillColor('#ffffff').fontSize(26).font('Helvetica-Bold')
     .text('INVOICE', R - 140, 52, { width: 140, align: 'right', lineBreak: false });
  doc.fillColor('rgba(255,255,255,0.65)').fontSize(9).font('Helvetica')
     .text(`#INV-${sale.id.slice(-8).toUpperCase()}`, R - 140, 86, { width: 140, align: 'right', lineBreak: false });

  doc.fillColor('#000000');
  let y = 140;

  // Bill-to / details grid
  doc.roundedRect(L, y, (W / 2) - 8, 80, 6).fill('#f5f5f8');
  doc.roundedRect(L + (W / 2) + 8, y, (W / 2) - 8, 80, 6).fill('#f5f5f8');

  doc.fillColor('#888888').fontSize(7).font('Helvetica-Bold')
     .text('BILL TO', L + 12, y + 10);
  doc.fillColor('#1a1a2e').fontSize(10).font('Helvetica-Bold')
     .text(sale.Customer?.name ?? 'Walk-in Customer', L + 12, y + 22);
  if (sale.Customer?.email) {
    doc.fillColor('#555').fontSize(8).font('Helvetica').text(sale.Customer.email, L + 12, y + 36);
  }
  if (sale.Customer?.phone) {
    doc.fillColor('#555').fontSize(8).font('Helvetica').text(sale.Customer.phone, L + 12, y + 47);
  }

  const rx = L + (W / 2) + 20;
  doc.fillColor('#888888').fontSize(7).font('Helvetica-Bold').text('INVOICE DETAILS', rx, y + 10);
  doc.fillColor('#1a1a2e').fontSize(8).font('Helvetica');
  infoRow(doc, rx, y + 22, 'Date:', sale.createdAt.toLocaleDateString('en-KE'));
  infoRow(doc, rx, y + 34, 'Cashier:', sale.User?.username ?? '—');
  infoRow(doc, rx, y + 46, 'Payment:', sale.paymentMethod.toUpperCase());
  infoRow(doc, rx, y + 58, 'Status:', sale.status.toUpperCase());

  y += 96;

  // Table header
  doc.rect(L, y, W, 24).fill('#222659');
  doc.fillColor('#ffffff').fontSize(8).font('Helvetica-Bold');
  doc.text('#',           L + 8,   y + 8, { width: 20 });
  doc.text('DESCRIPTION', L + 32,  y + 8, { width: 200 });
  doc.text('QTY',         L + 310, y + 8, { width: 50, align: 'right' });
  doc.text('UNIT PRICE',  L + 365, y + 8, { width: 80, align: 'right' });
  doc.text('AMOUNT',      L + 450, y + 8, { width: 85, align: 'right' });
  doc.fillColor('#000000');

  y += 24;
  let subtotal = 0;
  sale.SaleItems.forEach((item, i) => {
    const rowBg = i % 2 === 0 ? '#ffffff' : '#fafafa';
    doc.rect(L, y, W, 28).fill(rowBg);
    doc.fillColor('#888888').fontSize(8).font('Helvetica').text(String(i + 1), L + 8, y + 9, { width: 20 });
    const name = item.Product?.name ?? `Product #${item.productId.slice(-6)}`;
    doc.fillColor('#1a1a2e').font('Helvetica-Bold').text(name, L + 32, y + 5, { width: 200 });
    if (item.Product?.sku) {
      doc.fillColor('#aaa').fontSize(7).font('Helvetica').text(`SKU: ${item.Product.sku}`, L + 32, y + 17, { width: 200 });
    }
    doc.fillColor('#444').fontSize(8).font('Helvetica');
    doc.text(String(item.quantity),       L + 310, y + 9, { width: 50, align: 'right' });
    doc.text(fmtKsh(item.unitPrice),      L + 365, y + 9, { width: 80, align: 'right' });
    doc.fillColor('#1a1a2e').font('Helvetica-Bold');
    doc.text(fmtKsh(item.totalPrice),     L + 450, y + 9, { width: 85, align: 'right' });
    subtotal += parseFloat(item.totalPrice);
    y += 28;
  });

  // Bottom border of table
  doc.moveTo(L, y).lineTo(R, y).strokeColor('#e0e0e0').lineWidth(1).stroke();  y += 16;

  // Totals block (right-aligned)
  const vat   = subtotal * VAT_RATE;
  const total = parseFloat(sale.totalAmount);
  const TX    = R - 200;
  const TW    = 200;

  doc.fillColor('#000000').fontSize(9).font('Helvetica');
  totalsRow(doc, TX, y,      TW, 'Subtotal',                fmtKsh(subtotal));
  totalsRow(doc, TX, y + 16, TW, `VAT (${VAT_RATE * 100}%)`, fmtKsh(vat));
  
  let currentY = y + 32;
  if (sale.status === 'unpaid' || sale.status === 'partially_paid') {
    totalsRow(doc, TX, currentY, TW, 'Amount Paid', fmtKsh(sale.paidAmount));
    currentY += 16;
  } else if (sale.amountTendered && sale.paymentMethod !== 'credit') {
    totalsRow(doc, TX, currentY, TW, 'Amount Tendered', fmtKsh(sale.amountTendered));
    currentY += 16;
    if (sale.change && parseFloat(sale.change) > 0) {
      totalsRow(doc, TX, currentY, TW, 'Change', fmtKsh(sale.change));
      currentY += 16;
    }
  }

  const totalY = currentY + 8;
  doc.rect(TX, totalY, TW, 28).fill('#222659');
  doc.fillColor('#ffffff').fontSize(11).font('Helvetica-Bold');
  
  if (sale.status === 'unpaid' || sale.status === 'partially_paid') {
    doc.text('BALANCE DUE', TX + 10, totalY + 8, { width: 90 });
    doc.text(fmtKsh(sale.balanceDue), TX + 100, totalY + 8, { width: TW - 110, align: 'right' });
  } else {
    doc.text('TOTAL PAID', TX + 10, totalY + 8, { width: 90 });
    doc.text(fmtKsh(total), TX + 100, totalY + 8, { width: TW - 110, align: 'right' });
  }

  // Footer
  const footerY = doc.page.height - 60;
  doc.moveTo(L, footerY - 10).lineTo(R, footerY - 10).strokeColor('#e0e0e0').lineWidth(0.5).stroke();
  doc.fillColor('#aaa').fontSize(7.5).font('Helvetica')
     .text('This is a computer-generated invoice and does not require a signature.', L, footerY, { width: W, align: 'center' });
  doc.text(`Thank you for your business — ${BRAND_NAME}`, L, footerY + 12, { width: W, align: 'center' });
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function fmtKsh(val) {
  return 'Ksh ' + Number(val).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Dashed line at an explicit y coordinate (no cursor dependency)
function dashedLineAt(doc, x1, x2, y) {
  doc.moveTo(x1, y).lineTo(x2, y).dash(3, { space: 3 }).strokeColor('#000000').lineWidth(0.5).stroke().undash();
}

// Two-column label/value row at explicit y; returns next y
function metaRowAt(doc, L, W, y, rowH, label, value) {
  doc.text(label, L,           y, { width: W * 0.5,  lineBreak: false });
  doc.text(value, L + W * 0.5, y, { width: W * 0.5,  align: 'right', lineBreak: false });
  return y + rowH;
}

// Invoice helpers (explicit y, no cursor)
function infoRow(doc, x, y, label, value) {
  doc.fillColor('#888').font('Helvetica').text(label, x, y, { width: 70, lineBreak: false });
  doc.fillColor('#1a1a2e').font('Helvetica-Bold').text(value, x + 72, y, { width: 120, lineBreak: false });
}

function totalsRow(doc, x, y, w, label, value) {
  doc.fillColor('#555').font('Helvetica').text(label, x, y, { width: w * 0.5, lineBreak: false });
  doc.fillColor('#1a1a2e').font('Helvetica-Bold').text(value, x + w * 0.5, y, { width: w * 0.5, align: 'right', lineBreak: false });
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
