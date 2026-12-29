// 見本（?demo=1）用の架空のデータ。本物にはつながない
window.ADMIN_DEMO=(()=>{
  const ago=n=>new Date(Date.now()-n*864e5).toISOString(), x=(clinic,title,sub,n)=>({clinic,title,sub,at:ago(n)});
  return {
    shared:{errors:{},aiSeen:new Date().toISOString(),rows:{
      leave:[x('ekimae','見本 花子　有給（1日）','希望日 2027-01-12',2),x('ekimae','見本 次郎　休みの希望','希望日 2027-01-20',1),x('iguchi','見本 さくら　有給（午後）','希望日 2027-01-15',1)],
      punch:[x('ekimae','見本 花子','2026-12-23　退勤 19:05',1)],
      inquiry:[x('iguchi','見本 さくら','受付のプリンターの調子が悪いです。',0)],
      ai:[x('ekimae','診断書の料金はいくらですか？','答えが見つからず',3),x('iguchi','駐車券の渡し方は？','「役に立たなかった」',2),x('iguchi','予約の変更方法は？','答えが見つからず',1)],
      manual:[x('ekimae','3番の写真が古いです','機器の立ち上げ　見本 次郎',5),x(null,'漢字の間違いがあります','全体のルール　見本 花子',4)],
      revise:[]}},
    mizutani:{errors:{},aiSeen:ago(1),rows:{leave:[],punch:[],inquiry:[],ai:[x('mizutani','検査の順番は？','答えが見つからず',1)],manual:[],revise:[x('mizutani','吸入の説明の手順','',2)]}},
  };
})();
