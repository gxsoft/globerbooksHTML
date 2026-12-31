import { describe, it, expect } from 'vitest';
import {
  MAX_AUTHOR_LENGTH,
  MAX_COVER_URL_LENGTH,
  MAX_GENRE_LENGTH,
  MAX_TITLE_LENGTH,
  generateBookId,
  normalizeBookKey,
  slugifySegment,
  validateAuthor,
  validateBookUpdateInput,
  validateCoverUrl,
  validateGenre,
  validateNewBookInput,
  validateRating,
  validateStatus,
  validateTitle,
} from '../../src/validators/book-validator.js';

describe('book-validator', () => {
  describe('slugifySegment, generateBookId & normalizeBookKey', () => {
    it('generates deterministic lowercase slugs stripping diacritics and punctuation', () => {
      // Arrange
      const author = 'Julio Cortázar';
      const title = 'Hopscotch (Rayuela)!';

      // Act
      const bookId = generateBookId(author, title);
      const bookKey = normalizeBookKey('  Isaac Asimov ', ' FOUNDATION ');

      // Assert
      expect(bookId).toBe('julio-cortazar--hopscotch-rayuela');
      expect(bookKey).toBe('isaac asimov::foundation');
    });

    it('falls back to "item" when segment has no alphanumeric characters', () => {
      // Arrange & Act
      const fallbackSlug = slugifySegment('!!! ---');

      // Assert
      expect(fallbackSlug).toBe('item');
    });
  });

  describe('validateTitle & validateAuthor', () => {
    it('trims valid title and author values', () => {
      // Arrange & Act
      const cleanTitle = validateTitle('  Foundation  ');
      const cleanAuthor = validateAuthor('  Isaac Asimov  ');

      // Assert
      expect(cleanTitle).toBe('Foundation');
      expect(cleanAuthor).toBe('Isaac Asimov');
    });

    it('rejects empty, non-string, or oversized title and author', () => {
      // Arrange
      const longTitle = 'A'.repeat(MAX_TITLE_LENGTH + 1);
      const longAuthor = 'B'.repeat(MAX_AUTHOR_LENGTH + 1);

      // Act & Assert
      expect(() => validateTitle('')).toThrowError(/Title is required/);
      expect(() => validateTitle(123)).toThrowError(/Title is required/);
      expect(() => validateTitle(longTitle)).toThrowError(/500/);
      expect(() => validateAuthor('   ')).toThrowError(/Author is required/);
      expect(() => validateAuthor(null)).toThrowError(/Author is required/);
      expect(() => validateAuthor(longAuthor)).toThrowError(/200/);
    });
  });

  describe('validateStatus (BR-001)', () => {
    it('defaults undefined status to unread when defaultToUnread is true', () => {
      // Arrange & Act
      const status = validateStatus(undefined, true);

      // Assert
      expect(status).toBe('unread');
    });

    it('accepts valid statuses and rejects invalid ones with INVALID_STATUS', () => {
      // Arrange & Act & Assert
      expect(validateStatus('unread')).toBe('unread');
      expect(validateStatus('reading')).toBe('reading');
      expect(validateStatus('completed')).toBe('completed');
      expect(() => validateStatus('archived')).toThrowError(
        expect.objectContaining({ code: 'INVALID_STATUS', status: 400 }),
      );
      expect(() => validateStatus(undefined, false)).toThrowError(
        expect.objectContaining({ code: 'INVALID_STATUS', status: 400 }),
      );
    });
  });

  describe('validateRating (BR-002)', () => {
    it('accepts integer ratings 1..5 and null', () => {
      // Arrange & Act & Assert
      expect(validateRating(null)).toBeNull();
      expect(validateRating(1)).toBe(1);
      expect(validateRating(5)).toBe(5);
    });

    it('rejects floats, out-of-range numbers, and strings with INVALID_RATING', () => {
      // Arrange
      const invalidRatings = [0, 6, 3.5, '5', NaN, undefined];

      // Act & Assert
      for (const badRating of invalidRatings) {
        expect(() => validateRating(badRating)).toThrowError(
          expect.objectContaining({ code: 'INVALID_RATING', status: 400 }),
        );
      }
    });
  });

  describe('validateCoverUrl (BR-004, DEC-009)', () => {
    it('accepts null, undefined, empty string, and valid https:// URLs', () => {
      // Arrange
      const validUrl = 'https://covers.openlibrary.org/b/isbn/9780553293357-M.jpg';

      // Act & Assert
      expect(validateCoverUrl(null)).toBeNull();
      expect(validateCoverUrl(undefined)).toBeNull();
      expect(validateCoverUrl('   ')).toBeNull();
      expect(validateCoverUrl(` ${validUrl} `)).toBe(validUrl);
    });

    it('rejects http://, javascript:, data:, file:, malformed, non-string, and oversized URLs', () => {
      // Arrange
      const invalidUrls = [
        'http://example.com/cover.jpg',
        'javascript:alert(1)',
        'data:image/svg+xml,<svg/>',
        'file:///etc/passwd',
        'not-a-valid-url',
        12345,
        `https://example.com/${'a'.repeat(MAX_COVER_URL_LENGTH)}`,
      ];

      // Act & Assert
      for (const badUrl of invalidUrls) {
        expect(() => validateCoverUrl(badUrl)).toThrowError(
          expect.objectContaining({ code: 'INVALID_COVER_URL', status: 400 }),
        );
      }
    });
  });

  describe('validateGenre, validateNewBookInput & validateBookUpdateInput', () => {
    it('validates optional genre and rejects oversized or non-string genre', () => {
      // Arrange
      const longGenre = 'G'.repeat(MAX_GENRE_LENGTH + 1);

      // Act & Assert
      expect(validateGenre(null)).toBeNull();
      expect(validateGenre('   ')).toBeNull();
      expect(validateGenre(' Science Fiction ')).toBe('Science Fiction');
      expect(() => validateGenre(42)).toThrowError(/Genre must be a string/);
      expect(() => validateGenre(longGenre)).toThrowError(/100/);
    });

    it('validates complete new book input and rejects non-object payloads', () => {
      // Arrange
      const rawPayload = {
        title: ' Foundation ',
        author: ' Isaac Asimov ',
        genre: ' Science Fiction ',
        cover_url: 'https://covers.openlibrary.org/b/isbn/9780553293357-M.jpg',
        force: true,
      };

      // Act
      const validated = validateNewBookInput(rawPayload);

      // Assert
      expect(validated).toEqual({
        title: 'Foundation',
        author: 'Isaac Asimov',
        status: 'unread',
        genre: 'Science Fiction',
        cover_url: 'https://covers.openlibrary.org/b/isbn/9780553293357-M.jpg',
        description: null,
        user_notes: null,
        force: true,
      });
      expect(() => validateNewBookInput(null)).toThrowError(/JSON object/);
      expect(() => validateNewBookInput([])).toThrowError(/JSON object/);
    });

    it('validates partial book update payload and rejects empty or non-object updates', () => {
      // Arrange & Act
      const partial = validateBookUpdateInput({
        title: 'Foundation and Empire',
        author: 'Isaac Asimov',
        genre: 'Science Fiction',
        cover_url: null,
      });

      // Assert
      expect(partial).toEqual({
        title: 'Foundation and Empire',
        author: 'Isaac Asimov',
        genre: 'Science Fiction',
        cover_url: null,
      });
      expect(() => validateBookUpdateInput({})).toThrowError(/At least one editable field/);
      expect(() => validateBookUpdateInput('invalid')).toThrowError(/JSON object/);
    });
  });
});
