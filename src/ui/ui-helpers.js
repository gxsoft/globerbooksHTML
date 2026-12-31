/** Rounded 5-point star SVG path modeled after docs/catalogo_de_libros_rating_5_estrellas_amarillas.html. */
export const STAR_SVG_PATH =
  'M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3 6.2 20.4l1.1-6.5-4.7-4.6 6.5-.9L12 2.5z';

/** Dynamic container selectors cleared before Download HTML serialization (Master Guide v4.0). */
export const SANITIZE_EMPTY_SELECTORS = Object.freeze([
  '#booksContainer',
  '#authorsContainer',
  '#printCover',
  '#printIndex',
  '#printAnnex',
]);

/** Transient UI state classes stripped before Download HTML serialization. */
export const SANITIZE_TRANSIENT_CLASSES = Object.freeze([
  'is-dimmed',
  'is-spotlight-active',
  'is-open',
  'is-visible',
  'is-dragging',
  'is-hovering',
  'is-hover-lit',
]);

/**
 * Escape arbitrary dynamic text for safe HTML injection (XSS prevention, Constitution Section 9).
 * @param {unknown} rawValue - Dynamic text value.
 * @returns {string} HTML-escaped string.
 */
export function escHtml(rawValue) {
  return String(rawValue ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Compute aggregate reading progress and capacity metrics for the active profile.
 * @param {Array<object>} books - Active books list.
 * @param {Array<object>} [authors=[]] - Active authors list.
 * @param {number} [maxBooks=250] - MVP book capacity cap.
 * @returns {{total: number, unread: number, reading: number, completed: number, ratedCount: number, averageRating: number|null, authorsCount: number, remainingCapacity: number}}
 */
export function computeLibraryStats(books = [], authors = [], maxBooks = 250) {
  let unread = 0;
  let reading = 0;
  let completed = 0;
  let ratedCount = 0;
  let ratingSum = 0;

  for (const book of books) {
    if (book.status === 'unread') unread += 1;
    else if (book.status === 'reading') reading += 1;
    else if (book.status === 'completed') completed += 1;

    if (Number.isInteger(book.rating) && book.rating >= 1 && book.rating <= 5) {
      ratedCount += 1;
      ratingSum += book.rating;
    }
  }

  return {
    total: books.length,
    unread,
    reading,
    completed,
    ratedCount,
    averageRating: ratedCount > 0 ? Math.round((ratingSum / ratedCount) * 10) / 10 : null,
    authorsCount: authors.length,
    remainingCapacity: Math.max(0, maxBooks - books.length),
  };
}

/**
 * Render the 5-star yellow inline rating component (#f5c518) per DEC-013 & BR-002.
 * Interactive on "completed" books (1-click 1..5, hover hint, × clear pill);
 * attenuated/disabled with tooltip "Mark as completed to rate" on "unread" / "reading" books.
 * @param {{id: string, title: string, status: string, rating: number|null}} book - Book document.
 * @returns {string} Safe HTML string for the inline star rating row.
 */
export function renderInlineYellowStars(book) {
  const safeId = escHtml(book.id);
  const safeTitle = escHtml(book.title);
  const isCompleted = book.status === 'completed';
  const currentRating = Number.isInteger(book.rating) ? book.rating : 0;

  if (!isCompleted) {
    let lockedStars = '';
    for (let star = 1; star <= 5; star += 1) {
      lockedStars +=
        `<span class="inline-star-btn is-locked" aria-hidden="true">` +
        `<svg viewBox="0 0 24 24"><path d="${STAR_SVG_PATH}"/></svg></span>`;
    }
    return (
      `<div class="ol-rating-row">` +
      `<div class="inline-stars is-disabled" role="group" aria-label="Rating locked for ${safeTitle}" title="Mark as completed to rate">${lockedStars}</div>` +
      `<span class="inline-locked-hint" title="Mark as completed to rate">Mark as completed to rate</span>` +
      `</div>`
    );
  }

  let buttonsHtml = '';
  for (let star = 1; star <= 5; star += 1) {
    const isFilled = star <= currentRating;
    const isChecked = currentRating === star;
    const starLabel = star === 1 ? '1 star' : `${star} stars`;
    buttonsHtml +=
      `<button type="button" class="inline-star-btn${isFilled ? ' is-filled' : ''}" ` +
      `role="radio" aria-checked="${isChecked ? 'true' : 'false'}" ` +
      `aria-label="Rate ${safeTitle} ${starLabel}" title="Rate ${star}/5" ` +
      `data-book-id="${safeId}" data-star-value="${star}">` +
      `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR_SVG_PATH}"/></svg></button>`;
  }

  const ratingBadge =
    currentRating > 0
      ? `<span class="inline-user-pill">Your rating: ${currentRating}★` +
        `<button type="button" class="inline-remove-vote" data-remove-rating="${safeId}" ` +
        `aria-label="Clear rating for ${safeTitle}" title="Clear rating">×</button></span>`
      : `<span class="inline-rating-prompt">Rate 1–5★</span>`;

  return (
    `<div class="ol-rating-row">` +
    `<div class="inline-stars" role="radiogroup" aria-label="Rate ${safeTitle} from 1 to 5 stars" data-stars-group="${safeId}">${buttonsHtml}</div>` +
    `<span class="inline-hover-hint" data-hover-hint="${safeId}" aria-live="polite"></span>` +
    `${ratingBadge}` +
    `</div>`
  );
}

/**
 * Render the 3 clickable SVG Status Icon buttons with tooltips (Unread, Reading, Completed — DEC-015).
 * Replaces the status `<select>` dropdown across Cards, Table rows, and Book Pop-up.
 * @param {{id: string, title: string, status: string}} book - Book document.
 * @returns {string} Safe HTML string.
 */
export function renderStatusIconBar(book) {
  const safeId = escHtml(book.id);
  const safeTitle = escHtml(book.title);
  const icons = [
    {
      status: 'unread',
      label: 'Unread',
      svg: '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>',
    },
    {
      status: 'reading',
      label: 'Reading',
      svg: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path>',
    },
    {
      status: 'completed',
      label: 'Completed',
      svg: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline>',
    },
  ];
  const buttons = icons
    .map((item) => {
      const active = book.status === item.status;
      return (
        `<button type="button" class="status-icon-btn${active ? ' is-active' : ''}" ` +
        `data-set-status="${item.status}" data-book-id="${safeId}" ` +
        `title="${item.label}" aria-label="Mark ${safeTitle} as ${item.label}" ` +
        `aria-pressed="${active ? 'true' : 'false'}">` +
        `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${item.svg}</svg>` +
        `</button>`
      );
    })
    .join('');
  return `<div class="status-icon-group" role="group" aria-label="Reading status for ${safeTitle}">${buttons}</div>`;
}

/**
 * Format an author lifespan string (e.g., "1920 – 1992" or "1962 – present").
 * @param {object|null} author - Author document.
 * @returns {string} Human-readable lifespan label or empty string.
 */
export function formatAuthorLifespan(author) {
  if (!author) return '';
  const birth = author.birth_date ? String(author.birth_date).trim() : '';
  const death = author.death_date ? String(author.death_date).trim() : '';
  if (birth && death) return `${birth} – ${death}`;
  if (birth) return `${birth} – present`;
  return '';
}

/**
 * Append or replace a `_cb` cache-busting query parameter on a valid HTTPS URL (for Refresh Cover/Photo).
 * @param {string|null} rawUrl - Existing HTTPS image URL.
 * @param {number} [timestamp=Date.now()] - Cache-busting numeric token.
 * @returns {string|null} Cache-busted HTTPS URL or null if invalid.
 */
export function appendCacheBuster(rawUrl, timestamp = Date.now()) {
  if (typeof rawUrl !== 'string' || rawUrl.trim().length === 0) {
    return null;
  }
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') {
      return null;
    }
    parsed.searchParams.set('_cb', String(timestamp));
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Sanitize a cloned HTML root element before serializing a clean downloadable HTML file (Master Guide v4.0).
 * @param {Element} cloneRoot - Cloned documentElement (or compatible DOM mock).
 * @returns {Element} Sanitized clone root.
 */
export function sanitizeHtmlCloneForExport(cloneRoot) {
  for (const selector of SANITIZE_EMPTY_SELECTORS) {
    const container = cloneRoot.querySelector(selector);
    if (container) {
      container.innerHTML = '';
    }
  }

  for (const selector of ['#solarPopover', '#floatingPopup', '#fallbackModal', '#bookFormModal', '#authorFormModal', '#confirmModal']) {
    const panel = cloneRoot.querySelector(selector);
    if (panel) {
      panel.classList.remove('is-open', 'is-visible', 'is-dragging');
      panel.removeAttribute('style');
      panel.removeAttribute('data-positioned');
      if (selector === '#solarPopover') {
        panel.setAttribute('aria-hidden', 'true');
      }
      const innerWin = panel.querySelector?.('[data-draggable-window]');
      if (innerWin) {
        innerWin.classList.remove('is-dragging');
        innerWin.removeAttribute('style');
        innerWin.removeAttribute('data-positioned');
      }
    }
  }

  const toast = cloneRoot.querySelector('#toast');
  if (toast) {
    toast.classList.remove('is-visible');
    toast.textContent = '';
  }

  const searchInput = cloneRoot.querySelector('#searchInput');
  if (searchInput) {
    searchInput.setAttribute('value', '');
  }

  const transientNodes = cloneRoot.querySelectorAll(
    SANITIZE_TRANSIENT_CLASSES.map((cls) => `.${cls}`).join(', '),
  );
  for (const node of transientNodes) {
    node.classList.remove(...SANITIZE_TRANSIENT_CLASSES);
  }
  return cloneRoot;
}

/**
 * Produce a complete clean standalone HTML string without literal DOCTYPE inside `<script>` (v4.0 rule).
 * @param {Element} cloneRoot - Cloned documentElement.
 * @returns {string} Complete HTML document string.
 */
export function buildSanitizedHtmlDocument(cloneRoot) {
  const sanitized = sanitizeHtmlCloneForExport(cloneRoot);
  return '<' + '!DOCTYPE html>\n' + sanitized.outerHTML;
}
