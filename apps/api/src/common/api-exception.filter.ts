import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { API_ERROR_CODE } from '@toolbox/contracts';
import type { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { ApiError } from './api-error';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<Request>();
    const response = context.getResponse<Response>();
    const requestId = String(request.headers['x-request-id'] ?? randomUUID());

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code: string = API_ERROR_CODE.INTERNAL_ERROR;
    let message = 'Internal server error';
    let details: unknown = null;

    if (exception instanceof ApiError) {
      status = exception.getStatus();
      code = exception.code;
      message = exception.message;
      details = exception.details;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      code =
        status === HttpStatus.TOO_MANY_REQUESTS
          ? API_ERROR_CODE.RATE_LIMITED
          : API_ERROR_CODE.VALIDATION_FAILED;
      if (typeof body === 'string') message = body;
      else if (body && typeof body === 'object') {
        const candidate = body as { message?: string | string[] };
        message = Array.isArray(candidate.message)
          ? candidate.message.join('; ')
          : candidate.message ?? exception.message;
      }
    }

    response.status(status).json({ code, message, requestId, details });
  }
}
