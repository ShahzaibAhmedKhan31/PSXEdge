# PSXEdge

**Smarter Allocation. Simpler Investing.**

PSXEdge is a lightweight, fully client-side investment allocation calculator for the Pakistan Stock Exchange's
**KSE-100** and **KMI-30** indices. Pick an index, enter a budget in PKR, and see the allocation for every constituent
instantly — the weighting multiplier is derived automatically so visible adjusted weights total 100%, and each holding is
converted into the **whole number of shares** its allocation can actually buy at the current price. Export the whole plan to a professionally formatted Excel workbook — all calculations
run in your browser, with no accounts, database or application server.

- **React 19 + TypeScript + Vite**
- **Tailwind CSS** (light & dark themes)
- **Lucide React** icons
- **ExcelJS** for in-browser `.xlsx` generation (lazy-loaded)
- **localStorage** for preferences and the last validated dataset
- Deploys as a static site on **Vercel** (free tier), with one host-level rewrite that proxies PSX so **Refresh works in
  production** — see [the PSX proxy](#the-psx-proxy-why-it-exists-and-what-it-costs)

---

## Quick start

```bash
git clone https://github.com/ShahzaibAhmedKhan31/PSXEdge.git
cd PSXEdge
npm install
npm run dev      # http://localhost:5173
```

| Command           | What it does                                     |
| ----------------- | ------------------------------------------------ |
| `npm run dev`     | Start the Vite dev server with hot reload        |
| `npm run build`   | Type-check (`tsc -b`) and build to `dist/`       |
| `npm run preview` | Serve the production build locally               |
| `npm test`        | Run the Vitest suite (calculator, filters, validation, export) |
| `npm run typecheck` | Type-check without emitting                    |

Node 20.19+ or 22.12+ is recommended (Vite 7 requirement).

---

## How the calculator works

The calculator lists **all 100 KSE-100 constituents** and **all 30 KMI-30 constituents**, ranked by index weightage.

```
Multiplier          = 100 ÷ Σ(original weightage of the visible companies)   ← derived, read-only
Adjusted weightage  = Original index weightage × Multiplier
Target investment   = Total investment × (Adjusted weightage ÷ 100)
Shares to buy       = ⌊Target investment ÷ Current price⌋                     ← floored, whole shares only
Actual cost (PKR)   = Shares to buy × Current price
```

- The multiplier is **not editable**. It is computed from whatever is currently visible, so the adjusted weightages
  always add up to **100%** — switch index, change the shortlist or drill into a sector and it rebalances instantly.
- **Shortlist filter:** Top 10 / 15 / 20 / 30 / 50 or all companies.
- **Drill-down filter:** sector dropdown plus a case-insensitive search across ticker, company name and sector. Filters
  compose (e.g. *Top 20 → Commercial Banks → "bank"*), and the multiplier normalises the remaining companies.
- **Company checklist:** the **Companies** button opens an Excel-style list with a checkbox per constituent (plus
  its own find box and All/None shortcuts). Unchecking a company removes it from the table straight away and the
  multiplier rebalances over the companies that remain — the visible adjusted weights still total 100%. Unchecked
  tickers persist per index, are listed in the Excel summary, and are cleared by **Reset**.
- Rows are always sorted by **original** weightage, descending, with rank from the full index.
- **Share quantities:** each row shows the **current price per share** (editable inline) and the **shares to buy**. Shares
  are always floored, so a holding can never cost more than its target and the plan can never spend more than the
  budget. Example: Rs 4,831 ÷ Rs 571.30 = 8.46 → **8 shares** (Rs 4,570.40), with the Rs 260.60 remainder reported as
  uninvested cash.
- The dashboard shows the budget, total adjusted weightage (100%), total allocated, total shares, **invested amount**
  (Σ shares × price) and **uninvested cash** (the part no whole share can absorb). Over-allocation is impossible.
- All maths keeps full precision. Target amounts are apportioned in whole rupees with the largest-remainder method, so
  the rounded rows sum **exactly** to the budget and the table, summary cards and workbook always agree.
- Inputs update results instantly via React state and a memoised `useInvestmentCalculator` hook. There is no "Calculate"
  button. Filter choices and edited prices persist per index; search terms reset on reload.

---

## Data sources, freshness and CORS (important)

PSX publishes index constituents and weightages on its Data Portal:

- KSE-100: <https://dps.psx.com.pk/indices/KSE100>
- KMI-30: <https://dps.psx.com.pk/indices/KMI30>

Those pages are server-rendered HTML and the upstream JSON routes (for example
`dps.psx.com.pk/timeseries/...`) **do not send `Access-Control-Allow-Origin` headers**, so a browser cannot read them
directly. To make **Refresh** work in production, the deployed app requests the same data through a **same-origin proxy**:
a rewrite in `vercel.json` sends `/psx/*` to a tiny Vercel Function ([api/psx.ts](api/psx.ts)) that fetches
`https://dps.psx.com.pk/*` and returns the response same-origin, so CORS never applies. The Vite dev/preview server
mirrors this locally so behaviour is identical on `localhost`.

**Why a function and not a plain external rewrite:** PSX sits behind DOSarrest, which geo-blocks some regions with
`HTTP 462 Forbidden Region`. A plain external rewrite runs at the edge nearest the visitor — for Pakistan that is
Vercel's Mumbai edge (`bom1`), and India is blocked. The function runs in the region pinned by `"regions"` in
`vercel.json` (default `fra1`, Frankfurt). If a refresh ever reports HTTP 462 again, switch that to another region
(for example `dxb1`, `sin1` or `iad1`) and redeploy.

Refresh resolves data in this order, stopping at the first success:

1. **Custom feed** (if you configured one) — a CORS-enabled JSON URL you host. Because the payload has no index
   marker, it is applied to the selected index only.
2. **PSX proxy** — `/psx/indices/KSE100` or `/psx/indices/KMI30`, forwarded to PSX.
3. **Direct PSX request** — kept for completeness; normally blocked by CORS in a browser.
4. **Last validated dataset** — nothing is overwritten on failure.

**One click refreshes both indices.** Refresh fetches and validates KSE-100 *and* KMI-30 together, saves each dataset
separately, and keeps whichever ones succeed; if only one index can be updated, the other keeps its previous
dataset and the UI says so.

### The PSX proxy: why it exists and what it costs

The original brief asked for a 100% static frontend with no backend. A browser-only app can never read PSX directly, so
the refresh button could never return live data. The proxy is the smallest possible change that fixes it: **one rewrite
rule plus one small Vercel Function**, run by the host you already deploy to. Trade-offs, stated plainly:

- The frontend is still a static Vite build; the only server code is the GET-only, fixed-host proxy function — no
  database, secret or paid service.
- Live refresh is **host-dependent**: it works on Vercel and locally (Vite proxy). On a plain static host without an
  equivalent rewrite, the proxy 404s and the app falls back to the bundled/imported dataset.
- Requests are forwarded to PSX, so PSX's terms of use and rate limits apply. PSXEdge refreshes once automatically when
  the app is opened and otherwise only on demand, never on a timer.
- If you would rather keep the deployment strictly static, delete the `rewrites` block from `vercel.json`; the app
  continues to work with the bundled snapshot and manual import.

### “Why do I still see a CORS error in the console?”

Only when the proxy is unavailable — for example on a static host without the rewrite, behind a restrictive network, or
during a PSX outage. The browser then falls back to a direct request, and PSX's missing header produces:

```
Access to fetch at 'https://dps.psx.com.pk/indices/KMI30' from origin 'https://your-app.vercel.app'
has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present on the requested resource.
```

That is the browser's own message, emitted before your code runs; PSXEdge catches the rejection, keeps the last
validated dataset untouched, and shows the attempt log. When the proxy does respond, no such message appears.

### 1. Bundled snapshot (used by default)

The app ships real constituent snapshots captured from the official PSX Data Portal on **17 November 2026**, with
ticker, company name, sector and the published `IDX WTG (%)`. They are marked **“Bundled snapshot · Not live”** in the
UI and in every Excel export. They are not fabricated values, and they are not live prices either.

The bundled files live in:

- `src/data/sampleKSE100.ts` (100 constituents)
- `src/data/sampleKMI30.ts` (30 constituents)

### 1b. Share prices (editable, labelled snapshot)

Whole-share sizing needs a price per company. The app bundles the **`CURRENT` column** from the same PSX Data Portal
constituent tables (`src/data/priceSnapshot.ts`), captured **20 November 2026, 16:46 PKT** — the portal's own last-update
stamp. Every one of the 100 + 30 figures is read from that table; nothing is invented, and a company without a price is
shown as “—” and its allocation stays uninvested.

Prices move constantly, so they are fully editable:

- **Inline** — type a new price directly in the *Price / share* column; the share counts and totals recalculate when the
  field loses focus (or on Enter).
- **Bulk** — *Update prices* opens a dialog prefilled with `TICKER, PRICE` lines. Paste your broker's list (comma, tab,
  colon or space separated, `Rs` and thousands separators accepted), apply, or reset to the latest snapshot.
- Edits are stored per index in `localStorage` and clearly labelled **“Edited in browser”**; the snapshot date is shown
  under the table and in the Excel summary.
- **Live refresh updates the price snapshot.** A successful refresh reads the `CURRENT` column from PSX and saves it in
  `localStorage` as the new snapshot (labelled *“PSX Data Portal — live prices from last refresh”*). It replaces any
  edited prices. A company PSX did not price keeps its previous snapshot value. The fallback order is: live refresh →
  last refreshed snapshot → bundled snapshot. A failed refresh never touches prices. The bundled
  `src/data/priceSnapshot.ts` file itself is not rewritten (a browser cannot change deployed files), it stays as the
  final fallback.

### 2. Manual import (works everywhere)

Open **Import data** in the Data panel and drop a `.csv`, `.tsv`, `.xlsx` or `.xlsm` file. Everything is parsed in the
browser with ExcelJS / a built-in CSV parser — the file never leaves the device.

Required columns (headers are matched flexibly, case-insensitive):

| Ticker   | Company Name | Sector    | Weightage |
| -------- | ------------ | --------- | --------- |
| FFC      | Fauji Fertilizer Company Limited | Fertilizer | 9.13 |

- Header aliases such as `Symbol`, `Name`, `Industry`, `IDX WTG (%)`, `Index Weight` are recognised.
- Headerless files are accepted with the column order above.
- Values like `9.13%` and `1,234` are parsed; missing sectors become `Unclassified`.
- The importer validates rows, drops duplicates and invalid weights, then keeps **every** valid company sorted
  descending. KSE-100 imports need at least 20 valid rows and KMI-30 imports at least 15; the full index appears in the
  table and is available to the shortlist filter.
- Choose which index the file belongs to before confirming. A one-click CSV template is available in the dialog.

### 3. Refresh button / CORS-enabled feed

**Refresh** updates **both** the KSE-100 and KMI-30 datasets in one action. For each index it tries a feed URL you
configure under *Advanced* in the import dialog (selected index only), then the same-origin `/psx` proxy, then a direct
PSX request. If an index cannot be updated, its last validated dataset stays in place, the attempt log is shown, and
nothing is overwritten. A successful proxy fetch stores the dataset as **Live data** with the retrieval timestamp; exports then
record that source too.

A custom feed must be a CORS-enabled JSON endpoint you control (a static file on GitHub Pages works well):

```json
{
  "constituents": [
    { "ticker": "FFC", "companyName": "Fauji Fertilizer Company Limited", "sector": "Fertilizer", "weightage": 9.13 }
  ]
}
```

A plain array of those objects is also accepted.

### Caching and staleness

- The last successfully validated dataset per index is stored in `localStorage` and loaded instantly on the next visit.
- Cached data is only replaced after a successful fetch/import that passes validation.
- The Data panel shows the source, origin badge and retrieval timestamp.
- After **7 days** the dataset is flagged as stale and a warning banner appears; the app still uses it rather than
  inventing numbers.
- **A refresh runs automatically every time the app is opened** (with the normal refreshing indicator and a result
  toast). It is skipped only when a manually imported dataset under 30 days old is in use, so an import is not
  overwritten silently. If it fails, the last refreshed data, or else the bundled snapshot, stays in use.
- **Use bundled** reverts an imported/cached dataset to the shipped snapshot.

---

## Excel export

The **Export to Excel** button generates the workbook entirely in the browser with ExcelJS (loaded on demand, so it
does not affect first load). File names:

```
PSXEdge_KSE100_Investment_Breakdown_2026-11-17.xlsx
PSXEdge_KMI30_Investment_Breakdown_2026-11-17.xlsx
```

**Worksheet 1 — Investment Summary:** application name, selected index, the active selection (shortlist + drill-down +
unchecked companies), weighting method, constituents included (e.g. *20 of 100*), data source, retrieval date, dataset
type, investment amount, the auto-derived multiplier, total adjusted weightage, total allocated, **total shares**,
**invested amount**, **remaining cash** (the whole-share remainder), share-price source and date, and a generation note.

**Worksheet 2 — Company Breakdown:** rank, ticker, company name, sector, original weightage, multiplier, adjusted
weightage, target investment (PKR), **current price (PKR)** and **shares to buy**, with bold header, borders, zebra
fill, frozen header row, filters, currency/percentage/quantity number formats, a totals row and page setup for printing.

The export always reflects the values currently on screen.

---

## Project structure

```
src/
├── components/
│   ├── DataImport/DataImportDialog.tsx   # CSV/XLSX import + feed URL + validation preview
│   ├── DataRefresh/DataStatus.tsx        # source, timestamp, staleness, refresh/import actions
│   ├── ExportButton/ExportButton.tsx
│   ├── Header/Header.tsx                 # brand, index toggle, theme, refresh, export
│   ├── IndexSelector/IndexSelector.tsx
│   ├── InvestmentInput/InvestmentInput.tsx
│   ├── InvestmentSummary/InvestmentSummary.tsx
│   ├── InvestmentTable/{InvestmentTable,PriceInput}.tsx   # table + inline price editor
│   ├── AllocationFilters/AllocationFilters.tsx  # top-N shortlist + sector/search drill-down
│   ├── AllocationFilters/CompanyFilterPopover.tsx # Excel-style include/uncheck checklist
│   ├── MultiplierPanel/MultiplierPanel.tsx      # read-only derived multiplier
│   ├── PriceDialog/PriceDialog.tsx              # bulk price paste + reset to snapshot
│   ├── ThemeToggle/ThemeToggle.tsx
│   └── Toast/Toast.tsx
├── data/                                 # index metadata, labelled PSX weight + price snapshots
├── hooks/                                # useIndexData, useInvestmentCalculator, useSharePrices, useTheme
├── lib/                                  # localStorage wrapper, class-name helper
├── pages/Dashboard/Dashboard.tsx
├── services/
│   ├── indexDataService.ts               # bundled/cached datasets, refresh attempts, PSX HTML parser
│   ├── investmentCalculator.ts           # pure calculation engine (weights, shares, rounding)
│   ├── priceService.ts                   # price snapshots, edits, paste parsing
│   ├── importService.ts                  # browser CSV/XLSX reading
│   └── excelExportService.ts             # ExcelJS workbook
├── types/
└── utils/                                # formatters, data validator, CSV parser
```

State stays local: a few hooks plus React state in the dashboard. No Redux, no router, no API layer.

---

## Themes and responsiveness

- Light and dark themes; system preference is respected on first visit and the choice is saved in `localStorage`.
- The theme is applied before first paint (inline script in `index.html`) to avoid a flash.
- Layouts for desktop, laptop, tablet and mobile. The allocation table scrolls horizontally inside its card on small
  screens without making the page overflow.

---

## Tests

```bash
npm test
```

The Vitest suite (144 tests across 12 files) covers the calculator, validation and import logic, formatters, the CSV
parser and the Excel workbook (including a serialisation round-trip):

1. Ranking: full 100 / 30 constituent lists, descending weightage, ticker tiebreak, non-mutating
2. Shortlist + drill-down filtering: top-N applied first, sector and case-insensitive search composed on top
3. Company checklist: unchecking tickers removes them, renormalises the multiplier and survives composition
4. Auto multiplier: `100 ÷ Σ visible weightages`, 0 for an empty selection, rebalanced after filtering
5. Whole shares: `⌊target ÷ price⌋`, the Rs 4,831 ÷ Rs 571.30 → 8 example, and an index-wide check that
   Σ shares × price never exceeds the budget
6. Price snapshot integrity (100 + 30 real PSX prices), inline edits, paste parsing/clearing and reset
7. Adjusted weights total exactly 100% for the whole index and for every filtered subset
8. Largest-remainder apportionment: rounded rows always sum to the budget, including awkward amounts
9. Empty / negative / NaN inputs produce zeros rather than NaN
10. Display rounding totals equal the sum of the table rows
11. Weightage parsing, ticker clean-up, duplicate handling, insufficient-data rejection
12. CSV quoted fields, CRLF, delimiters; PSX-style `IDX WTG (%)` column detection
13. Excel worksheet names, summary values (selection, “20 of 100”, multiplier, 100% total, shares, invested),
    price/share columns, row counts, formats, filters, totals row and a serialisation round-trip
14. Refresh behaviour: proxy is tried first, PSX table rows are extracted and validated, CORS failures are classified
    (not thrown), feeds are preferred, invalid feed data falls back, and both indices refresh together with partial
    success preserved

Manual checks that complement the suite: instant updates while typing, index switching, dark-mode persistence, import
of a real PSX file, cached-dataset recovery after reload, and responsive layout.

---

## Deploying to Vercel

The repository already includes a `vercel.json` with the Vite preset, build command and the `/psx` rewrite that powers
live refresh.

**Dashboard:** push to GitHub → *Add New… → Project* → import the repository → framework preset **Vite** →
build command `npm run build` → output directory `dist` → **Deploy**. No environment variables, no application server;
`vercel.json` supplies the build settings and the `/psx` proxy rewrite.

**CLI:**

```bash
npm i -g vercel
vercel        # preview deployment
vercel --prod # production deployment
```

The result is a static site; every calculation runs in the visitor's browser, and Vercel's rewrite forwards PSX requests
for the Refresh button. Deploying to a different static host? Either add an equivalent `/psx/*` proxy rule there, or
remove the rewrite and rely on CSV/XLSX import — the app detects a missing proxy and falls back automatically.

---

## Limitations & disclaimer

- Index weightages change continuously with prices and periodic recompositions. A snapshot — bundled, imported or
  fetched — is a point-in-time view. Verify current data at [psx.com.pk](https://www.psx.com.pk) before trading.
- Share prices are the last refreshed PSX prices, the bundled snapshot (20 Nov 2026) or your own edits. They are not
  streaming quotes. Check them before acting on a plan.
- Whole shares mean the invested amount is normally **below** the budget; the difference is shown as uninvested cash
  rather than forced into an extra share.
- The PSX endpoints are undocumented and may change; the parser is defensive and reports failures rather than guessing.
- Company sector labels follow PSX sector classifications for the bundled snapshot; imported files keep their own sector
  values (or `Unclassified`).
- PSXEdge is an educational allocation tool. It is not investment advice, not a broker, and is not affiliated with the
  Pakistan Stock Exchange.

MIT licensed. Built to stay small, fast and entirely client-side.
