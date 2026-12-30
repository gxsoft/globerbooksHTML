import { AppError, InternalError, NotFoundError } from '../errors/app-error.js';
import { JsonDocumentStore } from '../repositories/json-document-store.js';
import { SafeStorageAdapter } from '../repositories/storage-adapter.js';
import { AuthorService } from '../services/author-service.js';
import { BookService } from '../services/book-service.js';
import { DatabaseService } from '../services/database-service.js';
import { OpenLibraryLookupService } from '../services/openlibrary-service.js';
import { AuthorController } from './author-controller.js';
import { BookController } from './book-controller.js';
import { DatabaseController } from './database-controller.js';

/**
 * Parse a virtual path with optional query string into pathname and merged query params.
 * @param {string} rawPath - Virtual endpoint path (e.g., "/api/v1/books?status=completed").
 * @param {object} [explicitQuery={}] - Explicit query object merged over URL query string.
 * @returns {{pathname: string, query: object}} Parsed pathname and query map.
 */
function parsePathAndQuery(rawPath, explicitQuery = {}) {
  const safePath = typeof rawPath === 'string' ? rawPath.trim() : '';
  const questionIndex = safePath.indexOf('?');
  const pathname = questionIndex === -1 ? safePath : safePath.slice(0, questionIndex);
  const parsedQuery = {};
  if (questionIndex !== -1) {
    const searchParams = new URLSearchParams(safePath.slice(questionIndex + 1));
    for (const [key, value] of searchParams.entries()) {
      parsedQuery[key] = value;
    }
  }
  return { pathname, query: { ...parsedQuery, ...(explicitQuery ?? {}) } };
}

/**
 * Match a route pattern with ":param" segments against a concrete pathname.
 * @param {string} pattern - Route pattern (e.g., "/api/v1/books/:id/rating").
 * @param {string} pathname - Request pathname.
 * @returns {object|null} Extracted decoded params map, or null if not matched.
 */
function matchRoutePattern(pattern, pathname) {
  const patternParts = pattern.split('/').filter(Boolean);
  const pathParts = pathname.split('/').filter(Boolean);
  if (patternParts.length !== pathParts.length) {
    return null;
  }
  const params = {};
  for (let index = 0; index < patternParts.length; index += 1) {
    const segment = patternParts[index];
    const value = pathParts[index];
    if (segment.startsWith(':')) {
      params[segment.slice(1)] = decodeURIComponent(value);
    } else if (segment !== value) {
      return null;
    }
  }
  return params;
}

/**
 * Build the complete 15-route Virtual REST API table for books, authors, lookups, and database ops.
 * @param {{bookController: BookController, authorController?: AuthorController, databaseController: DatabaseController}} controllers
 * @returns {Array<{method: string, pattern: string, handler: Function}>}
 */
function buildRoutes({ bookController, authorController, databaseController }) {
  const routes = [
    { method: 'GET', pattern: '/api/v1/books', handler: (req) => bookController.listBooks(req) },
    { method: 'POST', pattern: '/api/v1/books', handler: (req) => bookController.createBook(req) },
    { method: 'PUT', pattern: '/api/v1/books/:id', handler: (req) => bookController.updateBook(req) },
    { method: 'PUT', pattern: '/api/v1/books/:id/status', handler: (req) => bookController.updateStatus(req) },
    { method: 'PUT', pattern: '/api/v1/books/:id/rating', handler: (req) => bookController.updateRating(req) },
    { method: 'DELETE', pattern: '/api/v1/books/:id', handler: (req) => bookController.deleteBook(req) },
    { method: 'GET', pattern: '/api/v1/database/export', handler: (req) => databaseController.exportDatabase(req) },
    { method: 'POST', pattern: '/api/v1/database/import', handler: (req) => databaseController.importDatabase(req) },
    { method: 'POST', pattern: '/api/v1/database/reset', handler: (req) => databaseController.resetProfile(req) },
  ];

  if (authorController) {
    routes.push(
      { method: 'GET', pattern: '/api/v1/authors', handler: (req) => authorController.listAuthors(req) },
      { method: 'POST', pattern: '/api/v1/authors', handler: (req) => authorController.createAuthor(req) },
      { method: 'PUT', pattern: '/api/v1/authors/:id', handler: (req) => authorController.updateAuthor(req) },
      { method: 'DELETE', pattern: '/api/v1/authors/:id', handler: (req) => authorController.deleteAuthor(req) },
      { method: 'GET', pattern: '/api/v1/lookup/book-cover', handler: (req) => authorController.lookupBookCover(req) },
      { method: 'GET', pattern: '/api/v1/lookup/author-photo', handler: (req) => authorController.lookupAuthorPhoto(req) },
    );
  }
  return routes;
}

/**
 * In-browser Virtual REST Router dispatching all /api/v1/* endpoints with standard error handling.
 */
export class VirtualRouter {
  /**
   * Create a VirtualRouter with injected controllers.
   * @param {object} dependencies - Controller dependencies.
   * @param {BookController} dependencies.bookController - Book route controller.
   * @param {AuthorController} [dependencies.authorController] - Author & Open Library lookup controller.
   * @param {DatabaseController} dependencies.databaseController - Database route controller.
   */
  constructor({ bookController, authorController = null, databaseController }) {
    this.routes = buildRoutes({ bookController, authorController, databaseController });
  }

  /**
   * Dispatch a virtual HTTP request and return a constitutional { status, body } response.
   * @param {object} request - Virtual request descriptor.
   * @param {string} request.method - HTTP method (GET, POST, PUT, DELETE).
   * @param {string} request.path - Endpoint path (optionally including query string).
   * @param {object} [request.query] - Optional query parameters.
   * @param {unknown} [request.body] - Optional JSON request body.
   * @returns {Promise<{status: number, body: object}>} Standard virtual REST response.
   */
  async dispatch({ method, path, query = {}, body = undefined }) {
    try {
      const upperMethod = String(method ?? '').toUpperCase();
      const { pathname, query: mergedQuery } = parsePathAndQuery(path, query);

      for (const route of this.routes) {
        if (route.method !== upperMethod) {
          continue;
        }
        const params = matchRoutePattern(route.pattern, pathname);
        if (params !== null) {
          return await route.handler({ params, query: mergedQuery, body });
        }
      }

      throw new NotFoundError(`Route ${upperMethod} ${pathname} not found`, 'ROUTE_NOT_FOUND');
    } catch (error) {
      if (error instanceof AppError) {
        return { status: error.status, body: error.toResponseBody() };
      }
      const internalError = new InternalError();
      return { status: internalError.status, body: internalError.toResponseBody() };
    }
  }
}

/**
 * Dependency-injection factory wiring the complete in-browser GloberBooks layered stack.
 * @param {object} [options] - Configuration overrides.
 * @param {SafeStorageAdapter} [options.storageAdapter] - Storage adapter backend.
 * @param {'DEMO'|'TEST'} [options.profile='DEMO'] - Active generic profile.
 * @param {Array<object>} [options.seedBooks=[]] - Starter catalog seed books.
 * @param {Array<object>} [options.seedAuthors=[]] - Starter catalog seed authors.
 * @param {number} [options.maxBooks=250] - MVP capacity limit.
 * @param {typeof fetch|null} [options.fetchImpl] - Optional injectable fetch for Open Library lookups.
 * @returns {object} Wired GloberBooks services and VirtualRouter.
 */
export function createGloberBooksApi({
  storageAdapter = new SafeStorageAdapter(),
  profile = 'DEMO',
  seedBooks = [],
  seedAuthors = [],
  maxBooks = 250,
  fetchImpl = undefined,
} = {}) {
  const store = new JsonDocumentStore({ storageAdapter, profile, seedBooks, seedAuthors, maxBooks });
  const authorService = new AuthorService({ store });
  const bookService = new BookService({ store, authorService, maxBooks });
  const databaseService = new DatabaseService({ store, maxBooks });
  const openLibraryService = new OpenLibraryLookupService({ fetchImpl });
  const bookController = new BookController({ bookService });
  const authorController = new AuthorController({ authorService, openLibraryService });
  const databaseController = new DatabaseController({ databaseService });
  const router = new VirtualRouter({ bookController, authorController, databaseController });
  return { store, authorService, bookService, databaseService, openLibraryService, router };
}
