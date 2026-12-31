# Project Constitution: GloberBooks

## 1. Mission & Governance Mandate

- **Project Name:** GloberBooks — Personal Reading List Tracker
- **Methodology:** Strict Spec-Driven Development (SDD) with Human-in-the-Loop (HITL) governance.
- **Authoritative Hierarchy:** `constitution.md` (immutable laws) -> `spec.md` (product intent & contracts) -> `plan.md` (technical blueprint) -> `tasks.md` (atomic work units) -> source code, tests & built HTML artifact (derivative artifacts).
- **Reference Standards:** Governed by the course SDD workflow (`docs/7 Practical Exercise Spec Driven Development Workflow.pdf`), the self-contained interactive HTML frontend standard (`docs/prompt_maestro_para_apps_html_interactivas_autocontenidas_v4_0.md`), and the 5-star inline yellow rating reference (`docs/catalogo_de_libros_rating_5_estrellas_amarillas.html`).
- **Language Mandate:** All project artifacts (`constitution.md`, `spec.md`, `plan.md`, `tasks.md`, `progress.md`, `drift-exercise.md`), source code, comments, tests, UI text, and error messages MUST be written strictly in **English**. Starter catalog book titles sourced from Open Library MUST prefer English titles; if a work has no English edition/title on Open Library, its original Spanish title MUST be used.
- **Human Role:** The human developer acts as **Architect, Validator, and Final Oracle**. No phase advances and no task is committed without explicit human approval.

---

## 2. Tech Stack & Tooling

- **Runtime Architecture (100% Browser-Only — Zero Server):**
  - The deliverable application is a **single, 100% self-contained HTML file** (`dist/globerbooks.html`) built with **Plain HTML5 + CSS3 + Vanilla JavaScript**.
  - **Zero runtime server:** No Express, no Node.js runtime server, no SQLite/WASM binaries, and zero external JS/CSS/font CDNs. The user opens `dist/globerbooks.html` directly in any modern browser.
  - **Internet Connectivity:** Used for displaying validated remote `https://` book cover images (`cover_url`) and author photos (`photo_url`), plus read-only Open Library public API lookups (`https://openlibrary.org/search.json`, `https://openlibrary.org/search/authors.json`, and `https://covers.openlibrary.org/...`) when manually entering a Book title or Author name. Every remote image or lookup MUST gracefully fall back to a dedicated local inline Ghost SVG (Book Ghost Cover SVG or Author Ghost Avatar SVG) if missing, offline, or unreachable.
- **Simulated NoSQL JSON Document Store (`JsonDocumentStore`):**
  - Lightweight in-browser document store modeling a JSON NoSQL database with two separate collections (`{ schemaVersion, updatedAt, collections: { books: [...], authors: [...] } }`) supporting document operations (`findAll`, `findById`, `findOne`, `insertOne`, `updateOne`, `deleteOne`, `exportSnapshot`, `replaceAll`) across both collections.
  - **Browser Session Persistence:** Stored in `localStorage` wrapped in `try/catch` with transparent in-memory fallback (per v4.0 self-contained HTML guide).
  - **Starter Catalog Seed (Open Library Sourced):** Embedded inside `APP_DATA` containing `120` curated books across `12` authors (`70` Science Fiction + `50` Argentine Literature, preferring English titles and falling back to original Spanish titles when no English edition exists on Open Library) plus `12` Author documents with Open Library keys and `photo_url` links, preloaded on first launch and reloadable/importable as JSON.
  - **Session Portability:** Explicit **Export JSON** and **Import JSON** controls allow full database backup and restoration (both `books` and `authors`) between sessions.
- **Frontend Standard (Master Guide v4.0 + 5-Star Yellow Inline Rating):**
  - Single Source of Truth via `APP_META` and `APP_DATA` with zero data duplication.
  - Both **Card View** and **List View** for books (displaying cover image from `cover_url`, author avatar from `authors.photo_url`, and interactive **5-star yellow inline SVG rating** `#f5c518` with progressive hover `Rate N/5` and `×` clear pill on completed books, disabled with tooltip on non-completed books per `BR-002`), plus a dedicated **Authors** management view displaying each author's photo with Ghost Avatar fallback.
  - Automatic Open Library image lookup when manually entering a Book title or Author name, with live preview and dedicated Ghost SVG fallback (Book Ghost Cover SVG / Author Ghost Avatar SVG).
  - Sticky compact header with version badge + tooltip (`DD/MM/YYYY HH:mm`), **Download HTML** (with mandatory DOM sanitization), **Export JSON**, **Import JSON**, **Print / Export PDF**, **Light/Dark theme toggle**, and **Popover `ON / OFF` pill toggle switch**.
  - Simultaneous **Dual Pop-up System & Universal Floating Windows**: dynamic solarized **Popover** with Spotlight effect (hover/focus) + **ALL interactive Pop-ups and form/dialog windows** (Book Details, Add/Edit Book, Add/Edit Author, Confirm, Fallback) MUST be **draggable** (header grab handle with viewport clamping) and **resizable** (bottom-right `nwse-resize` handle).
  - Interactive `@media print` A4 PDF layout with cover header, interactive index, full annex, and internal `#id` links with back-links.
- **Development & Test Tooling (Dev-Time Only — Never Required at Runtime):**
  - **Node.js v22+ (ESM)** used exclusively during development for running the automated SDD Test Gate (**Vitest** + `@vitest/coverage-v8`) and assembling the modular `src/` files into `dist/globerbooks.html` via a zero-dependency script (`scripts/build-html.js`).

---

## 3. Project Structure

```text
AIF SSD Course/
├── constitution.md        # Immutable architectural laws (this file)
├── spec.md                # Authoritative product specification & virtual API contract
├── plan.md                # Technical architecture blueprint
├── tasks.md               # Atomic vertical-slice implementation tasks
├── progress.md            # Phase 4 execution & audit log
├── drift-exercise.md      # Phase 5 drift simulation & self-healing log
├── docs/                  # Read-only course & HTML v4.0 reference docs (never modify)
├── src/
│   ├── errors/            # Typed domain & virtual HTTP error classes
│   ├── validators/        # Book, author, rating, URL & JSON snapshot validators
│   ├── repositories/      # JsonDocumentStore (books + authors) & storage adapters
│   ├── services/          # BookService, AuthorService, DatabaseService & OpenLibraryLookupService
│   ├── controllers/       # BookController, AuthorController, DatabaseController & VirtualRouter (/api/v1/*)
│   ├── data/              # APP_META, 12-author seed & 120-book Open Library seed
│   └── ui/                # Self-contained CSS, HTML template, 5-star & dual Ghost SVG UI modules
├── scripts/
│   └── build-html.js      # Zero-dependency deterministic single-file HTML assembler
├── dist/
│   └── globerbooks.html   # Final 100% browser-only self-contained deliverable
└── tests/
    ├── unit/              # Unit tests (validators, store, service, controller, UI helpers)
    └── integration/       # End-to-end virtual /api/v1/* contract & built HTML v4.0 tests
```

---

## 4. Executable Commands (Dev & Verification Only)

- `npm test` — Run all unit and integration tests once (`vitest run`).
- `npm run test:coverage` — Run tests and enforce >=80% coverage thresholds (`vitest run --coverage`).
- `npm run build` — Assemble `dist/globerbooks.html` from `src/` modules (`node scripts/build-html.js`).

*(No server startup command is required to run the app: open `dist/globerbooks.html` directly in any browser.)*

---

## 5. Architecture Principles

- **Layered In-Browser Architecture:** Strict unidirectional flow `UI View -> Virtual REST Router / Controllers (/api/v1/*) -> Services -> Repositories (JsonDocumentStore)`. UI MUST invoke business operations through the Virtual Router/Controller layer; Controllers MUST NOT manipulate storage directly; Repositories MUST NOT enforce domain business rules.
- **Dependency Injection:** Inject storage adapters into `JsonDocumentStore`, repositories into `BookService` / `AuthorService` / `DatabaseService`, `fetchImpl` into `OpenLibraryLookupService`, and services into controllers / `VirtualRouter` via constructors/factories for deterministic offline unit testing.
- **Single Responsibility Principle (SRP):** Every module, class, and function has one clear responsibility.
- **Single Source of Truth (v4.0):** `APP_META` and `APP_DATA` (plus the active `JsonDocumentStore` snapshot) are the sole data sources for Card View, List View, search/filters, Popover, Pop-up, Export JSON, Download HTML, and Print Annex — zero duplicated content between HTML and JS.

---

## 6. Operational Boundaries (Three-Tier System)

### ALWAYS DO (Mandates)

- Write unit tests for all business logic before finalizing any task.
- Follow RESTful virtual API naming conventions with the `/api/v1/` prefix for all controller routes (`GET`, `POST`, `PUT`, `DELETE`).
- Use explicit error handling and return standard HTTP-style status codes (`200`, `201`, `400`, `404`, `409`, `500`) and the exact JSON error envelope defined in Section 8.
- Add JSDoc comments for all public interfaces (exported classes, functions, services, and route handlers).
- Use `async/await` (never legacy error-first callbacks) for all asynchronous operations.
- Validate all user inputs at both virtual API and UI boundaries, including `cover_url` URLs and JSON imports.
- Keep `dist/globerbooks.html` strictly compliant with `docs/prompt_maestro_para_apps_html_interactivas_autocontenidas_v4_0.md` (sanitized HTML export, no literal `'<!DOCTYPE html>'` in `<script>`, event delegation via `data-*`, safe `try/catch` storage, `escHtml` escaping, dual Popover + draggable/resizable Pop-up, `@media print` interactive PDF).
- Write all documentation, code, comments, tests, and UI copy strictly in English (starter catalog titles sourced from Open Library prefer English and allow original Spanish titles only when no English edition exists).
- Run `npm test` and confirm 100% green output before marking a task ready for human audit.

### ASK FIRST (Human Approval Gates)

- Before adding any new third-party dependency or dev npm package (runtime MUST always remain zero-dependency).
- Before modifying the NoSQL JSON document schema or the 120-book starter catalog structure.
- Before adding new domain entities or JSON collections.
- Before changing architectural patterns, layering, or storage adapters.
- Before amending `constitution.md` or `spec.md` after human approval.

### NEVER DO (Hard Stops)

- Never introduce a runtime backend server (no Express, no required local daemon) or SQLite/WASM binaries.
- Never hardcode secrets, API keys, tokens, or sensitive credentials in code or data.
- Never skip writing tests for business logic, and never weaken or delete a failing test without explicit human approval.
- Never use `SELECT *` in production code, and never overwrite the NoSQL JSON store on import without full schema validation and rollback safety.
- Never store passwords in plain text (authentication is out of scope; zero credentials stored).
- Never add features, routes, or fields not explicitly specified in `spec.md`.
- Never edit `node_modules/` or the read-only reference files in `docs/`.
- Never add external JS/CSS/font CDN links to `dist/globerbooks.html` (remote HTTPS requests are permitted exclusively for book `cover_url` images, author `photo_url` images, and read-only Open Library public lookup APIs).
- Never use inline `onclick="..."` or `onerror="..."` handlers in dynamically generated HTML, and never put literal `'<!DOCTYPE html>'` inside a `<script>` block.

---

## 7. Code Style & Git Workflow

- **Naming Conventions:**
  - `camelCase` for variables and functions; `PascalCase` for classes and error types; `kebab-case` for source and test file names (e.g., `book-service.js`, `book-service.test.js`).
  - API JSON payload field names defined in `spec.md` (e.g., `date_added`, `date_completed`, `cover_url`) take precedence over general variable casing.
- **Size Limits:**
  - Maximum function length: **50 lines**.
  - Maximum file length: **300 lines** for all modular `src/`, `scripts/`, and `tests/` files.
  - **Explicit Exemptions:** `src/data/seed-books.js` (120-book static catalog dataset) and the assembled build output `dist/globerbooks.html` are exempt from the 300-line file limit, while all internal JS functions MUST still stay <= 50 lines.
- **Identifiers:** Descriptive variable names with a minimum of **3 characters** (explicit exceptions: `id` as required by the API contract).
- **Git Workflow:** Commit after each human-accepted task using the exact format:
  `[Task-N] <Short Task Description> - ACCEPTED`

---

## 8. Error Handling Standards

All Virtual REST API error responses MUST follow this exact JSON envelope:

```json
{
  "error": "Human-readable message",
  "code": "ERROR_CODE",
  "timestamp": "2026-12-30T00:00:00.000Z"
}
```

For `400` validation errors involving multiple fields, an optional `details` array (`[{ "field": "title", "message": "..." }]`) MAY be included alongside the three required fields.

### Standard Status Codes

- `200` — Success with data (or successful update/import).
- `201` — Resource created.
- `400` — Validation errors (return field-specific messages and domain error codes such as `INVALID_STATUS`, `INVALID_STATUS_TRANSITION`, `INVALID_RATING`, `RATING_NOT_ALLOWED`, `INVALID_COVER_URL`, `INVALID_PHOTO_URL`, `STORAGE_LIMIT_EXCEEDED`, `VALIDATION_ERROR`, `INVALID_JSON_IMPORT`).
- `404` — Resource not found (`BOOK_NOT_FOUND`, `AUTHOR_NOT_FOUND`, `ROUTE_NOT_FOUND`).
- `409` — Conflict, such as duplicate book detected without override (`DUPLICATE_BOOK`), duplicate author (`DUPLICATE_AUTHOR`), author still referenced by books (`AUTHOR_HAS_BOOKS`), or destructive status reset requiring confirmation (`CONFIRMATION_REQUIRED`).
- `500` — Unexpected internal error (`INTERNAL_ERROR`; never expose raw stack traces in UI or error responses).

---

## 9. Security & Data Integrity Standards

- **XSS Prevention:** Always escape dynamic strings (`escHtml`) or use `textContent` / safe DOM APIs when rendering book fields, errors, Popovers, Pop-ups, Print Annex entries, or imported JSON data.
- **Image URL Validation (`cover_url` & `photo_url`):** Both `cover_url` (books) and `photo_url` (authors) MUST be `null`/empty or a valid `https://` URL (max 2048 chars). Explicitly reject insecure or dangerous schemes (`http:`, `javascript:`, `data:`, `vbscript:`, `file:`). Render remote `<img>` tags with `referrerpolicy="no-referrer"` and `loading="lazy"`, falling back cleanly via delegated error handling to a dedicated local inline Ghost SVG (Book Ghost Cover SVG or Author Ghost Avatar SVG) if loading fails.
- **Open Library Lookup Safety:** Read-only `fetch` requests to `https://openlibrary.org/` MUST use explicit timeouts, treat network errors/non-200 responses as graceful non-fatal misses (falling back to the matching Ghost SVG), and validate any returned image URL through the HTTPS-only validator before storing or rendering.
- **JSON Import Safety:** Enforce strict JSON parsing, max payload size (10 MB), explicit field whitelisting per book and author document, full record validation, and rejection of prototype-pollution keys (`__proto__`, `constructor`, `prototype`). Failed imports MUST leave the current store completely unchanged (atomic swap).
- **Safe Browser Storage:** Wrap all `localStorage` reads/writes in `try/catch` with automatic fallback to in-memory storage so sandboxed iframes or disabled storage never crash the app.

---

## 10. Testing Requirements

- **Coverage Threshold:** Minimum **80% code coverage** across statements, branches, functions, and lines (enforced via `vitest.config.js`).
- **Test File Naming:** `[filename].test.js` placed under `tests/unit/` or `tests/integration/`.
- **Structure:** All tests MUST follow the **AAA pattern** (`// Arrange`, `// Act`, `// Assert`).
- **Scope:**
  - **Unit Tests:** Validators (`book-validator`, `author-validator`, URL validation, JSON import), `JsonDocumentStore` (`books` + `authors` with mocked storage adapter & fallback), `BookService`, `AuthorService`, `DatabaseService`, `OpenLibraryLookupService` (with mocked `fetchImpl` — zero live network calls in tests), controllers / `VirtualRouter`, and UI pure helpers (sanitization, `escHtml`, filtering, sorting, dual Ghost SVGs, 5-star rating rendering).
  - **Integration Tests:** Full `/api/v1/*` virtual router flows (books CRUD, authors CRUD, lookup endpoints with mocked fetch, duplicate conflict + override, rating rules, JSON export/import round-trip) AND automated v4.0 integrity checks on the built `dist/globerbooks.html` (no literal `'<!DOCTYPE html>'` in `<script>`, no inline `onclick=`/`onerror=`, valid `APP_META`, 12-author & 120-book `APP_DATA`, 5-star yellow SVG markup, balanced braces, zero external JS/CSS/font CDNs).
- **Oracle Integrity:** Tests MUST assert requirements from `spec.md` (including negative/error paths, status codes, error codes, and edge cases) — never weak assertions that merely mirror broken implementation output.

---

## 11. Virtual API Standards

- All virtual API routes MUST be prefixed with `/api/v1/`.
- Follow RESTful conventions (`GET`, `POST`, `PUT`, `DELETE`) returning `{ status, body }` envelopes matching standard REST contracts.
- Validate all payloads identically whether invoked from the UI or from automated integration tests.
