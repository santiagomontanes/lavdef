import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { vi } from 'vitest';

/**
 * Las pruebas corren fuera de Electron: se simula lo mínimo que usan el
 * migrador y el registro de diagnóstico. Las credenciales del MySQL de
 * pruebas salen de .env.local (no está en git).
 */
const repoRoot = path.resolve(__dirname, '..');

const envFile = path.join(repoRoot, '.env.local');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2];
  }
}

// El migrador lo consulta (ruta de la app instalada); fuera de Electron no existe.
Object.assign(process, { resourcesPath: path.join(repoRoot, 'resources') });

const userData = path.join(os.tmpdir(), 'lavasuite-tests');
fs.mkdirSync(userData, { recursive: true });

vi.mock('electron', () => ({
  app: {
    isPackaged: false,
    getAppPath: () => repoRoot,
    getPath: () => userData,
    getVersion: () => '0.0.0-test'
  }
}));
