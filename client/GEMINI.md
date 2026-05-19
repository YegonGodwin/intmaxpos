# Intmax POS - Client Context

## Project Overview
**Intmax POS** is a modern web-based Point of Sale (POS) and inventory management system. This repository contains the **client-side application**, built to be fast, intuitive, and scalable for various retail businesses (supermarkets, pharmacies, restaurants, etc.).

- **Tech Stack:** React 19, TypeScript, Vite, Tailwind CSS 4, React Router 7.
- **Design:** Custom theme using CSS variables (`--sf-orange`, `--sf-blue`, etc.) and Poppins font. Responsive layout with a sidebar navigation.
- **Key Modules:** POS Checkout, Inventory Management, Customer Management, Reporting, and User Roles (Admin, Manager, Sales Attendant).

## Directory Structure
- `src/components/layout/`: Core layout components (AppShell, Header, Sidebar).
- `src/pages/`: Feature-specific pages (auth, customers, orders, pos, products, reports, settings).
- `src/routes/`: Centralized routing configuration using `react-router-dom`.
- `src/types/`: Global TypeScript interfaces for domain entities (Product, Order, Customer, User).
- `public/`: Static assets and UI design references.

## Building and Running
- **Development:** `npm run dev` (Starts the Vite development server).
- **Build:** `npm run build` (Runs `tsc` and `vite build` for production).
- **Lint:** `npm run lint` (Runs ESLint for code quality checks).
- **Preview:** `npm run preview` (Locally preview the production build).

## Development Conventions
- **Routing:** Centralized in `src/routes/index.tsx`. `App.tsx` is kept minimal.
- **Styling:** Uses Tailwind CSS 4 with custom variables defined in `src/index.css`. Prefer using CSS variables for theme-specific colors.
- **Icons:** Uses `lucide-react`.
- **Imports:** Alias `@` is configured to point to the `src/` directory.
- **Typing:** Strict TypeScript usage is encouraged. Common types are maintained in `src/types/index.ts`.

## Core Features (Inferred)
1. **POS:** Fast checkout, barcode/QR support, cart management.
2. **Inventory:** Real-time tracking, categories, low stock alerts.
3. **Customers:** Profiles, purchase history, loyalty (planned).
4. **Reports:** Sales analytics, profit trends, activity logs.
5. **Roles:** Admin (Full control), Store Manager (Inventory), Sales Attendant (POS).

## Backend Integration
- **Target:** Node.js + Express API (External).
- **Database:** PostgreSQL (External).
- **Auth:** JWT-based role-based access control.
