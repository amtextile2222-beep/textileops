// ─── 👕 לקוח שמחייב דגם לאישור (06/12/2026, החלטת המשתמש) ─────────────────────────────
// customerInfo[c].smpReq = דגם לאישור בתחילת העבודה · smpSer = סדרת מידות לאישור (smpSerN מידות, ברירת מחדל 3).
// תזכורת בלבד — לא חוסם: תג על כרטיס ההזמנה בלוח מצב הזמנות + טלגרם (רישום משותף tgAlertLog, כל 3 ימים עד שנשלח).
// • דגם ראשון — חסר כשהתחילה תפירה (נסרקה משימה במחלקת תפירה/אריזה) ואין אף תעודת דגם לאישור (או דגם שנשאר אצל הלקוח).
// • סדרה — חסרה כשיש לפחות N מידות שסיימו את כל שלבי התפירה (יחידה אחת לפחות), ואין תעודת דגם עם N מידות שונות.
// • נשלח ועוד לא אושר / לא אושר — תג בלבד (smpState).
function _smpReqCfg(c){const ci=(S.customerInfo||{})[c]||{};return{first:!!ci.smpReq,ser:!!ci.smpSer,n:Math.max(2,Math.min(8,+ci.smpSerN||3))};}
const _smpShs=p=>prodShipments(p).filter(s=>isSmpSh(s)||s.kept);
const _shSizes=s=>new Set((s.rows||[]).filter(r=>!isUnsewn(r)&&(parseInt(r.qty)||0)>0).map(r=>String(r.size??'')));
// מידות שסיימו את כל שלבי התפירה של המוצר (לפחות יחידה) — מהמשימות שנסגרו
function _sewnSizes(p,tasks){
  const sewSt=(p.workSteps||[]).filter(s=>pipeFamOfStep(s)==='sew').map(s=>stepName(s).trim()).filter(Boolean);
  const seen=new Set(),d={};
  for(const t of tasks||[]){
    if(!(t.duration>0)||t.isSample||pipeFamOfDept(t.dept)!=='sew')continue; // 👕 משימת דגם — לא "מידה שנתפרה"
    const k=coverKey(t);if(seen.has(k))continue;seen.add(k);
    const z=String(t.size??''),nm=String(t.taskType||'').trim();(d[z]=d[z]||{})[nm]=1;
  }
  return Object.keys(d).filter(z=>!sewSt.length||sewSt.every(nm=>d[z][nm]));
}
// null = אין דרישה / אין מה להציג. a = התראות לשליחה (first/ser), w = מצב הדגם שנשלח (תג בלבד)
function smpReqOf(p,tasks,st){
  if(!p||p.isSample)return null;
  const c=_smpReqCfg(p.cust);if(!c.first&&!c.ser)return null;
  if(st&&st.shipped)return null; // כבר יצאה תעודה רגילה
  const shs=_smpShs(p),a=[];
  const started=!!st&&(st.scans.sew>0||st.scans.pack>0);
  if(c.first&&started&&!shs.length)a.push({k:'first',txt:'👕 צריך לשלוח דגם לאישור'});
  if(c.ser&&!shs.some(s=>_shSizes(s).size>=c.n)){
    const z=_sewnSizes(p,tasks);
    if(z.length>=c.n)a.push({k:'ser',txt:'📏 צריך לשלוח סדרה של '+c.n+' מידות לאישור',sz:z.map(x=>szLbl(x,p))});
  }
  let w=null;
  if(shs.length){const ss=smpState(p);
    if(ss.dec&&ss.dec.k==='no'&&!ss.open)w={k:'no',txt:'✖ הדגם לא אושר'};
    else if(ss.open)w={k:'wait',txt:'⏳ דגם ממתין לאישור'};}
  return a.length||w?{a,w,n:c.n}:null;
}
// תגים על כרטיס ההזמנה בלוח
function smpReqBadges(r){
  if(!r)return'';
  const sz=x=>x.sz?' (נתפרו מידות '+x.sz.join(', ')+')':'';
  return r.a.map(x=>`<div style="width:100%;font-size:10px;font-weight:700;color:var(--red-txt)" title="${esc('הלקוח מחייב דגם לאישור — ראה פרטי לקוח'+sz(x))}">${esc(x.txt)}</div>`).join('')
    +(r.w?`<div style="width:100%;font-size:10px;font-weight:700;color:${r.w.k==='no'?'var(--red-txt)':'var(--amber-txt,#b45309)'}">${esc(r.w.txt)}</div>`:'');
}
// 📨 בדיקה תקופתית לטלגרם — כל 10 דק' במכשיר מחובר, בשעות העבודה, אחרי שהמשימות הגיעו מהשרת.
// המשימות = החלון שבזיכרון (14 יום) + הפעילות — מספיק כדי לזהות תחילת תפירה / מידות שנתפרו לאחרונה
let _smpReqBusy=false;
async function _smpReqTick(){
  if(_smpReqBusy||!S.user||!db||!S.fbConnected||!_activeTasksReady||!S.settings?.waEnabled||!waInWorkingHours())return;
  const prods=(S.products||[]).filter(p=>{const c=_smpReqCfg(p.cust);return(c.first||c.ser)&&!p.isSample;});
  if(!prods.length)return;
  _smpReqBusy=true;
  try{
    const by={},cache={};
    for(const t of [...(S.histTasks||[]),...(S.activeTasks||[])]){const k=t.cust+'|'+t.prod+'|'+taskOrderStamp(t,cache);(by[k]||(by[k]=[])).push(t);}
    const items=[];
    for(const p of prods){
      const ts=by[p.cust+'|'+p.prod+'|'+prodStampOf(p)]||[];if(!ts.length)continue;
      const r=smpReqOf(p,ts,pipeStateOf(p,ts));if(!r)continue;
      r.a.forEach(x=>items.push({key:'smp'+x.k+':'+p.id,p,x}));
    }
    const fresh=items.filter(i=>!S.tgSentAlerts?.[i.key]);if(!fresh.length)return;
    if(!S.tgSentAlerts)S.tgSentAlerts={};fresh.forEach(i=>{S.tgSentAlerts[i.key]=true;});
    const got=await _tgClaimAlerts(fresh.map(i=>i.key),null);
    const send=fresh.filter(i=>got.keys.includes(i.key));if(!send.length)return;
    const lines=send.map(i=>i.x.txt+' — '+(S.customerNames?.[i.p.cust]||i.p.cust)+' · '+i.p.prod+(i.p.name?' '+i.p.name:'')+((parseInt(i.p.orderNo,10)||0)?' #'+String(i.p.orderNo).padStart(3,'0'):'')
      +(i.x.sz?' (נתפרו מידות '+i.x.sz.join(', ')+')':''));
    const ok=await sendTelegram('TextileOps — דגם לאישור:\n'+lines.join('\n'));
    if(!ok)_tgReleaseAlerts(send.map(i=>i.key),false);
  }catch(e){console.warn('smpReq:',e?.message||e);}
  finally{_smpReqBusy=false;}
}
setInterval(_smpReqTick,10*60e3);setTimeout(_smpReqTick,90e3);
