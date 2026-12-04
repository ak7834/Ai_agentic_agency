# TITAN Studio — Company OS, 3D Office & Continuous LinkedIn Data Extractor

An interactive company operating system with a live Three.js 3D isometric office floor for **1 Boss, 1 Manager, 1 Project Manager, and 5 Employees**, complete with continuous timed **LinkedIn Data Extraction into custom Excel (`.xlsx` / `.csv`) workbooks**, payroll & monthly expense tracking, working days & holidays, and Gemini-powered AI orchestration.

## Required API Keys & Environment Variables

Only **one API key** is required out of the box—`GEMINI_API_KEY` powers both the AI company features **and** continuous LinkedIn public data collection using Gemini's built-in **Google Search Grounding**:

| Variable | Required | Where Used | Description |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | **Yes** | Server-side only (`server/gemini.ts`) | Powers continuous LinkedIn public data extraction (People, Companies, Jobs, Posts) via Google Search Grounding, custom Excel column mapping, AI Command Center, Chat replies, and Executive Reports. |
| `SERPER_API_KEY` | Optional | Server-side only (`server/gemini.ts`) | Optional Google/LinkedIn SERP provider (`serper.dev`). When set, adds high-volume `site:linkedin.com` search indexing before Gemini structures rows into your Excel format. Not required for the app to work. |
| `PORT` | No (default `3000`) | Server (`server.ts`) | Port used by the Express + Vite server. |
| `APP_URL` | No | Runtime metadata | Hosted URL of the application (auto-injected in cloud deployment). |
| `NODE_ENV` | No | Server (`server.ts`) | Set to `production` to serve the built `dist/` bundle. |

### Features That Do **Not** Require Any API Key
- **3D Isometric Office Floor & Animated Workstations**: Rendered completely client-side with Three.js.
- **Excel (`.xlsx` / `.csv`) Template Upload & Workbook Export**: Handled locally via SheetJS (`xlsx`).
- **Payroll, Monthly Expenses, Working Days & Holidays**: Stored locally in `data/titan-db.json`.
- **Account Login & Session Audit**: Built-in salted password hashing with no external auth provider required.

## How to Configure API Keys Safely

> **Security Note:** Never paste secret API keys into chat or commit a `.env` file to version control.

1. **In Google AI Studio:** Open the **Settings > Secrets** panel and configure `GEMINI_API_KEY` (and optionally `SERPER_API_KEY`). They are injected into the server environment automatically.
2. **For Local Development:** Copy `.env.example` to `.env` and fill in your key:
   ```bash
   cp .env.example .env
   ```
   ```env
   GEMINI_API_KEY="your_gemini_api_key_here"
   SERPER_API_KEY=""
   APP_URL="http://localhost:3000"
   ```

## Default Demo Accounts (1-1-1-5 Structure)

| ID | Role | Name | Username | Default Password |
| --- | --- | --- | --- | --- |
| `OWNER` | Boss / Company Owner | Ajay Sharma | `owner` | `owner123` |
| `E001` | Manager | David Wilson | `david.wilson` | `titan123` |
| `E002` | Project Manager | Sarah Johnson | `sarah.johnson` | `titan123` |
| `E003` | Employee (Frontend) | Ethan Scott | `ethan.scott` | `titan123` |
| `E004` | Employee (Backend) | Ryan Walker | `ryan.walker` | `titan123` |
| `E005` | Employee (AI & Automation) | Aria Green | `aria.green` | `titan123` |
| `E006` | Employee (QA & Testing) | Nora Collins | `nora.collins` | `titan123` |
| `E007` | Employee (UI/UX Design) | Leo Bennett | `leo.bennett` | `titan123` |

## Running Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.
