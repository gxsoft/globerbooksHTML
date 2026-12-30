/**
 * Virtual REST controller translating /api/v1/authors* and /api/v1/lookup/* requests
 * to AuthorService and OpenLibraryLookupService calls (Amendment v1.1).
 */
export class AuthorController {
  /**
   * Create an AuthorController with injected services.
   * @param {object} dependencies - Controller dependencies.
   * @param {import('../services/author-service.js').AuthorService} dependencies.authorService
   * @param {import('../services/openlibrary-service.js').OpenLibraryLookupService} dependencies.openLibraryService
   */
  constructor({ authorService, openLibraryService }) {
    this.authorService = authorService;
    this.openLibraryService = openLibraryService;
  }

  /**
   * Handle GET /api/v1/authors.
   * @param {{query?: object}} request - Virtual request object.
   * @returns {Promise<{status: number, body: object}>}
   */
  async listAuthors(request) {
    const result = await this.authorService.listAuthors(request.query ?? {});
    return { status: 200, body: result };
  }

  /**
   * Handle POST /api/v1/authors.
   * @param {{body?: object}} request - Virtual request object.
   * @returns {Promise<{status: number, body: object}>}
   */
  async createAuthor(request) {
    const createdAuthor = await this.authorService.addAuthor(request.body);
    return {
      status: 201,
      body: {
        id: createdAuthor.id,
        author: createdAuthor,
        message: 'Author added successfully',
      },
    };
  }

  /**
   * Handle PUT /api/v1/authors/:id.
   * @param {{params: {id: string}, body?: object}} request - Virtual request object.
   * @returns {Promise<{status: number, body: object}>}
   */
  async updateAuthor(request) {
    const updatedAuthor = await this.authorService.updateAuthor(request.params.id, request.body);
    return {
      status: 200,
      body: {
        author: updatedAuthor,
        message: 'Author updated successfully',
      },
    };
  }

  /**
   * Handle DELETE /api/v1/authors/:id.
   * @param {{params: {id: string}}} request - Virtual request object.
   * @returns {Promise<{status: number, body: object}>}
   */
  async deleteAuthor(request) {
    const { id } = await this.authorService.deleteAuthor(request.params.id);
    return {
      status: 200,
      body: {
        id,
        message: 'Author deleted successfully',
      },
    };
  }

  /**
   * Handle GET /api/v1/lookup/book-cover.
   * @param {{query?: {title?: string, author?: string}}} request - Virtual request object.
   * @returns {Promise<{status: number, body: object}>}
   */
  async lookupBookCover(request) {
    const result = await this.openLibraryService.lookupBookCover({
      title: request.query?.title,
      author: request.query?.author ?? '',
    });
    return { status: 200, body: result };
  }

  /**
   * Handle GET /api/v1/lookup/author-photo.
   * @param {{query?: {name?: string}}} request - Virtual request object.
   * @returns {Promise<{status: number, body: object}>}
   */
  async lookupAuthorPhoto(request) {
    const result = await this.openLibraryService.lookupAuthorPhoto({
      name: request.query?.name,
    });
    return { status: 200, body: result };
  }
}
