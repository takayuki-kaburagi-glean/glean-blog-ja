import 'dotenv/config';
import { listBlogPosts, fetchBlogArticle } from './scraper.mjs';
import { translateAndAnalyzeArticle } from './translator.mjs';
import { processArticleImages } from './imageLocalizer.mjs';
import { importAesKey } from './crypto.mjs';
import { loadManifest, publishArticle, notifySlack } from './publisher.mjs';

function parseArgs(argv) {
  const opts = {
    since: null,
    days: 14,
    limit: null,
    force: false,
    dryRun: false,
    skipImages: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--since' && argv[i + 1]) opts.since = argv[++i];
    else if (a === '--days' && argv[i + 1]) opts.days = Number(argv[++i]);
    else if (a === '--limit' && argv[i + 1]) opts.limit = Number(argv[++i]);
    else if (a === '--force') opts.force = true;
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--skip-images') opts.skipImages = true;
  }
  if (!opts.since) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - opts.days);
    opts.since = d.toISOString().slice(0, 10);
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  console.log(`[glean-blog-ja] Starting sync since=${opts.since} force=${opts.force} dryRun=${opts.dryRun}`);

  const candidates = await listBlogPosts({ sinceDate: opts.since });
  const manifest = await loadManifest();

  let targets = candidates.filter((p) => opts.force || !manifest.processed[p.slug]);
  if (opts.limit && opts.limit > 0) {
    targets = targets.slice(0, opts.limit);
  }

  console.log(`[glean-blog-ja] Found ${candidates.length} posts since ${opts.since}, ${targets.length} to process.`);
  for (const t of targets) {
    console.log(`  - ${t.publishedAt}  ${t.slug}  (${t.title})`);
  }

  if (opts.dryRun || targets.length === 0) {
    console.log('[glean-blog-ja] Done (nothing processed).');
    return;
  }

  const cryptoKey = await importAesKey(process.env.BLOG_ENCRYPTION_KEY);
  const newlyPublished = [];
  const failures = [];

  for (let i = 0; i < targets.length; i++) {
    const postMeta = targets[i];
    console.log(`\n[${i + 1}/${targets.length}] Processing ${postMeta.slug} (${postMeta.publishedAt})...`);
    try {
      const article = await fetchBlogArticle(postMeta);
      console.log(`  Fetched body (${article.markdownEn.length} chars, ${article.images.length} images)`);

      const [translated, processedImages] = await Promise.all([
        translateAndAnalyzeArticle(article, { cryptoKey }),
        processArticleImages(article, { skipLocalization: opts.skipImages }),
      ]);

      const entry = await publishArticle({ article, translated, processedImages, cryptoKey });
      newlyPublished.push(entry);
      console.log(`  Published: ${entry.titleJa} (localized ${entry.localizedImageCount}/${entry.totalImageCount} images)`);
    } catch (err) {
      console.error(`  FAILED ${postMeta.slug}: ${err.message}`);
      failures.push({ slug: postMeta.slug, error: err.message });
    }
  }

  if (newlyPublished.length > 0 && targets.length <= 5) {
    // Only send Slack alerts on routine daily updates (avoid flooding on 2-month backfill)
    await notifySlack(newlyPublished);
  }

  console.log(`\n[glean-blog-ja] Summary: ${newlyPublished.length} published, ${failures.length} failed.`);
  if (failures.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('[glean-blog-ja] Fatal error:', err);
  process.exit(1);
});
