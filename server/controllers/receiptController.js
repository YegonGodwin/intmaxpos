const PDFDocument = require('pdfkit');
const path        = require('path');
const fs          = require('fs');
const { Sale, SaleItem, Product, User, Customer } = require('../models');

// ─── Default logo (fallback when no tenant logo URL is set) ──────────────────
let DEFAULT_LOGO_BUFFER = null;
try {
  const p = path.resolve(__dirname, '../../client/public/esna.png');
  if (fs.existsSync(p)) DEFAULT_LOGO_BUFFER = fs.readFileSync(p);
} catch (_) { /* non-fatal */ }

// ─── Brand resolver ───────────────────────────────────────────────────────────
function getBrand(tenant) {
  return {
    name:          tenant?.businessName   || tenant?.name    || 'ESNA LIMITED',
    addr:          tenant?.address        || 'Your Business Address Here',
    phone:         tenant?.phone          || '+254 700 000 000',
    email:         tenant?.email          || 'info@esnalimited.com',
    vatRate:       tenant ? parseFloat(tenant.vatRate) : 0.16,
    currency:      tenant?.currencySymbol || 'Ksh',
    receiptHeader: tenant?.receiptHeader  || null,
    receiptFooter: tenant?.receiptFooter  || 'Thank you for shopping with us!',
    primaryColor:  tenant?.primaryColor   || '#1a1e52',
    logoBuffer:    DEFAULT_LOGO_BUFFER,   // future: fetch remote URL and buffer it
  };
}

// ─── Shared: fetch sale with all relations ────────────────────────────────────
async function fetchSale(id) {
  return Sale.findByPk(id, {
    include: [
      { model: SaleItem, include: [Product] },
      { model: User,     attributes: ['username'] },
      { model: Customer, attributes: ['id', 'name', 'email', 'phone'], required: false },
    ],
  });
}

// ─── Helper: format currency ──────────────────────────────────────────────────
function fmt(val, symbol) {
  return `${symbol} ` + Number(val).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// ─── Helper: dashed line ──────────────────────────────────────────────────────
function dashedLine(doc, x1, x2, y) {
  doc.moveTo(x1, y).lineTo(x2, y).dash(3, { space: 3 }).strokeColor('#cccccc').lineWidth(0.5).stroke().undash();
}

// ─── Helper: two-column label/value row ──────────────────────────────────────
function metaRow(doc, L, W, y, rowH, label, value) {
  doc.text(label, L,            y, { width: W * 0.48, lineBreak: false });
  doc.text(value, L + W * 0.48, y, { width: W * 0.52, align: 'right', lineBreak: false });
  return y + rowH;
}

// ─── Thermal-style receipt ────────────────────────────────────────────────────
function buildReceipt(doc, sale, brand) {
  const PW       = doc.page.width;   // 420 (A5)
  const W        = 340;
  const L        = (PW - W) / 2;    // 40
  const R        = L + W;
  const ROW      = 17;
  const VAT_RATE = brand.vatRate;
  const SYM      = brand.currency;
  const HEADER   = brand.receiptHeader || brand.name;
  let y = 40;

  // ── Logo ──
  if (brand.logoBuffer) {
    try {
      doc.image(brand.logoBuffer, L + (W - 140) / 2, y, { fit: [140, 60], align: 'center', valign: 'center' });
      y += 70;
    } catch (_) {
      doc.fillColor('#1a1a2e').fontSize(18).font('Helvetica-Bold')
         .text(HEADER, L, y, { width: W, align: 'center', lineBreak: false });
      y += 24;
    }
  } else {
    doc.fillColor('#1a1a2e').fontSize(18).font('Helvetica-Bold')
       .text(HEADER, L, y, { width: W, align: 'center', lineBreak: false });
    y += 24;
  }

  doc.fillColor('#555555').fontSize(8).font('Helvetica')
     .text(brand.addr, L, y, { width: W, align: 'center', lineBreak: false });
  y += 12;
  doc.text(`Tel: ${brand.phone}`, L, y, { width: W, align: 'center', lineBreak: false });
  y += 16;
  dashedLine(doc, L, R, y); y += 10;

  // ── Meta ──
  doc.fillColor('#000000').fontSize(8.5).font('Helvetica');
  y = metaRow(doc, L, W, y, ROW, 'Receipt No:', `#${sale.id.slice(-8).toUpperCase()}`);
  y = metaRow(doc, L, W, y, ROW, 'Date:',       new Date(sale.createdAt).toLocaleString('en-KE'));
  y = metaRow(doc, L, W, y, ROW, 'Cashier:',    sale.User?.username ?? '—');
  y = metaRow(doc, L, W, y, ROW, 'Payment:',    sale.paymentMethod.toUpperCase());
  if (sale.Customer) y = metaRow(doc, L, W, y, ROW, 'Customer:', sale.Customer.name);
  y += 6;
  dashedLine(doc, L, R, y); y += 10;

  // ── Table header ──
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
  dashedLine(doc, L, R, y); y += 7;

  // ── Line items ──
  doc.font('Helvetica').fontSize(8.5).fillColor('#000000');
  let subtotal = 0;
  for (const item of sale.SaleItems) {
    if (y > doc.page.height - 120) { doc.addPage(); y = 40; dashedLine(doc, L, R, y); y += 10; }
    const name = item.Product?.name ?? `Product #${item.productId.slice(-6)}`;
    doc.text(name,                      C.name.x,  y, { width: C.name.w,  lineBreak: false });
    doc.text(String(item.quantity),     C.qty.x,   y, { width: C.qty.w,   align: 'center', lineBreak: false });
    doc.text(fmt(item.unitPrice, SYM),  C.price.x, y, { width: C.price.w, align: 'right',  lineBreak: false });
    doc.text(fmt(item.totalPrice, SYM), C.total.x, y, { width: C.total.w, align: 'right',  lineBreak: false });
    y += ROW;
    subtotal += parseFloat(item.totalPrice);
  }

  const vat   = subtotal * VAT_RATE;
  const total = parseFloat(sale.totalAmount);

  y += 4; dashedLine(doc, L, R, y); y += 10;

  // ── Totals ──
  doc.font('Helvetica').fontSize(8.5).fillColor('#000000');
  y = metaRow(doc, L, W, y, ROW, 'Subtotal:', fmt(subtotal, SYM));
  y = metaRow(doc, L, W, y, ROW, `VAT (${(VAT_RATE * 100).toFixed(0)}%):`, fmt(vat, SYM));
  if (sale.amountTendered && sale.paymentMethod !== 'credit') {
    y = metaRow(doc, L, W, y, ROW, 'Tendered:', fmt(sale.amountTendered, SYM));
  }
  if (sale.change && parseFloat(sale.change) > 0) {
    y = metaRow(doc, L, W, y, ROW, 'Change:', fmt(sale.change, SYM));
  }

  y += 4;
  doc.rect(L, y, W, 22).fill(brand.primaryColor);
  doc.fillColor('#ffffff').fontSize(10).font('Helvetica-Bold');
  doc.text('TOTAL',          L + 10,      y + 6, { width: W * 0.45, lineBreak: false });
  doc.text(fmt(total, SYM),  L + W * 0.45, y + 6, { width: W * 0.5, align: 'right', lineBreak: false });
  y += 28;

  if (sale.status === 'unpaid' || sale.status === 'partially_paid') {
    doc.rect(L, y, W, 20).fill('#fff3e0');
    doc.fillColor('#e65100').fontSize(9).font('Helvetica-Bold');
    doc.text('BALANCE DUE',           L + 10,      y + 5, { width: W * 0.5,  lineBreak: false });
    doc.text(fmt(sale.balanceDue, SYM), L + W * 0.5, y + 5, { width: W * 0.45, align: 'right', lineBreak: false });
    y += 26;
  }

  y += 6; dashedLine(doc, L, R, y); y += 14;

  // ── Footer ──
  doc.fillColor('#777777').font('Helvetica').fontSize(7.5)
     .text(brand.receiptFooter, L, y, { width: W, align: 'center', lineBreak: false });
  y += 12;
  doc.text('Goods once sold are not returnable.', L, y, { width: W, align: 'center', lineBreak: false });
  y += 14;
  doc.fillColor('#1a1a2e').font('Helvetica-Bold').fontSize(8)
     .text(`*** ${HEADER} ***`, L, y, { width: W, align: 'center', lineBreak: false });
}

// ─── Formal A5 invoice ────────────────────────────────────────────────────────
function buildInvoice(doc, sale, brand) {
  const L        = 30;
  const R        = 390;
  const W        = R - L;
  const VAT_RATE = brand.vatRate;
  const SYM      = brand.currency;
  const HEADER   = brand.receiptHeader || brand.name;

  // Top accent stripe
  doc.rect(0, 0, 420, 3).fill(brand.primaryColor);

  // Logo
  if (brand.logoBuffer) {
    try { doc.image(brand.logoBuffer, L, 10, { fit: [40, 40] }); } catch (_) { /* skip */ }
  }

  // Brand name + contact
  doc.fillColor(brand.primaryColor).fontSize(13).font('Helvetica-Bold')
     .text(HEADER, L + 50, 12, { lineBreak: false });
  doc.fillColor('#666666').fontSize(7.5).font('Helvetica')
     .text(brand.addr,  L + 50, 27, { lineBreak: false })
     .text(`${brand.phone}  ·  ${brand.email}`, L + 50, 37, { lineBreak: false });

  // INVOICE title
  doc.fillColor(brand.primaryColor).fontSize(22).font('Helvetica-Bold')
     .text('INVOICE', 0, 10, { width: R + 30, align: 'right', lineBreak: false });
  doc.fillColor('#888888').fontSize(8).font('Helvetica')
     .text(`#INV-${sale.id.slice(-8).toUpperCase()}`,        0, 37, { width: R + 30, align: 'right', lineBreak: false })
     .text(new Date(sale.createdAt).toLocaleDateString('en-KE'), 0, 47, { width: R + 30, align: 'right', lineBreak: false });

  doc.moveTo(L, 58).lineTo(R, 58).strokeColor('#e2e8f0').lineWidth(0.8).stroke();

  let y = 68;
  const colW = (W - 16) / 2;

  // Bill To
  doc.roundedRect(L, y, colW, 60, 3).fill('#f7f8fc');
  doc.fillColor(brand.primaryColor).fontSize(7).font('Helvetica-Bold').text('BILL TO', L + 8, y + 8, { lineBreak: false });
  doc.moveTo(L + 8, y + 16).lineTo(L + colW - 8, y + 16).strokeColor('#e2e8f0').lineWidth(0.5).stroke();
  doc.fillColor('#1a1a2e').fontSize(9.5).font('Helvetica-Bold')
     .text(sale.Customer?.name ?? 'Walk-in Customer', L + 8, y + 21, { width: colW - 16, lineBreak: false });
  doc.fillColor('#555555').fontSize(8).font('Helvetica');
  let addrY = y + 33;
  if (sale.Customer?.email) { doc.text(sale.Customer.email, L + 8, addrY, { lineBreak: false }); addrY += 12; }
  if (sale.Customer?.phone) { doc.text(sale.Customer.phone, L + 8, addrY, { lineBreak: false }); }

  // Details
  const dX = L + colW + 16;
  doc.roundedRect(dX, y, colW, 60, 3).fill('#f7f8fc');
  doc.fillColor(brand.primaryColor).fontSize(7).font('Helvetica-Bold').text('DETAILS', dX + 8, y + 8, { lineBreak: false });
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

  // Items table
  const TC = {
    num:   { x: L,       w: 18  },
    desc:  { x: L + 22,  w: 150 },
    qty:   { x: L + 176, w: 30  },
    price: { x: L + 210, w: 72  },
    amt:   { x: L + 286, w: 74  },
  };
  doc.rect(L, y, W, 18).fill('#f4f5f9');
  doc.moveTo(L, y).lineTo(R, y).strokeColor(brand.primaryColor).lineWidth(0.8).stroke();
  doc.fillColor(brand.primaryColor).fontSize(7).font('Helvetica-Bold');
  doc.text('#',           TC.num.x + 2,  y + 5.5, { lineBreak: false });
  doc.text('DESCRIPTION', TC.desc.x,     y + 5.5, { lineBreak: false });
  doc.text('QTY',         TC.qty.x,      y + 5.5, { width: TC.qty.w,   align: 'center', lineBreak: false });
  doc.text('UNIT PRICE',  TC.price.x,    y + 5.5, { width: TC.price.w, align: 'right',  lineBreak: false });
  doc.text('AMOUNT',      TC.amt.x,      y + 5.5, { width: TC.amt.w,   align: 'right',  lineBreak: false });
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
    doc.text(String(item.quantity),       TC.qty.x,   y + 6, { width: TC.qty.w,   align: 'center', lineBreak: false });
    doc.text(fmt(item.unitPrice, SYM),    TC.price.x, y + 6, { width: TC.price.w, align: 'right',  lineBreak: false });
    doc.fillColor('#1a1a2e').font('Helvetica-Bold');
    doc.text(fmt(item.totalPrice, SYM),   TC.amt.x,   y + 6, { width: TC.amt.w,   align: 'right',  lineBreak: false });
    subtotal += parseFloat(item.totalPrice);
    y += rowH;
  });

  doc.moveTo(L, y).lineTo(R, y).strokeColor('#e2e8f0').lineWidth(0.5).stroke();
  y += 12;

  // Totals block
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
  tRow('Subtotal', fmt(subtotal, SYM));
  tRow(`VAT (${(VAT_RATE * 100).toFixed(0)}%)`, fmt(vat, SYM));
  if (sale.status === 'unpaid' || sale.status === 'partially_paid') {
    tRow('Amount Paid', fmt(sale.paidAmount ?? 0, SYM));
  } else {
    if (sale.amountTendered && sale.paymentMethod !== 'credit') tRow('Tendered', fmt(sale.amountTendered, SYM));
    if (sale.change && parseFloat(sale.change) > 0) tRow('Change', fmt(sale.change, SYM));
  }

  y += 4;
  const isBalance  = sale.status === 'unpaid' || sale.status === 'partially_paid';
  const totalLabel = isBalance ? 'BALANCE DUE' : 'TOTAL PAID';
  const totalValue = isBalance ? fmt(sale.balanceDue, SYM) : fmt(total, SYM);
  const totalBg    = isBalance ? '#fff3e0' : brand.primaryColor;
  const totalFg    = isBalance ? '#e65100' : '#ffffff';

  doc.roundedRect(TX, y, TLW + TVW, 22, 3).fill(totalBg);
  doc.fillColor(totalFg).fontSize(9).font('Helvetica-Bold');
  doc.text(totalLabel, TX + 8,                    y + 7, { lineBreak: false });
  doc.text(totalValue, TX,                        y + 7, { width: TLW + TVW - 8, align: 'right', lineBreak: false });
  y += 30;

  // Footer
  const footerY = Math.max(y + 10, 555);
  doc.moveTo(L, footerY).lineTo(R, footerY).strokeColor('#e2e8f0').lineWidth(0.5).stroke();
  doc.fillColor('#aaaaaa').fontSize(7).font('Helvetica')
     .text('Computer-generated invoice — no signature required.', L, footerY + 7, { width: W, align: 'center', lineBreak: false });
  doc.fillColor(brand.primaryColor).font('Helvetica-Bold').fontSize(7.5)
     .text(`${brand.receiptFooter}  ·  ${HEADER}`, L, footerY + 17, { width: W, align: 'center', lineBreak: false });
}

// ─── Controller ───────────────────────────────────────────────────────────────
exports.generateReceipt = async (req, res) => {
  try {
    const sale = await fetchSale(req.params.id);
    if (!sale) return res.status(404).json({ message: 'Sale not found' });

    // Resolve brand from tenant (req.tenant set by tenantMiddleware)
    const brand = getBrand(req.tenant);

    const isInvoice = req.query.type === 'invoice';
    const filename  = isInvoice
      ? `invoice-INV-${sale.id.slice(-8).toUpperCase()}.pdf`
      : `receipt-${sale.id.slice(-8).toUpperCase()}.pdf`;

    const doc = new PDFDocument({ margin: 0, size: [420, 595] });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    doc.pipe(res);

    if (isInvoice) {
      buildInvoice(doc, sale, brand);
    } else {
      buildReceipt(doc, sale, brand);
    }

    doc.end();
  } catch (error) {
    console.error('Receipt/Invoice generation error:', error);
    res.status(500).json({ message: 'Error generating document' });
  }
};
