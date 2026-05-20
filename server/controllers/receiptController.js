const PDFDocument = require('pdfkit');
const { Sale, SaleItem, Product, User } = require('../models');

exports.generateReceipt = async (req, res) => {
  try {
    const sale = await Sale.findByPk(req.params.id, {
      include: [
        { model: SaleItem, include: [Product] },
        { model: User, attributes: ['username'] }
      ]
    });

    if (!sale) {
      return res.status(404).json({ message: 'Sale not found' });
    }

    const doc = new PDFDocument({ margin: 50 });

    // Stream the PDF directly to the response
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=receipt-${sale.id}.pdf`);
    doc.pipe(res);

    // --- Header ---
    doc.fontSize(20).text('INTMAX POS', { align: 'center' });
    doc.fontSize(10).text('Your Business Address Here', { align: 'center' });
    doc.text('Phone: +123 456 7890', { align: 'center' });
    doc.moveDown();
    doc.moveTo(50, doc.y).lineTo(550, doc.y).stroke();
    doc.moveDown();

    // --- Sale Info ---
    doc.fontSize(12).text(`Receipt ID: ${sale.id}`);
    doc.text(`Date: ${sale.createdAt.toLocaleString()}`);
    doc.text(`Cashier: ${sale.User.username}`);
    doc.text(`Payment Method: ${sale.paymentMethod.toUpperCase()}`);
    doc.moveDown();

    // --- Table Header ---
    const tableTop = doc.y;
    doc.font('Helvetica-Bold');
    doc.text('Item', 50, tableTop);
    doc.text('Qty', 250, tableTop, { width: 50, align: 'right' });
    doc.text('Price', 350, tableTop, { width: 70, align: 'right' });
    doc.text('Total', 480, tableTop, { width: 70, align: 'right' });
    doc.moveDown();
    doc.font('Helvetica');

    // --- Table Body ---
    let currentY = doc.y;
    sale.SaleItems.forEach(item => {
      doc.text(item.Product.name, 50, currentY);
      doc.text(item.quantity.toString(), 250, currentY, { width: 50, align: 'right' });
      doc.text(item.unitPrice.toString(), 350, currentY, { width: 70, align: 'right' });
      doc.text(item.totalPrice.toString(), 480, currentY, { width: 70, align: 'right' });
      currentY += 20;
    });

    // --- Total ---
    doc.moveDown();
    doc.moveTo(50, currentY).lineTo(550, currentY).stroke();
    doc.moveDown();
    doc.fontSize(14).font('Helvetica-Bold');
    doc.text(`TOTAL AMOUNT:`, 350, doc.y);
    doc.text(`${sale.totalAmount}`, 480, doc.y - 14, { width: 70, align: 'right' });

    // --- Footer ---
    doc.moveDown(4);
    doc.fontSize(10).font('Helvetica').text('Thank you for shopping with IntMax POS!', { align: 'center' });
    doc.text('Please come again.', { align: 'center' });

    doc.end();
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Error generating receipt' });
  }
};
