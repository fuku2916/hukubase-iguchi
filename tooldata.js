// 薬のツールのデータを読みこむ。
// ・見本（このパソコン・院内のLAN）では、となりに置いたファイルをそのまま読む。
// ・本番（fuku2916.github.io）では、HUKU BASE にログインした職員だけが読める置き場所（Supabase の tools-data）から読む。
//   添付文書の文は院内でしか使えないので、公開の置き場所（GitHub）には、データを置かない。
// データを入れかえたときは、ページ側の v（版の番号）を1つ上げる。スマホは、版ごとに中身を覚えておく（2回めから速い）。
window.TOOLDATA=(function(){
  const LOCAL=/^(localhost$|127\.|192\.168\.|10\.)/.test(location.hostname)||location.protocol==='file:';
  const BUCKET='tools-data', LOGIN=CLINIC.root+'board/';
  const SB='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';
  const addText=t=>{ const s=document.createElement('script'); s.text=t; document.head.appendChild(s); };
  const addSrc=u=>new Promise((ok,ng)=>{ const s=document.createElement('script'); s.src=u; s.onload=ok; s.onerror=()=>ng(new Error('読みこめませんでした：'+u)); document.head.appendChild(s); });
  // スマホの中の覚え書き（IndexedDB）。使えないときは、毎回読みこむだけ
  const idb=()=>new Promise(ok=>{ try{ const r=indexedDB.open('portal_tooldata',1); r.onupgradeneeded=()=>r.result.createObjectStore('f'); r.onsuccess=()=>ok(r.result); r.onerror=()=>ok(null); }catch(e){ ok(null); } });
  const cget=async k=>{ const d=await idb(); if(!d) return null; return new Promise(ok=>{ try{ const q=d.transaction('f').objectStore('f').get(k); q.onsuccess=()=>ok(q.result||null); q.onerror=()=>ok(null); }catch(e){ ok(null); } }); };
  const cput=async(k,v)=>{ const d=await idb(); if(!d) return; try{ d.transaction('f','readwrite').objectStore('f').put(v,k); }catch(e){} };
  const cdrop=async()=>{ try{ indexedDB.deleteDatabase('portal_tooldata'); }catch(e){} };
  let box=null;
  function say(html){ if(!box){ box=document.createElement('div'); box.className='hint'; box.style.cssText='margin:12px 0;padding:14px;background:#fff;border-radius:14px;line-height:1.7';
      const w=document.querySelector('.wrap')||document.body; w.insertBefore(box,w.firstChild); }
    if(html===null){ box.remove(); box=null; } else box.innerHTML=html; }
  let st=null;   // ログインのあとの、つなぎ先と、その人の番号
  async function one(f){
    const key=st.uid+'|'+f.n; let c=await cget(key);
    if(!c||c.v!==f.v){
      const r=await st.db.storage.from(BUCKET).download(f.n);
      if(r.error) throw new Error(f.n+'：'+(r.error.message||'読みこめませんでした'));
      c={v:f.v,t:await r.data.text()}; cput(key,c);
    }
    addText(c.t);
  }
  // あとから足すデータ（用法・用量など。開いたときにだけ読む）。load のあとで呼ぶ。読めたら true
  async function more(files){
    try{ for(const f of files){ if(LOCAL) await addSrc(f.n+'?v='+f.v); else{ if(!st) return false; await one(f); } } return true; }catch(e){ return false; }
  }
  async function load(files){
    try{
      if(LOCAL){ for(const f of files) await addSrc(f.n+'?v='+f.v); }
      else{
        say('データを読みこんでいます…');
        if(!window.supabase) await addSrc(SB);
        if(!window.HB) await addSrc('hb.js?v=8');
        if(!(await HB.ready)){ cdrop();
          say('🔑 <b>HUKU BASE にログインすると使えます</b><br>このスマホ（パソコン）で HUKU BASE にログインしてから、もう一度この画面を開いてください。<br><a class="big-btn" href="'+LOGIN+'" style="display:block;text-align:center;margin-top:10px;padding:12px;text-decoration:none">HUKU BASE でログインする</a>'); return false; }
        st={db:HB.db,uid:await HB.uid()};
        for(const f of files) await one(f);
        say(null);
      }
      const m=document.getElementById('main-code'); if(m) addText(m.textContent);
      return true;
    }catch(e){ say('⚠️ データを読みこめませんでした。電波のよい所で、もう一度開いてください。<br><small>'+String(e.message||e).replace(/</g,'&lt;')+'</small>'); return false; }
  }
  return {load,more,LOCAL};
})();
