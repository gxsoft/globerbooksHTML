import { ValidationError } from '../errors/app-error.js';
import { slugifySegment, validateOptionalText } from './book-validator.js';

/** Field length limits for Author documents (spec.md Section 4). */
export const MAX_AUTHOR_NAME_LENGTH = 200;
export const MAX_OPENLIBRARY_KEY_LENGTH = 40;
export const MAX_PHOTO_URL_LENGTH = 2048;
export const MAX_LIFESPAN_LENGTH = 40;
export const MAX_AUTHOR_SUMMARY_LENGTH = 1000;

/**
 * Generate a deterministic slug ID from an author name (DEC-011).
 * @param {string} name - Author display name.
 * @returns {string} Normalized author slug ID (e.g., "isaac-asimov").
 */
export function generateAuthorId(name) {
  return slugifySegment(name);
}

/**
 * Build a case-insensitive, trimmed comparison key for author uniqueness (BR-005).
 * @param {string} name - Author display name.
 * @returns {string} Canonical duplicate-check key.
 */
export function normalizeAuthorKey(name) {
  return String(name ?? '').trim().toLowerCase();
}

/**
 * Validate and trim a required author name (1..200 chars).
 * @param {unknown} name - Raw author name input.
 * @returns {string} Trimmed valid author name.
 */
export function validateAuthorName(name) {
  if (typeof name !== 'string' || name.trim().length === 0) {
    throw new ValidationError('Author name is required', 'VALIDATION_ERROR', [
      { field: 'name', message: 'Author name is required and must be a non-empty string' },
    ]);
  }
  const trimmed = name.trim();
  if (trimmed.length > MAX_AUTHOR_NAME_LENGTH) {
    throw new ValidationError(
      `Author name must not exceed ${MAX_AUTHOR_NAME_LENGTH} characters`,
      'VALIDATION_ERROR',
      [{ field: 'name', message: `Maximum length is ${MAX_AUTHOR_NAME_LENGTH} characters` }],
    );
  }
  return trimmed;
}

/**
 * Validate an optional Open Library author key (e.g., "OL34221A").
 * @param {unknown} rawKey - Raw Open Library key candidate.
 * @returns {string|null} Trimmed key or null.
 */
export function validateOpenLibraryKey(rawKey) {
  if (rawKey === undefined || rawKey === null) {
    return null;
  }
  if (typeof rawKey !== 'string') {
    throw new ValidationError('Open Library key must be a string or null', 'VALIDATION_ERROR', [
      { field: 'openlibrary_key', message: 'Open Library key must be a string or null' },
    ]);
  }
  const trimmed = rawKey.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length > MAX_OPENLIBRARY_KEY_LENGTH || !/^[A-Za-z0-9_-]+$/.test(trimmed)) {
    throw new ValidationError('Open Library key format is invalid', 'VALIDATION_ERROR', [
      { field: 'openlibrary_key', message: 'Use an alphanumeric Open Library key (e.g., OL34221A)' },
    ]);
  }
  return trimmed;
}

/**
 * Validate an optional HTTPS-only author photo URL (BR-004, DEC-009).
 * Rejects http:, javascript:, data:, file:, vbscript:, and malformed URLs.
 * @param {unknown} photoUrl - Raw photo URL input.
 * @returns {string|null} Trimmed valid HTTPS URL or null.
 */
export function validatePhotoUrl(photoUrl) {
  if (photoUrl === undefined || photoUrl === null) {
    return null;
  }
  if (typeof photoUrl !== 'string') {
    throw new ValidationError('Photo URL must be a string or null', 'INVALID_PHOTO_URL', [
      { field: 'photo_url', message: 'Photo URL must be a valid https:// URL or null' },
    ]);
  }
  const trimmed = photoUrl.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length > MAX_PHOTO_URL_LENGTH) {
    throw new ValidationError(
      `Photo URL must not exceed ${MAX_PHOTO_URL_LENGTH} characters`,
      'INVALID_PHOTO_URL',
      [{ field: 'photo_url', message: `Maximum length is ${MAX_PHOTO_URL_LENGTH} characters` }],
    );
  }
  let parsedUrl;
  try {
    parsedUrl = new URL(trimmed);
  } catch {
    throw new ValidationError('Photo URL must be a valid https:// URL', 'INVALID_PHOTO_URL', [
      { field: 'photo_url', message: 'Malformed URL' },
    ]);
  }
  if (parsedUrl.protocol !== 'https:' || !parsedUrl.hostname) {
    throw new ValidationError('Photo URL must use the https:// protocol', 'INVALID_PHOTO_URL', [
      { field: 'photo_url', message: 'Only https:// URLs are permitted' },
    ]);
  }
  return trimmed;
}

/**
 * Validate payload for creating a new author (POST /api/v1/authors).
 * @param {unknown} payload - Raw request body.
 * @returns {object} Validated author fields.
 */
export function validateNewAuthorInput(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ValidationError('Author payload must be a JSON object', 'VALIDATION_ERROR');
  }
  return {
    name: validateAuthorName(payload.name),
    openlibrary_key: validateOpenLibraryKey(payload.openlibrary_key),
    photo_url: validatePhotoUrl(payload.photo_url),
    birth_date: validateOptionalText(payload.birth_date, 'birth_date', MAX_LIFESPAN_LENGTH),
    death_date: validateOptionalText(payload.death_date, 'death_date', MAX_LIFESPAN_LENGTH),
    summary: validateOptionalText(payload.summary, 'summary', MAX_AUTHOR_SUMMARY_LENGTH),
  };
}

/**
 * Validate payload for updating an existing author (PUT /api/v1/authors/:id).
 * @param {unknown} payload - Raw update payload.
 * @returns {object} Validated partial update object.
 */
export function validateAuthorUpdateInput(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ValidationError('Update payload must be a JSON object', 'VALIDATION_ERROR');
  }
  const updates = {};
  if ('name' in payload) updates.name = validateAuthorName(payload.name);
  if ('openlibrary_key' in payload) updates.openlibrary_key = validateOpenLibraryKey(payload.openlibrary_key);
  if ('photo_url' in payload) updates.photo_url = validatePhotoUrl(payload.photo_url);
  if ('birth_date' in payload) updates.birth_date = validateOptionalText(payload.birth_date, 'birth_date', MAX_LIFESPAN_LENGTH);
  if ('death_date' in payload) updates.death_date = validateOptionalText(payload.death_date, 'death_date', MAX_LIFESPAN_LENGTH);
  if ('summary' in payload) updates.summary = validateOptionalText(payload.summary, 'summary', MAX_AUTHOR_SUMMARY_LENGTH);
  if (Object.keys(updates).length === 0) {
    throw new ValidationError(
      'At least one editable field (name, openlibrary_key, photo_url, birth_date, death_date, summary) must be provided',
      'VALIDATION_ERROR',
    );
  }
  return updates;
}
