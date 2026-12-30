import { buildAuthorMiniAvatarMarkup, buildBookCoverMarkup } from './book-views.js';
import { escHtml, renderInlineYellowStars } from './ui-helpers.js';

/**
 * Build the HTML body for the floating non-blocking Book Pop-up window.
 * @param {object} book - Book document.
 * @param {object|null} authorRecord - Linked Author document (for photo avatar & OLID).
 * @returns {string} Safe HTML string.
 */
export function buildBookPopupBodyHtml(book, authorRecord = null) {
  const safeId = escHtml(book.id);
  const completedLine = book.date_completed
    ? `<span>Completed: ${escHtml(book.date_completed.slice(0, 10))}</span>`
    : `<span>Not yet completed</span>`;
  const searchQuery = encodeURIComponent(`${book.title} ${book.author}`);
  const openLibraryLink = `https://openlibrary.org/search?q=${searchQuery}`;

  return (
    `<div class="popup-book-hero">` +
      `<div class="popup-cover">${buildBookCoverMarkup(book)}</div>` +
      `<div class="book-meta">` +
        `<div class="book-badges">` +
          `<span class="badge-pill badge-status-${escHtml(book.status)}">${escHtml(book.status)}</span>` +
          (book.genre ? `<span class="badge-pill badge-genre">${escHtml(book.genre)}</span>` : '') +
        `</div>` +
        `<h4 class="book-title" style="font-size:1.3rem;">${escHtml(book.title)}</h4>` +
        `<div class="book-author-row">` +
          `<span class="author-avatar-mini">${buildAuthorMiniAvatarMarkup(book.author, authorRecord)}</span>` +
          `<span>by <strong class="book-author-name">${escHtml(book.author)}</strong>` +
          (authorRecord?.openlibrary_key ? ` · <code>${escHtml(authorRecord.openlibrary_key)}</code>` : '') +
          `</span>` +
        `</div>` +
        renderInlineYellowStars(book) +
        `<div style="font-size:0.78rem; color:var(--text-muted); display:flex; flex-direction:column; gap:2px; margin-top:4px;">` +
          `<span>Added: ${escHtml(String(book.date_added || '').slice(0, 10))}</span>` +
          completedLine +
        `</div>` +
      `</div>` +
    `</div>` +
    `<div style="display:flex; flex-wrap:wrap; align-items:center; gap:8px; padding-top:12px; border-top:1px solid var(--border-color);">` +
      `<select class="status-select" data-status-book-id="${safeId}" aria-label="Change status for ${escHtml(book.title)}">` +
        `<option value="unread"${book.status === 'unread' ? ' selected' : ''}>Status: Unread</option>` +
        `<option value="reading"${book.status === 'reading' ? ' selected' : ''}>Status: Reading</option>` +
        `<option value="completed"${book.status === 'completed' ? ' selected' : ''}>Status: Completed</option>` +
      `</select>` +
      `<button type="button" class="btn-tactile btn-sm" data-refresh-cover="${safeId}">Refresh Cover</button>` +
      `<button type="button" class="btn-tactile btn-sm" data-edit-book="${safeId}">Edit / Replace URL</button>` +
      `<a class="btn-tactile btn-sm" href="${openLibraryLink}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">Open Library ↗</a>` +
      `<button type="button" class="btn-tactile btn-sm btn-danger" data-delete-book="${safeId}">Delete</button>` +
    `</div>`
  );
}

/**
 * Create the simultaneous Dual Pop-up System (Master HTML Guide v4.0):
 * 1) Solarized hover/focus Popover with Spotlight dimming (non-touch, ON/OFF switch).
 * 2) Floating non-blocking draggable & resizable Pop-up (`Escape` closes, focus restored).
 * @param {object} deps - Injected controller state getter and DOM references.
 * @returns {object} Dual Pop-up public API (`init`, `openPopup`, `closePopup`, `refreshOpenPopup`, `hidePopover`).
 */
export function createDualPopupSystem({ getState, doc = document, win = window }) {
  let activePopupId = null;
  let lastTriggerEl = null;

  const getPopoverEl = () => doc.getElementById('solarPopover');
  const getPopupEl = () => doc.getElementById('floatingPopup');

  /** Dim sibling book cards while highlighting the hovered card (Spotlight effect). */
  function applySpotlight(activeId) {
    doc.querySelectorAll('.book-item').forEach((card) => {
      const isMatch = card.getAttribute('data-book-card-id') === activeId;
      card.classList.toggle('is-spotlight-active', isMatch);
      card.classList.toggle('is-dimmed', !isMatch);
    });
  }

  /** Clear Spotlight dimming classes across all book cards. */
  function clearSpotlight() {
    doc.querySelectorAll('.book-item').forEach((card) => {
      card.classList.remove('is-spotlight-active', 'is-dimmed');
    });
  }

  /** Hide the solarized Popover and clear Spotlight state. */
  function hidePopover() {
    const pop = getPopoverEl();
    if (pop) {
      pop.classList.remove('is-visible');
      pop.setAttribute('aria-hidden', 'true');
    }
    clearSpotlight();
  }

  /** Position the solarized Popover right/left of cursor within viewport bounds. */
  function positionPopoverNearPoint(x, y) {
    const pop = getPopoverEl();
    if (!pop) return;
    const offset = 18;
    const rect = pop.getBoundingClientRect();
    let left = x + offset;
    if (left + rect.width > win.innerWidth - 12) left = Math.max(12, x - rect.width - offset);
    let top = y - 16;
    if (top + rect.height > win.innerHeight - 12) top = Math.max(12, win.innerHeight - rect.height - 12);
    pop.style.left = `${Math.max(12, left)}px`;
    pop.style.top = `${Math.max(12, top)}px`;
  }

  /** Show the solarized Popover for a book ID at screen coordinates `(x, y)`. */
  function showPopoverForBook(bookId, x, y) {
    const state = getState();
    const pop = getPopoverEl();
    if (!state.popoverEnabled || !pop) return;
    const book = state.allBooks.find((item) => item.id === bookId);
    if (!book) return;

    const ratingText = Number.isInteger(book.rating) ? `${book.rating}/5 ★` : 'Not rated yet';
    doc.getElementById('popoverThumb').innerHTML = buildBookCoverMarkup(book);
    doc.getElementById('popoverCat').textContent = `${book.genre || 'General'} · ${book.status.toUpperCase()}`;
    doc.getElementById('popoverTitle').textContent = book.title;
    doc.getElementById('popoverBody').textContent = `by ${book.author} · ${ratingText}`;
    pop.classList.add('is-visible');
    pop.setAttribute('aria-hidden', 'false');
    positionPopoverNearPoint(x, y);
    applySpotlight(bookId);
  }

  /** Clamp floating Pop-up position and dimensions inside the viewport. */
  function clampPopupToViewport() {
    const popup = getPopupEl();
    if (!popup || !popup.classList.contains('is-open')) return;
    const rect = popup.getBoundingClientRect();
    const w = Math.min(rect.width, win.innerWidth - 20);
    const h = Math.min(rect.height, win.innerHeight - 20);
    const left = Math.max(10, Math.min(rect.left, win.innerWidth - w - 10));
    const top = Math.max(10, Math.min(rect.top, win.innerHeight - h - 10));
    popup.style.width = `${w}px`;
    popup.style.height = `${h}px`;
    popup.style.left = `${left}px`;
    popup.style.top = `${top}px`;
  }

  /** Open (or update) the floating non-blocking Book Pop-up window. */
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
    if (!popup.classList.contains('is-open')) {
      popup.classList.add('is-open');
      const initialW = Math.min(580, win.innerWidth - 24);
      popup.style.width = `${initialW}px`;
      popup.style.left = `${Math.max(12, Math.round((win.innerWidth - initialW) / 2))}px`;
      popup.style.top = '76px';
    }
    clampPopupToViewport();
    doc.getElementById('popupCloseBtn')?.focus();
  }

  /** Re-render the open Pop-up when underlying book/author state changes. */
  function refreshOpenPopup(books, authors) {
    if (!activePopupId) return;
    const exists = books.some((item) => item.id === activePopupId);
    if (exists) openPopup(activePopupId, books, authors, null);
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

  /** Attach pointer drag/resize handlers to the floating Pop-up. */
  function bindPopupDragAndResize() {
    const popup = getPopupEl();
    if (!popup) return;
    const handle = doc.getElementById('popupResizeHandle');
    let mode = null;
    let sx = 0; let sy = 0; let sl = 0; let st = 0; let sw = 0; let sh = 0;

    popup.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if (e.target.closest('#popupResizeHandle')) mode = 'resize';
      else if (e.target.closest('#popupHeader') && !e.target.closest('button')) mode = 'drag';
      else return;
      const rect = popup.getBoundingClientRect();
      sx = e.clientX; sy = e.clientY; sl = rect.left; st = rect.top; sw = rect.width; sh = rect.height;
      popup.classList.add('is-dragging');
      (mode === 'resize' && handle ? handle : popup).setPointerCapture(e.pointerId);
    });
    win.addEventListener('pointermove', (e) => {
      if (!mode) return;
      const dx = e.clientX - sx; const dy = e.clientY - sy;
      if (mode === 'drag') { popup.style.left = `${sl + dx}px`; popup.style.top = `${st + dy}px`; clampPopupToViewport(); }
      else {
        popup.style.width = `${Math.max(310, Math.min(win.innerWidth - sl - 12, sw + dx))}px`;
        popup.style.height = `${Math.max(280, Math.min(win.innerHeight - st - 12, sh + dy))}px`;
      }
    });
    win.addEventListener('pointerup', () => { if (!mode) return; mode = null; popup.classList.remove('is-dragging'); });
  }

  /** Bind Popover hover/focus, scroll hiding, resize clamping, and Escape-key close. */
  function init() {
    const container = doc.getElementById('booksContainer');
    if (container) {
      container.addEventListener('pointerover', (e) => {
        if (e.pointerType === 'touch') return;
        const card = e.target.closest('.book-item');
        if (card) showPopoverForBook(card.getAttribute('data-book-card-id'), e.clientX, e.clientY);
      });
      container.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch') return;
        if (e.target.closest('.book-item') && getPopoverEl()?.classList.contains('is-visible')) {
          positionPopoverNearPoint(e.clientX, e.clientY);
        }
      });
      container.addEventListener('pointerout', (e) => {
        if (e.pointerType === 'touch') return;
        const card = e.target.closest('.book-item');
        if (card && (!e.relatedTarget || !card.contains(e.relatedTarget))) hidePopover();
      });
      container.addEventListener('focusin', (e) => {
        const card = e.target.closest('.book-item');
        if (card) { const r = card.getBoundingClientRect(); showPopoverForBook(card.getAttribute('data-book-card-id'), r.right, r.top + 12); }
      });
      container.addEventListener('focusout', (e) => { if (e.target.closest('.book-item')) hidePopover(); });
    }
    doc.getElementById('popupCloseBtn')?.addEventListener('click', closePopup);
    win.addEventListener('scroll', hidePopover, { passive: true });
    win.addEventListener('resize', clampPopupToViewport);
    doc.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const openModal = doc.querySelector('.modal-backdrop.is-open');
      if (openModal) openModal.classList.remove('is-open');
      else if (getPopupEl()?.classList.contains('is-open')) closePopup();
    });
    bindPopupDragAndResize();
  }

  return { init, openPopup, closePopup, refreshOpenPopup, hidePopover };
}
