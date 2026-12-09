# CLAUDE.md

このファイルはClaude Codeが毎回読む作業ルール。短く保つ（200行以内）。設計の詳細は docs/ にあり、必要なときだけ読む。

## プロジェクト

- ブラウザで遊べる、小規模な3DのMMORPG（異世界ファンタジー）
- PC（キーボード＋マウス）とスマホ（横画面・タッチ）の両方に対応する
- 今の段階：第10段階（名前の付け直し・作れるものを増やす・装備の強化）。進め方は docs/iota-plan.md に従う（第9段階までは完了）

## 開発環境

- 開発者はスマホだけで開発している。Claude Code はクラウドのセッションで動いている
- 開発者は画面を直接見られない。動作の確認は GitHub Pages の公開URLで行う
- 見た目を変えたときは、可能ならヘッドレスブラウザ（Playwright など）でスクリーンショットを撮って自分で確かめる
- 開発者への説明は、スマホで読みやすいように短くする。図は罫線で描かず箇条書きにし、表は3列まで

## 技術構成

- 言語：TypeScript（strict）
- 3D描画：Babylon.js
- サーバー：Cloudflare Workers ＋ Durable Objects（WebSocket）。1つの部屋＝1つの Durable Object
- 公開：client は GitHub Pages、server は Cloudflare（どちらも main への push で GitHub Actions から自動公開）
- ビルド：Vite（client）
- パッケージ管理：npm workspaces（client / server / shared）

## フォルダ構成

- client/：描画・操作・UI（Babylon.js ＋ Vite）
- server/：部屋の管理、位置の同期、当たり判定（Cloudflare Workers ＋ Durable Objects）
- shared/：client と server の両方で使う型・定数・データ
- docs/：設計資料（docs/README.md が目次）
- assets/：地形の高さデータなど
- tools/：資料やデータを作るためのスクリプト（ゲーム本体には含めない）

## コマンド

- `npm install`：依存関係を入れる（Node.js 22 以上）
- `npm run dev`：client（http://localhost:5173）と server（wrangler dev。ws://localhost:2567/ws）を同時に起動
- `npm run build`：server → client の順にビルド（server は wrangler で公開用の bundle を作って確かめるだけ。client は client/dist に出力）
- `npm run typecheck`：3つのワークスペースすべてを型チェック
- `npm test`：テスト（vitest。shared と server。server は wrangler で Worker をローカルに起動し、2人分の WebSocket 接続をまねて同期を確かめる）
- `npm run deploy -w server`：server を Cloudflare に手で公開する（ふだんは GitHub Actions が行う。要 CLOUDFLARE_API_TOKEN）
- 1つだけ動かすとき：`npm run dev -w server` のように `-w` を付ける
- shared はビルドせず、client・server・テストのどれも TypeScript のまま読み込む
- client の接続先：`?server=` → ビルド時の `VITE_SERVER_URL`（公開時は Actions が server の URL を入れる）→ 開発中は同じ端末の server。どれもなければ1人で動く（公開手順は docs/deploy.md）

## コードのルール

- 型は shared/ に置き、client と server で同じ定義を使う
- 当たり判定・ダメージ・アイテムの入手はサーバーで決める。client は見た目と入力だけを担当する
- 攻撃の演出は client ですぐ表示し、結果はサーバーから受け取る
- 1ファイルは長くしすぎない（目安300行）。役割ごとに分ける
- 新しいライブラリを入れるときは、理由を一言書いてから入れる
- 数値（速さ、ダメージなど）は shared/ の定数にまとめ、コードに直接書かない
- スマホでも動く軽さを優先する（描画負荷が高い処理は設定で切り替えられるようにする）

## 作業のルール

- 1回の依頼では、1つのマイルストーン（または指示された範囲）だけを行う。ただし `/next all` のときは、残りのマイルストーンを順に行う
- 大きな変更の前に、変更する予定のファイルと方針を短く示す
- 作業が終わったら、`npm run build` と `npm run typecheck` が通ることを確かめる
- 作業が終わったら、main に直接 push する（Pull Request は作らない）
- push の前に、build・typecheck・test がすべて通ることを必ず確かめる。通らないときは push せず、原因を報告する
- 終わったときの報告は短く：何を変えたか、どう確かめたか、残った課題
- docs/design/ の設計資料は、頼まれない限り書き換えない
- 設計資料は全部読まない。docs/README.md の目次から、作業に必要なファイルだけ読む
- 仕様がはっきりしないときは、推測で進めず質問する

## トークンの節約

- コマンドの出力は末尾だけ見る（`| tail`）。ファイルは `grep -n` で場所を探し、必要な範囲だけ読む
- スクリーンショットは見た目を変えたときだけ、多くて2枚

## Git

- コミットは機能ごとに小さく分ける
- コミットメッセージは日本語で、何をしたかを1行で書く（例：「キャラのWASD移動を追加」）
- ブランチは作らず、main で作業して main に直接 push する
- main への push で公開（GitHub Pages）が更新されるため、壊れた状態で push しない

## Compact instructions

要約するときは、変更したファイル、決まった仕様、未解決の問題、次にやることを残す。
