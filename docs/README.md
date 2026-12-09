# 設計資料の目次

作業に必要なファイルだけを読むこと。全部を読む必要はない。

## まず見るもの

- lambda-plan.md：第11段階の進め方（今の作業はこれに従う）
- kappa-plan.md：第12段階の進め方（第11段階のあと）
- iota-plan.md：第10段階の進め方（完了）
- theta-plan.md：第9段階の進め方（完了）
- eta-plan.md：第8段階の進め方（完了）
- zeta-plan.md：第7段階の進め方（完了）
- epsilon-plan.md：第6段階の進め方（完了）
- delta-plan.md：第5段階の進め方（完了）
- polish-plan.md：見た目と操作感の改善（完了）
- gamma-plan.md：第4段階の進め方（完了）
- beta-plan.md：第3段階の進め方（完了）
- alpha-plan.md：第2段階の進め方（完了）
- prototype-plan.md：プロトタイプの進め方（完了）（マイルストーンと完成の条件）
- deploy.md：server（Cloudflare）と client（GitHub Pages）を公開する手順

## 設計資料（docs/design/）

| ファイル | 内容 | 読むとき |
|---|---|---|
| game-design-overview.md | 全体の設計（戦闘、職業、成長、生産、属性、技術構成） | 仕組みを作るとき |
| continent-01-suifu.md | 第1大陸のエリア、敵、ボス、地形、見どころ | マップや敵を作るとき |
| map-01-suifu.svg | 第1大陸の配置の略図 | 配置を確認するとき |
| skills-01-swordsman.md | 剣士のスキル（ほかの職業のお手本） | スキルを作るとき |
| skills-02-gladiator.md | 剣闘士のスキル | 剣闘士を作るとき |
| skills-03-thief.md | 盗賊のスキル | 盗賊を作るとき |
| skills-04-hunter.md | 狩人のスキル | 狩人を作るとき |
| skills-05-mage.md | 魔道士のスキル | 魔道士を作るとき |
| skills-06-cleric.md | 聖職者のスキル | 聖職者を作るとき |

## データ

- ../assets/heightmap-01.f32：第1大陸の高さデータ（形式は heightmap-01.json）
- ../assets/heightmap-01.hmp：client が読む、圧縮した高さデータ（約280KB。誤差2.5cm以内）。f32 を変えたら `npx tsx tools/pack-heightmap.ts` で作り直す
- ../tools/map-01-terrain.py：高さデータと地形図を作るスクリプト（見どころ・川・道の座標の一覧もここにある）

## 座標の決まり（第1大陸）

- 高さデータは1000×1000マス。1マス＝2m（全体で約2km四方）
- 1行目が北、1列目が西。x は東向き、y は南向き
- スクリプト内の座標（0〜1000）は、このマスの番号と同じ
- ワールド座標（m）は、マスの番号から `colToWorld` / `rowToWorld`（shared/src/terrain.ts）で求める。出現位置（王都）は x=0, z=-757（マス x=500、y=878 のあたり）
- 入れない場所（海・湖・急な斜面・大陸の外）は shared/src/walkable.ts の `isWalkable`。client の予測と server で同じ式を使う。斜面の限界角度は `MAX_WALK_SLOPE_DEG`（40度）
