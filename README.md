# HUKU BASE（トップページ）

作成日：2026年12月21日（Claude が作成）

スタッフがスマホやパソコンで最初に開く「入口」のページです。
ここに並んだボタンから、各アプリ（掲示板・シフト・タイムカードなど）を開きます。

## 入っているファイル

| ファイル | 役割 |
|---|---|
| `index.html` | 画面そのもの（ふだんは触らない） |
| `config.js` | 設定。クリニック名・Supabase の接続先・アプリ一覧（**ここだけ書きかえる**） |
| `supabase_setup.sql` | Supabase にアプリ一覧の表を作るための命令文（SQL）。Box では supabase_setup.txt という名前で保存 |
| `README.md` | この説明書 |

## しくみ（かんたんに）

- 画面（index.html）は GitHub Pages に置きます → 更新するとスタッフの端末は何もしなくても新しくなります。
- どのアプリを載せるかは、そのクリニックの Supabase の表 `hukubase_apps` で決めます。
  `visible` を false にすると、そのアプリはボタンが消えます（＝クリニックごとに載せるアプリを選べる）。
- Supabase をまだ作っていないときは、`config.js` の `apps` の一覧がそのまま表示されます。

## 公開までの手順

1. **GitHub**：新しいリポジトリを作り、この4つのファイルを入れる。
   Settings → Pages → Branch を `main` にして Save → 数分でアドレスができる。
2. **Supabase**：新しいプロジェクトを作る → SQL Editor で `supabase_setup.sql` を実行。
3. Supabase の Project Settings → API から「Project URL」と「anon public キー」をコピーし、
   `config.js` の `supabaseUrl` と `supabaseAnonKey` に貼る。
4. `config.js` の `clinicName` をクリニック名にする。
5. Table Editor の `hukubase_apps` で、各アプリの URL を本物に書きかえる。

## 注意

- `config.js` に入れてよいのは **anon（公開用）キーだけ**。`service_role` キーやパスワードは入れない。
- anon キーは画面から見える前提のキーなので、表は「表示中のアプリを読むだけ」に制限してある（RLS）。
- アプリ一覧の追加・変更は Supabase の管理画面から行う。
