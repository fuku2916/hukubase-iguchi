// トップページのログイン。
// 方針（2026-12-07 院長）：ID とパスワードを聞くのは、トップページだけ。
// 各アプリは、開くときに「トップページでログインしたスタッフか」を確かめる。ログインしていなければ、ここへ案内する（?back=戻る場所）。
// ・本番（fuku2916.github.io）：HUKU BASE と同じ名簿でログインする（ID とパスワードの決まりも同じ）。
// ・見本（このパソコン・院内のLAN）：本物の名簿には、つながない。何を入れても入れる。
(function(){
  const LOCAL=/^(localhost$|127\.|192\.168\.|10\.)/.test(location.hostname);
  const KEY='portal_mock_login';
  const BASE=CLINIC.root+'board/';   // HUKU BASE（はじめての設定は、ここでする）
  const DOMAIN=CLINIC.domain, SUFFIX='#hukubase';   // HUKU BASE と同じ決まり
  // 戻る場所は、同じ住所の中の道だけを受けつける（外のサイトへは飛ばさない）
  const back=(()=>{ const b=new URLSearchParams(location.search).get('back'); return b&&/^\/[^\/\\]/.test(b)?b:null; })();
  const goBack=()=>{ if(back) location.replace(back); };

  // ── ID から、名簿の中の名前（メールの形）を作る。HUKU BASE の signIn と同じ ──
  const kanaKey=s=>s.normalize('NFKC').replace(/\s+/g,'').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60));
  async function kanaEmail(name){
    const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(kanaKey(name)));
    const hex=[...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('');
    return 'kana-'+hex.slice(0,16)+'@'+DOMAIN;
  }
  const realPw=pw=>pw.length<8?pw+SUFFIX:pw;
  async function signIn(db,loginId,password){
    const id=loginId.trim(); let email;
    if(/[^\x00-\x7f]/.test(id)) email=await kanaEmail(id);            // ひらがなの名前
    else if(id.includes('@')) email=id.toLowerCase();                  // メールアドレス（管理者など）
    else{ const {data}=await db.rpc('login_email',{lid:id}); email=data||(id.toLowerCase()+'@'+DOMAIN); }
    const {error}=await db.auth.signInWithPassword({email,password:realPw(password)});
    if(error) throw new Error(/Invalid/.test(error.message)?'IDかパスワードが違います':error.message);
  }

  function overlay(onSubmit){
    const inp='display:block;width:100%;box-sizing:border-box;font:inherit;font-size:19px;padding:12px;border:2px solid #cfd6dc;border-radius:12px;margin-top:4px';
    const ov=document.createElement('div'); ov.id='loginOv';
    ov.style.cssText='position:fixed;inset:0;z-index:99;background:#EAF3EC;display:flex;align-items:center;justify-content:center;padding:18px;overflow:auto';
    ov.innerHTML='<form id="loginForm" style="box-sizing:border-box;background:#fff;border-radius:20px;padding:22px 18px;width:100%;max-width:380px;box-shadow:0 2px 8px rgba(0,0,0,.12)">'
      +'<h1 style="font-size:24px;margin:0 0 6px">ログイン</h1>'
      +'<p style="margin:0 0 10px;line-height:1.6">'+(back?'ログインすると、もとの画面に戻ります。':'ここで1回ログインすると、どのアプリも使えます。')+'</p>'
      +'<label style="display:block;font-weight:700;margin-top:8px">ID<input id="lgId" autocomplete="username" autocapitalize="off" style="'+inp+'"></label>'
      +'<label style="display:block;font-weight:700;margin-top:10px">パスワード<input id="lgPw" type="password" autocomplete="current-password" style="'+inp+'"></label>'
      +'<p id="lgErr" role="alert" style="color:#C62828;font-weight:700;margin:10px 0 0;min-height:1.4em"></p>'
      +'<button id="lgBtn" type="submit" style="display:block;width:100%;font:inherit;font-size:19px;font-weight:800;border:0;border-radius:16px;padding:16px;background:#1F5F3F;color:#fff;margin-top:6px;cursor:pointer">ログインする</button>'
      +(LOCAL?'<p style="color:#666;font-size:13px;line-height:1.6;margin:12px 0 0">※ 見本です。何を入れても入れます。本物のパスワードは、入れないでください。</p>'
             :'<p style="color:#666;font-size:14px;line-height:1.7;margin:12px 0 0">ID とパスワードは、HUKU BASE と同じです。<br>はじめての人は、ID に「ひらがなのフルネーム」、パスワードに「0000」を入れます。</p>'
              +(back?'':'<p style="margin:10px 0 0"><a id="lgSkip" href="#" style="color:#666;font-size:14px">ログインしないで、見本を見る</a></p>'))
      +'</form>';
    document.body.appendChild(ov);
    const err=ov.querySelector('#lgErr'), btn=ov.querySelector('#lgBtn');
    ov.querySelector('#loginForm').onsubmit=async e=>{ e.preventDefault(); err.textContent=''; btn.disabled=true; btn.textContent='確かめています…';
      try{ await onSubmit(ov.querySelector('#lgId').value,ov.querySelector('#lgPw').value,ov); }
      catch(er){ err.textContent=String(er.message||er); btn.disabled=false; btn.textContent='ログインする'; } };
    const sk=ov.querySelector('#lgSkip'); if(sk) sk.onclick=e=>{ e.preventDefault(); ov.remove(); };
  }
  const whenBody=f=>{ if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',f); else f(); };

  if(LOCAL){
    const get=()=>{ try{ return localStorage.getItem(KEY); }catch(e){ return null; } };
    window.mockLogout=()=>{ try{ localStorage.removeItem(KEY); }catch(e){} location.href=location.pathname; };
    if(get()){ goBack(); return; }
    whenBody(()=>overlay(async(id,pw,ov)=>{ try{ localStorage.setItem(KEY,id.trim()||'見本'); }catch(er){} if(back) goBack(); else ov.remove(); }));
    return;
  }

  // ── 本番 ──（HB＝hb.js。このファイルより後に読みこまれるので、ページが読み終わってから動く）
  whenBody(async()=>{
    if(typeof HB==='undefined') return;   // hb.js の HB は const なので、window.HB では見えない
    if(await HB.ready){ goBack(); return; }
    overlay(async(id,pw)=>{
      if(!id.trim()||!pw) throw new Error('ID とパスワードを入れてください');
      await signIn(HB.db,id,pw);
      // はじめての人（自分の ID とパスワードを、まだ決めていない人）は、HUKU BASE で決めてから戻ってくる
      let setup=false;
      try{ const u=(await HB.db.auth.getSession()).data.session.user.id;
           const r=await HB.db.from('profiles').select('needs_setup').eq('id',u).maybeSingle(); setup=!!(r.data&&r.data.needs_setup); }catch(e){}
      if(setup){ location.href=BASE; return; }
      if(back) goBack(); else location.replace(location.pathname);
    });
  });
})();
