// ===========================================================
// HUKU BASE の設定ファイル（このファイルだけ書きかえればOK）
// ===========================================================
window.HUKUBASE_CONFIG = {

  // ① 画面の上に出るクリニック名
  clinicName: "いぐち",

  // ② Supabase の接続先（Supabase の Project Settings → API Keys で確認）
  //    まだ Supabase を作っていないときは、空のまま ("") で動きます。
  //    ※ ここに入れるのは「publishable（公開用）キー」または「anon キー」だけ。service_role キーは絶対に入れない。
  supabaseUrl: "https://vzejvlooclvelzvmdfyq.supabase.co",
  supabaseAnonKey: "sb_publishable_A4y3WaV1bI7m1bLnn4tt-w_tqeuvtuo",

  // ③ Supabase を使わないとき（または接続できないとき）に表示するアプリ一覧
  //    visible: false にすると、そのアプリは表示されません。
  apps: [
    { name: "掲示板",       url: "https://example.com/", icon: "📋", description: "お知らせ・連絡", sort_order: 1, visible: true },
    { name: "シフト管理",   url: "https://example.com/", icon: "📅", description: "勤務表の確認",   sort_order: 2, visible: true },
    { name: "タイムカード", url: "https://example.com/", icon: "⏰", description: "出勤・退勤の記録", sort_order: 3, visible: true },
    { name: "お薬検索",     url: "https://fuku2916.github.io/fukumimi-okusuri/", icon: "💊", description: "薬の情報を調べる", sort_order: 4, visible: true }
  ]
};
