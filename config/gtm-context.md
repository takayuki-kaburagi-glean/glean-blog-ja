# Glean Global GTM Context (Auto-synced from Glean internal sources)

Last updated: 2026-12-15

## 1. Core Positioning & Business Value
- **One-liner**: "From knowledge to action. One platform for Enterprise AI." — 社内知識（Enterprise Context）を基盤に、Search / Assistant / Agents / AI Gateway / Protect / Transform を1つのガバナンスの下で提供する水平型プラットフォーム。
- **Business Value Focus**: 技術仕様の羅列ではなく、ROI（生産性向上・トークンコスト最適化）・導入スピード（ターンキー接続）・リスク軽減（権限厳守・プロンプトインジェクション対策・データレジデンシー）で語る。

## 2. Proven Differentiators ("Kill-Shots")
1. **Enterprise Context & Knowledge Graph**: 60以上のシグナル（活動・関係性・鮮度・部署文脈）で人物・コンテンツ・関係性を構造化し、社内固有の略語・専門用語も自動解釈。単なるベクトル検索を超える精度。
2. **Real-Time Permission-Aware RAG**: ソースシステムの複雑な権限（ネストグループ・時間制限等）をリアルタイムに反映し、最小権限の原則を自動強制。
3. **Connector Breadth (275+ Turnkey Connectors)**: M365・Google Workspace・Slack・Salesforce・Jira・Confluence・Databricks 等へターンキー接続。特定ベンダーのエコシステムに閉じない。
4. **Multi-Model Hub & Token Cost Control**: 35以上の最新モデル（GPT-5.x / Claude Sonnet 4.6 / Gemini / Grok 等）への即時対応と、Auto Routing・利用上限（Usage Controls）によるトークンコスト最適化。
5. **Glean AI Gateway & Glean Protect**: Glean 内外の AI フロントドア・コーディング支援・MCP ツール呼び出しを単一のコントロールプレーンで統制（予算管理・プロンプトインジェクション検知・エージェント安全性評価）。
6. **Deployment Flexibility**: SaaS または顧客管理 VPC（AWS / GCP）対応でデータレジデンシーとセキュリティ要件を満たす。

## 3. Competitive Quick-Reference (Global Messaging)
- **vs. Microsoft 365 Copilot**:
  - Copilot は Teams / Outlook など M365 内で強みがある一方、M365 外（Salesforce / Jira / Confluence / Slack 等）の接続性・リアルタイム権限反映・運用負荷に課題。
  - **勝ち筋**: 「全社重要ナレッジのうち M365 外にある比率」を問いかけ、M365 を含む 275+ アプリ横断のコンテキスト基盤（Copilot との共存・補完も可）として提案。
- **vs. ChatGPT Enterprise**:
  - OpenAI モデル固定・SaaS 限定・外部システムとのリアルタイム同期と権限監査に制約。
  - **勝ち筋**: マルチモデルによる将来対応、VPC 選択肢、リアルタイム権限同期。既存導入企業には「ChatGPT にも活きるエンタープライズ・コンテキスト層」として補完提案。
- **vs. Claude 単体 / Claude Cowork**:
  - 個人ファイルや単発タスク実行に強いが、組織横断の共有メモリ・権限認識型コンテキスト・全社ガバナンスが不足。
  - **勝ち筋**: 全社共有の Enterprise Context ＋ AI Gateway による統制とコスト管理。

## 4. Reference Global Customers (Examples)
- **全社導入・生産性**: Booking.com（初の全社AI基盤）、Webflow（月300時間以上削減）、Canva、Expedia
- **大企業・競合置換**: General Motors（マルチLLM・リスク低減・広範なコネクタで選定）、Western Digital、Infoblox（Copilot で M365 外連携に苦戦後 Glean を採用）、Citi
