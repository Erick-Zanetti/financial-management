import { Request, Response } from 'express';
import { financialReleaseService } from '../services/financial-release.service';
import { findSnapshot } from '../services/month-snapshot/month-snapshot.service';
import {
  createFinancialReleaseSchema,
  updateFinancialReleaseSchema,
  filterByTypeSchema,
  dashboardFilterSchema,
} from '../validators/financial-release.validator';

export class FinancialReleaseController {
  async findAll(_req: Request, res: Response): Promise<void> {
    const releases = await financialReleaseService.findAll();
    res.json(releases);
  }

  async findById(req: Request, res: Response): Promise<void> {
    const release = await financialReleaseService.findById(String(req.params.id));

    if (!release) {
      res.status(404).json({ message: 'Financial release not found' });
      return;
    }

    res.json(release);
  }

  async findSnapshot(req: Request, res: Response): Promise<void> {
    const year = Number(req.params.year);
    const month = Number(req.params.month);
    if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
      res.status(400).json({ message: 'Invalid year or month' });
      return;
    }

    const snapshot = await findSnapshot(year, month);
    if (!snapshot) {
      res.status(404).json({ message: 'Snapshot not found' });
      return;
    }

    res.json(snapshot);
  }

  async findAvailableMonths(_req: Request, res: Response): Promise<void> {
    const months = await financialReleaseService.findAvailableMonths();
    res.json(months);
  }

  async getDashboardSummary(req: Request, res: Response): Promise<void> {
    const filter = dashboardFilterSchema.parse(req.query);
    const data = await financialReleaseService.getDashboardSummary(filter);
    res.json(data);
  }

  async getDashboardSummarySegmented(req: Request, res: Response): Promise<void> {
    const filter = dashboardFilterSchema.parse(req.query);
    const data =
      await financialReleaseService.getDashboardSummarySegmented(filter);
    res.json(data);
  }

  async findByType(req: Request, res: Response): Promise<void> {
    const filter = filterByTypeSchema.parse(req.query);
    const releases =
      await financialReleaseService.findByTypeAndMonthAndYear(filter);
    res.json(releases);
  }

  async create(req: Request, res: Response): Promise<void> {
    const data = createFinancialReleaseSchema.parse(req.body);
    const release = await financialReleaseService.create(data);
    res.json(release);
  }

  async update(req: Request, res: Response): Promise<void> {
    const data = updateFinancialReleaseSchema.parse(req.body);
    const release = await financialReleaseService.update(String(req.params.id), data);

    if (!release) {
      res.status(404).json({ message: 'Financial release not found' });
      return;
    }

    res.json(release);
  }

  async delete(req: Request, res: Response): Promise<void> {
    const deleted = await financialReleaseService.delete(String(req.params.id));

    if (!deleted) {
      res.status(404).json({ message: 'Financial release not found' });
      return;
    }

    res.status(200).send();
  }
}

export const financialReleaseController = new FinancialReleaseController();
