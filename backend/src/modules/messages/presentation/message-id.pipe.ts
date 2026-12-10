import { PipeTransform } from '@nestjs/common';
import { z } from 'zod';
import { MessageNotFoundError } from '../domain/errors.js';

const uuidSchema = z.uuid();

/** Message ids are UUIDs; anything else cannot exist, so it is a 404 rather than a 400. */
export class MessageIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!uuidSchema.safeParse(value).success) {
      throw new MessageNotFoundError(value);
    }
    return value;
  }
}
