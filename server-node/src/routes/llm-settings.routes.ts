import { Router } from 'express';
import { llmSettingsController as ctl } from '../controllers/llm-settings.controller';
import { asyncHandler } from '../utils/async-handler';

const router = Router();

router.get('/', asyncHandler(ctl.get.bind(ctl)));
router.put('/active', asyncHandler(ctl.setActive.bind(ctl)));
router.put('/providers/:id', asyncHandler(ctl.updateModels.bind(ctl)));
router.put('/providers/:id/key', asyncHandler(ctl.setKey.bind(ctl)));
router.delete('/providers/:id/key', asyncHandler(ctl.deleteKey.bind(ctl)));
router.post('/providers/:id/test', asyncHandler(ctl.test.bind(ctl)));

export default router;
