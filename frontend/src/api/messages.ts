import {
  messageListResponseSchema,
  messageViewSchema,
  type Category,
  type ListMessagesQuery,
  type MessageListResponse,
  type MessageView,
  type OverrideCategoryRequest,
  type SyncTarget,
} from '@triage/contracts';
import { apiRequest } from './client';

/** Every field is optional on the wire; the backend applies the defaults. */
export type ListMessagesParams = Partial<ListMessagesQuery>;

export function listMessages(
  params: ListMessagesParams,
  signal?: AbortSignal,
): Promise<MessageListResponse> {
  return apiRequest('/messages', {
    query: {
      page: params.page,
      pageSize: params.pageSize,
      urgency: params.urgency,
      category: params.category,
    },
    schema: messageListResponseSchema,
    signal,
  });
}

export function getMessage(id: string, signal?: AbortSignal): Promise<MessageView> {
  return apiRequest(`/messages/${encodeURIComponent(id)}`, {
    schema: messageViewSchema,
    signal,
  });
}

export function overrideCategory(id: string, category: Category): Promise<MessageView> {
  const body: OverrideCategoryRequest = { category };
  return apiRequest(`/messages/${encodeURIComponent(id)}/triage`, {
    method: 'PATCH',
    body,
    schema: messageViewSchema,
  });
}

export function retrySync(id: string, target: SyncTarget): Promise<MessageView> {
  return apiRequest(`/messages/${encodeURIComponent(id)}/syncs/${target}/retry`, {
    method: 'POST',
    schema: messageViewSchema,
  });
}
