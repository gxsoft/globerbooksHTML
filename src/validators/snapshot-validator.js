import { ValidationError } from '../errors/app-error.js';
import {
  MAX_AUTHOR_SUMMARY_LENGTH,
  MAX_LIFESPAN_LENGTH,
  generateAuthorId,
  validateAuthorName,
  validateOpenLibraryKey,
  validatePhotoUrl,
} from './author-validator.js';
import {
  MAX_DESCRIPTION_LENGTH,
  generateBookId,
  validateAuthor,
  validateCoverUrl,
  validateGenre,
  validateOptionalText,
  validateRating,
  validateStatus,
  validateTitle,
} from './book-validator.js';

/** Maximum allowed size for an imported JSON payload (10 MB, Constitution Section 9). */
export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;

/** Prototype-pollution keys forbidden anywhere inside an import payload. */
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/** Whitelisted fields permitted on an imported Book document. */
const ALLOWED_BOOK_FIELDS = new Set([
  'id',
  'author_id',
  'title',
  'author',
  'status',
  'rating',
  'cover_url',
  'genre',
  'description',
  'user_notes',
  'date_added',
  'date_completed',
]);

/** Whitelisted fields permitted on an imported Author document. */
const ALLOWED_AUTHOR_FIELDS = new Set([
  'id',
  'name',
  'openlibrary_key',
  'photo_url',
  'birth_date',
  'death_date',
  'summary',
  'date_added',
]);

/**
 * Recursively inspect an object or array for prototype-pollution keys.
 * @param {unknown} value - Parsed JSON value to inspect.
 * @returns {boolean} True if any forbidden key is detected.
 */
export function hasDangerousKeys(value) {
  if (!value || typeof value !== 'object') {
    return false;
  }
  if (Array.isArray(value)) {
    return value.some((item) => hasDangerousKeys(item));
  }
  const ownKeys = Object.getOwnPropertyNames(value);
  for (const key of ownKeys) {
    if (DANGEROUS_KEYS.has(key)) {
      return true;
    }
    if (hasDangerousKeys(value[key])) {
      return true;
    }
  }
  return false;
}

/**
 * Parse raw JSON string safely while enforcing byte size and dangerous-key checks.
 * @param {string} rawText - Raw JSON string.
 * @returns {object} Parsed snapshot object.
 */
function parseRawSnapshotString(rawText) {
  const byteSize = new TextEncoder().encode(rawText).length;
  if (byteSize > MAX_IMPORT_BYTES) {
    throw new ValidationError('Import payload exceeds 10 MB limit', 'INVALID_JSON_IMPORT');
  }
  if (/"(?:__proto__|constructor|prototype)"\s*:/.test(rawText)) {
    throw new ValidationError('Import payload contains forbidden keys', 'INVALID_JSON_IMPORT');
  }
  try {
    return JSON.parse(rawText);
  } catch {
    throw new ValidationError('Import payload is not valid JSON', 'INVALID_JSON_IMPORT');
  }
}

/**
 * Validate an optional ISO-8601 timestamp string.
 * @param {unknown} rawValue - Timestamp candidate.
 * @param {string} fallbackIso - Fallback ISO string if required.
 * @param {boolean} nullable - Whether null/undefined returns null.
 * @returns {string|null} Validated ISO-8601 timestamp or null.
 */
function validateIsoTimestamp(rawValue, fallbackIso, nullable) {
  if (rawValue === undefined || rawValue === null) {
    return nullable ? null : fallbackIso;
  }
  if (typeof rawValue !== 'string' || Number.isNaN(Date.parse(rawValue))) {
    throw new ValidationError('Invalid ISO-8601 timestamp in book record', 'INVALID_JSON_IMPORT');
  }
  return rawValue;
}

/**
 * Whitelist and validate a single book record inside an import snapshot.
 * @param {unknown} rawBook - Raw book record from JSON import.
 * @param {number} index - Zero-based index for error reporting.
 * @returns {object} Clean, validated Book document.
 */
function sanitizeImportedBook(rawBook, index) {
  if (!rawBook || typeof rawBook !== 'object' || Array.isArray(rawBook)) {
    throw new ValidationError(`Book at index ${index} must be an object`, 'INVALID_JSON_IMPORT');
  }
  const cleanRecord = {};
  for (const key of Object.keys(rawBook)) {
    if (ALLOWED_BOOK_FIELDS.has(key)) {
      cleanRecord[key] = rawBook[key];
    }
  }
  try {
    const title = validateTitle(cleanRecord.title);
    const author = validateAuthor(cleanRecord.author);
    const status = validateStatus(cleanRecord.status, true);
    const rating = cleanRecord.rating === undefined ? null : validateRating(cleanRecord.rating);
    if (rating !== null && status !== 'completed') {
      throw new ValidationError(
        `Book at index ${index} has a rating while status is "${status}"`,
        'INVALID_JSON_IMPORT',
      );
    }
    const coverUrl = validateCoverUrl(cleanRecord.cover_url);
    const genre = validateGenre(cleanRecord.genre);
    const description = validateOptionalText(cleanRecord.description, 'description', MAX_DESCRIPTION_LENGTH);
    const userNotes = validateOptionalText(cleanRecord.user_notes, 'user_notes', MAX_DESCRIPTION_LENGTH);
    const nowIso = new Date().toISOString();
    const dateAdded = validateIsoTimestamp(cleanRecord.date_added, nowIso, false);
    const dateCompleted =
      status === 'completed'
        ? validateIsoTimestamp(cleanRecord.date_completed, dateAdded, false)
        : null;
    const rawId =
      typeof cleanRecord.id === 'string' && cleanRecord.id.trim().length > 0
        ? cleanRecord.id.trim()
        : generateBookId(author, title);
    const authorId =
      typeof cleanRecord.author_id === 'string' && cleanRecord.author_id.trim().length > 0
        ? cleanRecord.author_id.trim()
        : generateAuthorId(author);
    return {
      id: rawId,
      author_id: authorId,
      title,
      author,
      status,
      rating,
      cover_url: coverUrl,
      genre,
      description,
      user_notes: userNotes,
      date_added: dateAdded,
      date_completed: dateCompleted,
    };
  } catch (error) {
    if (error instanceof ValidationError && error.code === 'INVALID_JSON_IMPORT') {
      throw error;
    }
    throw new ValidationError(
      `Invalid book record at index ${index}: ${error.message}`,
      'INVALID_JSON_IMPORT',
    );
  }
}

/**
 * Whitelist and validate a single author record inside an import snapshot.
 * @param {unknown} rawAuthor - Raw author record from JSON import.
 * @param {number} index - Zero-based index for error reporting.
 * @returns {object} Clean, validated Author document.
 */
function sanitizeImportedAuthor(rawAuthor, index) {
  if (!rawAuthor || typeof rawAuthor !== 'object' || Array.isArray(rawAuthor)) {
    throw new ValidationError(`Author at index ${index} must be an object`, 'INVALID_JSON_IMPORT');
  }
  const cleanRecord = {};
  for (const key of Object.keys(rawAuthor)) {
    if (ALLOWED_AUTHOR_FIELDS.has(key)) {
      cleanRecord[key] = rawAuthor[key];
    }
  }
  try {
    const name = validateAuthorName(cleanRecord.name);
    const openlibraryKey = validateOpenLibraryKey(cleanRecord.openlibrary_key);
    const photoUrl = validatePhotoUrl(cleanRecord.photo_url);
    const birthDate = validateOptionalText(cleanRecord.birth_date, 'birth_date', MAX_LIFESPAN_LENGTH);
    const deathDate = validateOptionalText(cleanRecord.death_date, 'death_date', MAX_LIFESPAN_LENGTH);
    const summary = validateOptionalText(cleanRecord.summary, 'summary', MAX_AUTHOR_SUMMARY_LENGTH);
    const dateAdded = validateIsoTimestamp(cleanRecord.date_added, new Date().toISOString(), false);
    const rawId =
      typeof cleanRecord.id === 'string' && cleanRecord.id.trim().length > 0
        ? cleanRecord.id.trim()
        : generateAuthorId(name);
    return {
      id: rawId,
      name,
      openlibrary_key: openlibraryKey,
      photo_url: photoUrl,
      birth_date: birthDate,
      death_date: deathDate,
      summary,
      date_added: dateAdded,
    };
  } catch (error) {
    if (error instanceof ValidationError && error.code === 'INVALID_JSON_IMPORT') {
      throw error;
    }
    throw new ValidationError(
      `Invalid author record at index ${index}: ${error.message}`,
      'INVALID_JSON_IMPORT',
    );
  }
}

/**
 * Parse and strictly validate a JSON database snapshot for import (BR-004).
 * Accepts either a raw JSON string or a pre-parsed snapshot object.
 * @param {string|object} rawInput - Raw JSON string or object snapshot.
 * @returns {{books: Array<object>, authors: Array<object>}} Validated book & author documents.
 */
export function validateSnapshotPayload(rawInput) {
  let parsed;
  if (typeof rawInput === 'string') {
    parsed = parseRawSnapshotString(rawInput);
  } else if (rawInput && typeof rawInput === 'object' && !Array.isArray(rawInput)) {
    parsed = rawInput;
  } else {
    throw new ValidationError('Import payload must be a JSON string or object', 'INVALID_JSON_IMPORT');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ValidationError('Import root must be a JSON object', 'INVALID_JSON_IMPORT');
  }
  if (hasDangerousKeys(parsed)) {
    throw new ValidationError('Import payload contains forbidden keys', 'INVALID_JSON_IMPORT');
  }
  const booksList = parsed.collections?.books;
  if (!Array.isArray(booksList)) {
    throw new ValidationError(
      'Import payload must include a collections.books array',
      'INVALID_JSON_IMPORT',
    );
  }
  const rawAuthors = parsed.collections?.authors;
  if (rawAuthors !== undefined && !Array.isArray(rawAuthors)) {
    throw new ValidationError(
      'collections.authors must be an array when provided',
      'INVALID_JSON_IMPORT',
    );
  }
  const sanitizedBooks = booksList.map((book, index) => sanitizeImportedBook(book, index));
  const sanitizedAuthors = (rawAuthors ?? []).map((author, index) =>
    sanitizeImportedAuthor(author, index),
  );
  return { books: sanitizedBooks, authors: sanitizedAuthors };
}
