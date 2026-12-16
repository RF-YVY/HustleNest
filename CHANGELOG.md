# Changelog

All notable changes to this project will be documented in this file.

## v4.4.0 — December 16, 2026

- Import CSV or Excel files from the relevant workspaces. Review expense vendor and category assignments before saving, including group corrections and per-row categories.
- Import materials with preferred vendors and fill missing contact details for existing vendors using exact names or unambiguous aliases.
- Preview bank statement CSVs before importing rows for reconciliation. Supports signed amounts or separate debit and credit columns.
- Review possible duplicate orders, expenses, and losses. Quick Add also offers expense category management and an exact-amount lookup.
- Updated the layout of six PDF reports with clearer summaries, aligned amounts, and repeating table headings.

## v4.3.4 — December 4, 2026

- Fixed workspace startup so a failed request no longer hides orders, products, or settings that loaded successfully. Startup retries transient failures, and **Reconnect** is available when part of the workspace fails to load.
- The toolbar theme switch now changes only the selected theme and keeps unsaved appearance and owner-profile edits. Each theme retains its saved background.

## v4.3.3 — December 4, 2026

- Added **Add payment** in order details. Record multiple deposits and other payments and optionally enter the original date and time for delayed entries.
- New invoices show the total, cumulative payments applied, and the remaining balance. A required deposit reduces the balance once it is recorded as received. Fully paid orders can still export an invoice showing a zero balance.

## v4.3.2 — December 4, 2026

- Fixed quote PDFs so they show the order's Required Deposit when the amount is greater than zero and **Show required deposit on invoices and quotes** is enabled under **Settings → Invoice Presentation**. The deposit is displayed above Balance Due.

## v4.3.1 — December 4, 2026

- Fixed Invoice Presentation and Invoice Payment Methods saves so edits persist independently. Each module shows its own save result, and saving one module preserves drafts in the other.
- Added **Show required deposit on invoices** under **Settings → Invoice Presentation**. Enable it to show the order's required deposit when it is greater than zero. The invoice total and balance due stay the same.

## v4.3.0 — October 27, 2026

- Added experimental-use, no-warranty, independent-records and backup disclaimer in Settings/About.

- Added cent-based balanced bookkeeping, dated receipts/refunds and optional order payment synchronization.
- Added bank/card statement import, duplicate protection, matching, correction history, reconciliation, period closing and accountant adjustments.
- Added expense/write-off classifications to avoid duplicate operational deductions and expanded CPA exports.
- Corrected free-item revenue/margin labeling and partial-payment outlook; preserve actual financial postings after order cancellation/trash.
- Added guided task navigation, contextual help, order payment shortcut and responsive forms; removed inactive ellipses and redundant owner navigation.

## v4.2.4 — October 27, 2026

- Added CPA ZIP contents dialog with individual CSV/PDF selections.

- Fixed customer reports including trashed orders in customer totals and rankings.
- Excluded deleted order revenue, cost, and counts while preserving trash records.
- Audited cash flow, financial goals, payment totals, tax, and forecasts; excluded trashed/cancelled orders across financial queries.

## v4.2.3 — October 27, 2026

- Added fulfilled $0 item loss disclosure and CPA supporting CSV package.
- Expanded inclusive reporting date presets and aligned downloads with applied dates.
- Period comparisons follow the selected dates; inventory exports identify current snapshots.

## [4.2.2] - 2026-09-10

### Fixed
- The browser workspace now uses a fresh available local port, preventing another development server from being mistaken for HustleNest.
- Frontend startup verifies the HustleNest page identity before opening the browser.
- Shutdown cleanup targets only the frontend process tree launched by HustleNest.
- The local data bridge permits the dynamically selected HustleNest browser origin.
- New sales orders accept an empty quote-expiration value instead of applying quote-only validation.
- Orders can move backward through workflow statuses, including reopening a shipped order, with guarded updates and audit history.
- Invoice PDFs show partial payments and remaining balances, align branded headers and address blocks, and resolve managed business logos.
- Payment-method settings can always be explicitly saved, and packaged browser helpers no longer create a visible console window.

## [4.2.1] - 2026-07-22

### Fixed
- The packaged launcher now closes its Python backend, embedded browser server, console host, and child processes after the final browser workspace disconnects.
- Browser refreshes and multiple open HustleNest tabs are tolerated so active work does not trigger an accidental shutdown.
- Abrupt browser termination is detected through heartbeat expiration when an explicit disconnect cannot be delivered.

## [4.2] - 2026-07-22

### Added
- Data Health Center with database, backup, configuration, document, inventory, and record-quality checks plus privacy-safe diagnostics export.
- Quotes, quote expiration, required deposits, partial-payment balances, reusable order templates, and per-order profit estimates.
- Searchable Settings quick jumps, direct Dashboard layout controls, dashboard presets, section ordering, and command-palette actions.
- Automatic safety backups before imports and audit events for important settings, backup, restore, and import operations.
- Application update checking from the About settings pane.

### Changed
- Glass surfaces, background handling, and default body text contrast are stronger and easier to read at normal text size.
- Custom backgrounds are optimized to WebP, remember per-theme framing, and offer contrast recommendations for bright images.
- Dashboard sections can be shown, hidden, collapsed, and reordered from a dedicated customization destination.
- Customer follow-up priorities now include repeat-order opportunities.

### Fixed
- Unified open-order metrics so dashboard and Orders views use the same fulfillment rules.
- Built-in and uploaded theme backgrounds now apply through the browser backend and visibly update the workspace.
- Quotes and drafts no longer reserve inventory or count toward revenue, tax, profit, or active fulfillment totals.
- Cancelling a quote no longer restores inventory that was never allocated.

## [4.1] - 2026-07-20

### Added
- Product recipes that link one or more materials with the quantity required per finished product.
- Per-material cost treatment: Direct material includes the link in costing, while Track only records usage without changing totals.
- Optional material links on expenses with direct navigation between Finance and Materials.
- Last-quarter and custom-date reporting windows, including matching report exports.

### Changed
- Product unit costs, new-order cost snapshots, margins, and inventory reports now include linked materials marked as Direct material.
- Material units use a consistent dropdown while preserving existing custom unit values.
- Browser catalog and order loading now support up to 2,000 records without the previous 100-product/order truncation.
- Product details show material requirements, while material details show every linked product.

### Fixed
- Product edits and material-recipe replacements now commit atomically instead of allowing partial saves.
- Cancelled orders remain visible in All Orders while staying excluded from active metrics and sales reports.
- Report order drill-downs no longer stop after eight records.

## [4.0] - 2026-07-16

### Added
- Complete browser workspaces for orders, customers, products, materials, vendors, finance, reports, history, geography, documents, trash, and settings.
- Persistent Light, Dark, Minty, Solar, Mission Control, and Glass themes with adjustable application text sizing.
- Browser-editable business identity, logo, owner profile, avatar, launch-browser preference, backup, import, and cloud-sync settings.
- Interactive multi-destination OpenStreetMap sales view with an offline state-grid alternative.
- Global search, Quick Add, revision-safe editing, guarded database restore, and expanded browser report exports.

### Changed
- The packaged Windows application now launches the browser UI and local Python backend as one application.
- Customer lists merge CRM contacts with names found only in historical orders.
- Navigation and record workflows were regrouped around sales, business operations, and analysis.

### Fixed
- Corrected material insertion so all 13 database columns receive matching values.
- Restored Geography rendering and display of all shipped destinations.
- Improved Mission Control contrast and replaced the Terminal theme with a fixed-background Glass theme.

## [3.0] - 2026-02-04

### Added
- **Dark Mode**: New appearance settings with full dark/light theme toggle that persists across sessions.
- **Dashboard Customization**: Collapsible/hideable dashboard sections with click-to-toggle headers. Configure visibility and default state in Advanced Settings → Dashboard.
- **Soft Delete & Trash**: Deleted orders and products are now moved to a "Recently Deleted" area instead of being permanently removed. Restore or permanently delete items from Settings → Recently Deleted.
- **Multiple Chart Types**: Enhanced Graphs tab with chart type selector (Bar, Line, Pie, Customer Breakdown).
- **Advanced Settings Dialog**: Centralized access to Theme, Dashboard, Backup, Import, and Export features.
- **Database Backup Scheduler**: Automatic daily/weekly backups with configurable retention, backup folder selection, and one-click restore.
- **Data Import Wizard**: Import products from CSV or Excel files with intelligent column auto-mapping.
- **PDF Report Export**: Generate professional PDF reports including:
  - Sales Report with order details
  - Inventory Report with stock levels and values
  - Profit & Loss Statement
  - Customer Report with rankings
  - Period Comparison (month vs month, quarter vs quarter, year vs year)
- **Skip Version Updates**: Update notifications now include "Skip This Version" and "Download" buttons.

### Changed
- Added `openpyxl` to requirements for Excel file import support.

## [2.2.1] - 2026-02-02

### Fixed
- Included cloud sync dependencies in the Windows installer build so `requests` is bundled.

## [2.2.0] - 2026-01-10

### Added
- Sales tax summaries can export quarterly and year-end reports to CSV or PDF.
- CRM tab can import contacts sourced from historical orders to seed outreach campaigns.

### Changed
- Losses and expenses entries now share the materials category dropdown for consistent tagging across business tools.

## [2.1.1] - 2026-01-09

### Changed
- Saving an existing order now clears the selection and resets the editor for the next entry.
- Orders tab inputs include inline labels and tooltips around product, quantity, and pricing fields for faster onboarding.

### Fixed
- Removed the placeholder "get started" message from exported invoice comments so PDFs only include saved content.

## [2.1] - 2026-01-08

### Added
- Recent Orders panel now surfaces a concise product summary per order and receives additional layout space for faster scanning.
- Selecting an existing order automatically repopulates the Order Items grid, making it easy to confirm line details before editing.

### Fixed
- Corrected the SQL parameter count when creating orders so new records persist without binding errors.
- Hardened product updates to tolerate empty optional fields, preventing crashes when descriptions or photos are missing.

### Documentation
- Updated the in-app About page to reflect the latest workflow improvements.
