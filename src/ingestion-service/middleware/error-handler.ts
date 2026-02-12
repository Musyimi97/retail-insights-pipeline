import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError, isOperationalError } from '../../shared/errors';
import { ApiResponse } from '../../shared/types';
import { createServiceLogger } from '../../shared/logger';

const log = createServiceLogger('error-handler');

/**
 * Global error handling middleware.
 * Transforms errors into structured API responses.
 */
export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  // Zod validation errors
  if (err instanceof ZodError) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Validation failed',
      meta: {
        timestamp: new Date().toISOString(),
        requestId: (req as any).requestId ?? 'unknown',
      },
      data: undefined,
    };

    log.warn(
      { path: req.path, errors: err.errors },
      'Validation error',
    );

    res.status(400).json({
      ...response,
      errors: err.errors.map((e) => ({
        field: e.path.join('.'),
        message: e.message,
      })),
    });
    return;
  }

  // Known operational errors
  if (err instanceof AppError) {
    const response: ApiResponse<null> = {
      success: false,
      error: err.message,
      meta: {
        timestamp: new Date().toISOString(),
        requestId: (req as any).requestId ?? 'unknown',
      },
    };

    if (err.isOperational) {
      log.warn({ statusCode: err.statusCode, path: req.path }, err.message);
    } else {
      log.error({ err, path: req.path }, 'Non-operational error');
    }

    res.status(err.statusCode).json(response);
    return;
  }

  // Unknown / programmer errors
  log.error({ err, path: req.path, method: req.method }, 'Unhandled error');

  const response: ApiResponse<null> = {
    success: false,
    error: process.env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err.message,
    meta: {
      timestamp: new Date().toISOString(),
      requestId: (req as any).requestId ?? 'unknown',
    },
  };

  res.status(500).json(response);
}
