// ─── ✍ חתימת לקוח על תעודת משלוח (05/12/2026, בקשת המשתמש) ─────────────────────────
// כפתור ✍ בשורת התעודה ⇒ קישור sign.html?t=<טוקן> בוואטסאפ. הלקוח רואה את התעודה (צילום HTML שנשמר
// ב-dnSign/{טוקן} — אותו deliveryNoteHtml כמו בהדפסה), כותב שם + תאריך קבלה, חותם באצבע. השרת (dnSign)
// כותב shipments[i].rcv={n,d,at} ⇒ הרשימה מתעדכנת חי ("✍ נחתמה"), טלגרם; תמונת החתימה נשארת במסמך הקישור
// ונטענת לפני הדפסה (_dnRcvLoad). בלי הכפתור — התעודה כמו תמיד (נייר / PDF).
// shipments[i].sgn={t,at,by} = נשלח לחתימה (הטוקן נשמר ⇒ שליחה חוזרת = אותו קישור).
const DNS_URL='https://amtextile2222-beep.github.io/textileops/sign.html?t=';
const _dnRcvImg={}; // טוקן ⇒ תמונת החתימה (data:image/png) / '' (אין)
function _dnTok(){const a=new Uint8Array(16);crypto.getRandomValues(a);return [...a].map(x=>x.toString(16).padStart(2,'0')).join('');}
// טוען את תמונות החתימה של תעודות חתומות (לפני הדפסה / PDF). כשל ⇒ מודפס השם והתאריך בלי התמונה
async function _dnRcvLoad(shs){
  if(!db||!S.fbConnected||!_canPricing())return;
  const ts=[...new Set([].concat(shs||[]).filter(s=>s&&s.rcv&&s.sgn&&s.sgn.t&&!(s.sgn.t in _dnRcvImg)).map(s=>s.sgn.t))];
  if(!ts.length)return;
  const{doc,getDoc}=window._fb;
  await Promise.all(ts.map(async t=>{
    try{const d=(await getDoc(doc(db,'dnSign',t))).data(),g=String(d?.rcv?.sig||'');
      _dnRcvImg[t]=/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(g)?g:'';}catch(e){console.warn('rcv sig:',e.message);}
  }));
}
// שורות "המקבל" / "תאריך קבלה" בתחתית התעודה — חתומה ⇒ השם, החתימה והתאריך; אחרת קווים לחתימה ידנית
function _dnRcvHtml(sh,heDate){
  const r=sh&&sh.rcv;
  if(!r)return`<div><b>שם וחתימת המקבל</b>____________________</div>
  <div><b>תאריך קבלה</b>____________________</div>`;
  const img=_dnRcvImg[sh.sgn?.t];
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
  const t=s.sgn&&s.sgn.t;
  try{if(t)await fbDel('dnSign',t);}catch(e){alert('ביטול הקישור נכשל: '+(e?.message||e));return;}
  delete s.rcv;delete s.sgn;if(t)delete _dnRcvImg[t];
  p.shipments=list;saveLS();
  try{await fbReplaceFields('products',p.id,{shipments:list});}catch(e){alert('השמירה נכשלה: '+(e?.message||e));return;}
  try{renderDNotes();}catch(e){}
  showToast('↺ '+(t?'החתימה/הקישור בוטלו':'בוטל')+' — תעודה '+no,'var(--green-txt)');
}
async function dnSignSend(pid,idx){
  if(!_canPricing()){showToast('⚠ אין הרשאה','var(--red-txt)');return;}
  if(!S.fbConnected||!db){alert('אין חיבור לשרת — לא ניתן ליצור קישור לחתימה');return;}
  const r=await dnEnsureNo(pid,idx);if(!r)return;
  const p=r.p,list=r.list.map(x=>({...x})),sh=list[r.i];
  if(!sh.no){alert('לתעודה אין מספר — נסה שוב');return;}
  let t=sh.sgn&&sh.sgn.t;
  // 📅 (16/12/2026) הקישור שומר צילום של התעודה, ו"🚚 יצא ללקוח" מעדכן את התאריך ליום היציאה ⇒ לפני יציאה — שאלה
  if(!t&&!isSmpSh(sh)&&!sh.dep&&String(sh.date||'')>=PIPE_DEPART_FROM&&!(p.departedAt&&_shipAtMs(sh)<=Date.parse(p.departedAt))
    &&!await showConfirm('✍ התעודה עוד לא יצאה','תעודה '+String(sh.no).padStart(4,'0')+' עוד לא סומנה "🚚 יצא ללקוח".\nביציאה התאריך שלה יתעדכן ליום היציאה — אבל הקישור ישמור את התאריך של היום.\n\nמומלץ לשלוח את הקישור אחרי היציאה.','שלח בכל זאת','חזור'))return;
  if(!t){
    t=_dnTok();
    // אותו דף כמו בהדפסה, עם חתימת העסק אם קיימת (ללא שאלה — המסמך שהלקוח חותם עליו)
    let html=deliveryNoteHtml(p,sh,r.i,list.length);
    const slot='<span class="sig-slot"></span>';
    if(html.includes(slot)){let img=null;try{img=await bizSigGet();}catch(e){}
      html=html.split(slot).join(img?`<img src="${img}" alt="" style="display:block;max-height:58px;max-width:180px;margin:-6px 0 -20px"/>`:'');}
    try{
      await fbSet('dnSign',t,{pid:p.id,no:+sh.no||0,date:String(sh.date||'').slice(0,10),cust:String(p.cust||''),custName:S.customerNames?.[p.cust]||'',
        prod:String(p.prod||''),name:String(p.name||''),html,at:Date.now(),by:S.user?.id||'',byName:S.user?.name||S.user?.user||''});
    }catch(e){alert('יצירת הקישור נכשלה: '+(e?.message||e));return;}
    list[r.i]={...sh,sgn:{t,at:Date.now(),by:S.user?.name||S.user?.user||''}};
    p.shipments=list;saveLS();
    try{await fbReplaceFields('products',p.id,{shipments:list});}catch(e){alert('שמירת הסימון נכשלה: '+(e?.message||e));return;}
    try{renderDNotes();}catch(e){}
  }
  const url=DNS_URL+t,no=String(sh.no).padStart(4,'0');
  const text='תעודת משלוח '+no+' · '+(p.name||p.prod||'')+' · '+(+sh.total||0)+" יח'\nלצפייה בתעודה ולאישור קבלה בחתימה:\n"+url;
  const phone=_waPhone((S.customerInfo||{})[p.cust]?.phone);
  const signed=sh.rcv?'<br><b style="color:var(--green-txt)">✍ כבר נחתמה ע"י '+esc(sh.rcv.n||'')+'</b> — הקישור יציג את התעודה החתומה.':'';
  if(await showConfirm('✍ תעודה '+no+' — קישור לחתימה','הלקוח פותח את הקישור, רואה את התעודה, כותב שם ותאריך וחותם. כשיחתום — התעודה תסומן "✍ נחתמה" ותגיע הודעה בטלגרם.'+signed,'💬 שלח בוואטסאפ'+(phone?' ללקוח':''),'📋 העתק קישור')){
    window.open('https://wa.me/'+(phone||'')+'?text='+encodeURIComponent(text),'_blank','noopener');
  }else{
    try{await navigator.clipboard.writeText(url);showToast('📋 הקישור הועתק','var(--green-txt)');}catch(e){prompt('העתק את הקישור:',url);}
  }
}
