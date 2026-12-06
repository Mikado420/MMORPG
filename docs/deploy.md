# 公開の手順（Cloudflare ＋ GitHub Pages）

server は Cloudflare（Workers ＋ Durable Objects、無料プラン）、client は GitHub Pages で公開する。
main に push すると、GitHub Actions の「server と client を公開」が両方を自動で公開する。
server の URL は自動で client に渡される。

最初に一度だけ、次の設定をスマホのブラウザで行う。

## 全体の流れ

1. Cloudflare に登録する
2. Cloudflare の API トークンを作る
3. GitHub にトークンを登録する
4. 公開し直す
5. 2つのタブで動作を確かめる

---

## 1. Cloudflare に登録する

1. https://dash.cloudflare.com/sign-up を開き、メールアドレスとパスワードで登録する
2. 届いたメールのリンクを開いて、メールアドレスを確認する
3. ダッシュボードの左のメニュー（スマホでは左上の「≡」）から「Workers & Pages」（「コンピュート」の中にあることもある）を開く
4. workers.dev のサブドメイン（例：`taro`）を決めるよう求められたら、好きな名前を入れて決める

サブドメインは server の URL の一部になる（例：`https://mmorpg-server.taro.workers.dev`）。

## 2. Cloudflare の API トークンを作る

GitHub Actions が Cloudflare に公開するための「鍵」を作る。

1. 右上の人のアイコン →「My Profile（プロフィール）」→「API Tokens（API トークン）」
2. 「Create Token（トークンを作成する）」を押す
3. テンプレートの一覧から「Edit Cloudflare Workers（Cloudflare Workers を編集する）」の「Use template」を押す
4. 「Account Resources」は自分のアカウント、「Zone Resources」は「All zones」のままでよい
5. 一番下の「Continue to summary」→「Create Token」を押す
6. 表示されたトークンをコピーする（この画面を閉じると二度と見られない）

## 3. GitHub にトークンを登録する

1. GitHub でこのリポジトリを開く
2. 「Settings」→「Secrets and variables」→「Actions」
3. 「Secrets」タブ →「New repository secret」
4. 次のように入れて「Add secret」

| 項目 | 入れる値 |
|---|---|
| Name | `CLOUDFLARE_API_TOKEN` |
| Secret | 2でコピーしたトークン |

M2 で「Variables」タブに `SERVER_URL` を登録していたら、削除してよい（公開した server の URL が優先されるため、使われない）。

## 4. 公開し直す

1. リポジトリの「Actions」タブを開く
2. 左の一覧から「server と client を公開」を選ぶ
3. 「Run workflow」→「Run workflow」を押す
4. 緑のチェックが付くまで待つ（3〜4分）

確認：実行結果の「server」の欄に「server を公開しました https://mmorpg-server.xxx.workers.dev」と出る。その URL を開いて「OK」と出れば成功。

以後は main に push するたびに、server と client の両方が自動で公開される。

---

## 5. 動作を確かめる

1. 公開URL（`https://<ユーザー名>.github.io/MMORPG/`）を開く
2. 左上の表示を見る

| 表示 | 意味 |
|---|---|
| サーバーに接続中… | 接続を待っている |
| オンライン：1人 | 接続できた |
| サーバーにつながりません | 接続に失敗（1人で動く） |
| オフライン | server の公開がまだ |

3. 同じ URL をもう1つのタブで開くと「オンライン：2人」になる
4. 片方のタブでキャラを動かし、もう片方のタブに切り替えると、青いキャラ（相手）が動いた先にいる
5. タブを閉じると、相手の画面から青いキャラが消える

コツ：スマホは裏のタブの動きを止めるため、動いている最中の様子を見るなら、PC とスマホで1つずつ開くとよい。

### 別の server を試す

公開URLの末尾に `?server=wss://mmorpg-server.xxx.workers.dev` を付けて開くと、その server につなぐ。

---

## うまくいかないとき

Actions の「server」が赤い×になったら、開いてエラーの文を見る。

- 「workers.dev subdomain」と出る → 1の3〜4（サブドメインを決める）を行い、公開し直す
- 「account」と出る → アカウント ID も登録する
  - Cloudflare の「Workers & Pages」の画面の右側にある「Account ID」をコピーする
  - 3と同じ手順で、Name を `CLOUDFLARE_ACCOUNT_ID` にして登録する
- 「Authentication error」と出る → トークンが違う。2で作り直し、3で登録し直す

---

## 知っておくこと

- 無料プランの上限（1日あたり）
  - リクエスト：10万回。WebSocket で受け取るメッセージは20通で1回と数える。送るぶんは数えない
  - client は入力を0.1秒ごとにまとめて送るので、延べ約55人時まで遊べる
  - 毎日 9:00（日本時間）に数え直される。超えるとその日は接続できなくなる（料金はかからない）
- 誰もいないときは、部屋の処理が止まる。誰かが入ると、すぐ動き出す（Render のような1分の待ちはない）
- main に push して server が更新されると、つないでいる人は一度切れる（再読み込みでつながる）
- server のログ（入室・退室）は Cloudflare の「Workers & Pages」→「mmorpg-server」→「Logs」で見られる
- M2 で使った Render の server は不要。Render のダッシュボードで削除してよい
