import { buildAuthorMiniAvatarMarkup, buildBookCoverMarkup } from './book-views.js';
import { buildAuthorAvatarLgMarkup } from './author-views.js';
import { escHtml, formatAuthorLifespan, renderInlineYellowStars, renderStatusIconBar } from './ui-helpers.js';

/**
 * Build the HTML body for the floating non-blocking Book Pop-up window (with descriptions & 3-icon status).
 * @param {object} book - Book document.
 * @param {object|null} authorRecord - Linked Author document (for photo avatar, lifespan & OLID).
 * @returns {string} Safe HTML string.
 */
export function buildBookPopupBodyHtml(book, authorRecord = null) {
  const safeId = escHtml(book.id);
  const safeAuthor = escHtml(book.author);
  const lifespan = formatAuthorLifespan(authorRecord);
  const completedLine = book.date_completed
    ? `<span>Completed: ${escHtml(book.date_completed.slice(0, 10))}</span>`
    : `<span>Not yet completed</span>`;
  const openLibraryLink = `https://openlibrary.org/search?q=${encodeURIComponent(`${book.title} ${book.author}`)}`;
  const olDesc = book.description
    ? `<div class="popup-desc-box"><strong>Open Library Description:</strong><p style="margin:4px 0 0;">${escHtml(book.description)}</p></div>`
    : `<div class="popup-desc-box" style="color:var(--text-muted);">No Open Library synopsis stored yet. Click <strong>Edit / Notes</strong> to add one.</div>`;
  const userNotes = book.user_notes
    ? `<div class="popup-desc-box" style="border-left:3px solid var(--ol-blue);"><strong>My Personal Notes:</strong><p style="margin:4px 0 0;">${escHtml(book.user_notes)}</p></div>`
    : '';

  return (
    `<div class="popup-book-hero">` +
      `<div class="popup-cover">${buildBookCoverMarkup(book)}</div>` +
      `<div class="book-meta">` +
        `<div class="book-badges">` +
          `<span class="badge-pill badge-status-${escHtml(book.status)}">${escHtml(book.status)}</span>` +
          (book.genre ? `<span class="badge-pill badge-genre">${escHtml(book.genre)}</span>` : '') +
        `</div>` +
        `<h4 class="book-title" style="font-size:1.28rem;">${escHtml(book.title)}</h4>` +
        `<div class="book-author-row">` +
          `<button type="button" class="book-author-trigger" data-edit-author="${escHtml(book.author_id || '')}" data-popover-author-id="${escHtml(book.author_id || '')}" title="Click to edit ${safeAuthor}">` +
            `<span class="author-avatar-mini">${buildAuthorMiniAvatarMarkup(book.author, authorRecord)}</span>` +
            `<span>by <strong class="book-author-name">${safeAuthor}</strong>` +
            (lifespan ? ` (${escHtml(lifespan)})` : '') +
            (authorRecord?.openlibrary_key ? ` · <code>${escHtml(authorRecord.openlibrary_key)}</code>` : '') +
            `</span>` +
          `</button>` +
          `<button type="button" class="author-filter-chip" data-filter-author-name="${safeAuthor}" title="Filter books by ${safeAuthor}" aria-label="Filter books by ${safeAuthor}">` +
            `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>` +
          `</button>` +
        `</div>` +
        renderInlineYellowStars(book) +
        `<div style="font-size:0.77rem; color:var(--text-muted); display:flex; flex-direction:column; gap:2px; margin-top:4px;">` +
          `<span>Added: ${escHtml(String(book.date_added || '').slice(0, 10))}</span>` +
          completedLine +
        `</div>` +
      `</div>` +
    `</div>` +
    olDesc +
    userNotes +
    `<div style="display:flex; flex-wrap:wrap; align-items:center; gap:8px; padding-top:12px; border-top:1px solid var(--border-color);">` +
      renderStatusIconBar(book) +
      `<button type="button" class="btn-tactile btn-sm" data-refresh-cover="${safeId}">Refresh Cover</button>` +
      `<button type="button" class="btn-tactile btn-sm" data-edit-book="${safeId}">Edit / Notes</button>` +
      `<a class="btn-tactile btn-sm" href="${openLibraryLink}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">Open Library ↗</a>` +
      `<button type="button" class="btn-tactile btn-sm btn-danger" data-delete-book="${safeId}">Delete</button>` +
    `</div>`
  );
}

/**
 * Create the simultaneous Dual Pop-up System (Master HTML Guide v4.0 + v1.2 Context-Aware Popover):
 * 1) Book Cover/Title hover -> Book Popover (Open Library description + User notes + Spotlight).
 * 2) Author Name/Avatar hover -> Author Popover (Portrait, Lifespan birth–death, Short biography).
 * 3) Click -> Floating non-blocking draggable & resizable Pop-up.
 * @param {object} deps - Injected controller state getter and DOM references.
 * @returns {object} Dual Pop-up public API.
 */
export function createDualPopupSystem({ getState, doc = document, win = window }) {
  let activePopupId = null;
  let lastTriggerEl = null;

  const getPopoverEl = () => doc.getElementById('solarPopover');
  const getPopupEl = () => doc.getElementById('floatingPopup');

  /** Dim sibling book cards while highlighting the active card (Spotlight effect). */
  function applySpotlight(activeId) {
    doc.querySelectorAll('.book-item').forEach((card) => {
      const match = card.getAttribute('data-book-card-id') === activeId;
      card.classList.toggle('is-spotlight-active', match);
      card.classList.toggle('is-dimmed', !match);
    });
  }

  /** Clear Spotlight dimming classes and hide the solarized Popover. */
  function clearSpotlight() {
    doc.querySelectorAll('.book-item').forEach((card) => card.classList.remove('is-spotlight-active', 'is-dimmed'));
  }

  /** Hide the solarized Popover and clear Spotlight state. */
  function hidePopover() {
    const pop = getPopoverEl();
    if (pop) { pop.classList.remove('is-visible'); pop.setAttribute('aria-hidden', 'true'); }
    clearSpotlight();
  }

  /** Position the solarized Popover right/left of cursor within viewport bounds. */
  function positionPopoverNearPoint(x, y) {
    const pop = getPopoverEl();
    if (!pop) return;
    const rect = pop.getBoundingClientRect();
    let left = x + 18;
    if (left + rect.width > win.innerWidth - 12) left = Math.max(12, x - rect.width - 18);
    let top = y - 16;
    if (top + rect.height > win.innerHeight - 12) top = Math.max(12, win.innerHeight - rect.height - 12);
    pop.style.left = `${Math.max(12, left)}px`;
    pop.style.top = `${Math.max(12, top)}px`;
  }

  /** Show the Book Popover with Open Library description & personal User notes (DEC-014). */
  function showPopoverForBook(bookId, x, y) {
    const state = getState();
    const pop = getPopoverEl();
    if (!state.popoverEnabled || !pop) return;
    const book = state.allBooks.find((item) => item.id === bookId);
    if (!book) return;

    const thumb = doc.getElementById('popoverThumb');
    thumb.classList.remove('is-author-thumb');
    thumb.innerHTML = buildBookCoverMarkup(book);
    const ratingText = Number.isInteger(book.rating) ? ` · ${book.rating}/5 ★` : '';
    doc.getElementById('popoverCat').textContent = `${book.genre || 'Book'} · ${book.status.toUpperCase()}${ratingText}`;
    doc.getElementById('popoverTitle').textContent = book.title;
    const descHtml = book.description
      ? `<p style="margin:0;">${escHtml(book.description)}</p>`
      : `<p style="margin:0;">by ${escHtml(book.author)} — Open Library synopsis pending.</p>`;
    const notesHtml = book.user_notes
      ? `<div class="popover-notes"><strong>My Notes:</strong> ${escHtml(book.user_notes)}</div>`
      : '';
    doc.getElementById('popoverBody').innerHTML = descHtml + notesHtml;
    doc.getElementById('popoverHint').textContent = 'Click book or Details to open floating Pop-up';
    pop.classList.add('is-visible');
    pop.setAttribute('aria-hidden', 'false');
    positionPopoverNearPoint(x, y);
    applySpotlight(bookId);
  }

  /** Show the Author Popover with lifespan (`birth_date – death_date`) & brief biography (DEC-014). */
  function showPopoverForAuthor(authorId, x, y) {
    const state = getState();
    const pop = getPopoverEl();
    if (!state.popoverEnabled || !pop) return;
    const author = (state.allAuthors || state.authors).find((item) => item.id === authorId);
    if (!author) return;

    const thumb = doc.getElementById('popoverThumb');
    thumb.classList.add('is-author-thumb');
    thumb.innerHTML = buildAuthorAvatarLgMarkup(author);
    const lifespan = formatAuthorLifespan(author);
    doc.getElementById('popoverCat').textContent = `AUTHOR${lifespan ? ` · ${lifespan}` : ''}`;
    doc.getElementById('popoverTitle').textContent = author.name;
    const bioText = author.summary || `Cataloged author on Open Library (${author.openlibrary_key || 'local entry'}).`;
    doc.getElementById('popoverBody').innerHTML = `<p style="margin:0;">${escHtml(bioText)}</p>`;
    doc.getElementById('popoverHint').textContent = 'Click author photo or name to open Edit Author';
    pop.classList.add('is-visible');
    pop.setAttribute('aria-hidden', 'false');
    positionPopoverNearPoint(x, y);
    clearSpotlight();
  }

  let topZIndex = 100;

  /** Bring a floating window to the front and center/clamp it inside the viewport. */
  function positionWindow(winEl, defaultWidth, defaultTop = 72) {
    if (!winEl) return;
    topZIndex += 1;
    winEl.style.zIndex = String(topZIndex);
    if (!winEl.dataset.positioned) {
      const w = Math.min(defaultWidth, win.innerWidth - 24);
      winEl.style.width = `${w}px`;
      winEl.style.left = `${Math.max(12, Math.round((win.innerWidth - w) / 2))}px`;
      winEl.style.top = `${defaultTop}px`;
      winEl.dataset.positioned = '1';
    }
    clampWindowToViewport(winEl);
  }

  /** Clamp any open draggable window inside viewport bounds. */
  function clampWindowToViewport(winEl) {
    if (!winEl) return;
    const rect = winEl.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const w = Math.min(rect.width, win.innerWidth - 20);
    const h = Math.min(rect.height, win.innerHeight - 20);
    winEl.style.width = `${w}px`;
    winEl.style.height = `${h}px`;
    winEl.style.left = `${Math.max(10, Math.min(rect.left, win.innerWidth - w - 10))}px`;
    winEl.style.top = `${Math.max(10, Math.min(rect.top, win.innerHeight - h - 10))}px`;
  }

  /** Clamp every currently visible draggable window on viewport resize. */
  function clampAllWindows() {
    doc.querySelectorAll('[data-draggable-window]').forEach((el) => clampWindowToViewport(el));
  }

  /** Open (or refresh) the floating non-blocking Book Pop-up window. */
  function openPopup(bookId, books, authors, triggerEl = null) {
    const popup = getPopupEl();
    const book = books.find((item) => item.id === bookId);
    if (!popup || !book) return;
    activePopupId = bookId;
    if (triggerEl) lastTriggerEl = triggerEl;
    const authorRecord = authors.find((a) => a.id === book.author_id) || null;
    doc.getElementById('popupTitle').textContent = `${book.title} — ${book.author}`;
    doc.getElementById('popupBody').innerHTML = buildBookPopupBodyHtml(book, authorRecord);
    const footerId = doc.getElementById('popupFooterId');
    if (footerId) footerId.textContent = book.id;
    popup.classList.add('is-open');
    positionWindow(popup, 600, 72);
    doc.getElementById('popupCloseBtn')?.focus();
  }

  /** Re-render the open Pop-up when underlying book/author state changes. */
  function refreshOpenPopup(books, authors) {
    if (!activePopupId) return;
    if (books.some((item) => item.id === activePopupId)) openPopup(activePopupId, books, authors, null);
    else closePopup();
  }

  /** Close the floating Pop-up and restore focus to the triggering element. */
  function closePopup() {
    const popup = getPopupEl();
    if (!popup) return;
    popup.classList.remove('is-open');
    activePopupId = null;
    if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') lastTriggerEl.focus();
  }

  /** Attach delegated drag & resize handlers to ALL `[data-draggable-window]` elements (DEC-017). */
  function bindAllWindowsDragAndResize() {
    let activeWin = null; let mode = null; let sx = 0; let sy = 0; let sl = 0; let st = 0; let sw = 0; let sh = 0;
    doc.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const targetWin = e.target.closest('[data-draggable-window]');
      if (!targetWin) return;
      topZIndex += 1; targetWin.style.zIndex = String(topZIndex);
      if (e.target.closest('[data-resize-handle]')) mode = 'resize';
      else if (e.target.closest('[data-drag-handle]') && !e.target.closest('button, input, select, textarea, a')) mode = 'drag';
      else return;
      activeWin = targetWin;
      const rect = activeWin.getBoundingClientRect();
      sx = e.clientX; sy = e.clientY; sl = rect.left; st = rect.top; sw = rect.width; sh = rect.height;
      activeWin.style.left = `${sl}px`; activeWin.style.top = `${st}px`; activeWin.dataset.positioned = '1';
      activeWin.classList.add('is-dragging');
      e.target.setPointerCapture?.(e.pointerId); e.preventDefault();
    });
    win.addEventListener('pointermove', (e) => {
      if (!mode || !activeWin) return;
      const dx = e.clientX - sx; const dy = e.clientY - sy;
      if (mode === 'drag') { activeWin.style.left = `${sl + dx}px`; activeWin.style.top = `${st + dy}px`; clampWindowToViewport(activeWin); }
      else { activeWin.style.width = `${Math.max(310, Math.min(win.innerWidth - sl - 12, sw + dx))}px`; activeWin.style.height = `${Math.max(190, Math.min(win.innerHeight - st - 12, sh + dy))}px`; }
    });
    win.addEventListener('pointerup', () => { if (!mode || !activeWin) return; activeWin.classList.remove('is-dragging'); mode = null; activeWin = null; });
  }

  /** Bind context-aware Book/Author Popover hover/focus, scroll hiding, resize clamping, and Escape-key close. */
  function init() {
    doc.addEventListener('pointerover', (e) => {
      if (e.pointerType === 'touch') return;
      const authorTrigger = e.target.closest('[data-popover-author-id]');
      if (authorTrigger) { showPopoverForAuthor(authorTrigger.getAttribute('data-popover-author-id'), e.clientX, e.clientY); return; }
      const bookTrigger = e.target.closest('[data-popover-book-id]');
      if (bookTrigger) { showPopoverForBook(bookTrigger.getAttribute('data-popover-book-id'), e.clientX, e.clientY); }
    });
    doc.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      if (getPopoverEl()?.classList.contains('is-visible') && (e.target.closest('[data-popover-book-id]') || e.target.closest('[data-popover-author-id]'))) {
        positionPopoverNearPoint(e.clientX, e.clientY);
      }
    });
    doc.addEventListener('pointerout', (e) => {
      if (e.pointerType === 'touch') return;
      const trigger = e.target.closest('[data-popover-book-id], [data-popover-author-id]');
      if (trigger && (!e.relatedTarget || !trigger.contains(e.relatedTarget))) hidePopover();
    });
    doc.getElementById('popupCloseBtn')?.addEventListener('click', closePopup);
    win.addEventListener('scroll', hidePopover, { passive: true });
    win.addEventListener('resize', clampAllWindows);
    doc.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const openBackdrop = doc.querySelector('.modal-backdrop.is-open');
      if (openBackdrop) { openBackdrop.classList.remove('is-open'); return; }
      const openForm = doc.querySelector('.floating-form-window.is-open');
      if (openForm) { openForm.classList.remove('is-open'); return; }
      if (getPopupEl()?.classList.contains('is-open')) closePopup();
    });
    bindAllWindowsDragAndResize();
  }

  return { init, openPopup, closePopup, refreshOpenPopup, hidePopover, positionWindow };
}
