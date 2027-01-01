import { getBillingDeps } from '../_shared/billing/deps.ts';
import { createHandler } from './handler.ts';

Deno.serve(createHandler(getBillingDeps()));
