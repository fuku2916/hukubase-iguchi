// 本番のアプリの「住所」。同じリポジトリの中（掲示板＝board/、お薬検索＝okusuri/、シフト管理＝shift/）。
// 設定は clinic.js
const LINKS=(()=>{
  const BASE=CLINIC.root+'board/';
  const SHIFT=CLINIC.shiftUrl||(CLINIC.root+'shift/');
  const UNIT={'クラーク':'clerk','ナース':'nurse','ドクター':'doctor'};
  const unit=()=>(typeof RM!=='undefined'&&RM.me&&UNIT[RM.me.unit])||'';
  return {
    board:()=>BASE+'#/b/'+CLINIC.boardMine,
    boardAll:()=>BASE+'#/b/'+CLINIC.boardAll,
    boardOf:id=>BASE+'#/b/'+id,
    post:id=>BASE+'#/p/'+id,
    manual:()=>BASE+'#/manual',
    baseMsg:()=>BASE+'#/msg',
    shift:()=>SHIFT+(unit()?(SHIFT.includes('?')?'&':'?')+'unit='+unit():''),
    timecard:()=>CLINIC.tcUrl||SHIFT,
  };
})();
