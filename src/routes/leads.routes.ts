import {
  NextFunction,
  Request,
  RequestHandler,
  Response,
  Router
} from 'express';
import {
  createLeadHandler,
  getLeadByIdHandler,
  listLeadsHandler,
  updateLeadHandler
} from '../controllers/leads.controller';

function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export const leadsRouter = Router();

leadsRouter.post('/', asyncHandler(createLeadHandler));
leadsRouter.get('/', asyncHandler(listLeadsHandler));
leadsRouter.get('/:id', asyncHandler(getLeadByIdHandler));
leadsRouter.patch('/:id', asyncHandler(updateLeadHandler));
