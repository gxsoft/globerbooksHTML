import { ValidationError } from '../errors/app-error.js';
import { validateCoverUrl } from '../validators/book-validator.js';
import { validateOpenLibraryKey, validatePhotoUrl } from '../validators/author-validator.js';

/** Read-only Open Library public search endpoints (Amendment v1.1). */
export const OPENLIBRARY_BOOK_SEARCH_URL = 'https://openlibrary.org/search.json';
export const OPENLIBRARY_AUTHOR_SEARCH_URL = 'https://openlibrary.org/search/authors.json';
export const OPENLIBRARY_COVER_BASE = 'https://covers.openlibrary.org';

/** Default request timeout in milliseconds for live browser lookups. */
export const DEFAULT_LOOKUP_TIMEOUT_MS = 4500;

/**
 * Safely sanitize an HTTPS image URL using the supplied validator, returning null if invalid.
 * @param {string|null} candidateUrl - Candidate URL string.
 * @param {(url: unknown) => string|null} validator - HTTPS URL validator function.
 * @returns {string|null} Validated HTTPS URL or null.
 */
function sanitizeCandidateUrl(candidateUrl, validator) {
  if (!candidateUrl) {
    return null;
  }
  try {
    return validator(candidateUrl);
  } catch {
    return null;
  }
}

/**
 * Extract the best HTTPS book cover URL from an Open Library `search.json` response.
 * @param {object|null} payload - Parsed Open Library search JSON.
 * @returns {string|null} Validated cover URL or null.
 */
function extractBookCoverUrl(payload) {
  const docs = Array.isArray(payload?.docs) ? payload.docs : [];
  let description = null;
  for (const doc of docs) {
    if (!description && doc?.first_sentence) {
      const sentence = Array.isArray(doc.first_sentence) ? doc.first_sentence[0] : doc.first_sentence;
      if (typeof sentence === 'string' && sentence.trim().length > 0) {
        description = sentence.trim().slice(0, 600);
      }
    }
  }
  for (const doc of docs) {
    if (Number.isInteger(doc?.cover_i) && doc.cover_i > 0) {
      const url = `${OPENLIBRARY_COVER_BASE}/b/id/${doc.cover_i}-M.jpg?default=false`;
      const valid = sanitizeCandidateUrl(url, validateCoverUrl);
      if (valid) return { imageUrl: valid, description };
    }
  }
  for (const doc of docs) {
    const firstIsbn = Array.isArray(doc?.isbn) ? doc.isbn.find((code) => typeof code === 'string' && /^[0-9Xx-]{10,17}$/.test(code.trim())) : null;
    if (firstIsbn) {
      const cleanIsbn = firstIsbn.trim().replace(/-/g, '');
      const url = `${OPENLIBRARY_COVER_BASE}/b/isbn/${encodeURIComponent(cleanIsbn)}-M.jpg?default=false`;
      const valid = sanitizeCandidateUrl(url, validateCoverUrl);
      if (valid) return { imageUrl: valid, description };
    }
  }
  return { imageUrl: null, description };
}

/**
 * Extract the Open Library author OLID, portrait photo URL, lifespan, and brief summary from `search/authors.json`.
 * @param {object|null} payload - Parsed Open Library author search JSON.
 * @returns {{openlibraryKey: string|null, imageUrl: string|null, birthDate: string|null, deathDate: string|null, summary: string|null}}
 */
function extractAuthorPhotoInfo(payload) {
  const docs = Array.isArray(payload?.docs) ? payload.docs : [];
  for (const doc of docs) {
    if (typeof doc?.key !== 'string') continue;
    const rawKey = doc.key.trim().replace(/^\/authors\//i, '');
    let validKey = null;
    try {
      validKey = validateOpenLibraryKey(rawKey);
    } catch {
      validKey = null;
    }
    if (validKey) {
      const url = `${OPENLIBRARY_COVER_BASE}/a/olid/${encodeURIComponent(validKey)}-M.jpg?default=false`;
      const validUrl = sanitizeCandidateUrl(url, validatePhotoUrl);
      const birthDate = typeof doc.birth_date === 'string' && doc.birth_date.trim() ? doc.birth_date.trim().slice(0, 40) : null;
      const deathDate = typeof doc.death_date === 'string' && doc.death_date.trim() ? doc.death_date.trim().slice(0, 40) : null;
      const summary = typeof doc.top_work === 'string' && doc.top_work.trim()
        ? `Notable work: ${doc.top_work.trim()}${Number.isInteger(doc.work_count) ? ` (${doc.work_count} cataloged works on Open Library).` : '.'}`
        : null;
      return { openlibraryKey: validKey, imageUrl: validUrl, birthDate, deathDate, summary };
    }
  }
  return { openlibraryKey: null, imageUrl: null, birthDate: null, deathDate: null, summary: null };
}

/**
 * Read-only lookup service querying Open Library for book covers and author photos
 * when users manually enter a Book title or Author name (BR-005, DEC-012).
 * Accepts an injected `fetchImpl` so unit/integration tests remain 100% deterministic offline.
 */
export class OpenLibraryLookupService {
  /**
   * Create an OpenLibraryLookupService.
   * @param {object} [options] - Dependency injection options.
   * @param {typeof fetch|null} [options.fetchImpl] - Injectable fetch implementation.
   * @param {number} [options.timeoutMs=4500] - Abort timeout in milliseconds.
   */
  constructor({
    fetchImpl = typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null,
    timeoutMs = DEFAULT_LOOKUP_TIMEOUT_MS,
  } = {}) {
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;
  }

  /**
   * Fetch JSON from a URL with abort timeout, treating network/HTTP failures as non-fatal misses.
   * @param {string} url - Target HTTPS Open Library API URL.
   * @returns {Promise<object|null>} Parsed JSON body or null on any failure.
   */
  async fetchJsonSafe(url) {
    if (typeof this.fetchImpl !== 'function') {
      return null;
    }
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), this.timeoutMs) : null;
    try {
      const response = await this.fetchImpl(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (!response || !response.ok) {
        return null;
      }
      return await response.json();
    } catch {
      return null;
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
  }

  /**
   * Look up a book cover URL on Open Library using a required title and optional author.
   * @param {object} params - Lookup parameters.
   * @param {string} params.title - Book title to search.
   * @param {string} [params.author=''] - Optional author name to narrow results.
   * @returns {Promise<{found: boolean, imageUrl: string|null, source: string}>}
   */
  async lookupBookCover({ title, author = '' } = {}) {
    if (typeof title !== 'string' || title.trim().length === 0) {
      throw new ValidationError('Title is required for cover lookup', 'VALIDATION_ERROR', [
        { field: 'title', message: 'Title is required' },
      ]);
    }
    const params = new URLSearchParams({
      title: title.trim(),
      limit: '5',
      fields: 'title,author_name,cover_i,isbn,first_sentence',
    });
    if (typeof author === 'string' && author.trim().length > 0) {
      params.set('author', author.trim());
    }
    const payload = await this.fetchJsonSafe(`${OPENLIBRARY_BOOK_SEARCH_URL}?${params.toString()}`);
    const { imageUrl, description } = extractBookCoverUrl(payload);
    return {
      found: Boolean(imageUrl),
      imageUrl,
      ...(description ? { description } : {}),
      source: 'openlibrary',
    };
  }

  /**
   * Look up an author portrait photo URL, OLID, and lifespan on Open Library by author name.
   * @param {object} params - Lookup parameters.
   * @param {string} params.name - Author name to search.
   * @returns {Promise<object>}
   */
  async lookupAuthorPhoto({ name } = {}) {
    if (typeof name !== 'string' || name.trim().length === 0) {
      throw new ValidationError('Author name is required for photo lookup', 'VALIDATION_ERROR', [
        { field: 'name', message: 'Author name is required' },
      ]);
    }
    const params = new URLSearchParams({ q: name.trim(), limit: '3' });
    const payload = await this.fetchJsonSafe(`${OPENLIBRARY_AUTHOR_SEARCH_URL}?${params.toString()}`);
    const { openlibraryKey, imageUrl, birthDate, deathDate, summary } = extractAuthorPhotoInfo(payload);
    return {
      found: Boolean(imageUrl),
      imageUrl,
      openlibraryKey,
      ...(birthDate ? { birthDate } : {}),
      ...(deathDate ? { deathDate } : {}),
      ...(summary ? { summary } : {}),
      source: 'openlibrary',
    };
  }
}
