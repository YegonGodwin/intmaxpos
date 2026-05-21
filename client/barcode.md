# Barcode Feature

This document describes the barcode workflow implemented in IntMax POS.

## Purpose

Barcodes are used as a fast product identity layer across the system.

The feature is used in two main places:

- Inventory: assign, generate, search, and print product barcodes.
- POS: scan or type a barcode to add a product directly to the cart.

## User Roles

Barcode management follows the existing product permissions.

- Admin: can create, edit, delete products, assign barcodes, and print labels.
- Manager: can create/edit products, assign barcodes, and print labels.
- Cashier/Sales Attendant: can use barcode scanning in POS to add products to cart.

## Inventory Workflow

Inventory is where barcodes are created and maintained.

Path: `Inventory`

Product add/edit now includes a `Barcode` field. The user can:

- Scan an existing manufacturer barcode into the field.
- Type a barcode manually.
- Click `Generate` to create an internal barcode for products without manufacturer barcodes.
- Clear the barcode field to remove an assigned barcode.

Inventory search supports:

- Product name.
- SKU.
- Barcode.

The product table shows whether each product has a barcode. Products with barcodes can print a label using the print icon.

## Internal Barcode Generation

Internal barcodes are generated in `client/src/lib/barcode.ts`.

The generated format is an EAN-13-style numeric code:

- Prefix starts with `260`.
- A timestamp-based numeric body is used.
- A check digit is calculated.
- The generated value is checked against currently loaded products to reduce duplicate risk.

The backend still performs final duplicate protection.

## Barcode Label Printing

Inventory can print a simple product label for products with barcodes.

The printed label includes:

- Product name.
- SKU.
- Barcode graphic.
- Human-readable barcode value.
- Selling price.

The barcode graphic is generated as Code 39 SVG in `client/src/lib/barcode.ts`.

Code 39 was chosen because it can be generated locally without adding a large dependency and is widely supported by common handheld scanners. For production-grade retail labels, a dedicated barcode library or printer-specific template can be added later.

## POS Workflow

Path: `POS`

The POS search input is also the scanner input.

Usage:

1. Focus the search input.
2. Scan a product barcode, or type it manually.
3. Press `Enter`.
4. If the barcode matches an active product, the product is added to the cart.
5. If the product is out of stock, POS shows an out-of-stock message.
6. If no product matches, POS shows a not-found message.

Most USB barcode scanners work like keyboards and send the scanned code followed by `Enter`. That behavior matches the current implementation.

## Backend Behavior

Backend product barcode logic lives in:

- `server/controllers/productController.js`
- `server/utils/validators.js`
- `server/routes/productRoutes.js`

Relevant endpoint:

```http
GET /api/products/barcode/:barcode
```

This endpoint finds an active product by barcode and is used by POS scanner lookup.

Backend safeguards:

- Barcodes are trimmed.
- Spaces and hyphens are removed before storage/lookup.
- Empty barcode values are stored as `null`.
- Duplicate barcode assignment is rejected.
- Barcode lookup returns `400` when missing and `404` when no active product is found.

## Data Model

The `Product` model already includes:

```js
barcode: {
  type: DataTypes.STRING,
  unique: true
}
```

Because the field is unique, each barcode should identify exactly one product.

## Important Usage Notes

- Use manufacturer barcodes when products already have them.
- Generate internal barcodes for repacked, custom, or store-made products.
- Do not reuse a barcode for multiple products.
- Print labels after assigning internal barcodes so cashiers can scan them at checkout.
- Keep SKU and barcode separate: SKU is an internal inventory code, barcode is the scan identity.

## Future Improvements

Potential upgrades:

- Add bulk barcode generation for products missing barcodes.
- Add batch label printing by category or selected products.
- Add camera-based scanning for mobile/tablet devices.
- Add scanner configuration settings in `Settings -> Terminal Config`.
- Add GS1/EAN validation modes for stricter retail barcode compliance.
- Add a dedicated barcode rendering dependency if higher-fidelity label output is needed.
