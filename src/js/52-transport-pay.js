// ─── 💳 תשלום למובילים (31/12/2026, בקשת המשתמש) — מנהל בלבד ─────────────────────
// adminSettings/transportPay.pays=[{id,car,m:'YYYY-MM',a,vat?,how:'cash'|'check'|'xfer'|'old',no?,d,note?,cashId?,by,at}]
// חשבון לפי חודש שלם (גם כשהסינון בחלון חלקי): מגיע = _trCarCost של החודש, נשאר = מגיע − שולם. תעודה שנוספה אחרי התשלום ⇒ נשאר.
// vat ⇒ a כולל מע"מ, והמחירון לפני מע"מ — מהיתרה יורד a בלי המע"מ.
// 💵 מהקופה = לקיחה (`cashbox.trPay`) באותה טרנזקציה; מחיקתה בקופה ⇒ התשלום יורד (_cashDelete ⇒ _trPayDrop).
// ⚠️ לא הוצאה: ההובלות נכנסות לדף העלויות לבד (trCostRange) — לא לרשום תשלום כזה ב-workerExpenses/variableExpenses.
let _trPays=null; // null = עוד לא נטען / הקריאה נכשלה ⇒ לא מציגים "לא שולם"
const TP_HOW={cash:'💵 מהקופה',check:'🧾 שיק',xfer:'🏦 העברה',old:'✔ שולם כבר'};
const _tpR=n=>Math.round((+n||0)*100)/100;
const _tpNet=p=>_tpR(+p.vat?(+p.a||0)/(1+p.vat/100):p.a);
const _tpOf=(c,m,l)=>(l||_trPays||[]).filter(p=>p.car===c&&p.m===m);
const _tpSum=l=>_tpR(l.reduce((s,p)=>s+_tpNet(p),0));
const _tpD=d=>d?String(d).slice(8,10)+'/'+String(d).slice(5,7)+'/'+String(d).slice(0,4):'';
const _tpTxt=p=>[TP_HOW[p.how]||'',p.no&&'מס\' '+p.no,_tpD(p.d)].filter(Boolean).join(' · ');
const _tpM=m=>m.slice(5,7)+'/'+m.slice(0,4);
async function trPayLoad(){
  try{const d=await fbGet('adminSettings','transportPay');_trPays=Array.isArray(d?.pays)?d.pays:[];}catch(e){_trPays=null;}
}
// [{m,c,due,noPrice}] — כל חודש שהטווח נוגע בו, מחושב על החודש השלם
let _tpRows=[];
async function _tpCalc(from,to){
  const t=todayStr();if(!/^\d{4}-\d{2}/.test(from)||!/^\d{4}-\d{2}/.test(to)||from>to)return [];
  const a=from.slice(0,7)+'-01',b=to.slice(0,7)+'-31';let all=_trIntake;
  if(from>a||(to<b&&to<t)){ // הטווח חלקי ⇒ הקליטה של החודשים השלמים
    const{collection,getDocs,query,where}=window._fb;
    all=(await getDocs(query(collection(db,'intake'),where('date','>=',a),where('date','<=',b)))).docs.map(x=>x.data()).filter(x=>x&&x.id);}
  const res=[];let[y,mo]=a.split('-').map(Number);const end=(b<t?b:t).slice(0,7);
  for(let i=0;i<24;i++){
    const m=y+'-'+pad2(mo);if(m>end)break;
    const r=_trCompute(m+'-01',m+'-31','',all.filter(x=>String(x.date).slice(0,7)===m));
    const cars=new Set([...r.keys.filter(Boolean),...(_trPays||[]).filter(p=>p.m===m).map(p=>p.car)]);
    cars.forEach(c=>{const x=r.by[c],q=x?_trSum(_trSum(_trZero(),x.out),x.in):{};
      const row={m,c,due:x?_tpR(_trCarCost(c,x,r.visits(c))):0,noPrice:trK().some(([k])=>q[k]>0&&!(+(_trPrices[c]||{})[k]))};
      if(row.due||_tpOf(c,m).length)res.push(row);});
    if(++mo>12){mo=1;y++;}
  }
  return res.sort((p,q)=>q.m.localeCompare(p.m)||trCarName(p.c).localeCompare(trCarName(q.c),'he'));
}
async function trPayRender(from,to,cf){
  const el=document.getElementById('tr-pay');if(!el||!_trMgr())return;
  if(!_trPays){el.innerHTML='<div style="font-size:12px;color:var(--amber-txt);margin-bottom:10px">⚠ רישום התשלומים למובילים לא נטען — בדוק חיבור ופתח שוב.</div>';return;}
  let rows;try{rows=await _tpCalc(from,to);}catch(e){el.innerHTML='<div style="font-size:12px;color:var(--amber-txt);margin-bottom:10px">⚠ התשלומים למובילים לא נטענו — בדוק חיבור.</div>';return;}
  if(document.getElementById('tr-pay')!==el||(document.getElementById('tr-from')?.value||'0000')!==from||(document.getElementById('tr-to')?.value||'9999')!==to)return; // הסינון השתנה בינתיים
  _tpRows=rows;const L=rows.filter(r=>!cf||r.c===cf);if(!L.length){el.innerHTML='';return;}
  const th='style="text-align:right;padding:6px 8px;font-size:12px;color:var(--txt3);font-weight:600;border-bottom:1px solid var(--brd)"',td='style="padding:6px 8px;border-bottom:1px solid var(--brd);font-size:13px;vertical-align:top"';
  el.innerHTML=`<div style="font-weight:700;font-size:14px;margin-bottom:4px">💳 תשלומים למובילים</div>
    <div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;margin-bottom:4px"><tr><th ${th}>חודש</th><th ${th}>מוביל</th><th ${th}>מגיע</th><th ${th}>שולם</th><th ${th}>נשאר</th><th ${th}></th></tr>
    ${L.map(r=>{const P=_tpOf(r.c,r.m),s=_tpSum(P),left=_tpR(r.due-s);
      return `<tr><td ${td}>${_tpM(r.m)}</td><td ${td}><b>${esc(trCarName(r.c))}</b></td><td ${td}>${dnMoney(r.due)}${r.noPrice?'<div style="font-size:11px;color:var(--amber-txt)">⚠ חסר מחיר</div>':''}</td>
        <td ${td}>${P.length?`<b>${dnMoney(s)}</b>`:'—'}${P.map(p=>`<div style="font-size:12px;color:var(--txt2,var(--txt3));margin-top:4px">${dnMoney(p.a)}${+p.vat?' כולל מע"מ':''} · ${esc(_tpTxt(p))}${p.note?' · '+esc(p.note):''} <button class="btn" title="בטל תשלום" style="font-size:11px;padding:2px 7px" onclick="trPayUndo('${escj(p.id)}')">↩</button></div>`).join('')}</td>
        <td ${td}>${left>0.009?`<b style="color:var(--amber-txt)">${dnMoney(left)}</b>`:left<-0.009?`<b style="color:var(--red-txt)">שולם ביתר ${dnMoney(-left)}</b>`:'<b style="color:var(--green-txt)">✅ שולם</b>'}</td>
        <td ${td}>${left>0.009?`<button class="btn primary" style="font-size:12px;padding:5px 10px;white-space:nowrap" onclick="trPayDlg('${escj(r.c)}','${r.m}')">💳 שולם</button>`:''}</td></tr>`;}).join('')}</table></div>
    <div style="font-size:11px;color:var(--txt3);margin-bottom:14px">מחושב לפי חודש שלם, גם כשהתאריכים למעלה חלקיים. ההובלות נכנסות לדף העלויות לבד — לא לרשום את התשלום גם בהוצאות.</div>`;
}
const _tpVat=()=>+(S.settings?.vatPct??18)||0;
let _tpDlg=null,_tpBusy=false;
function trPayDlg(c,m){
  const r=_tpRows.find(x=>x.c===c&&x.m===m);if(!r||!_trMgr())return;
  const left=_tpR(r.due-_tpSum(_tpOf(c,m)));if(!(left>0))return;_tpDlg={c,m,left};
  document.getElementById('tp-wrap')?.remove();const w=document.createElement('div');w.id='tp-wrap';
  w.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:flex-start;justify-content:center;z-index:10002;padding:16px;overflow-y:auto';
  const i='width:100%;font-size:14px',rd=(v,t,k)=>`<label style="display:block;font-size:14px;margin:5px 0;cursor:pointer"><input type="radio" name="tp-how" value="${v}"${k?' checked':''} style="width:auto;vertical-align:middle" onchange="_tpHow()"/> ${t}</label>`;
  w.innerHTML=`<div class="card" style="width:100%;max-width:400px;margin:auto">
    <div style="font-size:16px;font-weight:800">💳 תשלום ל${esc(trCarName(c))}</div>
    <div style="font-size:13px;color:var(--txt3);margin:2px 0 10px">הובלות ${_tpM(m)} · נשאר <b>${dnMoney(left)}</b>${r.noPrice?' · <span style="color:var(--amber-txt)">⚠ חסר מחיר לסוג הובלה</span>':''}</div>
    ${rd('cash','💵 מהקופה (נרשמת לקיחה לבד)')}${rd('check','🧾 שיק')}${rd('xfer','🏦 העברה בנקאית')}${rd('old','✔ שולם כבר — רק לסמן, בלי לרשום בקופה')}
    <div class="field" style="margin-top:10px"><label>סכום ששולם</label><input id="tp-a" type="number" step="0.01" min="0" inputmode="decimal" value="${left.toFixed(2)}" oninput="this.dataset.ed=1;_tpHint()" style="${i}"/></div>
    ${_tpVat()?`<label style="display:flex;gap:6px;align-items:center;font-size:13px;cursor:pointer;margin-bottom:8px"><input type="checkbox" id="tp-vat" style="width:auto" onchange="_tpVatChg()"/> הסכום כולל מע"מ ${_tpVat()}% (המחירון לפני מע"מ)</label>`:''}
    <div id="tp-chk" class="field" style="display:none"><label id="tp-no-l">מספר</label><input id="tp-no" type="text" maxlength="40" style="${i}"/></div>
    <div class="field"><label id="tp-d-l">תאריך תשלום</label><input id="tp-d" type="date" value="${todayStr()}" style="${i}"/></div>
    <div class="field"><label>הערה (לא חובה)</label><input id="tp-n" type="text" maxlength="100" style="${i}"/></div>
    <div id="tp-hint" style="font-size:13px;font-weight:600;min-height:18px"></div>
    <div style="display:flex;gap:8px;margin-top:10px"><button class="btn primary" id="tp-go" style="flex:1" onclick="trPayGo()">💾 שמור</button>
      <button class="btn" style="flex:1" onclick="if(!_tpBusy)document.getElementById('tp-wrap').remove()">ביטול</button></div></div>`;
  document.body.appendChild(w);_tpHint();
}
const _tpHowV=()=>document.querySelector('input[name="tp-how"]:checked')?.value||'';
function _tpHow(){const h=_tpHowV(),n=h==='check'||h==='xfer';document.getElementById('tp-chk').style.display=n?'':'none';
  document.getElementById('tp-no-l').textContent=h==='check'?'מספר שיק':'אסמכתא (לא חובה)';document.getElementById('tp-d-l').textContent=h==='check'?'תאריך פירעון':'תאריך תשלום';}
function _tpVatChg(){const a=document.getElementById('tp-a'),v=document.getElementById('tp-vat').checked;if(!a.dataset.ed)a.value=(_tpDlg.left*(v?1+_tpVat()/100:1)).toFixed(2);_tpHint();}
const _tpForm=()=>({a:_tpR(parseFloat(document.getElementById('tp-a').value)),vat:document.getElementById('tp-vat')?.checked?_tpVat():0});
// סכום עם מע"מ חוזר מחילוק ⇒ אגורה לכאן או לכאן נחשבת "שולם במלואו"
const _tpLeftAfter=f=>_tpR(_tpDlg.left-_tpNet(f));
function _tpHint(){const el=document.getElementById('tp-hint'),f=_tpForm(),l=_tpLeftAfter(f);if(!el)return;
  el.style.color=!(f.a>0)||l<-0.009?'var(--red-txt)':l>0.009?'var(--amber-txt)':'var(--green-txt)';
  el.textContent=!(f.a>0)?'יש להזין סכום':l>0.009?'תשלום חלקי — יישאר '+dnMoney(l):l<-0.009?'יותר ממה שנשאר, ב-'+dnMoney(-l):'✅ יסגור את החודש';}
async function trPayGo(){
  if(_tpBusy||!_tpDlg||!_trMgr())return;const{c,m,left}=_tpDlg,how=_tpHowV(),f=_tpForm(),g=id=>(document.getElementById(id)?.value||'').trim();
  if(!how){showToast('⚠ בחר איך שולם','var(--red-txt)');return;}
  if(!(f.a>0)){showToast('⚠ יש להזין סכום','var(--red-txt)');return;}
  const no=how==='check'||how==='xfer'?g('tp-no'):'',d=g('tp-d');
  if(how==='check'&&!no){showToast('⚠ חסר מספר שיק','var(--red-txt)');return;}
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d)){showToast('⚠ חסר תאריך','var(--red-txt)');return;}
  if(!S.fbConnected||!db){showToast('⚠ אין חיבור — לא נשמר','var(--red-txt)');return;}
  _tpBusy=true;const go=document.getElementById('tp-go');go.disabled=true;
  try{
    if(_tpLeftAfter(f)<-0.009&&!await showConfirm('⚠ יותר ממה שנשאר','נשאר '+dnMoney(left)+', והזנת '+dnMoney(f.a)+(f.vat?' כולל מע"מ':'')+'. לשמור בכל זאת?','שמור','חזור'))return;
    const now=new Date(),ts=Date.now(),id='tp_'+ts,name=trCarName(c),n=g('tp-n'),known=_tpOf(c,m).map(p=>p.id).sort().join();
    const pay={id,car:c,m,a:f.a,how,d,by:S.user.name||'',at:ts,...(f.vat?{vat:f.vat}:{}),...(no?{no}:{}),...(n?{note:n}:{})};let rec=null;
    if(how==='cash'){rec={id:'cash_'+ts+'_'+S.user.id,type:'out',workerId:S.user.id,workerName:S.user.name,dept:S.user.dept||'',amount:f.a,desc:'🚛 הובלות '+_tpM(m)+' · '+name+(n?' · '+n:''),photo:'',
      date:d,time:pad2(now.getHours())+':'+pad2(now.getMinutes()),ts,trPay:id};pay.cashId=rec.id;}
    const{runTransaction,doc}=window._fb,ref=doc(db,'adminSettings','transportPay');let next;
    await _pw(runTransaction(db,async tx=>{
      const cur=(await tx.get(ref)).data()?.pays||[];next=[...cur,pay];
      if(_tpOf(c,m,cur).map(p=>p.id).sort().join()!==known){_trPays=cur;throw new Error('changed');} // נרשם תשלום ממכשיר אחר
      tx.set(ref,{pays:next});if(rec)tx.set(doc(db,'cashbox',rec.id),rec);
    }),'adminSettings/transportPay');
    _trPays=next;document.getElementById('tp-wrap')?.remove();
    if(rec){if(Array.isArray(S.cashbox)&&!S.cashbox.some(x=>x.id===rec.id))S.cashbox.unshift(rec);_cashTg(rec);try{renderCashbox();}catch(_){}}
    else if(how!=='old')sendTelegram('🚛 תשלום למוביל — '+name+' · '+dnMoney(f.a)+(f.vat?' כולל מע"מ':'')+'\n📅 הובלות '+_tpM(m)+'\n'+_tpTxt(pay)+(n?'\n📝 '+n:'')+'\n👤 '+(S.user.name||'')).catch(()=>{});
    showToast('✅ נרשם תשלום ל'+name);_tpRe();
  }catch(e){
    if(e?.message==='changed'){document.getElementById('tp-wrap')?.remove();_tpRe();showToast('⚠ נרשם בינתיים תשלום ממכשיר אחר — בדוק מה נשאר','var(--amber-txt)',7000);}
    else showToast('❌ לא נשמר: '+(e?.message||e),'var(--red-txt)',6000);
  }finally{_tpBusy=false;if(go)go.disabled=false;}
}
function _tpRe(){return trPayRender(document.getElementById('tr-from')?.value||'0000',document.getElementById('tr-to')?.value||'9999',document.getElementById('tr-car')?.value||'');}
async function trPayUndo(id){
  const p=(_trPays||[]).find(x=>x.id===id);if(!p||!_trMgr()||_tpBusy)return;
  if(!await showConfirm('↩ ביטול תשלום',esc(trCarName(p.car))+' · הובלות '+_tpM(p.m)+' · '+dnMoney(p.a)+'\n'+esc(_tpTxt(p))+(p.cashId?'\nגם הלקיחה תימחק מהקופה.':''),'בטל את התשלום','חזור'))return;
  if(!S.fbConnected||!db){showToast('⚠ אין חיבור','var(--red-txt)');return;}
  _tpBusy=true;
  try{
    await _trPayDrop(id,p.cashId);
    if(p.cashId){const r=(S.cashbox||[]).find(x=>x.id===p.cashId);S.cashbox=(S.cashbox||[]).filter(x=>x.id!==p.cashId);if(r)_cashTg(r,true);try{renderCashbox();}catch(_){}}
    showToast('↩ התשלום בוטל');_tpRe();
  }catch(e){showToast('❌ לא בוטל: '+(e?.message||e),'var(--red-txt)',6000);}finally{_tpBusy=false;}
}
async function _trPayDrop(id,cashId){
  const{runTransaction,doc}=window._fb,ref=doc(db,'adminSettings','transportPay');let next;
  await _pw(runTransaction(db,async tx=>{const cur=(await tx.get(ref)).data()?.pays||[];next=cur.filter(x=>x.id!==id);
    if(next.length!==cur.length)tx.set(ref,{pays:next});if(cashId)tx.delete(doc(db,'cashbox',cashId));}),'adminSettings/transportPay');
  _trPays=next;
}
// 🖨 שורות "שולם / נשאר" בדוח המוביל עם מחירים — רק כשהדוח הוא חודש שלם אחד (אחרת הסכומים לא באותו בסיס)
function trPayRep(c,from,to,tot){
  const m=from.slice(0,7),t=todayStr(),last=new Date(+m.slice(0,4),+m.slice(5,7),0).getDate();
  if(!_trPays||from.slice(8)!=='01'||to.slice(0,7)!==m||(to<m+'-'+pad2(last)&&to<t))return'';
  const P=_tpOf(c,m);if(!P.length)return'';const left=_tpR(tot-_tpSum(P));
  return P.map(p=>`<tr><td colspan="5">שולם · ${esc(_tpTxt(p).replace(/^\S+ /,''))}${+p.vat?` · ${dnMoney(p.a)} כולל מע"מ`:''}</td><td class="n">${dnMoney(_tpNet(p))}</td></tr>`).join('')
    +`<tr><td colspan="5">${left<-0.009?'שולם ביתר':'נשאר לתשלום'}</td><td class="n">${dnMoney(Math.abs(left)<=0.009?0:Math.abs(left))}</td></tr>`;
}
