// 理事長用「3院まとめ」。見るだけ。直すときは、各院のアプリを開く。
(()=>{
  const {clinics,sources}=window.ADMIN_CONFIG, {ROWS,readOnlyFetch,load}=window.ADMIN_CORE;
  const DEMO=new URLSearchParams(location.search).get('demo')==='1';
  const $=s=>document.querySelector(s);
  const el=(tag,cls,text)=>{ const e=document.createElement(tag); if(cls) e.className=cls; if(text!=null) e.textContent=text; return e; };
  const S={}; sources.forEach(s=>S[s.key]={state:'loading'});   // loading / login / denied / error / ok
  let sel=null;

  // ログイン（決まりは HUKU BASE と同じ）
  const kana=s=>s.normalize('NFKC').replace(/\s+/g,'').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60));
  async function emailOf(src,id){
    id=id.trim();
    if(/[^\x00-\x7f]/.test(id)){ const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(kana(id)));
      return 'kana-'+[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,16)+'@'+src.domain; }
    if(id.includes('@')) return id.toLowerCase();
    const {data}=await src.own.rpc('login_email',{lid:id}); return data||id.toLowerCase()+'@'+src.domain;
  }
  // だれでログインしているか。full＝全体の管理者（この画面を見てよい人）
  async function whoIs(db){
    const {data:{session}}=await db.auth.getSession(); if(!session) return null;
    const {data:me,error}=await db.from('profiles').select('*').eq('id',session.user.id).maybeSingle();
    if(error) throw new Error(error.message);
    return {db,name:(me&&me.display_name)||'登録のない人',full:!!me&&me.role==='admin'&&me.active&&me.admin_all!==false};
  }
  async function open(src){
    const st=S[src.key];
    try{
      if(DEMO){ Object.assign(st,{state:'ok',data:window.ADMIN_DEMO[src.key]}); return; }
      // この画面だけのログインを先に使う。無ければ、掲示板などと共通のログインを借りる（共通の方は変えない）
      const own=await whoIs(src.own);
      const board=await whoIs(src.shared);   // 「アプリで開く」の先（掲示板）は、こちらのログインで開く
      const who=own&&own.full?own:board;
      if(own&&!own.full) await src.own.auth.signOut({scope:'local'});
      if(!who){ st.state='login'; return; }
      if(!who.full){ st.state='denied'; st.name=who.name; return; }
      st.data=await load(who.db,src); st.board=board; st.state='ok';
    }catch(e){ st.state='error'; st.msg=String(e.message||e); }
    finally{ st.at=new Date(); }
  }
  async function refresh(){ sources.forEach(s=>{ if(S[s.key].state!=='ok') S[s.key].state='loading'; }); draw(); await Promise.all(sources.map(async s=>{ await open(s); draw(); })); }

  const srcOf=c=>sources.find(s=>s.clinics.includes(c));
  const items=(c,row)=>{ const st=S[srcOf(c).key]; if(st.state!=='ok') return null; if(st.data.errors[row]) return undefined; return st.data.rows[row].filter(x=>x.clinic===c); };
  const orphans=row=>sources.flatMap(s=>S[s.key].state==='ok'?(S[s.key].data.rows[row]||[]).filter(x=>!x.clinic):[]);
  const day=s=>{ const d=new Date(s); return (d.getMonth()+1)+'/'+d.getDate(); };

  function loginCard(src){
    const f=el('form','card login'); f.append(el('h2',null,src.name+'にログイン'),el('p','sub','全体の管理者のIDで入ってください。IDとパスワードは HUKU BASE と同じです。ほかのアプリのログインは変わりません。'));
    const mk=(label,type,ac)=>{ const l=el('label',null,label), i=el('input'); i.type=type; i.autocomplete=ac; i.required=true; l.append(i); f.append(l); return i; };
    const id=mk('ID','text','username'), pw=mk('パスワード','password','current-password'); id.autocapitalize='off';
    const err=el('p','err'); err.setAttribute('role','alert'); const b=el('button','btn','ログインする'); f.append(err,b);
    f.onsubmit=async e=>{ e.preventDefault(); b.disabled=true; err.textContent='';
      try{ const {error}=await src.own.auth.signInWithPassword({email:await emailOf(src,id.value),password:pw.value.length<8?pw.value+'#hukubase':pw.value});
        if(error) throw new Error(/Invalid/.test(error.message)?'IDかパスワードが違います':error.message);
        const who=await whoIs(src.own);
        if(!who||!who.full){ await src.own.auth.signOut({scope:'local'}); throw new Error((who?who.name+' は':'')+'全体の管理者ではないので、この画面を見られません'); }
        S[src.key].state='loading'; draw(); await open(src); draw(); }
      catch(e2){ err.textContent=e2.message; b.disabled=false; } };
    return f;
  }

  function draw(){
    // ログインの途中で書きかけの文字を消さないよう、状態が同じカードはそのまま残す
    const no=$('#notices');
    sources.forEach(src=>{ const st=S[src.key], sig=st.state+(st.msg||'')+(st.name||''); let box=no.querySelector('[data-k="'+src.key+'"]');
      if(!box){ box=el('div'); box.dataset.k=src.key; no.append(box); }
      if(box.dataset.sig===sig) return; box.dataset.sig=sig; box.replaceChildren();
      if(st.state==='login') box.append(loginCard(src));
      if(st.state==='denied') box.append(el('p','card warn',src.name+'：今は「'+st.name+'」でログインしています。この画面を見られるのは全体の管理者だけなので、下から入り直してください。'),loginCard(src));
      if(st.state==='error') box.append(el('p','card warn',src.name+'：読めませんでした（'+st.msg+'）。「更新」を押すか、下から入り直してください。'),loginCard(src));
    });
    const t=$('#grid'); t.replaceChildren();
    const h=el('tr'); h.append(el('th',null,'')); clinics.forEach(c=>{ const th=el('th',null,c.name); th.scope='col'; h.append(th); }); const thead=el('thead'); thead.append(h); t.append(thead);
    const tb=el('tbody');
    ROWS.forEach(r=>{ const tr=el('tr'), th=el('th'); th.scope='row'; th.append(el('span','ic',r.icon),el('span','lb',r.label),el('small',null,r.hint)); tr.append(th);
      clinics.forEach(c=>{ const td=el('td'), xs=items(c.key,r.key);
        if(xs===null) td.append(el('span','na',S[srcOf(c.key).key].state==='loading'?'…':'—'));
        else if(xs===undefined) td.append(el('span','ng','読めません'));
        else{ const b=el('button','num'+(xs.length?' has':''),String(xs.length)); b.setAttribute('aria-label',c.name+' '+r.label+' '+xs.length+'件'); const on=sel&&sel.c===c.key&&sel.r===r.key; b.setAttribute('aria-pressed',String(!!on)); b.onclick=()=>{ sel=on?null:{c:c.key,r:r.key}; draw(); if(sel) $('#detail').scrollIntoView({block:'nearest'}); }; td.append(b); }
        tr.append(td); }); tb.append(tr); });
    // AI係（動いているか）
    const tr=el('tr'), th=el('th'); th.scope='row'; th.append(el('span','ic','🤖'),el('span','lb','AI係'),el('small',null,'3分以内に動いた合図があるか')); tr.append(th);
    clinics.forEach(c=>{ const st=S[srcOf(c.key).key], td=el('td'); if(st.state!=='ok') td.append(el('span','na','—')); else if(st.data.errors.aiSeen) td.append(el('span','ng','読めません'));
      else{ const ok=st.data.aiSeen&&Date.now()-new Date(st.data.aiSeen)<180000; td.append(el('span',ok?'ok':'ng',ok?'動作中':'停止')); } tr.append(td); }); tb.append(tr);
    t.append(tb);

    const d=$('#detail'); d.replaceChildren();
    if(sel){ const c=clinics.find(x=>x.key===sel.c), r=ROWS.find(x=>x.key===sel.r), xs=items(sel.c,sel.r)||[];
      d.append(el('h2',null,c.name+'：'+r.label+'（'+xs.length+'件）'));
      const url=r.open==='shift'?c.shift:c.app+r.open;
      const bd=S[srcOf(c.key).key].board;
      if(url&&r.open!=='shift'&&!DEMO&&!(bd&&bd.full)) d.append(el('p','warn',bd
        ?'掲示板アプリは、今「'+bd.name+'」でログインしています。このまま開いても、管理者用の中身は出ません。開いた先の右上の丸い印（マイページ）を押し、「ログアウト」してから、全体の管理者のIDで入り直してください。'
        :'開いた先で、全体の管理者のIDでログインしてください。'));
      if(url&&r.tip) d.append(el('p','sub',r.tip));
      if(url){ const a=el('a','btn',c.name+'のアプリで開く'); a.href=url; a.target='_blank'; a.rel='noopener'; d.append(a); } else d.append(el('p','sub','この院のシフトアプリは、まだ本番になっていません。'));
      if(!xs.length) d.append(el('p','sub','いま待っているものはありません。'));
      const ul=el('ul'); xs.slice(0,50).forEach(x=>{ const li=el('li'); li.append(el('time',null,day(x.at)),el('b',null,x.title)); if(x.sub) li.append(el('span',null,x.sub)); ul.append(li); }); d.append(ul);
      if(xs.length>50) d.append(el('p','sub','古い順に50件まで出しています。残りはアプリで見てください。')); }
    d.hidden=!sel;

    const o=$('#orphans'); o.replaceChildren(); const list=ROWS.map(r=>[r,orphans(r.key).length]).filter(x=>x[1]);
    o.hidden=!list.length; if(list.length) o.append(el('b',null,'上の表に入っていないもの'),el('p','sub','管理者が「本部」として聞いた質問、3院共通のマニュアル、2つの院に所属する人の分など、どの院か1つに決められないものです。'),el('p',null,list.map(([r,n])=>r.label+' '+n+'件').join('　／　')));
    const at=sources.map(s=>S[s.key].at).filter(Boolean).sort((a,b)=>a-b)[0];
    $('#at').textContent=at?at.getHours()+':'+String(at.getMinutes()).padStart(2,'0')+' 時点':'読んでいます…';
  }

  if(DEMO) $('#demo').hidden=false;
  else sources.forEach(s=>{ const mk=auth=>window.supabase.createClient(s.url,s.anon,{auth,global:{fetch:readOnlyFetch((i,o)=>fetch(i,o))}});
    s.shared=mk({}); s.own=mk({storageKey:'hukubase-admin-'+s.key}); });
  $('#reload').onclick=refresh;
  // アプリから戻ってきたら読み直す（ログインの途中のときは、書きかけを消さないよう何もしない）
  document.addEventListener('visibilitychange',()=>{ if(!document.hidden&&sources.every(s=>S[s.key].state==='ok')) refresh(); });
  refresh();
})();
