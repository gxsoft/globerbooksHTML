import { buildBookCoverMarkup } from './book-views.js';
import { buildSanitizedHtmlDocument, escHtml } from './ui-helpers.js';

/**
 * Build the interactive Print/PDF index HTML with internal `#anexo-<id>` links.
 * @param {Array<object>} books - All books in the active profile.
 * @returns {string} Safe HTML string.
 */
export function buildPrintIndexHtml(books) {
  const items = books
    .map(
      (book) =>
        `<li><a href="#anexo-${escHtml(book.id)}">${escHtml(book.title)} — ${escHtml(book.author)} [${escHtml(book.status)}]</a></li>`,
    )
    .join('');
  return `<h2>Interactive Catalog Index (${books.length} books)</h2><ol>${items}</ol>`;
}

/**
 * Build the Print/PDF full catalog annex HTML starting on a new page with back-links.
 * @param {Array<object>} books - All books in the active profile.
 * @returns {string} Safe HTML string.
 */
export function buildPrintAnnexHtml(books) {
  const entries = books
    .map((book) => {
      const ratingLabel = Number.isInteger(book.rating) ? `${book.rating}/5 ★` : 'Unrated';
      return (
        `<article class="annex-item" id="anexo-${escHtml(book.id)}">` +
          `<div class="annex-cover">${buildBookCoverMarkup(book)}</div>` +
          `<div>` +
            `<h3>${escHtml(book.title)} — ${escHtml(book.author)}</h3>` +
            `<p><strong>Status:</strong> ${escHtml(book.status)} · <strong>Rating:</strong> ${escHtml(ratingLabel)} · <strong>Genre:</strong> ${escHtml(book.genre || 'Uncategorized')}</p>` +
            `<p><strong>Added:</strong> ${escHtml(String(book.date_added || '').slice(0, 10))}` +
            (book.date_completed ? ` · <strong>Completed:</strong> ${escHtml(book.date_completed.slice(0, 10))}` : '') +
            `</p>` +
            `<div class="annex-nav"><a href="#card-${escHtml(book.id)}">↑ Back to card</a><a href="#printIndex">↑ Back to index</a></div>` +
          `</div>` +
        `</article>`
      );
    })
    .join('');
  return `<h2>Complete Reading Library Annex (${books.length} books)</h2>${entries}`;
}

/**
 * Create the Export/Import JSON, sanitized Download HTML, fallback modal, and Print Annex controller.
 * @param {object} deps - Injected dependencies.
 * @returns {object} Export & Print public API.
 */
export function createExportPrintController({
  api,
  appMeta,
  showToast,
  refreshData,
  doc = document,
  win = window,
}) {
  /** Open the manual copy fallback modal when Blob download or clipboard APIs are blocked. */
  function openFallbackModal(title, content) {
    const modal = doc.getElementById('fallbackModal');
    const titleEl = doc.getElementById('fallbackTitle');
    const ta = doc.getElementById('fallbackTextarea');
    if (!modal || !titleEl || !ta) return;
    titleEl.textContent = title;
    ta.value = content;
    modal.classList.add('is-open');
    ta.focus();
    ta.select();
  }

  /** Trigger a safe Blob file download with automatic fallback modal if sandboxed. */
  function downloadTextFile(filename, content, mimeType, toastMessage) {
    try {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const anchor = doc.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      doc.body.appendChild(anchor);
      anchor.click();
      doc.body.removeChild(anchor);
      win.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(toastMessage);
    } catch {
      openFallbackModal(`Download blocked — Copy ${filename} manually`, content);
    }
  }

  /** Export the active profile's NoSQL JSON snapshot (`books` + `authors`) via `/api/v1/database/export`. */
  async function exportJson() {
    const res = await api.router.dispatch({ method: 'GET', path: '/api/v1/database/export' });
    if (res.status !== 200) {
      showToast(res.body.error || 'Failed to export JSON');
      return;
    }
    const profile = api.databaseService.getProfile().toLowerCase();
    const filename = `${appMeta.projectSlug}_${profile}_${appMeta.version}.json`;
    downloadTextFile(
      filename,
      JSON.stringify(res.body, null, 2),
      'application/json;charset=utf-8',
      `Exported ${filename}`,
    );
  }

  /** Read a user-selected JSON file and import via `/api/v1/database/import` (append-only). */
  async function handleImportFile(file) {
    try {
      const rawText = await file.text();
      const res = await api.router.dispatch({
        method: 'POST',
        path: '/api/v1/database/import',
        body: rawText,
      });
      if (res.status >= 400) {
        showToast(res.body.error || 'Import failed');
        return;
      }
      showToast(
        `Imported ${res.body.importedCount} new books & ${res.body.importedAuthorsCount} authors (${res.body.skippedCount} skipped)`,
      );
      await refreshData();
    } catch {
      showToast('Unable to read selected JSON file');
    }
  }

  /** Clone and sanitize the active DOM, then download a clean standalone HTML file (v4.0). */
  function downloadCleanHtml() {
    const cloneRoot = doc.documentElement.cloneNode(true);
    const htmlString = buildSanitizedHtmlDocument(cloneRoot);
    const filename = `${appMeta.projectSlug}_${appMeta.version}.html`;
    downloadTextFile(filename, htmlString, 'text/html;charset=utf-8', `Downloading ${filename}`);
  }

  /** Render the exclusive `@media print` cover, interactive index, and full book annex. */
  function renderPrintBlocks(books, authors) {
    const cover = doc.getElementById('printCover');
    const index = doc.getElementById('printIndex');
    const annex = doc.getElementById('printAnnex');
    if (cover) {
      cover.innerHTML =
        `<h1>${escHtml(appMeta.title)}</h1>` +
        `<div class="print-meta">Version ${escHtml(appMeta.version)} · Profile: ${escHtml(api.databaseService.getProfile())} · ${books.length} books · ${authors.length} authors · Generated: ${escHtml(appMeta.generatedAt)}</div>`;
    }
    if (index) index.innerHTML = buildPrintIndexHtml(books);
    if (annex) annex.innerHTML = buildPrintAnnexHtml(books);
  }

  /** Bind fallback modal "Select All" button. */
  function init() {
    doc.getElementById('fallbackSelectBtn')?.addEventListener('click', () => {
      const ta = doc.getElementById('fallbackTextarea');
      if (ta) { ta.focus(); ta.select(); }
    });
  }

  return { init, exportJson, handleImportFile, downloadCleanHtml, renderPrintBlocks, openFallbackModal };
}
