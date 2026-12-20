# Yukimal ID アカウント系 v2（ユーザー名・公開プロフィール・ライブラリ・BAN/Warn表示）

2026-12-20 作成。既存の Yukimal ID ログイン（Firebase Auth / yukimal-id）をそのまま使い、
Steamもどき用のアカウント土台を足したもの。

## 入っているもの

- `index.html` / `login.css` / `login.js` … 既存ログイン画面の拡張版
  - ログイン後、ユーザー名が未登録なら登録画面が出る（英数字と _、3〜20文字、変更不可）
  - 公開プロフィール編集（表示名・自己紹介・アイコン・開発者フラグ）
  - アカウントの状態表示（警告回数・制限範囲・期限・理由）
  - ライブラリ表示（`library/{uid}/games` を読むだけ）
- `firestore.rules` … 既存ルールに以下を足したもの
  - `profiles/{uid}` 公開・本人だけ書ける、ユーザー名は書き換え不可
  - `usernames/{小文字名}` 予約票。profiles と同一トランザクションでないと作れない
  - `library/{uid}/games/{gameId}` 本人は読むだけ、書けるのは admin だけ
  - `achievements/{uid}/games/{gameId}` 公開読み・本人書き込み
  - `moderation/{uid}` 本人は読めるが書けない。履歴は追記のみ
  - サポート制限中は新規チケット不可、ただし category が `appeal`（異議申し立て）だけは可
  - ついでに直した点: チケット所有者が ownerUid / status を書き換えられない、廃止済み Bot の senderUid 例外を削除

## 大事な注意

- `users/{uid}` にはメールアドレスが入っているので、読み取りを絶対に緩めないこと。
  公開表示は必ず `profiles` を使う。
- ユーザー名は先に自分の分（yukimal 等）を登録して押さえること。
  予約語 admin / support / official 等はルール側で禁止済み。
- ライブラリへの追加は admin 手動か、将来のサーバー側処理で行う。
  無料ゲームの入手もクライアントから直接書かせない。

## 入れ方

1. Firebase コンソール → Firestore → ルールに `firestore.rules` の中身を貼って公開する。
   - 公開中のルールがこのファイルより進んでいる場合は、差分を確認してから上書きすること。
2. `index.html` / `login.css` / `login.js` を今の Yukimal ID ページ（/yukimalid/）に置き換える。
3. 自分のアカウントでログインしてユーザー名を登録し、プロフィールが表示されるか確認する。
4. 別アカウント（またはログアウト状態）で profiles が読めること、
   他人の profiles / library / moderation が書き換えられないことを確認する。

## まだ入っていないもの

- ゲーム投稿（games コレクション）とストア画面
- 無料入手・購入のサーバー側処理
- 管理画面の Warn / 制限ボタン（moderation への書き込みは当面 Firebase コンソールから）
- 6桁メール認証コード、Cookie ログイン
