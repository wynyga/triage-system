import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  RawBodyRequest,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { APP_CONFIG, type AppConfig } from '../../../config/app-config.js';
import { isValidWebhookSignature } from './webhook-signature.js';

/**
 * Optional HMAC check for the webhook. Disabled when `WEBHOOK_SECRET` is empty.
 * Needs the raw body (`rawBody: true` in the Nest app options): a re-serialised JSON body
 * would not match the sender's bytes.
 */
@Injectable()
export class WebhookSignatureGuard implements CanActivate {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  canActivate(context: ExecutionContext): boolean {
    const secret = this.config.webhookSecret;
    if (!secret) {
      return true;
    }
    const request = context.switchToHttp().getRequest<RawBodyRequest<Request>>();
    const header = request.header('x-signature');
    if (!request.rawBody || !isValidWebhookSignature(request.rawBody, header, secret)) {
      throw new UnauthorizedException('Missing or invalid webhook signature');
    }
    return true;
  }
}
