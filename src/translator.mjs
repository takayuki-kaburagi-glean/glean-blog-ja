import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GLOSSARY_PATH = path.resolve(__dirname, '../config/glossary.json');
const GTM_CONTEXT_PATH = path.resolve(__dirname, '../config/gtm-context.md');

let cachedGlossary = null;
let cachedGtmContext = null;

async function loadGlossary() {
  if (!cachedGlossary) {
    const raw = await fs.readFile(GLOSSARY_PATH, 'utf-8');
    cachedGlossary = JSON.parse(raw);
  }
  return cachedGlossary;
}

async function loadGtmContext() {
  if (cachedGtmContext === null) {
    try {
      cachedGtmContext = await fs.readFile(GTM_CONTEXT_PATH, 'utf-8');
    } catch {
      cachedGtmContext = '';
    }
  }
  return cachedGtmContext;
}

/**
 * Translate the full blog article to Japanese and generate GTM commentary & deal-usage proposals
 * using Claude API.
 */
export async function translateAndAnalyzeArticle(article) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY is not set.');
  }

  const model = process.env.CLAUDE_MODEL || 'claude-sonnet-4-6';
  const client = new Anthropic({ apiKey });
  const [glossary, gtmContext] = await Promise.all([loadGlossary(), loadGtmContext()]);

  const systemPrompt = `あなたは Glean Japan のシニア Solutions Engineer 兼 プロダクトマーケティング担当です。
Glean 公式ブログ記事（英語）を読み、日本法人 GTM チーム（AE / SE / BDR / CSM / Partner）向けの日本語版ページデータを JSON で生成します。

【社内 GTM コンテキスト（最新のグローバル公式メッセージング・競合差別化）】
${gtmContext || '（未設定）'}

【厳守ルール】
1. 全文訳（body_ja_markdown）は省略・要約を一切せず、原文のすべての段落・見出し・箇条書き・表・引用・リンクを自然で読みやすい日本語に完全翻訳すること。
2. 本文中にある画像プレースホルダー（例: \`{{IMG:img_1}}\`）は、表記を1文字も変えず、原文と同じ位置にすべて残すこと。
3. 以下の製品名・固有名詞は英語表記を維持すること: ${glossary.keep_english.join(', ')}
4. 以下の用語は推奨訳を優先すること: ${JSON.stringify(glossary.preferred_translations)}
5. GTM解説は上記の「社内 GTM コンテキスト」に沿ったグローバル基準のビジネス価値（ROI・コスト削減・リスク軽減・競合差別化）で書くこと。**読み手の負荷を下げるため、各項目は必ず短く1〜2文以内で簡潔に書くこと（冗長な前置き・重複禁止）。**
6. 出力は必ず有効な JSON オブジェクトのみとし、Markdown のコードフェンス（\`\`\`json）で囲まないこと。`;

  const userPrompt = `以下の Glean 公式ブログ記事を翻訳・分析し、指定の JSON スキーマで出力してください。

【メタ情報】
- URL: ${article.url}
- 公開日: ${article.publishedAt}
- 原題: ${article.titleEn}
- 概要: ${article.descriptionEn}
- カテゴリ: ${article.categories.join(', ') || 'なし'}

【原文 Markdown】
${article.markdownEn}

【出力 JSON スキーマ】
{
  "title_ja": "自然で分かりやすい日本語タイトル",
  "summary_one_liner": "一覧カード用の1文の日本語概要（90文字以内）",
  "tags_ja": ["記事に関連する日本語タグを3〜4個"],
  "gtm_brief": {
    "executive_summary": [
      "結論ベースで1文（60文字以内）の要点1",
      "要点2（60文字以内）",
      "要点3（60文字以内）"
    ],
    "key_points": [
      {
        "heading": "短い見出し（20文字以内）",
        "detail": "ビジネス価値や競合差別化を1〜2文で簡潔に（100文字以内）"
      }
    ],
    "deal_applications": {
      "target_personas": ["刺さる顧客ペルソナを2〜3個（短く）"],
      "sales_angles": [
        {
          "scenario": "対象フェーズ・課題（25文字以内）",
          "talk_track": "商談でそのまま使える1〜2文の切り口（110文字以内）"
        }
      ],
      "customer_share_message": "顧客へメール・Slackでそのまま送れる日本語ショートメッセージ（150〜220文字）",
      "watchouts_and_objections": [
        "よくある懸念と切り返しを1文で（100文字以内、最大2件）"
      ]
    }
  },
  "body_ja_markdown": "原文の完全な日本語全文訳（Markdown形式、{{IMG:...}} プレースホルダーをすべて保持）"
}`;

  const response = await client.messages.create({
    model,
    max_tokens: 16000,
    temperature: 0.2,
    system: systemPrompt,
    messages: [{ role: 'user', content: userPrompt }],
  });

  const rawText = response.content
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('\n')
    .trim();

  // Strip accidental code fences if any
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    throw new Error(`Failed to parse Claude JSON for ${article.slug}: ${err.message}\nRaw head: ${cleaned.slice(0, 300)}`);
  }

  return parsed;
}
