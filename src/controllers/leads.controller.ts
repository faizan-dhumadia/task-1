import type { Request, Response } from 'express';
import {
  createLeadSchema,
  listLeadsQuerySchema,
  updateLeadSchema,
  uuidParamSchema
} from '../lib/validation';
import * as leadsService from '../services/leads.service';

export async function createLeadHandler(
  req: Request,
  res: Response
): Promise<void> {
  const input = createLeadSchema.parse(req.body);
  const lead = await leadsService.createLead(input);
  res.status(201).json({ data: lead });
}

export async function listLeadsHandler(
  req: Request,
  res: Response
): Promise<void> {
  const query = listLeadsQuerySchema.parse(req.query);
  const result = await leadsService.listLeads(query);
  res.status(200).json(result);
}

export async function getLeadByIdHandler(
  req: Request,
  res: Response
): Promise<void> {
  const id = uuidParamSchema.parse(req.params.id);
  const lead = await leadsService.getLeadById(id);
  res.status(200).json({ data: lead });
}

export async function updateLeadHandler(
  req: Request,
  res: Response
): Promise<void> {
  const id = uuidParamSchema.parse(req.params.id);
  const input = updateLeadSchema.parse(req.body);
  const lead = await leadsService.updateLead(id, input);
  res.status(200).json({ data: lead });
}
