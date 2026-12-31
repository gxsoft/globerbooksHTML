import { describe, expect, it } from 'vitest';
import {
  generateAuthorId,
  normalizeAuthorKey,
  validateAuthorName,
  validateAuthorUpdateInput,
  validateNewAuthorInput,
  validateOpenLibraryKey,
  validatePhotoUrl,
} from '../../src/validators/author-validator.js';
import { validateSnapshotPayload } from '../../src/validators/snapshot-validator.js';
import { JsonDocumentStore, SCHEMA_VERSION } from '../../src/repositories/json-document-store.js';
import { SafeStorageAdapter } from '../../src/repositories/storage-adapter.js';

describe('author-validator', () => {
  it('generates deterministic normalized author slugs stripping diacritics', () => {
    // Arrange
    const rawName = '  Julio Cortázar  ';

    // Act
    const authorId = generateAuthorId(rawName);
    const key = normalizeAuthorKey(rawName);

    // Assert
    expect(authorId).toBe('julio-cortazar');
    expect(key).toBe('julio cortázar');
  });

  it('validates author name and openlibrary_key constraints', () => {
    // Arrange
    const longName = 'A'.repeat(201);

    // Act & Assert
    expect(validateAuthorName('  Isaac Asimov  ')).toBe('Isaac Asimov');
    expect(() => validateAuthorName('')).toThrowError('Author name is required');
    expect(() => validateAuthorName(longName)).toThrowError('must not exceed 200');
    expect(validateOpenLibraryKey(' OL34221A ')).toBe('OL34221A');
    expect(validateOpenLibraryKey('')).toBeNull();
    expect(() => validateOpenLibraryKey(123)).toThrowError('string or null');
    expect(() => validateOpenLibraryKey('bad key/path')).toThrowError('format is invalid');
  });

  it('enforces https-only photo_url with INVALID_PHOTO_URL on unsafe schemes', () => {
    // Arrange
    const validUrl = 'https://covers.openlibrary.org/a/olid/OL34221A-M.jpg?default=false';
    const unsafeUrls = [
      'http://covers.openlibrary.org/a/olid/OL34221A-M.jpg',
      'javascript:alert(1)',
      'data:image/png;base64,abc',
      'not-a-url',
      `https://example.com/${'x'.repeat(2050)}`,
      42,
    ];

    // Act & Assert
    expect(validatePhotoUrl(validUrl)).toBe(validUrl);
    expect(validatePhotoUrl(null)).toBeNull();
    expect(validatePhotoUrl('   ')).toBeNull();
    for (const candidate of unsafeUrls) {
      try {
        validatePhotoUrl(candidate);
        expect.unreachable('Should have rejected unsafe photo_url');
      } catch (err) {
        expect(err.code).toBe('INVALID_PHOTO_URL');
        expect(err.status).toBe(400);
      }
    }
  });

  it('validates new author and partial author update payloads', () => {
    // Arrange
    const newPayload = {
      name: 'Ursula K. Le Guin',
      openlibrary_key: 'OL31356A',
      photo_url: 'https://covers.openlibrary.org/a/olid/OL31356A-M.jpg?default=false',
    };

    // Act
    const validatedCreate = validateNewAuthorInput(newPayload);
    const validatedPatch = validateAuthorUpdateInput({ photo_url: null });

    // Assert
    expect(validatedCreate).toEqual({
      ...newPayload,
      birth_date: null,
      death_date: null,
      summary: null,
    });
    expect(validatedPatch).toEqual({ photo_url: null });
    expect(() => validateNewAuthorInput(null)).toThrowError('JSON object');
    expect(() => validateAuthorUpdateInput([])).toThrowError('JSON object');
    expect(() => validateAuthorUpdateInput({})).toThrowError('At least one editable field');
  });
});

describe('snapshot-validator authors support', () => {
  it('validates snapshots with both books and authors collections and derives author_id', () => {
    // Arrange
    const snapshot = {
      schemaVersion: '1.1',
      collections: {
        books: [{ title: 'Foundation', author: 'Isaac Asimov', status: 'unread', extra: 'strip' }],
        authors: [
          {
            name: 'Isaac Asimov',
            openlibrary_key: 'OL34221A',
            photo_url: 'https://covers.openlibrary.org/a/olid/OL34221A-M.jpg?default=false',
            extraField: 'strip',
          },
        ],
      },
    };

    // Act
    const result = validateSnapshotPayload(snapshot);

    // Assert
    expect(result.books).toHaveLength(1);
    expect(result.books[0].author_id).toBe('isaac-asimov');
    expect(result.authors).toHaveLength(1);
    expect(result.authors[0]).toMatchObject({
      id: 'isaac-asimov',
      name: 'Isaac Asimov',
      openlibrary_key: 'OL34221A',
    });
    expect(result.authors[0]).not.toHaveProperty('extraField');
  });

  it('remains backward-compatible with v1.0 snapshots without collections.authors', () => {
    // Arrange
    const legacySnapshot = {
      schemaVersion: '1.0',
      collections: { books: [{ title: 'Ficciones', author: 'Jorge Luis Borges' }] },
    };

    // Act
    const result = validateSnapshotPayload(legacySnapshot);

    // Assert
    expect(result.books[0].author_id).toBe('jorge-luis-borges');
    expect(result.authors).toEqual([]);
  });

  it('rejects invalid collections.authors structure or invalid author records', () => {
    // Arrange
    const nonArrayAuthors = { collections: { books: [], authors: {} } };
    const badAuthorRecord = {
      collections: {
        books: [],
        authors: [{ name: 'Bad Author', photo_url: 'http://insecure.example/a.jpg' }],
      },
    };
    const nonObjectAuthor = { collections: { books: [], authors: ['not-object'] } };

    // Act & Assert
    expect(() => validateSnapshotPayload(nonArrayAuthors)).toThrowError('must be an array');
    expect(() => validateSnapshotPayload(badAuthorRecord)).toThrowError('Invalid author record');
    expect(() => validateSnapshotPayload(nonObjectAuthor)).toThrowError('must be an object');
  });
});

describe('JsonDocumentStore multi-collection (books + authors)', () => {
  it('supports full author CRUD, profile isolation, and seed restoration', async () => {
    // Arrange
    const adapter = new SafeStorageAdapter(null);
    const seedAuthor = {
      id: 'isaac-asimov',
      name: 'Isaac Asimov',
      openlibrary_key: 'OL34221A',
      photo_url: 'https://covers.openlibrary.org/a/olid/OL34221A-M.jpg?default=false',
      date_added: '2026-12-30T00:00:00.000Z',
    };
    const store = new JsonDocumentStore({
      storageAdapter: adapter,
      profile: 'DEMO',
      seedBooks: [],
      seedAuthors: [seedAuthor],
    });

    // Act
    const initialAuthors = await store.findAllAuthors();
    const inserted = await store.insertAuthor({
      id: 'ray-bradbury',
      name: 'Ray Bradbury',
      openlibrary_key: 'OL24136A',
      photo_url: null,
      date_added: '2026-12-30T01:00:00.000Z',
    });
    const foundById = await store.findAuthorById('ray-bradbury');
    const foundOne = await store.findOneAuthor((item) => item.name === 'Ray Bradbury');
    const updated = await store.updateAuthor('ray-bradbury', { name: 'Ray Douglas Bradbury' });
    const missingUpdate = await store.updateAuthor('missing', { name: 'Ghost' });
    const deleted = await store.deleteAuthor('ray-bradbury');
    const missingDelete = await store.deleteAuthor('ray-bradbury');
    store.setProfile('TEST');
    const testAuthors = await store.findAllAuthors();
    store.setProfile('DEMO');
    await store.clear();
    const clearedAuthors = await store.findAllAuthors();
    await store.restoreSeed();
    const restoredAuthors = await store.findAllAuthors();
    const exported = await store.exportSnapshot();

    // Assert
    expect(initialAuthors).toHaveLength(1);
    expect(inserted.id).toBe('ray-bradbury');
    expect(foundById.name).toBe('Ray Bradbury');
    expect(foundOne.id).toBe('ray-bradbury');
    expect(updated.name).toBe('Ray Douglas Bradbury');
    expect(missingUpdate).toBeNull();
    expect(deleted).toBe(true);
    expect(missingDelete).toBe(false);
    expect(testAuthors).toHaveLength(1);
    expect(clearedAuthors).toEqual([]);
    expect(restoredAuthors).toHaveLength(1);
    expect(exported.schemaVersion).toBe(SCHEMA_VERSION);
    expect(exported.collections.authors).toHaveLength(1);
  });

  it('auto-migrates cached v1.0 snapshots lacking collections.authors', async () => {
    // Arrange
    const adapter = new SafeStorageAdapter(null);
    adapter.setItem(
      'globerbooks_db_DEMO',
      JSON.stringify({ schemaVersion: '1.0', profile: 'DEMO', collections: { books: [] } }),
    );
    const store = new JsonDocumentStore({ storageAdapter: adapter, profile: 'DEMO' });

    // Act
    const authors = await store.findAllAuthors();
    const exported = await store.exportSnapshot();

    // Assert
    expect(authors).toEqual([]);
    expect(exported.schemaVersion).toBe('1.1');
    expect(exported.collections.authors).toEqual([]);
  });
});
