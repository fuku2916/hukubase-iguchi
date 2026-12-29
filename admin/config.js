// 管理者用アプリの設定。つなぐデータベースの一覧（公開してよい鍵だけを書く。秘密の鍵は書かない）
// 分院長用を作るときは、この一覧を自分の院だけにする。ただし、見える範囲を本当に決めるのはデータベース側の決まり（RLS）。
const PAGES='https://fuku2916.github.io/';
window.ADMIN_CONFIG={
  title:'3院まとめ',
  clinics:[
    {key:'iguchi',  name:'いぐち',   app:PAGES+'hukubase-iguchi/board/',   shift:PAGES+'hukumimi-shift/?clinic=iguchi'},
    {key:'ekimae',  name:'駅前',     app:PAGES+'fukumimi-keijiban/',       shift:PAGES+'hukumimi-shift/?clinic=ekimae'},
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
