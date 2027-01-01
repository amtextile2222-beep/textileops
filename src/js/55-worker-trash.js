// ═══ 🗑 סל מחזור לעובדים (01/01/2027, בקשת המשתמש) ═══
// "מחק" ⇒ updateCredentials {trashWorker}: הכרטיס עובר ל-adminSettings/workerTrash.items[id] = {w,at,by,byName,toks} והעובד נחסם מיד.
// "↩ שחזר" מחזיר את אותו כרטיס עם אותו מזהה ⇒ הרשאות, סיסמה, פנים והיסטוריה מתחברים מחדש. אחרי 30 יום השרת מוחק סופית
// (functions/worker-trash.js). הרשימה מגיעה מהמאזין של adminSettings (05) — בזיכרון בלבד.
const WT_DAYS=30;
let _wTrash={},_wtBusy=false;
const _WT_ERR={'trash-active':'יש לו משימה פעילה — סיים אותה קודם','trash-self':'אי אפשר למחוק את עצמך','trash-none':'העובד כבר לא נמצא שם — רענן את הדף',
  'trash-exists':'העובד כבר קיים ברשימה','trash-user':'יש עובד אחר עם אותו שם משתמש — שנה לו את שם המשתמש ונסה שוב'};
async function _wtCall(action,id){
  if(!S.fbConnected||!navigator.onLine){alert('אין חיבור לשרת — נסה שוב כשהעיגול ירוק');return null;}
  if(_wtBusy)return null;_wtBusy=true;
  try{return(await window._fb.httpsCallable(window._fbFunctions,'updateCredentials')({action,targetId:id})).data||{};}
  catch(e){alert('❌ '+(action==='trashWorker'?'המחיקה לא בוצעה: ':'השחזור לא בוצע: ')+(_WT_ERR[e.message]||e.message));return null;}
  finally{_wtBusy=false;}
}
async function delWorker(id){
  const w=S.workers.find(x=>x.id===id);if(!w)return;
  if(S.activeTasks.some(t=>t.workerId===id)){alert('לא ניתן למחוק עובד עם משימה פעילה — סיים את המשימה תחילה');return;}
  if(!await showConfirm('🗑 מחיקת עובד',`למחוק את <b>${esc(w.name)}</b>?\nהגישה נחסמת מיד. אפשר לשחזר הכול במשך ${WT_DAYS} יום מהרשימה "עובדים שנמחקו".`,'מחק'))return;
  if(!await _wtCall('trashWorker',id))return;
  S.workers=S.workers.filter(x=>x.id!==id);saveLS();renderAdmin();
  showToast('🗑 '+w.name+' הועבר ל"עובדים שנמחקו"');
}
async function restoreWorker(id){
  const it=_wTrash[id];if(!it)return;
  if(!await showConfirm('↩ שחזור עובד',`להחזיר את <b>${esc(it.w?.name||'')}</b> עם כל ההגדרות, הסיסמה וההיסטוריה?`,'שחזר'))return;
  const r=await _wtCall('restoreWorker',id);if(!r)return;
  delete _wTrash[id];renderAdmin();
  showToast('✅ '+(r.name||'העובד')+' שוחזר','var(--green-txt)');
}
function _wtHtml(){
  const l=Object.entries(_wTrash).filter(([,x])=>x&&x.w).sort((a,b)=>b[1].at-a[1].at);if(!l.length)return '';
  return `<details style="margin-top:12px;border-top:1px solid var(--brd);padding-top:10px"${_wtOpen?' open':''} ontoggle="_wtOpen=this.open"><summary style="cursor:pointer;font-size:13px;font-weight:600">🗑 עובדים שנמחקו (${l.length})</summary>`+
    l.map(([id,x])=>{const left=Math.max(0,Math.ceil(WT_DAYS-(Date.now()-x.at)/864e5));
      return `<div class="row"><div style="flex:1;min-width:0"><div style="font-size:13px;font-weight:500">${esc(x.w.name)}</div>
      <div style="font-size:12px;color:var(--txt3)">נמחק ${esc(new Date(x.at).toLocaleDateString('he-IL'))}${x.byName?' ע"י '+esc(x.byName):''} · ${left?'נמחק סופית בעוד '+left+' ימים':'נמחק סופית הלילה'}</div></div>
      <button class="btn" style="font-size:12px;padding:5px 10px" onclick="restoreWorker('${escj(id)}')">↩ שחזר</button></div>`;}).join('')+'</details>';
}
let _wtOpen=false;
