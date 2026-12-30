import { describe, it, expect, beforeEach } from 'vitest';
import { SafeStorageAdapter } from '../../src/repositories/storage-adapter.js';
import { VirtualRouter, createGloberBooksApi } from '../../src/controllers/virtual-router.js';

describe('Virtual REST API (/api/v1/*) Integration & Checkpoint 2', () => {
  let api;

  beforeEach(() => {
    api = createGloberBooksApi({
      storageAdapter: new SafeStorageAdapter(null),
      profile: 'DEMO',
      seedBooks: [],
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

    // Act — create book & verify list
    const createRes = await api.router.dispatch({
      method: 'POST',
      path: '/api/v1/books',
      body: validBook,
    });
    const listRes = await api.router.dispatch({
      method: 'GET',
      path: '/api/v1/books?status=unread&search=foundation',
    });

    // Act — edge cases (missing title, invalid status, duplicate)
    const missingTitleRes = await api.router.dispatch({
      method: 'POST',
      path: '/api/v1/books',
      body: { author: 'Isaac Asimov' },
    });
    const badStatusRes = await api.router.dispatch({
      method: 'POST',
      path: '/api/v1/books',
      body: { title: 'I, Robot', author: 'Isaac Asimov', status: 'invalid' },
    });
    const duplicateRes = await api.router.dispatch({
      method: 'POST',
      path: '/api/v1/books',
      body: validBook,
    });

    // Assert
    expect(createRes.status).toBe(201);
    expect(createRes.body.id).toBe('isaac-asimov--foundation');
    expect(listRes.status).toBe(200);
    expect(listRes.body.total).toBe(1);
    expect(listRes.body.books[0].title).toBe('Foundation');

    expect(missingTitleRes.status).toBe(400);
    expect(missingTitleRes.body.code).toBe('VALIDATION_ERROR');
    expect(missingTitleRes.body.timestamp).toBeTruthy();

    expect(badStatusRes.status).toBe(400);
    expect(badStatusRes.body.code).toBe('INVALID_STATUS');

    expect(duplicateRes.status).toBe(409);
    expect(duplicateRes.body.code).toBe('DUPLICATE_BOOK');
    expect(duplicateRes.body.existingBook.id).toBe('isaac-asimov--foundation');
  });

  it('handles PUT edit, status state machine, rating rules, and DELETE via /api/v1/books/:id/*', async () => {
    // Arrange
    const { body: created } = await api.router.dispatch({
      method: 'POST',
      path: '/api/v1/books',
      body: { title: 'Ficciones', author: 'Jorge Luis Borges' },
    });
    const bookId = created.id;

    // Act — rate before completed (400), edit metadata (200), complete (200), rate (200)
    const rateTooEarly = await api.router.dispatch({
      method: 'PUT',
      path: `/api/v1/books/${bookId}/rating`,
      body: { rating: 5 },
    });
    const editRes = await api.router.dispatch({
      method: 'PUT',
      path: `/api/v1/books/${bookId}`,
      body: { genre: 'Argentine Literature' },
    });
    const completeRes = await api.router.dispatch({
      method: 'PUT',
      path: `/api/v1/books/${bookId}/status`,
      body: { status: 'completed' },
    });
    const rateRes = await api.router.dispatch({
      method: 'PUT',
      path: `/api/v1/books/${bookId}/rating`,
      body: { rating: 5 },
    });
    const rereadBlocked = await api.router.dispatch({
      method: 'PUT',
      path: `/api/v1/books/${bookId}/status`,
      body: { status: 'reading' },
    });
    const unreadNeedsConfirm = await api.router.dispatch({
      method: 'PUT',
      path: `/api/v1/books/${bookId}/status`,
      body: { status: 'unread' },
    });
    const unreadConfirmed = await api.router.dispatch({
      method: 'PUT',
      path: `/api/v1/books/${bookId}/status`,
      body: { status: 'unread', confirm: true },
    });
    const deleteRes = await api.router.dispatch({
      method: 'DELETE',
      path: `/api/v1/books/${bookId}`,
    });

    // Assert
    expect(rateTooEarly.status).toBe(400);
    expect(rateTooEarly.body.code).toBe('RATING_NOT_ALLOWED');
    expect(editRes.status).toBe(200);
    expect(editRes.body.book.genre).toBe('Argentine Literature');
    expect(completeRes.status).toBe(200);
    expect(rateRes.status).toBe(200);
    expect(rateRes.body.book.rating).toBe(5);
    expect(rereadBlocked.status).toBe(400);
    expect(rereadBlocked.body.code).toBe('INVALID_STATUS_TRANSITION');
    expect(unreadNeedsConfirm.status).toBe(409);
    expect(unreadNeedsConfirm.body.code).toBe('CONFIRMATION_REQUIRED');
    expect(unreadConfirmed.status).toBe(200);
    expect(unreadConfirmed.body.book.rating).toBeNull();
    expect(deleteRes.status).toBe(200);
  });

  it('handles Export JSON, append-only Import JSON, and Profile Reset endpoints', async () => {
    // Arrange
    await api.router.dispatch({
      method: 'POST',
      path: '/api/v1/books',
      body: { title: 'Guardians of Time', author: 'Poul Anderson' },
    });

    // Act — export, reset clear, re-import
    const exportRes = await api.router.dispatch({
      method: 'GET',
      path: '/api/v1/database/export',
    });
    const clearRes = await api.router.dispatch({
      method: 'POST',
      path: '/api/v1/database/reset',
      body: { mode: 'clear' },
    });
    const importRes = await api.router.dispatch({
      method: 'POST',
      path: '/api/v1/database/import',
      body: JSON.stringify(exportRes.body),
    });

    // Assert
    expect(exportRes.status).toBe(200);
    expect(exportRes.body.collections.books).toHaveLength(1);
    expect(clearRes.status).toBe(200);
    expect(clearRes.body.total).toBe(0);
    expect(importRes.status).toBe(200);
    expect(importRes.body.importedCount).toBe(1);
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
    const unknownRoute = await api.router.dispatch({
      method: 'GET',
      path: '/api/v1/unknown-endpoint',
    });
    const serverError = await failingRouter.dispatch({
      method: 'GET',
      path: '/api/v1/books',
    });

    // Assert
    expect(unknownRoute.status).toBe(404);
    expect(unknownRoute.body.code).toBe('ROUTE_NOT_FOUND');
    expect(serverError.status).toBe(500);
    expect(serverError.body.code).toBe('INTERNAL_ERROR');
    expect(serverError.body.error).not.toContain('Sensitive internal failure detail');
    expect(serverError.body.stack).toBeUndefined();
  });
});
