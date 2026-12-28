import { getAppDeps } from '../_shared/deps.ts';
import { createHandler } from './handler.ts';

const { config, repository, logger } = getAppDeps();

Deno.serve(createHandler({ repository, logger, allowedOrigin: config.allowedOrigin }));
