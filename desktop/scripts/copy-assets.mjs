import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
mkdirSync(resolve(root, 'dist/shell'), { recursive: true });
cpSync(resolve(root, 'src/shell'), resolve(root, 'dist/shell'), { recursive: true });

const clientDist = resolve(root, '../client/dist');
if (existsSync(clientDist)) {
  cpSync(clientDist, resolve(root, 'dist/client-dist'), { recursive: true });
}

