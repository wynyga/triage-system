import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import type { Category, MessageListResponse, MessageView, SyncTarget } from '@triage/contracts';
import { config } from '../config';
import { listMessages, overrideCategory, retrySync, type ListMessagesParams } from './messages';
import { getMetricsOverview } from './metrics';

export const queryKeys = {
  messages: ['messages'] as const,
  messageList: (params: ListMessagesParams) => ['messages', 'list', params] as const,
  metrics: ['metrics', 'overview'] as const,
};

/*
 * Live updates: both views poll every `config.pollIntervalMs`. TanStack Query's
 * default `refetchIntervalInBackground: false` pauses polling while the tab is
 * hidden, and `refetchOnWindowFocus` catches up as soon as it is visible again.
 */

export function useMessages(params: ListMessagesParams) {
  return useQuery({
    queryKey: queryKeys.messageList(params),
    queryFn: ({ signal }) => listMessages(params, signal),
    refetchInterval: config.pollIntervalMs,
    // Keep the current rows on screen while another filter or page loads.
    placeholderData: keepPreviousData,
  });
}

export function useMetrics() {
  return useQuery({
    queryKey: queryKeys.metrics,
    queryFn: ({ signal }) => getMetricsOverview(signal),
    refetchInterval: config.pollIntervalMs,
  });
}

/** Replace one message in every cached list page, so all views agree at once. */
async function writeMessageToCache(queryClient: QueryClient, updated: MessageView) {
  // A poll that started before the mutation could land afterwards with stale data.
  await queryClient.cancelQueries({ queryKey: queryKeys.messages });
  queryClient.setQueriesData<MessageListResponse>({ queryKey: queryKeys.messages }, (list) =>
    list ? { ...list, data: list.data.map((m) => (m.id === updated.id ? updated : m)) } : list,
  );
}

export function useOverrideCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, category }: { id: string; category: Category }) =>
      overrideCategory(id, category),
    onSuccess: async (updated) => {
      await writeMessageToCache(queryClient, updated);
      // Counts per category changed, and a category-filtered page may have, too.
      void queryClient.invalidateQueries({ queryKey: queryKeys.metrics });
      void queryClient.invalidateQueries({ queryKey: queryKeys.messages });
    },
  });
}

export function useRetrySync() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, target }: { id: string; target: SyncTarget }) => retrySync(id, target),
    onSuccess: async (updated) => {
      // The response already shows the sync as `pending`; polling brings the outcome.
      await writeMessageToCache(queryClient, updated);
      void queryClient.invalidateQueries({ queryKey: queryKeys.metrics });
    },
  });
}
