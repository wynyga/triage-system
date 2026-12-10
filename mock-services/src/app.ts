import { randomUUID } from 'node:crypto';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { failureInjector, type FailureInjectorOptions } from './failure-injector.js';

const notionPageSchema = z.object({
  title: z.string().min(1),
  properties: z.object({
    messageId: z.string().min(1),
    category: z.string().min(1),
    urgency: z.string().min(1),
    sentiment: z.string().min(1),
    summary: z.string().min(1),
    customerName: z.string().min(1),
    senderPhone: z.string().min(1),
  }),
});

const whatsappMessageSchema = z.object({
  to: z.string().min(1),
  text: z.string().min(1).max(4096),
});

export type MockAppOptions = FailureInjectorOptions & {
  log?: (line: string) => void;
};

function badRequest(res: Response, error: z.ZodError): void {
  res.status(400).json({ error: 'invalid_request', message: z.prettifyError(error) });
}

/** Mock Notion and WhatsApp Business APIs (see docs/API.md, "Third-party mock services"). */
export function createMockApp(options: MockAppOptions): Express {
  const log = options.log ?? (() => undefined);
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  const injectFailures = failureInjector(options);

  app.post('/notion/v1/pages', injectFailures, (req, res) => {
    const parsed = notionPageSchema.safeParse(req.body);
    if (!parsed.success) {
      badRequest(res, parsed.error);
      return;
    }
    const id = randomUUID();
    log(`notion: created page ${id} "${parsed.data.title}"`);
    res.json({ id, url: `https://www.notion.so/mock/${id.replaceAll('-', '')}` });
  });

  app.post('/whatsapp/v1/messages', injectFailures, (req, res) => {
    const parsed = whatsappMessageSchema.safeParse(req.body);
    if (!parsed.success) {
      badRequest(res, parsed.error);
      return;
    }
    const messageId = `wamid.${randomUUID()}`;
    log(`whatsapp: sent ${messageId}: "${parsed.data.text}"`);
    res.json({ messageId });
  });

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: 'not_found', message: 'Unknown route' });
  });

  // Malformed JSON and other request errors.
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status =
      typeof (error as { status?: unknown }).status === 'number'
        ? (error as { status: number }).status
        : 500;
    res.status(status).json({ error: 'request_error', message: 'Could not process the request' });
  });

  return app;
}
