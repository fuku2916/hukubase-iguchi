// データを読んで、院ごとに分けるところ（画面とは切り離してあるので、test/core.test.mjs で確かめられる）
(function(root){
  const NAMES=[['iguchi','いぐち'],['ekimae','駅前'],['mizutani','みずたに']];
  const clinicOf=s=>{ const hit=NAMES.find(([,n])=>String(s||'').includes(n)); return hit?hit[0]:null; };

  // 読むだけにするための通信。書きこみ（POST・PATCH・DELETE など）は、ログインに要るもの以外すべて止める
  function readOnlyFetch(base){
    return (input,init)=>{
      const url=new URL(typeof input==='string'?input:input.url);
      const m=((init&&init.method)||(typeof input==='object'&&input.method)||'GET').toUpperCase();
      const ok=m==='GET'||m==='HEAD'||(m==='POST'&&(url.pathname.startsWith('/auth/v1/token')||url.pathname.startsWith('/auth/v1/logout')||url.pathname==='/rest/v1/rpc/login_email'));
      if(!ok) return Promise.reject(new Error('このアプリは見るだけです（書きこみを止めました）'));
      return base(input,init);
    };
  }

  // 1000件ずつしか返らないので、最後まで読む
  async function all(make){
    const out=[]; const N=1000;
    for(let i=0;;i+=N){ const {data,error}=await make().range(i,i+N-1); if(error) throw new Error(error.message); out.push(...data); if(data.length<N) return out; }
  }

  const care=r=>r.status==='no_answer'||r.status==='error'||r.rating===-1||(r.comment_id&&r.status==='answered');
  const LEAVE={paid_full:'有給（1日）',paid_am:'有給（午前）',paid_pm:'有給（午後）',off:'休みの希望',work_wish:'出勤の希望'};

  // 見るもの。open＝その院のアプリで直す画面
  const ROWS=[
    {key:'leave',  icon:'🗓️', label:'休み・出勤の申請',     hint:'シフトにまだ取り込まれていないもの', open:'shift', go:'requests'},
    {key:'punch',  icon:'⏱️', label:'打刻の修正の申請',     hint:'まだ取り込まれていないもの',         open:'shift', go:'punchreq'},
    {key:'inquiry',icon:'✉️', label:'スタッフからの連絡',   hint:'「確認済み」になっていないもの',     open:'#/msg', tip:'開いた先で、上の「スタッフから」を押すと出ます。'},
    {key:'ai',     icon:'✨', label:'AIへの質問', hint:'答えられなかったものなど「要対応」',         open:'#/ainote'},
    {key:'manual', icon:'📝', label:'マニュアルへのコメント', hint:'まだ対応済みでないもの',           open:'#/mnote'},
    {key:'revise', icon:'🛠️', label:'手順書の改訂案',       hint:'承認を待っているもの',               open:'#/revise'},
  ];

  // 1つのデータベースを読む。返すもの：{行の種類:[{clinic,title,sub,at}]}。clinic が null ＝ どの院か決められないもの
  async function load(db,source,only){   // only＝分院長用（この院のものだけ）。理事長用では付けない
    const single=source.whole?source.clinics[0]:null;   // whole＝データベース全体が1つの院のもの
    const byPerson=new Map();
    if(!single){
      const [boards,members]=await Promise.all([
        all(()=>db.from('boards').select('id, name, is_global').order('id')),
        all(()=>db.from('board_members').select('board_id, user_id').order('board_id').order('user_id'))]);
      const bc=new Map(boards.filter(b=>!b.is_global).map(b=>[b.id,clinicOf(b.name)]));
      for(const m of members){ const c=bc.get(m.board_id); if(!c) continue; if(!byPerson.has(m.user_id)) byPerson.set(m.user_id,new Set()); byPerson.get(m.user_id).add(c); }
    }
    // このデータベースが受け持つ院でなければ null（例：駅前のデータベースに残る、みずたにの分）
    const mine=c=>single||(source.clinics.includes(c)?c:null);
    const person=id=>{ const s=byPerson.get(id); if(only&&s&&s.has(only)) return only;   // 2つの院に所属する人の分も、自分の院の画面には出す
      return mine(s&&s.size===1?[...s][0]:null); };
    const q={
      leave:async()=>(await all(()=>db.from('leave_requests').select('id, profile_id, staff_name, type, date, status, created_at').in('status',['sent','wish_sent','importing','error']).order('created_at').order('id')))
        .map(r=>({clinic:person(r.profile_id),title:(r.staff_name||'名前なし')+'　'+(LEAVE[r.type]||r.type),sub:'希望日 '+r.date+(r.status==='error'?'（取り込みエラー）':''),at:r.created_at})),
      punch:async()=>(await all(()=>db.from('correction_requests').select('id, profile_id, staff_name, date, new_in, new_out, status, created_at').in('status',['sent','importing','error']).order('created_at').order('id')))
        .map(r=>({clinic:person(r.profile_id),title:r.staff_name||'名前なし',sub:r.date+'　'+[r.new_in&&'出勤 '+r.new_in,r.new_out&&'退勤 '+r.new_out].filter(Boolean).join('・')+(r.status==='error'?'（取り込みエラー）':''),at:r.created_at})),
      inquiry:async()=>(await all(()=>db.from('inquiries').select('id, sender_id, body, created_at, sender:profiles!inquiries_sender_id_fkey(display_name)').is('done_at',null).order('created_at').order('id')))
        .map(r=>({clinic:person(r.sender_id),title:(r.sender&&r.sender.display_name)||'名前なし',sub:r.body,at:r.created_at})),
      ai:async()=>(await all(()=>db.from('ai_questions').select('id, user_id, clinic, question, status, rating, comment_id, created_at').eq('admin_status','open').order('created_at').order('id')))
        .filter(care).map(r=>({clinic:r.clinic&&(clinicOf(r.clinic)||!only)?mine(clinicOf(r.clinic)):person(r.user_id),title:r.question,sub:r.rating===-1?'「役に立たなかった」':r.status==='answered'?'投稿ページの質問（回答済み・未確認）':r.status==='error'?'エラー':'答えが見つからず',at:r.created_at})),
      manual:async()=>(await all(()=>db.from('manual_comments').select('id, body, author_name, post_title, manual_facility, created_at').eq('resolved',false).order('created_at').order('id')))
        .map(r=>({clinic:mine(clinicOf(r.manual_facility)),title:r.body,sub:(r.post_title||'')+'　'+(r.author_name||''),at:r.created_at})),
      revise:async()=>(await all(()=>db.from('manual_revisions').select('id, title, created_at, post:posts(title, manual_facility)').eq('status','proposed').order('created_at').order('id')))
        .map(r=>({clinic:mine(clinicOf(r.post&&r.post.manual_facility)),title:r.title||(r.post&&r.post.title)||'題名なし',sub:'',at:r.created_at})),
    };
    // 1つ読めなくても、ほかは出す。読めなかったものは「0件」にせず、エラーとして返す
    const out={rows:{},errors:{},aiSeen:null};
    await Promise.all(Object.entries(q).map(async([k,f])=>{ try{ out.rows[k]=await f(); }catch(e){ out.errors[k]=String(e.message||e); } }));
    try{ const {data,error}=await db.from('ai_status').select('last_seen').eq('id',1).maybeSingle(); if(error) throw new Error(error.message); out.aiSeen=data&&data.last_seen; }catch(e){ out.errors.aiSeen=String(e.message||e); }
    if(only) for(const k in out.rows) out.rows[k]=out.rows[k].filter(x=>x.clinic===only);   // ほかの院の分は画面に渡さない
    return out;
  }
  root.ADMIN_CORE={ROWS,clinicOf,readOnlyFetch,load};
})(typeof window!=='undefined'?window:globalThis);
