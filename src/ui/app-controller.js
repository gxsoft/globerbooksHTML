import { computeLibraryStats, escHtml } from './ui-helpers.js';
import {
  bindStarHoverAndImageFallback,
  renderAuthorDatalistDom,
  renderBooksCollectionHtml,
  renderGenreOptionsDom,
  renderStatsStripDom,
} from './book-views.js';
import {
  createEntityFormActions,
  renderAuthorsDirectoryHtml,
  renderFormImagePreview,
} from './author-views.js';

/**
 * Create the main browser UI controller wiring centralized `data-*` event delegation,
 * preferences persistence, profile switching, and VirtualRouter `/api/v1/*` flows.
 * @param {object} deps - Injected dependencies.
 * @returns {object} Public controller API.
 */
export function createAppController({
  api,
  appMeta,
  storageAdapter,
  dualPopup = null,
  exportPrint = null,
  doc = document,
  win = window,
}) {
  const state = {
    viewMode: 'card', statusFilter: '', genreFilter: '', searchQuery: '',
    allBooks: [], books: [], authors: [], popoverEnabled: true, theme: 'light',
    pendingConfirm: null, bookLookupTimer: null, authorLookupTimer: null,
    lookedUpAuthorPhoto: null, lookedUpAuthorKey: null,
  };
  let toastTimer = null;

  /** Display a temporary status toast notification. @param {string} message */
  function showToast(message) {
    const el = doc.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('is-visible');
    win.clearTimeout(toastTimer);
    toastTimer = win.setTimeout(() => el.classList.remove('is-visible'), 2800);
  }

  /** Persist UI preferences safely in storageAdapter. */
  function savePrefs() {
    storageAdapter.setItem('globerbooks_prefs', JSON.stringify({
      theme: state.theme, popoverEnabled: state.popoverEnabled,
      viewMode: state.viewMode, activeProfile: api.databaseService.getProfile(),
    }));
  }

  /** Apply Light or Dark theme. @param {'light'|'dark'} theme */
  function applyTheme(theme) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    doc.documentElement.setAttribute('data-theme', state.theme);
    const lbl = doc.getElementById('themeBtnLabel');
    if (lbl) lbl.textContent = state.theme === 'dark' ? 'Light' : 'Dark';
    savePrefs();
  }

  /** Toggle the Popover ON/OFF pill switch. @param {boolean} enabled */
  function applyPopoverSwitch(enabled) {
    state.popoverEnabled = Boolean(enabled);
    const sw = doc.getElementById('popoverSwitch');
    const lbl = doc.getElementById('popoverSwitchLabel');
    if (sw) sw.setAttribute('aria-checked', state.popoverEnabled ? 'true' : 'false');
    if (lbl) lbl.textContent = state.popoverEnabled ? 'ON' : 'OFF';
    if (!state.popoverEnabled && dualPopup) dualPopup.hidePopover();
    savePrefs();
  }

  /** Switch workspace between Card View, List View, and Authors Directory. */
  function applyViewMode(mode) {
    state.viewMode = ['card', 'list', 'authors'].includes(mode) ? mode : 'card';
    doc.getElementById('booksSection')?.classList.toggle('is-hidden', state.viewMode === 'authors');
    doc.getElementById('authorsSection')?.classList.toggle('is-hidden', state.viewMode !== 'authors');
    const container = doc.getElementById('booksContainer');
    if (container) container.className = state.viewMode === 'list' ? 'books-list' : 'books-grid';
    doc.querySelectorAll('[data-view-mode]').forEach((btn) => {
      const active = btn.getAttribute('data-view-mode') === state.viewMode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    savePrefs();
  }

  /** Open confirmation modal for duplicate overrides, status resets, or profile resets. */
  function openConfirmModal(title, message, onConfirm) {
    state.pendingConfirm = onConfirm;
    const titleEl = doc.getElementById('confirmTitle');
    const msgEl = doc.getElementById('confirmMessage');
    if (titleEl) titleEl.textContent = title;
    if (msgEl) msgEl.textContent = message;
    doc.getElementById('confirmModal')?.classList.add('is-open');
  }

  /** Fetch books and authors via VirtualRouter `/api/v1/*` and re-render all views. */
  async function refreshData() {
    const [allRes, filteredRes, authorsRes] = await Promise.all([
      api.router.dispatch({ method: 'GET', path: '/api/v1/books' }),
      api.router.dispatch({ method: 'GET', path: '/api/v1/books', query: { status: state.statusFilter, genre: state.genreFilter, search: state.searchQuery } }),
      api.router.dispatch({ method: 'GET', path: '/api/v1/authors', query: { search: state.searchQuery } }),
    ]);
    state.allBooks = allRes.status === 200 ? allRes.body.books : [];
    state.books = filteredRes.status === 200 ? filteredRes.body.books : [];
    state.authors = authorsRes.status === 200 ? authorsRes.body.authors : [];

    renderStatsStripDom(doc, computeLibraryStats(state.allBooks, state.authors, api.store.maxBooks), api.store.maxBooks);
    renderGenreOptionsDom(doc, state.allBooks, state.genreFilter);
    renderAuthorDatalistDom(doc, state.authors);
    const booksEl = doc.getElementById('booksContainer');
    if (booksEl) booksEl.innerHTML = renderBooksCollectionHtml(state.books, state.authors);
    const authorsEl = doc.getElementById('authorsContainer');
    if (authorsEl) authorsEl.innerHTML = renderAuthorsDirectoryHtml(state.authors);
    const resultsEl = doc.getElementById('resultsCount');
    if (resultsEl) {
      const prof = api.databaseService.getProfile();
      resultsEl.textContent = state.viewMode === 'authors'
        ? `Showing ${state.authors.length} authors (${prof} profile)`
        : `Showing ${state.books.length} of ${state.allBooks.length} books (${prof} profile)`;
    }
    if (exportPrint) exportPrint.renderPrintBlocks(state.allBooks, state.authors);
    if (dualPopup) dualPopup.refreshOpenPopup(state.allBooks, state.authors);
  }

  const formActions = createEntityFormActions({ api, state, doc, showToast, openConfirmModal, refreshData });

  /** Handle delegated status/filter/profile `<select>` and JSON file import changes. */
  async function handleChange(event) {
    const target = event.target;
    if (target.id === 'profileSelect') {
      api.databaseService.setProfile(target.value); savePrefs();
      showToast(`Switched to ${target.value} profile`); await refreshData();
    } else if (target.id === 'statusFilter') { state.statusFilter = target.value; await refreshData(); }
    else if (target.id === 'genreFilter') { state.genreFilter = target.value; await refreshData(); }
    else if (target.matches('[data-status-book-id]')) {
      const bookId = target.getAttribute('data-status-book-id');
      const nextStatus = target.value;
      const res = await api.router.dispatch({ method: 'PUT', path: `/api/v1/books/${encodeURIComponent(bookId)}/status`, body: { status: nextStatus } });
      if (res.status === 409 && res.body.code === 'CONFIRMATION_REQUIRED') {
        openConfirmModal('Reset Completed Book', res.body.error, async () => {
          await api.router.dispatch({ method: 'PUT', path: `/api/v1/books/${encodeURIComponent(bookId)}/status`, body: { status: 'unread', confirm: true } });
          showToast('Book reset to unread (rating cleared)'); await refreshData();
        });
        await refreshData(); return;
      }
      showToast(res.status >= 400 ? res.body.error : `Status updated to ${nextStatus}`); await refreshData();
    } else if (target.id === 'importJsonInput' && target.files?.[0] && exportPrint) {
      await exportPrint.handleImportFile(target.files[0]); target.value = '';
    }
  }

  /** Handle search input and automatic debounced Open Library lookups on manual Book/Author entry. */
  function handleInput(event) {
    const target = event.target;
    if (target.id === 'searchInput') { state.searchQuery = target.value; refreshData(); }
    else if (target.id === 'bookTitleInput' || target.id === 'bookAuthorInput') {
      win.clearTimeout(state.bookLookupTimer);
      state.bookLookupTimer = win.setTimeout(formActions.runBookCoverLookup, 550);
    } else if (target.id === 'bookCoverUrlInput') {
      renderFormImagePreview(doc.getElementById('bookFormCoverPreview'), 'book', target.value, {
        title: doc.getElementById('bookTitleInput')?.value, author: doc.getElementById('bookAuthorInput')?.value, genre: doc.getElementById('bookGenreInput')?.value,
      });
    } else if (target.id === 'authorNameInput') {
      win.clearTimeout(state.authorLookupTimer);
      state.authorLookupTimer = win.setTimeout(formActions.runAuthorPhotoLookup, 550);
    } else if (target.id === 'authorPhotoUrlInput') {
      renderFormImagePreview(doc.getElementById('authorFormPhotoPreview'), 'author', target.value, { name: doc.getElementById('authorNameInput')?.value });
    }
  }

  /** Handle delegated entity actions (stars, refresh cover/photo, edit/delete book & author). */
  async function handleEntityClick(el) {
    const starBtn = el.closest('.inline-star-btn[data-star-value]');
    if (starBtn) {
      const id = starBtn.getAttribute('data-book-id'); const rating = Number(starBtn.getAttribute('data-star-value'));
      const res = await api.router.dispatch({ method: 'PUT', path: `/api/v1/books/${encodeURIComponent(id)}/rating`, body: { rating } });
      showToast(res.status >= 400 ? res.body.error : `Rated ${rating}/5 stars`); await refreshData(); return true;
    }
    const clearStar = el.closest('[data-remove-rating]');
    if (clearStar) {
      await api.router.dispatch({ method: 'PUT', path: `/api/v1/books/${encodeURIComponent(clearStar.getAttribute('data-remove-rating'))}/rating`, body: { rating: null } });
      showToast('Rating cleared'); await refreshData(); return true;
    }
    const refreshCover = el.closest('[data-refresh-cover]');
    if (refreshCover) { await formActions.refreshBookCover(refreshCover.getAttribute('data-refresh-cover')); return true; }
    const refreshPhoto = el.closest('[data-refresh-author-photo]');
    if (refreshPhoto) { await formActions.refreshAuthorPhoto(refreshPhoto.getAttribute('data-refresh-author-photo')); return true; }
    const editBook = el.closest('[data-edit-book]');
    if (editBook) { const b = state.allBooks.find((x) => x.id === editBook.getAttribute('data-edit-book')); if (b) formActions.openBookModal(b); return true; }
    const delBook = el.closest('[data-delete-book]');
    if (delBook) {
      const id = delBook.getAttribute('data-delete-book');
      openConfirmModal('Delete Book', 'Remove this book from the active profile?', async () => {
        await api.router.dispatch({ method: 'DELETE', path: `/api/v1/books/${encodeURIComponent(id)}` });
        if (dualPopup) dualPopup.closePopup(); showToast('Book deleted'); await refreshData();
      }); return true;
    }
    const editAuthor = el.closest('[data-edit-author]');
    if (editAuthor) { const a = state.authors.find((x) => x.id === editAuthor.getAttribute('data-edit-author')); if (a) formActions.openAuthorModal(a); return true; }
    const delAuthor = el.closest('[data-delete-author]');
    if (delAuthor) {
      const res = await api.router.dispatch({ method: 'DELETE', path: `/api/v1/authors/${encodeURIComponent(delAuthor.getAttribute('data-delete-author'))}` });
      showToast(res.status >= 400 ? res.body.error : 'Author deleted'); await refreshData(); return true;
    }
    return false;
  }

  /** Handle delegated toolbar, header, modal, and Pop-up trigger clicks. */
  async function handleClick(event) {
    const el = event.target;
    if (await handleEntityClick(el)) return;
    const closeModal = el.closest('[data-close-modal]');
    if (closeModal) { doc.getElementById(closeModal.getAttribute('data-close-modal'))?.classList.remove('is-open'); return; }
    if (el.closest('#confirmCancelBtn')) { state.pendingConfirm = null; doc.getElementById('confirmModal')?.classList.remove('is-open'); return; }
    if (el.closest('#confirmAcceptBtn')) { const fn = state.pendingConfirm; state.pendingConfirm = null; doc.getElementById('confirmModal')?.classList.remove('is-open'); if (typeof fn === 'function') await fn(); return; }
    const viewBtn = el.closest('[data-view-mode]');
    if (viewBtn) { applyViewMode(viewBtn.getAttribute('data-view-mode')); await refreshData(); return; }
    const filterAuthor = el.closest('[data-filter-author-name]');
    if (filterAuthor) { state.searchQuery = filterAuthor.getAttribute('data-filter-author-name') || ''; const si = doc.getElementById('searchInput'); if (si) si.value = state.searchQuery; applyViewMode('card'); await refreshData(); return; }
    const openPopupBtn = el.closest('[data-open-popup]');
    if (openPopupBtn && dualPopup) { dualPopup.openPopup(openPopupBtn.getAttribute('data-open-popup'), state.allBooks, state.authors, openPopupBtn); return; }
    if (el.closest('#openAddBookBtn')) { formActions.openBookModal(null); return; }
    if (el.closest('#openAddAuthorBtn')) { formActions.openAuthorModal(null); return; }
    if (el.closest('#manualBookLookupBtn')) { await formActions.runBookCoverLookup(); return; }
    if (el.closest('#manualAuthorLookupBtn')) { await formActions.runAuthorPhotoLookup(); return; }
    if (el.closest('#themeBtn')) { applyTheme(state.theme === 'dark' ? 'light' : 'dark'); return; }
    if (el.closest('#popoverSwitch')) { applyPopoverSwitch(!state.popoverEnabled); return; }
    if (el.closest('#versionBadge')) { doc.getElementById('versionWrap')?.classList.toggle('is-open'); return; }
    doc.getElementById('versionWrap')?.classList.remove('is-open');
    if (el.closest('#clearFiltersBtn')) { state.statusFilter = ''; state.genreFilter = ''; state.searchQuery = ''; ['searchInput', 'statusFilter', 'genreFilter'].forEach((id) => { const f = doc.getElementById(id); if (f) f.value = ''; }); await refreshData(); return; }
    if (el.closest('#restoreSeedBtn')) { openConfirmModal('Restore 120-Book Seed', 'Replace active profile data with the 120-book & 12-author Open Library starter catalog?', async () => { await api.router.dispatch({ method: 'POST', path: '/api/v1/database/reset', body: { mode: 'seed' } }); showToast('Starter catalog restored'); await refreshData(); }); return; }
    if (el.closest('#clearProfileBtn')) { openConfirmModal('Clear Local Profile', `Wipe all books and authors from the ${api.databaseService.getProfile()} profile?`, async () => { await api.router.dispatch({ method: 'POST', path: '/api/v1/database/reset', body: { mode: 'clear' } }); showToast('Local profile cleared'); await refreshData(); }); return; }
    if (el.closest('#exportJsonBtn') && exportPrint) { await exportPrint.exportJson(); return; }
    if (el.closest('#importJsonBtn')) { doc.getElementById('importJsonInput')?.click(); return; }
    if (el.closest('#downloadHtmlBtn') && exportPrint) { exportPrint.downloadCleanHtml(); return; }
    if (el.closest('#printBtn')) { win.print(); return; }
    const cardEl = el.closest('.book-item');
    if (cardEl && !el.closest('button, select, input, a') && dualPopup) { dualPopup.openPopup(cardEl.getAttribute('data-book-card-id'), state.allBooks, state.authors, cardEl); }
  }

  /** Initialize header metadata, restored preferences, event bindings, and catalog views. */
  async function init() {
    doc.title = `${appMeta.title} — ${appMeta.version}`;
    const hTitle = doc.getElementById('headerTitle'); if (hTitle) hTitle.textContent = appMeta.title;
    const vBadge = doc.getElementById('versionBadge'); if (vBadge) vBadge.textContent = appMeta.version;
    const vTip = doc.getElementById('versionTooltip');
    if (vTip) vTip.innerHTML = `<strong>${escHtml(appMeta.title)} ${escHtml(appMeta.version)}</strong><span class="vt-date">Generated: ${escHtml(appMeta.generatedAt)}</span><span>${escHtml(appMeta.changelog)}</span>`;
    try {
      const saved = JSON.parse(storageAdapter.getItem('globerbooks_prefs') || 'null');
      if (saved?.activeProfile) { api.databaseService.setProfile(saved.activeProfile); const sel = doc.getElementById('profileSelect'); if (sel) sel.value = saved.activeProfile; }
      applyTheme(saved?.theme || (win.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
      applyPopoverSwitch(saved?.popoverEnabled ?? true);
      applyViewMode(saved?.viewMode || 'card');
    } catch { applyTheme('light'); applyPopoverSwitch(true); applyViewMode('card'); }
    bindStarHoverAndImageFallback(doc);
    doc.addEventListener('change', handleChange);
    doc.addEventListener('input', handleInput);
    doc.addEventListener('click', handleClick);
    doc.getElementById('bookForm')?.addEventListener('submit', (e) => { e.preventDefault(); formActions.submitBookForm(false); });
    doc.getElementById('authorForm')?.addEventListener('submit', (e) => { e.preventDefault(); formActions.submitAuthorForm(); });
    await refreshData();
  }

  return { init, refreshData, showToast, openConfirmModal, formActions, state };
}
