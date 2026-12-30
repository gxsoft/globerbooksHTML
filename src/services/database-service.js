import { ValidationError } from '../errors/app-error.js';
import { MAX_BOOKS, normalizeBookKey } from '../validators/book-validator.js';
import { validateSnapshotPayload } from '../validators/snapshot-validator.js';

/**
 * Domain service managing NoSQL JSON database export, append-only import, and profile resets.
 */
export class DatabaseService {
  /**
   * Create a DatabaseService with an injected document store.
   * @param {object} dependencies - Service dependencies.
   * @param {import('../repositories/json-document-store.js').JsonDocumentStore} dependencies.store - Book repository.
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
   * Export the complete NoSQL JSON database snapshot for the active profile.
   * @returns {Promise<object>} Snapshot payload with exportedAt timestamp.
   */
  async exportDatabase() {
    return this.store.exportSnapshot();
  }

  /**
   * Append strictly new validated books from a JSON snapshot, skipping ID and (title+author) collisions (DEC-006).
   * Enforces atomic no-mutation on invalid payloads or when resulting count exceeds MAX_BOOKS (BR-004).
   * @param {string|object} rawPayload - Raw JSON string or parsed snapshot object.
   * @returns {Promise<{importedCount: number, skippedCount: number, total: number, message: string}>}
   */
  async importDatabase(rawPayload) {
    const { books: incomingBooks } = validateSnapshotPayload(rawPayload);
    const existingBooks = await this.store.findAll();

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

    await this.store.replaceAll([...existingBooks, ...newBooks]);
    return {
      importedCount: newBooks.length,
      skippedCount,
      total: totalAfterImport,
      message: 'Database imported successfully',
    };
  }

  /**
   * Reset the active profile either to an empty store ("clear") or the starter catalog ("seed").
   * @param {object} input - Reset options ({ mode: 'clear' | 'seed' }).
   * @returns {Promise<{profile: string, total: number, message: string}>}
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
        message: 'Profile storage reset successfully',
      };
    }
    const restored = await this.store.restoreSeed();
    return {
      profile: this.store.getProfile(),
      total: restored.length,
      message: 'Profile storage reset successfully',
    };
  }
}
