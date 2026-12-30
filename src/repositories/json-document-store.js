import { ValidationError } from '../errors/app-error.js';
import { MAX_BOOKS } from '../validators/book-validator.js';
import { SafeStorageAdapter } from './storage-adapter.js';

/** Supported passwordless generic local profiles (DEC-009). */
export const VALID_PROFILES = Object.freeze(['DEMO', 'TEST']);

/** Current NoSQL JSON snapshot schema version (Amendment v1.1: books + authors). */
export const SCHEMA_VERSION = '1.1';

/**
 * Deep-clone a JSON-serializable value to prevent external mutation of store state.
 * @template T
 * @param {T} value - JSON-serializable value.
 * @returns {T} Deep copy.
 */
function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

/**
 * Simulated in-browser NoSQL JSON Document Store scoped by generic local profile (DEMO / TEST).
 * Manages separate `books` and `authors` collections behind a repository interface.
 */
export class JsonDocumentStore {
  /**
   * Create a JsonDocumentStore repository.
   * @param {object} [options] - Dependency injection options.
   * @param {SafeStorageAdapter} [options.storageAdapter] - Storage backend adapter.
   * @param {'DEMO'|'TEST'} [options.profile='DEMO'] - Initial generic local profile.
   * @param {Array<object>} [options.seedBooks=[]] - Starter catalog books.
   * @param {Array<object>} [options.seedAuthors=[]] - Starter catalog authors.
   * @param {number} [options.maxBooks=250] - MVP book capacity limit.
   */
  constructor({
    storageAdapter = new SafeStorageAdapter(),
    profile = 'DEMO',
    seedBooks = [],
    seedAuthors = [],
    maxBooks = MAX_BOOKS,
  } = {}) {
    this.storageAdapter = storageAdapter;
    this.seedBooks = Array.isArray(seedBooks) ? cloneJson(seedBooks) : [];
    this.seedAuthors = Array.isArray(seedAuthors) ? cloneJson(seedAuthors) : [];
    this.maxBooks = maxBooks;
    this.profile = this.validateProfile(profile);
  }

  /** Validate a generic profile identifier. @param {unknown} profile @returns {'DEMO'|'TEST'} */
  validateProfile(profile) {
    if (typeof profile !== 'string' || !VALID_PROFILES.includes(profile)) {
      throw new ValidationError(
        `Profile must be one of: ${VALID_PROFILES.join(', ')}`,
        'VALIDATION_ERROR',
      );
    }
    return profile;
  }

  /** Build the isolated storage key for the active profile. @returns {string} */
  getStorageKey() {
    return `globerbooks_db_${this.profile}`;
  }

  /** Get the active generic profile name. @returns {'DEMO'|'TEST'} */
  getProfile() {
    return this.profile;
  }

  /** Switch the active generic profile namespace. @param {'DEMO'|'TEST'} nextProfile @returns {'DEMO'|'TEST'} */
  setProfile(nextProfile) {
    this.profile = this.validateProfile(nextProfile);
    return this.profile;
  }

  /** Read or lazily initialize the active profile's JSON snapshot (migrating v1.0 cleanly). @returns {object} */
  readSnapshot() {
    const raw = this.storageAdapter.getItem(this.getStorageKey());
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.collections?.books)) {
          if (!Array.isArray(parsed.collections.authors)) {
            parsed.collections.authors = [];
          }
          parsed.schemaVersion = SCHEMA_VERSION;
          return parsed;
        }
      } catch {
        // Fall through to re-initialize corrupted local cache cleanly.
      }
    }
    const initialSnapshot = this.buildSnapshot(cloneJson(this.seedBooks), cloneJson(this.seedAuthors));
    this.writeSnapshot(initialSnapshot);
    return initialSnapshot;
  }

  /** Build a canonical NoSQL JSON snapshot envelope. @param {Array<object>} books @param {Array<object>} [authors=[]] @returns {object} */
  buildSnapshot(books, authors = []) {
    return {
      schemaVersion: SCHEMA_VERSION,
      profile: this.profile,
      updatedAt: new Date().toISOString(),
      maxBooks: this.maxBooks,
      collections: { books, authors },
    };
  }

  /** Serialize and persist a snapshot to the storage adapter. @param {object} snapshot */
  writeSnapshot(snapshot) {
    this.storageAdapter.setItem(this.getStorageKey(), JSON.stringify(snapshot));
  }

  /** Retrieve all book documents, optionally filtered by a predicate. @param {((book: object) => boolean)|null} [predicate=null] @returns {Promise<Array<object>>} */
  async findAll(predicate = null) {
    const books = this.readSnapshot().collections.books;
    return cloneJson(typeof predicate === 'function' ? books.filter(predicate) : books);
  }

  /** Find a single book document by exact ID. @param {string} id @returns {Promise<object|null>} */
  async findById(id) {
    const found = this.readSnapshot().collections.books.find((book) => book.id === id);
    return found ? cloneJson(found) : null;
  }

  /** Find the first book document matching a predicate. @param {(book: object) => boolean} predicate @returns {Promise<object|null>} */
  async findOne(predicate) {
    const found = this.readSnapshot().collections.books.find(predicate);
    return found ? cloneJson(found) : null;
  }

  /** Insert a new book document into the active profile. @param {object} bookDoc @returns {Promise<object>} */
  async insertOne(bookDoc) {
    const snapshot = this.readSnapshot();
    const clonedDoc = cloneJson(bookDoc);
    snapshot.collections.books.push(clonedDoc);
    snapshot.updatedAt = new Date().toISOString();
    this.writeSnapshot(snapshot);
    return cloneJson(clonedDoc);
  }

  /** Update an existing book document by ID. @param {string} id @param {object} patch @returns {Promise<object|null>} */
  async updateOne(id, patch) {
    const snapshot = this.readSnapshot();
    const targetIndex = snapshot.collections.books.findIndex((book) => book.id === id);
    if (targetIndex === -1) return null;
    const updatedBook = { ...snapshot.collections.books[targetIndex], ...cloneJson(patch) };
    snapshot.collections.books[targetIndex] = updatedBook;
    snapshot.updatedAt = new Date().toISOString();
    this.writeSnapshot(snapshot);
    return cloneJson(updatedBook);
  }

  /** Delete a book document by ID. @param {string} id @returns {Promise<boolean>} */
  async deleteOne(id) {
    const snapshot = this.readSnapshot();
    const originalLength = snapshot.collections.books.length;
    snapshot.collections.books = snapshot.collections.books.filter((book) => book.id !== id);
    if (snapshot.collections.books.length === originalLength) return false;
    snapshot.updatedAt = new Date().toISOString();
    this.writeSnapshot(snapshot);
    return true;
  }

  /** Retrieve all author documents, optionally filtered by a predicate. @param {((author: object) => boolean)|null} [predicate=null] @returns {Promise<Array<object>>} */
  async findAllAuthors(predicate = null) {
    const authors = this.readSnapshot().collections.authors;
    return cloneJson(typeof predicate === 'function' ? authors.filter(predicate) : authors);
  }

  /** Find a single author document by exact ID. @param {string} id @returns {Promise<object|null>} */
  async findAuthorById(id) {
    const found = this.readSnapshot().collections.authors.find((author) => author.id === id);
    return found ? cloneJson(found) : null;
  }

  /** Find the first author document matching a predicate. @param {(author: object) => boolean} predicate @returns {Promise<object|null>} */
  async findOneAuthor(predicate) {
    const found = this.readSnapshot().collections.authors.find(predicate);
    return found ? cloneJson(found) : null;
  }

  /** Insert a new author document into `collections.authors`. @param {object} authorDoc @returns {Promise<object>} */
  async insertAuthor(authorDoc) {
    const snapshot = this.readSnapshot();
    const clonedDoc = cloneJson(authorDoc);
    snapshot.collections.authors.push(clonedDoc);
    snapshot.updatedAt = new Date().toISOString();
    this.writeSnapshot(snapshot);
    return cloneJson(clonedDoc);
  }

  /** Update an existing author document by ID. @param {string} id @param {object} patch @returns {Promise<object|null>} */
  async updateAuthor(id, patch) {
    const snapshot = this.readSnapshot();
    const targetIndex = snapshot.collections.authors.findIndex((author) => author.id === id);
    if (targetIndex === -1) return null;
    const updatedAuthor = { ...snapshot.collections.authors[targetIndex], ...cloneJson(patch) };
    snapshot.collections.authors[targetIndex] = updatedAuthor;
    snapshot.updatedAt = new Date().toISOString();
    this.writeSnapshot(snapshot);
    return cloneJson(updatedAuthor);
  }

  /** Delete an author document by ID. @param {string} id @returns {Promise<boolean>} */
  async deleteAuthor(id) {
    const snapshot = this.readSnapshot();
    const originalLength = snapshot.collections.authors.length;
    snapshot.collections.authors = snapshot.collections.authors.filter((author) => author.id !== id);
    if (snapshot.collections.authors.length === originalLength) return false;
    snapshot.updatedAt = new Date().toISOString();
    this.writeSnapshot(snapshot);
    return true;
  }

  /** Export the active profile's complete NoSQL JSON snapshot (`books` + `authors`). @returns {Promise<object>} */
  async exportSnapshot() {
    const snapshot = this.readSnapshot();
    return { ...cloneJson(snapshot), exportedAt: new Date().toISOString() };
  }

  /** Replace both collections atomically in the active profile. @param {Array<object>} books @param {Array<object>} authors @returns {Promise<{books: Array<object>, authors: Array<object>}>} */
  async replaceCollections(books, authors) {
    const snapshot = this.buildSnapshot(cloneJson(books), cloneJson(authors));
    this.writeSnapshot(snapshot);
    return cloneJson(snapshot.collections);
  }

  /** Replace all books in the active profile while preserving existing authors. @param {Array<object>} books @returns {Promise<Array<object>>} */
  async replaceAll(books) {
    const existingAuthors = this.readSnapshot().collections.authors;
    const snapshot = this.buildSnapshot(cloneJson(books), cloneJson(existingAuthors));
    this.writeSnapshot(snapshot);
    return cloneJson(snapshot.collections.books);
  }

  /** Wipe all books and authors in the active profile. @returns {Promise<void>} */
  async clear() {
    await this.replaceCollections([], []);
  }

  /** Restore the active profile to the starter seed catalog (books + authors). @returns {Promise<Array<object>>} */
  async restoreSeed() {
    const collections = await this.replaceCollections(this.seedBooks, this.seedAuthors);
    return collections.books;
  }
}
