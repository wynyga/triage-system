import type { ListMessagesQuery } from '@triage/contracts';
import type { MessagePage, MessageRepository } from '../domain/ports/message-repository.port.js';

export class ListMessages {
  constructor(private readonly messages: MessageRepository) {}

  execute(query: ListMessagesQuery): Promise<MessagePage> {
    return this.messages.list(query);
  }
}
