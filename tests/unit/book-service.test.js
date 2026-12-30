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

  it('adds a valid book with deterministic slug ID and default unread status', async () => {
    // Arrange
    const payload = {
      title: 'Foundation',
      author: 'Isaac Asimov',
      genre: 'Science Fiction',
      cover_url: 'https://covers.openlibrary.org/b/isbn/9780553293357-M.jpg',
    };

    // Act
    const created = await bookService.addBook(payload);

    // Assert
    expect(created.id).toBe('isaac-asimov--foundation');
    expect(created.status).toBe('unread');
    expect(created.rating).toBeNull();
    expect(created.date_completed).toBeNull();
    expect(Number.isNaN(Date.parse(created.date_added))).toBe(false);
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
    const secondEdition = await bookService.addBook({
      title: 'Foundation',
      author: 'Isaac Asimov',
      force: true,
    });
    const thirdEdition = await bookService.addBook({
      title: 'Foundation',
      author: 'Isaac Asimov',
      force: true,
    });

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
        id: 'isaac-asimov--foundation',
        title: 'Foundation',
        author: 'Isaac Asimov',
        genre: 'Science Fiction',
        status: 'completed',
        rating: 5,
        cover_url: null,
        date_added: '2026-12-28T10:00:00.000Z',
        date_completed: '2026-12-28T12:00:00.000Z',
      },
      {
        id: 'jorge-luis-borges--ficciones',
        title: 'Ficciones',
        author: 'Jorge Luis Borges',
        genre: 'Argentine Literature',
        status: 'reading',
        rating: null,
        cover_url: null,
        date_added: '2026-12-30T10:00:00.000Z',
        date_completed: null,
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

  it('updates editable metadata preserving immutable id and rejects collisions or missing IDs', async () => {
    // Arrange
    const first = await bookService.addBook({ title: 'Foundation', author: 'Isaac Asimov' });
    await bookService.addBook({ title: 'I, Robot', author: 'Isaac Asimov' });

    // Act
    const updated = await bookService.updateBook(first.id, {
      cover_url: 'https://covers.openlibrary.org/b/isbn/9780553293357-M.jpg',
      genre: 'Science Fiction',
    });

    // Assert
    expect(updated.id).toBe('isaac-asimov--foundation');
    expect(updated.cover_url).toBe('https://covers.openlibrary.org/b/isbn/9780553293357-M.jpg');
    await expect(
      bookService.updateBook(first.id, { title: 'I, Robot' }),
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
});
