// Runs Vitest with a normalized working directory.
// On Windows, a lower-case drive letter (VS Code terminals often start in "c:\...") makes Vitest
// load two copies of itself and every suite fails with "failed to find the current suite".
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

const cwd = process.cwd().replace(/^[a-z]:/, (drive) => drive.toUpperCase());
const require = createRequire(path.join(cwd, 'package.json'));
const vitestBin = path.join(path.dirname(require.resolve('vitest/package.json')), 'vitest.mjs');

const child = spawn(process.execPath, [vitestBin, ...process.argv.slice(2)], { cwd, stdio: 'inherit' });
child.on('exit', (code, signal) => process.exit(signal ? 1 : (code ?? 1)));
