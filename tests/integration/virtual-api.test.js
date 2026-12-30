import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SafeStorageAdapter } from '../../src/repositories/storage-adapter.js';
import { VirtualRouter, createGloberBooksApi } from '../../src/controllers/virtual-router.js';

describe('Virtual REST API (/api/v1/*) Integration & Checkpoint 2', () => {
  let api;
  let mockFetch;

  beforeEach(() => {
    mockFetch = vi.fn(async (url) => {
      if (String(url).includes('search/authors.json')) {
        return { ok: true, json: async () => ({ docs: [{ key: '/authors/OL34221A' }] }) };
      }
      return { ok: true, json: async () => ({ docs: [{ cover_i: 8231991 }] }) };
    });
    api = createGloberBooksApi({
      storageAdapter: new SafeStorageAdapter(null),
      profile: 'DEMO',
      seedBooks: [],
      seedAuthors: [],
      fetchImpl: mockFetch,
    });
  });

  it('executes Checkpoint 2 end-to-end flow: POST 201, GET 200, and 400/409 edge cases', async () => {
    // Arrange
    const validBook = {
      title: 'Foundation',
      author: 'Isaac Asimov',
      genre: 'Science Fiction',
      cover_url: 'https://covers.openlibrary.org/b/isbn/9780553293357-M.jpg',
    };

    // Act
    const createRes = await api.router.dispatch({ method: 'POST', path: '/api/v1/books', body: validBook });
    const listRes = await api.router.dispatch({ method: 'GET', path: '/api/v1/books?status=unread&search=foundation' });
    const missingTitleRes = await api.router.dispatch({ method: 'POST', path: '/api/v1/books', body: { author: 'Isaac Asimov' } });
    const badStatusRes = await api.router.dispatch({ method: 'POST', path: '/api/v1/books', body: { title: 'I, Robot', author: 'Isaac Asimov', status: 'invalid' } });
    const duplicateRes = await api.router.dispatch({ method: 'POST', path: '/api/v1/books', body: validBook });

    // Assert
    expect(createRes.status).toBe(201);
    expect(createRes.body.id).toBe('isaac-asimov--foundation');
    expect(createRes.body.book.author_id).toBe('isaac-asimov');
    expect(listRes.status).toBe(200);
    expect(listRes.body.total).toBe(1);
    expect(missingTitleRes.status).toBe(400);
    expect(missingTitleRes.body.code).toBe('VALIDATION_ERROR');
    expect(badStatusRes.status).toBe(400);
    expect(badStatusRes.body.code).toBe('INVALID_STATUS');
    expect(duplicateRes.status).toBe(409);
    expect(duplicateRes.body.code).toBe('DUPLICATE_BOOK');
  });

  it('handles PUT edit, status state machine, rating rules, and DELETE via /api/v1/books/:id/*', async () => {
    // Arrange
    const { body: created } = await api.router.dispatch({
      method: 'POST',
      path: '/api/v1/books',
      body: { title: 'Ficciones', author: 'Jorge Luis Borges' },
    });
    const bookId = created.id;

    // Act
    const rateTooEarly = await api.router.dispatch({ method: 'PUT', path: `/api/v1/books/${bookId}/rating`, body: { rating: 5 } });
    const editRes = await api.router.dispatch({ method: 'PUT', path: `/api/v1/books/${bookId}`, body: { genre: 'Argentine Literature' } });
    const completeRes = await api.router.dispatch({ method: 'PUT', path: `/api/v1/books/${bookId}/status`, body: { status: 'completed' } });
    const rateRes = await api.router.dispatch({ method: 'PUT', path: `/api/v1/books/${bookId}/rating`, body: { rating: 5 } });
    const rereadBlocked = await api.router.dispatch({ method: 'PUT', path: `/api/v1/books/${bookId}/status`, body: { status: 'reading' } });
    const unreadNeedsConfirm = await api.router.dispatch({ method: 'PUT', path: `/api/v1/books/${bookId}/status`, body: { status: 'unread' } });
    const unreadConfirmed = await api.router.dispatch({ method: 'PUT', path: `/api/v1/books/${bookId}/status`, body: { status: 'unread', confirm: true } });
    const deleteRes = await api.router.dispatch({ method: 'DELETE', path: `/api/v1/books/${bookId}` });

    // Assert
    expect(rateTooEarly.status).toBe(400);
    expect(rateTooEarly.body.code).toBe('RATING_NOT_ALLOWED');
    expect(editRes.status).toBe(200);
    expect(completeRes.status).toBe(200);
    expect(rateRes.body.book.rating).toBe(5);
    expect(rereadBlocked.status).toBe(400);
    expect(rereadBlocked.body.code).toBe('INVALID_STATUS_TRANSITION');
    expect(unreadNeedsConfirm.status).toBe(409);
    expect(unreadConfirmed.body.book.rating).toBeNull();
    expect(deleteRes.status).toBe(200);
  });

  it('handles full /api/v1/authors CRUD, referential delete guard, and Open Library /api/v1/lookup/* routes', async () => {
    // Arrange & Act — Open Library lookups (mocked fetchImpl)
    const coverLookup = await api.router.dispatch({
      method: 'GET',
      path: '/api/v1/lookup/book-cover?title=Foundation&author=Isaac%20Asimov',
    });
    const authorLookup = await api.router.dispatch({
      method: 'GET',
      path: '/api/v1/lookup/author-photo?name=Isaac%20Asimov',
    });
    const badLookup = await api.router.dispatch({
      method: 'GET',
      path: '/api/v1/lookup/book-cover',
    });

    // Act — Authors CRUD + linked-book protection
    const createAuthor = await api.router.dispatch({
      method: 'POST',
      path: '/api/v1/authors',
      body: {
        name: 'Isaac Asimov',
        openlibrary_key: authorLookup.body.openlibraryKey,
        photo_url: authorLookup.body.imageUrl,
      },
    });
    const dupAuthor = await api.router.dispatch({
      method: 'POST',
      path: '/api/v1/authors',
      body: { name: 'isaac asimov' },
    });
    await api.router.dispatch({
      method: 'POST',
      path: '/api/v1/books',
      body: { title: 'Foundation', author: 'Isaac Asimov', cover_url: coverLookup.body.imageUrl },
    });
    const listAuthors = await api.router.dispatch({ method: 'GET', path: '/api/v1/authors?search=asimov' });
    const updateAuthor = await api.router.dispatch({
      method: 'PUT',
      path: '/api/v1/authors/isaac-asimov',
      body: { name: 'Dr. Isaac Asimov' },
    });
    const blockedDelete = await api.router.dispatch({ method: 'DELETE', path: '/api/v1/authors/isaac-asimov' });
    const standaloneAuthor = await api.router.dispatch({
      method: 'POST',
      path: '/api/v1/authors',
      body: { name: 'Ray Bradbury' },
    });
    const okDelete = await api.router.dispatch({
      method: 'DELETE',
      path: `/api/v1/authors/${standaloneAuthor.body.id}`,
    });

    // Assert
    expect(coverLookup.status).toBe(200);
    expect(coverLookup.body.found).toBe(true);
    expect(coverLookup.body.imageUrl).toContain('8231991');
    expect(authorLookup.status).toBe(200);
    expect(authorLookup.body.openlibraryKey).toBe('OL34221A');
    expect(badLookup.status).toBe(400);
    expect(createAuthor.status).toBe(201);
    expect(dupAuthor.status).toBe(409);
    expect(dupAuthor.body.code).toBe('DUPLICATE_AUTHOR');
    expect(listAuthors.body.authors[0].bookCount).toBe(1);
    expect(updateAuthor.status).toBe(200);
    expect(updateAuthor.body.author.name).toBe('Dr. Isaac Asimov');
    expect(blockedDelete.status).toBe(409);
    expect(blockedDelete.body.code).toBe('AUTHOR_HAS_BOOKS');
    expect(okDelete.status).toBe(200);
  });

  it('handles dual-collection Export JSON, append-only Import JSON, and Profile Reset endpoints', async () => {
    // Arrange
    await api.router.dispatch({
      method: 'POST',
      path: '/api/v1/books',
      body: {
        title: 'Guardians of Time',
        author: 'Poul Anderson',
        author_photo_url: 'https://covers.openlibrary.org/a/olid/OL25794A-M.jpg?default=false',
      },
    });

    // Act — export, reset clear, re-import
    const exportRes = await api.router.dispatch({ method: 'GET', path: '/api/v1/database/export' });
    const clearRes = await api.router.dispatch({ method: 'POST', path: '/api/v1/database/reset', body: { mode: 'clear' } });
    const importRes = await api.router.dispatch({ method: 'POST', path: '/api/v1/database/import', body: JSON.stringify(exportRes.body) });

    // Assert
    expect(exportRes.status).toBe(200);
    expect(exportRes.body.collections.books).toHaveLength(1);
    expect(exportRes.body.collections.authors).toHaveLength(1);
    expect(clearRes.status).toBe(200);
    expect(clearRes.body.total).toBe(0);
    expect(clearRes.body.authorsTotal).toBe(0);
    expect(importRes.status).toBe(200);
    expect(importRes.body.importedCount).toBe(1);
    expect(importRes.body.importedAuthorsCount).toBe(1);
    expect(importRes.body.skippedCount).toBe(0);
  });

  it('returns 404 ROUTE_NOT_FOUND for unknown routes and 500 INTERNAL_ERROR without leaking stack traces', async () => {
    // Arrange
    const failingRouter = new VirtualRouter({
      bookController: {
        listBooks: async () => {
          throw new Error('Sensitive internal failure detail');
        },
      },
      databaseController: {},
    });

    // Act
    const unknownRoute = await api.router.dispatch({ method: 'GET', path: '/api/v1/unknown-endpoint' });
    const serverError = await failingRouter.dispatch({ method: 'GET', path: '/api/v1/books' });

    // Assert
    expect(unknownRoute.status).toBe(404);
    expect(unknownRoute.body.code).toBe('ROUTE_NOT_FOUND');
    expect(serverError.status).toBe(500);
    expect(serverError.body.code).toBe('INTERNAL_ERROR');
    expect(serverError.body.error).not.toContain('Sensitive internal failure detail');
    expect(serverError.body.stack).toBeUndefined();
  });
});
