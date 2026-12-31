import { describe, expect, it } from 'vitest';
import {
  getAuthorInitials,
  renderAuthorGhostAvatarSvg,
  renderBookGhostCoverSvg,
} from '../../src/ui/ghost-svg.js';
import {
  appendCacheBuster,
  buildSanitizedHtmlDocument,
  computeLibraryStats,
  escHtml,
  formatAuthorLifespan,
  renderInlineYellowStars,
  renderStatusIconBar,
} from '../../src/ui/ui-helpers.js';
import { renderBooksCollectionHtml } from '../../src/ui/book-views.js';
import { renderAuthorsDirectoryHtml, renderFormImagePreview } from '../../src/ui/author-views.js';
import { buildBookPopupBodyHtml } from '../../src/ui/dual-popup.js';
import { buildPrintAnnexHtml, buildPrintIndexHtml } from '../../src/ui/export-print.js';

describe('ui-helpers & dual Ghost SVGs', () => {
  it('escapes XSS characters cleanly in escHtml', () => {
    // Arrange
    const malicious = `<img src=x onerror="alert('xss')">&`;

    // Act
    const safe = escHtml(malicious);

    // Assert
    expect(safe).toBe('&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt;&amp;');
    expect(escHtml(null)).toBe('');
  });

  it('renders distinct Book Ghost Cover SVG and Author Ghost Avatar SVG with XSS escaping', () => {
    // Arrange
    const book = { title: 'Foundation <1>', author: 'Isaac Asimov', genre: 'Science Fiction' };

    // Act
    const bookSvg = renderBookGhostCoverSvg(book);
    const authorSvg = renderAuthorGhostAvatarSvg('Julio Cortázar');
    const singleWordInitials = getAuthorInitials('Borges');
    const emptyInitials = getAuthorInitials('');

    // Assert
    expect(bookSvg).toContain('class="ghost-book-svg"');
    expect(bookSvg).toContain('GHOST COVER');
    expect(bookSvg).toContain('Foundation &lt;1&gt;');
    expect(bookSvg).not.toContain('onerror=');
    expect(authorSvg).toContain('class="ghost-author-svg"');
    expect(authorSvg).toContain('>JC<');
    expect(singleWordInitials).toBe('BO');
    expect(emptyInitials).toBe('?');
  });

  it('renders interactive 5-star yellow inline rating for completed books and locked state for unread/reading books', () => {
    // Arrange
    const completedRated = { id: 'isaac-asimov--foundation', title: 'Foundation', status: 'completed', rating: 4 };
    const completedUnrated = { id: 'jorge-luis-borges--ficciones', title: 'Ficciones', status: 'completed', rating: null };
    const unreadBook = { id: 'ray-bradbury--fahrenheit-451', title: 'Fahrenheit 451', status: 'unread', rating: null };

    // Act
    const ratedHtml = renderInlineYellowStars(completedRated);
    const unratedHtml = renderInlineYellowStars(completedUnrated);
    const lockedHtml = renderInlineYellowStars(unreadBook);

    // Assert
    expect(ratedHtml).toContain('role="radiogroup"');
    expect(ratedHtml).toContain('data-star-value="4"');
    expect(ratedHtml).toContain('aria-checked="true"');
    expect(ratedHtml).toContain('Your rating: 4★');
    expect(ratedHtml).toContain('data-remove-rating="isaac-asimov--foundation"');
    expect(ratedHtml).not.toContain('onclick=');

    expect(unratedHtml).toContain('Rate 1–5★');
    expect(unratedHtml).not.toContain('data-remove-rating');

    expect(lockedHtml).toContain('is-disabled');
    expect(lockedHtml).toContain('Mark as completed to rate');
    expect(lockedHtml).not.toContain('data-star-value');
  });

  it('computes library stats accurately including average rating and remaining capacity', () => {
    // Arrange
    const books = [
      { status: 'unread', rating: null },
      { status: 'reading', rating: null },
      { status: 'completed', rating: 5 },
      { status: 'completed', rating: 4 },
    ];
    const authors = [{ id: 'a1' }, { id: 'a2' }];

    // Act
    const stats = computeLibraryStats(books, authors, 250);
    const emptyStats = computeLibraryStats([], [], 250);

    // Assert
    expect(stats).toEqual({
      total: 4,
      unread: 1,
      reading: 1,
      completed: 2,
      ratedCount: 2,
      averageRating: 4.5,
      authorsCount: 2,
      remainingCapacity: 246,
    });
    expect(emptyStats.averageRating).toBeNull();
  });

  it('appends or replaces _cb cache-buster only on valid HTTPS URLs', () => {
    // Arrange
    const url = 'https://covers.openlibrary.org/b/id/8231991-M.jpg?default=false';

    // Act
    const busted = appendCacheBuster(url, 1700000000);
    const rejectedHttp = appendCacheBuster('http://example.com/a.jpg', 123);
    const rejectedBad = appendCacheBuster('not-a-url', 123);
    const rejectedEmpty = appendCacheBuster(null, 123);

    // Assert
    expect(busted).toBe('https://covers.openlibrary.org/b/id/8231991-M.jpg?default=false&_cb=1700000000');
    expect(rejectedHttp).toBeNull();
    expect(rejectedBad).toBeNull();
    expect(rejectedEmpty).toBeNull();
  });

  it('sanitizes cloned HTML DOM before export and prepends clean DOCTYPE', () => {
    // Arrange — lightweight DOM mock
    const createMockNode = (initialClasses = []) => {
      const classes = new Set(initialClasses);
      const attrs = {};
      return {
        innerHTML: '<div>dynamic</div>',
        textContent: 'Toast msg',
        attrs,
        classList: {
          remove: (...names) => names.forEach((n) => classes.delete(n)),
          has: (n) => classes.has(n),
        },
        removeAttribute: (k) => { delete attrs[k]; },
        setAttribute: (k, v) => { attrs[k] = v; },
      };
    };
    const nodes = {
      '#booksContainer': createMockNode(),
      '#solarPopover': createMockNode(['is-visible']),
      '#floatingPopup': createMockNode(['is-open', 'is-dragging']),
      '#toast': createMockNode(['is-visible']),
      '#searchInput': createMockNode(),
    };
    const dimmedCard = createMockNode(['is-dimmed', 'is-spotlight-active']);
    const cloneRoot = {
      outerHTML: '<html lang="en"><body>clean</body></html>',
      querySelector: (sel) => nodes[sel] ?? null,
      querySelectorAll: () => [dimmedCard],
    };

    // Act
    const html = buildSanitizedHtmlDocument(cloneRoot);

    // Assert
    expect(html.startsWith('<!DOCTYPE html>\n<html lang="en">')).toBe(true);
    expect(nodes['#booksContainer'].innerHTML).toBe('');
    expect(nodes['#solarPopover'].classList.has('is-visible')).toBe(false);
    expect(nodes['#solarPopover'].attrs['aria-hidden']).toBe('true');
    expect(nodes['#floatingPopup'].classList.has('is-open')).toBe(false);
    expect(nodes['#toast'].textContent).toBe('');
    expect(nodes['#searchInput'].attrs.value).toBe('');
    expect(dimmedCard.classList.has('is-dimmed')).toBe(false);
  });

  it('renders Books Collection, Authors Directory, and Form Image Previews with zero inline handlers', () => {
    // Arrange
    const author = {
      id: 'isaac-asimov',
      name: 'Isaac Asimov',
      openlibrary_key: 'OL34221A',
      photo_url: 'https://covers.openlibrary.org/a/olid/OL34221A-M.jpg?default=false',
      bookCount: 1,
    };
    const book = {
      id: 'isaac-asimov--foundation',
      author_id: 'isaac-asimov',
      title: 'Foundation',
      author: 'Isaac Asimov',
      genre: 'Science Fiction',
      status: 'completed',
      rating: 5,
      cover_url: 'https://covers.openlibrary.org/b/id/8231991-M.jpg?default=false',
    };
    const previewEl = { innerHTML: '' };

    // Act
    const booksHtml = renderBooksCollectionHtml([book], [author]);
    const emptyBooksHtml = renderBooksCollectionHtml([], []);
    const authorsHtml = renderAuthorsDirectoryHtml([author, { id: 'no-photo', name: 'New Author', photo_url: null, bookCount: 0 }]);
    const emptyAuthorsHtml = renderAuthorsDirectoryHtml([]);
    renderFormImagePreview(previewEl, 'book', book.cover_url, book);
    const bookImgPreview = previewEl.innerHTML;
    renderFormImagePreview(previewEl, 'author', null, { name: 'New Author' });
    const authorGhostPreview = previewEl.innerHTML;

    // Assert
    expect(booksHtml).toContain('Foundation');
    expect(booksHtml).toContain('data-fallback-book-id="isaac-asimov--foundation"');
    expect(booksHtml).toContain('data-filter-author-name="Isaac Asimov"');
    expect(booksHtml).not.toContain('data-edit-author=');
    expect(booksHtml).toContain('Your rating: 5★');
    expect(booksHtml).not.toContain('onclick=');
    expect(booksHtml).not.toContain('onerror=');
    expect(emptyBooksHtml).toContain('No books match');
    expect(authorsHtml).toContain('OLID: OL34221A');
    expect(authorsHtml).toContain('data-author-avatar-frame="isaac-asimov" data-edit-author="isaac-asimov"');
    expect(authorsHtml).toContain('class="author-name-btn" data-edit-author="isaac-asimov"');
    expect(authorsHtml).toContain('ghost-author-svg');
    expect(emptyAuthorsHtml).toContain('No authors found');
    expect(bookImgPreview).toContain('https://covers.openlibrary.org/b/id/8231991-M.jpg');
    expect(authorGhostPreview).toContain('ghost-author-svg');
  });

  it('renders floating Pop-up body and Print Index/Annex HTML with internal #anexo links', () => {
    // Arrange
    const author = { id: 'isaac-asimov', name: 'Isaac Asimov', openlibrary_key: 'OL34221A', photo_url: null };
    const book = {
      id: 'isaac-asimov--foundation',
      author_id: 'isaac-asimov',
      title: 'Foundation',
      author: 'Isaac Asimov',
      genre: 'Science Fiction',
      status: 'completed',
      rating: 5,
      cover_url: null,
      date_added: '2026-12-30T00:00:00.000Z',
      date_completed: '2026-12-30T02:00:00.000Z',
    };

    // Act
    const popupHtml = buildBookPopupBodyHtml(book, author);
    const indexHtml = buildPrintIndexHtml([book]);
    const annexHtml = buildPrintAnnexHtml([book]);

    // Assert
    expect(popupHtml).toContain('OL34221A');
    expect(popupHtml).toContain('data-refresh-cover="isaac-asimov--foundation"');
    expect(popupHtml).toContain('openlibrary.org/search');
    expect(indexHtml).toContain('href="#anexo-isaac-asimov--foundation"');
    expect(annexHtml).toContain('id="anexo-isaac-asimov--foundation"');
    expect(annexHtml).toContain('href="#card-isaac-asimov--foundation"');
    expect(annexHtml).toContain('href="#printIndex"');
  });

  it('renders 3-icon status bar with tooltips and formats author lifespans', () => {
    // Arrange
    const book = { id: 'isaac-asimov--foundation', title: 'Foundation', status: 'reading' };

    // Act
    const iconsHtml = renderStatusIconBar(book);

    // Assert
    expect(iconsHtml).toContain('data-set-status="unread"');
    expect(iconsHtml).toContain('data-set-status="reading"');
    expect(iconsHtml).toContain('data-set-status="completed"');
    expect(iconsHtml).toContain('title="Unread"');
    expect(iconsHtml).toContain('title="Reading"');
    expect(iconsHtml).toContain('title="Completed"');
    expect(formatAuthorLifespan({ birth_date: '1920', death_date: '1992' })).toBe('1920 – 1992');
    expect(formatAuthorLifespan({ birth_date: '1962', death_date: null })).toBe('1962 – present');
    expect(formatAuthorLifespan(null)).toBe('');
  });
});
