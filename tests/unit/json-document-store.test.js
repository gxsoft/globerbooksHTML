import { describe, it, expect, vi } from 'vitest';
import { SafeStorageAdapter } from '../../src/repositories/storage-adapter.js';
import { JsonDocumentStore } from '../../src/repositories/json-document-store.js';

/**
 * Create a lightweight mock browser Storage object backed by a Map.
 * @returns {Storage} Mock Storage implementation.
 */
function createMockStorage() {
  const backingMap = new Map();
  return {
    getItem: (key) => (backingMap.has(key) ? backingMap.get(key) : null),
    setItem: (key, value) => backingMap.set(key, String(value)),
    removeItem: (key) => backingMap.delete(key),
  };
}

describe('SafeStorageAdapter', () => {
  it('reads, writes, and removes items via an injected working Storage backend', () => {
    // Arrange
    const mockStorage = createMockStorage();
    const adapter = new SafeStorageAdapter(mockStorage);

    // Act
    adapter.setItem('test_key', '{"ok":true}');
    const stored = adapter.getItem('test_key');
    adapter.removeItem('test_key');
    const afterRemove = adapter.getItem('test_key');

    // Assert
    expect(adapter.isUsingFallback()).toBe(false);
    expect(stored).toBe('{"ok":true}');
    expect(afterRemove).toBeNull();
  });

  it('falls back transparently to in-memory storage when localStorage is unavailable', () => {
    // Arrange
    const adapter = new SafeStorageAdapter(null);

    // Act
    adapter.setItem('offline_key', 'value-1');
    const value = adapter.getItem('offline_key');
    adapter.removeItem('offline_key');

    // Assert
    expect(adapter.isUsingFallback()).toBe(true);
    expect(value).toBe('value-1');
    expect(adapter.getItem('offline_key')).toBeNull();
  });

  it('handles SecurityError throws on getItem, setItem, and removeItem without crashing', () => {
    // Arrange
    const throwingStorage = {
      getItem: vi.fn(() => {
        throw new Error('SecurityError');
      }),
      setItem: vi.fn(() => {
        throw new Error('QuotaExceededError');
      }),
      removeItem: vi.fn(() => {
        throw new Error('SecurityError');
      }),
    };
    const adapter = new SafeStorageAdapter(throwingStorage);

    // Act
    adapter.setItem('safe_key', 'cached-in-memory');
    const readBack = adapter.getItem('safe_key');
    adapter.removeItem('safe_key');

    // Assert
    expect(adapter.isUsingFallback()).toBe(true);
    expect(readBack).toBe('cached-in-memory');
    expect(adapter.getItem('safe_key')).toBeNull();
  });
});

describe('JsonDocumentStore', () => {
  const sampleBook = {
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

  it('initializes from seedBooks and supports findAll, findById, and findOne', async () => {
    // Arrange
    const storageAdapter = new SafeStorageAdapter(createMockStorage());
    const store = new JsonDocumentStore({ storageAdapter, seedBooks: [sampleBook] });

    // Act
    const allBooks = await store.findAll();
    const byId = await store.findById(sampleBook.id);
    const missing = await store.findById('does-not-exist');
    const byPredicate = await store.findOne((book) => book.author === 'Isaac Asimov');
    const filtered = await store.findAll((book) => book.status === 'unread');

    // Assert
    expect(allBooks).toHaveLength(1);
    expect(byId).toEqual(sampleBook);
    expect(missing).toBeNull();
    expect(byPredicate.title).toBe('Foundation');
    expect(filtered).toHaveLength(1);
  });

  it('supports insertOne, updateOne, deleteOne, and prevents external mutation', async () => {
    // Arrange
    const storageAdapter = new SafeStorageAdapter(createMockStorage());
    const store = new JsonDocumentStore({ storageAdapter, seedBooks: [] });

    // Act
    const inserted = await store.insertOne(sampleBook);
    inserted.title = 'MUTATED_OUTSIDE';
    const storedAfterMutation = await store.findById(sampleBook.id);
    const updated = await store.updateOne(sampleBook.id, { status: 'reading' });
    const missingUpdate = await store.updateOne('missing-id', { status: 'reading' });
    const deletedTrue = await store.deleteOne(sampleBook.id);
    const deletedFalse = await store.deleteOne(sampleBook.id);

    // Assert
    expect(storedAfterMutation.title).toBe('Foundation');
    expect(updated.status).toBe('reading');
    expect(missingUpdate).toBeNull();
    expect(deletedTrue).toBe(true);
    expect(deletedFalse).toBe(false);
  });

  it('isolates DEMO and TEST profiles and rejects invalid profile names', async () => {
    // Arrange
    const storageAdapter = new SafeStorageAdapter(createMockStorage());
    const store = new JsonDocumentStore({ storageAdapter, profile: 'DEMO', seedBooks: [] });

    // Act
    await store.insertOne(sampleBook);
    store.setProfile('TEST');
    const testBooks = await store.findAll();
    store.setProfile('DEMO');
    const demoBooks = await store.findAll();

    // Assert
    expect(store.getProfile()).toBe('DEMO');
    expect(testBooks).toHaveLength(0);
    expect(demoBooks).toHaveLength(1);
    expect(() => store.setProfile('ADMIN')).toThrowError(/Profile must be one of/);
  });

  it('exports snapshot, clears, restores seed, and recovers from corrupted storage JSON', async () => {
    // Arrange
    const mockStorage = createMockStorage();
    const storageAdapter = new SafeStorageAdapter(mockStorage);
    const store = new JsonDocumentStore({ storageAdapter, seedBooks: [sampleBook] });

    // Act
    const exported = await store.exportSnapshot();
    await store.clear();
    const afterClear = await store.findAll();
    await store.restoreSeed();
    const afterRestore = await store.findAll();
    mockStorage.setItem('globerbooks_db_DEMO', '{corrupted json');
    const afterCorruption = await store.findAll();

    // Assert
    expect(exported.schemaVersion).toBe('1.1');
    expect(exported.profile).toBe('DEMO');
    expect(exported.collections.books).toHaveLength(1);
    expect(Number.isNaN(Date.parse(exported.exportedAt))).toBe(false);
    expect(afterClear).toHaveLength(0);
    expect(afterRestore).toHaveLength(1);
    expect(afterCorruption).toHaveLength(1);
  });
});
