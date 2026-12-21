'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { llmSettingsApi } from '@/lib/api/llm-settings';
import { LlmModelsPatch, LlmSettingsView } from '@/types/llm-settings';

const QUERY_KEY = ['llm-settings'];

export function useLlmSettings() {
  return useQuery({ queryKey: QUERY_KEY, queryFn: () => llmSettingsApi.get() });
}

/** Writes that answer with the updated view put it straight into the cache. */
function useViewMutation<V>(mutationFn: (vars: V) => Promise<LlmSettingsView>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (view) => queryClient.setQueryData(QUERY_KEY, view),
  });
}

/** Writes that answer with something else refetch the view. */
function useRefetchingMutation<V, R>(mutationFn: (vars: V) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: QUERY_KEY }),
  });
}

export const useSetActiveProvider = () =>
  useViewMutation((provider: string) => llmSettingsApi.setActive(provider));

export const useUpdateProviderModels = () =>
  useViewMutation(({ id, models }: { id: string; models: LlmModelsPatch }) =>
    llmSettingsApi.updateModels(id, models),
  );

export const useSetProviderKey = () =>
  useRefetchingMutation(({ id, value }: { id: string; value: string }) =>
    llmSettingsApi.setKey(id, value),
  );

export const useDeleteProviderKey = () =>
  useRefetchingMutation((id: string) => llmSettingsApi.deleteKey(id));

export const useTestProvider = () =>
  useMutation({ mutationFn: (id: string) => llmSettingsApi.test(id) });
