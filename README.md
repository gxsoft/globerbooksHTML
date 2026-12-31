# GloberBooks — Personal Reading List Tracker
[![Watch the video: from vibe coding to SDD](assets/sdd-video.jpg)](https://gxsoft.github.io/globerbooksHTML/sdd.html)
> **Live Preview (GitHub Pages):** [https://gxsoft.github.io/globerbooksHTML/](https://gxsoft.github.io/globerbooksHTML/) (direct file: [dist/globerbooks.html](https://gxsoft.github.io/globerbooksHTML/dist/globerbooks.html))

A **100% browser-only, single-file self-contained HTML application** (`dist/globerbooks.html`) built strictly under **Spec-Driven Development (SDD)** with Human-in-the-Loop governance and **Master Interactive HTML Guide v4.0**.

---

## Quick Start (Zero Server Required)

1. Open [`dist/globerbooks.html`](./dist/globerbooks.html) directly in any modern web browser (Chrome, Edge, Firefox, Safari) — **no Express server, no Node.js runtime, and no database installation required**.
2. On first launch, GloberBooks automatically loads a curated **120-book & 12-author starter catalog** sourced from [Open Library](https://openlibrary.org/):
   - **70 Science Fiction books** (10 each by Isaac Asimov, Robert A. Heinlein, Ursula K. Le Guin, Poul Anderson, Theodore Sturgeon, Arthur C. Clarke, and Ray Bradbury).
   - **50 Argentine Literature books** (10 each by Julio Cortazar, Jorge Luis Borges, Juan Jose Saer, Carlos Gamerro, and Abelardo Castillo — English titles preferred, original Spanish titles preserved when no English edition exists on Open Library).

---

## Key Features

- **Card View, List View & Authors Directory:** Switch seamlessly between Book Card View, Book List View, and the dedicated **Authors** table/directory managing author photos and Open Library keys (`OLID`).
- **5-Star Yellow Inline Rating (`#f5c518`):** Interactive 1-click inline SVG yellow stars with progressive hover (`Rate N/5`) and `×` clear pill on `"completed"` books; locked with tooltip (`"Mark as completed to rate"`) on `"unread"` / `"reading"` books (`BR-002`).
- **Automatic Open Library Image Lookup + Dual Ghost SVGs:** Typing a Book title or Author name in the manual add modal automatically queries Open Library for the cover/portrait and falls back cleanly to a dedicated **Book Ghost Cover SVG** or **Author Ghost Avatar SVG** if unavailable or offline.
- **Simulated NoSQL JSON Document Store (`collections.books` + `collections.authors`):**
  - Persists locally in browser `localStorage` (wrapped in `try/catch` with transparent in-memory fallback) under isolated passwordless profiles **`DEMO`** and **`TEST`**.
  - **Export JSON** & **Import JSON** (append-only, skipping ID/duplicate collisions, atomic rollback on invalid payloads, up to the 250-book MVP cap).
  - **Restore 120-Book Seed** & **Clear Local Profile** controls for shared machines.
- **Master Guide v4.0 Interactive UX:**
  - Sticky header with version badge + tooltip, Light/Dark theme toggle, and accessible **Popover `ON / OFF`** pill switch.
  - Simultaneous **Dual Pop-up System**: solarized hover/focus Popover with Spotlight dimming + floating draggable & resizable non-blocking Pop-up (`Escape` closes & restores focus).
  - **Download HTML** with full DOM sanitization before serialization.
  - **Print / Export PDF** (`@media print` A4 layout with cover, interactive index, full annex, and internal `#anexo-<id>` anchor links).

---

## Architecture (Layered In-Browser Stack)

```text
UI Views (Card / List / Authors / Dual Pop-up / Print Annex)
  └── VirtualRouter (/api/v1/* — 15 RESTful virtual endpoints)
        ├── BookController -> BookService (BR-001..BR-004, duplicate & status state machine)
        ├── AuthorController -> AuthorService (BR-005) & OpenLibraryLookupService (DI fetchImpl)
        └── DatabaseController -> DatabaseService (Export, Append-Only Import, Profile Reset)
              └── JsonDocumentStore (books + authors) -> SafeStorageAdapter (localStorage + memory)
```

---

## Development & Verification Commands (Dev-Time Only)

Node.js v22+ is used **only** during development for automated testing and deterministic single-file assembly:

```bash
# Run all unit and integration tests
npm test

# Run tests with >= 80% v8 coverage enforcement (Test Gate)
npm run test:coverage

# Assemble src/ modules into dist/globerbooks.html
npm run build
```

---

## SDD Governance Artifacts

- [`constitution.md`](./constitution.md) — Immutable project laws & three-tier operational boundaries
- [`spec.md`](./spec.md) — Authoritative product specification, business rules (`BR-001`–`BR-005`), `/api/v1/*` contract & Decision Log (`DEC-001`–`DEC-013`)
- [`plan.md`](./plan.md) — Technical architecture blueprint & Mermaid diagrams
- [`tasks.md`](./tasks.md) — Atomic task breakdown (16 vertical slices)
- [`progress.md`](./progress.md) — Phase 4 execution & Human-in-the-Loop semantic audit log
