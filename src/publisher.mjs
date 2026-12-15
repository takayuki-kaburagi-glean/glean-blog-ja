import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { encryptBytes, encryptJson, decryptJson } from './crypto.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DOCS_DIR = path.join(ROOT_DIR, 'docs');
const POSTS_DIR = path.join(DOCS_DIR, 'posts');
const IMAGES_DIR = path.join(DOCS_DIR, 'images');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const MANIFEST_PATH = path.join(DATA_DIR, 'manifest.json');
const INDEX_ENC_PATH = path.join(DOCS_DIR, 'index.json.enc');

export async function ensureDirs() {
  await fs.mkdir(POSTS_DIR, { recursive: true });
  await fs.mkdir(IMAGES_DIR, { recursive: true });
  await fs.mkdir(DATA_DIR, { recursive: true });
  // Prevent Jekyll from ignoring files on GitHub Pages
  await fs.writeFile(path.join(DOCS_DIR, '.nojekyll'), '');
}

export async function loadManifest() {
  try {
    const raw = await fs.readFile(MANIFEST_PATH, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return { updatedAt: null, processed: {} };
  }
}

export async function saveManifest(manifest) {
  manifest.updatedAt = new Date().toISOString();
  await fs.writeFile(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n', 'utf-8');
}

export async function loadEncryptedIndex(cryptoKey) {
  try {
    const raw = await fs.readFile(INDEX_ENC_PATH);
    return await decryptJson(raw, cryptoKey);
  } catch {
    return { updatedAt: null, articles: [] };
  }
}

/**
 * Encrypt and write one article's images, post JSON, and update index.json.enc + manifest.json.
 */
export async function publishArticle({ article, translated, processedImages, cryptoKey }) {
  await ensureDirs();

  // 1. Encrypt and write images
  const imageMetaMap = {};
  let heroImageMeta = null;

  for (const img of processedImages) {
    const jaEnc = await encryptBytes(img.jaBuffer, cryptoKey);
    await fs.writeFile(path.join(IMAGES_DIR, img.jaFile), jaEnc);

    if (img.enBuffer && img.enFile !== img.jaFile) {
      const enEnc = await encryptBytes(img.enBuffer, cryptoKey);
      await fs.writeFile(path.join(IMAGES_DIR, img.enFile), enEnc);
    }

    const meta = {
      id: img.id,
      alt: img.alt,
      mimeType: img.mimeType,
      localized: img.localized,
      jaPath: `images/${img.jaFile}`,
      enPath: `images/${img.enFile}`,
    };

    if (img.isHero) {
      heroImageMeta = meta;
    } else {
      imageMetaMap[img.id] = meta;
    }
  }

  // 2. Encrypt and write full article JSON
  const postPayload = {
    slug: article.slug,
    url: article.url,
    publishedAt: article.publishedAt,
    processedAt: new Date().toISOString(),
    titleEn: article.titleEn,
    titleJa: translated.title_ja,
    summaryOneLiner: translated.summary_one_liner,
    categories: article.categories,
    tagsJa: translated.tags_ja || [],
    heroImage: heroImageMeta,
    gtmBrief: translated.gtm_brief,
    bodyJaMarkdown: translated.body_ja_markdown,
    images: imageMetaMap,
  };

  const postEnc = await encryptJson(postPayload, cryptoKey);
  await fs.writeFile(path.join(POSTS_DIR, `${article.slug}.json.enc`), postEnc);

  // 3. Update encrypted index.json.enc
  const indexData = await loadEncryptedIndex(cryptoKey);
  const summaryEntry = {
    slug: article.slug,
    url: article.url,
    publishedAt: article.publishedAt,
    titleEn: article.titleEn,
    titleJa: translated.title_ja,
    summaryOneLiner: translated.summary_one_liner,
    categories: article.categories,
    tagsJa: translated.tags_ja || [],
    heroImage: heroImageMeta,
    localizedImageCount: processedImages.filter((i) => i.localized).length,
    totalImageCount: processedImages.length,
    executiveSummary: translated.gtm_brief?.executive_summary || [],
  };

  const filtered = indexData.articles.filter((a) => a.slug !== article.slug);
  filtered.push(summaryEntry);
  filtered.sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''));

  const nextIndex = {
    updatedAt: new Date().toISOString(),
    count: filtered.length,
    articles: filtered,
  };
  const indexEnc = await encryptJson(nextIndex, cryptoKey);
  await fs.writeFile(INDEX_ENC_PATH, indexEnc);

  // 4. Update plain-text manifest (only slug, url, publishedAt — no GTM secrets)
  const manifest = await loadManifest();
  manifest.processed[article.slug] = {
    url: article.url,
    publishedAt: article.publishedAt,
    processedAt: postPayload.processedAt,
    localizedImages: summaryEntry.localizedImageCount,
    totalImages: summaryEntry.totalImageCount,
  };
  await saveManifest(manifest);

  return summaryEntry;
}

/**
 * Optionally notify Slack with newly published Japanese blog entries.
 */
export async function notifySlack(newEntries) {
  const webhookUrl = process.env.SLACK_WEBHOOK_URL;
  if (!webhookUrl || !newEntries.length) return;

  const viewerUrl = (process.env.VIEWER_PUBLIC_URL || 'https://www.glean-labs.dev/hosted/glean-blog-jp').replace(/\/$/, '');

  const lines = newEntries.map((entry) => {
    const bullets = (entry.executiveSummary || []).slice(0, 2).map((b) => `  • ${b}`).join('\n');
    return `*<${viewerUrl}#${entry.slug}|${entry.titleJa}>* (${entry.publishedAt})\n${bullets}`;
  });

  const payload = {
    text: `Glean ブログ日本語版が更新されました（新着 ${newEntries.length} 件）`,
    blocks: [
      {
        type: 'header',
        text: { type: 'plain_text', text: `📰 Glean ブログ日本語版 新着 (${newEntries.length}件)` },
      },
      {
        type: 'section',
        text: { type: 'mrkdwn', text: lines.join('\n\n') },
      },
      {
        type: 'context',
        elements: [{ type: 'mrkdwn', text: `一覧を見る: ${viewerUrl}` }],
      },
    ],
  };

  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    console.warn(`Slack notification failed: HTTP ${res.status}`);
  }
}
