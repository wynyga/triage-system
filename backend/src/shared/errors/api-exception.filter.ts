import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { API_ERROR_CODES, type ApiError } from '@triage/contracts';
import type { Response } from 'express';
import {
  DomainError,
  MessageNotFoundError,
  StateConflictError,
} from '../../modules/messages/domain/errors.js';
import { RequestValidationError } from '../validation/zod-validation.pipe.js';

const CODE_BY_STATUS: Record<number, string> = {
  400: API_ERROR_CODES.VALIDATION_ERROR,
  401: API_ERROR_CODES.UNAUTHORIZED,
  404: API_ERROR_CODES.NOT_FOUND,
  409: API_ERROR_CODES.CONFLICT,
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
};

/** Errors raised by Express' body parser carry `status` and `type` (e.g. `entity.parse.failed`). */
interface BodyParserError {
  status: number;
  type: string;
  message: string;
}

function isBodyParserError(error: unknown): error is BodyParserError {
  return (
    error instanceof Error &&
    typeof (error as Partial<BodyParserError>).status === 'number' &&
    typeof (error as Partial<BodyParserError>).type === 'string'
  );
}

/** Renders every error as the contract's `ApiError` shape. Internal details are never sent. */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const body = this.toApiError(exception);
    if (body.statusCode >= 500) {
      this.logger.error(
        exception instanceof Error ? (exception.stack ?? exception.message) : String(exception),
      );
    }
    host.switchToHttp().getResponse<Response>().status(body.statusCode).json(body);
  }

  private toApiError(exception: unknown): ApiError {
    if (exception instanceof RequestValidationError) {
      return {
        statusCode: HttpStatus.BAD_REQUEST,
        error: API_ERROR_CODES.VALIDATION_ERROR,
        message: exception.message,
        details: exception.issues,
      };
    }
    if (exception instanceof DomainError) {
      return this.fromDomainError(exception);
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      return { statusCode: status, error: codeFor(status), message: messageOf(exception) };
    }
    if (isBodyParserError(exception) && exception.status >= 400 && exception.status < 500) {
      const message =
        exception.type === 'entity.parse.failed' ? 'Malformed JSON body' : exception.message;
      return { statusCode: exception.status, error: codeFor(exception.status), message };
    }
    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: API_ERROR_CODES.INTERNAL_ERROR,
      message: 'Internal server error',
    };
  }

  private fromDomainError(error: DomainError): ApiError {
    if (error instanceof MessageNotFoundError) {
      return { statusCode: 404, error: API_ERROR_CODES.NOT_FOUND, message: error.message };
    }
    if (error instanceof StateConflictError) {
      return { statusCode: 409, error: API_ERROR_CODES.CONFLICT, message: error.message };
    }
    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: API_ERROR_CODES.INTERNAL_ERROR,
      message: 'Internal server error',
    };
  }
}

function codeFor(status: number): string {
  return CODE_BY_STATUS[status] ?? (status >= 500 ? API_ERROR_CODES.INTERNAL_ERROR : 'BAD_REQUEST');
}

function messageOf(exception: HttpException): string {
  const response = exception.getResponse();
  if (typeof response === 'string') {
    return response;
  }
  const message = (response as { message?: unknown }).message;
  if (Array.isArray(message)) {
    return message.join('; ');
  }
  return typeof message === 'string' ? message : exception.message;
}
