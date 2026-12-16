// ─── 🔐 כניסה בטביעת אצבע / Face ID / קוד הטלפון (Passkey · WebAuthn) — 16/12/2026, החלטת המשתמש ───
// המנהל מדליק לעובד (🔐 בכרטיס העובד ⇒ updateCredentials pkSet ⇒ credentials.pkOk; workers.pkOk/pkN = תצוגה).
// אחרי כניסה רגילה (סיסמה/פנים) העובד מתבקש לרשום את הטלפון (_pkOffer ⇒ pkRegOptions/pkRegVerify).
// מאז: מסך הכניסה מציג "🔐 כניסה בטביעת אצבע" במקום סיסמה/פנים ⇒ login {pkStart} ⇒ הטלפון מאמת ⇒ login {pkAssert}.
// השרת מאמת את החתימה (functions/passkey.js); נעילת מכשיר / WiFi מפעל / שעות / קוד מנהל ממכשיר חדש — נשארים.
// סימן מקומי txops_pk = {שם משתמש: מזהה המפתח} — רק "בטלפון הזה נרשם", לא סוד. השרת מכריע.
const _b64u=buf=>{const a=new Uint8Array(buf);let s='';for(let i=0;i<a.length;i++)s+=String.fromCharCode(a[i]);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');};
const _ub64u=s=>{s=String(s||'').replace(/-/g,'+').replace(/_/g,'/');s+='='.repeat((4-s.length%4)%4);return Uint8Array.from(atob(s),c=>c.charCodeAt(0));};
const _pkSupported=()=>!!(window.PublicKeyCredential&&navigator.credentials&&navigator.credentials.get);
function _pkMap(){try{return JSON.parse(localStorage.getItem('txops_pk')||'{}')||{};}catch(e){return{};}}
function _pkHas(u){u=String(u||'').trim();return !!(u&&_pkSupported()&&_pkMap()[u]&&window._pkPwd!==u);}
function _pkSet(u,id){const m=_pkMap();m[u]=id||1;try{localStorage.setItem('txops_pk',JSON.stringify(m));}catch(e){}}
function _pkDel(u){const m=_pkMap();delete m[u];try{localStorage.setItem('txops_pk',JSON.stringify(m));}catch(e){}}
const PK_TX={
  he:{hint:'🔐 טביעת אצבע / Face ID — לחץ כניסה',pwd:'🔑 כניסה בסיסמה',wait:'🔐 אשר בטלפון — טביעת אצבע / פנים / קוד…',cancel:'🔐 האימות בטלפון בוטל — לחץ כניסה לנסות שוב, או "כניסה בסיסמה"',
    gone:'🔐 הכניסה בטביעת אצבע בוטלה לטלפון הזה — היכנס בסיסמה',offT:'🔐 כניסה מהירה',offM:'להיכנס מהפעם הבאה בטביעת אצבע / Face ID (או קוד הטלפון) — בלי סיסמה?<br><span style="font-size:12px;color:var(--txt3)">הטביעה לא יוצאת מהטלפון.</span>',
    offY:'🔐 הפעל',offN:'לא עכשיו',ok:'✅ הטלפון נרשם — מהפעם הבאה כניסה בטביעת אצבע',already:'✅ הטלפון כבר רשום',fail:'⚠ רישום הטלפון נכשל'},
  ar:{hint:'🔐 بصمة الإصبع / Face ID — اضغط دخول',pwd:'🔑 الدخول بكلمة المرور',wait:'🔐 أكّد في الهاتف — بصمة / وجه / رمز…',cancel:'🔐 تم إلغاء التحقق في الهاتف — اضغط دخول للمحاولة مجددًا، أو "الدخول بكلمة المرور"',
    gone:'🔐 تم إلغاء الدخول بالبصمة لهذا الهاتف — ادخل بكلمة المرور',offT:'🔐 دخول سريع',offM:'هل تريد الدخول من المرة القادمة ببصمة الإصبع / Face ID (أو رمز الهاتف) — بدون كلمة مرور؟<br><span style="font-size:12px;color:var(--txt3)">البصمة لا تخرج من الهاتف.</span>',
    offY:'🔐 تفعيل',offN:'ليس الآن',ok:'✅ تم تسجيل الهاتف — من المرة القادمة الدخول بالبصمة',already:'✅ الهاتف مسجّل مسبقًا',fail:'⚠ فشل تسجيل الهاتف'}
};
const _pkT=k=>((typeof currentLang!=='undefined'&&PK_TX[currentLang])||PK_TX.he)[k];
// מסך הכניסה: לעובד שרשם את הטלפון הזה — רמז + "כניסה בסיסמה" במקום שדה הסיסמה / רמז הפנים
function _pkUi(u){
  let el=document.getElementById('l-pk-hint');
  if(!el){const ref=document.getElementById('l-face-hint');if(!ref)return false;
    el=document.createElement('div');el.id='l-pk-hint';el.style.cssText='display:none;text-align:center;font-size:13px;color:var(--green-txt);margin-bottom:8px';
    ref.parentNode.insertBefore(el,ref);}
  const on=_pkHas(u);
  el.style.display=on?'block':'none';
  if(on){
    el.innerHTML=esc(_pkT('hint'))+`<div><button class="btn" style="font-size:12px;padding:3px 10px;margin-top:5px" onclick="_pkFallback('${escj(String(u).trim())}','')">${esc(_pkT('pwd'))}</button></div>`;
    document.getElementById('l-pass-wrap').style.display='none';
    document.getElementById('l-face-hint').style.display='none';
    document.getElementById('l-bc-hint').style.display='none';
    _pkPrefetchSoon(String(u).trim());
  }
  return on;
}
// חזרה לסיסמה (בחירה / הרישום בוטל בשרת) — עד רענון הדף; זיהוי פנים חוזר לפי ההגדרה הרגילה
function _pkFallback(u,msg){
  window._pkPwd=u;
  const el=document.getElementById('l-pk-hint');if(el)el.style.display='none';
  document.getElementById('l-pass-wrap').style.display='';
  try{onUserInput(u);}catch(e){}
  const er=document.getElementById('l-err');if(er)er.textContent=msg||'';
  setTimeout(()=>document.getElementById('l-pass')?.focus(),50);
}
// 🍎 אייפון: navigator.credentials.get חייב לרוץ צמוד ללחיצה — המתנה לשרת באמצע מבטלת אותו (NotAllowedError).
// לכן האתגר נטען מראש כשמסך הכניסה מוצג (_pkPrefetch, תקף 4 דק' — בשרת 5), והלחיצה קוראת ל-get מיד.
let _pkPre=null,_pkPreTmr=null;
function _pkPrefetchSoon(u){
  clearInterval(_pkPreTmr);let n=0;
  _pkPreTmr=setInterval(()=>{
    const ls=document.getElementById('login-screen');
    if(S.user||!ls||ls.classList.contains('hidden')||!_pkHas(u)||++n>40){clearInterval(_pkPreTmr);return;}
    if(S.fbConnected&&window._fbFunctions){clearInterval(_pkPreTmr);_pkPrefetch(u);}
  },500);
}
async function _pkPrefetch(u){
  if(!_pkHas(u)||(_pkPre&&_pkPre.u===u&&(_pkPre.busy||Date.now()-_pkPre.at<240000)))return;
  _pkPre={u,busy:true,at:0};
  try{
    if(await checkVersion()){_pkPre=null;return;} // גרסה ישנה — doLogin יציג "עדכן עכשיו"
    const devId=await getDeviceId();
    const st=await loginCall({user:u,pkStart:true,...(devId?{deviceId:devId}:{})});
    _pkPre=st&&st.pkOptions?{u,o:st.pkOptions,at:Date.now()}:null;
  }catch(e){
    _pkPre=null;
    if(_loginErrCode(e)==='pk-none'){_pkDel(u);_pkFallback(u,_pkT('gone'));}
  }
}
async function _pkLogin(u){
  const err=document.getElementById('l-err');
  if(!S.fbConnected||!window._fbFunctions){err.textContent='⛔ אין חיבור לשרת — בדוק אינטרנט ונסה שוב';return;}
  let o=_pkPre&&_pkPre.u===u&&_pkPre.o&&Date.now()-_pkPre.at<240000?_pkPre.o:null;
  _pkPre=null;
  const devId=await getDeviceId(),dv=devId?{deviceId:devId}:{};
  let res;
  try{
    if(!o){
      if(await checkVersion()){err.textContent='🔄 יש גרסה חדשה — לחץ "עדכן עכשיו" למעלה ונסה שוב';return;}
      err.textContent=_pkT('wait');
      const st=await loginCall({user:u,pkStart:true,...dv});
      o=st&&st.pkOptions;if(!o)throw new Error('pk-none');
    }
    err.textContent=_pkT('wait');
    let cred;
    try{
      cred=await navigator.credentials.get({publicKey:{challenge:_ub64u(o.challenge),rpId:o.rpId,timeout:o.timeout||120000,userVerification:'required',
        allowCredentials:(o.allowCredentials||[]).map(c=>({type:'public-key',id:_ub64u(c.id),...(c.transports?{transports:c.transports}:{})}))}});
    }catch(e){console.warn('pk get:',e&&e.name,e&&e.message);err.textContent=_pkT('cancel');_pkPrefetch(u);return;}
    if(!cred){err.textContent=_pkT('cancel');_pkPrefetch(u);return;}
    const r=cred.response,resp={clientDataJSON:_b64u(r.clientDataJSON),authenticatorData:_b64u(r.authenticatorData),signature:_b64u(r.signature)};
    if(r.userHandle)resp.userHandle=_b64u(r.userHandle);
    res=await loginCall({user:u,...dv,pkAssert:{id:cred.id,rawId:_b64u(cred.rawId),type:cred.type,response:resp,clientExtensionResults:{}}});
  }catch(e){
    const c=_loginErrCode(e);
    // המנהל כיבה / הטלפונים אופסו / המפתח לא מוכר בשרת ⇒ הסימן המקומי נמחק, חוזרים לסיסמה
    if(c==='pk-none'||(c==='pk-wrong'&&!_lockFromErr(u,e))){_pkDel(u);_pkFallback(u,_pkT('gone'));return;}
    if(c==='pk-expired'){err.textContent=_pkT('cancel');_pkPrefetch(u);return;}
    _loginShowErr(e,'call');return;
  }
  loginAttempts=0;
  try{await fbSignInWithToken(res.token);}catch(e){_loginShowErr(e,'token');return;}
  try{finishLogin(res.worker,false);}catch(e){_loginShowErr(e,'finish');}
}
// אחרי כניסה: המנהל הדליק לעובד, והטלפון הזה עוד לא רשום ⇒ הצעה (פעם בשבוע אם נדחתה).
// האפשרויות נטענות מהשרת *לפני* החלון — create() חייב לרוץ מיד אחרי הלחיצה (אייפון דורש מגע משתמש).
async function _pkOffer(w){
  if(!w||!w.pkOk||!w.user||!_pkSupported()||_pkMap()[w.user])return;
  try{if(!await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())return;}catch(e){return;}
  const sk='txops_pk_skip_'+w.user;
  if(Date.now()-(+localStorage.getItem(sk)||0)<7*864e5)return;
  let o;try{o=(await _mdCall({action:'pkRegOptions',targetId:w.id})).options;}catch(e){console.warn('pk options:',e.message);return;}
  if(!o||S.user?.id!==w.id)return;
  if(!await showConfirm(_pkT('offT'),_pkT('offM'),_pkT('offY'),_pkT('offN'))){try{localStorage.setItem(sk,String(Date.now()));}catch(e){}return;}
  let cred;
  try{
    cred=await navigator.credentials.create({publicKey:{challenge:_ub64u(o.challenge),rp:o.rp,
      user:{id:_ub64u(o.user.id),name:o.user.name,displayName:o.user.displayName},
      pubKeyCredParams:o.pubKeyCredParams,timeout:o.timeout||120000,attestation:'none',
      excludeCredentials:(o.excludeCredentials||[]).map(c=>({type:'public-key',id:_ub64u(c.id)})),
      authenticatorSelection:o.authenticatorSelection}});
  }catch(e){
    // InvalidStateError = הטלפון הזה כבר רשום לעובד (הסימן המקומי נמחק) ⇒ רק מחזירים את הסימן
    if(e&&e.name==='InvalidStateError'){_pkSet(w.user);showToast(_pkT('already'),'var(--green-txt)');return;}
    console.warn('pk create:',e&&e.name,e&&e.message);showToast(_pkT('fail')+(e&&e.name&&e.name!=='NotAllowedError'?' ('+e.name+')':''),'var(--red-txt)',5000);return;
  }
  if(!cred)return;
  const r=cred.response;
  try{
    const x=await _mdCall({action:'pkRegVerify',targetId:w.id,devLabel:_devLabel(),resp:{id:cred.id,rawId:_b64u(cred.rawId),type:cred.type,
      response:{clientDataJSON:_b64u(r.clientDataJSON),attestationObject:_b64u(r.attestationObject),transports:(r.getTransports&&r.getTransports())||['internal']},clientExtensionResults:{}}});
    _pkSet(w.user,x.id||cred.id);
    showToast(_pkT('ok'),'var(--green-txt)',5000);
  }catch(e){console.warn('pk verify:',e.message);showToast(_pkT('fail'),'var(--red-txt)',5000);}
}
// ── 🔐 בכרטיס העובד (מנהל) ──
function pkAdminBtn(w){
  const t=w.pkOk?'כניסה בטביעת אצבע / Face ID פעילה · '+(w.pkN?w.pkN+' טלפונים רשומים':'טרם נרשם טלפון'):'הפעל כניסה בטביעת אצבע / Face ID';
  return`<button class="btn ${w.pkOk?'success':''}" style="font-size:11px;padding:4px 8px" title="${esc(t)}" onclick="pkAdmin('${escj(w.id)}')">${w.pkOk?(w.pkN?'🔐✅':'🔐⚪'):'🔐'}</button>`;
}
async function pkAdmin(id){
  if(S.user?.role!=='manager')return;
  const w=S.workers.find(x=>x.id===id);if(!w)return;
  try{
    if(!w.pkOk){
      if(!await showConfirm('🔐 '+w.name,'להפעיל כניסה בטביעת אצבע / Face ID / קוד הטלפון?<br><br>בכניסה הבאה עם הסיסמה '+esc(w.name)+' יתבקש לרשום את הטלפון. מאז — במקום סיסמה וזיהוי פנים.<br>נעילת מכשיר, WiFi מפעל ושעות הגישה — נשארים.','🔐 הפעל','ביטול'))return;
      await _mdCall({action:'pkSet',targetId:id,on:true});w.pkOk=true;
      showToast('🔐 הופעל ל-'+w.name+' — יירשם בכניסה הבאה','var(--green-txt)');
    }else{
      const c=await showConfirm3('🔐 '+w.name,'כניסה בטביעת אצבע פעילה · '+(w.pkN?w.pkN+' טלפונים רשומים':'טרם נרשם טלפון')+'. ⛔ כבה = חוזר לסיסמה / פנים. 🗑 אפס = הטלפונים הרשומים נמחקים, והעובד יירשם מחדש בכניסה הבאה (טלפון חדש או אבוד).','⛔ כבה','🗑 אפס טלפונים','סגור');
      if(c===0){await _mdCall({action:'pkSet',targetId:id,on:false});w.pkOk=false;w.pkN=0;showToast('⛔ כבוי ל-'+w.name,'var(--green-txt)');}
      else if(c===1){await _mdCall({action:'pkReset',targetId:id});w.pkN=0;showToast('🗑 הטלפונים של '+w.name+' אופסו','var(--green-txt)');}
      else return;
    }
  }catch(e){alert('שגיאה: '+(e?.message||e));return;}
  saveLS();renderAdmin();
}
