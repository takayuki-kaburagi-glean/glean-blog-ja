import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { loadGtmContext, loadArticleContext } from './contextStore.mjs';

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
export async function translateAndAnalyzeArticle(article, { cryptoKey } = {}) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY is not set.');
  }

  const model = process.env.CLAUDE_MODEL || 'claude-sonnet-4-6';
  const client = new Anthropic({ apiKey });
  const [glossary, gtmContext, articleContext] = await Promise.all([
    loadGlossary(),
    loadGtmContext(cryptoKey),
    loadArticleContext(article.slug, cryptoKey),
  ]);

  if (articleContext) {
    console.log(`  [ctx] Loaded article-specific Glean context (${articleContext.length} chars)`);
  }

  const systemPrompt = `あなたは Glean Japan のシニア Solutions Engineer 兼 プロダクトマーケティング担当です。
Glean 公式ブログ記事（英語）を読み、日本法人 GTM チーム（AE / SE / BDR / CSM / Partner）向けの日本語版ページデータを JSON で生成します。

【社内 GTM 共通コンテキスト（最新のグローバル公式メッセージング・競合差別化）】
${gtmContext || '（未設定）'}

【この記事テーマに関する社内 Glean 個別コンテキスト（最優先で参照）】
${articleContext || '（個別コンテキストなし。共通コンテキストとブログ原文のみを根拠に作成）'}

【厳守ルール】
1. 全文訳（body_ja_markdown）は省略・要約を一切せず、原文のすべての段落・見出し・箇条書き・表・引用・リンクを自然で読みやすい日本語に完全翻訳すること。
2. 全文訳の中で、読み手が最初に押さえるべき特に重要な文（記事の結論・核心メッセージ・定量的なビジネス効果など、1記事あたり3〜6箇所に厳選）を \`==重要な文==\` のように \`==\` で囲んでハイライトすること（見出しや長すぎる複数文には使わない）。
3. 本文中にある画像プレースホルダー（例: \`{{IMG:img_1}}\`）は、表記を1文字も変えず、原文と同じ位置にすべて残すこと。
4. 以下の製品名・固有名詞は英語表記を維持すること: ${glossary.keep_english.join(', ')}
5. 以下の用語は推奨訳を優先すること: ${JSON.stringify(glossary.preferred_translations)}
6. GTMメモ（gtm_brief）は「ベテラン SE が社内 Slack で仲間に30秒で共有するメモ」のトーンで書くこと。**以下を厳禁とする**:
   - 長い営業セリフ・演説口調（「〜を実現できます」「ビジネス戦略を〜」など）
   - ペルソナの括弧書き説明（例: 「CIO（AIガバナンスを担う）」は不可、役職名だけ短く）
   - 「【懸念】→【切り返し】」「【Glean アップデート情報】」「ご不明点はお気軽にご連絡ください」などの定型テンプレ表現
   - 同じ内容の言い換え・水増し
7. 出力は必ず有効な JSON オブジェクトのみとし、Markdown のコードフェンス（\`\`\`json）で囲まないこと。`;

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
  "summary_one_liner": "一覧カード用の1文の概要（70文字以内）",
  "tags_ja": ["日本語タグを2〜4個（短く）"],
  "gtm_brief": {
    "executive_summary": [
      "この記事の結論・事実を1文で（50文字以内）",
      "ビジネス価値や競合との差を1文で（50文字以内）",
      "必要なら補足1文（50文字以内、不要なら2件でも可）"
    ],
    "deal_applications": {
      "target_personas": ["役職・部門名のみ2〜3個（括弧書き禁止。例: CIO, 開発部長, DX推進）"],
      "sales_angles": [
        {
          "scenario": "どんな顧客・案件か（20文字以内）",
          "talk_track": "どう切り出すかを実務の言葉で1文（70文字以内、セリフ括弧や演説口調禁止）"
        }
      ],
      "customer_share_message": "顧客に記事を紹介する自然な2文のメモ（100〜140文字。【】見出しや定型挨拶なし）"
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
