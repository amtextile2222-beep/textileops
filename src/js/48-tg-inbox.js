// 📨 חשבוניות מבוט הטלגרם (25/12/2026, בקשת המשתמש) — מנהל. השרת: functions/acct-inbox.js (acctTg / acctTgHook).
// adminSettings/acctInbox מגיע חי מהמאזין של adminSettings (05) ⇒ tiCard. "אישור" = מושך את הקבצים ופותח את חלון הייבוא (46);
// מזהה ההוצאה = 'tg'+מזהה ההודעה, ולכן שמירה חוזרת לא מכפילה. רק מה שנשמר או נמחק יורד מהרשימה.
// 📧 (28/12/2026) גם מהמייל: סקריפט בתיבת העסק (_tiScript) ⇒ acctMail ⇒ הקובץ נשלח לצ'אט עם הבוט ⇒ אותה רשימה.
let _tiD=null,_tiBusy=false,_tiUrl='',_tiMail=null;
const TI_MAX=20;
const _tiItems=()=>Object.entries(_tiD?.items||{}).map(([id,x])=>({id,...x})).sort((a,b)=>a.at-b.at);
async function _tiCall(q){
  const{httpsCallable}=window._fb;
  try{return(await httpsCallable(window._fbFunctions,'acctTg',{timeout:60000})(q)).data||{err:'net'};}
  catch(e){return{err:/permission/.test(e?.code||'')?'perm':/not-found/.test(e?.code||'')?'setup':'net'};}
}
const _tiErr=e=>({setup:'השרת עוד לא הותקן',perm:'למנהל בלבד',busy:'הבוט כבר מחובר לשירות אחר',token:'הגדרות הטלגרם חסרות בשרת',tg:'טלגרם לא ענה — נסה שוב',gone:'הקובץ כבר לא ברשימה',size:'הקובץ גדול מדי',nolink:'קודם מחברים את הטלגרם',action:'השרת עוד לא עודכן'})[e]||'אין תשובה מהשרת — נסה שוב';
function _tiHtml(){
  const l=_tiItems(),on=!!_tiD?.uid,b='class="btn" style="font-size:12px;padding:4px 10px"';
  const list=l.length?`<button class="btn primary" id="ti-go" style="width:100%;font-size:13px" onclick="tiOpen()" ${_tiBusy?'disabled':''}>📨 ${l.length===1?'חשבונית אחת ממתינה':l.length+' חשבוניות ממתינות'} לאישור</button>`:'';
  if(on)return list+`<div style="font-size:12px;color:var(--txt2);margin-top:6px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span>${l.length?'':'📨 אין חשבוניות ממתינות. שולחים לבוט בטלגרם PDF או צילום'+(_tiD.mail?', או למייל '+TI_ADDR:'')+'. '}טלגרם מחובר: <b>${esc(_tiD.name||'')}</b></span><button ${b} onclick="tiUnlink()">נתק</button></div>`+_tiMailHtml(b);
  return list+`<details open><summary style="font-size:13px;font-weight:600;cursor:pointer">📨 קבלת חשבוניות מטלגרם</summary><div style="font-size:12px;color:var(--txt2);margin:6px 0">חשבוניות הוצאה נכנסות דרך הבוט (ואחרי החיבור אפשר גם מהמייל): שולחים או משתפים, והן מחכות כאן לאישור. מחברים פעם אחת, מהטלפון שממנו שולחים.</div>
    ${_tiUrl?`<a class="btn primary" style="display:block;text-align:center;text-decoration:none;font-size:13px" href="${esc(_tiUrl)}" target="_blank" rel="noopener">פתח את הבוט ולחץ Start</a><div style="font-size:12px;color:var(--txt2);margin-top:6px">הקישור תקף 15 דקות ולפעם אחת. אל תעביר אותו לאף אחד. <button ${b} onclick="tiCopy()">📋 העתק</button></div>`:`<button class="btn" id="ti-link" style="font-size:13px" onclick="tiLink()">🔗 חבר את הטלגרם שלי</button>`}</details>`;
}
function tiCard(){const el=document.getElementById('ti-box');if(el)el.innerHTML=_tiHtml();}
function _tiSet(d){if(d?.uid&&_tiUrl){_tiUrl='';showToast('✅ הטלגרם חובר');}if(_tiMail&&d?.mail?.seen>0&&d.mail.at>=_tiMail.at){_tiMail=null;showToast('✅ המייל חובר');}_tiD=d||{};tiCard();}
async function tiLink(){
  const b=document.getElementById('ti-link');if(b){b.disabled=true;b.textContent='⏳ מתחבר…';}
  const r=await _tiCall({a:'link'});
  if(r.ok&&/^https:\/\/t\.me\//.test(r.url))_tiUrl=r.url;else showToast('⚠ '+_tiErr(r.err),'var(--red-txt)',6000);
  tiCard();
}
async function tiCopy(){try{await navigator.clipboard.writeText(_tiUrl);showToast('📋 הקישור הועתק');}catch(e){prompt('העתק את הקישור:',_tiUrl);}}
async function tiUnlink(){
  if(!await showConfirm('ניתוק הטלגרם','הבוט יפסיק לקבל חשבוניות, וגם חשבוניות מהמייל יחכו עד שתחבר שוב. מה שכבר ממתין יישאר ברשימה, וההתראות הרגילות ימשיכו.','נתק','חזור'))return;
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
const TI_ADDR='<bdi dir="ltr">invoice@</bdi>'; // HTML — בעברית הסימן @ קופץ לצד השני בלי bdi
function _tiMailHtml(b){
  const m=_tiD?.mail,c='font-size:12px;color:var(--txt2);margin-top:8px';
  if(_tiMail)return`<div style="${c}"><b>📧 חיבור המייל — פעם אחת, במחשב</b><ol style="margin:6px 0;padding-inline-start:20px;line-height:1.7">
    <li><button class="btn primary" style="font-size:12px;padding:4px 10px" onclick="tiMailCopy()">📋 העתק את הקוד</button></li>
    <li>פתח את <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener">script.google.com</a> מחשבון המייל של העסק.</li>
    <li>מחק את מה שכתוב שם, הדבק את הקוד ולחץ על 💾.</li><li>לחץ <b>הפעלה</b> (Run) ואשר את הגישה ל-Gmail.</li></ol>
    ⏳ כשהחיבור יצליח, זה יופיע כאן לבד. הקוד מכיל מפתח — אל תשלח אותו לאף אחד. <button ${b} onclick="_tiMail=null;tiCard()">סגור</button></div>`;
  if(!m)return`<div style="${c}"><button ${b} onclick="tiMailLink()">📧 קבל חשבוניות גם מהמייל ${TI_ADDR}</button></div>`;
  const h=m.seen?(Date.now()-m.seen)/36e5:0;
  return`<div style="${c};display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span>${!m.seen?'📧 חיבור המייל לא הושלם':h>24?'<b style="color:var(--red-txt)">⚠ המייל '+TI_ADDR+' לא נבדק כבר '+Math.floor(h/24)+' ימים</b>':'📧 מייל מחובר: <b>'+TI_ADDR+'</b> · נבדק '+new Date(m.seen).toLocaleString('he-IL',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}</span><button ${b} onclick="tiMailLink()">חבר מחדש</button><button ${b} onclick="tiMailUnlink()">נתק</button></div>`;
}
async function tiMailLink(){
  if(_tiD?.mail?.seen&&!await showConfirm('חיבור מחדש של המייל','הקוד הקודם יפסיק לעבוד, ויהיה צריך להדביק קוד חדש.','המשך','חזור'))return;
  const r=await _tiCall({a:'mailLink'});
  if(r.ok&&/^[a-f0-9]{64}$/.test(r.key)&&/^https:\/\/[a-z0-9.-]+\.cloudfunctions\.net\/acctMail$/.test(r.url))_tiMail={key:r.key,url:r.url,at:_tiD?.mail?.at||0};
  else showToast('⚠ '+_tiErr(r.err),'var(--red-txt)',6000);
  tiCard();
}
async function tiMailCopy(){if(!_tiMail)return;const t=_tiScript(_tiMail.url,_tiMail.key);try{await navigator.clipboard.writeText(t);showToast('📋 הקוד הועתק');}catch(e){prompt('העתק את הקוד:',t);}}
async function tiMailUnlink(){
  if(!await showConfirm('ניתוק המייל','חשבוניות שמגיעות למייל לא ייכנסו יותר לרשימה. המיילים עצמם נשארים ב-Gmail.','נתק','חזור'))return;
  const r=await _tiCall({a:'mailUnlink'});showToast(r.ok?'✅ המייל נותק':'⚠ '+_tiErr(r.err),r.ok?undefined:'var(--red-txt)');
}
// הקוד שמודבק ב-Google Apps Script. רץ כל 10 דקות בחשבון העסק: רק מיילים שנשלחו ל-invoice@ מרגע ההתקנה; לא מוחק, לא משנה ולא שולח מיילים.
// יש PDF ⇒ רק ה-PDF; אין ⇒ תמונות מעל 60KB (קטנות = לוגו בחתימה). הודעה שלא נשלחה תנוסה שוב בריצה הבאה.
const _tiScript=(url,key)=>`// TextileOps - invoices from email. Contains a private key: do not share.
const URL_ = '${url}';
const KEY = '${key}';
const MAX = 7 * 1024 * 1024;

function install() {
  if (/^invoice@(gmail|googlemail)\\.com$/.test(address_())) throw new Error('זה חשבון Gmail פרטי. פתח את script.google.com מחשבון המייל של העסק והדבק שם.');
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('from')) p.setProperty('from', String(Date.now()));
  const r = send_({ ping: true });
  if (!r.ok) throw new Error('TextileOps: ' + r.err);
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('check').timeBased().everyMinutes(10).create();
  p.setProperty('ping', String(Date.now()));
  console.log('✅ OK - ' + address_());
}

function address_() { return 'invoice@' + Session.getEffectiveUser().getEmail().split('@')[1].toLowerCase(); }

function send_(o) {
  o.k = KEY;
  const r = UrlFetchApp.fetch(URL_, { method: 'post', contentType: 'application/json', payload: JSON.stringify(o), muteHttpExceptions: true });
  try { return JSON.parse(r.getContentText()); } catch (e) { return { err: 'http ' + r.getResponseCode() }; }
}

function files_(m) {
  const all = m.getAttachments({ includeInlineImages: true, includeAttachedImages: true });
  const pdf = all.filter(function (a) { return a.getContentType() === 'application/pdf' || /\\.pdf$/i.test(a.getName()); });
  return pdf.length ? pdf : all.filter(function (a) { return /^image\\/(jpeg|png|webp)$/.test(a.getContentType()) && a.getSize() > 60000; });
}

function check() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  const p = PropertiesService.getScriptProperties(), now = Date.now(), day = 864e5, to = address_(), bad = [];
  const from = Math.max(Number(p.getProperty('from')) || now, now - 30 * day), done = p.getProperties();
  Object.keys(done).forEach(function (k) { if (k.indexOf('m_') === 0 && now - Number(done[k]) > 45 * day) p.deleteProperty(k); });
  const q = '{to:' + to + ' cc:' + to + ' deliveredto:' + to + '} after:' + Math.floor(from / 1000);
  let n = 0;
  for (const th of GmailApp.search(q, 0, 100)) for (const m of th.getMessages()) {
    const id = m.getId();
    if (n >= 25 || Date.now() - now > 240000) break;
    if (done['m_' + id] || m.isDraft() || m.isInTrash() || m.getDate().getTime() < from) continue;
    if ((m.getTo() + ' ' + m.getCc() + ' ' + m.getHeader('Delivered-To')).toLowerCase().indexOf(to) < 0) continue;
    const base = { id: id, from: m.getFrom(), subj: m.getSubject() }, list = files_(m);
    let err = '';
    if (!list.length) { n++; const r = send_(Object.assign({ none: true }, base)); if (!r.ok) err = r.err || '?'; }
    for (let i = 0; i < list.length && !err; i++) {
      n++;
      const a = list[i], o = Object.assign({ i: i, n: a.getName() }, base);
      if (a.getSize() > MAX) o.big = true; else o.b64 = Utilities.base64Encode(a.getBytes());
      const r = send_(o);
      if (!r.ok) err = r.err || '?';
    }
    if (err === 'auth') { ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); }); throw new Error('TextileOps: disconnected'); }
    if (err) bad.push(err); else p.setProperty('m_' + id, String(now));
  }
  if (now - Number(p.getProperty('ping') || 0) > 3 * 36e5) { const r = send_({ ping: true }); if (r.ok) p.setProperty('ping', String(now)); else bad.push(r.err); }
  if (bad.length) throw new Error('TextileOps: ' + bad.join(', '));
}
`;
