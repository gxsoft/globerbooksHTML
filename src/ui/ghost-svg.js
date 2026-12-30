import { escHtml } from './ui-helpers.js';

/**
 * Extract 1 to 2 uppercase initials from an author display name.
 * @param {string} authorName - Full author display name.
 * @returns {string} Uppercase initials (e.g., "IA" for "Isaac Asimov").
 */
export function getAuthorInitials(authorName) {
  const parts = String(authorName ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) {
    return '?';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Truncate text cleanly for SVG typography inside Ghost Cover placeholders.
 * @param {string} text - Raw text string.
 * @param {number} maxLength - Maximum character length.
 * @returns {string} Truncated text.
 */
function truncateLabel(text, maxLength) {
  const clean = String(text ?? '').trim();
  if (clean.length <= maxLength) {
    return clean;
  }
  return `${clean.slice(0, maxLength - 1)}…`;
}

/**
 * Render the dedicated Book Ghost Cover inline SVG when a book cover URL is missing or unreachable (DEC-007, DEC-012).
 * Preserves exact 2:3 book cover symmetry across Card View, List View, Popover, Pop-up, and Print/PDF.
 * @param {{title?: string, author?: string, genre?: string|null}} book - Book metadata.
 * @returns {string} Safe inline SVG markup.
 */
export function renderBookGhostCoverSvg(book = {}) {
  const titleLabel = truncateLabel(book.title || 'Untitled Book', 18);
  const authorLabel = truncateLabel(book.author || 'Unknown Author', 20);
  const genreLabel = truncateLabel(book.genre || 'BOOK COVER', 20).toUpperCase();
  const isSciFi = String(book.genre ?? '').toLowerCase().includes('science');
  const accent = isSciFi ? '#02598b' : '#b45309';
  const softBg = isSciFi ? '#e8f1f7' : '#f7efe3';
  const spineBg = isSciFi ? '#102a43' : '#3b2416';

  return (
    `<svg class="ghost-book-svg" viewBox="0 0 140 210" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Ghost book cover for ${escHtml(book.title || 'book')}">` +
    `<rect width="140" height="210" rx="6" fill="${softBg}"/>` +
    `<rect x="0" y="0" width="16" height="210" fill="${spineBg}"/>` +
    `<rect x="24" y="14" width="104" height="182" rx="4" fill="none" stroke="${accent}" stroke-opacity="0.35" stroke-dasharray="4 3" stroke-width="1.4"/>` +
    `<g transform="translate(49, 44)" fill="none" stroke="${accent}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="0.82">` +
    `<path d="M4 6h18a8 8 0 0 1 8 8v28a6 6 0 0 0-6-6H4z"/>` +
    `<path d="M56 6H38a8 8 0 0 0-8 8v28a6 6 0 0 1 6-6h20z"/>` +
    `</g>` +
    `<text x="76" y="114" text-anchor="middle" font-family="Georgia,serif" font-size="11.5" font-weight="700" fill="#1e293b">${escHtml(titleLabel)}</text>` +
    `<text x="76" y="134" text-anchor="middle" font-family="system-ui,sans-serif" font-size="8.5" font-weight="600" fill="#475569">${escHtml(authorLabel)}</text>` +
    `<rect x="34" y="152" width="84" height="18" rx="9" fill="${accent}" fill-opacity="0.14"/>` +
    `<text x="76" y="164" text-anchor="middle" font-family="system-ui,sans-serif" font-size="7" font-weight="700" fill="${accent}">GHOST COVER</text>` +
    `<text x="76" y="185" text-anchor="middle" font-family="system-ui,sans-serif" font-size="6.5" fill="#64748b">${escHtml(genreLabel)}</text>` +
    `</svg>`
  );
}

/**
 * Render the dedicated Author Ghost Avatar inline SVG when an author photo is missing or unreachable (DEC-012).
 * Visually distinct portrait silhouette + initials badge for Book cards, Author directory, and Forms.
 * @param {string} authorName - Author display name.
 * @returns {string} Safe inline SVG markup.
 */
export function renderAuthorGhostAvatarSvg(authorName = '') {
  const initials = getAuthorInitials(authorName);
  const label = authorName ? `Ghost portrait for ${authorName}` : 'Ghost author portrait';

  return (
    `<svg class="ghost-author-svg" viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escHtml(label)}">` +
    `<circle cx="40" cy="40" r="39" fill="#eef2f6" stroke="#cbd5e1" stroke-width="2"/>` +
    `<circle cx="40" cy="28" r="12" fill="#94a3b8" opacity="0.55"/>` +
    `<path d="M18 66c3-13 12-20 22-20s19 7 22 20" fill="#94a3b8" opacity="0.45"/>` +
    `<circle cx="58" cy="58" r="13" fill="#02598b"/>` +
    `<text x="58" y="62" text-anchor="middle" font-family="system-ui,sans-serif" font-size="9.5" font-weight="800" fill="#ffffff">${escHtml(initials)}</text>` +
    `</svg>`
  );
}
