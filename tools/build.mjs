import { mkdir, copyFile, cp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const destination = path.join(root, 'dist');
await mkdir(destination, { recursive: true });
for (const file of ['index.html', 'style.css', 'server.mjs', 'README.md', 'TESTING.md', '.nojekyll', 'package.json']) await copyFile(path.join(root, file), path.join(destination, file));
for (const file of ['start_game.cmd', 'start_phone.cmd']) {
  const launcher = await readFile(path.join(root, file), 'utf8');
  if (/[^\x00-\x7f]/.test(launcher)) throw new Error('Keep launchers ASCII-only for Windows CMD compatibility.');
  await writeFile(path.join(destination, file), launcher.replace(/\r?\n/g, '\r\n'), 'ascii');
}
for (const directory of ['src', 'vendor', 'assets', 'tests', 'tools']) await cp(path.join(root, directory), path.join(destination, directory), { recursive: true });
console.log('Готовая сборка: ' + destination);
