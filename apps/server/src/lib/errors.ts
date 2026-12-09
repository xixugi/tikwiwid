/**
 * Custom error classes for Tikwiwid backend
 * 
 * Hierarki error:
 * AppError (base) → ValidationError | NotFoundError | UnauthorizedError | InternalError
 */

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly isOperational: boolean;
  public readonly code: string;

  constructor(
    message: string,
    statusCode: number = 500,
    code: string = 'INTERNAL_ERROR',
    isOperational: boolean = true
  ) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = isOperational;
    
    // Maintain proper stack trace
    Error.captureStackTrace(this, this.constructor);
  }

  toJSON() {
    return {
      error: {
        code: this.code,
        message: this.message,
        statusCode: this.statusCode,
        timestamp: new Date().toISOString()
      }
    };
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, 400, 'VALIDATION_ERROR');
    this.name = 'ValidationError';
    
    if (details) {
      (this as any).details = details;
    }
  }

  toJSON() {
    const base = super.toJSON();
    if ((this as any).details) {
      return {
        ...base,
        error: {
          ...base.error,
          details: (this as any).details
        }
      };
    }
    return base;
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, id?: string) {
    const message = id 
      ? `${resource} dengan ID '${id}' tidak ditemukan`
      : `${resource} tidak ditemukan`;
    super(message, 404, 'NOT_FOUND');
  }
}

export class UnauthorizedError extends AppError {
  constructor(message: string = 'Akses ditolak. Token tidak valid atau sudah kadaluarsa.') {
    super(message, 401, 'UNAUTHORIZED');
  }
}

export class ForbiddenError extends AppError {
  constructor(message: string = 'Anda tidak memiliki izin untuk mengakses resource ini.') {
    super(message, 403, 'FORBIDDEN');
  }
}

export class ConflictError extends AppError {
  constructor(message: string = 'Resource sudah ada.') {
    super(message, 409, 'CONFLICT');
  }
}

export class InternalError extends AppError {
  constructor(message: string = 'Terjadi kesalahan internal server.') {
    super(message, 500, 'INTERNAL_SERVER_ERROR', false);
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(service: string, reason?: string) {
    const message = reason
      ? `Service ${service} tidak tersedia: ${reason}`
      : `Service ${service} sedang tidak tersedia.`;
    super(message, 503, 'SERVICE_UNAVAILABLE');
  }
}

// Utility function untuk membuat error response konsisten
export function createErrorResponse(error: Error | AppError) {
  if (error instanceof AppError) {
    return error.toJSON();
  }

  // Default error response untuk non-AppError
  return {
    error: {
      code: 'UNKNOWN_ERROR',
      message: 'Terjadi kesalahan yang tidak terduga.',
      statusCode: 500,
      timestamp: new Date().toISOString()
    }
  };
}

// Type guard untuk mengecek apakah error adalah AppError
export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

// Utility untuk menangani Zod validation errors
export function handleZodError(error: any): ValidationError {
  if (error.errors && Array.isArray(error.errors)) {
    const details = error.errors.reduce((acc: Record<string, string[]>, issue: any) => {
      const path = issue.path?.join('.') || 'unknown';
      if (!acc[path]) acc[path] = [];
      acc[path].push(issue.message);
      return acc;
    }, {});

    return new ValidationError('Validasi data gagal', details);
  }

  return new ValidationError('Data tidak valid');
}