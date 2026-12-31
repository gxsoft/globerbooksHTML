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
 * hidden-by-default Dashboard, Header Table/Cards/Authors switcher, 3-icon status actions,
 * multi-select bulk actions, and VirtualRouter `/api/v1/*` flows.
 * @param {object} deps - Injected dependencies.
 * @returns {object} Public controller API.
 */
export function createAppController({
  api, appMeta, storageAdapter, dualPopup = null, exportPrint = null, doc = document, win = window,
}) {
  const state = {
    viewMode: 'card', statusFilter: '', genreFilter: '', searchQuery: '',
    allBooks: [], books: [], allAuthors: [], authors: [], selectedIds: new Set(),
    dashboardOpen: false, popoverEnabled: true, theme: 'light',
    pendingConfirm: null, bookLookupTimer: null, authorLookupTimer: null, lookedUpAuthorMeta: null,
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

  /** Toggle the collapsible Dashboard panel (hidden by default per DEC-015). */
  function applyDashboardOpen(open) {
    state.dashboardOpen = Boolean(open);
    doc.getElementById('statsStrip')?.classList.toggle('is-hidden', !state.dashboardOpen);
    doc.getElementById('dashboardToggleBtn')?.setAttribute('aria-expanded', state.dashboardOpen ? 'true' : 'false');
    const caret = doc.getElementById('dashboardCaret');
    if (caret) caret.textContent = state.dashboardOpen ? '▴' : '▾';
  }

  /** Toggle the Popover ON/OFF pill switch. @param {boolean} enabled */
  function applyPopoverSwitch(enabled) {
    state.popoverEnabled = Boolean(enabled);
    doc.getElementById('popoverSwitch')?.setAttribute('aria-checked', state.popoverEnabled ? 'true' : 'false');
    const lbl = doc.getElementById('popoverSwitchLabel');
    if (lbl) lbl.textContent = state.popoverEnabled ? 'ON' : 'OFF';
    if (!state.popoverEnabled && dualPopup) dualPopup.hidePopover();
    savePrefs();
  }

  /** Switch workspace between Table (`list`), Cards (`card`), and Authors Directory. */
  function applyViewMode(mode) {
    state.viewMode = ['card', 'list', 'authors'].includes(mode) ? mode : 'card';
    doc.getElementById('booksSection')?.classList.toggle('is-hidden', state.viewMode === 'authors');
    doc.getElementById('authorsSection')?.classList.toggle('is-hidden', state.viewMode !== 'authors');
    doc.getElementById('tableHeaderRow')?.classList.toggle('is-hidden', state.viewMode !== 'list');
    const container = doc.getElementById('booksContainer');
    if (container) container.className = state.viewMode === 'list' ? 'books-list' : 'books-grid';
    doc.querySelectorAll('[data-view-mode]').forEach((btn) => {
      const active = btn.getAttribute('data-view-mode') === state.viewMode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    syncBulkSelectionUi();
    savePrefs();
  }

  /** Open confirmation modal for duplicate overrides, status resets, Delete DB, or bulk actions. */
  function openConfirmModal(title, message, onConfirm) {
    state.pendingConfirm = onConfirm;
    const tEl = doc.getElementById('confirmTitle'); if (tEl) tEl.textContent = title;
    const mEl = doc.getElementById('confirmMessage'); if (mEl) mEl.textContent = message;
    const modal = doc.getElementById('confirmModal');
    if (modal) { modal.classList.add('is-open'); dualPopup?.positionWindow(modal.querySelector('[data-draggable-window]'), 520, 110); }
  }

  /** Synchronize the Bulk Actions Bar, Select-All checkbox, and `.is-selected` states. */
  function syncBulkSelectionUi() {
    const validIds = new Set(state.allBooks.map((b) => b.id));
    for (const id of Array.from(state.selectedIds)) { if (!validIds.has(id)) state.selectedIds.delete(id); }
    const showBar = state.selectedIds.size > 0 && state.viewMode !== 'authors';
    doc.getElementById('bulkActionBar')?.classList.toggle('is-hidden', !showBar);
    const countEl = doc.getElementById('bulkSelectedCount');
    if (countEl) countEl.textContent = `${state.selectedIds.size} selected`;
    const allCb = doc.getElementById('selectAllBooksCb');
    if (allCb) {
      const vis = state.books.length;
      const selVis = state.books.filter((b) => state.selectedIds.has(b.id)).length;
      allCb.checked = vis > 0 && selVis === vis;
      allCb.indeterminate = selVis > 0 && selVis < vis;
    }
    doc.querySelectorAll('.book-item').forEach((card) => {
      const selected = state.selectedIds.has(card.getAttribute('data-book-card-id'));
      card.classList.toggle('is-selected', selected);
      const cb = card.querySelector('[data-select-book]'); if (cb) cb.checked = selected;
    });
  }

  /** Fetch books and authors via VirtualRouter `/api/v1/*` and re-render all views. */
  async function refreshData() {
    const [allRes, filteredRes, allAuthorsRes, authorsRes] = await Promise.all([
      api.router.dispatch({ method: 'GET', path: '/api/v1/books' }),
      api.router.dispatch({ method: 'GET', path: '/api/v1/books', query: { status: state.statusFilter, genre: state.genreFilter, search: state.searchQuery } }),
      api.router.dispatch({ method: 'GET', path: '/api/v1/authors' }),
      api.router.dispatch({ method: 'GET', path: '/api/v1/authors', query: { search: state.searchQuery } }),
    ]);
    state.allBooks = allRes.status === 200 ? allRes.body.books : [];
    state.books = filteredRes.status === 200 ? filteredRes.body.books : [];
    state.allAuthors = allAuthorsRes.status === 200 ? allAuthorsRes.body.authors : [];
    state.authors = authorsRes.status === 200 ? authorsRes.body.authors : [];
    renderStatsStripDom(doc, computeLibraryStats(state.allBooks, state.allAuthors, api.store.maxBooks), api.store.maxBooks);
    renderGenreOptionsDom(doc, state.allBooks, state.genreFilter);
    renderAuthorDatalistDom(doc, state.allAuthors);
    const booksEl = doc.getElementById('booksContainer');
    if (booksEl) booksEl.innerHTML = renderBooksCollectionHtml(state.books, state.allAuthors, state.selectedIds);
    const authorsEl = doc.getElementById('authorsContainer');
    if (authorsEl) authorsEl.innerHTML = renderAuthorsDirectoryHtml(state.authors);
    const resEl = doc.getElementById('resultsCount');
    if (resEl) {
      const prof = api.databaseService.getProfile();
      resEl.textContent = state.viewMode === 'authors' ? `Showing ${state.authors.length} of ${state.allAuthors.length} authors (${prof} profile)` : `Showing ${state.books.length} of ${state.allBooks.length} books (${prof} profile)`;
    }
    syncBulkSelectionUi();
    if (exportPrint) exportPrint.renderPrintBlocks(state.allBooks, state.allAuthors);
    if (dualPopup) dualPopup.refreshOpenPopup(state.allBooks, state.allAuthors);
  }

  const formActions = createEntityFormActions({ api, state, doc, showToast, openConfirmModal, refreshData, dualPopup });

  /** Apply single or bulk book status transition respecting BR-001 & DEC-005 confirmation. */
  async function setSingleBookStatus(bookId, nextStatus) {
    const res = await api.router.dispatch({ method: 'PUT', path: `/api/v1/books/${encodeURIComponent(bookId)}/status`, body: { status: nextStatus } });
    if (res.status === 409 && res.body.code === 'CONFIRMATION_REQUIRED') {
      openConfirmModal('Reset Completed Book', res.body.error, async () => {
        await api.router.dispatch({ method: 'PUT', path: `/api/v1/books/${encodeURIComponent(bookId)}/status`, body: { status: 'unread', confirm: true } });
        showToast('Book reset to unread (rating cleared)'); await refreshData();
      }); return;
    }
    showToast(res.status >= 400 ? res.body.error : `Status set to ${nextStatus}`); await refreshData();
  }

  /** Apply bulk status change across all selected books. */
  async function runBulkStatus(nextStatus, confirmReset = false) {
    const ids = Array.from(state.selectedIds);
    if (ids.length === 0) return;
    if (nextStatus === 'unread' && !confirmReset && state.allBooks.some((b) => state.selectedIds.has(b.id) && b.status === 'completed')) {
      openConfirmModal('Reset Selected Completed Books', 'Some selected books are completed. Resetting them to unread will clear their ratings. Continue?', () => runBulkStatus('unread', true));
      return;
    }
    let updated = 0; let skipped = 0;
    for (const id of ids) {
      const res = await api.router.dispatch({ method: 'PUT', path: `/api/v1/books/${encodeURIComponent(id)}/status`, body: { status: nextStatus, confirm: confirmReset } });
      if (res.status === 200) updated += 1; else skipped += 1;
    }
    showToast(`Updated ${updated} book(s) to ${nextStatus}${skipped ? ` (${skipped} skipped per BR-001)` : ''}`);
    await refreshData();
  }

  /** Handle delegated filter/profile selects, checkbox multi-select, and JSON file import. */
  async function handleChange(event) {
    const t = event.target;
    if (t.id === 'profileSelect') { state.selectedIds.clear(); api.databaseService.setProfile(t.value); savePrefs(); showToast(`Switched to ${t.value} profile`); await refreshData(); }
    else if (t.id === 'statusFilter') { state.statusFilter = t.value; await refreshData(); }
    else if (t.id === 'genreFilter') { state.genreFilter = t.value; await refreshData(); }
    else if (t.matches('[data-select-book]')) { const id = t.getAttribute('data-select-book'); if (t.checked) state.selectedIds.add(id); else state.selectedIds.delete(id); syncBulkSelectionUi(); }
    else if (t.id === 'selectAllBooksCb') { state.books.forEach((b) => { if (t.checked) state.selectedIds.add(b.id); else state.selectedIds.delete(b.id); }); syncBulkSelectionUi(); }
    else if (t.id === 'importJsonInput' && t.files?.[0] && exportPrint) { await exportPrint.handleImportFile(t.files[0]); t.value = ''; }
  }

  /** Handle search input and automatic debounced Open Library lookups on manual entry. */
  function handleInput(event) {
    const t = event.target;
    if (t.id === 'searchInput') { state.searchQuery = t.value; refreshData(); }
    else if (t.id === 'bookTitleInput' || t.id === 'bookAuthorInput') { win.clearTimeout(state.bookLookupTimer); state.bookLookupTimer = win.setTimeout(formActions.runBookCoverLookup, 550); }
    else if (t.id === 'bookCoverUrlInput') { renderFormImagePreview(doc.getElementById('bookFormCoverPreview'), 'book', t.value, { title: doc.getElementById('bookTitleInput')?.value, author: doc.getElementById('bookAuthorInput')?.value, genre: doc.getElementById('bookGenreInput')?.value }); }
    else if (t.id === 'authorNameInput') { win.clearTimeout(state.authorLookupTimer); state.authorLookupTimer = win.setTimeout(formActions.runAuthorPhotoLookup, 550); }
    else if (t.id === 'authorPhotoUrlInput') { renderFormImagePreview(doc.getElementById('authorFormPhotoPreview'), 'author', t.value, { name: doc.getElementById('authorNameInput')?.value }); }
  }

  /** Handle delegated clicks on status icons, stars, bulk actions, and entity buttons. */
  async function handleEntityClick(el) {
    const sBtn = el.closest('[data-set-status]'); if (sBtn) { await setSingleBookStatus(sBtn.getAttribute('data-book-id'), sBtn.getAttribute('data-set-status')); return true; }
    const bStatus = el.closest('[data-bulk-status]'); if (bStatus) { await runBulkStatus(bStatus.getAttribute('data-bulk-status'), false); return true; }
    const starBtn = el.closest('.inline-star-btn[data-star-value]');
    if (starBtn) {
      const res = await api.router.dispatch({ method: 'PUT', path: `/api/v1/books/${encodeURIComponent(starBtn.getAttribute('data-book-id'))}/rating`, body: { rating: Number(starBtn.getAttribute('data-star-value')) } });
      showToast(res.status >= 400 ? res.body.error : `Rated ${starBtn.getAttribute('data-star-value')}/5 stars`); await refreshData(); return true;
    }
    const clearStar = el.closest('[data-remove-rating]');
    if (clearStar) { await api.router.dispatch({ method: 'PUT', path: `/api/v1/books/${encodeURIComponent(clearStar.getAttribute('data-remove-rating'))}/rating`, body: { rating: null } }); showToast('Rating cleared'); await refreshData(); return true; }
    const refCov = el.closest('[data-refresh-cover]'); if (refCov) { await formActions.refreshBookCover(refCov.getAttribute('data-refresh-cover')); return true; }
    const refPho = el.closest('[data-refresh-author-photo]'); if (refPho) { await formActions.refreshAuthorPhoto(refPho.getAttribute('data-refresh-author-photo')); return true; }
    const edBook = el.closest('[data-edit-book]'); if (edBook) { const b = state.allBooks.find((x) => x.id === edBook.getAttribute('data-edit-book')); if (b) formActions.openBookModal(b); return true; }
    const delBook = el.closest('[data-delete-book]');
    if (delBook) {
      const id = delBook.getAttribute('data-delete-book');
      openConfirmModal('Delete Book', 'Remove this book from the active profile?', async () => { await api.router.dispatch({ method: 'DELETE', path: `/api/v1/books/${encodeURIComponent(id)}` }); state.selectedIds.delete(id); if (dualPopup) dualPopup.closePopup(); showToast('Book deleted'); await refreshData(); });
      return true;
    }
    const edAuth = el.closest('[data-edit-author]'); if (edAuth) { const a = state.allAuthors.find((x) => x.id === edAuth.getAttribute('data-edit-author')); if (a) formActions.openAuthorModal(a); return true; }
    const delAuth = el.closest('[data-delete-author]');
    if (delAuth) { const res = await api.router.dispatch({ method: 'DELETE', path: `/api/v1/authors/${encodeURIComponent(delAuth.getAttribute('data-delete-author'))}` }); showToast(res.status >= 400 ? res.body.error : 'Author deleted'); await refreshData(); return true; }
    return false;
  }

  /** Handle delegated header, Dashboard, bulk bar, toolbar, modal, and Pop-up trigger clicks. */
  async function handleClick(event) {
    const el = event.target;
    if (await handleEntityClick(el)) return;
    const closeModal = el.closest('[data-close-modal]'); if (closeModal) { doc.getElementById(closeModal.getAttribute('data-close-modal'))?.classList.remove('is-open'); return; }
    if (el.closest('#confirmCancelBtn')) { state.pendingConfirm = null; doc.getElementById('confirmModal')?.classList.remove('is-open'); return; }
    if (el.closest('#confirmAcceptBtn')) { const fn = state.pendingConfirm; state.pendingConfirm = null; doc.getElementById('confirmModal')?.classList.remove('is-open'); if (typeof fn === 'function') await fn(); return; }
    if (el.closest('#dashboardToggleBtn')) { applyDashboardOpen(!state.dashboardOpen); return; }
    const viewBtn = el.closest('[data-view-mode]'); if (viewBtn) { applyViewMode(viewBtn.getAttribute('data-view-mode')); await refreshData(); return; }
    const filterAuthor = el.closest('[data-filter-author-name]');
    if (filterAuthor) { state.searchQuery = filterAuthor.getAttribute('data-filter-author-name') || ''; const si = doc.getElementById('searchInput'); if (si) si.value = state.searchQuery; if (state.viewMode === 'authors') applyViewMode('card'); showToast(`Filtered by author: ${state.searchQuery}`); await refreshData(); return; }
    if (el.closest('#bulkSelectAllBtn')) { state.books.forEach((b) => state.selectedIds.add(b.id)); syncBulkSelectionUi(); return; }
    if (el.closest('#bulkClearSelectionBtn')) { state.selectedIds.clear(); syncBulkSelectionUi(); return; }
    if (el.closest('#bulkDeleteBtn')) { const ids = Array.from(state.selectedIds); openConfirmModal('Delete Selected Books', `Permanently delete ${ids.length} selected book(s) from ${api.databaseService.getProfile()}?`, async () => { for (const id of ids) await api.router.dispatch({ method: 'DELETE', path: `/api/v1/books/${encodeURIComponent(id)}` }); state.selectedIds.clear(); showToast(`Deleted ${ids.length} selected book(s)`); await refreshData(); }); return; }
    if (el.closest('#bulkPrintBtn') && exportPrint) { exportPrint.printSelectedBooks(state.allBooks.filter((b) => state.selectedIds.has(b.id)), state.allBooks, state.authors); return; }
    const openPop = el.closest('[data-open-popup]'); if (openPop && dualPopup) { dualPopup.openPopup(openPop.getAttribute('data-open-popup'), state.allBooks, state.allAuthors, openPop); return; }
    if (el.closest('#openAddBookBtn')) { formActions.openBookModal(null); return; }
    if (el.closest('#openAddAuthorBtn')) { formActions.openAuthorModal(null); return; }
    if (el.closest('#manualBookLookupBtn')) { await formActions.runBookCoverLookup(); return; }
    if (el.closest('#manualAuthorLookupBtn')) { await formActions.runAuthorPhotoLookup(); return; }
    if (el.closest('#themeBtn')) { applyTheme(state.theme === 'dark' ? 'light' : 'dark'); return; }
    if (el.closest('#popoverSwitch')) { applyPopoverSwitch(!state.popoverEnabled); return; }
    if (el.closest('#versionBadge')) { doc.getElementById('versionWrap')?.classList.toggle('is-open'); return; }
    doc.getElementById('versionWrap')?.classList.remove('is-open');
    if (el.closest('#clearFiltersBtn')) { state.statusFilter = ''; state.genreFilter = ''; state.searchQuery = ''; ['searchInput', 'statusFilter', 'genreFilter'].forEach((id) => { const f = doc.getElementById(id); if (f) f.value = ''; }); await refreshData(); return; }
    if (el.closest('#restoreSeedBtn')) { openConfirmModal('Restore Demo Books', 'Restore the 120-book & 12-author Open Library demo catalog (including pre-rated classics)?', async () => { state.selectedIds.clear(); await api.router.dispatch({ method: 'POST', path: '/api/v1/database/reset', body: { mode: 'seed' } }); showToast('Demo Books restored'); await refreshData(); }); return; }
    if (el.closest('#clearProfileBtn')) { openConfirmModal('Confirm Delete DB', `Are you sure you want to DELETE ALL books and authors from the ${api.databaseService.getProfile()} database? You can restore them anytime with "Demo Books".`, async () => { state.selectedIds.clear(); await api.router.dispatch({ method: 'POST', path: '/api/v1/database/reset', body: { mode: 'clear' } }); showToast('Database cleared'); await refreshData(); }); return; }
    if (el.closest('#exportJsonBtn') && exportPrint) { await exportPrint.exportJson(); return; }
    if (el.closest('#importJsonBtn')) { doc.getElementById('importJsonInput')?.click(); return; }
    if (el.closest('#downloadHtmlBtn') && exportPrint) { exportPrint.downloadCleanHtml(); return; }
    if (el.closest('#printBtn')) { win.print(); return; }
    const cardEl = el.closest('.book-item');
    if (cardEl && !el.closest('button, select, input, a') && dualPopup) { dualPopup.openPopup(cardEl.getAttribute('data-book-card-id'), state.allBooks, state.allAuthors, cardEl); }
  }

  /** Initialize header metadata, hidden-by-default Dashboard, preferences, and catalog views. */
  async function init() {
    doc.title = `${appMeta.title} — ${appMeta.version}`;
    const hTitle = doc.getElementById('headerTitle'); if (hTitle) hTitle.textContent = appMeta.title;
    const vBadge = doc.getElementById('versionBadge'); if (vBadge) vBadge.textContent = appMeta.version;
    const vTip = doc.getElementById('versionTooltip');
    if (vTip) vTip.innerHTML = `<strong>${escHtml(appMeta.title)} ${escHtml(appMeta.version)}</strong><span class="vt-date">Generated: ${escHtml(appMeta.generatedAt)}</span><span>${escHtml(appMeta.changelog)}</span>`;
    applyDashboardOpen(false);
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
