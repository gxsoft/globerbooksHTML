import { describe, it, expect } from 'vitest';
import {
  MAX_IMPORT_BYTES,
  hasDangerousKeys,
  validateSnapshotPayload,
} from '../../src/validators/snapshot-validator.js';

describe('snapshot-validator', () => {
  it('parses and sanitizes a valid JSON snapshot string while whitelisting fields', () => {
    // Arrange
    const rawSnapshot = JSON.stringify({
      schemaVersion: '1.0',
      collections: {
        books: [
          {
            id: 'isaac-asimov--foundation',
            title: ' Foundation ',
            author: ' Isaac Asimov ',
            status: 'completed',
            rating: 5,
            cover_url: 'https://covers.openlibrary.org/b/isbn/9780553293357-M.jpg',
            genre: 'Science Fiction',
            date_added: '2026-12-30T00:00:00.000Z',
            date_completed: '2026-12-30T01:00:00.000Z',
            unexpectedField: 'should-be-stripped',
          },
          {
            title: 'Ficciones',
            author: 'Jorge Luis Borges',
          },
        ],
      },
    });

    // Act
    const result = validateSnapshotPayload(rawSnapshot);

    // Assert
    expect(result.books).toHaveLength(2);
    expect(result.books[0]).toEqual({
      id: 'isaac-asimov--foundation',
      author_id: 'isaac-asimov',
      title: 'Foundation',
      author: 'Isaac Asimov',
      status: 'completed',
      rating: 5,
      cover_url: 'https://covers.openlibrary.org/b/isbn/9780553293357-M.jpg',
      genre: 'Science Fiction',
      description: null,
      user_notes: null,
      date_added: '2026-12-30T00:00:00.000Z',
      date_completed: '2026-12-30T01:00:00.000Z',
    });
    expect(result.books[0].unexpectedField).toBeUndefined();
    expect(result.books[1].id).toBe('jorge-luis-borges--ficciones');
    expect(result.books[1].status).toBe('unread');
    expect(result.books[1].rating).toBeNull();
  });

  it('accepts a valid pre-parsed snapshot object', () => {
    // Arrange
    const snapshotObject = {
      collections: {
        books: [{ title: 'Dune', author: 'Frank Herbert', status: 'reading' }],
      },
    };

    // Act
    const result = validateSnapshotPayload(snapshotObject);

    // Assert
    expect(result.books).toHaveLength(1);
    expect(result.books[0].date_completed).toBeNull();
  });

  it('rejects malformed JSON, non-object root, missing collections.books, and oversized payload', () => {
    // Arrange
    const oversized = ' '.repeat(MAX_IMPORT_BYTES + 1);

    // Act & Assert
    expect(() => validateSnapshotPayload('{invalid json')).toThrowError(
      expect.objectContaining({ code: 'INVALID_JSON_IMPORT', status: 400 }),
    );
    expect(() => validateSnapshotPayload('[]')).toThrowError(
      expect.objectContaining({ code: 'INVALID_JSON_IMPORT', status: 400 }),
    );
    expect(() => validateSnapshotPayload(123)).toThrowError(
      expect.objectContaining({ code: 'INVALID_JSON_IMPORT', status: 400 }),
    );
    expect(() => validateSnapshotPayload({ collections: {} })).toThrowError(
      expect.objectContaining({ code: 'INVALID_JSON_IMPORT', status: 400 }),
    );
    expect(() => validateSnapshotPayload(oversized)).toThrowError(
      expect.objectContaining({ code: 'INVALID_JSON_IMPORT', status: 400 }),
    );
  });

  it('rejects prototype-pollution keys in both raw JSON strings and parsed objects', () => {
    // Arrange
    const rawWithProto = '{"__proto__":{"polluted":true},"collections":{"books":[]}}';
    const objWithConstructor = {
      collections: { books: [{ constructor: { bad: true }, title: 'A', author: 'B' }] },
    };

    // Act & Assert
    expect(hasDangerousKeys(objWithConstructor)).toBe(true);
    expect(() => validateSnapshotPayload(rawWithProto)).toThrowError(
      expect.objectContaining({ code: 'INVALID_JSON_IMPORT', status: 400 }),
    );
    expect(() => validateSnapshotPayload(objWithConstructor)).toThrowError(
      expect.objectContaining({ code: 'INVALID_JSON_IMPORT', status: 400 }),
    );
  });

  it('rejects invalid book records (rating on non-completed, non-https cover, bad timestamp, non-object item)', () => {
    // Arrange
    const ratedUnread = {
      collections: { books: [{ title: 'A', author: 'B', status: 'unread', rating: 4 }] },
    };
    const insecureCover = {
      collections: {
        books: [{ title: 'A', author: 'B', cover_url: 'http://insecure.example/x.jpg' }],
      },
    };
    const badTimestamp = {
      collections: { books: [{ title: 'A', author: 'B', date_added: 'not-a-date' }] },
    };
    const nonObjectItem = {
      collections: { books: ['not-a-book'] },
    };

    // Act & Assert
    for (const badPayload of [ratedUnread, insecureCover, badTimestamp, nonObjectItem]) {
      expect(() => validateSnapshotPayload(badPayload)).toThrowError(
        expect.objectContaining({ code: 'INVALID_JSON_IMPORT', status: 400 }),
      );
    }
  });
});
