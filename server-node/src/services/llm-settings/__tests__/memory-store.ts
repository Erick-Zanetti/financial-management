import {
  LlmSettingsStore,
  StoredLlmSettings,
  StoredSecret,
} from '../llm-settings.types';
import { LlmTaskId, ProviderId } from '../../llm/provider-registry';

/** An in-memory LlmSettingsStore that keeps the same shape the Mongo one reads. */
export function memoryStore(initial: Partial<StoredLlmSettings> = {}) {
  let state: StoredLlmSettings = {
    profiles: {},
    secrets: {},
    legacySecrets: {},
    ...initial,
  };
  const store: LlmSettingsStore = {
    read: async () => structuredClone(state),
    setActive: async (provider: ProviderId) => {
      state = { ...state, activeProvider: provider };
    },
    updateModels: async (provider, patch) => {
      const models = { ...(state.profiles[provider]?.models ?? {}) };
      for (const [task, value] of Object.entries(patch) as Array<[LlmTaskId, string | null]>) {
        if (value === null) delete models[task];
        else models[task] = value;
      }
      state = { ...state, profiles: { ...state.profiles, [provider]: { models } } };
    },
    saveSecret: async (provider, secret: StoredSecret) => {
      const { [provider]: _legacy, ...legacySecrets } = state.legacySecrets;
      state = { ...state, secrets: { ...state.secrets, [provider]: secret }, legacySecrets };
    },
    deleteSecret: async (provider) => {
      const existed = Boolean(state.secrets[provider] || state.legacySecrets[provider]);
      const { [provider]: _s, ...secrets } = state.secrets;
      const { [provider]: _l, ...legacySecrets } = state.legacySecrets;
      state = { ...state, secrets, legacySecrets };
      return existed;
    },
  };
  return { store, state: () => state };
}
