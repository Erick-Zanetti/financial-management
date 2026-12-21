import { Request, Response } from 'express';
import {
  llmSettingsService,
  providerEntryOf,
} from '../services/llm-settings/llm-settings.service';
import {
  setActiveSchema,
  setKeySchema,
  updateModelsSchema,
} from '../validators/llm-settings.validator';

/** The provider of the route, 404 when unknown (checked before the body). */
const providerOf = (req: Request): string =>
  providerEntryOf(String(req.params.id)).id;

class LlmSettingsController {
  async get(_req: Request, res: Response): Promise<void> {
    res.json(await llmSettingsService.view());
  }

  async setActive(req: Request, res: Response): Promise<void> {
    const { provider } = setActiveSchema.parse(req.body);
    res.json(await llmSettingsService.setActive(provider));
  }

  async updateModels(req: Request, res: Response): Promise<void> {
    const id = providerOf(req);
    const { models } = updateModelsSchema.parse(req.body);
    res.json(await llmSettingsService.updateModels(id, models));
  }

  async setKey(req: Request, res: Response): Promise<void> {
    const id = providerOf(req);
    const { value } = setKeySchema.parse(req.body);
    res.json(await llmSettingsService.setKey(id, value));
  }

  async deleteKey(req: Request, res: Response): Promise<void> {
    res.json(await llmSettingsService.deleteKey(providerOf(req)));
  }

  async test(req: Request, res: Response): Promise<void> {
    res.json(await llmSettingsService.testProvider(providerOf(req)));
  }
}

export const llmSettingsController = new LlmSettingsController();
