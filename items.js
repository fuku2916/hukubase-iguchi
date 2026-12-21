// 申請・Q&A の画面の下に、管理者が足した項目（portal_items 表）を出す。管理者には「追加・直す・削除」のボタンも出す。
// 使い方：<script src="items.js"></script> を hb.js のあとに置き、<div id="moreItems" data-s="apply"></div> を置く。
(async()=>{
  const box=document.getElementById('moreItems'); if(!box||typeof HB==='undefined') return;
  const S=box.dataset.s;
  const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const safeUrl=u=>{u=String(u||'').trim();return /^(https:\/\/|[a-z0-9][a-z0-9._\-\/]*(\.html)?([?#].*)?$)/i.test(u)?u:''};
  try{
    if(!(await HB.ready)) return;
    const [me,rows]=await Promise.all([HB.me(),HB.db.from('portal_items').select('*').eq('section',S).order('sort_order').order('created_at').then(HB.must)]);
    const admin=!!(me&&me.role==='admin');
    if(!rows.length&&!admin) return;
    box.innerHTML=(rows.length?'<div class="sec">そのほか</div>':'')+rows.map(x=>{const u=safeUrl(x.url);
      return `<a class="row" href="${u?esc(u):'list.html?s='+S+'&id='+x.id}"><span class="ic">${esc(x.icon||'📄')}</span><span><div class="tt">${esc(x.title)}</div>${x.body&&u?`<small>${esc(x.body)}</small>`:''}</span></a>`}).join('')
      +(admin?`<a class="row" href="list.html?s=${S}" style="background:#F3F4F6"><span class="ic">✏️</span><span><div class="tt">この欄の項目を追加・直す・削除（管理者）</div></span></a>`:'');
  }catch(e){console.warn('items',e)}
})();
