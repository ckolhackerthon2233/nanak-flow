import { HttpStatus } from '@nestjs/common';
import { ErrorCode } from './error-codes.js';

/**
 * Base class for errors thrown by services. The global exception filter maps them
 * to the standard error shape. Messages are shown to clients: never put PHI in them.
 */
export class DomainError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly status: HttpStatus,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/** Also used for resources in another hospital, so their existence is never revealed. */
export class NotFoundError extends DomainError {
  constructor(resource = 'Resource') {
    super(ErrorCode.NOT_FOUND, `${resource} not found`, HttpStatus.NOT_FOUND);
  }
}

export class UnauthenticatedError extends DomainError {
  constructor(message = 'Authentication required') {
    super(ErrorCode.UNAUTHENTICATED, message, HttpStatus.UNAUTHORIZED);
  }
}

export class ForbiddenError extends DomainError {
  constructor(message = 'You do not have permission to perform this action') {
    super(ErrorCode.FORBIDDEN, message, HttpStatus.FORBIDDEN);
  }
}

export class CareRelationshipRequiredError extends DomainError {
  constructor() {
    super(
      ErrorCode.CARE_RELATIONSHIP_REQUIRED,
      'A care relationship with this patient is required',
      HttpStatus.FORBIDDEN,
    );
  }
}

export class ConflictError extends DomainError {
  constructor(message: string, details?: unknown) {
    super(ErrorCode.CONFLICT, message, HttpStatus.CONFLICT, details);
  }
}

/** A business rule was violated (422), e.g. dispensing a cancelled prescription. */
export class DomainValidationError extends DomainError {
  constructor(message: string, details?: unknown) {
    super(ErrorCode.BUSINESS_RULE_VIOLATION, message, HttpStatus.UNPROCESSABLE_ENTITY, details);
  }
}
