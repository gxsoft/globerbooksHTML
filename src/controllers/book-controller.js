/**
 * Virtual REST controller translating /api/v1/books* requests to BookService calls.
 */
export class BookController {
  /**
   * Create a BookController with an injected BookService.
   * @param {object} dependencies - Controller dependencies.
   * @param {import('../services/book-service.js').BookService} dependencies.bookService - Book domain service.
   */
  constructor({ bookService }) {
    this.bookService = bookService;
  }

  /**
   * Handle GET /api/v1/books.
   * @param {{query?: object}} request - Virtual request object.
   * @returns {Promise<{status: number, body: object}>}
   */
  async listBooks(request) {
    const result = await this.bookService.listBooks(request.query ?? {});
    return { status: 200, body: result };
  }

  /**
   * Handle POST /api/v1/books.
   * @param {{body?: object}} request - Virtual request object.
   * @returns {Promise<{status: number, body: object}>}
   */
  async createBook(request) {
    const createdBook = await this.bookService.addBook(request.body);
    return {
      status: 201,
      body: {
        id: createdBook.id,
        book: createdBook,
        message: 'Book added successfully',
      },
    };
  }

  /**
   * Handle PUT /api/v1/books/:id.
   * @param {{params: {id: string}, body?: object}} request - Virtual request object.
   * @returns {Promise<{status: number, body: object}>}
   */
  async updateBook(request) {
    const updatedBook = await this.bookService.updateBook(request.params.id, request.body);
    return {
      status: 200,
      body: {
        book: updatedBook,
        message: 'Book updated successfully',
      },
    };
  }

  /**
   * Handle PUT /api/v1/books/:id/status.
   * @param {{params: {id: string}, body?: object}} request - Virtual request object.
   * @returns {Promise<{status: number, body: object}>}
   */
  async updateStatus(request) {
    const updatedBook = await this.bookService.updateStatus(request.params.id, request.body);
    return {
      status: 200,
      body: {
        book: updatedBook,
        message: 'Status updated successfully',
      },
    };
  }

  /**
   * Handle PUT /api/v1/books/:id/rating.
   * @param {{params: {id: string}, body?: object}} request - Virtual request object.
   * @returns {Promise<{status: number, body: object}>}
   */
  async updateRating(request) {
    const updatedBook = await this.bookService.updateRating(request.params.id, request.body);
    return {
      status: 200,
      body: {
        book: updatedBook,
        message: 'Rating updated successfully',
      },
    };
  }

  /**
   * Handle DELETE /api/v1/books/:id.
   * @param {{params: {id: string}}} request - Virtual request object.
   * @returns {Promise<{status: number, body: object}>}
   */
  async deleteBook(request) {
    const result = await this.bookService.deleteBook(request.params.id);
    return { status: 200, body: result };
  }
}
