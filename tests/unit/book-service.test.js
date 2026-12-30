import { describe, it, expect, beforeEach } from 'vitest';
import { SafeStorageAdapter } from '../../src/repositories/storage-adapter.js';
import { JsonDocumentStore } from '../../src/repositories/json-document-store.js';
import { BookService } from '../../src/services/book-service.js';

describe('BookService (Core CRUD & Duplicate Detection)', () => {
  let store;
  let bookService;

  beforeEach(() => {
    const adapter = new SafeStorageAdapter(null);
    store = new JsonDocumentStore({ storageAdapter: adapter, seedBooks: [] });
    bookService = new BookService({ store });
  });

  it('adds a valid book with deterministic slug ID, links author_id, and auto-creates author with optional photo', async () => {
    // Arrange
    const payload = {
      title: 'Foundation',
      author: 'Isaac Asimov',
      genre: 'Science Fiction',
      cover_url: 'https://covers.openlibrary.org/b/isbn/9780553293357-M.jpg',
      author_photo_url: 'https://covers.openlibrary.org/a/olid/OL34221A-M.jpg?default=false',
      author_openlibrary_key: 'OL34221A',
    };

    // Act
    const created = await bookService.addBook(payload);
    const linkedAuthor = await store.findAuthorById('isaac-asimov');

    // Assert
    expect(created.id).toBe('isaac-asimov--foundation');
    expect(created.author_id).toBe('isaac-asimov');
    expect(created.status).toBe('unread');
    expect(created.rating).toBeNull();
    expect(created.date_completed).toBeNull();
    expect(Number.isNaN(Date.parse(created.date_added))).toBe(false);
    expect(linkedAuthor).toMatchObject({
      id: 'isaac-asimov',
      name: 'Isaac Asimov',
      openlibrary_key: 'OL34221A',
      photo_url: 'https://covers.openlibrary.org/a/olid/OL34221A-M.jpg?default=false',
    });
  });

  it('sets date_completed automatically when a book is created with status completed', async () => {
    // Arrange & Act
    const created = await bookService.addBook({
      title: 'Ficciones',
      author: 'Jorge Luis Borges',
      status: 'completed',
    });

    // Assert
    expect(created.status).toBe('completed');
    expect(created.date_completed).toBe(created.date_added);
  });

  it('detects case-insensitive trimmed duplicates (409) and allows override with -2/-3 suffix', async () => {
    // Arrange
    await bookService.addBook({ title: 'Foundation', author: 'Isaac Asimov' });

    // Act & Assert — conflict without force
    await expect(
      bookService.addBook({ title: '  FOUNDATION ', author: ' isaac asimov ' }),
    ).rejects.toMatchObject({ status: 409, code: 'DUPLICATE_BOOK' });

    // Act — explicit force: true override for alternate editions
    const secondEdition = await bookService.addBook({ title: 'Foundation', author: 'Isaac Asimov', force: true });
    const thirdEdition = await bookService.addBook({ title: 'Foundation', author: 'Isaac Asimov', force: true });

    // Assert
    expect(secondEdition.id).toBe('isaac-asimov--foundation-2');
    expect(thirdEdition.id).toBe('isaac-asimov--foundation-3');
  });

  it('enforces the 250-book MVP capacity limit with STORAGE_LIMIT_EXCEEDED', async () => {
    // Arrange
    const smallCapService = new BookService({ store, maxBooks: 2 });
    await smallCapService.addBook({ title: 'Book One', author: 'Author A' });
    await smallCapService.addBook({ title: 'Book Two', author: 'Author A' });

    // Act & Assert
    await expect(
      smallCapService.addBook({ title: 'Book Three', author: 'Author A' }),
    ).rejects.toMatchObject({ status: 400, code: 'STORAGE_LIMIT_EXCEEDED' });
  });

  it('lists books filtered by status, genre, and search sorted newest first', async () => {
    // Arrange
    await store.replaceAll([
      {
        id: 'isaac-asimov--foundation', author_id: 'isaac-asimov', title: 'Foundation', author: 'Isaac Asimov',
        genre: 'Science Fiction', status: 'completed', rating: 5, cover_url: null,
        date_added: '2026-12-28T10:00:00.000Z', date_completed: '2026-12-28T12:00:00.000Z',
      },
      {
        id: 'jorge-luis-borges--ficciones', author_id: 'jorge-luis-borges', title: 'Ficciones', author: 'Jorge Luis Borges',
        genre: 'Argentine Literature', status: 'reading', rating: null, cover_url: null,
        date_added: '2026-12-30T10:00:00.000Z', date_completed: null,
      },
    ]);

    // Act
    const allResult = await bookService.listBooks();
    const statusResult = await bookService.listBooks({ status: 'completed' });
    const genreResult = await bookService.listBooks({ genre: 'argentine literature' });
    const searchResult = await bookService.listBooks({ search: 'asimov' });

    // Assert
    expect(allResult.books.map((book) => book.id)).toEqual([
      'jorge-luis-borges--ficciones',
      'isaac-asimov--foundation',
    ]);
    expect(allResult.total).toBe(2);
    expect(allResult.maxBooks).toBe(250);
    expect(allResult.profile).toBe('DEMO');
    expect(statusResult.total).toBe(1);
    expect(genreResult.books[0].title).toBe('Ficciones');
    expect(searchResult.books[0].title).toBe('Foundation');
    await expect(bookService.listBooks({ status: 'bad' })).rejects.toMatchObject({
      status: 400,
      code: 'INVALID_STATUS',
    });
  });

  it('updates editable metadata preserving immutable id, syncs new author_id, and rejects collisions or missing IDs', async () => {
    // Arrange
    const first = await bookService.addBook({ title: 'Foundation', author: 'Isaac Asimov' });
    await bookService.addBook({ title: 'I, Robot', author: 'Isaac Asimov' });

    // Act
    const updated = await bookService.updateBook(first.id, {
      author: 'I. Asimov',
      cover_url: 'https://covers.openlibrary.org/b/isbn/9780553293357-M.jpg',
      genre: 'Science Fiction',
    });

    // Assert
    expect(updated.id).toBe('isaac-asimov--foundation');
    expect(updated.author_id).toBe('i-asimov');
    expect(await store.findAuthorById('i-asimov')).not.toBeNull();
    expect(updated.cover_url).toBe('https://covers.openlibrary.org/b/isbn/9780553293357-M.jpg');
    await expect(
      bookService.updateBook(first.id, { title: 'I, Robot', author: 'Isaac Asimov' }),
    ).rejects.toMatchObject({ status: 409, code: 'DUPLICATE_BOOK' });
    await expect(
      bookService.updateBook('missing-book', { title: 'Test' }),
    ).rejects.toMatchObject({ status: 404, code: 'BOOK_NOT_FOUND' });
  });

  it('deletes an existing book and throws 404 BOOK_NOT_FOUND for missing IDs', async () => {
    // Arrange
    const created = await bookService.addBook({ title: 'Hopscotch', author: 'Julio Cortazar' });

    // Act
    const response = await bookService.deleteBook(created.id);

    // Assert
    expect(response).toEqual({ id: created.id, message: 'Book deleted successfully' });
    expect(await store.findById(created.id)).toBeNull();
    await expect(bookService.deleteBook(created.id)).rejects.toMatchObject({
      status: 404,
      code: 'BOOK_NOT_FOUND',
    });
  });

  describe('Status State Machine (BR-001, DEC-005)', () => {
    it('transitions unread -> reading -> completed and sets date_completed', async () => {
      // Arrange
      const created = await bookService.addBook({ title: 'Dune', author: 'Frank Herbert' });

      // Act
      const readingBook = await bookService.updateStatus(created.id, { status: 'reading' });
      const completedBook = await bookService.updateStatus(created.id, { status: 'completed' });

      // Assert
      expect(readingBook.status).toBe('reading');
      expect(readingBook.date_completed).toBeNull();
      expect(completedBook.status).toBe('completed');
      expect(Number.isNaN(Date.parse(completedBook.date_completed))).toBe(false);
    });

    it('keeps rating and date_completed unchanged on idempotent completed -> completed update', async () => {
      // Arrange
      const created = await bookService.addBook({ title: 'Foundation', author: 'Isaac Asimov', status: 'completed' });
      const rated = await bookService.updateRating(created.id, { rating: 5 });

      // Act
      const untouched = await bookService.updateStatus(created.id, { status: 'completed' });

      // Assert
      expect(untouched.status).toBe('completed');
      expect(untouched.rating).toBe(5);
      expect(untouched.date_completed).toBe(rated.date_completed);
    });

    it('rejects completed -> reading transition with 400 INVALID_STATUS_TRANSITION', async () => {
      // Arrange
      const created = await bookService.addBook({ title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', status: 'completed' });

      // Act & Assert
      await expect(bookService.updateStatus(created.id, { status: 'reading' })).rejects.toMatchObject({ status: 400, code: 'INVALID_STATUS_TRANSITION' });
    });

    it('requires confirm: true for completed -> unread and clears rating and date_completed', async () => {
      // Arrange
      const created = await bookService.addBook({ title: 'Guardians of Time', author: 'Poul Anderson', status: 'completed' });
      await bookService.updateRating(created.id, { rating: 4 });

      // Act & Assert — rejected without confirmation
      await expect(bookService.updateStatus(created.id, { status: 'unread' })).rejects.toMatchObject({ status: 409, code: 'CONFIRMATION_REQUIRED' });

      // Act — confirmed reset
      const resetBook = await bookService.updateStatus(created.id, { status: 'unread', confirm: true });

      // Assert
      expect(resetBook.status).toBe('unread');
      expect(resetBook.rating).toBeNull();
      expect(resetBook.date_completed).toBeNull();
    });

    it('rejects invalid status payloads and missing book IDs on updateStatus', async () => {
      // Arrange & Act & Assert
      await expect(bookService.updateStatus('any', null)).rejects.toMatchObject({
        status: 400,
        code: 'VALIDATION_ERROR',
      });
      await expect(
        bookService.updateStatus('missing', { status: 'reading' }),
      ).rejects.toMatchObject({ status: 404, code: 'BOOK_NOT_FOUND' });
    });
  });

  describe('Rating Integrity (BR-002, DEC-002)', () => {
    it('rejects rating assignment on unread or reading books with RATING_NOT_ALLOWED', async () => {
      // Arrange
      const unreadBook = await bookService.addBook({ title: 'I, Robot', author: 'Isaac Asimov' });
      const readingBook = await bookService.addBook({
        title: 'Childhoods End',
        author: 'Arthur C. Clarke',
        status: 'reading',
      });

      // Act & Assert
      await expect(
        bookService.updateRating(unreadBook.id, { rating: 5 }),
      ).rejects.toMatchObject({ status: 400, code: 'RATING_NOT_ALLOWED' });
      await expect(
        bookService.updateRating(readingBook.id, { rating: 3 }),
      ).rejects.toMatchObject({ status: 400, code: 'RATING_NOT_ALLOWED' });
    });

    it('assigns, edits, and clears ratings on completed books and rejects invalid values', async () => {
      // Arrange
      const completedBook = await bookService.addBook({
        title: 'Fahrenheit 451',
        author: 'Ray Bradbury',
        status: 'completed',
      });

      // Act
      const ratedFour = await bookService.updateRating(completedBook.id, { rating: 4 });
      const ratedFive = await bookService.updateRating(completedBook.id, { rating: 5 });
      const cleared = await bookService.updateRating(completedBook.id, { rating: null });

      // Assert
      expect(ratedFour.rating).toBe(4);
      expect(ratedFive.rating).toBe(5);
      expect(cleared.rating).toBeNull();
      await expect(bookService.updateRating(completedBook.id, { rating: 6 })).rejects.toMatchObject(
        { status: 400, code: 'INVALID_RATING' },
      );
      await expect(bookService.updateRating(completedBook.id, {})).rejects.toMatchObject({
        status: 400,
        code: 'INVALID_RATING',
      });
      await expect(bookService.updateRating('missing-id', { rating: 5 })).rejects.toMatchObject({
        status: 404,
        code: 'BOOK_NOT_FOUND',
      });
    });
  });
});
