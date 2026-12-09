# National Gram Panchayat Grievance Portal

A complete, responsive, multi-Gram-Panchayat web application built with **HTML, CSS, JavaScript, Node.js, and SQLite (`node:sqlite`)** — designed to work for **any State, District, Taluka, and Gram Panchayat**, with **Dark Mode**, official government visuals, and zero external dependencies.

---

## Key Features

- **Generic & Multi-Panchayat Jurisdiction Support:** Both citizens (`/register`) and Panchayat officials (`/admin/register`) choose their **State, District, Taluka, and Gram Panchayat**. Each official's dashboard, complaints, citizen directory, feedback, and reports automatically reflect **their** registered Gram Panchayat.
- **Official Government Portal UI + Dark Mode:** Features a tricolor governance accent strip, custom village & seva SVG illustrations, category icons, responsive mobile layout, and a persistent **Light / Dark Mode** toggle (with theme-aware Canvas charts).
- **Citizen Workflow:** Register/login, view personalized dashboard, submit complaints with photo evidence (JPG/PNG/WEBP/GIF up to 3 MB), receive an automatic unique Complaint ID (`GP-YYYY-XXXX`), track live 5-step progress, edit profile/jurisdiction, and submit 5-star feedback once resolved.
- **Admin Workflow:** Official registration & login, live KPIs and HTML5 Canvas charts, search by Complaint ID, filter by category/status/date/scope, assign departments, update status & remarks (auto-updating the citizen's timeline), manage custom departments, and export CSV/printable reports.

---

## How to Run

### Option A — Double-Click Launcher (Windows)
Double-click **`run.bat`** inside `CP Project`. It starts the server and opens `http://localhost:3000`.

### Option B — Terminal / VS Code
```powershell
cd "c:\Users\satis\OneDrive\Desktop\CP Project"
npm start
```
Then open **`http://localhost:3000/`** in your browser.

### Getting Started as a User or Admin
1. **Gram Panchayat Official:** Click **Official / Admin Registration** (`/admin/register`), enter your official designation, Employee/Panchayat ID, and your Gram Panchayat jurisdiction (e.g., State: `Karnataka`, District: `Mysore`, Gram Panchayat: `Chamundeshwari Gram Panchayat`).
2. **Citizen:** Click **Citizen Registration** (`/register`) and enter the same State, District, and Gram Panchayat to submit complaints directly to that Gram Panchayat.

### Run Automated End-to-End Tests
```powershell
npm test
```
