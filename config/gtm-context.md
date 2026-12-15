# Glean グローバル GTM コンテキスト（グローバル公開一次資料で確認）

Last updated: 2026-12-15

## 1. グローバル・ポジショニングと提供価値
- **公式の表現**: “Trusted context and intelligence layer for enterprise AI.” Glean は企業の知識・業務・人・システムをつなぎ、根拠のある回答から実務の実行までを支える。特定モデルや単一の AI フロントドアに閉じないオープンな基盤として訴求する。
- **価値の伝え方**: 部門や業務をまたいで社内知識を活用し、回答やタスク完了を速めること、権限に沿ったコンテキストとガバナンスのもとで AI を展開できることを中心に説明する。ROI は一般化せず、顧客事例で裏づける。

## 2. 製品メッセージと提供状況
- **Enterprise Context / Enterprise Graph**: 社内アプリを接続し、人・コンテンツ・関係性・活動をマッピングする。Glean の公開製品ページでは **275+ connectors** と Enterprise Graph の **1,000+ signals** を掲示。検索・Assistant・Agents の基盤となり、MCP 経由で他の AI フロントドアにもコンテキストを提供する。
- **Glean Agents**: 自然言語でエージェントを作成・利用・管理し、システムをまたぐ業務を自動化する。Enterprise Context に基づき、権限と回答の参照可能性を保つ。
- **Glean Intelligence / Model Hub**: Enterprise Context と連携してモデル選択と利用管理を提供する。2026年12月の公開メッセージでは Model Hub に **40+ models** と記載。
- **Auto Routing**: タスクに応じてモデルを選び、品質・性能・トークン利用のバランスを取る。最新の公開提供状況では **Beta**。
- **AI usage controls**: モデルへのアクセスと組織全体の利用を管理する。最新の公開提供状況では **GA**。
- **Glean AI Gateway**: 利用可能なモデル・ツール・MCP、ルーティング、関連するセキュリティ／ガバナンス方針を統制する。最新の公開提供状況では **Beta**。MCP ホストに統制された企業コンテキストを届ける **MCP Gateway** とは区別する。
- **Glean Protect**: プラットフォーム全体のガバナンス、権限、可観測性、監査を統合する。
- **提供状況の注意**: 最新の公開告知では Glean Intelligence と AI usage controls は GA、Auto Routing・AI Gateway・Independent Agents は Beta。Beta／Coming soon を GA として紹介せず、顧客向けに約束する前に最新の提供状況を確認する。

## 3. 競合ポジショニング
- **共通の差別化軸**: 特定のモデルやチャット UI が常に優れていると主張するのではなく、企業コンテキストの深さと広さ、権限に沿ったグラウンディング、システム横断の業務、オープンなコンテキスト層を訴求する。Glean の公開メッセージでは、MCP を通じ Copilot、Claude Code、Gemini、Cursor などへ統制されたコンテキストを届ける。
- **Microsoft 365 Copilot**: Microsoft の業務環境における Copilot の強みを認める。Glean は複数の企業システムにまたがるコンテキストを補い、MCP 経由で Copilot 内にも提供できるため、置き換えに限定せず併用・補完として提案する。「Copilot は Microsoft 以外に接続できない」といった包括的な断定は避け、個別のコネクタ・権限・業務要件を現行機能に照らして確認する。
- **ChatGPT Enterprise / Claude**: これらを単一モデル固定、または企業向け連携が不足していると断定しない。従業員が選ぶ AI フロントドアで共有できる企業コンテキスト／ガバナンス層として Glean を説明し、比較時は製品プランと構成を特定する。
- **公開検索評価（条件を明記）**: Glean の2026年評価では、人間の評価者が優劣をつけたケースに限ると、Glean の回答が ChatGPT Business の company knowledge 構成より **1.9倍**、Claude Teams の enterprise search 構成より **1.6倍**多く正解として選ばれたと報告。比較対象・接続コネクタ・構成は異なるため、ChatGPT Enterprise／Claude Enterprise のプラン同士を同条件で比較した結果ではない。Glean 自身の評価であることと設定条件を併記する。

## 4. 公開導入事例
- **Booking.com**: Glean は同社で初めて全社導入された AI プラットフォーム。パートナー向けプロモーション動画の制作期間を **8週間から2週間**に短縮し、月間制作数を **2本から5本**に増やした。
- **Zapier**: 公開事例では全社利用率 **83%**、IT チケットの **98%**に Glean による回答、顧客ブリーフ作成時間 **89%削減**を報告。
- **Huntress**: 公開事例では **1,400+ agents**、従業員の **95%**が Glean を利用、検索時間を従業員1人あたり週 **1.5時間以上**削減と報告。
- これらは各社固有の報告値であり、一般的な成果や保証値として扱わない。

## 5. グローバル公開一次資料
- [The intelligence era is here: Efficient, governed, and proactive AI powered by enterprise context](https://www.glean.com/blog/intelligent-secure-proactive-ai)
- [Enterprise context for AI](https://www.glean.com/platform/enterprise-context)
- [Glean MCP Gateway: The context AI needs to get to work](https://www.glean.com/blog/introducing-glean-mcp-gateway)
- [Not all enterprise context is created equal: Glean results are preferred ~2× more than ChatGPT and 1.6× more than Claude](https://www.glean.com/blog/enterprise-search-evaluation-2026)
- [Booking.com customer story](https://www.glean.com/resources/customer-stories/booking-com)
- [Zapier customer story](https://www.glean.com/resources/customer-stories/zapier)
- [Huntress customer story](https://www.glean.com/resources/customer-stories/huntress)
