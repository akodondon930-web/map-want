# ふたりの行きたい場所マップ

地図上に「行きたい場所」をふたりで登録し、実際に行ったら写真を保存できるサイトです。

## 使い方
1. 名前を入力する
2. 地図をクリック → 場所の名前とメモを入れて登録
3. サイドバーやピンから場所を開いて「行った！」にする
4. 写真を追加して思い出を保存

データと写真はすべて Netlify（サーバー側）に保存されるので、ふたりが別々の端末から同じ内容を見られます。

## 公開手順（Netlifyへのデプロイ）

このプロジェクトには地図の画面（public フォルダ）に加えて、
データ保存用のサーバー機能（netlify/functions）が含まれています。
そのため、ドラッグ＆ドロップではなく Netlify CLI を使ってデプロイしてください。

1. [Node.js](https://nodejs.org) をインストール（済んでいれば不要）
2. ターミナルでこのフォルダに移動
   ```
   cd futari-map   # 解凍したフォルダ名に合わせてください
   ```
3. Netlify CLI をインストール
   ```
   npm install -g netlify-cli
   ```
4. デプロイを実行（初回はブラウザでNetlifyへのログインを求められます）
   ```
   netlify deploy --prod
   ```
   - 「Create & configure a new project」を選べば新しいサイトが自動で作られます
   - publish directory は `public`、functions directory は `netlify/functions`（netlify.toml に設定済みなのでそのままEnterでOK）
5. 完了すると `https://xxxxx.netlify.app` のようなURLが表示されるので、ふたりでそのURLを開けば使えます

## 補足
- 写真や場所のデータは Netlify Blobs という仕組みでサーバー側に保存されます（追加の外部データベースは不要）。
- サイトを非公開にしたい場合は、Netlifyのダッシュボードで「Visitor access」からパスワード保護を設定できます。
