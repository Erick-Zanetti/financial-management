import { Router } from 'express';
import financialReleaseRoutes from './financial-release.routes';
import categoryRoutes from './category.routes';
import systemConfigRoutes from './system-config.routes';
import llmSettingsRoutes from './llm-settings.routes';
import aiRoutes from './ai.routes';
import agentRoutes from './agent.routes';
import mcpRoutes from './mcp.routes';

const router = Router();

router.use('/financial-release', financialReleaseRoutes);
router.use('/category', categoryRoutes);
router.use('/system-config', systemConfigRoutes);
router.use('/llm-settings', llmSettingsRoutes);
router.use('/ai', aiRoutes);
router.use('/agent', agentRoutes);
router.use('/mcp', mcpRoutes);

export default router;
