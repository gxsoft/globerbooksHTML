# GloberBooks Atomic Task Breakdown

**Total Tasks:** 12 atomic tasks | **Total Estimated Time:** 3h 00m (15 min per task) | **Max Files per Task:** 4 (< 5)

---

## Phase A: Setup & Foundation

### Task 1: Initialize Dev Tooling & Error Hierarchy
- **Description:** Configure Node ESM package metadata, Vitest coverage thresholds (>= 80%), and implement the typed `AppError` hierarchy for constitutional JSON error envelopes.
- **Files Created/Modified:**
  - `package.json`
  - `vitest.config.js`
  - `src/errors/app-error.js`
  - `tests/unit/app-error.test.js`
- **Acceptance Criteria:**
  - [ ] `package.json` sets `"type": "module"`, scripts (`test`, `test:coverage`, `build`), and devDependencies (`vitest`, `@vitest/coverage-v8`) only (zero runtime dependencies).
  - [ ] `vitest.config.js` enforces >= 80% coverage on statements, branches, functions, and lines.
  - [ ] `AppError` and subclasses (`ValidationError`, `NotFoundError`, `ConflictError`) serialize to `{ error, code, timestamp, details? }`.
  - [ ] Unit tests in `tests/unit/app-error.test.js` follow AAA pattern and pass 100%.
- **Time Estimate:** 15 min
- **Dependencies:** None

### Task 2: Implement Domain Validators & Deterministic Slug ID Generator
- **Description:** Build pure validators for Book fields (`title`, `author`, `status`, `rating`, `https://`-only `cover_url`, `genre`), deterministic `author--title` slug ID generation, and JSON snapshot validation with prototype-pollution protection.
- **Files Created/Modified:**
  - `src/validators/book-validator.js`
  - `src/validators/snapshot-validator.js`
  - `tests/unit/book-validator.test.js`
  - `tests/unit/snapshot-validator.test.js`
- **Acceptance Criteria:**
  - [ ] `generateBookId(author, title)` produces deterministic lowercase normalized slugs (handling accents/punctuation).
  - [ ] `validateCoverUrl` accepts valid `https://` URLs <= 2048 chars and rejects `http:`, `javascript:`, `data:`, `file:`, and malformed URLs with `INVALID_COVER_URL`.
  - [ ] `validateSnapshotPayload` enforces 10 MB limit, `collections.books` array, field whitelist, and rejects `__proto__` / `constructor` / `prototype` keys with `INVALID_JSON_IMPORT`.
  - [ ] Unit tests cover all valid/invalid edge cases and pass 100%.
- **Time Estimate:** 15 min
- **Dependencies:** Task 1

### Task 3: Implement Simulated NoSQL `JsonDocumentStore` & Safe Storage Adapter
- **Description:** Create the `try/catch` browser `localStorage` adapter with transparent in-memory fallback and the profile-scoped (`DEMO`/`TEST`) NoSQL `JsonDocumentStore` repository.
- **Files Created/Modified:**
  - `src/repositories/storage-adapter.js`
  - `src/repositories/json-document-store.js`
  - `tests/unit/json-document-store.test.js`
- **Acceptance Criteria:**
  - [ ] `SafeStorageAdapter` gracefully falls back to in-memory storage if `localStorage` throws `SecurityError` or is undefined.
  - [ ] `JsonDocumentStore` implements `findAll`, `findById`, `findOne`, `insertOne`, `updateOne`, `deleteOne`, `exportSnapshot`, and `replaceAll` isolated per profile (`globerbooks_db_DEMO` / `globerbooks_db_TEST`).
  - [ ] All public methods have JSDoc comments and stay <= 50 lines.
  - [ ] Unit tests verify CRUD, profile isolation, and fallback behavior with 100% pass rate.
- **Time Estimate:** 15 min
- **Dependencies:** Task 1, Task 2

> **Integration Checkpoint 1 (after Tasks 1–3):** Verify Vitest runs cleanly, dependencies load with zero warnings, and Foundation modules initialize cleanly.

---

## Phase B: Core Features (Vertical Slices)

### Task 4: Implement `BookService` Core CRUD & Duplicate Detection
- **Description:** Implement `BookService` methods for adding, listing (filtered & sorted newest first), editing, and deleting books, enforcing the 250-book MVP cap and `BR-003` duplicate detection with `force: true` override.
- **Files Created/Modified:**
  - `src/services/book-service.js`
  - `tests/unit/book-service.test.js`
- **Acceptance Criteria:**
  - [ ] `addBook` validates inputs, enforces `MAX_BOOKS = 250` (`STORAGE_LIMIT_EXCEEDED`), rejects duplicate `(title + author)` with `409 DUPLICATE_BOOK`, and appends `-2`, `-3` ID suffixes when `force: true`.
  - [ ] `listBooks` filters by `status`, `genre`, and `search` (case-insensitive title/author) and sorts by `date_added` descending.
  - [ ] `updateBook` preserves immutable `id` and blocks edits colliding with another book's `(title + author)`.
  - [ ] `deleteBook` removes existing books and throws `404 BOOK_NOT_FOUND` for missing IDs; all unit tests pass.
- **Time Estimate:** 15 min
- **Dependencies:** Task 2, Task 3

### Task 5: Implement Status State Machine, Rating Integrity & `DatabaseService`
- **Description:** Extend `BookService` with `BR-001` status transitions and `BR-002` rating validation, and implement `DatabaseService` for Export JSON, append-only collision-skipping Import JSON, and Profile Reset/Seed.
- **Files Created/Modified:**
  - `src/services/book-service.js`
  - `src/services/database-service.js`
  - `tests/unit/book-service.test.js`
  - `tests/unit/database-service.test.js`
- **Acceptance Criteria:**
  - [ ] `updateStatus` rejects `completed -> reading` (`400 INVALID_STATUS_TRANSITION`), requires `confirm: true` for `completed -> unread` (`409 CONFIRMATION_REQUIRED`, clearing `rating` & `date_completed` on confirm), and preserves `rating` & `date_completed` on `completed -> completed`.
  - [ ] `updateRating` accepts integers `1..5` or `null` only when `status === "completed"`, throwing `RATING_NOT_ALLOWED` or `INVALID_RATING` otherwise.
  - [ ] `DatabaseService.importSnapshot` appends strictly new books, skips colliding `id` or `(title + author)`, enforces 250-book cap, and leaves store unchanged on invalid payload.
  - [ ] `DatabaseService.resetProfile` supports `mode: "clear"` and `mode: "seed"`; all unit tests pass.
- **Time Estimate:** 15 min
- **Dependencies:** Task 4

### Task 6: Implement Virtual REST Controllers & Router (`/api/v1/*`)
- **Description:** Wire `BookController`, `DatabaseController`, and `VirtualRouter` implementing all 9 `/api/v1/*` routes with constitutional status codes and JSON error envelopes.
- **Files Created/Modified:**
  - `src/controllers/book-controller.js`
  - `src/controllers/database-controller.js`
  - `src/controllers/virtual-router.js`
  - `tests/integration/virtual-api.test.js`
- **Acceptance Criteria:**
  - [ ] All 9 endpoints defined in `spec.md` Section 5 dispatch cleanly and return exact `{ status, body }` structures.
  - [ ] Unknown routes return `404 ROUTE_NOT_FOUND`; unexpected errors return `500 INTERNAL_ERROR` with no stack trace.
  - [ ] Integration tests validate end-to-end happy paths and error envelopes (400/404/409) across all endpoints.
  - [ ] Coverage across `src/` meets or exceeds 80%.
- **Time Estimate:** 15 min
- **Dependencies:** Task 4, Task 5

> **Integration Checkpoint 2 (after Task 6):** Run end-to-end virtual API check covering fresh store, `POST /api/v1/books` (`201`), `GET /api/v1/books` (`200`), duplicate conflict (`409`), status/rating rules (`400`/`409`), and Export/Import JSON round-trip.

### Task 7: Author `APP_META` & Curated 120-Book English Starter Catalog
- **Description:** Create `APP_META` (`v1.0`, project slug, timestamp, changelog) and the complete 120-book English starter catalog (70 Science Fiction + 50 Argentine Literature across all 12 specified authors) with `https://` cover URLs.
- **Files Created/Modified:**
  - `src/data/app-meta.js`
  - `src/data/seed-books.js`
  - `tests/unit/seed-books.test.js`
- **Acceptance Criteria:**
  - [ ] `SEED_BOOKS` contains exactly **120 books** (10 per author across all 12 required authors, including Asimov *Foundation*/*Robots* and Poul Anderson *Guardians of Time*).
  - [ ] All titles, authors, genres, and metadata are in English with unique deterministic `author--title` slug IDs and valid `https://` cover URLs.
  - [ ] Every record passes `book-validator` with zero errors.
  - [ ] Unit tests verify exact counts per author, zero duplicate IDs, and schema compliance.
- **Time Estimate:** 15 min
- **Dependencies:** Task 2

### Task 8: Implement Frontend Pure UI Helpers & Ghost Cover SVG Module
- **Description:** Build testable frontend helper utilities (`escHtml`, Ghost Cover inline SVG generator, book filtering/progress metrics, and DOM clone sanitization helpers for clean HTML export).
- **Files Created/Modified:**
  - `src/ui/ui-helpers.js`
  - `src/ui/ghost-cover.js`
  - `tests/unit/ui-helpers.test.js`
- **Acceptance Criteria:**
  - [ ] `escHtml` safely escapes `&`, `<`, `>`, `"`, `'` to prevent XSS.
  - [ ] `renderGhostCoverSvg` generates clean inline SVG covers preserving exact aspect ratio for Card, List, Popover, Pop-up, and Print views.
  - [ ] Helper functions compute library stats (total, unread, reading, completed, average rating, remaining capacity out of 250) cleanly.
  - [ ] Unit tests verify all helpers and pass 100%.
- **Time Estimate:** 15 min
- **Dependencies:** Task 1

### Task 9: Build Self-Contained v4.0 Stylesheets & Semantic HTML Shell
- **Description:** Create the tactile light/dark CSS variables stylesheet (`styles.css`), `@media print` A4 interactive PDF stylesheet (`print.css`), and semantic HTML shell (`template.html`) following Master Guide v4.0.
- **Files Created/Modified:**
  - `src/ui/styles.css`
  - `src/ui/print.css`
  - `src/ui/template.html`
- **Acceptance Criteria:**
  - [ ] Strict CSS Grid/Flexbox symmetry (`align-items: stretch`, `height: 100%`) for Card View and List View with zero horizontal overflow on mobile/tablet/desktop.
  - [ ] Sticky header includes version badge + tooltip, `DEMO`/`TEST` profile switcher, Download HTML, Export/Import JSON, Print PDF, Light/Dark theme toggle, and accessible Popover `ON / OFF` pill switch (`role="switch"`).
  - [ ] Solarized Popover styling (`--shadow-fly`, `.is-spotlight-active`, `.is-dimmed`) and non-blocking floating Pop-up styling (`cursor: grab`, `nwse-resize`) meet WCAG AA contrast in light and dark modes.
  - [ ] `@media print` defines A4 14mm margins, hides UI controls, forces high-contrast light mode, and styles the print cover, index, and annex with page-break hygiene.
- **Time Estimate:** 15 min
- **Dependencies:** Task 8

### Task 10: Implement Frontend Book Views & Application Controller
- **Description:** Implement Card View and List View rendering (`book-views.js`) with cover `<img>` (`loading="lazy"`, `referrerpolicy="no-referrer"`, delegated Ghost Cover fallback + Refresh button) and `app-controller.js` handling event delegation (`data-*`), search/filters, Add/Edit/Delete/Status/Rating flows, duplicate/reset confirmation modals, and `DEMO`/`TEST` profile switching.
- **Files Created/Modified:**
  - `src/ui/book-views.js`
  - `src/ui/app-controller.js`
- **Acceptance Criteria:**
  - [ ] Zero inline `onclick=` or `onerror=` attributes; all interactions use centralized event delegation via `data-*`.
  - [ ] All mutations flow exclusively through `VirtualRouter` (`/api/v1/*`) and update views from the single source of truth.
  - [ ] Failed cover URLs swap seamlessly to the inline SVG Ghost Cover and offer a working Refresh (cache-busted reload) + quick Replace Cover URL path in the Pop-up.
  - [ ] Visible result count, Clear Filters button, empty state, and `DEMO`/`TEST` profile switcher + Clear/Reset Data control all function cleanly.
- **Time Estimate:** 15 min
- **Dependencies:** Task 6, Task 7, Task 8, Task 9

### Task 11: Implement v4.0 Dual Pop-up System, Sanitized HTML Export & Print Annex
- **Description:** Implement the simultaneous Solarized Spotlight Popover + Draggable/Resizable Pop-up (`dual-popup.js`) and Export/Import JSON, sanitized **Download HTML**, clipboard/modal fallbacks, and dynamic Print Annex with `#id` internal links (`export-print.js`).
- **Files Created/Modified:**
  - `src/ui/dual-popup.js`
  - `src/ui/export-print.js`
- **Acceptance Criteria:**
  - [ ] Hovering/focusing a book (when Popover switch is `ON` and non-touch) shows the solarized Popover right/left of cursor (`pointer-events: none`) with Spotlight dimming, coexisting simultaneously with an open Pop-up.
  - [ ] Clicking a book opens the draggable (`cursor: grab`/`grabbing`, `clampPopupToViewport`) and resizable (`nwse-resize`) Pop-up (`role="dialog"`, `Escape` closes, focus returns) with full metadata, status/rating/cover-refresh controls.
  - [ ] **Download HTML** clones & sanitizes the DOM (closes popovers/pop-ups, removes `.is-dimmed`/`.is-spotlight-active`/inline drag styles, empties dynamically rendered containers) and exports `${projectSlug}_${version}.html` without literal `'<!DOCTYPE html>'` in `<script>`.
  - [ ] Print Annex renders all books from active `APP_DATA` with working `<a href="#anexo-<id>">` internal PDF links and back-links.
- **Time Estimate:** 15 min
- **Dependencies:** Task 9, Task 10

---

## Phase C: Polish, Assembly & Documentation

### Task 12: Build Single-File HTML Assembler, v4.0 Integrity Tests & `README.md`
- **Description:** Implement the zero-dependency build script `scripts/build-html.js` to assemble `dist/globerbooks.html`, add the automated v4.0 verification integration test suite, and document usage and SDD workflow in `README.md`.
- **Files Created/Modified:**
  - `scripts/build-html.js`
  - `tests/integration/html-build.test.js`
  - `README.md`
  - `dist/globerbooks.html`
- **Acceptance Criteria:**
  - [ ] `npm run build` produces a valid, self-contained `dist/globerbooks.html` runnable directly in any browser without a server.
  - [ ] `tests/integration/html-build.test.js` verifies all v4.0 checklist items (no literal `'<!DOCTYPE html>'` inside `<script>`, no inline `onclick=`/`onerror=`, zero external JS/CSS/font CDNs, valid `APP_META` + 120-book `APP_DATA`, balanced syntax).
  - [ ] `npm run test:coverage` passes 100% green with >= 80% coverage across statements, branches, functions, and lines.
  - [ ] `README.md` documents how to open `dist/globerbooks.html`, use `DEMO`/`TEST` profiles, Export/Import JSON, and run tests.
- **Time Estimate:** 15 min
- **Dependencies:** Task 1 through Task 11
