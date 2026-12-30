import { renderAuthorGhostAvatarSvg, renderBookGhostCoverSvg } from './ghost-svg.js';
import { escHtml, renderInlineYellowStars } from './ui-helpers.js';

/**
 * Render book cover markup (`<img>` with delegated fallback attributes, or Book Ghost Cover SVG).
 * Zero inline `onerror=` attributes (Constitution Section 6 & 9).
 * @param {object} book - Book document.
 * @returns {string} Safe HTML string.
 */
export function buildBookCoverMarkup(book) {
  if (book.cover_url) {
    return (
      `<img src="${escHtml(book.cover_url)}" alt="Cover of ${escHtml(book.title)}" ` +
      `loading="lazy" referrerpolicy="no-referrer" ` +
      `data-fallback-book-id="${escHtml(book.id)}" ` +
      `data-book-title="${escHtml(book.title)}" ` +
      `data-book-author="${escHtml(book.author)}" ` +
      `data-book-genre="${escHtml(book.genre || '')}" />`
    );
  }
  return renderBookGhostCoverSvg(book);
}

/**
 * Render compact author photo avatar (`<img>` with delegated Author Ghost Avatar fallback).
 * @param {string} authorName - Author display name.
 * @param {object|null} authorRecord - Matching author document from `collections.authors`.
 * @returns {string} Safe HTML string.
 */
export function buildAuthorMiniAvatarMarkup(authorName, authorRecord) {
  if (authorRecord && authorRecord.photo_url) {
    return (
      `<img src="${escHtml(authorRecord.photo_url)}" alt="Photo of ${escHtml(authorName)}" ` +
      `loading="lazy" referrerpolicy="no-referrer" ` +
      `data-fallback-author-name="${escHtml(authorName)}" />`
    );
  }
  return renderAuthorGhostAvatarSvg(authorName);
}

/**
 * Render a single book card/row element for Card View or List View.
 * @param {object} book - Book document.
 * @param {Map<string, object>} authorsById - Lookup map of authors keyed by author ID.
 * @returns {string} Safe HTML article string.
 */
export function renderBookItemHtml(book, authorsById) {
  const safeId = escHtml(book.id);
  const authorRecord = authorsById.get(book.author_id) || null;
  const accent = String(book.genre || '').toLowerCase().includes('science') ? '#02598b' : '#b45309';
  const genreBadge = book.genre
    ? `<span class="badge-pill badge-genre">${escHtml(book.genre)}</span>`
    : '';
  const statusClass = `badge-status-${escHtml(book.status)}`;

  return (
    `<article class="book-item" id="card-${safeId}" data-book-card-id="${safeId}" style="--card-accent:${accent};" tabindex="0">` +
      `<div class="book-card-top">` +
        `<div class="cover-col">` +
          `<div class="cover-frame" data-cover-frame="${safeId}">${buildBookCoverMarkup(book)}</div>` +
          `<button type="button" class="btn-tactile btn-sm" data-refresh-cover="${safeId}" title="Reload or search cover on Open Library">Refresh Cover</button>` +
        `</div>` +
        `<div class="book-meta">` +
          `<div class="book-badges">` +
            `<span class="badge-pill ${statusClass}">${escHtml(book.status)}</span>` +
            genreBadge +
          `</div>` +
          `<h3 class="book-title">${escHtml(book.title)}</h3>` +
          `<div class="book-author-row">` +
            `<span class="author-avatar-mini">${buildAuthorMiniAvatarMarkup(book.author, authorRecord)}</span>` +
            `<span>by <strong class="book-author-name">${escHtml(book.author)}</strong></span>` +
          `</div>` +
          renderInlineYellowStars(book) +
        `</div>` +
      `</div>` +
      `<div class="book-footer">` +
        `<select class="status-select" data-status-book-id="${safeId}" aria-label="Reading status for ${escHtml(book.title)}">` +
          `<option value="unread"${book.status === 'unread' ? ' selected' : ''}>Unread</option>` +
          `<option value="reading"${book.status === 'reading' ? ' selected' : ''}>Reading</option>` +
          `<option value="completed"${book.status === 'completed' ? ' selected' : ''}>Completed</option>` +
        `</select>` +
        `<div style="display:flex; gap:6px;">` +
          `<button type="button" class="btn-tactile btn-sm" data-open-popup="${safeId}">Details</button>` +
          `<button type="button" class="btn-tactile btn-sm" data-edit-book="${safeId}">Edit</button>` +
        `</div>` +
      `</div>` +
    `</article>`
  );
}

/**
 * Render the complete Books collection HTML (or empty state if no books match filters).
 * @param {Array<object>} books - Filtered book documents.
 * @param {Array<object>} authors - Author documents for avatar lookup.
 * @returns {string} Safe HTML string.
 */
export function renderBooksCollectionHtml(books, authors = []) {
  if (!books || books.length === 0) {
    return (
      `<div class="empty-state">` +
        `<strong>No books match your current view.</strong>` +
        `<p style="margin:6px 0 0;">Try clearing filters, restoring the 120-book Open Library seed, or adding a new book.</p>` +
      `</div>`
    );
  }
  const authorsById = new Map(authors.map((author) => [author.id, author]));
  return books.map((book) => renderBookItemHtml(book, authorsById)).join('');
}

/**
 * Update the 6-tile reading summary statistics strip in the DOM.
 * @param {Document} doc - Target DOM document.
 * @param {object} stats - Output from `computeLibraryStats`.
 * @param {number} [maxBooks=250] - MVP book cap.
 */
export function renderStatsStripDom(doc, stats, maxBooks = 250) {
  const updates = {
    statTotal: `${stats.total} / ${maxBooks}`,
    statUnread: String(stats.unread),
    statReading: String(stats.reading),
    statCompleted: String(stats.completed),
    statAvgRating: stats.averageRating !== null ? `${stats.averageRating.toFixed(1)}★` : '—',
    statAuthors: String(stats.authorsCount),
  };
  for (const [id, text] of Object.entries(updates)) {
    const el = doc.getElementById(id);
    if (el) el.textContent = text;
  }
}

/**
 * Populate the Genre `<select>` filter options from the active profile's books.
 * @param {Document} doc - Target DOM document.
 * @param {Array<object>} allBooks - All books in the active profile.
 * @param {string} selectedGenre - Currently selected genre filter value.
 */
export function renderGenreOptionsDom(doc, allBooks, selectedGenre) {
  const select = doc.getElementById('genreFilter');
  if (!select) return;
  const genres = Array.from(
    new Set(allBooks.map((book) => book.genre).filter((genre) => typeof genre === 'string' && genre.trim().length > 0)),
  ).sort((a, b) => a.localeCompare(b));

  select.innerHTML =
    `<option value="">All Genres</option>` +
    genres
      .map((genre) => {
        const selected = genre.toLowerCase() === String(selectedGenre || '').toLowerCase() ? ' selected' : '';
        return `<option value="${escHtml(genre)}"${selected}>${escHtml(genre)}</option>`;
      })
      .join('');
}

/**
 * Populate the `<datalist>` autocomplete options for the Book form's Author input.
 * @param {Document} doc - Target DOM document.
 * @param {Array<object>} authors - Active authors list.
 */
export function renderAuthorDatalistDom(doc, authors) {
  const datalist = doc.getElementById('authorDatalist');
  if (!datalist) return;
  datalist.innerHTML = authors.map((author) => `<option value="${escHtml(author.name)}"></option>`).join('');
}

/**
 * Attach capture-phase broken-image Ghost SVG fallbacks and progressive 5-star yellow hover illumination.
 * Zero inline `onerror=` or `onmouseover=` attributes (Constitution Section 6 & 9).
 * @param {Document} doc - Target DOM document.
 */
export function bindStarHoverAndImageFallback(doc) {
  doc.addEventListener('error', (event) => {
    const img = event.target;
    if (!img || img.tagName !== 'IMG') return;
    if (img.hasAttribute('data-fallback-book-id')) {
      img.outerHTML = renderBookGhostCoverSvg({
        title: img.getAttribute('data-book-title') || 'Book',
        author: img.getAttribute('data-book-author') || '',
        genre: img.getAttribute('data-book-genre') || '',
      });
    } else if (img.hasAttribute('data-fallback-author-name')) {
      img.outerHTML = renderAuthorGhostAvatarSvg(img.getAttribute('data-fallback-author-name') || 'Author');
    }
  }, true);

  doc.addEventListener('pointerover', (event) => {
    if (event.pointerType === 'touch') return;
    const starBtn = event.target.closest('.inline-star-btn[data-star-value]');
    if (!starBtn) return;
    const group = starBtn.closest('.inline-stars');
    const bookId = starBtn.getAttribute('data-book-id');
    const val = Number(starBtn.getAttribute('data-star-value'));
    if (!group) return;
    group.classList.add('is-hovering');
    group.querySelectorAll('.inline-star-btn[data-star-value]').forEach((btn) => {
      btn.classList.toggle('is-hover-lit', Number(btn.getAttribute('data-star-value')) <= val);
    });
    const hint = doc.querySelector(`[data-hover-hint="${bookId}"]`);
    if (hint) {
      hint.textContent = `Rate ${val}/5`;
      hint.classList.add('is-active');
    }
  });

  doc.addEventListener('pointerout', (event) => {
    if (event.pointerType === 'touch') return;
    const group = event.target.closest('.inline-stars');
    if (!group || (event.relatedTarget && group.contains(event.relatedTarget))) return;
    group.classList.remove('is-hovering');
    group.querySelectorAll('.inline-star-btn').forEach((btn) => btn.classList.remove('is-hover-lit'));
    const hint = doc.querySelector(`[data-hover-hint="${group.getAttribute('data-stars-group')}"]`);
    if (hint) {
      hint.textContent = '';
      hint.classList.remove('is-active');
    }
  });
}
