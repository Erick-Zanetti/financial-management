/** The app's own AI settings; provider, keys and models live in LlmSettingsView. */
export interface SystemConfig {
  id: string;
  aiIntegrationEnabled: boolean;
  aiCustomPrompt: string;
  aiOutputLanguage: string;
}

export type UpdateSystemConfig = Partial<Omit<SystemConfig, 'id'>>;
