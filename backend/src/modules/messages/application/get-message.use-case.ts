import { MessageNotFoundError } from '../domain/errors.js';
import type { Message } from '../domain/message.js';
import type { MessageRepository } from '../domain/ports/message-repository.port.js';

export class GetMessage {
  constructor(private readonly messages: MessageRepository) {}

  async execute(messageId: string): Promise<Message> {
    const message = await this.messages.findById(messageId);
    if (!message) {
      throw new MessageNotFoundError(messageId);
    }
    return message;
  }
}
