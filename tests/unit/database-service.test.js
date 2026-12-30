import { describe, it, expect, beforeEach } from 'vitest';
import { SafeStorageAdapter } from '../../src/repositories/storage-adapter.js';
import { JsonDocumentStore } from '../../src/repositories/json-document-store.js';
import { DatabaseService } from '../../src/services/database-service.js';

describe('DatabaseService (Export, Append-Only Import & Reset)', () => {
  const seedBook = {
    id: 'isaac-asimov--foundation',
    title: 'Foundation',
    author: 'Isaac Asimov',
    status: 'unread',
    rating: null,
    cover_url: null,
    genre: 'Science Fiction',
    date_added: '2026-12-30T00:00:00.000Z',
    date_completed: null,
  };

  let store;
  let databaseService;

  beforeEach(() => {
    const adapter = new SafeStorageAdapter(null);
    store = new JsonDocumentStore({ storageAdapter: adapter, seedBooks: [seedBook] });
    databaseService = new DatabaseService({ store });
  });

  it('exports the active profile NoSQL JSON snapshot and supports switching profiles', async () => {
    // Arrange & Act
    const exported = await databaseService.exportDatabase();
    const switched = databaseService.setProfile('TEST');

    // Assert
    expect(exported.schemaVersion).toBe('1.0');
    expect(exported.profile).toBe('DEMO');
    expect(exported.collections.books).toHaveLength(1);
    expect(switched).toBe('TEST');
    expect(databaseService.getProfile()).toBe('TEST');
  });

  it('imports strictly new books while skipping ID collisions, duplicate title+author, and intra-file duplicates', async () => {
    // Arrange
    const payload = JSON.stringify({
      schemaVersion: '1.0',
      collections: {
        books: [
          { id: 'isaac-asimov--foundation', title: 'Different Title', author: 'Someone' },
          { id: 'different-id', title: ' FOUNDATION ', author: ' isaac asimov ' },
          { title: 'Ficciones', author: 'Jorge Luis Borges', status: 'completed', rating: 5 },
          { title: 'ficciones', author: 'JORGE LUIS BORGES', status: 'unread' },
          { title: 'The Aleph', author: 'Jorge Luis Borges', status: 'reading' },
        ],
      },
    });

    // Act
    const result = await databaseService.importDatabase(payload);
    const booksAfter = await store.findAll();

    // Assert
    expect(result).toEqual({
      importedCount: 2,
      skippedCount: 3,
      total: 3,
      message: 'Database imported successfully',
    });
    expect(booksAfter.map((book) => book.title)).toEqual(['Foundation', 'Ficciones', 'The Aleph']);
  });

  it('enforces the 250-book cap on import and leaves store unchanged on failure', async () => {
    // Arrange
    const cappedService = new DatabaseService({ store, maxBooks: 2 });
    const tooManyPayload = {
      collections: {
        books: [
          { title: 'Book A', author: 'Author 1' },
          { title: 'Book B', author: 'Author 2' },
        ],
      },
    };

    // Act & Assert — exceeds cap
    await expect(cappedService.importDatabase(tooManyPayload)).rejects.toMatchObject({
      status: 400,
      code: 'STORAGE_LIMIT_EXCEEDED',
    });
    expect(await store.findAll()).toHaveLength(1);

    // Act & Assert — invalid JSON leaves store unchanged
    await expect(cappedService.importDatabase('{bad json')).rejects.toMatchObject({
      status: 400,
      code: 'INVALID_JSON_IMPORT',
    });
    expect(await store.findAll()).toHaveLength(1);
  });

  it('resets active profile in clear and seed modes and rejects invalid mode', async () => {
    // Arrange & Act
    const cleared = await databaseService.resetProfile({ mode: 'clear' });
    const afterClear = await store.findAll();
    const seeded = await databaseService.resetProfile({ mode: 'seed' });
    const afterSeed = await store.findAll();

    // Assert
    expect(cleared).toEqual({
      profile: 'DEMO',
      total: 0,
      message: 'Profile storage reset successfully',
    });
    expect(afterClear).toHaveLength(0);
    expect(seeded).toEqual({
      profile: 'DEMO',
      total: 1,
      message: 'Profile storage reset successfully',
    });
    expect(afterSeed).toHaveLength(1);
    await expect(databaseService.resetProfile({ mode: 'wipe-all' })).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  });
});
