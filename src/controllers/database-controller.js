/**
 * Virtual REST controller translating /api/v1/database/* requests to DatabaseService calls.
 */
export class DatabaseController {
  /**
   * Create a DatabaseController with an injected DatabaseService.
   * @param {object} dependencies - Controller dependencies.
   * @param {import('../services/database-service.js').DatabaseService} dependencies.databaseService - DB service.
   */
  constructor({ databaseService }) {
    this.databaseService = databaseService;
  }

  /**
   * Handle GET /api/v1/database/export.
   * @returns {Promise<{status: number, body: object}>}
   */
  async exportDatabase() {
    const snapshot = await this.databaseService.exportDatabase();
    return { status: 200, body: snapshot };
  }

  /**
   * Handle POST /api/v1/database/import.
   * @param {{body?: string|object}} request - Virtual request object.
   * @returns {Promise<{status: number, body: object}>}
   */
  async importDatabase(request) {
    const result = await this.databaseService.importDatabase(request.body);
    return { status: 200, body: result };
  }

  /**
   * Handle POST /api/v1/database/reset.
   * @param {{body?: object}} request - Virtual request object.
   * @returns {Promise<{status: number, body: object}>}
   */
  async resetProfile(request) {
    const result = await this.databaseService.resetProfile(request.body);
    return { status: 200, body: result };
  }
}
