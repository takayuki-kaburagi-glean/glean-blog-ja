import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { importAesKey, encryptBytes, decryptBytes } from './crypto.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CONFIG_DIR = path.join(ROOT_DIR, 'config');
const GLOBAL_ENC_PATH = path.join(CONFIG_DIR, 'gtm-context.md.enc');
const GLOBAL_PLAIN_PATH = path.join(CONFIG_DIR, 'gtm-context.md');
const ARTICLE_CTX_DIR = path.join(CONFIG_DIR, 'article-context');

export async function loadGtmContext(cryptoKey) {
  try {
    if (cryptoKey) {
      const enc = await fs.readFile(GLOBAL_ENC_PATH);
      const plain = await decryptBytes(enc, cryptoKey);
      return plain.toString('utf-8');
    }
  } catch {}
  try {
    return await fs.readFile(GLOBAL_PLAIN_PATH, 'utf-8');
  } catch {
    return '';
  }
}

export async function loadArticleContext(slug, cryptoKey) {
  if (!slug || !cryptoKey) return '';
  const encPath = path.join(ARTICLE_CTX_DIR, `${slug}.md.enc`);
  try {
    const enc = await fs.readFile(encPath);
    const plain = await decryptBytes(enc, cryptoKey);
    return plain.toString('utf-8');
  } catch {
    return '';
  }
}

export async function saveGlobalContext(markdownText, cryptoKey) {
  await fs.mkdir(CONFIG_DIR, { recursive: true });
  const enc = await encryptBytes(Buffer.from(markdownText, 'utf-8'), cryptoKey);
  await fs.writeFile(GLOBAL_ENC_PATH, enc);
  return GLOBAL_ENC_PATH;
}

export async function saveArticleContext(slug, markdownText, cryptoKey) {
  if (!/^[a-z0-9-]+$/i.test(slug)) {
    throw new Error(`Invalid slug: ${slug}`);
  }
  await fs.mkdir(ARTICLE_CTX_DIR, { recursive: true });
  const encPath = path.join(ARTICLE_CTX_DIR, `${slug}.md.enc`);
  const enc = await encryptBytes(Buffer.from(markdownText, 'utf-8'), cryptoKey);
  await fs.writeFile(encPath, enc);
  return encPath;
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf-8');
}

// CLI usage:
//   node src/contextStore.mjs save-global [file]
//   node src/contextStore.mjs save-article <slug> [file]
//   node src/contextStore.mjs read-global
//   node src/contextStore.mjs read-article <slug>
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, arg1, arg2] = process.argv.slice(2);
  const cryptoKey = await importAesKey(process.env.BLOG_ENCRYPTION_KEY);

  if (cmd === 'save-global') {
    const text = arg1 ? await fs.readFile(arg1, 'utf-8') : await readStdin();
    const out = await saveGlobalContext(text, cryptoKey);
    console.log(`Encrypted global context -> ${out}`);
  } else if (cmd === 'save-article') {
    if (!arg1) throw new Error('Usage: save-article <slug> [file]');
    const text = arg2 ? await fs.readFile(arg2, 'utf-8') : await readStdin();
    const out = await saveArticleContext(arg1, text, cryptoKey);
    console.log(`Encrypted article context -> ${out}`);
  } else if (cmd === 'read-global') {
    console.log(await loadGtmContext(cryptoKey));
  } else if (cmd === 'read-article') {
    if (!arg1) throw new Error('Usage: read-article <slug>');
    console.log(await loadArticleContext(arg1, cryptoKey));
  } else {
    console.error('Unknown command. Use: save-global | save-article | read-global | read-article');
    process.exit(1);
  }
}
