// 🧭 (22/12/2026) סרגל תחתון בטלפון: עד 4 עמודים לפי סדר עדיפות + "עוד" (פותח את .nav כחלון). בנוי מכפתורי .nb הגלויים,
// ולכן הרשאות / שפה / עמוד פעיל / מונה התראות מתעדכנים לבד (MutationObserver) — עמוד חדש = רק כפתור .nb ב-shell.html.
const TB_PRI=['tasks','scan','att','dash'];
let _tbSig='';
function navMore(on){document.body.classList.toggle('nav-open',on??!document.body.classList.contains('nav-open'));_tbRender();}
function _tbRender(){
  const bar=document.getElementById('tabbar');if(!bar)return;
  const vis=[...document.querySelectorAll('.nav .nb:not(.hidden)')],id=b=>b.id.slice(3),open=document.body.classList.contains('nav-open');
  const rank=b=>{const i=TB_PRI.indexOf(id(b));return i<0?99:i;};
  const top=[...vis].sort((a,b)=>rank(a)-rank(b)).slice(0,vis.length<=5?5:4),rest=vis.filter(b=>!top.includes(b));
  const lbl=b=>b.querySelector(':scope>span:not(.cnt)')?.textContent||'',cnt=b=>{const c=b?.querySelector('.cnt:not(.hidden)');return c?`<span class="cnt">${esc(c.textContent)}</span>`:'';};
  const h=top.map(b=>`<button class="tb${!open&&b.classList.contains('active')?' active':''}" data-p="${id(b)}">${b.querySelector('svg')?.outerHTML||''}${cnt(b)}<span>${esc(lbl(b))}</span></button>`).join('')
    +(rest.length?`<button class="tb${open||rest.some(b=>b.classList.contains('active'))?' active':''}" data-p="">${_TB_MORE}${cnt(rest.find(b=>b.querySelector('.cnt:not(.hidden)')))}<span>${esc(LANGS[currentLang]?.nav_more||'עוד')}</span></button>`:'');
  if(h===_tbSig)return; // בלי שינוי לא בונים מחדש — אחרת לחיצה הייתה נבלעת
  _tbSig=h;bar.innerHTML=h;
}
const _TB_MORE='<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
(function(){
  const go=()=>{
    const nav=document.querySelector('.nav'),bar=document.getElementById('tabbar');if(!nav||!bar)return;
    bar.addEventListener('click',e=>{const b=e.target.closest('.tb');if(!b)return;
      if(!b.dataset.p){navMore();return;}
      document.getElementById('nb-'+b.dataset.p)?.click();});
    nav.addEventListener('click',e=>{if(!e.target.closest('.nb'))return;navMore(false);window.scrollTo(0,0);});
    new MutationObserver(_tbRender).observe(nav,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class']});
    _tbRender();
    // ⌨ מקלדת פתוחה בטלפון ⇒ body.kb (הסרגל מוסתר). משווים לגובה המלא באותו רוחב — סיבוב מסך לא נחשב מקלדת
    const vv=window.visualViewport;let full=0,w=0;
    vv?.addEventListener('resize',()=>{if(vv.width!==w){w=vv.width;full=0;}
      full=Math.max(full,vv.height*vv.scale);
      document.body.classList.toggle('kb',full-vv.height*vv.scale>150&&/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName||''));});
    if(vv){w=vv.width;full=vv.height*vv.scale;}
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go();
})();
