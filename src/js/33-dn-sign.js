// ─── ✍ חתימת לקוח על תעודת משלוח (05/12/2026, בקשת המשתמש) ─────────────────────────
// כפתור ✍ בשורת התעודה ⇒ קישור sign.html?t=<טוקן> בוואטסאפ. הלקוח רואה את התעודה (צילום HTML שנשמר
// ב-dnSign/{טוקן} — אותו deliveryNoteHtml כמו בהדפסה), כותב שם + תאריך קבלה, חותם באצבע. השרת (dnSign)
// כותב shipments[i].rcv={n,d,at} ⇒ הרשימה מתעדכנת חי ("✍ נחתמה"), טלגרם; תמונת החתימה נשארת במסמך הקישור
// ונטענת לפני הדפסה (_dnRcvLoad). בלי הכפתור — התעודה כמו תמיד (נייר / PDF).
// shipments[i].sgn={h,at,by} = נשלח לחתימה. 🔒 (29/12/2026) h = טביעה של הטוקן: products נטען לכל טלפון, והטוקן עצמו נמצא רק ב-dnSign
// (canPricing) ⇒ _dnTokOf מוצא אותו לשליחה חוזרת / הדפסה / ביטול. sgn.t = קישורים ישנים; _dnTokBackfill (מנהל) מחליף אותם.
const DNS_URL='https://amtextile2222-beep.github.io/textileops/sign.html?t=';
// 🌐 (28/12/2026) כתובת העסק (Firebase Hosting, tools/sign-site.js). נבדקת לפני כל קישור: לא עונה (DNS/תעודת אבטחה) ⇒ הכתובת הישנה, שממשיכה לעבוד תמיד
const DNS_SITE='https://sign.amtextile.co.il/';let _dnSiteOk=false;
async function _dnBase(){
  if(_dnSiteOk)return DNS_SITE+'?t=';
  const c=new AbortController(),h=setTimeout(()=>c.abort(),2500);
  try{const r=await fetch(DNS_SITE+'ok.json',{cache:'no-store',signal:c.signal});_dnSiteOk=r.ok&&(await r.json()).app==='textileops-sign';}catch(e){}finally{clearTimeout(h);}
  return _dnSiteOk?DNS_SITE+'?t=':DNS_URL;
}
const _dnSgK=s=>s?.sgn?.h||s?.sgn?.t||'';
const _dnRcvImg={}; // _dnSgK ⇒ תמונת החתימה (data:image/png) / '' (אין)
function _dnTok(){const a=new Uint8Array(16);crypto.getRandomValues(a);return [...a].map(x=>x.toString(16).padStart(2,'0')).join('');}
const _dnTokH=async t=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)))].slice(0,16).map(x=>x.toString(16).padStart(2,'0')).join('');
const _dnTokM={}; // טביעה ⇒ טוקן
// הטוקן של תעודה: null = אין מסמך קישור (בוטל). זורק כשאין תשובה מהשרת — לא יוצרים קישור שני בטעות
async function _dnTokOf(pid,s){
  const g=s&&s.sgn;if(!g)return null;if(g.t)return g.t;if(!g.h)return null;if(_dnTokM[g.h])return _dnTokM[g.h];
  const{collection,query,where,getDocs}=window._fb;
  const q=await getDocs(query(collection(db,'dnSign'),where('pid','==',pid)));
  if(q.metadata?.fromCache&&q.empty)throw new Error('אין תשובה מהשרת');
  for(const d of q.docs)_dnTokM[await _dnTokH(d.id)]=d.id;
  return _dnTokM[g.h]||null;
}
// טוקנים ישנים שנשמרו במוצר ⇒ טביעה (מנהל, ברקע). טרנזקציה — לא דורסת משלוח שנרשם בינתיים
async function _dnTokBackfill(){
  if(S.user?.role!=='manager'||!db||!S.fbConnected)return;
  const{doc,runTransaction}=window._fb;
  for(const p of (S.products||[]).filter(p=>Array.isArray(p.shipments)&&p.shipments.some(s=>s?.sgn?.t)))try{
    const ref=doc(db,'products',p.id);
    await runTransaction(db,async tx=>{
      const l=(await tx.get(ref)).data()?.shipments;if(!Array.isArray(l)||!l.some(s=>s?.sgn?.t))return;
      const n=[];for(const s of l){if(!s?.sgn?.t){n.push(s);continue;}const{t,...g}=s.sgn;n.push({...s,sgn:{...g,h:await _dnTokH(t)}});}
      tx.update(ref,{shipments:n});
    });
  }catch(e){console.warn('sgn backfill:',e.message);}
}
// טוען את תמונות החתימה של תעודות חתומות (לפני הדפסה / PDF). כשל ⇒ מודפס השם והתאריך בלי התמונה
async function _dnRcvLoad(shs){
  if(!db||!S.fbConnected||!_canPricing())return;
  const ts=[...new Map([].concat(shs||[]).filter(s=>s&&s.rcv&&_dnSgK(s)&&!(_dnSgK(s) in _dnRcvImg)).map(s=>[_dnSgK(s),s])).entries()];
  if(!ts.length)return;
  const{doc,getDoc}=window._fb;
  await Promise.all(ts.map(async([k,s])=>{
    try{const p=(S.products||[]).find(p=>(p.shipments||[]).some(x=>_dnSgK(x)===k)),t=await _dnTokOf(p?.id||'',s);if(!t)return;const d=(await getDoc(doc(db,'dnSign',t))).data(),g=String(d?.rcv?.sig||'');
      _dnRcvImg[k]=/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(g)?g:'';}catch(e){console.warn('rcv sig:',e.message);}
  }));
}
// שורות "המקבל" / "תאריך קבלה" בתחתית התעודה — חתומה ⇒ השם, החתימה והתאריך; אחרת קווים לחתימה ידנית
function _dnRcvHtml(sh,heDate){
  const r=sh&&sh.rcv;
  if(!r)return`<div><b>שם וחתימת המקבל</b>____________________</div>
  <div><b>תאריך קבלה</b>____________________</div>`;
  const img=_dnRcvImg[_dnSgK(sh)];
  return`<div><b>שם וחתימת המקבל</b> ${esc(r.n||'')}${img?`<img src="${img}" alt="" style="display:block;max-height:58px;max-width:180px;margin:-6px 0 -20px"/>`:''}<div style="font-size:9px;color:#666">✍ נחתם דיגיטלית</div></div>
  <div><b>תאריך קבלה</b> ${esc(heDate(String(r.d||'')))}</div>`;
}
// סטטוס בשורת התעודה (רשימת התעודות)
function _dnSignCell(s,heDate,pid,i){
  if(!s.rcv&&!s.sgn)return'';
  // ↺ ביטול (מנהל) — חתימה בטעות / קישור שנשלח לא נכון
  const x=S.user?.role==='manager'&&pid!=null?` <a href="#" onclick="event.preventDefault();dnSignCancel('${escj(pid)}',${i})" title="${s.rcv?'בטל את החתימה':'בטל את הקישור'}" style="text-decoration:none">↺</a>`:'';
  if(s.rcv)return`<div style="font-size:10px;font-weight:700;color:var(--green-txt,#16a34a)" title="אושר בחתימה דיגיטלית">✍ נחתמה · ${esc(s.rcv.n||'')} · ${esc(heDate(String(s.rcv.d||'')))}${x}</div>`;
  return`<div style="font-size:10px;color:var(--amber-txt)" title="נשלח קישור לחתימה — הלקוח עוד לא חתם">✍ נשלחה לחתימה${x}</div>`;
}
// ↺ ביטול חתימה / קישור (מנהל): מוחק את מסמך הקישור (Rules: מחיקה — מנהל) ואת sgn/rcv מהמשלוח ⇒ הקישור הישן
// מציג "לא נמצאה", ושליחה חוזרת ב-✍ יוצרת קישור חדש
async function dnSignCancel(pid,idx){
  if(S.user?.role!=='manager'){showToast('⚠ מנהל בלבד','var(--red-txt)');return;}
  const p=(S.products||[]).find(x=>x.id===pid);if(!p)return;
  const list=prodShipments(p).map(x=>({...x})),s=list[idx];if(!s||(!s.rcv&&!s.sgn))return;
  const no=String(s.no||0).padStart(4,'0');
  if(!await showConfirm('↺ תעודה '+no,s.rcv?'לבטל את החתימה של <b>'+esc(s.rcv.n||'')+'</b>?<br>התעודה תחזור להיות לא חתומה, והקישור שנשלח יפסיק לעבוד.':'לבטל את הקישור לחתימה?<br>הקישור שנשלח יפסיק לעבוד.','↺ בטל','חזור'))return;
  let t=null;
  try{t=await _dnTokOf(pid,s);if(t)await fbDel('dnSign',t);}catch(e){alert('ביטול הקישור נכשל: '+(e?.message||e));return;}
  delete _dnRcvImg[_dnSgK(s)];delete s.rcv;delete s.sgn;
  p.shipments=list;saveLS();
  try{await fbReplaceFields('products',p.id,{shipments:list});}catch(e){alert('השמירה נכשלה: '+(e?.message||e));return;}
  try{renderDNotes();}catch(e){}
  showToast('↺ '+(t?'החתימה/הקישור בוטלו':'בוטל')+' — תעודה '+no,'var(--green-txt)');
}
// האם התעודה עוד לא סומנה "🚚 יצא ללקוח" (התאריך שלה עוד ישתנה — והקישור שומר צילום)
const _dnNotLeft=(p,sh)=>!isSmpSh(sh)&&!sh.dep&&String(sh.date||'')>=PIPE_DEPART_FROM&&!(p.departedAt&&_shipAtMs(sh)<=Date.parse(p.departedAt));
// יוצר קישור לתעודה (מסמך dnSign + shipments[i].sgn), או מחזיר את הקיים. null = נכשל (כבר הוצגה הודעה)
async function _dnSignMake(r){
  const p=r.p,list=r.list.map(x=>({...x})),sh=list[r.i];
  try{const o=await _dnTokOf(p.id,sh);if(o)return o;}catch(e){alert('בדיקת הקישור הקיים נכשלה: '+(e?.message||e));return null;}
  const t=_dnTok(),h=await _dnTokH(t);
  // אותו דף כמו בהדפסה, עם חתימת העסק אם קיימת (ללא שאלה — המסמך שהלקוח חותם עליו)
  let html=deliveryNoteHtml(p,sh,r.i,list.length);
  const slot='<span class="sig-slot"></span>';
  if(html.includes(slot)){let img=null;try{img=await bizSigGet();}catch(e){}
    html=html.split(slot).join(img?`<img src="${img}" alt="" style="display:block;max-height:58px;max-width:180px;margin:-6px 0 -20px"/>`:'');}
  try{
    await fbSet('dnSign',t,{pid:p.id,no:+sh.no||0,date:String(sh.date||'').slice(0,10),cust:String(p.cust||''),custName:S.customerNames?.[p.cust]||'',
      prod:String(p.prod||''),name:String(p.name||''),html,at:Date.now(),by:S.user?.id||'',byName:S.user?.name||S.user?.user||''});
  }catch(e){alert('יצירת הקישור נכשלה: '+(e?.message||e));return null;}
  _dnTokM[h]=t;list[r.i]={...sh,sgn:{h,at:Date.now(),by:S.user?.name||S.user?.user||''}};
  p.shipments=list;saveLS();
  try{await fbReplaceFields('products',p.id,{shipments:list});}catch(e){alert('שמירת הסימון נכשלה: '+(e?.message||e));return null;}
  return t;
}
// ✍ כמה תעודות מסומנות בקישור אחד (24/12/2026, בקשת המשתמש): sign.html?t=<טוקן>-<טוקן>… ⇒ הלקוח רואה את כולן וחותם פעם אחת.
// לכל תעודה טוקן משלה (כמו בשליחה בודדת) — השרת, הסטטוס והביטול לא השתנו. תעודות שכבר נחתמו לא נכנסות.
const DNS_MAX=20;
async function dnSignSendMany(rows){
  if(!_canPricing()){showToast('⚠ אין הרשאה','var(--red-txt)');return;}
  if(!S.fbConnected||!db){alert('אין חיבור לשרת — לא ניתן ליצור קישור לחתימה');return;}
  const open=rows.filter(r=>!r.s.rcv),done=rows.length-open.length;
  if(!rows.length){showToast('⚠ לא סומנו תעודות','var(--red-txt)');return;}
  if(!open.length){showToast('✍ כל התעודות המסומנות כבר נחתמו','var(--green-txt)');return;}
  if(new Set(open.map(r=>String(r.p.cust))).size>1){alert('סומנו תעודות של כמה לקוחות.\nקישור לחתימה הוא ללקוח אחד — סמן רק תעודות של אותו לקוח.');return;}
  if(open.length>DNS_MAX){alert('עד '+DNS_MAX+' תעודות בקישור אחד (סומנו '+open.length+').');return;}
  if(open.length===1)return dnSignSend(open[0].p.id,open[0].i);
  const sorted=open.slice().sort((a,b)=>((+a.s.no||1e9)-(+b.s.no||1e9))||String(a.s.date||'').localeCompare(String(b.s.date||'')));
  const nl=sorted.filter(r=>!r.s.sgn&&_dnNotLeft(r.p,r.s));
  if(nl.length&&!await showConfirm('✍ יש תעודות שעוד לא יצאו','עוד לא סומנו "🚚 יצא ללקוח": <b>'+nl.map(r=>r.s.no?String(r.s.no).padStart(4,'0'):esc(r.p.prod||'')).join(', ')+'</b>\nביציאה התאריך שלהן יתעדכן — אבל הקישור ישמור את התאריך של היום.\n\nמומלץ לשלוח אחרי היציאה.','שלח בכל זאת','חזור'))return;
  showToast('⏳ מכין קישור ל-'+sorted.length+' תעודות…','var(--txt3)',4000);
  const got=[];
  // ברצף — תעודות של אותו מוצר נשמרות באותה רשימת משלוחים
  for(const x of sorted){
    const r=await dnEnsureNo(x.p.id,x.i);if(!r||!r.list[r.i].no){alert('לתעודה של '+(x.p.prod||'')+' אין מספר — נסה שוב');return;}
    const t=await _dnSignMake(r);if(!t){try{renderDNotes();}catch(e){}return;}
    got.push({t,p:r.p,s:r.list[r.i]});
  }
  try{renderDNotes();}catch(e){}
  const ln=x=>String(x.s.no).padStart(4,'0')+' · דגם '+(x.p.prod||'')+' · '+(+x.s.total||0)+" יח'";
  const url=await _dnBase()+got.map(x=>x.t).join('-');
  const text='תעודות משלוח לאישור קבלה ('+got.length+'):\n'+got.map(ln).join('\n')+'\nלצפייה בתעודות ולאישור קבלה בחתימה אחת:\n'+url;
  const phone=_waPhone((S.customerInfo||{})[got[0].p.cust]?.phone);
  if(await showConfirm('✍ '+got.length+' תעודות — קישור אחד לחתימה',got.map(x=>esc(ln(x))).join('<br>')+'<br><br>הלקוח רואה את כל התעודות וחותם פעם אחת על כולן. כל תעודה תסומן "✍ נחתמה".'+(done?'<br>'+(done===1?'תעודה אחת שכבר נחתמה לא נכללה.':done+' תעודות שכבר נחתמו לא נכללו.'):''),'💬 שלח בוואטסאפ'+(phone?' ללקוח':''),'📋 העתק קישור')){
    window.open('https://wa.me/'+(phone||'')+'?text='+encodeURIComponent(text),'_blank','noopener');
  }else{
    try{await navigator.clipboard.writeText(url);showToast('📋 הקישור הועתק','var(--green-txt)');}catch(e){prompt('העתק את הקישור:',url);}
  }
}
async function dnSignSend(pid,idx){
  if(!_canPricing()){showToast('⚠ אין הרשאה','var(--red-txt)');return;}
  if(!S.fbConnected||!db){alert('אין חיבור לשרת — לא ניתן ליצור קישור לחתימה');return;}
  const r=await dnEnsureNo(pid,idx);if(!r)return;
  const p=r.p,list=r.list.map(x=>({...x})),sh=list[r.i];
  if(!sh.no){alert('לתעודה אין מספר — נסה שוב');return;}
  let t;try{t=await _dnTokOf(p.id,sh);}catch(e){alert('בדיקת הקישור הקיים נכשלה: '+(e?.message||e));return;}
  // 📅 (16/12/2026) הקישור שומר צילום של התעודה, ו"🚚 יצא ללקוח" מעדכן את התאריך ליום היציאה ⇒ לפני יציאה — שאלה
  if(!t&&_dnNotLeft(p,sh)
    &&!await showConfirm('✍ התעודה עוד לא יצאה','תעודה '+String(sh.no).padStart(4,'0')+' עוד לא סומנה "🚚 יצא ללקוח".\nביציאה התאריך שלה יתעדכן ליום היציאה — אבל הקישור ישמור את התאריך של היום.\n\nמומלץ לשלוח את הקישור אחרי היציאה.','שלח בכל זאת','חזור'))return;
  if(!t){
    t=await _dnSignMake(r);if(!t)return;
    try{renderDNotes();}catch(e){}
  }
  const url=await _dnBase()+t,no=String(sh.no).padStart(4,'0');
  const text='תעודת משלוח '+no+' · '+(p.name||p.prod||'')+' · '+(+sh.total||0)+" יח'\nלצפייה בתעודה ולאישור קבלה בחתימה:\n"+url;
  const phone=_waPhone((S.customerInfo||{})[p.cust]?.phone);
  const signed=sh.rcv?'<br><b style="color:var(--green-txt)">✍ כבר נחתמה ע"י '+esc(sh.rcv.n||'')+'</b> — הקישור יציג את התעודה החתומה.':'';
  if(await showConfirm('✍ תעודה '+no+' — קישור לחתימה','הלקוח פותח את הקישור, רואה את התעודה, כותב שם ותאריך וחותם. כשיחתום — התעודה תסומן "✍ נחתמה" ותגיע הודעה בטלגרם.'+signed,'💬 שלח בוואטסאפ'+(phone?' ללקוח':''),'📋 העתק קישור')){
    window.open('https://wa.me/'+(phone||'')+'?text='+encodeURIComponent(text),'_blank','noopener');
  }else{
    try{await navigator.clipboard.writeText(url);showToast('📋 הקישור הועתק','var(--green-txt)');}catch(e){prompt('העתק את הקישור:',url);}
  }
}
