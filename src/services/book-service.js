import { ConflictError, NotFoundError, ValidationError } from '../errors/app-error.js';
import {
  MAX_BOOKS,
  generateBookId,
  normalizeBookKey,
  validateBookUpdateInput,
  validateNewBookInput,
  validateRating,
  validateStatus,
} from '../validators/book-validator.js';
import { AuthorService } from './author-service.js';

/**
 * Domain service encapsulating core Book CRUD operations, author linking, and duplicate detection rules.
 */
export class BookService {
  /**
   * Create a BookService with an injected repository store and optional AuthorService.
   * @param {object} dependencies - Service dependencies.
   * @param {import('../repositories/json-document-store.js').JsonDocumentStore} dependencies.store - Book repository.
   * @param {AuthorService} [dependencies.authorService] - Author domain service for auto-linking authors.
   * @param {number} [dependencies.maxBooks=250] - MVP capacity limit.
   */
  constructor({ store, authorService = new AuthorService({ store }), maxBooks = MAX_BOOKS }) {
    this.store = store;
    this.authorService = authorService;
    this.maxBooks = maxBooks;
  }

  /**
   * Generate a unique deterministic slug ID, appending -2, -3, etc. if base ID exists (DEC-006).
   * @param {Array<object>} existingBooks - Current books in the active profile.
   * @param {string} author - Book author.
   * @param {string} title - Book title.
   * @returns {string} Unique book slug ID.
   */
  resolveUniqueBookId(existingBooks, author, title) {
    const baseId = generateBookId(author, title);
    const existingIds = new Set(existingBooks.map((book) => book.id));
    if (!existingIds.has(baseId)) {
      return baseId;
    }
    let suffix = 2;
    while (existingIds.has(`${baseId}-${suffix}`)) {
      suffix += 1;
    }
    return `${baseId}-${suffix}`;
  }

  /**
   * Add a new book while enforcing validation, 250-book MVP capacity, and duplicate detection (US-001, BR-003).
   * @param {object} input - Raw book creation payload.
   * @returns {Promise<object>} Newly created Book document.
   */
  async addBook(input) {
    const validated = validateNewBookInput(input);
    const existingBooks = await this.store.findAll();

    if (existingBooks.length >= this.maxBooks) {
      throw new ValidationError(
        `MVP library limit of ${this.maxBooks} books reached`,
        'STORAGE_LIMIT_EXCEEDED',
      );
    }

    const candidateKey = normalizeBookKey(validated.author, validated.title);
    const duplicate = existingBooks.find(
      (book) => normalizeBookKey(book.author, book.title) === candidateKey,
    );
    if (duplicate && !validated.force) {
      throw new ConflictError('This book may already exist. Add anyway?', 'DUPLICATE_BOOK', {
        existingBook: {
          id: duplicate.id,
          title: duplicate.title,
          author: duplicate.author,
          status: duplicate.status,
        },
      });
    }

    const linkedAuthor = await this.authorService.ensureAuthor({
      name: validated.author,
      photo_url: input?.author_photo_url ?? null,
      openlibrary_key: input?.author_openlibrary_key ?? null,
      birth_date: input?.author_birth_date ?? null,
      death_date: input?.author_death_date ?? null,
      summary: input?.author_summary ?? null,
    });

    const nowIso = new Date().toISOString();
    const bookDoc = {
      id: this.resolveUniqueBookId(existingBooks, linkedAuthor.name, validated.title),
      author_id: linkedAuthor.id,
      title: validated.title,
      author: linkedAuthor.name,
      status: validated.status,
      rating: null,
      cover_url: validated.cover_url,
      genre: validated.genre,
      description: validated.description,
      user_notes: validated.user_notes,
      date_added: nowIso,
      date_completed: validated.status === 'completed' ? nowIso : null,
    };
    return this.store.insertOne(bookDoc);
  }

  /**
   * List books with optional status, genre, and search filters sorted by date_added descending (US-002).
   * @param {object} [filters={}] - Optional query filters.
   * @param {string} [filters.status] - Status filter (unread | reading | completed).
   * @param {string} [filters.genre] - Case-insensitive exact genre filter.
   * @param {string} [filters.search] - Case-insensitive substring search across title and author.
   * @returns {Promise<{books: Array<object>, total: number, maxBooks: number, profile: string}>}
   */
  async listBooks(filters = {}) {
    const statusFilter =
      filters.status !== undefined && filters.status !== ''
        ? validateStatus(filters.status, false)
        : null;
    const genreFilter =
      typeof filters.genre === 'string' && filters.genre.trim().length > 0
        ? filters.genre.trim().toLowerCase()
        : null;
    const searchFilter =
      typeof filters.search === 'string' && filters.search.trim().length > 0
        ? filters.search.trim().toLowerCase()
        : null;

    const allBooks = await this.store.findAll();
    const filtered = allBooks.filter((book) => {
      if (statusFilter && book.status !== statusFilter) {
        return false;
      }
      if (genreFilter && String(book.genre ?? '').toLowerCase() !== genreFilter) {
        return false;
      }
      if (searchFilter) {
        const haystack = `${book.title} ${book.author}`.toLowerCase();
        if (!haystack.includes(searchFilter)) {
          return false;
        }
      }
      return true;
    });

    filtered.sort((firstBook, secondBook) => {
      const timeDiff = Date.parse(secondBook.date_added) - Date.parse(firstBook.date_added);
      return timeDiff !== 0 ? timeDiff : firstBook.title.localeCompare(secondBook.title);
    });

    return {
      books: filtered,
      total: filtered.length,
      maxBooks: this.maxBooks,
      profile: this.store.getProfile(),
    };
  }

  /**
   * Update editable metadata (title, author, genre, cover_url) while keeping id immutable.
   * @param {string} id - Existing book slug ID.
   * @param {object} input - Partial metadata update payload.
   * @returns {Promise<object>} Updated Book document.
   */
  async updateBook(id, input) {
    const updates = validateBookUpdateInput(input);
    const existingBook = await this.store.findById(id);
    if (!existingBook) {
      throw new NotFoundError(`Book "${id}" not found`, 'BOOK_NOT_FOUND');
    }

    const nextTitle = updates.title ?? existingBook.title;
    const nextAuthor = updates.author ?? existingBook.author;
    const nextKey = normalizeBookKey(nextAuthor, nextTitle);

    const allBooks = await this.store.findAll();
    const collision = allBooks.find(
      (book) => book.id !== id && normalizeBookKey(book.author, book.title) === nextKey,
    );
    if (collision) {
      throw new ConflictError(
        'Another book with the same title and author already exists',
        'DUPLICATE_BOOK',
        { existingBook: { id: collision.id, title: collision.title, author: collision.author } },
      );
    }

    if (updates.author) {
      const linkedAuthor = await this.authorService.ensureAuthor({
        name: updates.author,
        photo_url: input?.author_photo_url ?? null,
        openlibrary_key: input?.author_openlibrary_key ?? null,
      });
      updates.author = linkedAuthor.name;
      updates.author_id = linkedAuthor.id;
    }

    return this.store.updateOne(id, updates);
  }

  /**
   * Delete a book by ID from the active profile.
   * @param {string} id - Existing book slug ID.
   * @returns {Promise<{id: string, message: string}>} Deletion confirmation payload.
   */
  async deleteBook(id) {
    const deleted = await this.store.deleteOne(id);
    if (!deleted) {
      throw new NotFoundError(`Book "${id}" not found`, 'BOOK_NOT_FOUND');
    }
    return { id, message: 'Book deleted successfully' };
  }

  /**
   * Update a book's reading status enforcing BR-001 and DEC-005 state transitions.
   * @param {string} id - Existing book slug ID.
   * @param {object} input - Status payload ({ status, confirm? }).
   * @returns {Promise<object>} Updated Book document.
   */
  async updateStatus(id, input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new ValidationError('Status payload must be a JSON object', 'VALIDATION_ERROR');
    }
    const nextStatus = validateStatus(input.status, false);
    const existingBook = await this.store.findById(id);
    if (!existingBook) {
      throw new NotFoundError(`Book "${id}" not found`, 'BOOK_NOT_FOUND');
    }

    if (existingBook.status === 'completed') {
      if (nextStatus === 'completed') {
        return existingBook;
      }
      if (nextStatus === 'reading') {
        throw new ValidationError(
          'Completed books cannot transition back to reading; reset to unread with confirmation instead.',
          'INVALID_STATUS_TRANSITION',
        );
      }
      if (input.confirm !== true) {
        throw new ConflictError(
          'Resetting a completed book to unread will clear its rating and completion date. Please confirm.',
          'CONFIRMATION_REQUIRED',
          { bookId: id, currentStatus: 'completed', targetStatus: 'unread' },
        );
      }
      return this.store.updateOne(id, { status: 'unread', rating: null, date_completed: null });
    }

    const dateCompleted = nextStatus === 'completed' ? new Date().toISOString() : null;
    return this.store.updateOne(id, { status: nextStatus, date_completed: dateCompleted });
  }

  /**
   * Assign, edit, or clear a 1..5 integer rating on a completed book (BR-002, DEC-002).
   * @param {string} id - Existing book slug ID.
   * @param {object} input - Rating payload ({ rating: 1..5 | null }).
   * @returns {Promise<object>} Updated Book document.
   */
  async updateRating(id, input) {
    if (!input || typeof input !== 'object' || Array.isArray(input) || !('rating' in input)) {
      throw new ValidationError('Rating payload must provide a rating field', 'INVALID_RATING');
    }
    const rating = validateRating(input.rating);
    const existingBook = await this.store.findById(id);
    if (!existingBook) {
      throw new NotFoundError(`Book "${id}" not found`, 'BOOK_NOT_FOUND');
    }
    if (rating !== null && existingBook.status !== 'completed') {
      throw new ValidationError(
        'Ratings can only be assigned to books with status "completed"',
        'RATING_NOT_ALLOWED',
      );
    }
    return this.store.updateOne(id, { rating });
  }
}
