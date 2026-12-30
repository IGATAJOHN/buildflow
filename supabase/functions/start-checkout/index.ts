import { getBillingDeps } from '../_shared/billing/deps.ts';
import { createHandler } from './handler.ts';

Deno.serve(createHandler({
  ...getBillingDeps(),
  appUrl: (Deno.env.get('APP_URL')?.trim() || 'http://localhost:5173').replace(/\/+$/, ''),
}));
