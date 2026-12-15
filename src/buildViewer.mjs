import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const TEMPLATE_PATH = path.join(ROOT_DIR, 'viewer/index.html');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const OUT_PATH = path.join(DIST_DIR, 'index.html');

async function main() {
  const dataBaseUrl = (process.env.DATA_BASE_URL || '').replace(/\/+$/, '');
  if (!dataBaseUrl) {
    throw new Error('DATA_BASE_URL is required (e.g. https://<user>.github.io/glean-blog-ja)');
  }

  const embedKey = (process.env.EMBED_KEY_IN_VIEWER ?? 'true').toLowerCase() !== 'false';
  const encKey = embedKey ? (process.env.BLOG_ENCRYPTION_KEY || '').trim() : '';

  if (embedKey && !encKey) {
    throw new Error('EMBED_KEY_IN_VIEWER is true, but BLOG_ENCRYPTION_KEY is empty.');
  }

  let html = await fs.readFile(TEMPLATE_PATH, 'utf-8');
  html = html
    .replace('__DATA_BASE_URL__', dataBaseUrl)
    .replace('__EMBEDDED_AES_KEY__', encKey);

  await fs.mkdir(DIST_DIR, { recursive: true });
  await fs.writeFile(OUT_PATH, html, 'utf-8');
  console.log(`Built viewer HTML -> ${OUT_PATH}`);
  console.log(`  DATA_BASE_URL: ${dataBaseUrl}`);
  console.log(`  Key embedded : ${embedKey ? 'YES (seamless after glean-labs.dev login)' : 'NO (prompts passphrase on first visit)'}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
