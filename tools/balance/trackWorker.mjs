import { parentPort, workerData } from 'node:worker_threads';
import { runnerImport } from 'vite';

const { module } = await runnerImport('./tools/balance/measure.ts', { configFile: false, logLevel: 'error' });
parentPort.postMessage(module.balanceOf(workerData.id, workerData.seed));
