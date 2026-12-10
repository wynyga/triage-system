import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Logger,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  incomingMessageSchema,
  type IncomingMessageAck,
  type IncomingMessagePayload,
} from '@triage/contracts';
import type { Response } from 'express';
import { maskPhone } from '../../../shared/logging/mask.js';
import { ZodValidationPipe } from '../../../shared/validation/zod-validation.pipe.js';
import { ReceiveIncomingMessage } from '../application/receive-incoming-message.use-case.js';
import { toAck } from './message-view.mapper.js';
import { WebhookSignatureGuard } from './webhook-signature.guard.js';

@Controller('webhooks')
export class WebhookController {
  private readonly logger = new Logger(WebhookController.name);

  constructor(private readonly receiveIncomingMessage: ReceiveIncomingMessage) {}

  /** Stores the message and queues triage; never waits for the LLM or a third party. */
  @Post('incoming-message')
  @UseGuards(WebhookSignatureGuard)
  @HttpCode(HttpStatus.ACCEPTED)
  async receive(
    @Body() rawPayload: unknown,
    @Body(new ZodValidationPipe(incomingMessageSchema)) payload: IncomingMessagePayload,
    @Res({ passthrough: true }) response: Response,
  ): Promise<IncomingMessageAck> {
    const { message, duplicate } = await this.receiveIncomingMessage.execute(payload, rawPayload);
    if (duplicate) {
      response.status(HttpStatus.OK);
    }
    this.logger.log(
      `${duplicate ? 'Duplicate' : 'Accepted'} message ${payload.message_id} ` +
        `from ${maskPhone(payload.sender_phone)}`,
    );
    return toAck(message, duplicate);
  }
}
