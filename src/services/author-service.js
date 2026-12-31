import { ConflictError, NotFoundError } from '../errors/app-error.js';
import {
  generateAuthorId,
  normalizeAuthorKey,
  validateAuthorUpdateInput,
  validateNewAuthorInput,
  validateOpenLibraryKey,
  validatePhotoUrl,
} from '../validators/author-validator.js';

/**
 * Domain service encapsulating Author CRUD, uniqueness, referential integrity,
 * and book display-name synchronization (BR-005, DEC-011).
 */
export class AuthorService {
  /**
   * Create an AuthorService with injected NoSQL document store.
   * @param {object} dependencies - Service dependencies.
   * @param {import('../repositories/json-document-store.js').JsonDocumentStore} dependencies.store
   */
  constructor({ store }) {
    this.store = store;
  }

  /**
   * List all authors in the active profile sorted alphabetically with book counts.
   * @param {object} [filters={}] - Optional query filters ({ search }).
   * @returns {Promise<{authors: Array<object>, total: number, profile: string}>}
   */
  async listAuthors(filters = {}) {
    const authors = await this.store.findAllAuthors();
    const books = await this.store.findAll();
    const countByAuthorId = new Map();
    for (const book of books) {
      const linkedId = book.author_id || generateAuthorId(book.author);
      countByAuthorId.set(linkedId, (countByAuthorId.get(linkedId) ?? 0) + 1);
    }
    const query = typeof filters.search === 'string' ? filters.search.trim().toLowerCase() : '';
    const enriched = authors
      .filter((author) => {
        if (!query) return true;
        const keyText = author.openlibrary_key ? author.openlibrary_key.toLowerCase() : '';
        return author.name.toLowerCase().includes(query) || keyText.includes(query);
      })
      .map((author) => ({
        ...author,
        bookCount: countByAuthorId.get(author.id) ?? 0,
      }))
      .sort((first, second) => first.name.localeCompare(second.name));

    return {
      authors: enriched,
      total: enriched.length,
      profile: this.store.getProfile(),
    };
  }

  /**
   * Allocate a unique deterministic author slug ID within the active profile.
   * @param {string} name - Validated author name.
   * @param {Array<object>} existingAuthors - Existing authors list.
   * @returns {string} Unique author slug ID.
   */
  allocateAuthorId(name, existingAuthors) {
    const baseId = generateAuthorId(name);
    const takenIds = new Set(existingAuthors.map((author) => author.id));
    if (!takenIds.has(baseId)) {
      return baseId;
    }
    let suffix = 2;
    while (takenIds.has(`${baseId}-${suffix}`)) {
      suffix += 1;
    }
    return `${baseId}-${suffix}`;
  }

  /**
   * Create a new author in `collections.authors` enforcing BR-005 uniqueness.
   * @param {object} rawPayload - Raw author creation payload.
   * @returns {Promise<object>} Newly created author document.
   */
  async addAuthor(rawPayload) {
    const validated = validateNewAuthorInput(rawPayload);
    const existingAuthors = await this.store.findAllAuthors();
    const targetKey = normalizeAuthorKey(validated.name);
    const duplicate = existingAuthors.find(
      (author) => normalizeAuthorKey(author.name) === targetKey,
    );
    if (duplicate) {
      throw new ConflictError(
        `Author "${validated.name}" already exists`,
        'DUPLICATE_AUTHOR',
        { existingAuthor: duplicate },
      );
    }
    const newAuthor = {
      id: this.allocateAuthorId(validated.name, existingAuthors),
      name: validated.name,
      openlibrary_key: validated.openlibrary_key,
      photo_url: validated.photo_url,
      birth_date: validated.birth_date,
      death_date: validated.death_date,
      summary: validated.summary,
      date_added: new Date().toISOString(),
    };
    return this.store.insertAuthor(newAuthor);
  }

  /**
   * Retrieve an existing author by normalized name or create one seamlessly.
   * Used when adding/editing books so `collections.authors` stays in sync.
   * @param {object} params - Author fields.
   * @returns {Promise<object>} Existing or newly created author document.
   */
  async ensureAuthor({
    name,
    photo_url = null,
    openlibrary_key = null,
    birth_date = null,
    death_date = null,
    summary = null,
  }) {
    const targetKey = normalizeAuthorKey(name);
    const existing = await this.store.findOneAuthor(
      (author) => normalizeAuthorKey(author.name) === targetKey,
    );
    if (existing) {
      const patch = {};
      if (!existing.photo_url && photo_url) patch.photo_url = validatePhotoUrl(photo_url);
      if (!existing.openlibrary_key && openlibrary_key) patch.openlibrary_key = validateOpenLibraryKey(openlibrary_key);
      if (!existing.birth_date && birth_date) patch.birth_date = birth_date;
      if (!existing.death_date && death_date) patch.death_date = death_date;
      if (!existing.summary && summary) patch.summary = summary;
      if (Object.keys(patch).length > 0) return this.store.updateAuthor(existing.id, patch);
      return existing;
    }
    return this.addAuthor({ name, photo_url, openlibrary_key, birth_date, death_date, summary });
  }

  /**
   * Update an author's editable metadata and sync linked books if the name changes.
   * @param {string} id - Author slug ID.
   * @param {object} rawPayload - Editable fields (`name`, `openlibrary_key`, `photo_url`).
   * @returns {Promise<object>} Updated author document.
   */
  async updateAuthor(id, rawPayload) {
    const existing = await this.store.findAuthorById(id);
    if (!existing) {
      throw new NotFoundError(`Author with id "${id}" was not found`, 'AUTHOR_NOT_FOUND');
    }
    const updates = validateAuthorUpdateInput(rawPayload);
    if (updates.name && normalizeAuthorKey(updates.name) !== normalizeAuthorKey(existing.name)) {
      const targetKey = normalizeAuthorKey(updates.name);
      const conflict = await this.store.findOneAuthor(
        (author) => author.id !== id && normalizeAuthorKey(author.name) === targetKey,
      );
      if (conflict) {
        throw new ConflictError(
          `Author "${updates.name}" already exists`,
          'DUPLICATE_AUTHOR',
          { existingAuthor: conflict },
        );
      }
    }
    const updated = await this.store.updateAuthor(id, updates);
    if (updates.name && updates.name !== existing.name) {
      await this.syncLinkedBooksAuthorName(id, existing.name, updated.name);
    }
    return updated;
  }

  /**
   * Synchronize `book.author` display labels when a linked author is renamed.
   * @param {string} authorId - Author slug ID.
   * @param {string} previousName - Prior author name.
   * @param {string} nextName - Updated author name.
   * @returns {Promise<void>}
   */
  async syncLinkedBooksAuthorName(authorId, previousName, nextName) {
    const previousKey = normalizeAuthorKey(previousName);
    const linkedBooks = await this.store.findAll(
      (book) => book.author_id === authorId || normalizeAuthorKey(book.author) === previousKey,
    );
    for (const book of linkedBooks) {
      await this.store.updateOne(book.id, { author: nextName, author_id: authorId });
    }
  }

  /**
   * Delete an author only if no books in the active profile reference it (BR-005).
   * @param {string} id - Author slug ID.
   * @returns {Promise<{id: string}>} Deleted author ID confirmation.
   */
  async deleteAuthor(id) {
    const existing = await this.store.findAuthorById(id);
    if (!existing) {
      throw new NotFoundError(`Author with id "${id}" was not found`, 'AUTHOR_NOT_FOUND');
    }
    const authorKey = normalizeAuthorKey(existing.name);
    const linkedBook = await this.store.findOne(
      (book) => book.author_id === id || normalizeAuthorKey(book.author) === authorKey,
    );
    if (linkedBook) {
      throw new ConflictError(
        `Cannot delete "${existing.name}" because books in your library still reference this author`,
        'AUTHOR_HAS_BOOKS',
      );
    }
    await this.store.deleteAuthor(id);
    return { id };
  }
}
