// 📥 הוספת כמה חשבוניות הוצאה בבת אחת ללשונית רואה חשבון (25/12/2026, בקשת המשתמש) — מנהל בלבד.
// בוחרים קבצים (PDF/תמונות) ⇒ קריאה בדפדפן בלבד (pdf.js; סריקה/תמונה — Tesseract) ⇒ טבלה לבדיקה ותיקון ⇒ שמירה אחת כהוצאות ידניות (acct_YYYY-MM.man + acctFiles).
// הסכומים נקבעים לפי חשבון ולא לפי מילים: שלישייה לפני מע"מ + מע"מ = סה"כ בשיעור 18/17/16% (_abTriple) — עובד בכל שפה וקידוד, וגם בודק את עצמו ב-OCR.
// 🏷 שם הספק נזכר לפי ח.פ: adminSettings/acct.sup={ח.פ:שם}. ⚠ חשבון בזק/סלקום הוא חשבונית מס רק אחרי תשלום ⇒ הערה + "רשום לפי יום התשלום".
let _abR=[],_abBusy=false,_acSup={},_acSupP={};
const _abHeb=/[\u0590-\u05FF\u0600-\u06FF]/;
const _abRev=s=>[...s].reverse().join('');
// קובצי סלקום וכד': עברית בקידוד ישן (windows-1255 שנקרא כלטינית) והפוכה ⇒ ממירים והופכים, המספרים והלטינית נשארים בכיוונם
function _abFix(s){
  s=String(s||'').normalize('NFKC').replace(/\u0000/g,'-').replace(/[\u200e\u200f\u202a-\u202e]/g,'');
  if(!/[\u00E0-\u00FA]/.test(s))return s;
  s=s.replace(/[\u00E0-\u00FA]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xE0+0x5D0));
  return _abRev(s).replace(/[A-Za-z0-9][A-Za-z0-9.,\/:@_-]*[A-Za-z0-9]/g,_abRev);
}
// שורות הדף: פריטים שגובהם דומה, מימין לשמאל כשיש עברית/ערבית
function _abLines(items){
  const it=items.filter(i=>i.str&&i.str.trim()).map(i=>({x:i.transform[4],y:i.transform[5],s:_abFix(i.str).trim()})).sort((a,b)=>b.y-a.y);
  const rows=[];it.forEach(i=>{const r=rows[rows.length-1];if(r&&Math.abs(r.y-i.y)<=4)r.l.push(i);else rows.push({y:i.y,l:[i]});});
  return rows.map(r=>{const rtl=r.l.some(i=>_abHeb.test(i.s));return r.l.sort((a,b)=>rtl?b.x-a.x:a.x-b.x).map(i=>i.s);});
}
const _abNums=(t,ints)=>{
  const out=[],re=/(^|[^\d.,\/:-])(\d{1,3}(?:,\d{3})+(?:\.\d{2})?|\d+\.\d{2}|\d{3,6})(?![\d\/:]|[.,]\d)/g;let m;
  while((m=re.exec(t))){re.lastIndex=m.index+m[0].length;if(!/[.,]/.test(m[2])&&!ints)continue;const v=+m[2].replace(/,/g,'');if(v>0&&v<5e6)out.push(v);}
  return out;
};
function _abTriple(nums,tol){
  const u=[...new Set(nums)].sort((a,b)=>b-a).slice(0,150),c=new Set(u.map(v=>Math.round(v*100)));let best=null;
  for(const net of u)for(const r of [18,16,17]){
    const e=net*r/100;
    for(const vat of u){if(vat<0.5||vat>=net||Math.abs(vat-e)>tol)continue;
      const tot=u.find(t=>Math.abs(t-net-vat)<=tol/3+0.011);
      if(tot&&c.size&&(!best||tot>best.total))best={net,vat,total:tot,rate:r};}
  }
  return best;
}
const _AB_MON=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
function _abDates(t){
  const out=[],add=(y,m,d)=>{y=+y;if(y<100)y+=2000;m=+m;d=+d;if(y>=2015&&y<2100&&m>=1&&m<=12&&d>=1&&d<=new Date(y,m,0).getDate())out.push(y+'-'+pad2(m)+'-'+pad2(d));};let m;
  const a=/(?:^|[^\d.\/])(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4}|\d{2})(?![\d.\/])/g;while((m=a.exec(t)))add(m[3],m[2],m[1]);
  const b=/(\d{4})-(\d{2})-(\d{2})/g;while((m=b.exec(t)))add(m[1],m[2],m[3]);
  const c=/\b([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})/g;while((m=c.exec(t))){const k=_AB_MON.indexOf(m[1].toLowerCase());if(k>=0)add(m[3],k+1,m[2]);}
  return out;
}
const _AB_SUP=[[/anthropic/i,'Anthropic'],[/cellcom|סלקום/i,'סלקום'],[/bezeq|בזק החברה/i,'בזק'],[/פז קמעונאות|(^|\s)פז(\s|$)/,'פז — דלק'],[/סונול/,'סונול — דלק'],[/דור אלון/,'דור אלון — דלק'],[/דלק חברת|חברת הדלק/,'דלק'],
  [/חברת החשמל/,'חברת החשמל'],[/partner|פרטנר/i,'פרטנר'],[/pelephone|פלאפון/i,'פלאפון'],[/hyp\b|היפ/i,'Hyp'],[/google/i,'Google'],[/בוקש/,'בוקש — הובלות'],
  [/כביש\s*6(?!\d)|דרך ארץ היי/,'דרך ארץ — כביש 6','557972627']]; // השלישי = ח.פ כשהוא לא מופיע כטקסט בקובץ (לזיכרון השם והאחוז)
// rows = מערך שורות, כל שורה מערך מילים/קטעים
function _abParse(rows,o){
  o=o||{};const L=rows.map(r=>r.join(' ')),all=L.join('\n'),own=String(S.settings?.company?.taxId||'').replace(/\D/g,''),r={sup:'',no:'',date:'',amt:0,vat:0,sid:'',notes:[],pay:''};
  // סכומים
  const t=_abTriple(L.flatMap(x=>_abNums(x,false)),0.04)||(o.ocr?_abTriple(L.flatMap(x=>_abNums(x,true)),0.9):null);
  if(t){r.amt=t.total;r.vat=t.vat;r.rate=t.rate;}
  const totL=L.map((x,i)=>/לתשלום|total|amount paid|סה.{1,2}כ/i.test(x)&&!/לפני/.test(x)?_abNums(x,false).concat(/לתשלום/.test(x)&&!_abNums(x,false).length&&L[i+1]?_abNums(L[i+1],false):[]).map(v=>({v,p:/לתשלום/.test(x)})):[]).flat();
  const cur=/[$€]/.exec(all)&&!/₪|ש["״]ח|NIS|ILS/.test(all)?/[$€]/.exec(all)[0]:'';
  if(t){const p=totL.filter(x=>x.p&&x.v>t.total+0.05&&x.v<=t.total*2).map(x=>x.v);
    if(p.length){r.amt=p[0];r.notes.push('הסכום לתשלום ('+dnMoney(p[0])+') גבוה מהחשבונית ('+dnMoney(t.total)+'). המע"מ הוא רק של החשבונית.');}}
  else if(cur){const v=totL.map(x=>x.v),m=v.length?Math.max(...v):0;r.notes.push('💱 מטבע זר'+(m?': '+cur+m.toFixed(2):'')+' — הקלד כמה ירד בשקלים. אין מע"מ ישראלי.');r.fx=m?cur+m.toFixed(2):cur;}
  else if(totL.length){r.amt=Math.max(...totL.map(x=>x.v));r.notes.push('לא נמצא מע"מ — בדוק את הסכום והמע"מ.');}
  // תאריכים
  const today=todayStr(),bad=/תקופ|אחרון|לתשלום|לא לפני|החל|period|due/i,ok=/תאריך|date|التاريخ|تاريخ|עריכ/i,D=(f)=>L.filter(f).flatMap(_abDates);
  const cand=D(x=>ok.test(x)&&!bad.test(x)).concat(L.filter(x=>ok.test(x)&&bad.test(x)).flatMap(x=>{const m=/תאריך[^\d]{0,14}(\d{1,2}[.\/]\d{1,2}[.\/]\d{2,4})/.exec(x);return m&&!/אחרון|לתשלום/.test(x.slice(0,m.index+m[0].length))?_abDates(m[1]):[];}),D(x=>!bad.test(x)),D(()=>true));
  r.date=cand.find(d=>d<=today)||cand[0]||'';
  if(/אינו מהווה חשבונית מס|לאחר תשלומו/.test(all)){r.pay=D(x=>/לא לפני/.test(x))[0]||'';r.notes.push('⏳ נחשב חשבונית מס רק אחרי שהחשבון שולם'+(r.pay?' ('+r.pay.split('-').reverse().join('/')+' או אחרי)':'')+'.');}
  // מספר חשבונית + ח.פ הספק
  const mq=/\b(\d{9})\d{15}\b/.exec(all)||(/מקאסה|للمقاصة|התחשבנות/.test(all)&&/\b(\d{9})\d{13,17}\b/.exec(all));
  if(mq){r.no=mq[0].slice(-5).replace(/^0+/,'')||mq[0];r.sid=mq[1];r.full=mq[0];r.notes.push('🇵🇸 חשבונית מקאסה — מע"מ 16%.');}
  else{const nt=all.replace(/מספר\s*ה?לקוח[^\d\n]{0,6}[\d\/-]+/g,' '); // מספר לקוח אינו מספר חשבונית (כביש 6)
    const m=/חשבונית מס\s*(?:\/\s*קבלה\s*)?(?:מספר|מס['׳`])\s*[:.]*\s*(\d[\d-]{3,}\d)/.exec(nt)||/חשבונית מספר\s*[:.]?\s*(\d{4,})/.exec(nt)||/(?:invoice|receipt) number\s*[:#]?\s*([A-Za-z0-9][\w -]{3,24}?)(?=\s*$)/im.exec(nt)||/חשבון (?:מספר|מס.?)\s*[:.]*\s*(\d{4,})/.exec(nt)||/חשבונית מס[^\n]*\n?[^\n\d]*(\d{6,})/.exec(nt);
    r.no=m?m[1].replace(/\s*-\s*/g,'-').trim():'';
    const re=/(?:ח\s*\.?\s*[פצ]|ע\s*\.?\s*מ|עוסק\S*)[^\d\n]{0,14}(\d{9})(?!\d)/g;let h;while((h=re.exec(all)))if(h[1]!==own){r.sid=h[1];break;}}
  // ספק
  r.sup=(r.sid&&_acSup[r.sid])||'';
  if(!r.sup&&mq){const i=L.findIndex(x=>/שם המוכר/.test(x));r.sup=i>=0&&rows[i+1]?rows[i+1][0]:'';}
  if(!r.sup){const s=_AB_SUP.find(x=>x[0].test(all));if(s){if(!r.sid&&s[2])r.sid=s[2];r.sup=(r.sid&&_acSup[r.sid])||s[1];}}
  if(!r.sup)for(const row of rows){const c=row.find(x=>/בע["״]?מ|\b(Inc|LLC|Ltd|PBC|GmbH|Limited)\b/i.test(x)&&x.length<60);if(!c)continue;const t=c.replace(/בע["״]?מ|[^\p{L}]/gu,'').length>1?c:row.join(' ');if(t.length<60&&t.replace(/בע["״]?מ|[^\p{L}]/gu,'').length>1){r.sup=t.trim();break;}}
  if(/דלק|אוקטן|סולר|בנזין/.test(r.sup+' '+all))r.notes.push('⛽ דלק — רואה החשבון קובע כמה מהמע"מ מותר לקזז.');
  const pg=/עמוד\s*1\s*מתוך\s*(\d+)/.exec(all);if(pg&&+pg[1]>1&&o.pages===1)r.notes.push('📄 בקובץ רק עמוד 1 מתוך '+pg[1]+'.');
  if(o.ocr)r.notes.unshift(t?'🔍 נקרא מתמונה — בדוק את המספרים.':'✍ לא הצלחתי לקרוא את הסכומים — הקלד מהצילום.');
  return r;
}
let _abW=null;
async function _abOcr(cv){
  if(!window.Tesseract)await new Promise((res,rej)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/tesseract.js@4/dist/tesseract.min.js';s.onload=res;s.onerror=()=>rej(new Error('מנוע הקריאה לא נטען'));document.head.appendChild(s);});
  if(!_abW){_abW=await Tesseract.createWorker();await _abW.loadLanguage('heb+eng');await _abW.initialize('heb+eng');}
  const{data}=await _abW.recognize(cv);
  return data.text.split('\n').map(x=>x.replace(/[\u200e\u200f\u202a-\u202e]/g,'').trim()).filter(Boolean).map(x=>[x]);
}
// חיתוך השוליים הלבנים — קבלת דלק היא פס צר בדף ארוך
function _abCrop(c){
  const x=c.getContext('2d'),w=c.width,h=c.height,d=x.getImageData(0,0,w,h).data;let a=w,b=0,t=h,e=0;
  for(let j=0;j<h;j+=2)for(let i=0;i<w;i+=2)if(d[(j*w+i)*4]<140){if(i<a)a=i;if(i>b)b=i;if(j<t)t=j;if(j>e)e=j;}
  if(b<=a||e<=t)return c;a=Math.max(0,a-20);t=Math.max(0,t-20);b=Math.min(w,b+20);e=Math.min(h,e+20);
  const o=document.createElement('canvas');o.width=b-a;o.height=e-t;o.getContext('2d').drawImage(c,a,t,b-a,e-t,0,0,b-a,e-t);return o;
}
async function _abReadFile(f){
  if(/pdf$/i.test(f.type)||/\.pdf$/i.test(f.name)){
    await _lib('pdfjs');pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
    // 🔒 isEvalSupported:false — קבצים מגיעים גם במייל מכל שולח; בלי זה גופן זדוני ב-PDF מריץ קוד (CVE-2024-4367)
    const pdf=await pdfjsLib.getDocument({data:await f.arrayBuffer(),isEvalSupported:false}).promise;let rows=[],r=null;
    for(let i=1;i<=Math.min(3,pdf.numPages);i++){rows=rows.concat(_abLines((await(await pdf.getPage(i)).getTextContent()).items));r=_abParse(rows,{pages:pdf.numPages});if(r.amt&&r.vat)break;}
    if(rows.join('').length>40)return r;
    const pg=await pdf.getPage(1),v0=pg.getViewport({scale:1}),sc=Math.min(4,1800/v0.width,Math.sqrt(12e6/(v0.width*v0.height))),v=pg.getViewport({scale:sc}),c=document.createElement('canvas');
    c.width=Math.round(v.width);c.height=Math.round(v.height);const cx=c.getContext('2d');cx.fillStyle='#fff';cx.fillRect(0,0,c.width,c.height);await pg.render({canvasContext:cx,viewport:v}).promise;
    return _abParse(await _abOcr(_abCrop(c)),{ocr:true,pages:pdf.numPages});
  }
  const url=URL.createObjectURL(f);
  try{const im=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('לא תמונה ולא PDF'));i.src=url;});
    const k=Math.min(2,2200/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);
    return _abParse(await _abOcr(c),{ocr:true});
  }finally{URL.revokeObjectURL(url);}
}
// כפילות (26/12/2026, בקשת המשתמש) — רק מול חשבוניות שכבר נרשמו מהבוט ומול שאר הקבצים בחלון, לא מול לשונית ההוצאות/העלויות.
// hard = אותו מספר חשבונית + אותו סכום (או אותו ספק ותאריך) ⇒ ☑ יורד אוטומטית · אותו ספק ומספר אבל סכום ותאריך אחרים ⇒ כנראה המספר נקרא לא נכון (כביש 6: מספר לקוח)
// · אותו סכום בהפרש של עד 31 יום ⇒ הערה אפורה בלבד
const _abNo=s=>String(s||'').replace(/[^\p{L}\p{N}]/gu,'').replace(/^0+/,'').toLowerCase();
function _abDup(r){
  if(r.wait)return null;
  const a=_acR2(r.amt),no=_abNo(r.no),sn=(n,sup)=>no&&_abNo(n)===no&&r.sup&&sup===r.sup,same=(n,sup,am,d)=>no&&_abNo(n)===no&&((a>0&&_acR2(am)===a)||(sn(n,sup)&&(!(a>0)||d===r.date))),ms=x=>String(x.desc||'').split(' · ')[0],dd=d=>String(d||'').split('-').reverse().join('/');
  const man=_abMan.concat(_acD.man),m=man.find(x=>same(x.no,ms(x),x.amount,x.d));
  if(m)return{hard:true,t:'⛔ החשבונית הזו כבר רשומה: '+(m.desc||'')+' · '+dd(m.d)+' · '+dnMoney(m.amount)+(r.f._tg?'. אפשר למחוק אותה כאן ב-🗑 — הרשומה תישאר בדוח.':'')};
  const oth=_abR.filter(x=>x!==r&&x.on&&!x.wait);
  if(oth.some(x=>x.i<r.i&&same(x.no,x.sup,x.amt,x.date)))return{hard:true,t:'⛔ אותה חשבונית כבר מופיעה למעלה ברשימה'+(r.f._tg?'. אפשר למחוק את העותק הזה ב-🗑.':'')};
  if(man.some(x=>sn(x.no,ms(x)))||oth.some(x=>sn(x.no,x.sup)))return{num:true,t:'⚠ מספר החשבונית זהה לחשבונית אחרת של אותו ספק, אבל הסכום או התאריך שונים. זו כנראה חשבונית אחרת — בדוק את המספר ב-👁.'};
  if(!(a>0)||!r.date)return null;
  const s=man.find(x=>_acR2(x.amount)===a&&Math.abs(Date.parse(x.d)-Date.parse(r.date))<=31*864e5);
  return s?{t:'ℹ יש חשבונית אחרת באותו סכום: '+(s.desc||'')+' · '+dd(s.d)+'. אם זו קנייה אחרת, אפשר לשמור.'}:null;
}
let _abMan=[],_abMo=new Set();
// חודש שמחוץ לתקופה הפתוחה — נטען פעם אחת, לבדיקת הכפילות
async function _abMonth(k){
  if(!/^\d{4}-\d{2}$/.test(k)||_acD.months.includes(k)||_abMo.has(k))return;_abMo.add(k);
  try{const d=await fbGet('adminSettings','acct_'+k);(Array.isArray(d?.man)?d.man:[]).forEach(x=>_abMan.push(x));}catch(e){_abMo.delete(k);}
}
async function acBulk(input){
  if(S.user?.role!=='manager'||!_acD||_abBusy)return;
  const fl=[...(input.files||[])].slice(0,40);input.value='';if(!fl.length)return;
  _abBusy=true;_abR=fl.map((f,i)=>({f,i,on:true,wait:true,sup:'',no:'',date:'',amt:0,vat:0,notes:[]}));_abMan=[];_abMo=new Set();
  _abOpen();
  for(const r of _abR){
    if(!document.getElementById('ab-wrap'))break;
    try{Object.assign(r,await _abReadFile(r.f));}catch(e){r.notes=['⚠ הקובץ לא נקרא ('+(e.message||'שגיאה')+') — מלא ידנית.'];}
    const sp=r.sid&&_acSupP[r.sid];if(sp){r.pe=sp.e??null;r.pv=sp.v??null;if(_acPcOf(sp).e<100||_acPcOf(sp).v<100)r.notes.push('٪ האחוז נלקח מהפעם הקודמת אצל הספק הזה.');}
    r.wait=false;_abRow(r);
  }
  if(_abW){try{await _abW.terminate();}catch(e){}_abW=null;}
  // חודשים מחוץ לתקופה הפתוחה — לבדיקת כפילות
  for(const r of _abR)await _abMonth(r.date.slice(0,7));
  _abR.forEach(r=>{if(r.on&&_abDup(r)?.hard)r.on=false;});
  _abBusy=false;_abR.forEach(_abRow);_abSum();
}
function _abOpen(){
  document.getElementById('ab-wrap')?.remove();
  const w=document.createElement('div');w.id='ab-wrap';
  w.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;z-index:10001;padding:10px';
  w.innerHTML=`<div class="card" style="width:100%;max-width:760px;max-height:94vh;display:flex;flex-direction:column;margin:0"><div class="sec">📨 אישור חשבוניות שהתקבלו</div>
    <div style="font-size:12px;color:var(--txt3);margin-bottom:8px">בדוק כל שורה מול החשבונית לפני השמירה. הקריאה נעשית במכשיר הזה — הקבצים לא נשלחים לשום אתר אחר.</div>
    <div id="ab-list" style="overflow:auto;flex:1">${_abR.map(r=>`<div id="ab-${r.i}" style="border:1px solid var(--brd);border-radius:10px;padding:10px;margin-bottom:8px"></div>`).join('')}</div>
    <div id="ab-sum" style="font-size:13px;font-weight:600;margin:8px 0"></div>
    <div style="display:flex;gap:8px"><button class="btn primary" id="ab-go" style="flex:2" onclick="acBulkSave()" disabled>⏳ קורא…</button><button class="btn" style="flex:1" onclick="acBulkClose()">ביטול</button></div></div>`;
  document.body.appendChild(w);_abR.forEach(_abRow);_abSum();
}
async function acBulkClose(){if(_abR.some(r=>!r.wait&&r.on)&&!await showConfirm('סגירה בלי לשמור','החשבוניות ברשימה לא יישמרו.'+(_abR.some(r=>r.f._tg)?' מה שהגיע מטלגרם או מהמייל יישאר ממתין.':''),'סגור בלי לשמור','חזור'))return;document.getElementById('ab-wrap')?.remove();_abR=[];}
function _abRow(r){
  const el=document.getElementById('ab-'+r.i);if(!el)return;
  if(r.wait){el.innerHTML='<span style="font-size:13px;color:var(--txt3)">⏳ '+esc(r.f.name)+'</span>';return;}
  const fld=(k,lbl,type,w,extra)=>`<div class="field" style="margin:0;flex:1;min-width:${w}px"><label>${lbl}</label><div style="display:flex;gap:4px"><input id="ab-${k}-${r.i}" type="${type}" ${type==='number'?'min="0" step="0.01"':''} value="${esc(String(r[k]||''))}" onchange="_abSet(${r.i},'${k}',this.value)" style="font-size:13px;flex:1;min-width:${type==='number'?92:60}px"/>${extra||''}</div>${k==='date'?`<div id="ab-dl-${r.i}" style="font-size:12px;font-weight:600;margin-top:3px">${_dLong(r.date)}</div>`:''}</div>`;
  el.style.opacity=r.on?1:.5;
  el.innerHTML=`<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><input type="checkbox" ${r.on?'checked':''} onchange="_abSet(${r.i},'on',this.checked)" style="width:18px;height:18px;margin:0"><span style="font-size:12px;color:var(--txt3);flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" dir="auto">${esc(r.f.name)}</span><button class="btn" style="font-size:12px;padding:3px 10px" onclick="_abView(${r.i})">👁 הצג</button>${r.f._tg?`<button class="btn" style="font-size:12px;padding:3px 10px" title="מחק מהרשימה" onclick="tiDrop(${r.i})">🗑</button>`:''}</div>${r.f._cap?`<div style="font-size:12px;margin-bottom:6px">💬 ${esc(r.f._cap)}</div>`:''}
    <div style="display:flex;gap:8px;flex-wrap:wrap">${fld('sup','ספק','text',130)}${fld('no',"מס' חשבונית",'text',110)}${fld('date','תאריך','date',130)}${fld('amt','סכום כולל מע"מ (₪)','number',110)}${fld('vat','מזה מע"מ (₪)','number',200,_acVatBtns('ab-amt-'+r.i,'ab-vat-'+r.i).replace(/onclick="([^"]+)"/g,(m,f)=>`onclick="${f};_abSet(${r.i},'vat',document.getElementById('ab-vat-${r.i}').value)"`))}${_acPcFld('ab-pc-'+r.i,{e:r.pe??'',v:r.pv??''},`_abPc(${r.i})`)}</div>
    <label style="display:inline-flex;gap:6px;align-items:center;font-size:12px;margin-top:8px;cursor:pointer"><input type="checkbox" ${r.yr?'checked':''} onchange="_abSet(${r.i},'yr',this.checked)" style="width:17px;height:17px;margin:0">📅 הוצאה שנתית (ביטוח, טסט) — לחלק ל-12 חודשים בחישוב המס</label>
    <div id="ab-n-${r.i}" style="font-size:12px;margin-top:6px"></div>`;
  _abNote(r);
}
function _abNote(r){
  const n=document.getElementById('ab-n-'+r.i);if(!n)return;
  const e=_abErr(r),d=_abDup(r),out=r.date&&!_acD.months.includes(r.date.slice(0,7));
  n.innerHTML=(e&&!_abBusy?`<div style="color:var(--red-txt)">⛔ ${esc(e)}</div>`:'')+(r.on&&_acPcLow(r.pe,r.pv)?`<div style="color:var(--red-txt)">⚠ אחוז מוכר נמוך מאוד: ${esc(_acPcLowTxt(r.pe,r.pv))}. הכול מוכר = 100 או ריק.</div>`:'')+(d?`<div style="color:var(--${d.hard?'red-txt':d.num?'amber-txt':'txt3'})${d.hard?';font-weight:600':''}">${esc(d.t)}</div>`:'')+r.notes.map(x=>`<div style="color:var(--amber-txt)">${esc(x)}</div>`).join('')
    +(r.pay&&r.date!==r.pay?`<button class="btn" style="font-size:12px;padding:3px 10px;margin-top:4px" onclick="_abSet(${r.i},'date','${r.pay}');_abRow(_abR[${r.i}])">📅 רשום לפי יום התשלום</button>`:'')+(out?`<div style="color:var(--txt3)">📅 התאריך מחוץ לתקופה הפתוחה — יירשם בחודש ${esc(r.date.slice(0,7))}.</div>`:'');
}
function _abPc(i){const r=_abR[i],p=_acPcRead('ab-pc-'+i);if(!r)return;r.pe=p.e;r.pv=p.v;r.pBad=p.bad;_abR.forEach(_abNote);_abSum();}
function _abErr(r){return !r.on?'':!r.sup?'חסר שם ספק':_acDateBad(r.date)?_acDateBad(r.date):!(r.amt>0)?'חסר סכום':_acVatBad(r.amt,r.vat)||r.pBad||'';}
function _abSet(i,k,v){
  const r=_abR[i];if(!r)return;r[k]=k==='on'||k==='yr'?!!v:k==='amt'||k==='vat'?_acR2(parseFloat(v)):String(v||'').trim();
  if(k==='date'){const l=document.getElementById('ab-dl-'+i);if(l)l.textContent=_dLong(r.date);_abMonth(r.date.slice(0,7)).then(()=>_abR.forEach(_abNote));}
  if(k==='on')_abRow(r);_abR.forEach(_abNote);_abSum();
}
function _abSum(){
  const s=document.getElementById('ab-sum'),b=document.getElementById('ab-go');if(!s||!b)return;
  const l=_abR.filter(r=>r.on&&!r.wait),bad=l.filter(_abErr).length;
  s.textContent=l.length+' חשבוניות · '+dnMoney(l.reduce((t,r)=>t+r.amt,0))+' · מע"מ '+dnMoney(l.reduce((t,r)=>t+r.vat,0))+(bad&&!_abBusy?' · '+bad+' להשלמה':'');
  b.disabled=_abBusy||!l.length||!!bad;b.textContent=_abBusy?'⏳ קורא…':bad?'השלם '+bad+' שורות':'💾 שמור '+l.length+' חשבוניות';
}
function _abView(i){const r=_abR[i];if(!r)return;const u=URL.createObjectURL(r.f);
  if(/pdf$/i.test(r.f.type)||/\.pdf$/i.test(r.f.name)){_abPdfView(r.f);URL.revokeObjectURL(u);return;}
  _abShow([u]);}
async function _abPdfView(f){try{_abShow(await _fileToImgs(f,3));}catch(e){showToast('⚠ '+(e.message||''),'var(--red-txt)');}}
function _abShow(im){
  document.getElementById('ab-view')?.remove();const ov=document.createElement('div');ov.id='ab-view';
  ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.9);z-index:99999;overflow:auto;text-align:center;padding:12px';ov.onclick=()=>ov.remove();
  im.forEach(s=>{const g=document.createElement('img');g.src=s;g.style.cssText='max-width:100%;border-radius:6px;background:#fff';ov.appendChild(g);});
  ov.insertAdjacentHTML('beforeend','<div><button class="btn" style="margin:10px">✕ סגור</button></div>');document.body.appendChild(ov);
}
async function acBulkSave(){
  if(S.user?.role!=='manager'||!_acD||_abBusy)return;
  const l=_abR.filter(r=>r.on&&!r.wait);if(!l.length||l.some(_abErr))return;
  const dup=l.filter(r=>_abDup(r)?.hard);if(dup.length&&!await showConfirm('החשבונית כבר רשומה',(dup.length===1?'חשבונית אחת שסימנת כבר רשומה':dup.length+' חשבוניות שסימנת כבר רשומות')+' בדוח, ותיספר פעמיים. לשמור בכל זאת?','שמור','חזור לבדיקה'))return;
  const low=l.find(r=>_acPcLow(r.pe,r.pv));if(low&&!await _acPcAsk(low.pe,low.pv))return;
  const b=document.getElementById('ab-go');_abBusy=true;let ok=0,err='';const out=new Set();const sup={},supP={},tg=[];
  if(b)b.disabled=true;
  try{
    for(const r of l){
      if(b)b.textContent='⏳ שומר '+(ok+1)+' מתוך '+l.length;
      try{
        const files=await _acReadFiles([r.f]);
        if(!files.length||files.reduce((s,x)=>s+x.u.length,0)>AC_FILE_MAX)throw new Error('הקובץ גדול מדי: '+r.f.name);
        r.id=r.id||(r.f._tg?'tg'+r.f._tg:'am'+Date.now()+'_'+r.i); // ניסיון חוזר ⇒ אותו מזהה, בלי כפילות
        await fbSet('acctFiles',r.id,{files,by:S.user?.name||'',at:Date.now()});
        const rec={id:r.id,d:r.date,desc:r.sup+(r.no?' · חשבונית '+r.no:'')+(r.fx?' · '+r.fx:''),amount:_acR2(r.amt),vat:_acR2(r.vat),n:files.length,no:r.no||'',pct:r.pe??null,vpct:r.pv??null},mo=r.date.slice(0,7);
        await _acManWrite(mo,x=>[...x.filter(y=>y.id!==r.id),rec]);
        if(_acD.months.includes(mo))_acD.man=[..._acD.man.filter(y=>y.id!==r.id),{...rec,mo}];else out.add(mo);
        if(r.yr)await _acYrSave('m:'+r.id,{f:mo},rec);
        if(r.sid&&_acSup[r.sid]!==r.sup)sup[r.sid]=_acSup[r.sid]=r.sup;
        if(r.sid)supP[r.sid]=_acSupP[r.sid]={e:r.pe??null,v:r.pv??null};
        r.done=true;ok++;if(r.f._tg)tg.push(r.f._tg);
      }catch(e){err=e.message||'שגיאה';r.notes=['⛔ לא נשמר: '+err,...r.notes.filter(x=>!x.startsWith('⛔'))];}
    }
    // 🛑 לא לכתוב מפה ריקה — merge עם {} מוחק את כל השמות השמורים
    if(Object.keys(supP).length)try{await fbSet('adminSettings','acct',{...(Object.keys(sup).length?{sup}:{}),supP});}catch(e){}
    await _tiDone(tg);
  }finally{_abBusy=false;}
  _acDraw();
  if(!err){document.getElementById('ab-wrap')?.remove();_abR=[];showToast('✅ נוספו '+ok+' חשבוניות'+(out.size?' · נרשמו בחודש '+[...out].join(', ')+', מחוץ לתקופה הפתוחה':''),undefined,out.size?8000:undefined);return;}
  _abR=_abR.filter(r=>!r.done).map((r,i)=>({...r,i}));_abOpen();showToast('⚠ '+ok+' נשמרו, '+_abR.filter(r=>r.on).length+' לא. אפשר לנסות שוב.','var(--red-txt)',7000);
}
