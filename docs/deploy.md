# server の公開手順（Render）

client は GitHub Pages、server は Render（無料プラン）で公開する。
どちらもスマホのブラウザだけで設定できる。

## 全体の流れ

1. Render で server を公開する
2. GitHub に server の URL を登録する
3. client を公開し直す
4. 2つのタブで動作を確かめる

---

## 1. Render で server を公開する

リポジトリの `render.yaml` に設定が書いてあるので、読み込ませるだけでよい。

1. https://render.com を開き、「Get Started」→ GitHub のアカウントで登録する
2. 右上の「New」→「Blueprint」を選ぶ
3. GitHub との連携を求められたら、このリポジトリ（MMORPG）へのアクセスを許可する
4. リポジトリの一覧から MMORPG を選ぶ
5. 「Blueprint Name」に好きな名前（例：mmorpg）を入れ、「Deploy Blueprint」（または「Apply」）を押す
6. 作られた「mmorpg-server」を開き、状態が「Live」になるまで待つ（数分）
7. 画面上部の URL（例：`https://mmorpg-server-xxxx.onrender.com`）をコピーする

確認：その URL の末尾に `/__healthcheck` を付けて開き、「OK」と出れば成功。

### Blueprint が使えないとき（手で設定する）

「New」→「Web Service」→ リポジトリを選び、次のように入れる。

| 項目 | 入れる値 |
|---|---|
| Language | Node |
| Region | Singapore |
| Build Command | `npm ci --include=dev && npm run build -w shared && npm run build -w server` |
| Start Command | `npm start -w server` |
| Instance Type | Free |

さらに「Environment Variables」に `NODE_VERSION` ＝ `22` を足す。
「Advanced」の「Health Check Path」には `/__healthcheck` を入れる。

---

## 2. GitHub に server の URL を登録する

1. GitHub でこのリポジトリを開く
2. 「Settings」→「Secrets and variables」→「Actions」
3. 「Variables」タブ →「New repository variable」
4. 次のように入れて「Add variable」

| 項目 | 入れる値 |
|---|---|
| Name | `SERVER_URL` |
| Value | `wss://mmorpg-server-xxxx.onrender.com` |

注意：先頭は `https://` ではなく `wss://` にする（`https://` のままでも動くが、`wss://` が正式）。最後の `/` は付けない。

---

## 3. client を公開し直す

1. リポジトリの「Actions」タブを開く
2. 左の一覧から「client を GitHub Pages に公開」を選ぶ
3. 「Run workflow」→「Run workflow」を押す
4. 緑のチェックが付くまで待つ（2〜3分）

以後は main に push するたびに、この URL を使って自動で公開される。

---

## 4. 動作を確かめる

1. 公開URL（`https://<ユーザー名>.github.io/MMORPG/`）を開く
2. 左上の表示を見る

| 表示 | 意味 |
|---|---|
| サーバーに接続中… | 接続を待っている（初回は1分ほど） |
| オンライン：1人 | 接続できた |
| サーバーにつながりません | 接続に失敗（1人で動く） |
| オフライン | SERVER_URL が未設定 |

3. 同じ URL をもう1つのタブで開くと「オンライン：2人」になる
4. 片方のタブでキャラを動かし、もう片方のタブに切り替えると、青いキャラ（相手）が動いた先にいる
5. タブを閉じると、相手の画面から青いキャラが消える

コツ：スマホは裏のタブの動きを止めるため、動いている最中の様子を見るなら、PC とスマホで1つずつ開くとよい。

### server を公開し直さずに試す

公開URLの末尾に `?server=wss://mmorpg-server-xxxx.onrender.com` を付けて開くと、SERVER_URL より優先してその server につなぐ。

---

## 知っておくこと

- 無料プランの server は、15分ほど誰も使わないと止まる。次に開いたとき、起きるまで1分ほどかかる（その間は「接続中…」と出る）
- main に push すると、Render の server も自動で更新される（更新中は数十秒つながらない）
- server のログは Render の「Logs」で見られる（入室・退室が記録される）
- Fly.io も使えるが、登録にクレジットカードが要るため、プロトタイプでは Render を使う
