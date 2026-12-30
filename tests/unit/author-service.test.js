import { beforeEach, describe, expect, it } from 'vitest';
import { JsonDocumentStore } from '../../src/repositories/json-document-store.js';
import { SafeStorageAdapter } from '../../src/repositories/storage-adapter.js';
import { AuthorService } from '../../src/services/author-service.js';

describe('AuthorService', () => {
  let store;
  let authorService;

  beforeEach(() => {
    store = new JsonDocumentStore({
      storageAdapter: new SafeStorageAdapter(null),
      profile: 'DEMO',
      seedBooks: [],
      seedAuthors: [],
    });
    authorService = new AuthorService({ store });
  });

  it('creates authors, enforces BR-005 duplicate guard, and lists alphabetically with book counts', async () => {
    // Arrange
    await authorService.addAuthor({
      name: 'Ursula K. Le Guin',
      openlibrary_key: 'OL31356A',
      photo_url: 'https://covers.openlibrary.org/a/olid/OL31356A-M.jpg?default=false',
    });
    await authorService.addAuthor({
      name: 'Isaac Asimov',
      openlibrary_key: 'OL34221A',
      photo_url: 'https://covers.openlibrary.org/a/olid/OL34221A-M.jpg?default=false',
    });
    await store.insertOne({
      id: 'isaac-asimov--foundation',
      author_id: 'isaac-asimov',
      title: 'Foundation',
      author: 'Isaac Asimov',
      status: 'unread',
      rating: null,
      cover_url: null,
      genre: 'Science Fiction',
      date_added: '2026-12-30T00:00:00.000Z',
      date_completed: null,
    });

    // Act
    const allResult = await authorService.listAuthors();
    const filtered = await authorService.listAuthors({ search: 'OL31356A' });

    // Assert
    expect(allResult.total).toBe(2);
    expect(allResult.authors[0].name).toBe('Isaac Asimov');
    expect(allResult.authors[0].bookCount).toBe(1);
    expect(allResult.authors[1].name).toBe('Ursula K. Le Guin');
    expect(allResult.authors[1].bookCount).toBe(0);
    expect(filtered.total).toBe(1);
    expect(filtered.authors[0].id).toBe('ursula-k-le-guin');

    await expect(authorService.addAuthor({ name: '  isaac asimov ' })).rejects.toMatchObject({
      status: 409,
      code: 'DUPLICATE_AUTHOR',
    });
  });

  it('supports ensureAuthor to create missing authors or backfill missing photo/key', async () => {
    // Arrange & Act
    const created = await authorService.ensureAuthor({ name: 'Ray Bradbury' });
    const enriched = await authorService.ensureAuthor({
      name: 'ray bradbury',
      photo_url: 'https://covers.openlibrary.org/a/olid/OL24136A-M.jpg?default=false',
      openlibrary_key: 'OL24136A',
    });
    const unchanged = await authorService.ensureAuthor({ name: 'Ray Bradbury' });

    // Assert
    expect(created.id).toBe('ray-bradbury');
    expect(created.photo_url).toBeNull();
    expect(enriched.photo_url).toContain('OL24136A');
    expect(enriched.openlibrary_key).toBe('OL24136A');
    expect(unchanged.id).toBe('ray-bradbury');
  });

  it('updates author metadata, rejects duplicates/missing IDs, and syncs linked book author names', async () => {
    // Arrange
    const author = await authorService.addAuthor({ name: 'Julio Cortazar' });
    await authorService.addAuthor({ name: 'Jorge Luis Borges' });
    await store.insertOne({
      id: 'julio-cortazar--hopscotch',
      author_id: author.id,
      title: 'Hopscotch',
      author: 'Julio Cortazar',
      status: 'unread',
      rating: null,
      cover_url: null,
      genre: 'Argentine Literature',
      date_added: '2026-12-30T00:00:00.000Z',
      date_completed: null,
    });

    // Act
    const updated = await authorService.updateAuthor(author.id, {
      name: 'Julio Cortázar',
      photo_url: 'https://covers.openlibrary.org/a/olid/OL42994A-M.jpg?default=false',
    });
    const syncedBook = await store.findById('julio-cortazar--hopscotch');

    // Assert
    expect(updated.name).toBe('Julio Cortázar');
    expect(syncedBook.author).toBe('Julio Cortázar');
    await expect(
      authorService.updateAuthor(author.id, { name: 'jorge luis borges' }),
    ).rejects.toMatchObject({ status: 409, code: 'DUPLICATE_AUTHOR' });
    await expect(
      authorService.updateAuthor('nonexistent', { name: 'Nobody' }),
    ).rejects.toMatchObject({ status: 404, code: 'AUTHOR_NOT_FOUND' });
  });

  it('blocks deleting an author who still has linked books (409 AUTHOR_HAS_BOOKS) and deletes unreferenced authors', async () => {
    // Arrange
    const linked = await authorService.addAuthor({ name: 'Arthur C. Clarke' });
    const unlinked = await authorService.addAuthor({ name: 'Theodore Sturgeon' });
    await store.insertOne({
      id: 'arthur-c-clarke--childhoods-end',
      author_id: linked.id,
      title: "Childhood's End",
      author: 'Arthur C. Clarke',
      status: 'unread',
      rating: null,
      cover_url: null,
      genre: 'Science Fiction',
      date_added: '2026-12-30T00:00:00.000Z',
      date_completed: null,
    });

    // Act & Assert
    await expect(authorService.deleteAuthor(linked.id)).rejects.toMatchObject({
      status: 409,
      code: 'AUTHOR_HAS_BOOKS',
    });
    const deleted = await authorService.deleteAuthor(unlinked.id);
    expect(deleted).toEqual({ id: 'theodore-sturgeon' });
    await expect(authorService.deleteAuthor('missing-id')).rejects.toMatchObject({
      status: 404,
      code: 'AUTHOR_NOT_FOUND',
    });
  });
});
