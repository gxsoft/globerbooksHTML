# GloberBooks Product Specification

## 1. Overview

- **Problem Statement:** Readers need a fast, portable, self-contained personal reading list tracker to organize books they want to read, are currently reading, and have completed—complete with cover art, ratings, filtering, and portable JSON backups—without requiring a backend server or cloud account.
- **Target Users:** Individual readers managing personal reading libraries directly in their browser (starting from a curated 120-book & 12-author Science Fiction and Argentine Literature catalog sourced from Open Library, up to an MVP cap of 250 books).
- **Success Metrics:**
  - User can add a new book or author in under 10 seconds with automatic Open Library cover/photo lookup and dedicated Ghost SVG fallbacks.
  - User can browse their full library (120 starter books, 12 starter authors, up to 250 MVP cap) immediately in both Card View and List View with book covers, author photos, and inline 5-star yellow ratings.
  - Zero data loss across browser sessions (profile-scoped browser `localStorage` persistence for `DEMO` / `TEST` + explicit JSON Export/Import).
  - 100% of business rules enforced identically in automated tests and interactive browser usage.

---

## 2. User Stories

### US-001: Add Book

**As a** reader
**I want** to add a book with title, author, optional status, optional genre, and optional cover URL
**So that** I can grow and track my personal reading list within the 250-book MVP capacity

**Acceptance Criteria:**
- Title is required (trimmed, 1–500 characters).
- Author is required (trimmed, 1–200 characters).
- Status is optional, defaults to `"unread"`.
- Valid statuses: `"unread"`, `"reading"`, `"completed"`.
- `cover_url` is optional (nullable); if provided, must be a valid `https://` URL (max 2048 chars).
- `genre` is optional (nullable, trimmed, max 100 chars).
- System assigns a deterministic slug `id` generated from `author + title` (e.g., `isaac-asimov--foundation`; appending `-2`, `-3`, etc. if added via `force: true` duplicate override), links `author_id` (auto-creating the author in the `authors` collection if not yet present), and sets an ISO-8601 `date_added` timestamp.
- When entering a book title/author manually in the UI, the app automatically queries Open Library (`https://openlibrary.org/search.json`) to find and preview the book cover (`cover_url`); if no cover is found or loading fails, it displays the dedicated **Book Ghost Cover SVG**.
- If initial status is `"completed"`, system automatically sets `date_completed` to the creation timestamp.
- If the library already contains `250` books (`MAX_BOOKS`), adding a new book is rejected with status `400` (`STORAGE_LIMIT_EXCEEDED`).

### US-002: List, Browse & Filter Books (Card View & List View)

**As a** reader
**I want** to view all my books in either Card View or List View with covers, filtering, and instant search
**So that** I can review my reading progress and locate books quickly

**Acceptance Criteria:**
- Displays all books (up to 250 MVP cap) sorted by `date_added` descending (newest first) by default.
- Header includes a collapsible **Dashboard** toggle button (placed right after Light/Dark theme toggle; hidden by default until clicked) and segmented **Table / Cards / Authors** view controls alongside it.
- Supports toggling between **Card View** and **Table/List View**, displaying a **first-column selection checkbox** (with Select-All in Table view), each book's cover image from `cover_url`, title, clickable author name + avatar (clicking filters books by that author), genre, **3 clickable status icon buttons with tooltips** (`Unread`, `Reading`, `Completed` replacing the status `<select>`), and **5-star yellow inline rating** (`#f5c518` SVG stars).
- Selecting one or more books reveals a **Bulk Action Bar** supporting bulk status updates (respecting `BR-001` confirmation), bulk delete (with confirmation), and **Print Selected PDF**.
- When `cover_url` is missing or fails to load (404/timeout/network error), renders a stylized **Book Ghost Cover SVG** maintaining exact card/row dimensions, and provides a **Refresh Cover** action (retry reload with cache-busting parameter, re-lookup on Open Library, or replace `cover_url` with an alternate cover source).
- Supports filtering by status (`all`, `unread`, `reading`, `completed`), filtering by genre/author, and instant text search across title and author.
- Displays a live visible-results counter, a "Clear Filters" button, and a clear empty-state message when no books match or the library is empty.

### US-003: Track Status & Rate Completed Books

**As a** reader
**I want** to update a book's reading status and assign or edit a 1–5 rating on completed books
**So that** I can track my reading progress and remember which books I enjoyed

**Acceptance Criteria:**
- Users can transition a book's status from `"unread"` -> `"reading"` or `"completed"`, and from `"reading"` -> `"unread"` or `"completed"`.
- When status transitions to `"completed"`, system records `date_completed` (ISO-8601 timestamp).
- If a book is already `"completed"` and status remains `"completed"`, `rating` and `date_completed` are preserved unchanged.
- Completed books **cannot** transition back to `"reading"` (re-reading / second-read tracking is disallowed; rejected with `400` `INVALID_STATUS_TRANSITION`).
- Transitioning a `"completed"` book back to `"unread"` requires explicit confirmation (`confirm: true` in API / confirmation dialog in UI); without confirmation, returns `409` `CONFIRMATION_REQUIRED`; when confirmed, resets `status` to `"unread"` and clears `rating` (`null`) and `date_completed` (`null`).
- Rating is only allowed for books with status `"completed"`.
- Rating is captured directly inline via **5 yellow SVG stars** (`#f5c518`, rounded `stroke-linejoin="round"`, modeled after `docs/catalogo_de_libros_rating_5_estrellas_amarillas.html`):
  - On `"completed"` books: stars are interactive inline (`role="radiogroup"` / `role="radio"`) with progressive hover illumination (`1..N`, `scale(1.12)`), live `"Rate N/5"` hover hint, 1-click rating `1..5`, and a compact rating pill (`Your rating: N★`) with an `×` button to clear the rating (`null`).
  - On `"unread"` or `"reading"` books: stars render in an attenuated/disabled state with tooltip `"Mark as completed to rate"`, strictly preserving `BR-002`.
- Rating must be an integer between `1` and `5` inclusive (or `null` to clear a rating).
- Rating is optional (defaults to `null`).
- Users can edit a completed book's rating after initial assignment.

### US-004: Prevent Duplicate Books

**As a** reader
**I want** to be warned when adding a book that matches an existing title and author
**So that** I do not accidentally add the same book twice, while still allowing intentional overrides for different editions

**Acceptance Criteria:**
- Compare `title` + `author` using case-insensitive, trimmed normalization.
- `POST /api/v1/books` returns `409` (`DUPLICATE_BOOK`) with the existing book details unless `force: true` is explicitly passed.
- UI displays a clear confirmation dialog showing the existing match, allowing the user to cancel or confirm ("Add anyway").

### US-E1: Curated 120-Book & 12-Author Starter Catalog Sourced from Open Library

**As a** reader
**I want** GloberBooks to come preloaded with a curated 120-book and 12-author catalog sourced from `https://openlibrary.org/` (70 Science Fiction + 50 Argentine Literature) with real cover URLs and author photos
**So that** I can immediately explore a rich library with authentic Open Library artwork

**Acceptance Criteria:**
- Starter catalog embedded in `APP_DATA` contains **120 exact books** and **12 exact authors** sourced from Open Library (`https://openlibrary.org/`):
  - **Language Criterion:** Book titles prefer **English**; if a book (typically Argentine Literature) has **no English edition/title on Open Library**, its **original Spanish title** is used.
  - **Science Fiction (70 books — 10 per author):**
    1. Isaac Asimov (10, including *Foundation* and *Robots* series titles)
    2. Robert A. Heinlein (10)
    3. Ursula K. Le Guin (10)
    4. Poul Anderson (10, including *Guardians of Time*)
    5. Theodore Sturgeon (10)
    6. Arthur C. Clarke (10)
    7. Ray Bradbury (10)
  - **Argentine Literature (50 books — 10 per author):**
    8. Julio Cortazar (10)
    9. Jorge Luis Borges (10)
    10. Juan Jose Saer (10)
    11. Carlos Gamerro (10)
    12. Abelardo Castillo (10)
- Every starter book entry has a deterministic unique `id`, `author_id`, `title`, `author`, `genre`, `description` (Open Library synopsis), `user_notes` (editable personal notes), `status` (2 iconic books per author pre-marked `"completed"` with editable 4★/5★ ratings and `date_completed`; remaining books `"unread"`), `rating`, `https://` `cover_url` from Open Library (or `null` triggering Book Ghost Cover SVG if none exists), and valid `date_added`.
- Every starter author entry in `APP_DATA.authors` has a deterministic unique `id`, `name`, `openlibrary_key`, `birth_date`, `death_date`, `summary` (brief author biography), `https://` `photo_url` from Open Library (falling back to Author Ghost Avatar SVG if unavailable), and `date_added`.
- Starter catalog loads automatically on first visit for an uninitialized profile and can be reloaded via the **"Demo Books"** button (with confirmation) or wiped via **"Clear DB"** (with explicit confirmation).

### US-E4: Separate Authors Table, Author Photos & Automatic Open Library Image Lookup

**As a** reader
**I want** authors managed in their own separate collection with photos, and automatic Open Library image lookup whenever I manually add a book or an author
**So that** both books and authors display real artwork with clean, entity-specific Ghost SVG fallbacks when no image exists

**Acceptance Criteria:**
- Authors are stored in a dedicated `collections.authors` collection in `JsonDocumentStore`, separate from `collections.books`.
- Users can browse, add, edit (name / `photo_url` / Open Library refresh), and delete unreferenced authors from an **Authors** view/directory.
- When manually entering a **Book title** (with optional author) in the Add/Edit Book form, the UI automatically queries Open Library to find and preview its cover (`cover_url`); if no cover exists, the **Book Ghost Cover SVG** is shown.
- When manually entering an **Author name** in the Add/Edit Author form (or entering a new author while adding a book), the UI automatically queries Open Library to find and preview the author's portrait (`photo_url`); if no photo exists, the **Author Ghost Avatar SVG** is shown.
- Adding a book whose author does not yet exist in `collections.authors` automatically creates the author document (using the looked-up `photo_url` or `null`) and links `book.author_id` to `author.id`.
- Deleting an author that still has linked books is rejected with `409` (`AUTHOR_HAS_BOOKS`).

### US-E2: NoSQL JSON Document Store, Generic Local Profiles (`DEMO` / `TEST`) & Session Export/Import

**As a** reader
**I want** my library persisted in isolated generic browser profiles (`DEMO` and `TEST`), exportable/importable as JSON, and cleanly wipeable on shared computers
**So that** I can separate demo/test sessions, back up my data safely, and migrate to an external database in the future

**Acceptance Criteria:**
- Supports two passwordless generic local profiles: **`DEMO`** (default) and **`TEST`**, persisted under isolated `localStorage` keys (`globerbooks_db_DEMO` and `globerbooks_db_TEST`, wrapped in `try/catch` with transparent in-memory fallback).
- Provides explicit **Clear / Reset Profile Data** control so a user on a shared machine can wipe local browser cache cleanly (with confirmation).
- Repository interface (`JsonDocumentStore`) abstracts persistence cleanly to support future migration to an external database beyond the 250-book MVP cap.
- **Export JSON** downloads a formatted `.json` snapshot (`{ schemaVersion, profile, exportedAt, collections: { books: [...], authors: [...] } }`) with clipboard/modal fallback if Blob downloads are blocked.
- **Import JSON** merges **new books and new authors only** (append-only): existing books and authors in the active profile are preserved; incoming book records with a colliding `id` or duplicate normalized `(title + author)` and incoming author records with a colliding `id` or normalized `name` are skipped (never overwritten or duplicated); total library size never exceeds `250` books (`MAX_BOOKS`). Snapshots omitting `collections.authors` remain backward-compatible (authors are auto-derived from imported books). Invalid JSON or schema rejects the entire import with `400` (`INVALID_JSON_IMPORT`) and leaves existing data untouched.

### US-E3: Self-Contained Interactive UI (v4.0 Popover/Pop-up, HTML Export & Interactive Print PDF)

**As a** reader
**I want** a polished single-file HTML interface with hover Popovers, floating Pop-ups, theme toggle, clean HTML download, and interactive PDF printing
**So that** I can inspect book details fluidly, customize my reading workspace, and export clean standalone snapshots

**Acceptance Criteria:**
- Delivered as a single self-contained file (`dist/globerbooks.html`) following `APP_META` + `APP_DATA` Single Source of Truth.
- Sticky compact header includes: version badge (`v1.0`) with hover/focus/tap tooltip (`DD/MM/YYYY HH:mm` + changelog), generic profile switcher (`DEMO` / `TEST`), **Download HTML** (with full DOM sanitization before serialization), **Export JSON**, **Import JSON**, **Print / Export PDF**, **Light/Dark theme toggle**, and **Popover `ON / OFF` pill toggle switch**.
- **Simultaneous Dual Pop-up System (Context-Aware Popover + Floating Pop-up):**
  - Hovering/focusing a book's **Title or Cover** (when Popover switch is `ON` and pointer is non-touch) displays the solarized Popover with the book's **Open Library description** and **User notes** (plus Spotlight dimming).
  - Hovering/focusing an **Author name or avatar** displays the solarized Popover with the author's portrait, **lifespan (`birth_date – death_date`)**, and **brief summary**.
  - Context-aware Author click: in **Books views** (Cards, Table, Book Pop-up), clicking an Author's photo or name filters the book list by that author; in the **Authors directory view**, clicking an Author's photo or name opens the floating draggable & resizable **Edit Author** window (with `View Books` filtering books by that author).
  - Clicking a book opens a floating, non-blocking, draggable & resizable Pop-up (`role="dialog"`, `Escape` to close, focus restored) showing full book details, Open Library description, editable user notes, cover art (with Ghost Cover + Refresh/Replace Cover URL control), 3-icon status controls, 5-star yellow rating controls, edit/delete actions, and coexisting simultaneously with hover Popovers.
  - **All interactive form and dialog windows** (Add/Edit Book, Add/Edit Author, Book Details Pop-up, Confirmation, and Manual Copy Fallback) MUST use the unified floating **draggable** (header drag handle + viewport clamping + active z-index focus) and **resizable** (bottom-right `nwse-resize` handle) window behavior per Master Guide v4.0.
- **Interactive Print PDF (`@media print`):** A4 layout with print cover header, interactive index, full book annex starting on a new page (all <=250 books cleanly rendered with Ghost Cover SVG fallback for any unavailable cover), and internal `#id` anchor links with back-links.

---

## 3. Business Rules

### BR-001: Status Validation & Downgrade Integrity
**Given** a user creates a book or updates a book's status
**When** a status value is provided
**Then** it must be one of: `"unread"`, `"reading"`, `"completed"`
**And** invalid values are rejected with status `400` and error code `INVALID_STATUS`.

**Given** a book with status `"completed"` and an assigned `rating` / `date_completed`
**When** the user submits status `"completed"` again
**Then** the operation succeeds idempotently and preserves `rating` and `date_completed` unchanged.

**Given** a book with status `"completed"`
**When** the user attempts to change its status to `"reading"`
**Then** the system rejects the transition with status `400` and error code `INVALID_STATUS_TRANSITION` (re-reading tracking is not permitted).

**Given** a book with status `"completed"`
**When** the user requests changing its status to `"unread"` without `confirm: true`
**Then** the system rejects with status `409` and error code `CONFIRMATION_REQUIRED`
**And** when resubmitted with `confirm: true`, the status updates to `"unread"` and resets `rating` and `date_completed` to `null`.

### BR-002: Rating Validation
**Given** a book with status `"completed"`
**When** a user assigns a rating
**Then** the system accepts integers `1` through `5` inclusive (or `null` to clear)
**And** rejects any other value (floats, strings, `< 1`, `> 5`) with status `400` and error code `INVALID_RATING`.

**Given** a book with status `"unread"` or `"reading"`
**When** a user attempts to assign a non-null rating
**Then** the system rejects the request with status `400` and error code `RATING_NOT_ALLOWED`.

### BR-003: Duplicate Detection & Import Collision Policy
**Given** a book with title `"Foundation"` and author `"Isaac Asimov"` already exists
**When** a user adds a book via `POST /api/v1/books` with the same normalized (trimmed, case-insensitive) `title + author` without `force: true`
**Then** the system returns status `409`, error code `DUPLICATE_BOOK`, and the existing book summary
**And** the UI prompts `"This book may already exist. Add anyway?"` allowing the user to confirm (`force: true`) or cancel.

**Given** a user imports a JSON snapshot via `POST /api/v1/database/import`
**When** an incoming book has an `id` that already exists OR a normalized `(title + author)` matching an existing book or an earlier entry in the same import payload
**Then** that record is skipped (never imported, never overwrites existing data)
**And** only strictly new books are appended up to the 250-book MVP cap.

### BR-004: Image URL (`cover_url` / `photo_url`), MVP Capacity & JSON Import Integrity
**Given** a user provides a non-empty `cover_url` (book) or `photo_url` (author)
**When** the system validates the URL
**Then** only valid `https://` URLs up to 2048 characters are accepted
**And** non-HTTPS or dangerous schemes (`http:`, `javascript:`, `data:`, `file:`, `vbscript:`) or malformed URLs are rejected with status `400` and error code `INVALID_COVER_URL` (for books) or `INVALID_PHOTO_URL` (for authors).

**Given** the active profile library contains `250` books (`MAX_BOOKS`)
**When** a user attempts to add or import additional new books exceeding `250` total
**Then** the operation is rejected with status `400` and error code `STORAGE_LIMIT_EXCEEDED`.

**Given** a user imports a JSON database snapshot
**When** the JSON is malformed, exceeds 10 MB, lacks `collections.books` array, contains prototype-pollution keys, or contains any structurally invalid book or author document
**Then** the system rejects the entire import with status `400` and error code `INVALID_JSON_IMPORT`
**And** leaves the existing NoSQL JSON store completely unmodified.

### BR-005: Author Uniqueness, Referential Integrity & Open Library Lookup Fallback
**Given** an author with normalized (trimmed, case-insensitive) name `"Isaac Asimov"` already exists in `collections.authors`
**When** a user adds another author with the same normalized name via `POST /api/v1/authors`
**Then** the system rejects the request with status `409` and error code `DUPLICATE_AUTHOR`.

**Given** an author still has one or more books linked via `author_id`
**When** a user attempts to delete that author via `DELETE /api/v1/authors/:id`
**Then** the system rejects the deletion with status `409` and error code `AUTHOR_HAS_BOOKS`.

**Given** a user triggers an automatic Open Library image lookup for a book title or author name
**When** Open Library returns no matching cover/photo, times out, or is unreachable
**Then** the lookup resolves cleanly with `{ found: false, imageUrl: null }` (never crashing or blocking manual saving)
**And** the UI renders the dedicated **Book Ghost Cover SVG** or **Author Ghost Avatar SVG**.

---

## 4. Data Model (Conceptual)

### Book Document Entity

- `id`: `string` (deterministic immutable slug derived from normalized `author + "--" + title`, e.g., `"isaac-asimov--foundation"`; suffixed `"-2"`, `"-3"`, etc. only when intentionally created via `force: true` override)
- `author_id`: `string` (deterministic slug referencing `Author.id`, e.g., `"isaac-asimov"`)
- `title`: `string` (required, trimmed, 1–500 chars; English preferred, original Spanish title permitted when no English edition exists on Open Library)
- `author`: `string` (required, trimmed, 1–200 chars; display name synced with linked Author)
- `status`: `enum` (`"unread"` | `"reading"` | `"completed"`, default `"unread"`)
- `rating`: `integer | null` (`1`–`5`, nullable, only allowed when `status === "completed"`)
- `cover_url`: `string | null` (valid `https://` URL, max 2048 chars, nullable)
- `genre`: `string | null` (trimmed, max 100 chars, nullable)
- `description`: `string | null` (Open Library book synopsis, trimmed, max 2000 chars, nullable)
- `user_notes`: `string | null` (user's own book notes/description, trimmed, max 2000 chars, nullable)
- `date_added`: `string` (ISO-8601 UTC timestamp, system-generated)
- `date_completed`: `string | null` (ISO-8601 UTC timestamp, nullable; set when status becomes `"completed"`, cleared to `null` when status moves to `"unread"`)

### Author Document Entity (`collections.authors`)

- `id`: `string` (deterministic immutable slug derived from normalized `name`, e.g., `"isaac-asimov"`)
- `name`: `string` (required, trimmed, 1–200 chars, unique case-insensitively)
- `openlibrary_key`: `string | null` (optional Open Library Author OLID, e.g., `"OL34221A"`, max 40 chars)
- `birth_date`: `string | null` (optional birth year/date, max 40 chars, nullable)
- `death_date`: `string | null` (optional death year/date, max 40 chars, nullable)
- `summary`: `string | null` (optional brief author biography/summary, max 1000 chars, nullable)
- `photo_url`: `string | null` (valid `https://` URL, max 2048 chars, nullable; e.g., `https://covers.openlibrary.org/a/olid/OL34221A-M.jpg?default=false`)
- `date_added`: `string` (ISO-8601 UTC timestamp, system-generated)

### NoSQL JSON Store Snapshot

```json
{
  "schemaVersion": "1.1",
  "profile": "DEMO",
  "updatedAt": "2026-12-30T00:00:00.000Z",
  "maxBooks": 250,
  "collections": {
    "books": [],
    "authors": []
  }
}
```

### Generic Local Profile Enum
- `profile`: `"DEMO"` | `"TEST"` (passwordless local workspace namespaces; no user credentials stored).

---

## 5. Virtual REST API Contract (`/api/v1/*`)

All routes execute in-browser via `VirtualRouter` returning `{ status: number, body: object }`.

### `GET /api/v1/books`
**Purpose:** Retrieve books in the active profile with optional filtering.
**Query Parameters:**
- `status` (optional): `unread` | `reading` | `completed`
- `genre` (optional): exact case-insensitive genre match
- `search` (optional): case-insensitive substring match against `title` or `author`

**Success Response (`200`):**
```json
{
  "books": [
    {
      "id": "uuid-string",
      "title": "Foundation",
      "author": "Isaac Asimov",
      "genre": "Science Fiction",
      "status": "completed",
      "rating": 5,
      "cover_url": "https://covers.openlibrary.org/b/isbn/9780553293357-M.jpg",
      "date_added": "2026-12-30T00:00:00.000Z",
      "date_completed": "2026-12-30T01:00:00.000Z"
    }
  ],
  "total": 1,
  "maxBooks": 250,
  "profile": "DEMO"
}
```
**Error Responses:**
- `400` (`INVALID_STATUS`): invalid `status` query filter.

### `POST /api/v1/books`
**Purpose:** Add a new book (subject to 250-book MVP cap and duplicate check).
**Request Body:**
```json
{
  "title": "Foundation",
  "author": "Isaac Asimov",
  "genre": "Science Fiction",
  "status": "unread",
  "cover_url": "https://covers.openlibrary.org/b/isbn/9780553293357-M.jpg",
  "force": false
}
```
**Success Response (`201`):**
```json
{
  "id": "uuid-string",
  "book": { "...": "..." },
  "message": "Book added successfully"
}
```
**Error Responses:**
- `400` (`VALIDATION_ERROR` / `INVALID_STATUS` / `INVALID_COVER_URL` / `STORAGE_LIMIT_EXCEEDED`): missing/invalid fields or 250-book cap reached.
- `409` (`DUPLICATE_BOOK`): duplicate `title + author` detected without `force: true` (includes `existingBook` summary).

### `PUT /api/v1/books/:id`
**Purpose:** Update a book's editable metadata (`title`, `author`, `genre`, `cover_url`), including replacing an unreachable cover URL.
**Success Response (`200`):** `{ "book": { "...": "..." }, "message": "Book updated successfully" }`
**Error Responses:**
- `400`: validation failure (`VALIDATION_ERROR` / `INVALID_COVER_URL`).
- `404` (`BOOK_NOT_FOUND`): book ID does not exist.

### `PUT /api/v1/books/:id/status`
**Purpose:** Update a book's reading status (`unread` | `reading` | `completed`).
**Request Body:** `{ "status": "completed", "confirm": false }` (`confirm: true` required when transitioning `"completed"` -> `"unread"`).
**Success Response (`200`):** `{ "book": { "...": "..." }, "message": "Status updated successfully" }`
**Error Responses:**
- `400` (`INVALID_STATUS`): invalid status value.
- `400` (`INVALID_STATUS_TRANSITION`): attempting `"completed"` -> `"reading"` (disallowed).
- `409` (`CONFIRMATION_REQUIRED`): attempting `"completed"` -> `"unread"` without `confirm: true`.
- `404` (`BOOK_NOT_FOUND`): book ID does not exist.

### `PUT /api/v1/books/:id/rating`
**Purpose:** Set, update, or clear rating for a completed book.
**Request Body:** `{ "rating": 5 }`
**Success Response (`200`):** `{ "book": { "...": "..." }, "message": "Rating updated successfully" }`
**Error Responses:**
- `400` (`INVALID_RATING` or `RATING_NOT_ALLOWED`): invalid rating value or book not marked `"completed"`.
- `404` (`BOOK_NOT_FOUND`): book ID does not exist.

### `DELETE /api/v1/books/:id`
**Purpose:** Delete a book from the active profile collection.
**Success Response (`200`):** `{ "id": "uuid-string", "message": "Book deleted successfully" }`
**Error Responses:**
- `404` (`BOOK_NOT_FOUND`): book ID does not exist.

### `GET /api/v1/authors`
**Purpose:** Retrieve all authors in the active profile sorted alphabetically by `name`, with optional `search` filter and `bookCount` per author.
**Success Response (`200`):**
```json
{
  "authors": [
    {
      "id": "isaac-asimov",
      "name": "Isaac Asimov",
      "openlibrary_key": "OL34221A",
      "photo_url": "https://covers.openlibrary.org/a/olid/OL34221A-M.jpg?default=false",
      "date_added": "2026-12-30T00:00:00.000Z",
      "bookCount": 10
    }
  ],
  "total": 1,
  "profile": "DEMO"
}
```

### `POST /api/v1/authors`
**Purpose:** Create a new author in `collections.authors`.
**Request Body:** `{ "name": "Octavia E. Butler", "openlibrary_key": "OL25236A", "photo_url": "https://..." }`
**Success Response (`201`):** `{ "id": "octavia-e-butler", "author": { "...": "..." }, "message": "Author added successfully" }`
**Error Responses:**
- `400` (`VALIDATION_ERROR` / `INVALID_PHOTO_URL`): invalid name or non-HTTPS `photo_url`.
- `409` (`DUPLICATE_AUTHOR`): normalized author name already exists.

### `PUT /api/v1/authors/:id`
**Purpose:** Update an author's editable metadata (`name`, `openlibrary_key`, `photo_url`) and sync `book.author` display names for linked books if `name` changes.
**Success Response (`200`):** `{ "author": { "...": "..." }, "message": "Author updated successfully" }`
**Error Responses:**
- `400` (`VALIDATION_ERROR` / `INVALID_PHOTO_URL`)
- `404` (`AUTHOR_NOT_FOUND`)
- `409` (`DUPLICATE_AUTHOR`)

### `DELETE /api/v1/authors/:id`
**Purpose:** Delete an author from `collections.authors` only when no books reference it.
**Success Response (`200`):** `{ "id": "octavia-e-butler", "message": "Author deleted successfully" }`
**Error Responses:**
- `404` (`AUTHOR_NOT_FOUND`)
- `409` (`AUTHOR_HAS_BOOKS`): author is referenced by one or more books.

### `GET /api/v1/lookup/book-cover`
**Purpose:** Query Open Library (`https://openlibrary.org/search.json`) for a book cover URL by `title` (required) and optional `author`.
**Query Parameters:** `title` (required), `author` (optional).
**Success Response (`200`):** `{ "found": true, "imageUrl": "https://covers.openlibrary.org/b/id/12345-M.jpg?default=false", "source": "openlibrary" }` (or `{ "found": false, "imageUrl": null, "source": "openlibrary" }` if unavailable/offline).
**Error Responses:**
- `400` (`VALIDATION_ERROR`): missing `title`.

### `GET /api/v1/lookup/author-photo`
**Purpose:** Query Open Library (`https://openlibrary.org/search/authors.json`) for an author photo URL and OLID by `name` (required).
**Query Parameters:** `name` (required).
**Success Response (`200`):** `{ "found": true, "imageUrl": "https://covers.openlibrary.org/a/olid/OL34221A-M.jpg?default=false", "openlibraryKey": "OL34221A", "source": "openlibrary" }` (or `{ "found": false, "imageUrl": null, "openlibraryKey": null, "source": "openlibrary" }`).
**Error Responses:**
- `400` (`VALIDATION_ERROR`): missing `name`.

### `GET /api/v1/database/export`
**Purpose:** Export the complete NoSQL JSON database snapshot (`books` + `authors`) for the active profile.
**Success Response (`200`):** Full snapshot JSON (`{ schemaVersion, profile, exportedAt, maxBooks, collections: { books, authors } }`).

### `POST /api/v1/database/import`
**Purpose:** Append-only import of validated new books (skips colliding `id`s and duplicate `(title + author)` entries; enforces 250-book MVP cap).
**Success Response (`200`):**
```json
{
  "importedCount": 2,
  "skippedCount": 5,
  "total": 122,
  "message": "Database imported successfully"
}
```
**Error Responses:**
- `400` (`INVALID_JSON_IMPORT` or `STORAGE_LIMIT_EXCEEDED`): invalid JSON structure, invalid records, or resulting count exceeds 250 books.

### `POST /api/v1/database/reset`
**Purpose:** Wipe local profile data or reload the 120-book starter catalog for the active generic profile (`DEMO` or `TEST`).
**Request Body:** `{ "mode": "clear" | "seed" }`
**Success Response (`200`):** `{ "profile": "DEMO", "total": 0, "message": "Profile storage reset successfully" }`
**Error Responses:**
- `400` (`VALIDATION_ERROR`): invalid `mode` value.

---

## 6. Out of Scope (Phases 1–4)

- Password-based authentication, user registration, or multi-tenant cloud accounts (only passwordless generic local profiles `DEMO` / `TEST` are supported).
- Runtime backend server (Express, external cloud database, or SQLite/WASM; external DB migration is planned post-MVP).
- Library scale above 250 books (hard MVP cap).
- Binary image file uploads for book covers or author photos (images use validated `https://` URLs + Open Library auto-lookup + dedicated Book/Author Ghost SVG fallbacks).
- Commercial third-party book metadata search APIs requiring API keys (Goodreads / Amazon / Google Books; only read-only public Open Library lookups are in scope).
- Social features (sharing reading lists, public reviews).
- Native mobile application (web browser only).
- Author biography field/endpoint (`author_bio` is explicitly excluded from Phases 1–4 and reserved for Phase 5 Drift Management).

---

## 7. Decision Log

### DEC-001: Duplicate Handling
- **Date:** 2026-12-30
- **Decision:** Case-insensitive, trimmed comparison of `title + author`; duplicate on `POST /api/v1/books` returns `409` with override option (`force: true`).
- **Rationale:** Users may capitalize or space titles differently; warning with an explicit override prevents accidental duplicates while permitting alternate editions.

### DEC-002: Rating Editing
- **Date:** 2026-12-30
- **Decision:** Ratings on `"completed"` books can be updated or cleared (`null`) after initial assignment.
- **Rationale:** Readers' opinions evolve over time; flexible rating updates improve usability without weakening rating integrity.

### DEC-003: 100% Browser-Only Runtime & Simulated NoSQL JSON Store
- **Date:** 2026-12-30
- **Decision:** Deliver a 100% browser-only single-file HTML app (`dist/globerbooks.html`) using an in-browser NoSQL JSON Document Store (`localStorage` + in-memory fallback) with Export/Import JSON and an in-browser Virtual REST Router (`/api/v1/*`), without Express or SQLite.
- **Rationale:** Eliminates runtime server setup, fulfills self-contained HTML v4.0 portability, and preserves the exact SDD layered architecture and testable `/api/v1/*` contracts required by the course.

### DEC-004: URL-Based Book Covers & Curated 120-Book English Starter Catalog
- **Date:** 2026-12-30
- **Decision:** Store covers as validated `https://` URLs (`cover_url`) displayed in Card View, List View, Popover, and Pop-up; embed 120 curated English books (70 SF + 50 Argentine Literature) in `APP_DATA`.
- **Rationale:** Keeps JSON snapshots compact (~35–50 KB) for fast `localStorage` caching and session Export/Import while providing immediate rich catalog value.

### DEC-005: Status Transitions from Completed (Clarify Loop Q1)
- **Date:** 2026-12-30
- **Decision:** Once `"completed"`, a book keeps its `rating` and `date_completed` if saved as `"completed"` again; transitioning `"completed"` -> `"reading"` is disallowed (`400 INVALID_STATUS_TRANSITION`, no 2nd-read tracking); transitioning `"completed"` -> `"unread"` requires explicit confirmation (`409 CONFIRMATION_REQUIRED` without `confirm: true`) and clears `rating` and `date_completed` to `null`.
- **Rationale:** Prevents accidental loss of ratings/completion dates, enforces single-completion tracking, and preserves strict `BR-002` rating integrity.

### DEC-006: Deterministic Slug ID (`author + title`) & Append-Only JSON Import (Clarify Loop Q2)
- **Date:** 2026-12-30
- **Decision:** Generate immutable deterministic slug IDs from normalized `author + "--" + title` (e.g., `isaac-asimov--foundation`, with `-2`, `-3` suffix only on explicit `force: true` alternate editions). `POST /api/v1/database/import` appends strictly new books only; colliding `id`s or duplicate normalized `(title + author)` entries are skipped without overwriting existing data.
- **Rationale:** Human-readable deterministic IDs align naturally with NoSQL JSON snapshots, prevent duplicate collisions across imports and seed reloads, and provide clean `#anexo-<id>` Print PDF anchors.

### DEC-007: Ghost Cover Fallback & Refresh/Replace Cover Action (Clarify Loop Q3)
- **Date:** 2026-12-30
- **Decision:** Missing or unreachable `cover_url` images render a symmetric inline SVG **Ghost Cover** across Card View, List View, Popover, Pop-up, and Print/PDF, accompanied by a **Refresh Cover** action (cache-busted reload + quick Replace Cover URL option in Pop-up).
- **Rationale:** Preserves v4.0 visual grid symmetry and print cleanliness while giving users immediate recovery when remote cover links break.

### DEC-008: 250-Book MVP Capacity Cap (Clarify Loop Q4)
- **Date:** 2026-12-30
- **Decision:** Enforce `MAX_BOOKS = 250` across creation and JSON import (`STORAGE_LIMIT_EXCEEDED`), designing `JsonDocumentStore` behind a clean repository interface for future migration to an external database.
- **Rationale:** Guarantees smooth browser DOM rendering, bounded `localStorage` footprint, and readable Print/PDF annexes for the MVP.

### DEC-009: Generic Local Profiles (`DEMO` & `TEST`) and HTTPS-Only Covers (Clarify Loop Q5)
- **Date:** 2026-12-30
- **Decision:** Provide two passwordless generic local profiles (`DEMO` and `TEST`) with isolated `localStorage` namespaces and a local Reset/Clear Data control; enforce `https://`-only `cover_url` and `photo_url` links (`referrerpolicy="no-referrer"`).
- **Rationale:** Keeps authentication out of scope (zero passwords stored) while cleanly separating demo and test sessions and preventing mixed-content HTTP image URLs.

### DEC-010: Open Library Starter Dataset & Spanish Title Fallback (Amendment v1.1)
- **Date:** 2026-12-30
- **Decision:** Source the 120-book & 12-author starter catalog from Open Library (`https://openlibrary.org/`); prefer English titles and use the original Spanish title whenever an Argentine Literature work has no English edition on Open Library.
- **Rationale:** Guarantees authentic Open Library covers/metadata while avoiding invented English translations for untranslated Argentine works.

### DEC-011: Separate `authors` Collection & Author Photos (Amendment v1.1)
- **Date:** 2026-12-30
- **Decision:** Store authors in a separate `collections.authors` NoSQL collection with `id`, `name`, `openlibrary_key`, `photo_url`, and `date_added`, linked from `books` via `author_id`, and expose `/api/v1/authors` routes. Reserve `author_bio` for Phase 5 Drift Management.
- **Rationale:** Decouples author photo management from individual book rows, prevents duplicated author photo URLs across 10+ books by the same author, and keeps Phase 5 Drift intact.

### DEC-012: Automatic Open Library Image Lookup & Dual Ghost SVGs (Amendment v1.1)
- **Date:** 2026-12-30
- **Decision:** When manually entering a Book title or Author name, automatically query Open Library public search APIs to fetch and preview the book cover or author photo, falling back to two distinct inline Ghost SVGs (Book Ghost Cover SVG and Author Ghost Avatar SVG) when unavailable or offline.
- **Rationale:** Delivers a seamless visual onboarding experience while preserving 100% graceful offline/fallback resilience and testable DI (`fetchImpl`).

### DEC-013: Inline 5-Star Yellow Rating Component (Amendment v1.1)
- **Date:** 2026-12-30
- **Decision:** Render 5 inline rounded yellow SVG stars (`#f5c518`) directly on each book card/row per `docs/catalogo_de_libros_rating_5_estrellas_amarillas.html` (progressive hover `Rate N/5`, `scale(1.12)`, 1-click rating, `×` clear pill). Keep stars interactive only when `status === "completed"`, and attenuated/disabled with tooltip `"Mark as completed to rate"` for `"unread"` / `"reading"` books.
- **Rationale:** Provides direct, tactile 1-click rating UX while upholding `BR-002` rating integrity without friction.

### DEC-014: Context-Aware Book & Author Popovers with Descriptions & Lifespan (Amendment v1.2)
- **Date:** 2026-12-30
- **Decision:** Enrich `Book` with `description` (Open Library) + `user_notes` (user-authored) and `Author` with `birth_date`, `death_date`, and `summary`. Hovering a book title/cover shows book description & user notes in the solarized Popover; hovering an author name/avatar shows lifespan & brief summary; clicking an author filters books by that author.
- **Rationale:** Makes hover Popovers genuinely informative and distinct per entity while keeping cards uncluttered.

### DEC-015: Header Navigation Consolidation, Hidden-by-Default Dashboard & 3-Icon Status Bar (Amendment v1.2)
- **Date:** 2026-12-30
- **Decision:** Place the collapsible `Dashboard ▾` toggle button (hidden by default) right after the Light/Dark theme button, alongside header segmented view switches (`Table | Cards | Authors`), and replace the status `<select>` with 3 clickable SVG icon buttons with tooltips (`Unread`, `Reading`, `Completed`).
- **Rationale:** Maximizes vertical catalog space on load and enables 1-click status transitions with clear iconography.

### DEC-016: Starter Demo Pre-Rated Books, Explicit DB Confirmation & Multi-Select Bulk Actions (Amendment v1.2)
- **Date:** 2026-12-30
- **Decision:** Pre-mark 2 iconic books per author (24 total) as `"completed"` with editable 4★/5★ ratings in the starter seed; provide `"Demo Books"` restore and confirmed `"Delete DB"` controls; add a first-column selection checkbox enabling bulk status change, bulk delete (confirmed), and Print Selected PDF.
- **Rationale:** Showcases live ratings/dashboard stats immediately out of the box and supports efficient batch library management.

### DEC-017: Universal Draggable & Resizable Floating Windows & Context-Aware Author Click (v1.3)
- **Date:** 2026-12-31
- **Decision:** Standardize every interactive window (`#floatingPopup`, `#bookFormModal`, `#authorFormModal`, `#confirmModal`, `#fallbackModal`) onto a shared `[data-draggable-window]` architecture with header grab drag (`[data-drag-handle]`), bottom-right resize (`[data-resize-handle]`), viewport clamping, and dynamic z-index stacking (non-blocking floating mode for Book/Author edit forms). Clicking an author's photo or name filters Books when viewing Books (Cards, Table, Book Pop-up) and opens **Edit Author** when viewing the Authors directory.
- **Rationale:** Ensures 100% compliance with Master HTML Guide v4.0 across all windows while preserving fast 1-click author filtering inside Books and direct 1-click editing inside Authors.
