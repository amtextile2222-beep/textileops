// 📒 לשונית רואה חשבון (19/12/2026, בקשת המשתמש) — מנהל בלבד.
// חודש ⇒ חשבוניות הכנסה (חשבוניות המס שנרשמו מהפנקס — taxInvs בחשבוניות העסקה, לפי תאריך חשבונית המס)
// + הוצאות: לשונית ההוצאות (לפי תאריך, רק הסוגים שנבחרו) · הוצאות משתנות מדף העלויות (חודש השיוך) ·
//   הובלות — לתשלום לכל מוביל שנבחר (_trCompute/_trCarCost מ-30, אותו חישוב כמו בחלון ההובלות) ·
//   הוצאות ידניות עם צילום/קובץ (רק ללשונית הזו).
// ⚙ מה נכנס: adminSettings/acct = {xcats:[סוגים שלא נכנסים; '_none' = בלי סוג], novar:bool, cars:[מובילים שנכנסים]}
//   — סוג חדש נכנס אוטומטית, מוביל — רק כשסומן.
// ✍ ידניות: adminSettings/acct_YYYY-MM.man=[{id,d,desc,amount,n:מס' קבצים}] · הקבצים: acctFiles/{id}={files:[{n,u}]} (Rules: מנהל).
// "⬇ הורד ZIP" = קובץ אחד לשליחה: הכנסות.csv, הוצאות.csv (נפתחים באקסל) + תיקיות הצילומים.
let _acM='',_acD=null,_acCfg={xcats:[],novar:false,cars:[]};
function _acPrevMonth(){const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-1);return d.getFullYear()+'-'+pad2(d.getMonth()+1);}
function renderAcct(){
  const el=document.getElementById('ac-month');if(!el)return;
  if(!el.value)el.value=_acM||_acPrevMonth();
  if(_acD&&_acD.m===el.value)return _acDraw();
  acLoad();
}
const _acPay=e=>e.pay==='check'?'שיק/העברה'+(e.chk?.no?' '+e.chk.no:''):e.pay==='cash'?'מהקופה':_expPaid(e)?'שולם':e.pay==='open'?'לא שולם':'';
async function acLoad(){
  if(S.user?.role!=='manager')return;
  const m=document.getElementById('ac-month')?.value||'';if(!m)return;
  _acM=m;const box=document.getElementById('ac-body');
  if(!db||!S.fbConnected){box.innerHTML='<div style="color:var(--red-txt)">⚠ אין חיבור</div>';return;}
  box.innerHTML='<div style="color:var(--txt3);padding:12px">⏳ טוען…</div>';
  const[y,mo]=m.split('-').map(Number),from=m+'-01',to=m+'-'+pad2(new Date(y,mo,0).getDate());
  let man=[],trans=[];
  try{
    const[cfg,md,tp]=await Promise.all([fbGet('adminSettings','acct'),fbGet('adminSettings','acct_'+m),fbGet('adminSettings','transport'),_pfLoad()]);
    _acCfg={xcats:cfg?.xcats||[],novar:!!cfg?.novar,cars:cfg?.cars||[]};man=Array.isArray(md?.man)?md.man:[];
    _trPrices=tp?.p||{};_trTrips=Array.isArray(tp?.trip)?tp.trip:[];_trNoTrip=Array.isArray(tp?.noTrip)?tp.noTrip:[];
    await _trLoadIntake(from,to,true);
    const r=_trCompute(from,to,'');
    trans=r.keys.filter(Boolean).map(c=>({car:c,cost:Math.round(_trCarCost(c,r.by[c],r.visits(c))*100)/100,nOut:r.by[c].nOut,nIn:r.by[c].nIn}));
  }catch(e){box.innerHTML='<div style="color:var(--red-txt)">⚠ הטעינה נכשלה: '+esc(e.message||e.code||'')+'</div>';return;}
  const inc=[];
  _pfList.forEach(d=>(d.taxInvs||[]).forEach(t=>{if(String(t.date||'').slice(0,7)===m)inc.push({...t,pf:d._id,pfNo:d.no||'',cust:d.custName||S.customerNames?.[d.cust]||d.cust||'',void:!!d.void});}));
  inc.sort((a,b)=>String(a.date).localeCompare(b.date)||String(a.no).localeCompare(String(b.no)));
  const wexp=(S.workerExpenses||[]).filter(e=>String(e.date||'').slice(0,7)===m).map(e=>({src:'w',id:e.id,ck:e.cat||'_none',date:e.date,desc:e.desc||'',cat:e.cat?expCatName(e.cat):'',amount:+e.amount||0,by:e.workerName||'',pay:_acPay(e),photo:e.photo||''}));
  const vexp=(S.costs?.variableExpenses||[]).filter(e=>vexpMonth(e)===m).map(e=>({src:'v',date:e.date||'',desc:e.desc||'',cat:'הוצאה משתנה (עלויות)',amount:+e.amount||0,by:'',pay:'',photo:''}));
  _acD={m,to,inc,wexp,vexp,trans,man};_acDraw();
}
// רשימת ההוצאות לפי הבחירה ב-⚙
function _acExp(){
  const{wexp,vexp,trans,man,to}=_acD,c=_acCfg;
  return wexp.filter(e=>!c.xcats.includes(e.ck))
    .concat(c.novar?[]:vexp)
    .concat(trans.filter(t=>c.cars.includes(t.car)&&t.cost>0).map(t=>({src:'t',date:to,desc:'הובלות — '+trCarName(t.car)+' ('+t.nOut+' תעודות, '+t.nIn+' קליטות)',cat:'הובלות',amount:t.cost,by:'',pay:'',photo:''})))
    .concat(man.map(x=>({src:'m',id:x.id,date:x.d,desc:x.desc||'',cat:'ידני',amount:+x.amount||0,by:'',pay:'',photo:'',n:+x.n||0})))
    .sort((a,b)=>String(a.date).localeCompare(b.date));
}
function _acDraw(){
  const box=document.getElementById('ac-body');if(!box||!_acD)return;
  const{inc}=_acD,exp=_acExp(),sum=(l,k)=>l.reduce((s,x)=>s+(+x[k]||0),0),c=_acCfg;
  const th='style="padding:5px 6px;text-align:right;border-bottom:1px solid var(--brd);font-size:11px;color:var(--txt2)"',td='style="padding:5px 6px;border-bottom:0.5px solid var(--b);font-size:12px"';
  const noImg=exp.filter(e=>(e.src==='w'&&!e.photo)||(e.src==='m'&&!e.n)).length,noTax=inc.filter(t=>!+t.imgs).length;
  const chip=(on,lbl,cb)=>`<label style="display:inline-flex;align-items:center;gap:4px;font-size:12px;padding:4px 9px;border:1px solid var(--brd);border-radius:999px;margin:0 0 6px 6px;cursor:pointer;white-space:nowrap;background:${on?'var(--blue-bg,#e0f2fe)':'transparent'}"><input type="checkbox" ${on?'checked':''} onchange="${cb}" style="margin:0">${lbl}</label>`;
  const cats=expCatsAll().filter(x=>!x.off||_acD.wexp.some(e=>e.ck===x.k));
  box.innerHTML=`
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
    <div class="card" style="flex:1;min-width:140px;margin:0"><div style="font-size:11px;color:var(--txt3)">🧾 הכנסות (${inc.length})</div><div style="font-size:18px;font-weight:700">${dnMoney(sum(inc,'total'))}</div><div style="font-size:11px;color:var(--txt3)">מע"מ ${dnMoney(sum(inc,'vat'))}</div></div>
    <div class="card" style="flex:1;min-width:140px;margin:0"><div style="font-size:11px;color:var(--txt3)">💸 הוצאות (${exp.length})</div><div style="font-size:18px;font-weight:700">${dnMoney(sum(exp,'amount'))}</div><div style="font-size:11px;color:${noImg?'var(--amber-txt)':'var(--txt3)'}">${noImg?'⚠ '+noImg+' בלי צילום קבלה':'לכולן יש צילום'}</div></div>
  </div>
  <details class="card" style="margin-bottom:12px"><summary class="sec" style="cursor:pointer;margin:0">⚙ מה נכנס לדוח ההוצאות</summary>
    <div style="font-size:12px;font-weight:600;margin:10px 0 6px">סוגי הוצאות (מלשונית ההוצאות)</div>
    <div>${cats.map(x=>chip(!c.xcats.includes(x.k),esc(x.n),`acCfgSet('cat','${escj(x.k)}',this.checked)`)).join('')}${chip(!c.xcats.includes('_none'),'בלי סוג',"acCfgSet('cat','_none',this.checked)")}</div>
    <div style="font-size:12px;font-weight:600;margin:8px 0 6px">🚛 הובלות — לתשלום לנהג/מוביל</div>
    <div>${trCarriers().map(x=>{const t=_acD.trans.find(y=>y.car===x.id);return chip(c.cars.includes(x.id),esc(x.name)+(t?' · '+dnMoney(t.cost):''),`acCfgSet('car','${escj(x.id)}',this.checked)`);}).join('')||'<span style="font-size:11px;color:var(--txt3)">אין מובילים</span>'}</div>
    <div style="font-size:12px;font-weight:600;margin:8px 0 6px">אחר</div>
    <div>${chip(!c.novar,'הוצאות משתנות מדף העלויות',"acCfgSet('var','',this.checked)")}</div>
  </details>
  <div class="card" style="margin-bottom:12px"><div class="sec">🧾 חשבוניות הכנסה (חשבוניות מס)</div>
    ${inc.length?`<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><thead><tr><th ${th}>מס'</th><th ${th}>תאריך</th><th ${th}>לקוח</th><th ${th}>לפני מע"מ</th><th ${th}>מע"מ</th><th ${th}>סה"כ</th><th ${th}>צילום</th></tr></thead><tbody>
    ${inc.map(t=>`<tr><td ${td}><b>${esc(String(t.no))}</b>${t.void?' <span class="badge gray">עסקה בוטלה</span>':''}</td><td ${td}>${esc(t.date)}</td><td ${td}>${esc(t.cust)}</td><td ${td}>${dnMoney(t.net)}</td><td ${td}>${dnMoney(t.vat)}</td><td ${td}><b>${dnMoney(t.total)}</b></td><td ${td}>${+t.imgs?'📷 '+(+t.imgs):'<span style="color:var(--amber-txt)">—</span>'}</td></tr>`).join('')}
    </tbody></table></div>${noTax?`<div style="font-size:11px;color:var(--amber-txt);margin-top:6px">⚠ ${noTax} בלי צילום — אפשר לצרף בחלון השיקים של חשבונית העסקה</div>`:''}`:'<div style="font-size:12px;color:var(--txt3)">לא נרשמו חשבוניות מס בחודש הזה</div>'}
  </div>
  <div class="card"><div class="sec">💸 חשבוניות וקבלות הוצאה</div>
    <details style="margin-bottom:10px"><summary style="font-size:13px;font-weight:600;cursor:pointer">➕ הוצאה ידנית (עם צילום או קובץ)</summary>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;align-items:flex-end">
        <div class="field" style="margin:0;flex:1;min-width:120px"><label>תאריך</label><input type="date" id="ac-m-d" value="${_acD.to}" style="font-size:13px"/></div>
        <div class="field" style="margin:0;flex:2;min-width:160px"><label>פירוט</label><input type="text" id="ac-m-desc" placeholder="לדוגמה: חשבון חשמל" style="font-size:13px"/></div>
        <div class="field" style="margin:0;flex:1;min-width:100px"><label>סכום (₪)</label><input type="number" id="ac-m-amt" min="0" step="0.01" style="font-size:13px"/></div>
      </div>
      <div class="field" style="margin-top:8px"><label>צילום / קובץ (תמונה או PDF, אפשר כמה)</label><input type="file" id="ac-m-file" multiple accept="image/*,application/pdf,.pdf" style="font-size:13px"/></div>
      <button class="btn primary" id="ac-m-save" style="width:100%;margin-top:8px" onclick="acManSave()">💾 הוסף לדוח</button>
    </details>
    ${exp.length?`<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><thead><tr><th ${th}>תאריך</th><th ${th}>פירוט</th><th ${th}>סוג</th><th ${th}>סכום</th><th ${th}>תשלום</th><th ${th}>קבלה</th></tr></thead><tbody>
    ${exp.map((e,i)=>`<tr><td ${td}>${esc(e.date)}</td><td ${td}>${esc(e.desc)}${e.by?`<div style="font-size:10px;color:var(--txt3)">👤 ${esc(e.by)}</div>`:''}</td><td ${td}>${esc(e.cat)}</td><td ${td}><b>${dnMoney(e.amount)}</b></td><td ${td}>${esc(e.pay)}</td>
      <td ${td} style="white-space:nowrap">${e.photo?`<button class="btn" style="font-size:11px;padding:2px 8px" onclick="acViewImg('${escj(e.id)}')">🖼</button>`:e.src==='m'&&e.n?`<button class="btn" style="font-size:11px;padding:2px 8px" onclick="acManView('${escj(e.id)}')">📎 ${e.n}</button>`:e.src==='w'||e.src==='m'?'<span style="color:var(--amber-txt)">—</span>':''}${e.src==='m'?` <button class="btn" style="font-size:11px;padding:2px 6px" onclick="acManDel('${escj(e.id)}')">🗑</button>`:''}</td></tr>`).join('')}
    </tbody></table></div>`:'<div style="font-size:12px;color:var(--txt3)">אין הוצאות בחודש הזה</div>'}
  </div>`;
}
function acViewImg(id){if(id)viewExpensePhoto(id);}
async function acCfgSet(kind,k,on){
  const c={xcats:[..._acCfg.xcats],novar:_acCfg.novar,cars:[..._acCfg.cars]};
  if(kind==='cat')c.xcats=on?c.xcats.filter(x=>x!==k):[...new Set([...c.xcats,k])];
  if(kind==='car')c.cars=on?[...new Set([...c.cars,k])]:c.cars.filter(x=>x!==k);
  if(kind==='var')c.novar=!on;
  _acCfg=c;_acDraw();
  try{await fbSet('adminSettings','acct',{...c,by:S.user?.name||'',at:Date.now()});}catch(e){showToast('⚠ הבחירה לא נשמרה: '+(e.message||''),'var(--red-txt)');}
}
// ── ✍ הוצאה ידנית ──
const AC_FILE_MAX=950000; // מסמך Firestore עד 1MB
async function _acReadFiles(list){
  const out=[];
  for(const f of list){
    const pdf=/pdf$/i.test(f.type)||/\.pdf$/i.test(f.name);
    if(pdf&&f.size<=AC_FILE_MAX*0.7){ // PDF קטן — כמו שהוא (base64 מגדיל ב-⅓)
      const u=await new Promise(res=>{const r=new FileReader();r.onload=e=>res(e.target.result);r.onerror=()=>res(null);r.readAsDataURL(f);});
      if(u){out.push({n:f.name,u});continue;}
    }
    (await _fileToImgs(f,6)).forEach((u,i,a)=>out.push({n:f.name.replace(/\.[^.]+$/,'')+(a.length>1?'_'+(i+1):'')+'.jpg',u}));
  }
  return out;
}
async function _acManWrite(fn){
  const m=_acD.m,d=await fbGet('adminSettings','acct_'+m),man=fn(Array.isArray(d?.man)?d.man:[]);
  await fbSet('adminSettings','acct_'+m,{man,by:S.user?.name||'',at:Date.now()});
  _acD.man=man;
}
async function acManSave(){
  if(S.user?.role!=='manager'||!_acD)return;
  const d=document.getElementById('ac-m-d')?.value||'',desc=(document.getElementById('ac-m-desc')?.value||'').trim(),amount=Math.round((parseFloat(document.getElementById('ac-m-amt')?.value)||0)*100)/100;
  if(!desc){alert('יש להזין פירוט');return;}
  if(!(amount>0)){alert('יש להזין סכום');return;}
  if(d.slice(0,7)!==_acD.m&&!confirm('התאריך לא בחודש שנבחר ('+_acD.m+') — ההוצאה תירשם בחודש הזה בכל זאת. להמשיך?'))return;
  const btn=document.getElementById('ac-m-save');if(btn){btn.disabled=true;btn.textContent='⏳ שומר…';}
  try{
    const files=await _acReadFiles([...(document.getElementById('ac-m-file')?.files||[])]);
    if(files.reduce((s,x)=>s+x.u.length,0)>AC_FILE_MAX){alert('הקבצים גדולים מדי — פצל לשתי הוצאות או צרף פחות עמודים');return;}
    const id='am'+Date.now();
    if(files.length)await fbSet('acctFiles',id,{files,m:_acD.m,by:S.user?.name||'',at:Date.now()});
    await _acManWrite(l=>[...l,{id,d,desc,amount,n:files.length}]);
    showToast('✅ נוסף לדוח');_acDraw();
  }catch(e){showToast('⚠ השמירה נכשלה: '+(e.message||''),'var(--red-txt)',6000);}
  finally{if(btn){btn.disabled=false;btn.textContent='💾 הוסף לדוח';}}
}
async function acManDel(id){
  const x=(_acD?.man||[]).find(y=>y.id===id);if(!x)return;
  if(!await showConfirm('מחיקת הוצאה ידנית','למחוק את "'+esc(x.desc)+'" ('+dnMoney(x.amount)+') והקבצים שלה?','מחק','חזור'))return;
  try{await _acManWrite(l=>l.filter(y=>y.id!==id));if(+x.n)try{await fbDel('acctFiles',id);}catch(e){}_acDraw();showToast('🗑 נמחק');}
  catch(e){showToast('⚠ המחיקה נכשלה: '+(e.message||''),'var(--red-txt)');}
}
async function acManView(id){
  try{
    const d=await fbGet('acctFiles',id),fl=d?.files||[];if(!fl.length){showToast('⚠ הקובץ לא נמצא','var(--amber-txt)');return;}
    for(const f of fl){const x=_acDataUrl(f.u);if(!x)continue;
      if(x.ext==='pdf'){await _dlFile(new Blob([x.b],{type:'application/pdf'}),f.n||'file.pdf');continue;}
      closeExpensePhoto();const ov=document.createElement('div');ov.id='exp-photo-overlay';
      ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.9);z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:16px;overflow-y:auto';
      ov.onclick=closeExpensePhoto;
      ov.innerHTML=fl.filter(g=>/^data:image\//.test(g.u)).map(g=>`<img src="${g.u}" style="max-width:96vw;max-height:80vh;border-radius:6px"/>`).join('')+'<button style="background:#fff;color:#111;border:none;border-radius:8px;padding:10px 28px;font-size:15px;font-weight:600;cursor:pointer">✕ סגור</button>';
      document.body.appendChild(ov);break;}
  }catch(e){showToast('⚠ '+(e.message||''),'var(--red-txt)');}
}
// ── ZIP בלי ספרייה (שיטת store — הצילומים כבר דחוסים) ──
let _crcT=null;
function _crc32(b){if(!_crcT){_crcT=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;_crcT[n]=c>>>0;}}
  let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=_crcT[(c^b[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0;}
function _zipBlob(files){
  const enc=new TextEncoder(),parts=[],cen=[];let off=0;
  const u16=v=>[v&255,(v>>8)&255],u32=v=>[v&255,(v>>8)&255,(v>>16)&255,(v>>>24)&255];
  const now=new Date(),dt=((now.getHours()<<11)|(now.getMinutes()<<5)|(now.getSeconds()>>1)),dd=(((now.getFullYear()-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate());
  for(const f of files){
    const nm=enc.encode(f.name),data=f.data,crc=_crc32(data);
    const common=[...u16(20),...u16(0x0800),...u16(0),...u16(dt),...u16(dd),...u32(crc),...u32(data.length),...u32(data.length),...u16(nm.length),...u16(0)];
    const lh=new Uint8Array([...u32(0x04034b50),...common]);
    parts.push(lh,nm,data);
    cen.push(new Uint8Array([...u32(0x02014b50),...u16(20),...common,...u16(0),...u16(0),...u16(0),...u32(0),...u32(off)]),nm);
    off+=lh.length+nm.length+data.length;
  }
  const cs=cen.reduce((s,x)=>s+x.length,0);
  const end=new Uint8Array([...u32(0x06054b50),...u16(0),...u16(0),...u16(files.length),...u16(files.length),...u32(cs),...u32(off),...u16(0)]);
  return new Blob([...parts,...cen,end],{type:'application/zip'});
}
function _acDataUrl(s){const m=/^data:([\w.+\/-]+);base64,(.*)$/.exec(String(s||''));if(!m)return null;
  const bin=atob(m[2]),b=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)b[i]=bin.charCodeAt(i);
  return {b,ext:({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'})[m[1]]||'bin'};}
const _acFn=s=>String(s||'').replace(/[\\\/:*?"<>|\n\r\t]+/g,'_').trim().slice(0,40);
const _acCsv=rows=>new TextEncoder().encode('\uFEFF'+rows.map(r=>r.map(v=>{v=v==null?'':String(v);return /[",\n\r]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;}).join(',')).join('\r\n'));
const _acN=v=>(Math.round((+v||0)*100)/100).toFixed(2);
async function acZip(){
  if(S.user?.role!=='manager'||!_acD)return;
  const btn=document.getElementById('ac-zip');if(btn){btn.disabled=true;btn.textContent='⏳ מכין…';}
  try{
    const{m,inc}=_acD,exp=_acExp(),files=[],{doc,getDoc}=window._fb;let miss=0;
    const incRows=[['מס\' חשבונית מס','תאריך','לקוח','חשבונית עסקה','לפני מע"מ','מע"מ','סה"כ','צילום']];
    for(const t of inc){
      const names=[];
      if(+t.imgs){try{const s=await getDoc(doc(db,'checkImages',t.pf+'_'+t.id));(s.data()?.imgs||[]).forEach((u,k)=>{const x=_acDataUrl(u);if(!x)return;
        const n='הכנסות/'+_acFn(t.no)+'_'+_acFn(t.cust)+(k?'_'+(k+1):'')+'.'+x.ext;files.push({name:n,data:x.b});names.push(n);});}catch(e){miss++;}}
      incRows.push([t.no,t.date,t.cust+(t.void?' (עסקה בוטלה)':''),t.pfNo,_acN(t.net),_acN(t.vat),_acN(t.total),names.join(' ; ')||'אין צילום']);
    }
    incRows.push([],['סה"כ','','','',_acN(inc.reduce((s,x)=>s+(+x.net||0),0)),_acN(inc.reduce((s,x)=>s+(+x.vat||0),0)),_acN(inc.reduce((s,x)=>s+(+x.total||0),0)),'']);
    const expRows=[['תאריך','פירוט','סוג','סכום','תשלום','רשם','קבלה']];
    for(let i=0;i<exp.length;i++){const e=exp[i],base='הוצאות/'+e.date+'_'+String(i+1).padStart(3,'0')+'_'+_acFn(e.desc),names=[];
      if(e.photo){const x=_acDataUrl(e.photo);if(x){names.push(base+'.'+x.ext);files.push({name:base+'.'+x.ext,data:x.b});}}
      if(e.src==='m'&&e.n){try{const d=await fbGet('acctFiles',e.id);(d?.files||[]).forEach((f,k)=>{const x=_acDataUrl(f.u);if(!x)return;const n=base+(k?'_'+(k+1):'')+'.'+x.ext;files.push({name:n,data:x.b});names.push(n);});}catch(er){miss++;}}
      expRows.push([e.date,e.desc,e.cat,_acN(e.amount),e.pay,e.by,names.join(' ; ')||(e.src==='w'||e.src==='m'?'אין קבלה':'')]);}
    expRows.push([],['סה"כ','','',_acN(exp.reduce((s,x)=>s+x.amount,0)),'','','']);
    files.unshift({name:'הכנסות_'+m+'.csv',data:_acCsv(incRows)},{name:'הוצאות_'+m+'.csv',data:_acCsv(expRows)});
    if(miss)showToast('⚠ '+miss+' צילומים לא נטענו — נסה שוב','var(--amber-txt)',6000);
    await _dlFile(_zipBlob(files),'רואה_חשבון_'+m+'.zip');
  }catch(e){showToast('⚠ ההכנה נכשלה: '+(e.message||''),'var(--red-txt)',6000);}
  finally{if(btn){btn.disabled=false;btn.textContent='⬇ הורד ZIP לרואה החשבון';}}
}
