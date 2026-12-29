// 管理者用アプリの設定。つなぐデータベースの一覧（公開してよい鍵だけを書く。秘密の鍵は書かない）
// 分院長用を作るときは、この一覧を自分の院だけにする。ただし、見える範囲を本当に決めるのはデータベース側の決まり（RLS）。
const PAGES='https://fuku2916.github.io/';
// shiftPin＝シフトアプリの管理者PINを省く院（?clinic= の値）。管理画面のログインを確かめてから開く（12/29 理事長の決定）
// shiftTrial＝まだ練習用。いぐちは、本番のシフト（hukumimi-shift ?clinic=iguchi）が空で、開くと駅前の申請と混ざるおそれがあるので、つながない
window.ADMIN_CONFIG={
  title:'3院まとめ',
  idleMinutes:0,   // 0＝切ってある（自分のスマホで使う人がほとんどなので。12/29）。5 にすると、5分間操作がないとき自動でログアウトする（各院の管理画面も同じ）
  clinics:[
    {key:'iguchi',  name:'いぐち',   app:PAGES+'hukubase-iguchi/board/',   shift:PAGES+'hukubase-iguchi/shift/', shiftTrial:true},
    {key:'ekimae',  name:'駅前',     app:PAGES+'fukumimi-keijiban/',       shift:PAGES+'hukumimi-shift/?clinic=ekimae', shiftPin:'ekimae'},
    {key:'mizutani',name:'みずたに', app:PAGES+'hukubase-mizutani/board/', shift:null},
  ],
  sources:[
    {key:'shared',  name:'駅前・いぐち共用', clinics:['ekimae','iguchi'], domain:'keijiban.fukumimi.local',
      url:'https://hwctwbnzjjdllqsmlvqm.supabase.co',
      anon:'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh3Y3R3Ym56ampkbGxxc21sdnFtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA4NzkzMDQsImV4cCI6MjA5NjQ1NTMwNH0.quP2UmR59c1ULUgZkqaq0kzeD8VlOY3cKH4ZaZJwtf0'},
    {key:'mizutani',name:'みずたに', clinics:['mizutani'], whole:true, domain:'mizutani.hukubase.local',
      url:'https://krgkvtvjxcwprozbsprn.supabase.co',
      anon:'sb_publishable_jKo78teU58cfGNlYhjpVeg_11Ay9MRK'},
  ],
};
// 分院長用の設定：いぐち（古田先生）。build.mjs が config.js の後ろに足す。別の院は、このファイルを写して院の名前を変える
(()=>{
  const C=window.ADMIN_CONFIG, key='iguchi', root='https://fuku2916.github.io/hukubase-iguchi/', board=root+'board/#/';
  const name=C.clinics.find(c=>c.key===key).name;   // 題名は「○○クリニック管理画面」（どの院も同じ付け方）
  const src=C.sources.find(s=>s.clinics.includes(key));
  window.ADMIN_CONFIG={
    only:key, idleMinutes:C.idleMinutes, title:name+'クリニック管理画面', trial:true,
    clinics:C.clinics.filter(c=>c.key===key),
    sources:[{...src,name,clinics:[key]}],
    menu:[
      {icon:'✨',label:'質問ノート',hint:'スタッフがAIに聞いたこと。答えを書く',url:board+'ainote'},
      {icon:'✉️',label:'メッセージ',hint:'スタッフからの連絡を読む・送る',url:board+'msg'},
      {icon:'📣',label:'掲示板',hint:'お知らせを見る・書く',url:board},
      {icon:'📖',label:'業務マニュアル',hint:'手順書を見る・直す',url:board+'manual'},
      {icon:'🎓',label:'仕事に必要な知識',hint:'入口に出す項目の追加・削除',url:root+'list.html?s=knowledge'},
      {icon:'🧰',label:'ツール',hint:'入口に出す道具の追加・削除',url:root+'list.html?s=tools'},
      {icon:'👥',label:'職員',hint:'アカウントの追加・パスワードの出し直し',url:board+'admin'},
      {icon:'🗓️',label:'シフト・月末の締め',hint:'練習用。架空のデータで、別のログインです',url:root+'shift/'},
    ],
  };
})();
