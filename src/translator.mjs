import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GLOSSARY_PATH = path.resolve(__dirname, '../config/glossary.json');

let cachedGlossary = null;
async function loadGlossary() {
  if (!cachedGlossary) {
    const raw = await fs.readFile(GLOSSARY_PATH, 'utf-8');
    cachedGlossary = JSON.parse(raw);
  }
  return cachedGlossary;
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
  const glossary = await loadGlossary();

  const systemPrompt = `あなたは Glean Japan のシニア Solutions Engineer 兼 プロダクトマーケティング担当です。
Glean 公式ブログ記事（英語）を読み、日本法人 GTM チーム（AE / SE / BDR / CSM / Partner）向けの日本語版ページデータを JSON で生成します。

【厳守ルール】
1. 全文訳（body_ja_markdown）は省略・要約を一切せず、原文のすべての段落・見出し・箇条書き・表・引用・リンクを自然で読みやすい日本語に完全翻訳すること。
2. 本文中にある画像プレースホルダー（例: \`{{IMG:img_1}}\`）は、表記を1文字も変えず、原文と同じ位置にすべて残すこと。
3. 以下の製品名・固有名詞は英語表記を維持すること: ${glossary.keep_english.join(', ')}
4. 以下の用語は推奨訳を優先すること: ${JSON.stringify(glossary.preferred_translations)}
5. GTM解説は技術仕様の羅列ではなく、日本企業（エンタープライズ）の意思決定者に刺さる「ビジネス価値（ROI・コスト削減・リスク軽減・導入スピード）」と「競合（Copilot / ChatGPT Enterprise / Claude単体等）との差別化」を重視して書くこと。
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
  "summary_one_liner": "一覧カード用の1〜2文の日本語概要（120文字以内）",
  "tags_ja": ["記事に関連する日本語タグを3〜5個（例: AIエージェント, ガバナンス, ROI, 製品アップデート）"],
  "gtm_brief": {
    "executive_summary": [
      "GTMメンバーが30秒で把握できる要約ポイント1",
      "要約ポイント2",
      "要約ポイント3"
    ],
    "key_points": [
      {
        "heading": "重要ポイントの見出し",
        "detail": "なぜこれが重要か（ビジネス価値・市場背景・競合差別化の観点で解説）"
      }
    ],
    "deal_applications": {
      "target_personas": ["刺さる顧客ペルソナ（例: CIO / 情シス責任者, DX推進部長, 営業企画）"],
      "sales_angles": [
        {
          "scenario": "どんな商談フェーズ・課題を持つ顧客に使えるか",
          "talk_track": "商談やデモでそのまま使える具体的な切り口・トーク例"
        }
      ],
      "customer_share_message": "顧客に記事やアップデートを案内する際にそのままメール・Slackに貼れる日本語ショートメッセージ（200〜300文字）",
      "watchouts_and_objections": [
        "日本企業から出やすい質問・懸念と、その切り返しポイント"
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
