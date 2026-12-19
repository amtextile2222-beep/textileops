// 📒 לשונית רואה חשבון (19/12/2026, בקשת המשתמש) — מנהל בלבד.
// חודש ⇒ חשבוניות הכנסה (חשבוניות המס שנרשמו מהפנקס — taxInvs בחשבוניות העסקה, לפי תאריך חשבונית המס)
// + חשבוניות/קבלות הוצאה (לשונית ההוצאות לפי תאריך + ההוצאות המשתנות מדף העלויות לפי חודש השיוך).
// "⬇ הורד ZIP" = קובץ אחד לשליחה: הכנסות.csv, הוצאות.csv (נפתחים באקסל) + תיקיות הצילומים.
// הצילומים: חשבונית מס ⇒ checkImages/{חשבונית עסקה}_{id} (נטען בהורדה) · הוצאה ⇒ e.photo.
let _acM='',_acD=null;
function _acPrevMonth(){const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-1);return d.getFullYear()+'-'+pad2(d.getMonth()+1);}
function renderAcct(){
  const el=document.getElementById('ac-month');if(!el)return;
  if(!el.value)el.value=_acM||_acPrevMonth();
  if(_acD&&_acD.m===el.value)return _acDraw();
  acLoad();
}
async function acLoad(){
  if(S.user?.role!=='manager')return;
  const m=document.getElementById('ac-month')?.value||'';if(!m)return;
  _acM=m;const box=document.getElementById('ac-body');
  if(!db||!S.fbConnected){box.innerHTML='<div style="color:var(--red-txt)">⚠ אין חיבור</div>';return;}
  box.innerHTML='<div style="color:var(--txt3);padding:12px">⏳ טוען…</div>';
  try{await _pfLoad();}catch(e){box.innerHTML='<div style="color:var(--red-txt)">⚠ הטעינה נכשלה: '+esc(e.message||'')+'</div>';return;}
  const inc=[];
  _pfList.forEach(d=>(d.taxInvs||[]).forEach(t=>{if(String(t.date||'').slice(0,7)===m)inc.push({...t,pf:d._id,pfNo:d.no||'',cust:d.custName||S.customerNames?.[d.cust]||d.cust||'',void:!!d.void});}));
  inc.sort((a,b)=>String(a.date).localeCompare(b.date)||String(a.no).localeCompare(String(b.no)));
  const exp=(S.workerExpenses||[]).filter(e=>String(e.date||'').slice(0,7)===m).map(e=>({src:'w',id:e.id,date:e.date,desc:e.desc||'',cat:e.cat?expCatName(e.cat):'',amount:+e.amount||0,by:e.workerName||'',
      pay:e.pay==='check'?'שיק/העברה'+(e.chk?.no?' '+e.chk.no:''):e.pay==='cash'?'מהקופה':_expPaid(e)?'שולם':e.pay==='open'?'לא שולם':'',photo:e.photo||''}))
    .concat((S.costs?.variableExpenses||[]).filter(e=>vexpMonth(e)===m).map(e=>({src:'v',date:e.date||'',desc:e.desc||'',cat:'הוצאה משתנה (עלויות)',amount:+e.amount||0,by:'',pay:'',photo:''})))
    .sort((a,b)=>String(a.date).localeCompare(b.date));
  _acD={m,inc,exp};_acDraw();
}
function _acDraw(){
  const box=document.getElementById('ac-body');if(!box||!_acD)return;
  const{inc,exp}=_acD,sum=(l,k)=>l.reduce((s,x)=>s+(+x[k]||0),0);
  const th='style="padding:5px 6px;text-align:right;border-bottom:1px solid var(--brd);font-size:11px;color:var(--txt2)"',td='style="padding:5px 6px;border-bottom:0.5px solid var(--b);font-size:12px"';
  const noImg=exp.filter(e=>e.src==='w'&&!e.photo).length,noTax=inc.filter(t=>!+t.imgs).length;
  box.innerHTML=`
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
    <div class="card" style="flex:1;min-width:140px;margin:0"><div style="font-size:11px;color:var(--txt3)">🧾 הכנסות (${inc.length})</div><div style="font-size:18px;font-weight:700">${dnMoney(sum(inc,'total'))}</div><div style="font-size:11px;color:var(--txt3)">מע"מ ${dnMoney(sum(inc,'vat'))}</div></div>
    <div class="card" style="flex:1;min-width:140px;margin:0"><div style="font-size:11px;color:var(--txt3)">💸 הוצאות (${exp.length})</div><div style="font-size:18px;font-weight:700">${dnMoney(sum(exp,'amount'))}</div><div style="font-size:11px;color:${noImg?'var(--amber-txt)':'var(--txt3)'}">${noImg?'⚠ '+noImg+' בלי צילום קבלה':'לכולן יש צילום'}</div></div>
  </div>
  <div class="card" style="margin-bottom:12px"><div class="sec">🧾 חשבוניות הכנסה (חשבוניות מס)</div>
    ${inc.length?`<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><thead><tr><th ${th}>מס'</th><th ${th}>תאריך</th><th ${th}>לקוח</th><th ${th}>לפני מע"מ</th><th ${th}>מע"מ</th><th ${th}>סה"כ</th><th ${th}>צילום</th></tr></thead><tbody>
    ${inc.map(t=>`<tr><td ${td}><b>${esc(String(t.no))}</b>${t.void?' <span class="badge gray">עסקה בוטלה</span>':''}</td><td ${td}>${esc(t.date)}</td><td ${td}>${esc(t.cust)}</td><td ${td}>${dnMoney(t.net)}</td><td ${td}>${dnMoney(t.vat)}</td><td ${td}><b>${dnMoney(t.total)}</b></td><td ${td}>${+t.imgs?'📷 '+(+t.imgs):'<span style="color:var(--amber-txt)">—</span>'}</td></tr>`).join('')}
    </tbody></table></div>${noTax?`<div style="font-size:11px;color:var(--amber-txt);margin-top:6px">⚠ ${noTax} בלי צילום — אפשר לצרף בחלון השיקים של חשבונית העסקה</div>`:''}`:'<div style="font-size:12px;color:var(--txt3)">לא נרשמו חשבוניות מס בחודש הזה</div>'}
  </div>
  <div class="card"><div class="sec">💸 חשבוניות וקבלות הוצאה</div>
    ${exp.length?`<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><thead><tr><th ${th}>תאריך</th><th ${th}>פירוט</th><th ${th}>סוג</th><th ${th}>סכום</th><th ${th}>תשלום</th><th ${th}>קבלה</th></tr></thead><tbody>
    ${exp.map((e,i)=>`<tr><td ${td}>${esc(e.date)}</td><td ${td}>${esc(e.desc)}${e.by?`<div style="font-size:10px;color:var(--txt3)">👤 ${esc(e.by)}</div>`:''}</td><td ${td}>${esc(e.cat)}</td><td ${td}><b>${dnMoney(e.amount)}</b></td><td ${td}>${esc(e.pay)}</td><td ${td}>${e.photo?`<button class="btn" style="font-size:11px;padding:2px 8px" onclick="acViewImg(${i})">🖼</button>`:'<span style="color:var(--amber-txt)">—</span>'}</td></tr>`).join('')}
    </tbody></table></div>`:'<div style="font-size:12px;color:var(--txt3)">אין הוצאות בחודש הזה</div>'}
  </div>`;
}
function acViewImg(i){const e=_acD?.exp[i];if(e?.photo&&e.id)viewExpensePhoto(e.id);}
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
    const{m,inc,exp}=_acD,files=[],{doc,getDoc}=window._fb;let miss=0;
    const incRows=[['מס\' חשבונית מס','תאריך','לקוח','חשבונית עסקה','לפני מע"מ','מע"מ','סה"כ','צילום']];
    for(const t of inc){
      const names=[];
      if(+t.imgs){try{const s=await getDoc(doc(db,'checkImages',t.pf+'_'+t.id));(s.data()?.imgs||[]).forEach((u,k)=>{const x=_acDataUrl(u);if(!x)return;
        const n='הכנסות/'+_acFn(t.no)+'_'+_acFn(t.cust)+(k?'_'+(k+1):'')+'.'+x.ext;files.push({name:n,data:x.b});names.push(n);});}catch(e){miss++;}}
      incRows.push([t.no,t.date,t.cust+(t.void?' (עסקה בוטלה)':''),t.pfNo,_acN(t.net),_acN(t.vat),_acN(t.total),names.join(' ; ')||'אין צילום']);
    }
    incRows.push([],['סה"כ','','','',_acN(inc.reduce((s,x)=>s+(+x.net||0),0)),_acN(inc.reduce((s,x)=>s+(+x.vat||0),0)),_acN(inc.reduce((s,x)=>s+(+x.total||0),0)),'']);
    const expRows=[['תאריך','פירוט','סוג','סכום','תשלום','רשם','קבלה']];
    exp.forEach((e,i)=>{let n='';const x=e.photo&&_acDataUrl(e.photo);
      if(x){n='הוצאות/'+e.date+'_'+String(i+1).padStart(3,'0')+'_'+_acFn(e.desc)+'.'+x.ext;files.push({name:n,data:x.b});}
      expRows.push([e.date,e.desc,e.cat,_acN(e.amount),e.pay,e.by,n||'אין קבלה']);});
    expRows.push([],['סה"כ','','',_acN(exp.reduce((s,x)=>s+x.amount,0)),'','','']);
    files.unshift({name:'הכנסות_'+m+'.csv',data:_acCsv(incRows)},{name:'הוצאות_'+m+'.csv',data:_acCsv(expRows)});
    if(miss)showToast('⚠ '+miss+' צילומי חשבוניות לא נטענו — נסה שוב','var(--amber-txt)',6000);
    await _dlFile(_zipBlob(files),'רואה_חשבון_'+m+'.zip');
  }catch(e){showToast('⚠ ההכנה נכשלה: '+(e.message||''),'var(--red-txt)',6000);}
  finally{if(btn){btn.disabled=false;btn.textContent='⬇ הורד ZIP לרואה החשבון';}}
}
