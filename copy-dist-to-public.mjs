
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve('dist');
const publicDir = path.resolve('public');

if (!fs.existsSync(dist)) {
  throw new Error('The dist folder does not exist. Run the Vite build first.');
}

fs.rmSync(publicDir, { recursive: true, force: true });
fs.cpSync(dist, publicDir, { recursive: true });

console.log('Frontend files copied to public successfully.');
