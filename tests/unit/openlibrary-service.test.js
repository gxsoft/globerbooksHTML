import { describe, expect, it, vi } from 'vitest';
import { OpenLibraryLookupService } from '../../src/services/openlibrary-service.js';

describe('OpenLibraryLookupService', () => {
  it('resolves book cover URL from Open Library cover_i and falls back to ISBN when cover_i is absent', async () => {
    // Arrange
    const fetchCoverId = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ docs: [{ title: 'Foundation', cover_i: 8231991 }] }),
    });
    const fetchIsbn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ docs: [{ title: 'Ficciones', isbn: ['978-0802130303'] }] }),
    });

    // Act
    const serviceById = new OpenLibraryLookupService({ fetchImpl: fetchCoverId });
    const serviceByIsbn = new OpenLibraryLookupService({ fetchImpl: fetchIsbn });
    const coverById = await serviceById.lookupBookCover({
      title: 'Foundation',
      author: 'Isaac Asimov',
    });
    const coverByIsbn = await serviceByIsbn.lookupBookCover({ title: 'Ficciones' });

    // Assert
    expect(coverById).toEqual({
      found: true,
      imageUrl: 'https://covers.openlibrary.org/b/id/8231991-M.jpg?default=false',
      source: 'openlibrary',
    });
    expect(fetchCoverId).toHaveBeenCalledWith(
      expect.stringContaining('title=Foundation&limit=5'),
      expect.any(Object),
    );
    expect(coverByIsbn).toEqual({
      found: true,
      imageUrl: 'https://covers.openlibrary.org/b/isbn/9780802130303-M.jpg?default=false',
      source: 'openlibrary',
    });
  });

  it('resolves author photo URL and OLID from Open Library author search', async () => {
    // Arrange
    const fetchAuthor = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ docs: [{ key: '/authors/OL34221A', name: 'Isaac Asimov' }] }),
    });
    const service = new OpenLibraryLookupService({ fetchImpl: fetchAuthor });

    // Act
    const result = await service.lookupAuthorPhoto({ name: 'Isaac Asimov' });

    // Assert
    expect(result).toEqual({
      found: true,
      imageUrl: 'https://covers.openlibrary.org/a/olid/OL34221A-M.jpg?default=false',
      openlibraryKey: 'OL34221A',
      source: 'openlibrary',
    });
  });

  it('returns graceful found=false misses on empty results, HTTP errors, network throws, or missing fetch', async () => {
    // Arrange
    const emptyFetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ docs: [] }) });
    const httpErrorFetch = vi.fn().mockResolvedValue({ ok: false, status: 503 });
    const failingFetch = vi.fn().mockRejectedValue(new Error('Network offline'));

    // Act
    const missBook = await new OpenLibraryLookupService({ fetchImpl: emptyFetch }).lookupBookCover({
      title: 'Unknown Book',
    });
    const httpErrAuthor = await new OpenLibraryLookupService({
      fetchImpl: httpErrorFetch,
    }).lookupAuthorPhoto({ name: 'Unknown Author' });
    const netErrBook = await new OpenLibraryLookupService({
      fetchImpl: failingFetch,
    }).lookupBookCover({ title: 'Offline Book' });
    const noFetchAuthor = await new OpenLibraryLookupService({
      fetchImpl: null,
    }).lookupAuthorPhoto({ name: 'No Fetch' });

    // Assert
    expect(missBook).toEqual({ found: false, imageUrl: null, source: 'openlibrary' });
    expect(httpErrAuthor).toEqual({
      found: false,
      imageUrl: null,
      openlibraryKey: null,
      source: 'openlibrary',
    });
    expect(netErrBook).toEqual({ found: false, imageUrl: null, source: 'openlibrary' });
    expect(noFetchAuthor).toEqual({
      found: false,
      imageUrl: null,
      openlibraryKey: null,
      source: 'openlibrary',
    });
  });

  it('rejects empty lookup inputs with 400 VALIDATION_ERROR', async () => {
    // Arrange
    const service = new OpenLibraryLookupService({ fetchImpl: null });

    // Act & Assert
    await expect(service.lookupBookCover({ title: '   ' })).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
    });
    await expect(service.lookupAuthorPhoto({ name: '' })).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  });
});
