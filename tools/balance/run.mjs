import { runnerImport } from 'vite';

await runnerImport('./tools/balance/balance.ts', { configFile: false, logLevel: 'error' });
