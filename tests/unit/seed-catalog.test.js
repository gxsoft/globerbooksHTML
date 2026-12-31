import { describe, expect, it } from 'vitest';
import { APP_META } from '../../src/data/app-meta.js';
import { SEED_AUTHORS } from '../../src/data/seed-authors.js';
import { SEED_BOOKS } from '../../src/data/seed-books.js';
import { validateNewAuthorInput } from '../../src/validators/author-validator.js';
import { validateNewBookInput } from '../../src/validators/book-validator.js';

const EXPECTED_SF_AUTHORS = [
  'Isaac Asimov',
  'Robert A. Heinlein',
  'Ursula K. Le Guin',
  'Poul Anderson',
  'Theodore Sturgeon',
  'Arthur C. Clarke',
  'Ray Bradbury',
];

const EXPECTED_AR_AUTHORS = [
  'Julio Cortazar',
  'Jorge Luis Borges',
  'Juan Jose Saer',
  'Carlos Gamerro',
  'Abelardo Castillo',
];

describe('APP_META and Open Library Starter Catalog (12 Authors + 120 Books)', () => {
  it('defines complete v4.0 APP_META metadata', () => {
    // Arrange & Act
    const requiredKeys = ['projectSlug', 'title', 'version', 'generatedAt', 'changelog'];

    // Assert
    for (const key of requiredKeys) {
      expect(typeof APP_META[key]).toBe('string');
      expect(APP_META[key].trim().length).toBeGreaterThan(0);
    }
    expect(APP_META.version).toMatch(/^v\d+\.\d+$/);
  });

  it('provides exactly 12 unique curated authors with valid Open Library keys and HTTPS photo URLs', () => {
    // Arrange
    const expectedNames = [...EXPECTED_SF_AUTHORS, ...EXPECTED_AR_AUTHORS];

    // Act
    const authorIds = new Set(SEED_AUTHORS.map((author) => author.id));
    const authorNames = SEED_AUTHORS.map((author) => author.name);

    // Assert
    expect(SEED_AUTHORS).toHaveLength(12);
    expect(authorIds.size).toBe(12);
    for (const expectedName of expectedNames) {
      expect(authorNames).toContain(expectedName);
    }
    for (const author of SEED_AUTHORS) {
      expect(() => validateNewAuthorInput(author)).not.toThrow();
      expect(Number.isNaN(Date.parse(author.date_added))).toBe(false);
      if (author.photo_url !== null) {
        expect(author.photo_url.startsWith('https://covers.openlibrary.org/')).toBe(true);
      }
    }
  });

  it('provides exactly 120 unique books (70 SF + 50 Argentine Lit, 10 per author) linked to SEED_AUTHORS', () => {
    // Arrange
    const authorIdSet = new Set(SEED_AUTHORS.map((author) => author.id));
    const countByAuthor = new Map();

    // Act
    const bookIds = new Set();
    let sfCount = 0;
    let arCount = 0;
    let openLibraryCovers = 0;

    for (const book of SEED_BOOKS) {
      bookIds.add(book.id);
      countByAuthor.set(book.author, (countByAuthor.get(book.author) ?? 0) + 1);
      if (book.genre === 'Science Fiction') sfCount += 1;
      if (book.genre === 'Argentine Literature') arCount += 1;
      if (book.cover_url && book.cover_url.startsWith('https://covers.openlibrary.org/')) {
        openLibraryCovers += 1;
      }
    }

    // Assert
    expect(SEED_BOOKS).toHaveLength(120);
    expect(bookIds.size).toBe(120);
    expect(sfCount).toBe(70);
    expect(arCount).toBe(50);
    expect(openLibraryCovers).toBeGreaterThanOrEqual(90);

    for (const authorName of [...EXPECTED_SF_AUTHORS, ...EXPECTED_AR_AUTHORS]) {
      expect(countByAuthor.get(authorName)).toBe(10);
    }

    const titles = SEED_BOOKS.map((book) => book.title);
    expect(titles).toContain('Foundation');
    expect(titles).toContain('I, Robot');
    expect(titles).toContain('Guardians of Time');

    let completedCount = 0;
    for (const book of SEED_BOOKS) {
      expect(authorIdSet.has(book.author_id)).toBe(true);
      expect(typeof book.description).toBe('string');
      expect(book.description.length).toBeGreaterThan(10);
      if (book.status === 'completed') {
        completedCount += 1;
        expect([4, 5]).toContain(book.rating);
        expect(Number.isNaN(Date.parse(book.date_completed))).toBe(false);
      } else {
        expect(book.status).toBe('unread');
        expect(book.rating).toBeNull();
        expect(book.date_completed).toBeNull();
      }
      expect(Number.isNaN(Date.parse(book.date_added))).toBe(false);
      expect(() => validateNewBookInput(book)).not.toThrow();
    }
    expect(completedCount).toBe(24);
  });
});
