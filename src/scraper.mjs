import * as cheerio from 'cheerio';

const BASE_URL = 'https://www.glean.com';
const USER_AGENT = 'Mozilla/5.0 (compatible; GleanBlogJaSync/1.0)';

const DATE_RE = /(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\s+(\d{1,2}),?\s+(20\d{2})(?!\d)/i;

export function parseEnglishDate(text) {
  if (!text) return null;
  const m = text.match(DATE_RE);
  if (!m) return null;
  const parsed = new Date(`${m[1]} ${m[2]}, ${m[3]} UTC`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10); // YYYY-MM-DD
}

async function fetchHtml(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'text/html' },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return res.text();
}

/**
 * Crawl https://www.glean.com/blog (including pagination if needed)
 * and return articles published on or after `sinceDate` (YYYY-MM-DD).
 */
export async function listBlogPosts({ sinceDate, maxPages = 4 } = {}) {
  const bySlug = new Map();
  let nextPath = '/blog';

  for (let page = 1; page <= maxPages && nextPath; page++) {
    const pageUrl = nextPath.startsWith('http') ? nextPath : `${BASE_URL}${nextPath}`;
    const html = await fetchHtml(pageUrl);
    const $ = cheerio.load(html);

    let oldestOnPage = null;

    $('[role="listitem"].w-dyn-item, .w-dyn-item').each((_, el) => {
      const $item = $(el);
      const $link = $item.find('a[href^="/blog/"]').first();
      const href = $link.attr('href');
      if (!href || !/^\/blog\/[a-z0-9-]+$/i.test(href)) return;

      const slug = href.replace(/^\/blog\//, '');
      const fullText = $item.text().replace(/\s+/g, ' ').trim();
      const publishedAt = parseEnglishDate(fullText);

      // Collect category tags if present
      const categories = [];
      $item.find('[class*="tag"], [class*="category"], [class*="pill"]').each((__, tagEl) => {
        const t = $(tagEl).text().trim();
        if (t && t.length < 40 && !DATE_RE.test(t) && !categories.includes(t)) {
          categories.push(t);
        }
      });

      const title =
        $item.find('h1, h2, h3, h4, [class*="title"], [class*="heading"]').first().text().trim() ||
        $link.text().trim().slice(0, 140);

      const thumbnail = $item.find('img').first().attr('src') || null;

      if (publishedAt) {
        if (!oldestOnPage || publishedAt < oldestOnPage) {
          oldestOnPage = publishedAt;
        }
      }

      if (!bySlug.has(slug)) {
        bySlug.set(slug, {
          slug,
          url: `${BASE_URL}${href}`,
          title,
          publishedAt,
          categories,
          thumbnail,
        });
      }
    });

    // Find Webflow pagination next link (e.g. ?d6602711_page=2)
    const nextHref = $('a.w-pagination-next').attr('href');
    if (nextHref) {
      nextPath = nextHref.startsWith('?') ? `/blog${nextHref}` : nextHref;
    } else {
      nextPath = null;
    }

    // Stop paginating once we've clearly passed sinceDate
    if (sinceDate && oldestOnPage && oldestOnPage < sinceDate) {
      break;
    }
  }

  let posts = [...bySlug.values()];
  if (sinceDate) {
    posts = posts.filter((p) => p.publishedAt && p.publishedAt >= sinceDate);
  }
  posts.sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''));
  return posts;
}

/**
 * Convert a cheerio rich-text node subtree into clean Markdown,
 * replacing each content image with a stable placeholder `{{IMG:img_N}}`.
 */
function extractMarkdownAndImages($, $root) {
  const images = [];
  const seenUrls = new Map();

  function registerImage(src, alt) {
    if (!src || src.startsWith('data:')) return null;
    const absUrl = src.startsWith('http') ? src : `${BASE_URL}${src.startsWith('/') ? '' : '/'}${src}`;
    if (seenUrls.has(absUrl)) return seenUrls.get(absUrl);
    const id = `img_${images.length + 1}`;
    const entry = { id, url: absUrl, alt: (alt || '').trim() };
    images.push(entry);
    seenUrls.set(absUrl, id);
    return id;
  }

  function inlineText($el) {
    let out = '';
    $el.contents().each((_, node) => {
      if (node.type === 'text') {
        out += node.data.replace(/\s+/g, ' ');
      } else if (node.type === 'tag') {
        const tag = node.name.toLowerCase();
        const $n = $(node);
        if (tag === 'br') {
          out += '\n';
        } else if (tag === 'strong' || tag === 'b') {
          const t = inlineText($n).trim();
          if (t) out += `**${t}**`;
        } else if (tag === 'em' || tag === 'i') {
          const t = inlineText($n).trim();
          if (t) out += `*${t}*`;
        } else if (tag === 'code') {
          const t = $n.text().trim();
          if (t) out += `\`${t}\``;
        } else if (tag === 'a') {
          const href = $n.attr('href') || '';
          const t = inlineText($n).trim();
          if (t && href && !href.startsWith('javascript:')) {
            const abs = href.startsWith('http') ? href : `${BASE_URL}${href.startsWith('/') ? '' : '/'}${href}`;
            out += `[${t}](${abs})`;
          } else {
            out += t;
          }
        } else if (tag === 'img') {
          const id = registerImage($n.attr('src'), $n.attr('alt'));
          if (id) out += `\n\n{{IMG:${id}}}\n\n`;
        } else {
          out += inlineText($n);
        }
      }
    });
    return out;
  }

  const blocks = [];

  function walkBlock($container) {
    $container.children().each((_, node) => {
      if (node.type !== 'tag') return;
      const tag = node.name.toLowerCase();
      const $n = $(node);

      if (/^h[1-6]$/.test(tag)) {
        const level = Math.min(6, Math.max(2, Number(tag[1])));
        const t = inlineText($n).trim();
        if (t) blocks.push(`${'#'.repeat(level)} ${t}`);
      } else if (tag === 'p') {
        const t = inlineText($n).trim();
        if (t) blocks.push(t);
      } else if (tag === 'ul' || tag === 'ol') {
        const lines = [];
        $n.children('li').each((idx, li) => {
          const prefix = tag === 'ol' ? `${idx + 1}. ` : '- ';
          const t = inlineText($(li)).trim();
          if (t) lines.push(`${prefix}${t}`);
        });
        if (lines.length) blocks.push(lines.join('\n'));
      } else if (tag === 'blockquote') {
        const t = inlineText($n).trim();
        if (t) blocks.push(t.split('\n').map((l) => `> ${l}`).join('\n'));
      } else if (tag === 'pre') {
        const code = $n.text().trim();
        if (code) blocks.push(`\`\`\`\n${code}\n\`\`\``);
      } else if (tag === 'figure') {
        const $img = $n.find('img').first();
        if ($img.length) {
          const id = registerImage($img.attr('src'), $img.attr('alt'));
          const cap = $n.find('figcaption').text().trim();
          if (id) {
            blocks.push(cap ? `{{IMG:${id}}}\n*${cap}*` : `{{IMG:${id}}}`);
          }
        }
      } else if (tag === 'img') {
        const id = registerImage($n.attr('src'), $n.attr('alt'));
        if (id) blocks.push(`{{IMG:${id}}}`);
      } else if (tag === 'table') {
        const rows = [];
        $n.find('tr').each((rIdx, tr) => {
          const cells = [];
          $(tr).find('th, td').each((__, cell) => {
            cells.push(inlineText($(cell)).trim().replace(/\|/g, '\\|'));
          });
          if (cells.length) {
            rows.push(`| ${cells.join(' | ')} |`);
            if (rIdx === 0) {
              rows.push(`| ${cells.map(() => '---').join(' | ')} |`);
            }
          }
        });
        if (rows.length) blocks.push(rows.join('\n'));
      } else if (tag === 'div' || tag === 'section' || tag === 'article') {
        walkBlock($n);
      }
    });
  }

  walkBlock($root);
  const markdown = blocks.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
  return { markdown, images };
}

/**
 * Fetch and parse a single blog article page.
 */
export async function fetchBlogArticle(postMeta) {
  const html = await fetchHtml(postMeta.url);
  const $ = cheerio.load(html);

  const title =
    $('h1').first().text().trim() ||
    $('meta[property="og:title"]').attr('content')?.trim() ||
    postMeta.title;

  const description =
    $('meta[property="og:description"]').attr('content')?.trim() ||
    $('meta[name="description"]').attr('content')?.trim() ||
    '';

  const heroImage =
    $('meta[property="og:image"]').attr('content')?.trim() ||
    postMeta.thumbnail ||
    null;

  // Locate main body container
  let $body = $('.blog-richtext.w-richtext').first();
  if (!$body.length) $body = $('.w-richtext').first();
  if (!$body.length) $body = $('article').first();
  if (!$body.length) {
    throw new Error(`Could not locate article body container for ${postMeta.url}`);
  }

  // Remove script/style/iframe clutter inside body
  $body.find('script, style, noscript').remove();

  const { markdown, images } = extractMarkdownAndImages($, $body);

  // Include hero image as img_hero if present and not already in body
  const allImages = [];
  if (heroImage && !images.some((i) => i.url === heroImage)) {
    allImages.push({ id: 'hero', url: heroImage, alt: title, isHero: true });
  }
  allImages.push(...images);

  // Fallback date extraction from header area if missing
  let publishedAt = postMeta.publishedAt;
  if (!publishedAt) {
    const headerText = $('h1').first().parent().parent().text();
    publishedAt = parseEnglishDate(headerText) || new Date().toISOString().slice(0, 10);
  }

  return {
    slug: postMeta.slug,
    url: postMeta.url,
    titleEn: title,
    descriptionEn: description,
    publishedAt,
    categories: postMeta.categories || [],
    markdownEn: markdown,
    images: allImages,
  };
}
