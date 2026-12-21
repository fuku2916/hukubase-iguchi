# HUKU BASE（いぐちクリニック）

公開先: https://fuku2916.github.io/hukubase-iguchi/

## 中身
- 直下 …… 入口（トップページ）。駅前の入口（fukumimi-portal）と同じ作り。設定は `clinic.js`
- `board/` …… 掲示板（HUKU BASE 本体・業務マニュアル・メッセージ）。駅前の fukumimi-keijiban を、この院の設定でビルドしたもの
- `okusuri/` …… お薬検索（データは Supabase の tools-data に置く。GitHub には置かない）
- `list.html` …… こころがけ・仕事に必要な知識・ツール（申請と Q&A の「そのほか」も）。管理者は画面から追加・直す・削除ができる
- `shift/` …… シフト管理（準備中）

## 作り直し方
このリポジトリのファイルは、Private の hukubase-kit の `build/site/make_site.py` で作る。手で直したところは、次に作り直すと消えるので、hukubase-kit 側を直す。

## 決まり
- ここ（公開）に書いてよいのは publishable（公開用）キーだけ。秘密の鍵やパスワードは書かない。
- ログインは「ひらがなのフルネーム」＋パスワード（はじめは 0000、初回設定で本人が決める）。
