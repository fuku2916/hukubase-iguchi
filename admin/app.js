// 理事長用「3院まとめ」と、分院長用（1つの院だけ）。見るだけ。直すときは、各院のアプリを開く。
// どちらになるかは config.js の only で決まる（only＝その院だけ）
(()=>{
  const {clinics,sources,only,title,menu,trial,idleMinutes}=window.ADMIN_CONFIG, {ROWS,readOnlyFetch,load}=window.ADMIN_CORE;
  const DEMO=new URLSearchParams(location.search).get('demo')==='1';
  const $=s=>document.querySelector(s);
  const el=(tag,cls,text)=>{ const e=document.createElement(tag); if(cls) e.className=cls; if(text!=null) e.textContent=text; return e; };
  const S={}; sources.forEach(s=>S[s.key]={state:'loading'});   // loading / login / denied / error / ok
  // 開いている院と項目。アプリへ行って戻ってきても、同じ所が開くように覚えておく（このタブだけ）
  let sel=null; const SEL='hukubase-admin-sel'+(only?'-'+only:'');
  const pick=v=>{ sel=v; try{ v?sessionStorage.setItem(SEL,JSON.stringify(v)):sessionStorage.removeItem(SEL); }catch(e){} };
  try{ const v=JSON.parse(sessionStorage.getItem(SEL)); if(v&&clinics.some(c=>c.key===v.c)&&ROWS.some(r=>r.key===v.r)) sel=v; }catch(e){}

  // ログイン（決まりは HUKU BASE と同じ）
  const kana=s=>s.normalize('NFKC').replace(/\s+/g,'').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60));
  async function emailOf(src,id){
    id=id.trim();
    if(/[^\x00-\x7f]/.test(id)){ const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(kana(id)));
      return 'kana-'+[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,16)+'@'+src.domain; }
    if(id.includes('@')) return id.toLowerCase();
    const {data}=await src.db.rpc('login_email',{lid:id}); return data||id.toLowerCase()+'@'+src.domain;
  }
  // だれでログインしているか。full＝この画面を見てよい人（理事長用は全体の管理者。分院長用は、その院の管理者も）
  const WHO=only?clinics[0].name+'の管理者':'全体の管理者';
  async function whoIs(db){
    const {data:{session}}=await db.auth.getSession(); if(!session) return null;
    const {data:me,error}=await db.from('profiles').select('*').eq('id',session.user.id).maybeSingle();
    if(error) throw new Error(error.message);
    const admin=!!me&&me.role==='admin'&&me.active; let full=admin&&me.admin_all!==false;
    if(admin&&!full&&only){ const r=await db.from('board_members').select('board_id, boards!inner(name)').eq('user_id',me.id); if(r.error) throw new Error(r.error.message);
      full=r.data.some(m=>window.ADMIN_CORE.clinicOf(m.boards.name)===only); }   // 分院長用は、その院の管理者も見てよい
    return {db,uid:session.user.id,name:(me&&me.display_name)||'登録のない人',full};
  }
  // 操作がないときの自動ログアウト。最後に操作した時刻を、ログインしている人のIDと一緒に端末へ書いておく（画面を閉じても残る）
  // ID も見るのは、あとから別の人が掲示板にログインしたとき、その人を巻きこまないため。管理画面を通らない人には、この印が付かない
  const LAST=src=>'hukubase-admin-last-'+src.key;
  const touch=src=>{ if(S[src.key].uid) try{ localStorage.setItem(LAST(src),JSON.stringify({t:Date.now(),uid:S[src.key].uid})); }catch(e){} };
  const expired=(src,uid)=>{ if(!(idleMinutes>0)) return false; try{ const v=JSON.parse(localStorage.getItem(LAST(src))); return !!v&&v.uid===uid&&Date.now()-v.t>=idleMinutes*60000; }catch(e){ return false; } };
  async function logout(src,note){
    const st=S[src.key]; Object.assign(st,{state:'login',data:null,name:null,uid:null,note}); pick(null); clinics.filter(c=>src.clinics.includes(c.key)).forEach(c=>pinMark(c,false)); draw();   // 先に画面から消す
    localStorage.removeItem(LAST(src)); Object.keys(localStorage).filter(k=>k.startsWith('portal_cache_')).forEach(k=>localStorage.removeItem(k));
    try{ await src.db.auth.signOut({scope:'local'}); }catch(e){}
    localStorage.removeItem('sb-'+new URL(src.url).hostname.split('.')[0]+'-auth-token');   // 電波がなくても、この端末からは必ず消す
  }
  const IDLE_NOTE=idleMinutes+'分間操作がなかったので、自動でログアウトしました。';
  // 画面が見えているときだけ確かめる（別のタブで掲示板などを使っている途中に、切ってしまわないため）
  const checkIdle=()=>{ if(!document.hidden) sources.forEach(s=>{ if(S[s.key].state==='ok'&&expired(s,S[s.key].uid)) logout(s,IDLE_NOTE); }); };
  // 12/29 の昼だけあった「この画面だけのログイン」が残っていたら、共通のログインへ移す
  async function moveOldLogin(src){
    const key='hukubase-admin-'+src.key; if(!localStorage.getItem(key)) return;
    try{ const old=src.make({storageKey:key,autoRefreshToken:false,detectSessionInUrl:false}), who=await whoIs(old);
      if(who&&who.full){ const {data:{session}}=await old.auth.getSession(); await become(src,session); } }
    finally{ localStorage.removeItem(key); }
  }
  // 掲示板などと共通のログインを、この人に入れかえる
  async function become(src,s){ const {error}=await src.db.auth.setSession({access_token:s.access_token,refresh_token:s.refresh_token}); if(error) throw new Error(error.message); }
  async function open(src){
    const st=S[src.key];
    try{
      if(DEMO){ Object.assign(st,{state:'ok',data:window.ADMIN_DEMO[src.key]}); return; }
      // ログインは掲示板などと同じ1つだけ。この画面で入った人が、「アプリで開く」の先でもそのままログインしている人になる
      await moveOldLogin(src);
      const {data:{session}}=await src.db.auth.getSession();
      if(session&&expired(src,session.user.id)){ await logout(src,IDLE_NOTE); return; }
      const who=await whoIs(src.db); st.name=who&&who.name; st.uid=null;
      if(!who||!who.full) clinics.filter(c=>src.clinics.includes(c.key)).forEach(c=>pinMark(c,false));
      if(!who){ st.state='login'; return; }
      if(!who.full){ st.state='denied'; return; }
      st.data=await load(src.db,src,only); st.state='ok'; st.note=null; st.uid=who.uid; touch(src);
    }catch(e){ st.state='error'; st.msg=String(e.message||e); }
    finally{ st.at=new Date(); }
  }
  async function refresh(){ sources.forEach(s=>{ if(S[s.key].state!=='ok') S[s.key].state='loading'; }); draw(); await Promise.all(sources.map(async s=>{ await open(s); draw(); })); }

  const srcOf=c=>sources.find(s=>s.clinics.includes(c));
  const items=(c,row)=>{ const st=S[srcOf(c).key]; if(st.state!=='ok') return null; if(st.data.errors[row]) return undefined; return st.data.rows[row].filter(x=>x.clinic===c); };
  const orphans=row=>sources.flatMap(s=>S[s.key].state==='ok'?(S[s.key].data.rows[row]||[]).filter(x=>!x.clinic):[]);
  const day=s=>{ const d=new Date(s); return (d.getMonth()+1)+'/'+d.getDate(); };

  function loginCard(src){
    const f=el('form','card login'); f.append(el('h2',null,src.name+'にログイン'),el('p','sub',WHO+'のIDで入ってください。IDとパスワードは HUKU BASE と同じです。「アプリで開く」の先の掲示板も、このIDに変わります。'));
    const mk=(label,type,ac)=>{ const l=el('label',null,label), i=el('input'); i.type=type; i.autocomplete=ac; i.required=true; l.append(i); f.append(l); return i; };
    const id=mk('ID','text','username'), pw=mk('パスワード','password','current-password'); id.autocapitalize='off';
    const err=el('p','err'); err.setAttribute('role','alert'); const b=el('button','btn','ログインする'); f.append(err,b);
    f.onsubmit=async e=>{ e.preventDefault(); b.disabled=true; err.textContent='';
      // 先に、残らない形でログインして本人を確かめる。全体の管理者のときだけ、共通のログインを入れかえる
      try{ const tmp=src.make({persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'hukubase-admin-check'}); const {data,error}=await tmp.auth.signInWithPassword({email:await emailOf(src,id.value),password:pw.value.length<8?pw.value+'#hukubase':pw.value});
        if(error) throw new Error(/Invalid/.test(error.message)?'IDかパスワードが違います':error.message);
        const who=await whoIs(tmp);
        if(!who||!who.full){ await tmp.auth.signOut({scope:'local'}); throw new Error((who?who.name+' は':'')+WHO+'ではないので、この画面を見られません'); }
        await become(src,data.session);
        S[src.key].state='loading'; draw(); await open(src); draw(); }
      catch(e2){ err.textContent=e2.message; b.disabled=false; } };
    return f;
  }

  // だれのIDで見ているか。ログアウトは、この端末のこのログインだけ（ほかの端末はそのまま）
  function whoCard(src,name){
    const b=el('div','card who'), p=el('p'); p.append(src.name+'：',el('b',null,name),' でログイン中'); b.append(p);
    const o=el('button','lnk','ログアウト'); o.onclick=async()=>{ o.disabled=true; await logout(src); };
    b.append(o); return b;
  }

  const UNITS=[['nurse','ナース'],['clerk','クラーク'],['doctor','ドクター']];   // シフトアプリの ?unit= の値
  // シフトアプリの「管理者PINを確かめた」印（このタブだけ・閉じると消える。シフトアプリが自分で付けるものと同じ）
  const pinMark=(c,on)=>{ if(!c.shiftPin) return; try{ sessionStorage.removeItem('fukumimi_admin_role_'+c.shiftPin); on?sessionStorage.setItem('fukumimi_admin_ok_'+c.shiftPin,'1'):sessionStorage.removeItem('fukumimi_admin_ok_'+c.shiftPin); }catch(e){} };
  // 押したときに、もう一度だれかを確かめる。管理者のときだけ印を付けて開く。違えば印を消して、ログインの案内を出す
  async function openShift(c,url,b){
    const src=srcOf(c.key); b.setAttribute('aria-disabled','true');
    try{ const who=await whoIs(src.db); if(!who||!who.full){ pinMark(c,false); await open(src); draw(); scrollTo(0,0); return; } pinMark(c,true); location.href=url; }
    catch(e){ pinMark(c,false); b.after(el('p','err','確かめられませんでした。電波のよいところで、もう一度押してください。')); }
    finally{ b.removeAttribute('aria-disabled'); }
  }
  function draw(){
    // ログインの途中で書きかけの文字を消さないよう、状態が同じカードはそのまま残す
    const no=$('#notices');
    sources.forEach(src=>{ const st=S[src.key], sig=st.state+(st.msg||'')+(st.note||'')+(st.name||''); let box=no.querySelector('[data-k="'+src.key+'"]');
      if(!box){ box=el('div'); box.dataset.k=src.key; no.append(box); }
      if(box.dataset.sig===sig) return; box.dataset.sig=sig; box.replaceChildren();
      if(st.state==='login'){ if(st.note) box.append(el('p','card warn',src.name+'：'+st.note)); box.append(loginCard(src)); }
      if(st.state==='ok'&&!DEMO) box.append(whoCard(src,st.name));
      if(st.state==='denied') box.append(el('p','card warn',src.name+'：今は「'+st.name+'」でログインしています。この画面を見られるのは'+WHO+'だけなので、下から入り直してください。'),loginCard(src));
      if(st.state==='error') box.append(el('p','card warn',src.name+'：読めませんでした（'+st.msg+'）。「更新」を押すか、下から入り直してください。'),loginCard(src));
    });
    const t=$('#grid'); t.replaceChildren();
    const h=el('tr'); h.append(el('th',null,'')); clinics.forEach(c=>{ const th=el('th',null,c.name); th.scope='col'; h.append(th); }); const thead=el('thead'); thead.append(h); t.append(thead);
    const tb=el('tbody');
    ROWS.forEach(r=>{ const tr=el('tr'), th=el('th'); th.scope='row'; th.append(el('span','ic',r.icon),el('span','lb',r.label),el('small',null,r.hint)); tr.append(th);
      clinics.forEach(c=>{ const td=el('td'), xs=items(c.key,r.key);
        if(xs===null) td.append(el('span','na',S[srcOf(c.key).key].state==='loading'?'…':'—'));
        else if(xs===undefined) td.append(el('span','ng','読めません'));
        else{ const b=el('button','num'+(xs.length?' has':''),String(xs.length)); b.setAttribute('aria-label',c.name+' '+r.label+' '+xs.length+'件'); const on=sel&&sel.c===c.key&&sel.r===r.key; b.setAttribute('aria-pressed',String(!!on)); b.onclick=()=>{ pick(on?null:{c:c.key,r:r.key}); draw(); if(sel) $('#detail').scrollIntoView({block:'nearest'}); }; td.append(b); }
        tr.append(td); }); tb.append(tr); });
    // AI係（動いているか）
    const tr=el('tr'), th=el('th'); th.scope='row'; th.append(el('span','ic','🤖'),el('span','lb','AI係'),el('small',null,'3分以内に動いた合図があるか')); tr.append(th);
    clinics.forEach(c=>{ const st=S[srcOf(c.key).key], td=el('td'); if(st.state!=='ok') td.append(el('span','na','—')); else if(st.data.errors.aiSeen) td.append(el('span','ng','読めません'));
      else{ const ok=st.data.aiSeen&&Date.now()-new Date(st.data.aiSeen)<180000; td.append(el('span',ok?'ok':'ng',ok?'動作中':'停止')); } tr.append(td); }); tb.append(tr);
    t.append(tb);

    const d=$('#detail'); d.replaceChildren();
    const ready=sel&&S[srcOf(sel.c).key].state==='ok';   // 読み終わるまでは出さない（「0件」に見えないように）
    if(ready){ const c=clinics.find(x=>x.key===sel.c), r=ROWS.find(x=>x.key===sel.r), xs=items(sel.c,sel.r)||[];
      d.append(el('h2',null,c.name+'：'+r.label+'（'+xs.length+'件）'));
      const url=r.open==='shift'?c.shift:c.app+r.open;
      if(url) d.append(el('p','sub','ブラウザの「戻る」（←）で、この画面に戻れます。'));
      if(url&&!DEMO) d.append(el('p','sub',r.open==='shift'?c.shiftTrial?'シフトアプリはまだ練習用で、架空のデータです。はじめの1回だけ、別のログインがあります。':'シフト表は職種ごとに分かれているので、見たい職種を押してください。':'「'+S[srcOf(c.key).key].name+'」のまま開きます。'));
      if(url&&r.tip) d.append(el('p','sub',r.tip));
      if(url&&r.open==='shift'&&!c.shiftTrial) UNITS.forEach(([u,n])=>{ const a=el('a','btn',c.name+'の'+n+'のシフトを開く'); a.href=url+'&unit='+u+'&go='+r.go; a.style.margin='0 8px 8px 0'; if(!DEMO) a.onclick=e=>{ e.preventDefault(); openShift(c,a.href,a); }; d.append(a); });   // 院・職種・画面まで住所で指定し、選ぶ画面を出さない
      else if(url){ const a=el('a','btn',c.name+'のアプリで開く'); a.href=url; d.append(a); } else d.append(el('p','sub','この院のシフトアプリは、まだ本番になっていません。'));
      if(!xs.length) d.append(el('p','sub','いま待っているものはありません。'));
      const ul=el('ul'); xs.slice(0,50).forEach(x=>{ const li=el('li'); li.append(el('time',null,day(x.at)),el('b',null,x.title)); if(x.sub) li.append(el('span',null,x.sub)); ul.append(li); }); d.append(ul);
      if(xs.length>50) d.append(el('p','sub','古い順に50件まで出しています。残りはアプリで見てください。')); }
    d.hidden=!ready;

    const o=$('#orphans'); o.replaceChildren(); const list=ROWS.map(r=>[r,orphans(r.key).length]).filter(x=>x[1]);
    o.hidden=!!only||!list.length; if(!o.hidden) o.append(el('b',null,'上の表に入っていないもの'),el('p','sub','管理者が「本部」として聞いた質問、3院共通のマニュアル、2つの院に所属する人の分など、どの院か1つに決められないものです。'),el('p',null,list.map(([r,n])=>r.label+' '+n+'件').join('　／　')));
    const at=sources.map(s=>S[s.key].at).filter(Boolean).sort((a,b)=>a-b)[0];
    $('#at').textContent=at?at.getHours()+':'+String(at.getMinutes()).padStart(2,'0')+' 時点':'読んでいます…';
  }

  const IDLE_FOOT=idleMinutes>0?idleMinutes+'分間操作がないと、自動でログアウトします。':'';
  document.title=only?title:title+'｜HUKUBASE 管理'; document.body.classList.toggle('clinic',!!only); $('#title').textContent=title; $('#trial').hidden=!trial; $('#grid').classList.toggle('one',clinics.length===1);
  $('#foot').textContent=only?'数字は見るだけです。数字を押すと中身が出て、答える・直す画面を開けます。'+IDLE_FOOT:'この画面は見るだけです。数字を押すと中身が出て、その院のアプリを開けます。きょうの出勤予定・勤務の偏り・月末の締めは、シフトアプリとつないでから加えます。'+IDLE_FOOT;
  if(menu){ const m=$('#menu'); m.hidden=false; m.append(el('h2',null,'仕事の画面を開く')); const g=el('div','menu');
    menu.forEach(x=>{ const a=el('a'); a.href=x.url; const s=el('span'); s.append(el('b',null,x.label),el('small',null,x.hint)); a.append(el('span','ic',x.icon),s); g.append(a); }); m.append(g); }
  if(DEMO) $('#demo').hidden=false;
  else sources.forEach(s=>{ s.make=auth=>window.supabase.createClient(s.url,s.anon,{auth,global:{fetch:readOnlyFetch((i,o)=>fetch(i,o))}}); s.db=s.make({}); });
  $('#reload').onclick=refresh;
  // アプリから戻ってきたら読み直す（ログインの途中のときは、書きかけを消さないよう何もしない）
  const again=()=>{ checkIdle(); if(!document.hidden&&sources.every(s=>S[s.key].state==='ok')) refresh(); };
  document.addEventListener('visibilitychange',again); addEventListener('pageshow',e=>{ if(e.persisted) again(); });
  if(!DEMO&&idleMinutes>0){ let last=0; const act=()=>{ if(Date.now()-last<2000) return; checkIdle(); last=Date.now(); sources.forEach(s=>{ if(S[s.key].state==='ok') touch(s); }); };
    ['pointerdown','keydown','wheel','touchmove','scroll'].forEach(e=>addEventListener(e,act,{passive:true,capture:true})); setInterval(checkIdle,5000); }
  refresh().then(()=>{ if(sel&&!$('#detail').hidden) $('#detail').scrollIntoView({block:'nearest'}); });
})();
