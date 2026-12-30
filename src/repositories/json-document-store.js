import { ValidationError } from '../errors/app-error.js';
import { MAX_BOOKS } from '../validators/book-validator.js';
import { SafeStorageAdapter } from './storage-adapter.js';

/** Supported passwordless generic local profiles (DEC-009). */
export const VALID_PROFILES = Object.freeze(['DEMO', 'TEST']);

/** Current NoSQL JSON snapshot schema version. */
export const SCHEMA_VERSION = '1.0';

/**
 * Deep-clone a JSON-serializable object or array to prevent external mutation of store state.
 * @template T
 * @param {T} value - JSON-serializable value.
 * @returns {T} Deep copy.
 */
function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

/**
 * Simulated in-browser NoSQL JSON Document Store scoped by generic local profile (DEMO / TEST).
 * Abstracts persistence behind a repository interface ready for post-MVP external DB migration.
 */
export class JsonDocumentStore {
  /**
   * Create a JsonDocumentStore repository.
   * @param {object} [options] - Dependency injection options.
   * @param {SafeStorageAdapter} [options.storageAdapter] - Storage backend adapter.
   * @param {'DEMO'|'TEST'} [options.profile='DEMO'] - Initial generic local profile.
   * @param {Array<object>} [options.seedBooks=[]] - Starter catalog books for uninitialized profiles.
   * @param {number} [options.maxBooks=250] - MVP capacity limit.
   */
  constructor({
    storageAdapter = new SafeStorageAdapter(),
    profile = 'DEMO',
    seedBooks = [],
    maxBooks = MAX_BOOKS,
  } = {}) {
    this.storageAdapter = storageAdapter;
    this.seedBooks = Array.isArray(seedBooks) ? cloneJson(seedBooks) : [];
    this.maxBooks = maxBooks;
    this.profile = this.validateProfile(profile);
  }

  /**
   * Validate a generic profile identifier.
   * @param {unknown} profile - Candidate profile name.
   * @returns {'DEMO'|'TEST'} Valid profile.
   */
  validateProfile(profile) {
    if (typeof profile !== 'string' || !VALID_PROFILES.includes(profile)) {
      throw new ValidationError(
        `Profile must be one of: ${VALID_PROFILES.join(', ')}`,
        'VALIDATION_ERROR',
      );
    }
    return profile;
  }

  /**
   * Build the isolated storage key for the active profile.
   * @returns {string} Storage key name.
   */
  getStorageKey() {
    return `globerbooks_db_${this.profile}`;
  }

  /**
   * Get the currently active generic profile name.
   * @returns {'DEMO'|'TEST'} Active profile.
   */
  getProfile() {
    return this.profile;
  }

  /**
   * Switch the active generic profile namespace.
   * @param {'DEMO'|'TEST'} nextProfile - Target profile name.
   * @returns {'DEMO'|'TEST'} Updated active profile.
   */
  setProfile(nextProfile) {
    this.profile = this.validateProfile(nextProfile);
    return this.profile;
  }

  /**
   * Read or lazily initialize the active profile's JSON snapshot.
   * @returns {object} Parsed NoSQL JSON snapshot.
   */
  readSnapshot() {
    const raw = this.storageAdapter.getItem(this.getStorageKey());
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.collections?.books)) {
          return parsed;
        }
      } catch {
        // Fall through to re-initialize corrupted local cache cleanly.
      }
    }
    const initialSnapshot = this.buildSnapshot(cloneJson(this.seedBooks));
    this.writeSnapshot(initialSnapshot);
    return initialSnapshot;
  }

  /**
   * Build a canonical NoSQL JSON snapshot envelope.
   * @param {Array<object>} books - Book documents list.
   * @returns {object} Snapshot envelope.
   */
  buildSnapshot(books) {
    return {
      schemaVersion: SCHEMA_VERSION,
      profile: this.profile,
      updatedAt: new Date().toISOString(),
      maxBooks: this.maxBooks,
      collections: { books },
    };
  }

  /**
   * Serialize and persist a snapshot to the storage adapter.
   * @param {object} snapshot - Snapshot envelope to persist.
   */
  writeSnapshot(snapshot) {
    this.storageAdapter.setItem(this.getStorageKey(), JSON.stringify(snapshot));
  }

  /**
   * Retrieve all book documents, optionally filtered by a predicate function.
   * @param {((book: object) => boolean)|null} [predicate=null] - Optional filter callback.
   * @returns {Promise<Array<object>>} Cloned list of matching book documents.
   */
  async findAll(predicate = null) {
    const snapshot = this.readSnapshot();
    const books = snapshot.collections.books;
    const filtered = typeof predicate === 'function' ? books.filter(predicate) : books;
    return cloneJson(filtered);
  }

  /**
   * Find a single book document by its exact ID.
   * @param {string} id - Book slug ID.
   * @returns {Promise<object|null>} Cloned book document or null.
   */
  async findById(id) {
    const snapshot = this.readSnapshot();
    const found = snapshot.collections.books.find((book) => book.id === id);
    return found ? cloneJson(found) : null;
  }

  /**
   * Find the first book document satisfying a predicate.
   * @param {(book: object) => boolean} predicate - Match predicate.
   * @returns {Promise<object|null>} Cloned book document or null.
   */
  async findOne(predicate) {
    const snapshot = this.readSnapshot();
    const found = snapshot.collections.books.find(predicate);
    return found ? cloneJson(found) : null;
  }

  /**
   * Insert a new book document into the active profile collection.
   * @param {object} bookDoc - Validated Book document.
   * @returns {Promise<object>} Cloned inserted document.
   */
  async insertOne(bookDoc) {
    const snapshot = this.readSnapshot();
    const clonedDoc = cloneJson(bookDoc);
    snapshot.collections.books.push(clonedDoc);
    snapshot.updatedAt = new Date().toISOString();
    this.writeSnapshot(snapshot);
    return cloneJson(clonedDoc);
  }

  /**
   * Update an existing book document by ID with a partial patch.
   * @param {string} id - Book slug ID.
   * @param {object} patch - Fields to merge into the document.
   * @returns {Promise<object|null>} Updated cloned document or null if not found.
   */
  async updateOne(id, patch) {
    const snapshot = this.readSnapshot();
    const targetIndex = snapshot.collections.books.findIndex((book) => book.id === id);
    if (targetIndex === -1) {
      return null;
    }
    const updatedBook = { ...snapshot.collections.books[targetIndex], ...cloneJson(patch) };
    snapshot.collections.books[targetIndex] = updatedBook;
    snapshot.updatedAt = new Date().toISOString();
    this.writeSnapshot(snapshot);
    return cloneJson(updatedBook);
  }

  /**
   * Delete a book document by ID from the active profile collection.
   * @param {string} id - Book slug ID.
   * @returns {Promise<boolean>} True if deleted, false if not found.
   */
  async deleteOne(id) {
    const snapshot = this.readSnapshot();
    const originalLength = snapshot.collections.books.length;
    snapshot.collections.books = snapshot.collections.books.filter((book) => book.id !== id);
    if (snapshot.collections.books.length === originalLength) {
      return false;
    }
    snapshot.updatedAt = new Date().toISOString();
    this.writeSnapshot(snapshot);
    return true;
  }

  /**
   * Export the active profile's complete NoSQL JSON snapshot.
   * @returns {Promise<object>} Cloned snapshot with exportedAt timestamp.
   */
  async exportSnapshot() {
    const snapshot = this.readSnapshot();
    return {
      ...cloneJson(snapshot),
      exportedAt: new Date().toISOString(),
    };
  }

  /**
   * Replace all books in the active profile atomically.
   * @param {Array<object>} books - New complete array of validated book documents.
   * @returns {Promise<Array<object>>} Cloned persisted books.
   */
  async replaceAll(books) {
    const snapshot = this.buildSnapshot(cloneJson(books));
    this.writeSnapshot(snapshot);
    return cloneJson(snapshot.collections.books);
  }

  /**
   * Wipe all books in the active profile (persists empty collection).
   * @returns {Promise<void>}
   */
  async clear() {
    await this.replaceAll([]);
  }

  /**
   * Restore the active profile to the starter seed catalog.
   * @returns {Promise<Array<object>>} Cloned restored seed books.
   */
  async restoreSeed() {
    return this.replaceAll(this.seedBooks);
  }
}
