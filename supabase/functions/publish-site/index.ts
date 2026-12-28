import { getAppDeps } from '../_shared/deps.ts';
import { createHandler } from './handler.ts';

const { config, repository, auth, logger } = getAppDeps();

Deno.serve(createHandler({ repository, auth, logger, allowedOrigin: config.allowedOrigin }));
