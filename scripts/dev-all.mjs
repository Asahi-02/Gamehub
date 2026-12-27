import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const viteBin = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');

const targets = [
  { name: 'HUB', cwd: path.join(root, 'hub'), port: '5173' },
  { name: 'GUESS-WHO', cwd: path.join(root, 'games', 'say-my-name'), port: '5174' },
  { name: 'MONOPOLY', cwd: path.join(root, 'games', 'monopoly'), port: '5175' },
];

const children = [];

function shutdown() {
  for (const child of children) {
    if (!child.killed) {
      child.kill();
    }
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

console.log('Iniciando Heid Gameboard (Hub + Guess Who + Empório Magnata)...\n');

for (const target of targets) {
  const child = spawn(
    process.execPath,
    [viteBin, '--port', target.port, '--strictPort'],
    {
      cwd: target.cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: process.env,
    }
  );

  child.stdout.on('data', (chunk) => {
    process.stdout.write(`[${target.name}] ${chunk}`);
  });
  child.stderr.on('data', (chunk) => {
    process.stderr.write(`[${target.name}] ${chunk}`);
  });
  child.on('exit', (code) => {
    if (code !== null && code !== 0) {
      console.error(`[${target.name}] encerrou com código ${code}`);
    }
  });

  children.push(child);
}
