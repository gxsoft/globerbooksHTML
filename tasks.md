# GloberBooks Atomic Task Breakdown

**Total Tasks:** 16 atomic tasks (12 original + 4 Amendment v1.1 delta tasks `6B`–`6E`) | **Total Estimated Time:** 4h 00m (15 min per task) | **Max Files per Task:** 4 (< 5)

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

### Task 6B: Implement Author Validator, Multi-Collection `JsonDocumentStore` & Snapshot Support (Amendment v1.1)
- **Description:** Add `author-validator.js` (`name`, `openlibrary_key`, `https://` `photo_url`, deterministic author slug ID), extend `JsonDocumentStore` to manage both `collections.books` and `collections.authors`, and extend `snapshot-validator.js` to validate optional `collections.authors` with prototype-pollution protection.
- **Files Created/Modified:**
  - `src/validators/author-validator.js`
  - `src/validators/snapshot-validator.js`
  - `src/repositories/json-document-store.js`
  - `tests/unit/author-store.test.js`
- **Acceptance Criteria:**
  - [ ] `generateAuthorId(name)` produces deterministic lowercase normalized slugs (handling accents/punctuation).
  - [ ] `validatePhotoUrl` enforces `https://`-only URLs <= 2048 chars and rejects unsafe schemes with `INVALID_PHOTO_URL`.
  - [ ] `JsonDocumentStore` supports full CRUD on both `books` and `authors` collections (`findAllAuthors`, `findAuthorById`, `insertAuthor`, `updateAuthor`, `deleteAuthor`, `replaceCollections`).
  - [ ] `snapshot-validator` validates both `collections.books` and optional `collections.authors` (backward-compatible with v1.0 snapshots) and all unit tests pass 100%.
- **Time Estimate:** 15 min
- **Dependencies:** Task 6

### Task 6C: Implement `AuthorService` & `OpenLibraryLookupService` (Amendment v1.1)
- **Description:** Implement `AuthorService` (CRUD, duplicate guard, linked-book delete protection, name sync) and `OpenLibraryLookupService` (read-only book cover & author photo lookup against `openlibrary.org` with timeout and injectable `fetchImpl`).
- **Files Created/Modified:**
  - `src/services/author-service.js`
  - `src/services/openlibrary-service.js`
  - `tests/unit/author-service.test.js`
  - `tests/unit/openlibrary-service.test.js`
- **Acceptance Criteria:**
  - [ ] `AuthorService` enforces `409 DUPLICATE_AUTHOR`, `404 AUTHOR_NOT_FOUND`, `409 AUTHOR_HAS_BOOKS` when deleting an author with books, and syncs `book.author` display name on rename.
  - [ ] `OpenLibraryLookupService.lookupBookCover(title, author)` and `lookupAuthorPhoto(name)` return `{ found, imageUrl, ... }` with graceful `{ found: false, imageUrl: null }` on miss, timeout, or network failure.
  - [ ] All unit tests use mocked `fetchImpl` (zero real network calls in Vitest) and pass 100%.
- **Time Estimate:** 15 min
- **Dependencies:** Task 6B

### Task 6D: Link `BookService` & `DatabaseService` with Authors Collection (Amendment v1.1)
- **Description:** Update `BookService` so books link `author_id` (auto-creating missing author records when adding/editing books) and update `DatabaseService` so Export, append-only Import, and Reset/Seed handle both `books` and `authors` atomically.
- **Files Created/Modified:**
  - `src/services/book-service.js`
  - `src/services/database-service.js`
  - `tests/unit/book-service.test.js`
  - `tests/unit/database-service.test.js`
- **Acceptance Criteria:**
  - [ ] Adding a book sets `author_id` and auto-creates the author in `collections.authors` if missing (accepting optional `author_photo_url`).
  - [ ] `exportDatabase`, `importDatabase` (append-only skipping duplicate authors and books), and `resetProfile` (`clear` / `seed`) operate cleanly across both `books` and `authors`.
  - [ ] All existing and new unit tests pass 100% with >= 80% coverage.
- **Time Estimate:** 15 min
- **Dependencies:** Task 6C

### Task 6E: Wire `/api/v1/authors` & `/api/v1/lookup/*` Virtual Routes (Amendment v1.1)
- **Description:** Add `AuthorController` and register `/api/v1/authors` CRUD routes plus `/api/v1/lookup/book-cover` and `/api/v1/lookup/author-photo` in `VirtualRouter`, with full end-to-end integration tests.
- **Files Created/Modified:**
  - `src/controllers/author-controller.js`
  - `src/controllers/virtual-router.js`
  - `tests/integration/virtual-api.test.js`
- **Acceptance Criteria:**
  - [ ] All 15 virtual API routes (`books`, `authors`, `lookup`, `database`) dispatch cleanly and return constitutional status codes and error envelopes.
  - [ ] Integration tests cover author CRUD, `409 AUTHOR_HAS_BOOKS`, mocked Open Library lookups, and dual-collection Export/Import round-trip.
  - [ ] Coverage across `src/` meets or exceeds 80%.
- **Time Estimate:** 15 min
- **Dependencies:** Task 6D

### Task 7: Author `APP_META` & Open Library 120-Book + 12-Author Starter Catalog
- **Description:** Create `APP_META` (`v1.0`, project slug, timestamp, changelog) and the complete Open Library-sourced starter dataset: 12 curated authors (`seed-authors.js` with real Open Library OLIDs and `photo_url`) and 120 curated books (`seed-books.js`: 70 Science Fiction + 50 Argentine Literature, English titles preferred and original Spanish titles used when no English edition exists on Open Library) with real Open Library `https://` cover URLs.
- **Files Created/Modified:**
  - `src/data/app-meta.js`
  - `src/data/seed-authors.js`
  - `src/data/seed-books.js`
  - `tests/unit/seed-catalog.test.js`
- **Acceptance Criteria:**
  - [ ] `SEED_AUTHORS` contains exactly **12 authors** with unique slug IDs, Open Library keys, and valid `https://` `photo_url` links.
  - [ ] `SEED_BOOKS` contains exactly **120 books** (10 per author across all 12 required authors, including Asimov *Foundation*/*Robots* and Poul Anderson *Guardians of Time*), linked via `author_id`, with real Open Library cover URLs and English titles (original Spanish title when no English edition exists on Open Library).
  - [ ] Every book and author record passes `book-validator` / `author-validator` with zero errors.
  - [ ] Unit tests verify exact counts per author, referential integrity (`book.author_id` exists in `SEED_AUTHORS`), zero duplicate IDs, and schema compliance.
- **Time Estimate:** 15 min
- **Dependencies:** Task 6B

### Task 8: Implement Frontend Pure UI Helpers, Dual Ghost SVGs & 5-Star Yellow Rating Renderer
- **Description:** Build testable frontend helper utilities (`escHtml`, inline 5-star yellow SVG rating renderer modeled on `catalogo_de_libros_rating_5_estrellas_amarillas.html`, library stats, and DOM clone sanitization helpers) plus the dual Ghost SVG module (**Book Ghost Cover SVG** and **Author Ghost Avatar SVG**).
- **Files Created/Modified:**
  - `src/ui/ui-helpers.js`
  - `src/ui/ghost-svg.js`
  - `tests/unit/ui-helpers.test.js`
- **Acceptance Criteria:**
  - [ ] `escHtml` safely escapes `&`, `<`, `>`, `"`, `'` to prevent XSS.
  - [ ] `renderBookGhostCoverSvg` and `renderAuthorGhostAvatarSvg` generate distinct, symmetric inline SVGs for Book covers and Author portraits across Card, List, Authors, Popover, Pop-up, and Print views.
  - [ ] `renderInlineYellowStars` renders accessible `role="radiogroup"` 5 yellow SVG stars (`#f5c518`) — interactive with `×` clear pill on `"completed"` books, attenuated/disabled with `"Mark as completed to rate"` tooltip on `"unread"`/`"reading"` books.
  - [ ] Unit tests verify all helpers and pass 100%.
- **Time Estimate:** 15 min
- **Dependencies:** Task 1

### Task 9: Build Self-Contained v4.0 Stylesheets & Semantic HTML Shell
- **Description:** Create the tactile light/dark CSS variables stylesheet (`styles.css`, incorporating `#f5c518` yellow stars with progressive hover `scale(1.12)`, Open Library card/list aesthetics, author avatars, and Authors view), `@media print` A4 interactive PDF stylesheet (`print.css`), and semantic HTML shell (`template.html`) following Master Guide v4.0.
- **Files Created/Modified:**
  - `src/ui/styles.css`
  - `src/ui/print.css`
  - `src/ui/template.html`
- **Acceptance Criteria:**
  - [ ] Strict CSS Grid/Flexbox symmetry (`align-items: stretch`, `height: 100%`) for Card View, List View, and Authors View with zero horizontal overflow on mobile/tablet/desktop.
  - [ ] Sticky header includes version badge + tooltip, `DEMO`/`TEST` profile switcher, Download HTML, Export/Import JSON, Print PDF, Light/Dark theme toggle, and accessible Popover `ON / OFF` pill switch (`role="switch"`).
  - [ ] Inline 5-star yellow SVG styles (`#f5c518`, `#9e9e9e` empty stroke, progressive hover `.is-hover-lit` + `scale(1.12)`, disabled state on non-completed books), Solarized Popover (`--shadow-fly`, Spotlight), and Draggable/Resizable Pop-up meet WCAG AA contrast in light and dark modes.
  - [ ] `@media print` defines A4 14mm margins, hides UI controls, forces high-contrast light mode, and styles the print cover, index, and annex with page-break hygiene.
- **Time Estimate:** 15 min
- **Dependencies:** Task 8

### Task 10: Implement Frontend Book & Author Views + Application Controller
- **Description:** Implement Card/List Book Views (`book-views.js` with cover `<img>`, author avatar `<img>`, delegated Book/Author Ghost SVG fallbacks, Refresh Cover, and inline 5-star yellow rating), Authors Directory View (`author-views.js` with author photo cards and add/edit/delete forms), and `app-controller.js` handling event delegation (`data-*`), automatic Open Library cover/photo lookup on manual Book/Author entry, search/filters, modals, and `DEMO`/`TEST` profile switching.
- **Files Created/Modified:**
  - `src/ui/book-views.js`
  - `src/ui/author-views.js`
  - `src/ui/app-controller.js`
- **Acceptance Criteria:**
  - [ ] Zero inline `onclick=` or `onerror=` attributes; all interactions use centralized event delegation via `data-*`.
  - [ ] All mutations and lookups flow exclusively through `VirtualRouter` (`/api/v1/*`) and update views from the single source of truth.
  - [ ] Entering a Book title or Author name manually automatically calls `/api/v1/lookup/book-cover` or `/api/v1/lookup/author-photo` and previews either the fetched Open Library image or the corresponding Book/Author Ghost SVG.
  - [ ] Failed cover or author photos swap seamlessly to their respective Ghost SVG with working Refresh / Replace URL controls.
- **Time Estimate:** 15 min
- **Dependencies:** Task 6E, Task 7, Task 8, Task 9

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
  - [ ] `tests/integration/html-build.test.js` verifies all v4.0 checklist items (no literal `'<!DOCTYPE html>'` inside `<script>`, no inline `onclick=`/`onerror=`, zero external JS/CSS/font CDNs, valid `APP_META` + 12-author & 120-book `APP_DATA`, 5-star yellow SVG markup, balanced syntax).
  - [ ] `npm run test:coverage` passes 100% green with >= 80% coverage across statements, branches, functions, and lines.
  - [ ] `README.md` documents how to open `dist/globerbooks.html`, use `DEMO`/`TEST` profiles, Export/Import JSON, and run tests.
- **Time Estimate:** 15 min
- **Dependencies:** Task 1 through Task 11
