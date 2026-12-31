import { renderAuthorGhostAvatarSvg, renderBookGhostCoverSvg } from './ghost-svg.js';
import { appendCacheBuster, escHtml, formatAuthorLifespan } from './ui-helpers.js';

/**
 * Render large circular author photo markup (`<img>` with delegated Author Ghost Avatar fallback).
 * @param {object} author - Author document.
 * @returns {string} Safe HTML string.
 */
export function buildAuthorAvatarLgMarkup(author) {
  if (author.photo_url) {
    return (
      `<img src="${escHtml(author.photo_url)}" alt="Portrait of ${escHtml(author.name)}" ` +
      `loading="lazy" referrerpolicy="no-referrer" ` +
      `data-fallback-author-name="${escHtml(author.name)}" />`
    );
  }
  return renderAuthorGhostAvatarSvg(author.name);
}

/**
 * Render a single Author card for the Authors Directory view (with lifespan, summary & Popover trigger).
 * @param {object} author - Enriched author document (including `bookCount`).
 * @returns {string} Safe HTML string.
 */
export function renderAuthorCardHtml(author) {
  const safeId = escHtml(author.id);
  const safeName = escHtml(author.name);
  const lifespan = formatAuthorLifespan(author);
  const olidText = author.openlibrary_key ? `OLID: ${escHtml(author.openlibrary_key)}` : 'Manual Author';
  const countLabel = author.bookCount === 1 ? '1 book' : `${author.bookCount ?? 0} books`;
  const metaParts = [lifespan, olidText, countLabel].filter(Boolean).join(' · ');

  return (
    `<article class="author-card" data-author-card-id="${safeId}" data-popover-author-id="${safeId}">` +
      `<div class="author-avatar-lg" data-author-avatar-frame="${safeId}" data-edit-author="${safeId}" role="button" tabindex="0" title="Click to edit ${safeName}" aria-label="Edit author ${safeName}">${buildAuthorAvatarLgMarkup(author)}</div>` +
      `<div class="author-card-body">` +
        `<button type="button" class="author-name-btn" data-edit-author="${safeId}" title="Click to edit ${safeName}">${safeName}</button>` +
        `<div class="author-card-meta">${escHtml(metaParts)}</div>` +
        (author.summary ? `<p class="author-card-summary">${escHtml(author.summary)}</p>` : '') +
        `<div class="author-card-actions">` +
          `<button type="button" class="btn-tactile btn-sm" data-filter-author-name="${safeName}">View Books</button>` +
          `<button type="button" class="btn-tactile btn-sm" data-refresh-author-photo="${safeId}">Refresh Photo</button>` +
          `<button type="button" class="btn-tactile btn-sm" data-edit-author="${safeId}">Edit</button>` +
          `<button type="button" class="btn-tactile btn-sm btn-danger" data-delete-author="${safeId}">Delete</button>` +
        `</div>` +
      `</div>` +
    `</article>`
  );
}

/**
 * Render the complete Authors Directory HTML (or empty state).
 * @param {Array<object>} authors - Author documents list.
 * @returns {string} Safe HTML string.
 */
export function renderAuthorsDirectoryHtml(authors) {
  if (!authors || authors.length === 0) {
    return (
      `<div class="empty-state">` +
        `<strong>No authors found.</strong>` +
        `<p style="margin:6px 0 0;">Add an author manually or click "Demo Books" to restore the 12-author catalog.</p>` +
      `</div>`
    );
  }
  return authors.map((author) => renderAuthorCardHtml(author)).join('');
}

/**
 * Render a live preview image or dedicated Ghost SVG inside Book or Author form modals.
 * @param {Element|null} containerEl - Preview thumbnail element.
 * @param {'book'|'author'} entityType - Target entity type.
 * @param {string|null} imageUrl - Validated HTTPS image URL or null.
 * @param {{title?: string, author?: string, genre?: string, name?: string}} [meta={}] - Fallback metadata.
 */
export function renderFormImagePreview(containerEl, entityType, imageUrl, meta = {}) {
  if (!containerEl) return;
  const trimmedUrl = typeof imageUrl === 'string' ? imageUrl.trim() : '';
  if (trimmedUrl.startsWith('https://')) {
    if (entityType === 'book') {
      containerEl.innerHTML =
        `<img src="${escHtml(trimmedUrl)}" alt="Preview cover" referrerpolicy="no-referrer" ` +
        `data-fallback-book-id="preview" data-book-title="${escHtml(meta.title || 'Book Preview')}" ` +
        `data-book-author="${escHtml(meta.author || '')}" data-book-genre="${escHtml(meta.genre || '')}" />`;
    } else {
      containerEl.innerHTML =
        `<img src="${escHtml(trimmedUrl)}" alt="Preview author photo" referrerpolicy="no-referrer" ` +
        `data-fallback-author-name="${escHtml(meta.name || 'Author')}" />`;
    }
    return;
  }
  containerEl.innerHTML =
    entityType === 'book'
      ? renderBookGhostCoverSvg({ title: meta.title || 'New Book', author: meta.author || 'Author', genre: meta.genre || '' })
      : renderAuthorGhostAvatarSvg(meta.name || 'Author');
}

/**
 * Create Book & Author modal/lookup/refresh action handlers bound to VirtualRouter `/api/v1/*`.
 * @param {object} deps - Injected controller helpers.
 * @returns {object} Form and Open Library image refresh action handlers.
 */
export function createEntityFormActions({ api, state, doc, showToast, openConfirmModal, refreshData, dualPopup = null }) {
  /** Query Open Library for Book cover + synopsis + optional Author metadata during manual entry. */
  async function runBookCoverLookup() {
    const title = doc.getElementById('bookTitleInput')?.value.trim() || '';
    const author = doc.getElementById('bookAuthorInput')?.value.trim() || '';
    const genre = doc.getElementById('bookGenreInput')?.value.trim() || '';
    const statusEl = doc.getElementById('bookLookupStatus');
    const urlInput = doc.getElementById('bookCoverUrlInput');
    const descInput = doc.getElementById('bookDescInput');
    const previewEl = doc.getElementById('bookFormCoverPreview');
    if (!title) { renderFormImagePreview(previewEl, 'book', null, { title, author, genre }); return; }
    if (statusEl) statusEl.textContent = 'Searching Open Library for cover & description...';
    const res = await api.router.dispatch({ method: 'GET', path: '/api/v1/lookup/book-cover', query: { title, author } });
    if (res.status === 200 && res.body.found && res.body.imageUrl) {
      if (urlInput) urlInput.value = res.body.imageUrl;
      renderFormImagePreview(previewEl, 'book', res.body.imageUrl, { title, author, genre });
      if (statusEl) statusEl.textContent = 'Cover found on Open Library.';
    } else {
      renderFormImagePreview(previewEl, 'book', urlInput?.value || null, { title, author, genre });
      if (statusEl) statusEl.textContent = 'No Open Library cover found — Book Ghost SVG will be used.';
    }
    if (res.status === 200 && res.body.description && descInput && !descInput.value.trim()) {
      descInput.value = res.body.description;
    }
    if (author) {
      const aRes = await api.router.dispatch({ method: 'GET', path: '/api/v1/lookup/author-photo', query: { name: author } });
      state.lookedUpAuthorMeta = aRes.status === 200 ? aRes.body : null;
    }
  }

  /** Query Open Library for Author portrait photo, OLID, and lifespan during manual Author entry. */
  async function runAuthorPhotoLookup() {
    const name = doc.getElementById('authorNameInput')?.value.trim() || '';
    const statusEl = doc.getElementById('authorLookupStatus');
    const urlInput = doc.getElementById('authorPhotoUrlInput');
    const olidInput = doc.getElementById('authorOlidInput');
    const birthInput = doc.getElementById('authorBirthInput');
    const deathInput = doc.getElementById('authorDeathInput');
    const summaryInput = doc.getElementById('authorSummaryInput');
    const previewEl = doc.getElementById('authorFormPhotoPreview');
    if (!name) { renderFormImagePreview(previewEl, 'author', null, { name }); return; }
    if (statusEl) statusEl.textContent = 'Searching Open Library for author photo & bio...';
    const res = await api.router.dispatch({ method: 'GET', path: '/api/v1/lookup/author-photo', query: { name } });
    if (res.status === 200 && res.body.found && res.body.imageUrl) {
      if (urlInput) urlInput.value = res.body.imageUrl;
      if (olidInput && res.body.openlibraryKey) olidInput.value = res.body.openlibraryKey;
      if (birthInput && res.body.birthDate && !birthInput.value.trim()) birthInput.value = res.body.birthDate;
      if (deathInput && res.body.deathDate && !deathInput.value.trim()) deathInput.value = res.body.deathDate;
      if (summaryInput && res.body.summary && !summaryInput.value.trim()) summaryInput.value = res.body.summary;
      renderFormImagePreview(previewEl, 'author', res.body.imageUrl, { name });
      if (statusEl) statusEl.textContent = `Author photo found (${res.body.openlibraryKey || 'Open Library'}).`;
    } else {
      renderFormImagePreview(previewEl, 'author', urlInput?.value || null, { name });
      if (statusEl) statusEl.textContent = 'No Open Library portrait found — Author Ghost SVG will be used.';
    }
  }

  /** Open Add or Edit Book modal with Open Library description + User notes fields. */
  function openBookModal(book = null) {
    state.lookedUpAuthorMeta = null;
    doc.getElementById('bookFormHeading').textContent = book ? 'Edit Book & Notes' : 'Add New Book';
    doc.getElementById('bookEditId').value = book ? book.id : '';
    doc.getElementById('bookTitleInput').value = book ? book.title : '';
    doc.getElementById('bookAuthorInput').value = book ? book.author : '';
    doc.getElementById('bookGenreInput').value = book?.genre || '';
    doc.getElementById('bookDescInput').value = book?.description || '';
    doc.getElementById('bookUserNotesInput').value = book?.user_notes || '';
    doc.getElementById('bookStatusInput').value = book ? book.status : 'unread';
    doc.getElementById('bookStatusRow').classList.toggle('is-hidden', Boolean(book));
    doc.getElementById('bookCoverUrlInput').value = book?.cover_url || '';
    doc.getElementById('bookLookupStatus').textContent = book ? 'Edit cover URL or search Open Library.' : 'Enter a title to search Open Library automatically.';
    renderFormImagePreview(doc.getElementById('bookFormCoverPreview'), 'book', book?.cover_url || null, book || {});
    const modalEl = doc.getElementById('bookFormModal');
    modalEl.classList.add('is-open');
    dualPopup?.positionWindow(modalEl, 590, 68);
    doc.getElementById('bookTitleInput').focus();
  }

  /** Open Add or Edit Author modal with lifespan and biography summary fields. */
  function openAuthorModal(author = null) {
    doc.getElementById('authorFormHeading').textContent = author ? 'Edit Author' : 'Add New Author';
    doc.getElementById('authorEditId').value = author ? author.id : '';
    doc.getElementById('authorNameInput').value = author ? author.name : '';
    doc.getElementById('authorBirthInput').value = author?.birth_date || '';
    doc.getElementById('authorDeathInput').value = author?.death_date || '';
    doc.getElementById('authorSummaryInput').value = author?.summary || '';
    doc.getElementById('authorOlidInput').value = author?.openlibrary_key || '';
    doc.getElementById('authorPhotoUrlInput').value = author?.photo_url || '';
    doc.getElementById('authorLookupStatus').textContent = author ? 'Edit photo URL or search Open Library.' : 'Enter an author name to search Open Library automatically.';
    renderFormImagePreview(doc.getElementById('authorFormPhotoPreview'), 'author', author?.photo_url || null, author || {});
    const modalEl = doc.getElementById('authorFormModal');
    modalEl.classList.add('is-open');
    dualPopup?.positionWindow(modalEl, 590, 68);
    doc.getElementById('authorNameInput').focus();
  }

  /** Submit Book create/edit via VirtualRouter with 409 DUPLICATE_BOOK confirmation. */
  async function submitBookForm(force = false) {
    const editId = doc.getElementById('bookEditId').value.trim();
    const meta = state.lookedUpAuthorMeta || {};
    const payload = {
      title: doc.getElementById('bookTitleInput').value,
      author: doc.getElementById('bookAuthorInput').value,
      genre: doc.getElementById('bookGenreInput').value || null,
      description: doc.getElementById('bookDescInput').value || null,
      user_notes: doc.getElementById('bookUserNotesInput').value || null,
      cover_url: doc.getElementById('bookCoverUrlInput').value || null,
      ...(editId ? {} : { status: doc.getElementById('bookStatusInput').value, force }),
      ...(meta.imageUrl ? { author_photo_url: meta.imageUrl } : {}),
      ...(meta.openlibraryKey ? { author_openlibrary_key: meta.openlibraryKey } : {}),
      ...(meta.birthDate ? { author_birth_date: meta.birthDate } : {}),
      ...(meta.deathDate ? { author_death_date: meta.deathDate } : {}),
      ...(meta.summary ? { author_summary: meta.summary } : {}),
    };
    const res = await api.router.dispatch({
      method: editId ? 'PUT' : 'POST',
      path: editId ? `/api/v1/books/${encodeURIComponent(editId)}` : '/api/v1/books',
      body: payload,
    });
    if (res.status === 409 && res.body.code === 'DUPLICATE_BOOK' && !editId) {
      openConfirmModal('Duplicate Book Detected', 'This book may already exist. Add anyway as another edition?', () => submitBookForm(true));
      return;
    }
    if (res.status >= 400) { showToast(res.body.error || 'Unable to save book'); return; }
    doc.getElementById('bookFormModal').classList.remove('is-open');
    showToast(editId ? 'Book updated' : 'Book added to library');
    await refreshData();
  }

  /** Submit Author create/edit via VirtualRouter. */
  async function submitAuthorForm() {
    const editId = doc.getElementById('authorEditId').value.trim();
    const payload = {
      name: doc.getElementById('authorNameInput').value,
      birth_date: doc.getElementById('authorBirthInput').value || null,
      death_date: doc.getElementById('authorDeathInput').value || null,
      summary: doc.getElementById('authorSummaryInput').value || null,
      openlibrary_key: doc.getElementById('authorOlidInput').value || null,
      photo_url: doc.getElementById('authorPhotoUrlInput').value || null,
    };
    const res = await api.router.dispatch({
      method: editId ? 'PUT' : 'POST',
      path: editId ? `/api/v1/authors/${encodeURIComponent(editId)}` : '/api/v1/authors',
      body: payload,
    });
    if (res.status >= 400) { showToast(res.body.error || 'Unable to save author'); return; }
    doc.getElementById('authorFormModal').classList.remove('is-open');
    showToast(editId ? 'Author updated' : 'Author added');
    await refreshData();
  }

  /** Reload existing cover URL with cache-buster or re-query Open Library if missing. */
  async function refreshBookCover(bookId) {
    const book = state.allBooks.find((item) => item.id === bookId);
    if (!book) return;
    const busted = appendCacheBuster(book.cover_url);
    if (!busted) {
      const lookup = await api.router.dispatch({ method: 'GET', path: '/api/v1/lookup/book-cover', query: { title: book.title, author: book.author } });
      if (lookup.status === 200 && lookup.body.found && lookup.body.imageUrl) {
        await api.router.dispatch({ method: 'PUT', path: `/api/v1/books/${encodeURIComponent(bookId)}`, body: { cover_url: lookup.body.imageUrl } });
        showToast('Cover found on Open Library'); await refreshData(); return;
      }
      showToast('No cover found on Open Library — try Edit to paste a URL'); return;
    }
    const frame = doc.querySelector(`[data-cover-frame="${bookId}"]`);
    if (frame) {
      frame.innerHTML = `<img src="${escHtml(busted)}" alt="Cover of ${escHtml(book.title)}" referrerpolicy="no-referrer" data-fallback-book-id="${escHtml(book.id)}" data-book-title="${escHtml(book.title)}" data-book-author="${escHtml(book.author)}" data-book-genre="${escHtml(book.genre || '')}" />`;
      showToast('Reloading cover image...');
    }
  }

  /** Re-query Open Library for an author portrait photo and lifespan. */
  async function refreshAuthorPhoto(authorId) {
    const author = state.authors.find((item) => item.id === authorId);
    if (!author) return;
    const lookup = await api.router.dispatch({ method: 'GET', path: '/api/v1/lookup/author-photo', query: { name: author.name } });
    if (lookup.status === 200 && lookup.body.found && lookup.body.imageUrl) {
      await api.router.dispatch({
        method: 'PUT',
        path: `/api/v1/authors/${encodeURIComponent(authorId)}`,
        body: {
          photo_url: lookup.body.imageUrl,
          ...(lookup.body.openlibraryKey ? { openlibrary_key: lookup.body.openlibraryKey } : {}),
          ...(lookup.body.birthDate ? { birth_date: lookup.body.birthDate } : {}),
          ...(lookup.body.deathDate ? { death_date: lookup.body.deathDate } : {}),
        },
      });
      showToast('Author photo refreshed from Open Library'); await refreshData(); return;
    }
    showToast('No photo found on Open Library — Author Ghost SVG kept');
  }

  return { runBookCoverLookup, runAuthorPhotoLookup, openBookModal, openAuthorModal, submitBookForm, submitAuthorForm, refreshBookCover, refreshAuthorPhoto };
}
