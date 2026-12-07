import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ZodError } from 'zod';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request & { requestId?: string }>();
    if (!res || typeof res.status !== 'function') return; // non-HTTP context (websocket)
    const requestId = req?.requestId;

    if (exception instanceof ZodError) {
      return res.status(400).json({
        statusCode: 400,
        code: 'VALIDATION_FAILED',
        message: exception.issues[0]?.message ?? 'Invalid input',
        issues: exception.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        requestId,
      });
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse() as any;
      const message = typeof body === 'string' ? body : Array.isArray(body?.message) ? body.message[0] : body?.message;
      return res.status(status).json({
        statusCode: status,
        code: body?.code ?? (status === 404 ? 'NOT_FOUND' : status === 401 ? 'UNAUTHENTICATED' : status === 403 ? 'FORBIDDEN' : 'ERROR'),
        message: message ?? exception.message,
        requestId,
      });
    }

    const e = exception as any;
    if (e?.code === 'P2002' || /unique constraint/i.test(e?.message ?? '')) {
      return res.status(409).json({ statusCode: 409, code: 'CONFLICT', message: 'This action conflicts with existing data. Please refresh and try again.', requestId });
    }
    if (e?.code === 'P2025') {
      return res.status(404).json({ statusCode: 404, code: 'NOT_FOUND', message: 'Not found', requestId });
    }

    this.logger.error({ requestId, path: req?.url, error: e?.message, stack: e?.stack });
    return res.status(500).json({ statusCode: 500, code: 'INTERNAL', message: 'Something went wrong on our side. Please try again.', requestId });
  }
}
