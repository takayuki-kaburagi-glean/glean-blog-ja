import crypto from 'node:crypto';
import sharp from 'sharp';
import { GoogleGenAI } from '@google/genai';

const USER_AGENT = 'Mozilla/5.0 (compatible; GleanBlogJaSync/1.0)';

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not set.');
  }
  return new GoogleGenAI({ apiKey });
}

async function downloadImage(url) {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} downloading image ${url}`);
  }
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const buffer = Buffer.from(await res.arrayBuffer());
  return { buffer, contentType };
}

/**
 * Ask Gemini Vision whether the image contains meaningful English text (diagrams, UI screenshots, charts)
 * that should be translated to Japanese. Photos / pure decorative graphics / logos are skipped.
 */
async function detectTranslatableText(ai, pngBuffer) {
  const visionModel = process.env.GEMINI_VISION_MODEL || 'gemini-2.5-flash';
  const res = await ai.models.generateContent({
    model: visionModel,
    contents: [
      {
        role: 'user',
        parts: [
          {
            inlineData: {
              mimeType: 'image/png',
              data: pngBuffer.toString('base64'),
            },
          },
          {
            text: `この画像を分析し、日本語化すべき英語テキスト（図解のラベル、グラフの軸や凡例、製品UIのスクリーンショット内の説明文・見出し等）が含まれているか判定してください。
人物写真、抽象イラスト、企業ロゴのみの場合は false にしてください。
必ず次のJSONのみを返してください: {"has_translatable_text": true/false, "image_type": "diagram|screenshot|chart|photo|logo|other", "reason": "短い理由"}`,
          },
        ],
      },
    ],
  });

  const text = (res.text || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(text);
  } catch {
    return { has_translatable_text: false, image_type: 'other', reason: 'parse_fallback' };
  }
}

/**
 * Localize a raster PNG image into Japanese using Gemini image editing model.
 */
async function localizeRasterImage(ai, pngBuffer) {
  const imageModel = process.env.GEMINI_IMAGE_MODEL || 'gemini-2.5-flash-image';

  const prompt = `この画像内の英語テキスト（見出し、図解ラベル、グラフの軸・凡例、UI内の説明文・ボタンなど）を、自然で簡潔なビジネス日本語に翻訳して画像を再生成してください。

厳守事項:
- 元のレイアウト、配色、背景、アイコン、グラフの数値・形状、人物・写真要素は一切変えずに忠実に維持する。
- ブランド名や固有名詞（Glean, Work AI, Slack, Salesforce, Jira, Google Drive, MCP, API, SSO 等）は英語表記のまま維持する。
- 日本語フォントはクリーンなゴシック体（サンセリフ）で、文字が枠からはみ出したり重なったりしないようにバランス良く配置する。
- 誤字や文字化けがないように鮮明に描画する。`;

  const res = await ai.models.generateContent({
    model: imageModel,
    contents: [
      {
        role: 'user',
        parts: [
          {
            inlineData: {
              mimeType: 'image/png',
              data: pngBuffer.toString('base64'),
            },
          },
          { text: prompt },
        ],
      },
    ],
    config: {
      responseModalities: ['IMAGE', 'TEXT'],
    },
  });

  const parts = res.candidates?.[0]?.content?.parts || [];
  for (const part of parts) {
    if (part.inlineData?.data) {
      return Buffer.from(part.inlineData.data, 'base64');
    }
  }
  throw new Error('Gemini image model returned no image data.');
}

/**
 * Localize an SVG by translating <text>/<tspan> nodes via Gemini text model.
 */
async function localizeSvg(ai, svgString) {
  const textMatches = [...svgString.matchAll(/<(text|tspan)([^>]*)>([^<]+)<\/\1>/g)];
  const strings = textMatches
    .map((m) => m[3].trim())
    .filter((s) => s.length > 1 && /[A-Za-z]{2,}/.test(s));

  if (strings.length === 0) {
    return { localized: false, svg: svgString };
  }

  const visionModel = process.env.GEMINI_VISION_MODEL || 'gemini-2.5-flash';
  const res = await ai.models.generateContent({
    model: visionModel,
    contents: `以下のSVG内英語テキスト配列を簡潔な日本語に翻訳し、同じ順序のJSON配列のみで返してください。固有名詞（Glean等）は英語のままにしてください。\n${JSON.stringify(strings)}`,
  });

  const raw = (res.text || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const translated = JSON.parse(raw);
  if (!Array.isArray(translated) || translated.length !== strings.length) {
    return { localized: false, svg: svgString };
  }

  let out = svgString;
  strings.forEach((orig, idx) => {
    const ja = String(translated[idx] || orig)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    out = out.replace(`>${orig}<`, `>${ja}<`);
  });

  return { localized: true, svg: out };
}

/**
 * Process all images of an article:
 * - Downloads original image
 * - Detects whether it has translatable English text
 * - Generates Japanese version via Gemini if needed
 * - Returns optimized buffers (WebP for raster, SVG for vector) for both JA and EN
 */
export async function processArticleImages(article, { skipLocalization = false } = {}) {
  const effectiveSkip = skipLocalization || !process.env.GEMINI_API_KEY;
  if (!skipLocalization && !process.env.GEMINI_API_KEY) {
    console.log('  [img] GEMINI_API_KEY is not set; skipping image localization (using original images).');
  }
  const ai = effectiveSkip ? null : getGeminiClient();
  const results = [];

  for (const img of article.images) {
    const hash = crypto.createHash('sha1').update(img.url).digest('hex').slice(0, 12);
    try {
      const { buffer, contentType } = await downloadImage(img.url);
      const isSvg = contentType.includes('svg') || img.url.toLowerCase().endsWith('.svg');

      if (isSvg) {
        const svgStr = buffer.toString('utf-8');
        let jaBuffer = buffer;
        let localized = false;

        if (!effectiveSkip) {
          try {
            const res = await localizeSvg(ai, svgStr);
            if (res.localized) {
              jaBuffer = Buffer.from(res.svg, 'utf-8');
              localized = true;
            }
          } catch (err) {
            console.warn(`  [img:${img.id}] SVG localization failed, fallback to EN: ${err.message}`);
          }
        }

        results.push({
          id: img.id,
          isHero: Boolean(img.isHero),
          alt: img.alt,
          sourceUrl: img.url,
          mimeType: 'image/svg+xml',
          localized,
          jaFile: `${article.slug}_${img.id}_${hash}_ja.svg.enc`,
          enFile: `${article.slug}_${img.id}_${hash}_en.svg.enc`,
          jaBuffer,
          enBuffer: buffer,
        });
        continue;
      }

      // Normalize raster image to PNG (max width 1600px) for Gemini & WebP for delivery
      const pngBuffer = await sharp(buffer)
        .resize({ width: 1600, withoutEnlargement: true })
        .png()
        .toBuffer();

      const enWebp = await sharp(pngBuffer).webp({ quality: 84 }).toBuffer();

      let jaWebp = enWebp;
      let localized = false;

      if (!effectiveSkip) {
        try {
          const check = await detectTranslatableText(ai, pngBuffer);
          if (check.has_translatable_text) {
            console.log(`  [img:${img.id}] Localizing (${check.image_type}): ${check.reason}`);
            const editedBuf = await localizeRasterImage(ai, pngBuffer);
            jaWebp = await sharp(editedBuf)
              .resize({ width: 1600, withoutEnlargement: true })
              .webp({ quality: 85 })
              .toBuffer();
            localized = true;
          } else {
            console.log(`  [img:${img.id}] Skipped localization (${check.image_type})`);
          }
        } catch (err) {
          console.warn(`  [img:${img.id}] Image localization failed, fallback to EN: ${err.message}`);
        }
      }

      results.push({
        id: img.id,
        isHero: Boolean(img.isHero),
        alt: img.alt,
        sourceUrl: img.url,
        mimeType: 'image/webp',
        localized,
        jaFile: `${article.slug}_${img.id}_${hash}_ja.webp.enc`,
        enFile: localized ? `${article.slug}_${img.id}_${hash}_en.webp.enc` : `${article.slug}_${img.id}_${hash}_ja.webp.enc`,
        jaBuffer: jaWebp,
        enBuffer: localized ? enWebp : null,
      });
    } catch (err) {
      console.warn(`  [img:${img.id}] Download failed (${img.url}): ${err.message}`);
    }
  }

  return results;
}
