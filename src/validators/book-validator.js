import { ValidationError } from '../errors/app-error.js';

/** Allowed reading status values (BR-001). */
export const VALID_STATUSES = Object.freeze(['unread', 'reading', 'completed']);

/** MVP maximum number of books per profile (DEC-008). */
export const MAX_BOOKS = 250;

/** Field length limits from spec.md Section 4. */
export const MAX_TITLE_LENGTH = 500;
export const MAX_AUTHOR_LENGTH = 200;
export const MAX_GENRE_LENGTH = 100;
export const MAX_COVER_URL_LENGTH = 2048;
export const MAX_DESCRIPTION_LENGTH = 2000;

/**
 * Convert arbitrary text into a URL-safe lowercase ASCII slug segment.
 * Strips diacritics (e.g., "Julio Cortázar" -> "julio-cortazar").
 * @param {string} rawText - Input string to slugify.
 * @returns {string} Normalized slug segment.
 */
export function slugifySegment(rawText) {
  const normalized = String(rawText ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized || 'item';
}

/**
 * Generate a deterministic slug ID from author and title (DEC-006).
 * @param {string} author - Book author name.
 * @param {string} title - Book title.
 * @returns {string} Deterministic slug ID (e.g., "isaac-asimov--foundation").
 */
export function generateBookId(author, title) {
  return `${slugifySegment(author)}--${slugifySegment(title)}`;
}

/**
 * Build a case-insensitive, trimmed comparison key for duplicate detection (BR-003).
 * @param {string} author - Book author name.
 * @param {string} title - Book title.
 * @returns {string} Canonical duplicate-check key.
 */
export function normalizeBookKey(author, title) {
  const cleanAuthor = String(author ?? '').trim().toLowerCase();
  const cleanTitle = String(title ?? '').trim().toLowerCase();
  return `${cleanAuthor}::${cleanTitle}`;
}

/**
 * Validate and trim a required book title (1..500 chars).
 * @param {unknown} title - Raw title input.
 * @returns {string} Trimmed valid title.
 */
export function validateTitle(title) {
  if (typeof title !== 'string' || title.trim().length === 0) {
    throw new ValidationError('Title is required', 'VALIDATION_ERROR', [
      { field: 'title', message: 'Title is required and must be a non-empty string' },
    ]);
  }
  const trimmed = title.trim();
  if (trimmed.length > MAX_TITLE_LENGTH) {
    throw new ValidationError(
      `Title must not exceed ${MAX_TITLE_LENGTH} characters`,
      'VALIDATION_ERROR',
      [{ field: 'title', message: `Maximum length is ${MAX_TITLE_LENGTH} characters` }],
    );
  }
  return trimmed;
}

/**
 * Validate and trim a required book author (1..200 chars).
 * @param {unknown} author - Raw author input.
 * @returns {string} Trimmed valid author.
 */
export function validateAuthor(author) {
  if (typeof author !== 'string' || author.trim().length === 0) {
    throw new ValidationError('Author is required', 'VALIDATION_ERROR', [
      { field: 'author', message: 'Author is required and must be a non-empty string' },
    ]);
  }
  const trimmed = author.trim();
  if (trimmed.length > MAX_AUTHOR_LENGTH) {
    throw new ValidationError(
      `Author must not exceed ${MAX_AUTHOR_LENGTH} characters`,
      'VALIDATION_ERROR',
      [{ field: 'author', message: `Maximum length is ${MAX_AUTHOR_LENGTH} characters` }],
    );
  }
  return trimmed;
}

/**
 * Validate reading status against BR-001 allowed values.
 * @param {unknown} status - Raw status value.
 * @param {boolean} [defaultToUnread=false] - Whether undefined defaults to "unread".
 * @returns {'unread'|'reading'|'completed'} Validated status.
 */
export function validateStatus(status, defaultToUnread = false) {
  if (status === undefined && defaultToUnread) {
    return 'unread';
  }
  if (typeof status !== 'string' || !VALID_STATUSES.includes(status)) {
    throw new ValidationError(
      `Status must be one of: ${VALID_STATUSES.join(', ')}`,
      'INVALID_STATUS',
      [{ field: 'status', message: `Allowed values: ${VALID_STATUSES.join(', ')}` }],
    );
  }
  return status;
}

/**
 * Validate an optional integer rating between 1 and 5 inclusive (BR-002).
 * @param {unknown} rating - Raw rating value (1..5 or null).
 * @returns {number|null} Validated integer rating or null.
 */
export function validateRating(rating) {
  if (rating === null) {
    return null;
  }
  if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new ValidationError(
      'Rating must be an integer between 1 and 5, or null',
      'INVALID_RATING',
      [{ field: 'rating', message: 'Rating must be an integer from 1 to 5, or null' }],
    );
  }
  return rating;
}

/**
 * Validate an optional HTTPS-only cover URL (BR-004, DEC-009).
 * Rejects http:, javascript:, data:, file:, vbscript:, and malformed URLs.
 * @param {unknown} coverUrl - Raw cover URL input.
 * @returns {string|null} Trimmed valid HTTPS URL or null.
 */
export function validateCoverUrl(coverUrl) {
  if (coverUrl === undefined || coverUrl === null) {
    return null;
  }
  if (typeof coverUrl !== 'string') {
    throw new ValidationError('Cover URL must be a string or null', 'INVALID_COVER_URL', [
      { field: 'cover_url', message: 'Cover URL must be a valid https:// URL or null' },
    ]);
  }
  const trimmed = coverUrl.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length > MAX_COVER_URL_LENGTH) {
    throw new ValidationError(
      `Cover URL must not exceed ${MAX_COVER_URL_LENGTH} characters`,
      'INVALID_COVER_URL',
      [{ field: 'cover_url', message: `Maximum length is ${MAX_COVER_URL_LENGTH} characters` }],
    );
  }
  let parsedUrl;
  try {
    parsedUrl = new URL(trimmed);
  } catch {
    throw new ValidationError('Cover URL must be a valid https:// URL', 'INVALID_COVER_URL', [
      { field: 'cover_url', message: 'Malformed URL' },
    ]);
  }
  if (parsedUrl.protocol !== 'https:' || !parsedUrl.hostname) {
    throw new ValidationError('Cover URL must use the https:// protocol', 'INVALID_COVER_URL', [
      { field: 'cover_url', message: 'Only https:// URLs are permitted' },
    ]);
  }
  return trimmed;
}

/**
 * Validate an optional book genre string (<= 100 chars).
 * @param {unknown} genre - Raw genre input.
 * @returns {string|null} Trimmed genre or null.
 */
export function validateGenre(genre) {
  if (genre === undefined || genre === null) {
    return null;
  }
  if (typeof genre !== 'string') {
    throw new ValidationError('Genre must be a string or null', 'VALIDATION_ERROR', [
      { field: 'genre', message: 'Genre must be a string or null' },
    ]);
  }
  const trimmed = genre.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length > MAX_GENRE_LENGTH) {
    throw new ValidationError(
      `Genre must not exceed ${MAX_GENRE_LENGTH} characters`,
      'VALIDATION_ERROR',
      [{ field: 'genre', message: `Maximum length is ${MAX_GENRE_LENGTH} characters` }],
    );
  }
  return trimmed;
}

/**
 * Validate an optional plain-text field (`description` or `user_notes`) up to `maxLength`.
 * @param {unknown} value - Raw text input.
 * @param {string} fieldName - Field identifier for error reporting.
 * @param {number} [maxLength=2000] - Maximum allowed characters.
 * @returns {string|null} Trimmed text or null.
 */
export function validateOptionalText(value, fieldName, maxLength = MAX_DESCRIPTION_LENGTH) {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new ValidationError(`${fieldName} must be a string or null`, 'VALIDATION_ERROR', [
      { field: fieldName, message: `${fieldName} must be a string or null` },
    ]);
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length > maxLength) {
    throw new ValidationError(
      `${fieldName} must not exceed ${maxLength} characters`,
      'VALIDATION_ERROR',
      [{ field: fieldName, message: `Maximum length is ${maxLength} characters` }],
    );
  }
  return trimmed;
}

/**
 * Validate payload for creating a new book (POST /api/v1/books).
 * @param {unknown} payload - Raw request body.
 * @returns {object} Validated new book fields.
 */
export function validateNewBookInput(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ValidationError('Book payload must be a JSON object', 'VALIDATION_ERROR');
  }
  return {
    title: validateTitle(payload.title),
    author: validateAuthor(payload.author),
    status: validateStatus(payload.status, true),
    genre: validateGenre(payload.genre),
    cover_url: validateCoverUrl(payload.cover_url),
    description: validateOptionalText(payload.description, 'description', MAX_DESCRIPTION_LENGTH),
    user_notes: validateOptionalText(payload.user_notes, 'user_notes', MAX_DESCRIPTION_LENGTH),
    force: Boolean(payload.force),
  };
}

/**
 * Validate payload for updating editable book metadata (PUT /api/v1/books/:id).
 * @param {unknown} payload - Raw update payload.
 * @returns {object} Validated partial update object.
 */
export function validateBookUpdateInput(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ValidationError('Update payload must be a JSON object', 'VALIDATION_ERROR');
  }
  const updates = {};
  if ('title' in payload) updates.title = validateTitle(payload.title);
  if ('author' in payload) updates.author = validateAuthor(payload.author);
  if ('genre' in payload) updates.genre = validateGenre(payload.genre);
  if ('cover_url' in payload) updates.cover_url = validateCoverUrl(payload.cover_url);
  if ('description' in payload) updates.description = validateOptionalText(payload.description, 'description', MAX_DESCRIPTION_LENGTH);
  if ('user_notes' in payload) updates.user_notes = validateOptionalText(payload.user_notes, 'user_notes', MAX_DESCRIPTION_LENGTH);
  if (Object.keys(updates).length === 0) {
    throw new ValidationError(
      'At least one editable field (title, author, genre, cover_url, description, user_notes) must be provided',
      'VALIDATION_ERROR',
    );
  }
  return updates;
}
