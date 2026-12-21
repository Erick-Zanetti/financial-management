/** The app's own AI settings; LLM provider settings live under /llm-settings. */
export interface ISystemConfig {
  id?: string;
  aiIntegrationEnabled: boolean;
  aiCustomPrompt: string;
  aiOutputLanguage: string;
}
