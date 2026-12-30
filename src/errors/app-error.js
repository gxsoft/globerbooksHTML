/**
 * Base domain/application error class matching the constitutional JSON error envelope.
 */
export class AppError extends Error {
  /**
   * Create a typed application error.
   * @param {string} message - Human-readable error message.
   * @param {string} code - Machine-readable error code (e.g., VALIDATION_ERROR).
   * @param {number} status - Standard HTTP-style status code.
   * @param {Array<{field: string, message: string}>|null} [details=null] - Optional field-level details.
   */
  constructor(message, code, status, details = null) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.status = status;
    this.details = Array.isArray(details) && details.length > 0 ? details : null;
    this.timestamp = new Date().toISOString();
  }

  /**
   * Serialize this error into the constitutional JSON error envelope.
   * @returns {{error: string, code: string, timestamp: string, details?: Array<{field: string, message: string}>}}
   */
  toResponseBody() {
    const payload = {
      error: this.message,
      code: this.code,
      timestamp: this.timestamp,
    };
    if (this.details) {
      payload.details = this.details;
    }
    return payload;
  }
}

/**
 * Error representing HTTP 400 validation or business-rule input failures.
 */
export class ValidationError extends AppError {
  /**
   * Create a 400 ValidationError.
   * @param {string} message - Human-readable validation message.
   * @param {string} [code='VALIDATION_ERROR'] - Specific domain error code.
   * @param {Array<{field: string, message: string}>|null} [details=null] - Optional field errors.
   */
  constructor(message, code = 'VALIDATION_ERROR', details = null) {
    super(message, code, 400, details);
  }
}

/**
 * Error representing HTTP 404 missing resources or unknown virtual routes.
 */
export class NotFoundError extends AppError {
  /**
   * Create a 404 NotFoundError.
   * @param {string} message - Human-readable not-found message.
   * @param {string} [code='BOOK_NOT_FOUND'] - Specific not-found error code.
   */
  constructor(message, code = 'BOOK_NOT_FOUND') {
    super(message, code, 404);
  }
}

/**
 * Error representing HTTP 409 conflicts (duplicates or confirmation gates).
 */
export class ConflictError extends AppError {
  /**
   * Create a 409 ConflictError.
   * @param {string} message - Human-readable conflict description.
   * @param {string} [code='DUPLICATE_BOOK'] - Specific conflict code.
   * @param {object|null} [conflictData=null] - Optional structured metadata (e.g., existingBook).
   */
  constructor(message, code = 'DUPLICATE_BOOK', conflictData = null) {
    super(message, code, 409);
    this.conflictData = conflictData;
  }

  /**
   * Serialize conflict error including optional conflict metadata.
   * @returns {object} Constitutional JSON error envelope with optional conflictData fields.
   */
  toResponseBody() {
    const basePayload = super.toResponseBody();
    if (this.conflictData && typeof this.conflictData === 'object') {
      return { ...basePayload, ...this.conflictData };
    }
    return basePayload;
  }
}

/**
 * Error representing HTTP 500 unexpected internal failures without leaking internals.
 */
export class InternalError extends AppError {
  /**
   * Create a safe 500 InternalError.
   * @param {string} [message='An unexpected internal error occurred'] - Safe public message.
   */
  constructor(message = 'An unexpected internal error occurred') {
    super(message, 'INTERNAL_ERROR', 500);
  }
}
