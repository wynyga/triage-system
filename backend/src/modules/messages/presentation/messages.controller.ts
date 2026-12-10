import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  listMessagesQuerySchema,
  overrideCategoryRequestSchema,
  syncTargetSchema,
  type ListMessagesQuery,
  type MessageListResponse,
  type MessageView,
  type OverrideCategoryRequest,
  type SyncTarget,
} from '@triage/contracts';
import { ZodValidationPipe } from '../../../shared/validation/zod-validation.pipe.js';
import { GetMessage } from '../application/get-message.use-case.js';
import { ListMessages } from '../application/list-messages.use-case.js';
import { OverrideCategory } from '../application/override-category.use-case.js';
import { RetrySync } from '../application/retry-sync.use-case.js';
import { MessageIdPipe } from './message-id.pipe.js';
import { toMessageView } from './message-view.mapper.js';

@Controller('messages')
export class MessagesController {
  constructor(
    private readonly listMessages: ListMessages,
    private readonly getMessage: GetMessage,
    private readonly overrideCategory: OverrideCategory,
    private readonly retrySync: RetrySync,
  ) {}

  @Get()
  async list(
    @Query(new ZodValidationPipe(listMessagesQuerySchema)) query: ListMessagesQuery,
  ): Promise<MessageListResponse> {
    const { items, total } = await this.listMessages.execute(query);
    return {
      data: items.map(toMessageView),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    };
  }

  @Get(':id')
  async get(@Param('id', MessageIdPipe) id: string): Promise<MessageView> {
    return toMessageView(await this.getMessage.execute(id));
  }

  @Patch(':id/triage')
  async override(
    @Param('id', MessageIdPipe) id: string,
    @Body(new ZodValidationPipe(overrideCategoryRequestSchema)) body: OverrideCategoryRequest,
  ): Promise<MessageView> {
    return toMessageView(await this.overrideCategory.execute(id, body.category));
  }

  /** Re-queues a failed sync and returns at once; the dashboard polls for the result. */
  @Post(':id/syncs/:target/retry')
  @HttpCode(HttpStatus.ACCEPTED)
  async retry(
    @Param('id', MessageIdPipe) id: string,
    @Param('target', new ZodValidationPipe(syncTargetSchema)) target: SyncTarget,
  ): Promise<MessageView> {
    return toMessageView(await this.retrySync.execute(id, target));
  }
}
