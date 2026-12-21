import { Request, Response } from 'express';
import { systemConfigService } from '../services/system-config.service';
import { updateSystemConfigSchema } from '../validators/system-config.validator';
import { SystemConfigDocument } from '../models/system-config.model';
import { ISystemConfig } from '../types/system-config.types';

/**
 * Only the app's own fields: the same document also holds the LLM provider
 * settings (and their sealed keys), which are served by /llm-settings.
 */
function toResponse(config: SystemConfigDocument): ISystemConfig {
  const json = config.toJSON() as ISystemConfig;
  return {
    id: json.id,
    aiIntegrationEnabled: json.aiIntegrationEnabled,
    aiCustomPrompt: json.aiCustomPrompt,
    aiOutputLanguage: json.aiOutputLanguage,
  };
}

export class SystemConfigController {
  async get(_req: Request, res: Response): Promise<void> {
    res.json(toResponse(await systemConfigService.get()));
  }

  async update(req: Request, res: Response): Promise<void> {
    const data = updateSystemConfigSchema.parse(req.body);
    res.json(toResponse(await systemConfigService.update(data)));
  }
}

export const systemConfigController = new SystemConfigController();
