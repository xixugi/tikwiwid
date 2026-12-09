import { describe, expect, it } from 'vitest';
import { 
  AppError, 
  ValidationError, 
  NotFoundError, 
  UnauthorizedError,
  ForbiddenError,
  ConflictError,
  InternalError,
  ServiceUnavailableError,
  createErrorResponse,
  handleZodError,
  isAppError
} from '../errors';

describe('Error Classes', () => {
  describe('AppError', () => {
    it('membuat instance dengan default values', () => {
      const error = new AppError('Test error');
      
      expect(error).toBeInstanceOf(AppError);
      expect(error.message).toBe('Test error');
      expect(error.statusCode).toBe(500);
      expect(error.code).toBe('INTERNAL_ERROR');
      expect(error.isOperational).toBe(true);
      expect(error.stack).toBeDefined();
    });

    it('membuat instance dengan custom values', () => {
      const error = new AppError('Custom error', 400, 'CUSTOM_CODE', false);
      
      expect(error.statusCode).toBe(400);
      expect(error.code).toBe('CUSTOM_CODE');
      expect(error.isOperational).toBe(false);
    });

    it('menghasilkan JSON response yang benar', () => {
      const error = new AppError('Test error', 400, 'TEST_ERROR');
      const json = error.toJSON();
      
      expect(json).toHaveProperty('error');
      expect(json.error).toMatchObject({
        code: 'TEST_ERROR',
        message: 'Test error',
        statusCode: 400
      });
      expect(json.error.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    });
  });

  describe('ValidationError', () => {
    it('membuat instance dengan message', () => {
      const error = new ValidationError('Validation failed');
      
      expect(error.message).toBe('Validation failed');
      expect(error.statusCode).toBe(400);
      expect(error.code).toBe('VALIDATION_ERROR');
      expect(error.name).toBe('ValidationError');
    });

    it('membuat instance dengan details', () => {
      const details = { field: ['Required'] };
      const error = new ValidationError('Validation failed', details);
      const json = error.toJSON() as any;
      
      expect(json.error.details).toEqual(details);
    });
  });

  describe('NotFoundError', () => {
    it('membuat instance dengan resource name', () => {
      const error = new NotFoundError('User');
      
      expect(error.message).toBe('User tidak ditemukan');
      expect(error.statusCode).toBe(404);
      expect(error.code).toBe('NOT_FOUND');
    });

    it('membuat instance dengan resource dan ID', () => {
      const error = new NotFoundError('User', '123');
      
      expect(error.message).toBe("User dengan ID '123' tidak ditemukan");
    });
  });

  describe('UnauthorizedError', () => {
    it('membuat instance dengan default message', () => {
      const error = new UnauthorizedError();
      
      expect(error.message).toBe('Akses ditolak. Token tidak valid atau sudah kadaluarsa.');
      expect(error.statusCode).toBe(401);
      expect(error.code).toBe('UNAUTHORIZED');
    });

    it('membuat instance dengan custom message', () => {
      const error = new UnauthorizedError('Custom unauthorized message');
      
      expect(error.message).toBe('Custom unauthorized message');
    });
  });

  describe('ForbiddenError', () => {
    it('membuat instance dengan default message', () => {
      const error = new ForbiddenError();
      
      expect(error.message).toBe('Anda tidak memiliki izin untuk mengakses resource ini.');
      expect(error.statusCode).toBe(403);
      expect(error.code).toBe('FORBIDDEN');
    });
  });

  describe('ConflictError', () => {
    it('membuat instance dengan default message', () => {
      const error = new ConflictError();
      
      expect(error.message).toBe('Resource sudah ada.');
      expect(error.statusCode).toBe(409);
      expect(error.code).toBe('CONFLICT');
    });
  });

  describe('InternalError', () => {
    it('membuat instance dengan default message', () => {
      const error = new InternalError();
      
      expect(error.message).toBe('Terjadi kesalahan internal server.');
      expect(error.statusCode).toBe(500);
      expect(error.code).toBe('INTERNAL_SERVER_ERROR');
      expect(error.isOperational).toBe(false);
    });
  });

  describe('ServiceUnavailableError', () => {
    it('membuat instance dengan service name', () => {
      const error = new ServiceUnavailableError('Database');
      
      expect(error.message).toBe('Service Database sedang tidak tersedia.');
      expect(error.statusCode).toBe(503);
      expect(error.code).toBe('SERVICE_UNAVAILABLE');
    });

    it('membuat instance dengan service dan reason', () => {
      const error = new ServiceUnavailableError('Database', 'Connection timeout');
      
      expect(error.message).toBe('Service Database tidak tersedia: Connection timeout');
    });
  });
});

describe('Error Utilities', () => {
  describe('createErrorResponse', () => {
    it('membuat response dari AppError', () => {
      const error = new ValidationError('Validation failed');
      const response = createErrorResponse(error);
      
      expect(response).toHaveProperty('error');
      expect(response.error.code).toBe('VALIDATION_ERROR');
    });

    it('membuat default response dari Error biasa', () => {
      const error = new Error('Regular error');
      const response = createErrorResponse(error);
      
      expect(response.error.code).toBe('UNKNOWN_ERROR');
      expect(response.error.statusCode).toBe(500);
    });
  });

  describe('isAppError', () => {
    it('mengembalikan true untuk AppError instance', () => {
      const error = new ValidationError('Test');
      
      expect(isAppError(error)).toBe(true);
    });

    it('mengembalikan false untuk non-AppError', () => {
      const error = new Error('Regular error');
      
      expect(isAppError(error)).toBe(false);
    });

    it('mengembalikan false untuk null/undefined', () => {
      expect(isAppError(null)).toBe(false);
      expect(isAppError(undefined)).toBe(false);
      expect(isAppError('string')).toBe(false);
      expect(isAppError(123)).toBe(false);
    });
  });

  describe('handleZodError', () => {
    it('mengubah Zod error menjadi ValidationError', () => {
      const mockZodError = {
        errors: [
          { path: ['name'], message: 'Required' },
          { path: ['email'], message: 'Invalid email' }
        ]
      };
      
      const error = handleZodError(mockZodError);
      
      expect(error.statusCode).toBe(400);
      expect(error.code).toBe('VALIDATION_ERROR');
      expect(error.message).toBe('Validasi data gagal');
    });

    it('menangani Zod error tanpa details', () => {
      const mockZodError = {};
      
      const error = handleZodError(mockZodError);
      
      expect(error.statusCode).toBe(400);
      expect(error.code).toBe('VALIDATION_ERROR');
      expect(error.message).toBe('Data tidak valid');
    });
  });
});