# GloberBooks Architectural Plan

## 1. Architecture Overview

GloberBooks is a **100% browser-only, single-file self-contained HTML application** (`dist/globerbooks.html`) authored as modular ES modules under `src/` so every layer complies with the Constitution's size limits (<= 300 lines/file, <= 50 lines/function) and automated **Test Gate** (>= 80% Vitest coverage). At build time, a zero-dependency Node script (`scripts/build-html.js`) deterministically assembles the verified `src/` modules, `APP_META`, and the 120-book `APP_DATA` seed into `dist/globerbooks.html`. At runtime, **zero backend server, zero Express daemon, and zero external JS/CSS/font CDNs** are needed.

### High-Level Architecture Diagram

```mermaid
flowchart TD
    User["User Browser (Online for HTTPS Covers)"] --> UI["UI Layer (Card/List Views, Dual Pop-ups, Print PDF)"]
    UI --> |"Events (data-* delegation)"| Router["VirtualRouter (/api/v1/*)"]
    Router --> BookCtrl["BookController"]
    Router --> DbCtrl["DatabaseController"]
    BookCtrl --> BookSvc["BookService (Business Rules)"]
    DbCtrl --> DbSvc["DatabaseService (Export/Import/Reset)"]
    BookSvc --> Validators["Validators (Book, Status, Rating, Cover URL, Slug ID)"]
    DbSvc --> SnapVal["SnapshotValidator (Schema & Prototype-Pollution Guard)"]
    BookSvc --> Store["JsonDocumentStore (Simulated NoSQL JSON Repo)"]
    DbSvc --> Store
    Store --> Adapter["SafeStorageAdapter (localStorage try/catch + Memory Fallback)"]
    Seed["APP_DATA (120-Book English Seed)"] --> Store
    Meta["APP_META (Version, Changelog, Title)"] --> UI
```

### Layered Structure Explanation

1. **UI Layer (`src/ui/`):** Renders Card View, List View, sticky Header, filters/search, modals, Ghost Cover + Refresh controls, simultaneous Solarized Spotlight Popover + Draggable/Resizable Pop-up, sanitized HTML export, and interactive `@media print` A4 Annex. Reads exclusively from `APP_META`, `APP_DATA`, and responses from `VirtualRouter`.
2. **Virtual API / Controller Layer (`src/controllers/`):** `VirtualRouter` dispatches `/api/v1/*` requests (`GET`, `POST`, `PUT`, `DELETE`) to `BookController` and `DatabaseController`, translating inputs into `{ status, body }` REST envelopes (`200`, `201`, `400`, `404`, `409`, `500`) and catching typed `AppError` exceptions into the constitutional JSON error format.
3. **Service Layer (`src/services/`):** `BookService` and `DatabaseService` enforce all domain business rules (`BR-001`–`BR-004`), deterministic slug ID generation, status state machine (`completed -> reading` forbidden, `completed -> unread` requires `confirm: true`), rating integrity, duplicate detection, 250-book MVP capacity (`MAX_BOOKS`), and append-only JSON import collision skipping.
4. **Validation & Error Layer (`src/validators/`, `src/errors/`):** Pure, side-effect-free validation functions and typed `AppError` subclasses (`ValidationError`, `NotFoundError`, `ConflictError`).
5. **Data Access Layer (`src/repositories/`):** `JsonDocumentStore` implements a lightweight NoSQL JSON document repository (`findAll`, `findById`, `findOne`, `insertOne`, `updateOne`, `deleteOne`, `exportSnapshot`, `replaceAll`) isolated per generic profile (`DEMO` / `TEST`) over an injected `SafeStorageAdapter`.

### Rationale for Architectural Choices

- **Modular `src/` + Zero-Dependency Single-File Assembler:** Keeps source files clean, readable, and directly unit-testable in Vitest while delivering the exact single-file self-contained `.html` required by Master HTML Guide v4.0.
- **In-Browser `VirtualRouter`:** Preserves strict PDF 7 layered architecture, `/api/v1/*` contracts, and Phase 5 Drift exercise fidelity (`PUT /api/v1/books/:id/author-bio`) with zero runtime Express server.
- **Repository Interface Abstraction (`JsonDocumentStore`):** Isolates browser `localStorage` details behind a clean document-store contract so post-MVP migration beyond 250 books to an external database requires swapping only the repository adapter.

---

## 2. Technology Stack Justification

| Layer | Technology | Alignment with `constitution.md` | Human Approval Status |
| :--- | :--- | :--- | :--- |
| **Runtime Frontend** | Plain HTML5 + CSS3 + Vanilla JS | Zero runtime dependencies, zero CDNs, v4.0 self-contained HTML | Approved (Phase 1) |
| **Runtime Persistence** | Browser `localStorage` + In-Memory Fallback | Simulated NoSQL JSON Document Store per profile (`DEMO`/`TEST`), wrapped in `try/catch` | Approved (Phase 1) |
| **Runtime Cover Art** | Remote `https://` `cover_url` + Inline SVG Ghost Cover | Connected browser covers with `referrerpolicy="no-referrer"`, `loading="lazy"`, Ghost Cover fallback | Approved (Phases 1–2) |
| **Dev Build Assembler** | Node.js v22 built-in `fs`/`path` (`scripts/build-html.js`) | Zero npm build deps; deterministic single-file output | Approved (Phase 1) |
| **Dev Test Runner** | `vitest` (`^3.2.4` — devDependency only) | Mandated in Section 2 & 10 for AAA unit/integration tests | **FLAGGED FOR APPROVAL (`ASK FIRST`)** |
| **Dev Coverage Engine** | `@vitest/coverage-v8` (`^3.2.4` — devDependency only) | Mandated in Section 10 to enforce >= 80% coverage thresholds | **FLAGGED FOR APPROVAL (`ASK FIRST`)** |

> **ASK FIRST Gate Notice:** Per `constitution.md` Section 6, `vitest` and `@vitest/coverage-v8` are the **only** two packages to install (strictly `devDependencies`, zero runtime packages). Human Architect approval is required before Task 1 runs `npm install`.

---

## 3. Folder Structure

```text
AIF SSD Course/
├── constitution.md                 # Locked Project Constitution (Phase 1)
├── spec.md                         # Locked Product Specification (Phase 2)
├── plan.md                         # Architectural Plan (this file, Phase 3)
├── tasks.md                        # Atomic Task Breakdown (Phase 3)
├── progress.md                     # Execution & Semantic Audit Log (Phase 4)
├── drift-exercise.md               # Drift Simulation & Recovery Log (Phase 5)
├── package.json                    # ESM metadata, dev scripts, devDependencies only
├── vitest.config.js                # Test runner & >= 80% v8 coverage thresholds
├── README.md                       # Project overview, usage & SDD guide
├── docs/                           # Read-only course & v4.0 reference docs
├── src/
│   ├── errors/
│   │   └── app-error.js            # AppError, ValidationError, NotFoundError, ConflictError
│   ├── validators/
│   │   ├── book-validator.js       # Field rules, status/rating/https cover_url, slugify ID
│   │   └── snapshot-validator.js   # JSON import parsing, size, whitelist & __proto__ guard
│   ├── repositories/
│   │   ├── storage-adapter.js      # Safe localStorage wrapper with try/catch memory fallback
│   │   └── json-document-store.js  # NoSQL JSON document store per profile (DEMO / TEST)
│   ├── services/
│   │   ├── book-service.js         # CRUD, duplicate detection, status state machine, ratings
│   │   └── database-service.js     # Export, append-only Import (skip collisions), Reset/Seed
│   ├── controllers/
│   │   ├── book-controller.js      # Translates /api/v1/books* calls to BookService
│   │   ├── database-controller.js  # Translates /api/v1/database/* calls to DatabaseService
│   │   └── virtual-router.js       # Pattern router (/api/v1/*) + error envelope middleware
│   ├── data/
│   │   ├── app-meta.js             # APP_META (projectSlug, title, version, generatedAt, changelog)
│   │   └── seed-books.js           # 120 curated English books (70 SF + 50 Argentine Lit)
│   └── ui/
│       ├── ui-helpers.js           # escHtml, filtering, sorting, DOM sanitization helpers
│       ├── ghost-cover.js          # Inline SVG Ghost Cover generator & broken-cover handler
│       ├── styles.css              # Tactile v4.0 light/dark CSS variables, Grid/List, Popups
│       ├── print.css               # @media print A4 layout, index, annex & break hygiene
│       ├── template.html           # Semantic HTML shell (sticky header, controls, containers)
│       ├── book-views.js           # Card View, List View, filter/search & stats renderer
│       ├── app-controller.js       # Event delegation (data-*), CRUD modals, profile switcher
│       ├── dual-popup.js           # Solarized Spotlight Popover + Draggable/Resizable Pop-up
│       └── export-print.js         # Download clean HTML, Export/Import JSON, Print Annex builder
├── scripts/
│   └── build-html.js               # Deterministic assembler -> dist/globerbooks.html
├── dist/
│   └── globerbooks.html            # Final 100% browser-only single-file deliverable
└── tests/
    ├── unit/
    │   ├── app-error.test.js
    │   ├── book-validator.test.js
    │   ├── snapshot-validator.test.js
    │   ├── json-document-store.test.js
    │   ├── book-service.test.js
    │   ├── database-service.test.js
    │   ├── seed-books.test.js
    │   └── ui-helpers.test.js
    └── integration/
        ├── virtual-api.test.js     # Full /api/v1/* contract tests
        └── html-build.test.js      # Automated v4.0 single-file integrity verification
```

### Naming Conventions Applied
- Files: `kebab-case` (`book-service.js`, `book-service.test.js`).
- Classes & Errors: `PascalCase` (`BookService`, `JsonDocumentStore`, `ConflictError`).
- Functions & Variables: `camelCase` (`normalizeBookKey`, `validateCoverUrl`).
- JSON Document / API Fields: exact `spec.md` contract keys (`id`, `title`, `author`, `genre`, `status`, `rating`, `cover_url`, `date_added`, `date_completed`).

---

## 4. Data Models

### Book Document Structure

| Field | Type | Constraints / Rules |
| :--- | :--- | :--- |
| `id` | `string` | Immutable deterministic slug: `slugify(author) + "--" + slugify(title)` (appends `"-2"`, `"-3"` only on `force: true` duplicate override) |
| `title` | `string` | Required, trimmed, `1..500` chars |
| `author` | `string` | Required, trimmed, `1..200` chars |
| `status` | `enum` | `"unread"` \| `"reading"` \| `"completed"` (default `"unread"`) |
| `rating` | `number \| null` | Integer `1..5` or `null`; non-null ONLY permitted when `status === "completed"` |
| `cover_url` | `string \| null` | Valid `https://` URL (`<= 2048` chars) or `null`; rejects `http:`, `javascript:`, `data:`, `file:`, `vbscript:` |
| `genre` | `string \| null` | Optional, trimmed, `<= 100` chars |
| `date_added` | `string` | System-generated ISO-8601 UTC timestamp |
| `date_completed` | `string \| null` | ISO-8601 UTC timestamp set on transition to `"completed"`; cleared to `null` on confirmed `"completed" -> "unread"` |

### Simulated NoSQL JSON Store Schema (`localStorage`)

- **Storage Keys:**
  - `globerbooks_db_DEMO` (default generic profile)
  - `globerbooks_db_TEST` (secondary generic profile)
  - `globerbooks_prefs` (`{ theme: "light" | "dark", popoverEnabled: boolean, viewMode: "card" | "list", activeProfile: "DEMO" | "TEST" }`)
- **Collection Envelope:**
  ```json
  {
    "schemaVersion": "1.0",
    "profile": "DEMO",
    "updatedAt": "2026-12-30T00:00:00.000Z",
    "maxBooks": 250,
    "collections": {
      "books": []
    }
  }
  ```

### State Machine (`BR-001` & `DEC-005`)

```mermaid
stateDiagram-v2
    [*] --> unread
    unread --> reading
    unread --> completed : sets date_completed
    reading --> unread
    reading --> completed : sets date_completed
    completed --> completed : idempotent (keeps rating & date_completed)
    completed --> unread : requires confirm=true (clears rating & date_completed)
```
*(Transition `completed --> reading` is explicitly forbidden -> `400 INVALID_STATUS_TRANSITION`.)*

---

## 5. Virtual API Implementation Plan

All routes execute via `await router.dispatch({ method, path, query, body })` returning `{ status, body }`.

| Method | Endpoint | Success | Error Codes | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/books` | `200` `{ books, total, maxBooks, profile }` | `400 INVALID_STATUS` | Sorted by `date_added` desc; filters by `status`, `genre`, `search` |
| `POST` | `/api/v1/books` | `201` `{ id, book, message }` | `400 VALIDATION_ERROR`, `INVALID_STATUS`, `INVALID_COVER_URL`, `STORAGE_LIMIT_EXCEEDED`; `409 DUPLICATE_BOOK` | Enforces 250-book cap, duplicate check unless `force: true`, deterministic slug ID |
| `PUT` | `/api/v1/books/:id` | `200` `{ book, message }` | `400 VALIDATION_ERROR`, `INVALID_COVER_URL`; `404 BOOK_NOT_FOUND` | Edits `title`, `author`, `genre`, `cover_url`; `id` remains immutable |
| `PUT` | `/api/v1/books/:id/status` | `200` `{ book, message }` | `400 INVALID_STATUS`, `INVALID_STATUS_TRANSITION`; `409 CONFIRMATION_REQUIRED`; `404 BOOK_NOT_FOUND` | Enforces `BR-001` state machine |
| `PUT` | `/api/v1/books/:id/rating` | `200` `{ book, message }` | `400 INVALID_RATING`, `RATING_NOT_ALLOWED`; `404 BOOK_NOT_FOUND` | Enforces `BR-002` (integers 1–5 or `null`, only when `completed`) |
| `DELETE` | `/api/v1/books/:id` | `200` `{ id, message }` | `404 BOOK_NOT_FOUND` | Removes book document from active profile |
| `GET` | `/api/v1/database/export` | `200` Snapshot JSON | `500 INTERNAL_ERROR` | Returns full NoSQL JSON snapshot with `exportedAt` |
| `POST` | `/api/v1/database/import` | `200` `{ importedCount, skippedCount, total, message }` | `400 INVALID_JSON_IMPORT`, `STORAGE_LIMIT_EXCEEDED` | Strict validation, prototype-pollution guard, append-only new books, skip colliding `id` or `(title+author)` |
| `POST` | `/api/v1/database/reset` | `200` `{ profile, total, message }` | `400 VALIDATION_ERROR` | `mode: "clear"` wipes profile to 0 books; `mode: "seed"` restores 120-book catalog |

### Error Handling Approach
- Every validation/domain failure throws a typed `AppError(message, code, status, details?)`.
- `VirtualRouter` catches `AppError` instances and formats:
  `{ error, code, timestamp: new Date().toISOString(), ...(details ? { details } : {}) }`.
- Unexpected exceptions map to `500` `{ error: "An unexpected internal error occurred", code: "INTERNAL_ERROR", timestamp }` without leaking stack traces.

---

## 6. Testing Strategy

- **Framework:** Vitest (`vitest run --coverage` with `@vitest/coverage-v8`), enforcing `>= 80%` across statements, branches, functions, and lines in `vitest.config.js`.
- **Unit Tests (`tests/unit/` — AAA Pattern):**
  - `app-error.test.js`: Error envelope serialization & HTTP status mapping.
  - `book-validator.test.js`: Title/author bounds, status enum, integer rating 1–5, `https://`-only `cover_url` (rejecting `http:`, `javascript:`, `data:`), deterministic slug ID generation & diacritic normalization.
  - `snapshot-validator.test.js`: Malformed JSON, 10 MB limit, missing `collections.books`, `__proto__`/`constructor` rejection, field whitelisting.
  - `json-document-store.test.js`: Mocked `StorageAdapter` CRUD, `localStorage` SecurityError fallback to in-memory, profile isolation (`DEMO` vs `TEST`).
  - `book-service.test.js`: Add/List/Edit/Delete, 250-book cap, duplicate 409 + `force: true` `-2` suffix, all status transitions (`completed -> reading` blocked, `completed -> unread` confirm gate, `completed -> completed` idempotent), rating enforcement.
  - `database-service.test.js`: Export snapshot format, append-only import skipping ID & `(title+author)` collisions, atomic no-mutation on invalid import, reset `clear` vs `seed`.
  - `seed-books.test.js`: Verifies exact 120 count (10 books × 12 required authors, including Asimov Foundation/Robots & Poul Anderson *Guardians of Time*), unique IDs, all `https://` cover URLs, all valid per `book-validator`.
  - `ui-helpers.test.js`: `escHtml` XSS neutralization, search/status/genre filtering, sort order, Ghost Cover SVG output, HTML export DOM sanitization rules.
- **Integration Tests (`tests/integration/`):**
  - `virtual-api.test.js`: End-to-end `/api/v1/*` flows across Router -> Controllers -> Services -> JsonDocumentStore (including Integration Checkpoints 1 & 2 from PDF 7).
  - `html-build.test.js`: Runs the assembler and asserts all v4.0 Master Guide verification checks on `dist/globerbooks.html` (no literal `'<!DOCTYPE html>'` inside `<script>`, no inline `onclick=`/`onerror=`, zero external JS/CSS/font CDNs, valid `APP_META` & 120-book `APP_DATA`, print `@media print` & annex hooks present, Popover switch + Pop-up markup present).
- **Test Data Approach:** Deterministic factory helpers using fresh in-memory `StorageAdapter` instances per test (`beforeEach`) so tests never touch real browser state or share mutable fixtures.

---

## 7. Assumptions Made (Flagged for Human Architect Validation)

1. **Starter Catalog Cover URLs:** Open Library ISBN/OLID HTTPS cover URLs (`https://covers.openlibrary.org/b/isbn/<isbn>-M.jpg?default=false`) will be used for the 120 starter books; `?default=false` ensures missing Open Library covers return HTTP 404 cleanly so our **Ghost Cover + Refresh/Replace Cover** UX triggers reliably instead of showing a silent 1×1 transparent pixel.
2. **Slug Normalization for Accented Names:** Authors such as *Julio Cortázar* and *Juan José Saer* will normalize diacritics when generating slug IDs (e.g., `julio-cortazar--hopscotch`), while display names remain clean English typography.
3. **Editing Title/Author on Existing Book (`PUT /api/v1/books/:id`):** Preserves the original `id` (immutable) and rejects edits that would collide with another existing book's normalized `(title + author)` with `409 DUPLICATE_BOOK`.
4. **Refresh Cover Behavior:** Clicking **Refresh Cover** on a Ghost Cover first retries the book's `cover_url` with a cache-busting query parameter (`?_cb=<timestamp>`); if it still fails (or if the user wants another source), the Book Pop-up provides an inline **Replace Cover URL** form (calling `PUT /api/v1/books/:id`) plus an external search link (e.g., Open Library search in a new tab) to locate an alternate HTTPS cover URL.
5. **Dev Dependencies Only:** Installing `vitest` and `@vitest/coverage-v8` as `devDependencies` (zero runtime dependencies) is required to run `npm test` and `npm run test:coverage`.
