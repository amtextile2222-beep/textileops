// ─── 📥 "הגיעה סחורה" — קליטה מהירה מהטלפון (31/12/2026, בקשת המשתמש) ───────────────
// כפתור במסך הסריקה (מנהל/אחראי): לקוח בלחיצה, + לכל סוג, שמירה ⇒ אותה רשומת intake כמו "➕ קליטת סחורה" (30) עם התאריך של היום.
// אחרי השמירה — הודעת אישור בערבית למוביל, כדי שהפרש יתגלה באותו יום. עריכה / תאריך אחר — בחלון ההובלות.
const _QI_TX={he:{btn:'📥 הגיעה סחורה',t:'📥 הגיעה סחורה',who:'מאיזה לקוח?',more:'עוד לקוחות',what:'מה הגיע?',car:'מוביל',car2:'מוביל שני',none:'— בלי —',note:'הערה (לא חובה)',save:'💾 שמור',saving:'⏳ שומר…',close:'סגור',ok:'✅ נרשם',wa:'💬 שלח אישור ל',again:'📥 עוד לקוח',noNet:'⚠ אין חיבור לשרת — לא נשמר',fail:'❌ לא נשמר: ',today:'כבר נרשם היום',dup:'לרשום קליטה נוספת?',dupT:'כבר נרשמה היום סחורה מהלקוח הזה',yes:'כן, עוד קליטה',no:'חזור',noPh:'אין טלפון למוביל — בחר את השיחה בוואטסאפ',noCar:'לא נבחר מוביל — לשמור בכל זאת?',sv:'שמור',day:'היום'},
  ar:{btn:'📥 وصلت بضاعة',t:'📥 وصلت بضاعة',who:'من أي زبون؟',more:'زبائن آخرون',what:'ماذا وصل؟',car:'الناقل',car2:'ناقل ثانٍ',none:'— بدون —',note:'ملاحظة (اختياري)',save:'💾 حفظ',saving:'⏳ جارٍ الحفظ…',close:'إغلاق',ok:'✅ تم التسجيل',wa:'💬 أرسل تأكيدًا إلى ',again:'📥 زبون آخر',noNet:'⚠ لا يوجد اتصال بالخادم — لم يُحفظ',fail:'❌ لم يُحفظ: ',today:'سُجّل اليوم',dup:'تسجيل استلام إضافي؟',dupT:'سُجّلت اليوم بضاعة من هذا الزبون',yes:'نعم، استلام إضافي',no:'رجوع',noPh:'لا يوجد هاتف للناقل — اختر المحادثة في واتساب',noCar:'لم يتم اختيار ناقل — حفظ على أي حال؟',sv:'حفظ',day:'اليوم'}};
const _qiT=()=>_QI_TX[currentLang==='ar'?'ar':'he'];
const _qiKN=k=>currentLang==='ar'?_tdAr(k):trKName(k,1);
const _qiQ=q=>trK().filter(([k])=>q[k]>0).map(([k])=>q[k]+' '+_qiKN(k)).join(' · ');
let _qi=null,_qiPast=[]; // _qiPast = הקליטות מ-60 הימים האחרונים (סדר הלקוחות, המובילים האחרונים, כפילות היום)
function _qiBtn(){const b=document.getElementById('qi-btn');if(!b)return;b.style.display=S.user&&_trCan()?'':'none';b.textContent=_qiT().btn;}
async function quickIntake(){
  if(!_trCan())return;
  _qi={cust:'',q:_trZero(),all:false,busy:false};
  document.getElementById('qi-wrap')?.remove();const w=document.createElement('div');w.id='qi-wrap';
  w.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:flex-start;justify-content:center;z-index:10001;padding:12px;overflow-y:auto';
  w.innerHTML='<div class="card" id="qi-box" style="width:100%;max-width:440px;margin:auto"></div>';document.body.appendChild(w);_qiDraw();
  try{
    if(!db)return;const me=_qi,d=new Date();d.setDate(d.getDate()-60);const from=d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate());
    const{collection,getDocs,query,where}=window._fb;const sn=await getDocs(query(collection(db,'intake'),where('date','>=',from)));
    _qiPast=sn.docs.map(x=>x.data()).filter(x=>x&&x.id).sort((a,b)=>(+b.at||0)-(+a.at||0));
    if(_qi===me&&document.getElementById('qi-box')&&!me.saved){if(me.cust&&!me.carEd)_qiCars();_qiDraw();}
  }catch(e){} // בלי ההיסטוריה — רק הסדר פחות נוח
}
function _qiCusts(){const n={};_qiPast.forEach(x=>{if(x.cust)n[x.cust]=(n[x.cust]||0)+1;});
  return Object.keys(S.customerNames||{}).sort((a,b)=>(n[b]||0)-(n[a]||0)||a.localeCompare(b));}
function _qiCars(){const l=_qiPast.find(x=>x.cust===_qi.cust&&x.car),ok=c=>trCarriers().some(x=>x.id===c)?c:'';
  [_qi.car,_qi.car2]=l?[ok(l.car),ok(l.car2)]:trLastCars(_qi.cust);if(!_qi.car&&_qi.car2){_qi.car=_qi.car2;_qi.car2='';}}
function _qiPick(c){_qi.cust=c;_qi.carEd=false;_qiCars();_qiDraw();}
function _qiAdd(k,n){_qi.q[k]=Math.max(0,Math.min(9999,(+_qi.q[k]||0)+n));const i=document.getElementById('qi-'+k);if(i)i.value=_qi.q[k]||'';_qiSt();}
function _qiSt(){const b=document.getElementById('qi-save');if(b)b.disabled=!_qi.cust||!Object.values(_qi.q).some(n=>n>0);}
function _qiDraw(){
  const T=_qiT(),box=document.getElementById('qi-box');if(!box)return;const nt=document.getElementById('qi-n')?.value||'';
  const C=_qiCusts(),show=_qi.all?C:C.slice(0,6);if(_qi.cust&&!show.includes(_qi.cust))show.push(_qi.cust);
  const was=_qiPast.filter(x=>x.cust===_qi.cust&&x.date===todayStr()),rb='width:52px;height:48px;font-size:24px;font-weight:800;padding:0;flex:none;display:flex;align-items:center;justify-content:center',fs='width:100%;font-size:14px';
  // שק גדול ושק קטן צמודים; קולבים אחרונים — נכנסים לעתים רחוקות
  const kw=x=>x[0]==='hang'?2:/^שק/.test(x[1])?0:1,K=trK().slice().sort((a,b)=>kw(a)-kw(b));
  box.innerHTML=`<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><div style="font-size:18px;font-weight:800;flex:1">${T.t}</div><span style="font-size:13px;color:var(--txt3)">${T.day} ${_trDM(todayStr())}</span><button class="btn" aria-label="${T.close}" onclick="document.getElementById('qi-wrap').remove()">✕</button></div>
    <div style="font-size:14px;font-weight:700;margin-bottom:6px">${T.who}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${show.map(c=>`<button class="btn${c===_qi.cust?' primary':''}" aria-pressed="${c===_qi.cust}" style="min-height:48px;font-size:14px;font-weight:700;white-space:normal;justify-content:center;text-align:center" onclick="_qiPick('${escj(c)}')">${esc(S.customerNames[c]||c)}</button>`).join('')}</div>
    ${!_qi.all&&C.length>6?`<button class="btn" style="margin-top:8px;font-size:13px" onclick="_qi.all=true;_qiDraw()">${T.more} (${C.length-6})</button>`:''}
    ${was.length?`<div style="font-size:13px;color:var(--amber-txt);margin-top:8px">⚠ ${T.today}: ${was.map(x=>esc(_qiQ(x))+(x.byName?' ('+esc(x.byName)+')':'')).join(' | ')}</div>`:''}
    <div style="font-size:14px;font-weight:700;margin:14px 0 2px">${T.what}</div>
    ${K.map(([k])=>`<div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--brd)"><span style="flex:1;font-size:16px;font-weight:600">${esc(_qiKN(k))}</span>
      <button class="btn" style="${rb}" aria-label="−" onclick="_qiAdd('${escj(k)}',-1)">−</button>
      <input id="qi-${esc(k)}" type="number" inputmode="numeric" min="0" max="9999" value="${_qi.q[k]||''}" placeholder="0" oninput="_qi.q['${escj(k)}']=Math.max(0,Math.min(9999,parseInt(this.value)||0));_qiSt()" style="width:64px;text-align:center;font-size:20px;font-weight:800;flex:none"/>
      <button class="btn primary" style="${rb}" aria-label="+" onclick="_qiAdd('${escj(k)}',1)">+</button></div>`).join('')}
    <div style="display:flex;gap:8px;margin-top:12px"><label style="flex:1;min-width:0;font-size:12px">🚛 ${T.car}<select onchange="_qi.car=this.value;_qi.carEd=true" style="${fs}">${_trOpts(_qi.car||'',T.none)}</select></label>
      <label style="flex:1;min-width:0;font-size:12px">🚛 ${T.car2}<select onchange="_qi.car2=this.value;_qi.carEd=true" style="${fs}">${_trOpts(_qi.car2||'',T.none)}</select></label></div>
    <input id="qi-n" type="text" maxlength="140" placeholder="${T.note}" style="${fs};margin-top:10px"/>
    <button class="btn primary" id="qi-save" style="width:100%;font-size:17px;font-weight:800;min-height:52px;margin-top:12px;justify-content:center" onclick="_qiSave()">${T.save}</button>`;
  document.getElementById('qi-n').value=nt;_qiSt();
}
async function _qiSave(){
  const T=_qiT(),me=_qi;if(!me||me.busy||!me.cust||!_trCan())return;const q=Object.fromEntries(trK().map(([k])=>[k,+me.q[k]||0]));
  if(!Object.values(q).some(n=>n>0))return;
  if(!S.fbConnected||!db){showToast(T.noNet,'var(--red-txt)',5000);return;}
  let car=me.car||'',car2=me.car2||'';if(!car&&car2){car=car2;car2='';}if(car2===car)car2='';
  const note=(document.getElementById('qi-n')?.value||'').trim().slice(0,140),b=document.getElementById('qi-save');me.busy=true;b.disabled=true;
  try{
    const was=_qiPast.filter(x=>x.cust===me.cust&&x.date===todayStr());
    if(was.length&&!await showConfirm(T.dupT,was.map(x=>esc(_qiQ(x))).join('\n')+'\n'+T.dup,T.yes,T.no))return;
    if(!car&&trCarriers().length&&!await showConfirm('🚛',T.noCar,T.sv,T.no))return;
    b.textContent=T.saving;
    const rec={id:'in_'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),date:todayStr(),cust:me.cust,car,car2,...q,note,at:Date.now(),by:S.user?.id||'',byName:S.user?.name||S.user?.user||''};
    await fbSet('intake',rec.id,rec);
    me.saved=true;_qiPast.unshift(rec);_trIntakeKey='';if(document.getElementById('tr-wrap'))renderTransport(true);_qiDone(rec);
  }catch(e){showToast(T.fail+(e?.code||e?.message||e),'var(--red-txt)',6000);}
  finally{me.busy=false;const x=document.getElementById('qi-save');if(x){x.textContent=T.save;_qiSt();}}
}
function _qiMsg(r){const co=S.settings?.company||{},t=new Date(r.at);
  return ['📥 *استلمنا في المخيطة — '+_tdD(r.date)+' '+pad2(t.getHours())+':'+pad2(t.getMinutes())+'*',co.name,'*'+(S.customerNames?.[r.cust]||r.cust)+'*',...trK().filter(([k])=>r[k]>0).map(([k])=>'• '+_tdAr(k)+': '+r[k]),r.note&&'ملاحظة: '+r.note,'','إذا في خطأ بالعدد، ابعث لنا اليوم.'].filter((x,i,a)=>x||(x===''&&i)).join('\n');}
function _qiDone(r){
  const T=_qiT(),box=document.getElementById('qi-box');if(!box)return;
  box.innerHTML=`<div style="text-align:center;padding:8px 0 14px"><div style="font-size:22px;font-weight:800;color:var(--green-txt)">${T.ok}</div>
    <div style="font-size:16px;font-weight:700;margin-top:6px">${esc(S.customerNames?.[r.cust]||r.cust)}</div><div style="font-size:16px;margin-top:2px">${esc(_qiQ(r))}</div></div>
    ${trCarsOf(r).map(c=>`<button class="btn primary" style="width:100%;min-height:50px;font-size:16px;margin-bottom:8px;justify-content:center" onclick="_qiWa('${escj(r.id)}','${escj(c)}')">${T.wa}${esc(trCarName(c))}</button>`).join('')}
    <div style="display:flex;gap:8px"><button class="btn" style="flex:1;min-height:46px;justify-content:center" onclick="quickIntake()">${T.again}</button><button class="btn" style="flex:1;min-height:46px;justify-content:center" onclick="document.getElementById('qi-wrap').remove()">${T.close}</button></div>`;
}
function _qiWa(id,c){const r=_qiPast.find(x=>x.id===id),k=trCarriers().find(x=>x.id===c);if(!r)return;const ph=k?.phone?_waPhone(k.phone):'';
  if(!ph)showToast(_qiT().noPh,'var(--amber-txt)',5000);
  window.open('https://wa.me/'+ph+'?text='+encodeURIComponent(_qiMsg(r)),'_blank','noopener');}
