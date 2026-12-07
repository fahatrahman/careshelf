import { HttpException } from '@nestjs/common';

/** Expected domain failure with a stable error code. */
export class AppError extends HttpException {
  constructor(public readonly code: string, message: string, status = 400) {
    super({ code, message }, status);
  }
}

export const NotFound = (what = 'Resource') => new AppError('NOT_FOUND', `${what} not found`, 404);
export const Forbidden = (message = 'You are not allowed to do this') => new AppError('FORBIDDEN', message, 403);
export const Conflict = (code: string, message: string) => new AppError(code, message, 409);
export const BadRequest = (code: string, message: string) => new AppError(code, message, 400);
