import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { importAesKey, encryptBytes, decryptBytes, encryptJson, decryptJson } from '../src/crypto.mjs';
import { saveArticleContext, loadArticleContext } from '../src/contextStore.mjs';
import { listBlogPosts, fetchBlogArticle, parseEnglishDate } from '../src/scraper.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

async function runTests() {
  console.log('1. Testing date parser...');
  assert.equal(parseEnglishDate('December 3, 2026'), '2026-12-03');
  assert.equal(parseEnglishDate('Nov 19, 2026'), '2026-11-19');
  assert.equal(parseEnglishDate('Aug 26 2026'), '2026-08-26');
  console.log('   OK');

  console.log('2. Testing AES-256-GCM encryption/decryption roundtrip...');
  const keyB64 = crypto.randomBytes(32).toString('base64');
  const key = await importAesKey(keyB64);

  const sampleObj = { titleJa: 'テスト記事', gtm: ['要約1', '要約2'] };
  const encJson = await encryptJson(sampleObj, key);
  const decJson = await decryptJson(encJson, key);
  assert.deepEqual(decJson, sampleObj);

  const sampleBin = crypto.randomBytes(1024);
  const encBin = await encryptBytes(sampleBin, key);
  const decBin = await decryptBytes(encBin, key);
  assert.equal(Buffer.compare(decBin, sampleBin), 0);

  const tmpSlug = 'verify-test-tmp-slug';
  const savedPath = await saveArticleContext(tmpSlug, '# Test Context\n- Fact A', key);
  const loadedCtx = await loadArticleContext(tmpSlug, key);
  assert.equal(loadedCtx, '# Test Context\n- Fact A');
  await fs.rm(savedPath, { force: true });
  console.log('   OK');

  console.log('3. Testing live scraper (past 60 days from glean.com/blog)...');
  const since = new Date();
  since.setUTCDate(since.getUTCDate() - 60);
  const sinceStr = since.toISOString().slice(0, 10);
  const posts = await listBlogPosts({ sinceDate: sinceStr });
  assert.ok(posts.length > 0, `Expected >0 posts since ${sinceStr}`);
  console.log(`   Found ${posts.length} posts since ${sinceStr}. Latest: ${posts[0].publishedAt} ${posts[0].slug}`);

  console.log('4. Testing article body & image extraction...');
  const article = await fetchBlogArticle(posts[0]);
  assert.ok(article.titleEn.length > 5, 'Title should be non-empty');
  assert.ok(article.markdownEn.length > 200, 'Body markdown should be non-empty');
  console.log(`   Extracted "${article.titleEn}" (${article.markdownEn.length} chars, ${article.images.length} images)`);

  console.log('5. Verifying viewer template placeholders...');
  const viewerHtml = await fs.readFile(path.join(ROOT_DIR, 'viewer/index.html'), 'utf-8');
  assert.ok(viewerHtml.includes('__DATA_BASE_URL__'));
  assert.ok(viewerHtml.includes('__EMBEDDED_AES_KEY__'));
  console.log('   OK');

  console.log('\nALL CHECKS PASSED.');
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
