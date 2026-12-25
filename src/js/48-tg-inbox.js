// 📨 חשבוניות מבוט הטלגרם (25/12/2026, בקשת המשתמש) — מנהל. השרת: functions/acct-inbox.js (acctTg / acctTgHook).
// adminSettings/acctInbox מגיע חי מהמאזין של adminSettings (05) ⇒ tiCard. "אישור" = מושך את הקבצים ופותח את חלון הייבוא (46);
// מזהה ההוצאה = 'tg'+מזהה ההודעה, ולכן שמירה חוזרת לא מכפילה. רק מה שנשמר או נמחק יורד מהרשימה.
let _tiD=null,_tiBusy=false,_tiUrl='';
const TI_MAX=20;
const _tiItems=()=>Object.entries(_tiD?.items||{}).map(([id,x])=>({id,...x})).sort((a,b)=>a.at-b.at);
async function _tiCall(q){
  const{httpsCallable}=window._fb;
  try{return(await httpsCallable(window._fbFunctions,'acctTg',{timeout:60000})(q)).data||{err:'net'};}
  catch(e){return{err:/permission/.test(e?.code||'')?'perm':/not-found/.test(e?.code||'')?'setup':'net'};}
}
const _tiErr=e=>({setup:'השרת עוד לא הותקן',perm:'למנהל בלבד',busy:'הבוט כבר מחובר לשירות אחר',token:'הגדרות הטלגרם חסרות בשרת',tg:'טלגרם לא ענה — נסה שוב',gone:'הקובץ כבר לא ברשימה',size:'הקובץ גדול מדי'})[e]||'אין תשובה מהשרת — נסה שוב';
function _tiHtml(){
  const l=_tiItems(),on=!!_tiD?.uid,b='class="btn" style="font-size:12px;padding:4px 10px"';
  const list=l.length?`<button class="btn primary" id="ti-go" style="width:100%;font-size:13px" onclick="tiOpen()" ${_tiBusy?'disabled':''}>📨 ${l.length===1?'חשבונית אחת ממתינה':l.length+' חשבוניות ממתינות'} לאישור</button>`:'';
  if(on)return list+`<div style="font-size:12px;color:var(--txt2);margin-top:6px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span>${l.length?'':'📨 אין חשבוניות ממתינות. שולחים לבוט בטלגרם PDF או צילום. '}טלגרם מחובר: <b>${esc(_tiD.name||'')}</b></span><button ${b} onclick="tiUnlink()">נתק</button></div>`;
  return list+`<details open><summary style="font-size:13px;font-weight:600;cursor:pointer">📨 קבלת חשבוניות מטלגרם</summary><div style="font-size:12px;color:var(--txt2);margin:6px 0">חשבוניות הוצאה נכנסות רק דרך הבוט: שולחים או משתפים, והן מחכות כאן לאישור. מחברים פעם אחת, מהטלפון שממנו שולחים.</div>
    ${_tiUrl?`<a class="btn primary" style="display:block;text-align:center;text-decoration:none;font-size:13px" href="${esc(_tiUrl)}" target="_blank" rel="noopener">פתח את הבוט ולחץ Start</a><div style="font-size:12px;color:var(--txt2);margin-top:6px">הקישור תקף 15 דקות ולפעם אחת. אל תעביר אותו לאף אחד. <button ${b} onclick="tiCopy()">📋 העתק</button></div>`:`<button class="btn" id="ti-link" style="font-size:13px" onclick="tiLink()">🔗 חבר את הטלגרם שלי</button>`}</details>`;
}
function tiCard(){const el=document.getElementById('ti-box');if(el)el.innerHTML=_tiHtml();}
function _tiSet(d){if(d?.uid&&_tiUrl){_tiUrl='';showToast('✅ הטלגרם חובר');}_tiD=d||{};tiCard();}
async function tiLink(){
  const b=document.getElementById('ti-link');if(b){b.disabled=true;b.textContent='⏳ מתחבר…';}
  const r=await _tiCall({a:'link'});
  if(r.ok&&/^https:\/\/t\.me\//.test(r.url))_tiUrl=r.url;else showToast('⚠ '+_tiErr(r.err),'var(--red-txt)',6000);
  tiCard();
}
async function tiCopy(){try{await navigator.clipboard.writeText(_tiUrl);showToast('📋 הקישור הועתק');}catch(e){prompt('העתק את הקישור:',_tiUrl);}}
async function tiUnlink(){
  if(!await showConfirm('ניתוק הטלגרם','הבוט יפסיק לקבל חשבוניות. מה שכבר ממתין יישאר ברשימה, וההתראות הרגילות ימשיכו.','נתק','חזור'))return;
  const r=await _tiCall({a:'unlink'});showToast(r.ok?'✅ נותק':'⚠ '+_tiErr(r.err),r.ok?undefined:'var(--red-txt)');
}
async function tiOpen(){
  if(_tiBusy||_abBusy||S.user?.role!=='manager'||!_acD)return;
  const l=_tiItems().slice(0,TI_MAX),files=[];let bad='';_tiBusy=true;tiCard();
  try{for(const x of l){
    const b=document.getElementById('ti-go');if(b)b.textContent='⏳ מוריד '+(files.length+1)+' מתוך '+l.length;
    const r=await _tiCall({a:'file',id:x.id});if(!r.ok){bad=_tiErr(r.err);continue;}
    const s=atob(r.b64),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);
    const f=new File([u],x.n||'קובץ',{type:x.t});f._tg=x.id;f._cap=x.cap||'';files.push(f);
  }}finally{_tiBusy=false;tiCard();}
  if(bad)showToast('⚠ '+(l.length-files.length)+' קבצים לא ירדו: '+bad,'var(--amber-txt)',7000);
  if(files.length)await acBulk({files,value:''});
}
async function _tiDone(ids){
  if(!ids.length)return;const r=await _tiCall({a:'done',ids});
  if(!r.ok)showToast('⚠ ההוצאות נשמרו, אבל עוד מופיעות כממתינות. אפשר למחוק אותן מהרשימה.','var(--amber-txt)',7000);
}
async function tiDrop(i){
  const r=_abR[i];if(!r?.f._tg||_abBusy)return;
  if(!await showConfirm('מחיקה מהממתינות','למחוק את "'+esc(r.f.name)+'" מהרשימה בלי לרשום הוצאה? ההודעה בטלגרם נשארת.','מחק','חזור'))return;
  const q=await _tiCall({a:'done',ids:[r.f._tg]});if(!q.ok){showToast('⚠ '+_tiErr(q.err),'var(--red-txt)');return;}
  r.on=false;r.f._tg='';document.getElementById('ab-'+i)?.remove();_abR.forEach(_abNote);_abSum();showToast('🗑 נמחק מהרשימה');
}
