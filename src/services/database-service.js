import { ValidationError } from '../errors/app-error.js';
import { generateAuthorId, normalizeAuthorKey } from '../validators/author-validator.js';
import { MAX_BOOKS, normalizeBookKey } from '../validators/book-validator.js';
import { validateSnapshotPayload } from '../validators/snapshot-validator.js';

/**
 * Domain service managing NoSQL JSON database export, append-only import (books + authors), and profile resets.
 */
export class DatabaseService {
  /**
   * Create a DatabaseService with an injected document store.
   * @param {object} dependencies - Service dependencies.
   * @param {import('../repositories/json-document-store.js').JsonDocumentStore} dependencies.store
   * @param {number} [dependencies.maxBooks=250] - MVP capacity limit.
   */
  constructor({ store, maxBooks = MAX_BOOKS }) {
    this.store = store;
    this.maxBooks = maxBooks;
  }

  /**
   * Return the active generic profile name (DEMO | TEST).
   * @returns {'DEMO'|'TEST'} Active profile.
   */
  getProfile() {
    return this.store.getProfile();
  }

  /**
   * Switch the active generic profile namespace (DEMO | TEST).
   * @param {'DEMO'|'TEST'} nextProfile - Target profile name.
   * @returns {'DEMO'|'TEST'} Updated active profile.
   */
  setProfile(nextProfile) {
    return this.store.setProfile(nextProfile);
  }

  /**
   * Export the complete NoSQL JSON database snapshot (`books` + `authors`) for the active profile.
   * @returns {Promise<object>} Snapshot payload with exportedAt timestamp.
   */
  async exportDatabase() {
    return this.store.exportSnapshot();
  }

  /**
   * Merge incoming authors and auto-derive any missing authors referenced by newly imported books.
   * @param {Array<object>} existingAuthors - Existing authors in store.
   * @param {Array<object>} incomingAuthors - Validated authors from import snapshot.
   * @param {Array<object>} newBooks - Strictly new books accepted for import.
   * @returns {Array<object>} Strictly new author documents to append.
   */
  collectNewAuthors(existingAuthors, incomingAuthors, newBooks) {
    const existingIds = new Set(existingAuthors.map((author) => author.id));
    const existingKeys = new Set(existingAuthors.map((author) => normalizeAuthorKey(author.name)));
    const newAuthors = [];

    for (const candidate of incomingAuthors) {
      const candidateKey = normalizeAuthorKey(candidate.name);
      if (existingIds.has(candidate.id) || existingKeys.has(candidateKey)) {
        continue;
      }
      existingIds.add(candidate.id);
      existingKeys.add(candidateKey);
      newAuthors.push(candidate);
    }

    const nowIso = new Date().toISOString();
    for (const book of newBooks) {
      const authorKey = normalizeAuthorKey(book.author);
      const authorId = book.author_id || generateAuthorId(book.author);
      if (existingIds.has(authorId) || existingKeys.has(authorKey)) {
        continue;
      }
      existingIds.add(authorId);
      existingKeys.add(authorKey);
      newAuthors.push({
        id: authorId,
        name: book.author,
        openlibrary_key: null,
        photo_url: null,
        date_added: nowIso,
      });
    }
    return newAuthors;
  }

  /**
   * Append strictly new validated books and authors from a JSON snapshot, skipping collisions (DEC-006, DEC-011).
   * Enforces atomic no-mutation on invalid payloads or when resulting book count exceeds MAX_BOOKS (BR-004).
   * @param {string|object} rawPayload - Raw JSON string or parsed snapshot object.
   * @returns {Promise<{importedCount: number, skippedCount: number, importedAuthorsCount: number, total: number, message: string}>}
   */
  async importDatabase(rawPayload) {
    const { books: incomingBooks, authors: incomingAuthors } = validateSnapshotPayload(rawPayload);
    const existingBooks = await this.store.findAll();
    const existingAuthors = await this.store.findAllAuthors();

    const existingIds = new Set(existingBooks.map((book) => book.id));
    const existingKeys = new Set(
      existingBooks.map((book) => normalizeBookKey(book.author, book.title)),
    );

    const newBooks = [];
    let skippedCount = 0;

    for (const candidate of incomingBooks) {
      const candidateKey = normalizeBookKey(candidate.author, candidate.title);
      if (existingIds.has(candidate.id) || existingKeys.has(candidateKey)) {
        skippedCount += 1;
        continue;
      }
      existingIds.add(candidate.id);
      existingKeys.add(candidateKey);
      newBooks.push(candidate);
    }

    const totalAfterImport = existingBooks.length + newBooks.length;
    if (totalAfterImport > this.maxBooks) {
      throw new ValidationError(
        `Import would exceed MVP limit of ${this.maxBooks} books (${totalAfterImport} total)`,
        'STORAGE_LIMIT_EXCEEDED',
      );
    }

    const newAuthors = this.collectNewAuthors(existingAuthors, incomingAuthors, newBooks);
    await this.store.replaceCollections(
      [...existingBooks, ...newBooks],
      [...existingAuthors, ...newAuthors],
    );

    return {
      importedCount: newBooks.length,
      skippedCount,
      importedAuthorsCount: newAuthors.length,
      total: totalAfterImport,
      message: 'Database imported successfully',
    };
  }

  /**
   * Reset the active profile either to an empty store ("clear") or the starter catalog ("seed").
   * @param {object} input - Reset options ({ mode: 'clear' | 'seed' }).
   * @returns {Promise<{profile: string, total: number, authorsTotal: number, message: string}>}
   */
  async resetProfile(input) {
    const mode = input && typeof input === 'object' ? input.mode : null;
    if (mode !== 'clear' && mode !== 'seed') {
      throw new ValidationError('Reset mode must be "clear" or "seed"', 'VALIDATION_ERROR', [
        { field: 'mode', message: 'Allowed values: clear, seed' },
      ]);
    }
    if (mode === 'clear') {
      await this.store.clear();
      return {
        profile: this.store.getProfile(),
        total: 0,
        authorsTotal: 0,
        message: 'Profile storage reset successfully',
      };
    }
    const restoredBooks = await this.store.restoreSeed();
    const restoredAuthors = await this.store.findAllAuthors();
    return {
      profile: this.store.getProfile(),
      total: restoredBooks.length,
      authorsTotal: restoredAuthors.length,
      message: 'Profile storage reset successfully',
    };
  }
}
