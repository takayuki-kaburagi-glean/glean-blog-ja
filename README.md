# Glean ブログ日本語版 自動更新パイプライン (`glean-blog-ja`)

`https://www.glean.com/blog` の記事を日次で自動取得し、以下3項目を自動生成して **`glean-labs.dev` の固定URL** から閲覧できる仕組みです。

1. **日本語全文訳**（Claude API）
2. **スクショ・図解画像の日本語化**（Gemini Vision 判定 + Gemini 画像編集API / SVG直接置換、UI上で原文との切替トグル付き）
3. **GTMメンバー向け要約・重要ポイント解説・案件活用提案**（Claude API）

## アーキテクチャ

- **`glean-labs.dev`（初回1回のみ手動アップロード）**: `dist/index.html`（SPA ビューアシェル）。パスワード保護付き固定URLで共有。
- **GitHub Actions（日次 cron + 初回2ヶ月一括）**: 新着記事を差分検知 → Claude で翻訳＆GTM解説 → Gemini で画像日本語化 → **AES-256-GCM 暗号化** して `docs/` へ自動コミット＆GitHub Pages 配信。
- **ブラウザ側復号**: `glean-labs.dev` の `index.html` が閲覧時に最新データを fetch・復号して表示するため、日々の更新で `glean-labs.dev` への再アップロードは不要です。

---

## セットアップ手順

### 1. 依存インストール & 暗号化キー生成
```bash
npm install
npm run keygen
```
出力された 32 バイトの Base64 文字列を `BLOG_ENCRYPTION_KEY` として控えます。

### 2. GitHub リポジトリ & GitHub Pages 設定
1. GitHub にリポジトリを作成して push。
2. **Settings → Pages**: Source を `Deploy from a branch`、Branch を `main` / `/docs` に設定。
   - 公開URL（`DATA_BASE_URL`）例: `https://<owner>.github.io/glean-blog-ja`
3. **Settings → Secrets and variables → Actions** に以下を登録:
   - Secrets:
     - `ANTHROPIC_API_KEY`
     - `GEMINI_API_KEY`
     - `BLOG_ENCRYPTION_KEY`
     - `SLACK_WEBHOOK_URL`（任意）
   - Variables（任意）:
     - `VIEWER_PUBLIC_URL`（例: `https://www.glean-labs.dev/hosted/glean-blog-jp`）

### 3. 初回2ヶ月分の一括実行
GitHub の **Actions → Sync Glean Blog (JA) → Run workflow** で `days` に `60` を指定して実行します（ローカルから `.env` を設定して `npm run sync:backfill` でも実行可能）。

### 4. `glean-labs.dev` へのビューア初回アップロード（1回のみ）
`.env` に `DATA_BASE_URL` と `BLOG_ENCRYPTION_KEY` を設定してビルドします。
```bash
npm run build:viewer
```
生成された `dist/index.html` を `https://glean-labs.dev/upload` にアップロード（フォルダ名例: `glean-blog-jp`、ID/PW を設定）すれば完了です。以降は毎朝 JST 08:00 に自動更新されます。
