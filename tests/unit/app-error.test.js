import { describe, it, expect } from 'vitest';
import {
  AppError,
  ValidationError,
  NotFoundError,
  ConflictError,
  InternalError,
} from '../../src/errors/app-error.js';

describe('AppError hierarchy', () => {
  it('serializes base AppError into the constitutional JSON envelope', () => {
    // Arrange
    const message = 'Custom domain failure';
    const code = 'CUSTOM_ERROR';
    const status = 422;

    // Act
    const domainError = new AppError(message, code, status);
    const body = domainError.toResponseBody();

    // Assert
    expect(domainError).toBeInstanceOf(Error);
    expect(domainError.name).toBe('AppError');
    expect(domainError.status).toBe(422);
    expect(body.error).toBe(message);
    expect(body.code).toBe(code);
    expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
    expect(body.details).toBeUndefined();
  });

  it('creates 400 ValidationError with optional field-specific details', () => {
    // Arrange
    const fieldDetails = [{ field: 'title', message: 'Title is required' }];

    // Act
    const validationError = new ValidationError(
      'Invalid book payload',
      'VALIDATION_ERROR',
      fieldDetails,
    );
    const body = validationError.toResponseBody();

    // Assert
    expect(validationError).toBeInstanceOf(AppError);
    expect(validationError.status).toBe(400);
    expect(body.code).toBe('VALIDATION_ERROR');
    expect(body.details).toEqual(fieldDetails);
  });

  it('omits details from ValidationError when empty array is supplied', () => {
    // Arrange & Act
    const validationError = new ValidationError('Invalid rating', 'INVALID_RATING', []);
    const body = validationError.toResponseBody();

    // Assert
    expect(validationError.status).toBe(400);
    expect(body.code).toBe('INVALID_RATING');
    expect(body.details).toBeUndefined();
  });

  it('creates 404 NotFoundError with BOOK_NOT_FOUND default code', () => {
    // Arrange & Act
    const notFoundError = new NotFoundError('Book not found');
    const body = notFoundError.toResponseBody();

    // Assert
    expect(notFoundError.status).toBe(404);
    expect(body.code).toBe('BOOK_NOT_FOUND');
    expect(body.error).toBe('Book not found');
  });

  it('creates 409 ConflictError with optional conflict metadata', () => {
    // Arrange
    const existingBook = { id: 'isaac-asimov--foundation', title: 'Foundation' };

    // Act
    const conflictError = new ConflictError(
      'This book may already exist.',
      'DUPLICATE_BOOK',
      { existingBook },
    );
    const body = conflictError.toResponseBody();

    // Assert
    expect(conflictError.status).toBe(409);
    expect(body.code).toBe('DUPLICATE_BOOK');
    expect(body.existingBook).toEqual(existingBook);
  });

  it('creates 409 ConflictError without extra metadata when conflictData is null', () => {
    // Arrange & Act
    const conflictError = new ConflictError('Confirmation required', 'CONFIRMATION_REQUIRED');
    const body = conflictError.toResponseBody();

    // Assert
    expect(conflictError.status).toBe(409);
    expect(body.code).toBe('CONFIRMATION_REQUIRED');
    expect(Object.keys(body)).toEqual(['error', 'code', 'timestamp']);
  });

  it('creates safe 500 InternalError with default message and INTERNAL_ERROR code', () => {
    // Arrange & Act
    const internalError = new InternalError();
    const body = internalError.toResponseBody();

    // Assert
    expect(internalError.status).toBe(500);
    expect(body.code).toBe('INTERNAL_ERROR');
    expect(body.error).toBe('An unexpected internal error occurred');
  });
});
