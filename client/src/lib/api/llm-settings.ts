import { createApiClient, API_BASE_URL } from './client';
import {
  LlmConnectionTest,
  LlmKeySaved,
  LlmModelsPatch,
  LlmSettingsView,
} from '@/types/llm-settings';

const api = createApiClient(`${API_BASE_URL}/llm-settings`);
const providerPath = (id: string) => `/providers/${encodeURIComponent(id)}`;

export const llmSettingsApi = {
  get: () => api.get<LlmSettingsView>(''),

  setActive: (provider: string) => api.put<LlmSettingsView>('/active', { provider }),

  updateModels: (id: string, models: LlmModelsPatch) =>
    api.put<LlmSettingsView>(providerPath(id), { models }),

  setKey: (id: string, value: string) => api.put<LlmKeySaved>(`${providerPath(id)}/key`, { value }),

  deleteKey: (id: string) => api.delete<{ deleted: boolean }>(`${providerPath(id)}/key`),

  test: (id: string) => api.post<LlmConnectionTest>(`${providerPath(id)}/test`, {}),
};
