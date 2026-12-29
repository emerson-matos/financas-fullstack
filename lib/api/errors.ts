export class ApiError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public errorKey?: string
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export class BadRequestAlertException extends ApiError {
  constructor(message: string, entityName: string, errorKey: string) {
    super(400, message, errorKey);
    this.name = "BadRequestAlertException";
  }
}

export class NotFoundException extends ApiError {
  constructor(message: string, entityName: string, errorKey: string) {
    super(404, message, errorKey);
    this.name = "NotFoundException";
  }
}

export class UnauthorizedException extends ApiError {
  constructor(message: string) {
    super(401, message, "unauthorized");
    this.name = "UnauthorizedException";
  }
}

export class ForbiddenException extends ApiError {
  constructor(message: string) {
    super(403, message, "forbidden");
    this.name = "ForbiddenException";
  }
}

export class ConflictException extends ApiError {
  constructor(message: string, errorKey: string) {
    super(409, message, errorKey);
    this.name = "ConflictException";
  }
}

/** PostgREST/Postgres errors arrive as plain objects with a string `code`. */
export function getPostgresErrorCode(error: unknown): string | undefined {
  if (error && typeof error === "object" && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

/** Postgres unique_violation. */
export const PG_UNIQUE_VIOLATION = "23505";
/** Postgres foreign_key_violation. */
export const PG_FOREIGN_KEY_VIOLATION = "23503";
