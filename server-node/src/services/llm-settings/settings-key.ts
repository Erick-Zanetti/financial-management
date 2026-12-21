import { parseSettingsKey } from './settings-crypto';

let cached: { raw: string; key: Buffer } | null = null;

/**
 * The app's SETTINGS_KEY from the env, or null when unset (saving keys is
 * then disabled). A malformed value throws, so startup fails loudly.
 */
export function readSettingsKey(
  env: NodeJS.ProcessEnv = process.env,
): Buffer | null {
  const raw = env.SETTINGS_KEY?.trim();
  if (!raw) return null;
  if (cached?.raw !== raw) cached = { raw, key: parseSettingsKey(raw) };
  return cached.key;
}
