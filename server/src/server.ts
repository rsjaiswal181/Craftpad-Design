import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { startCraftPadServer } from './app.js';

const port = Number(process.env.PORT ?? 4310);
const host = process.env.HOST ?? '127.0.0.1';
const dataDir = process.env.CRAFTPAD_DATA_DIR ?? join(homedir(), '.craftpaddesign');
const clientDistDir = process.env.CLIENT_DIST_DIR
  ? resolve(process.env.CLIENT_DIST_DIR)
  : undefined;

const instance = await startCraftPadServer({
  port,
  host,
  dataDir,
  clientDistDir,
});

console.log(`craftPadDesign server listening at http://${host}:${instance.port}`);
