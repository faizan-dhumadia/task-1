import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { AppError } from './lib/errors';
import { requireApiKey } from './middleware/auth';
import { errorHandler } from './middleware/errorHandler';
import { leadsRouter } from './routes/leads.routes';

export const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json());

app.use('/api', requireApiKey);
app.use('/api/leads', leadsRouter);

app.use((_req, _res, next) => {
  next(new AppError(404, 'NOT_FOUND', 'Route not found.'));
});

app.use(errorHandler);

export default app;
