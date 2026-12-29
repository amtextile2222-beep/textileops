// 🕵 יומן שינויים בנוכחות ובהיסטוריית משימות (19/12/2026, החלטת המשתמש).
// ה-Rules משאירים בכוונה קריאה/כתיבה לכל מחובר (סגירת בוקר, איפוס חצות, משימות משותפות) ⇒ עובד עם ידע
// טכני יכול לשנות ישירות שעות או כמויות של יום שעבר. כאן: trigger שמזהה שינוי כזה, רושם ב-auditLog
// (מנהל קורא, אף אחד לא כותב) ושולח טלגרם — אלא אם זו עריכה של מנהל/אחראי מהמסך.
// עריכה מהמסך = editBy/editAt בשמירה (15-admin-modals); ה-Rules מחייבים editBy == המשתמש כש-editAt משתנה,
// ולכן אי אפשר לזייף "המנהל ערך". בלי חותמת טרייה = "לא ממסך העריכה".
// כתיבות אוטומטיות שקטות: סגירת רשומה בלי יציאה (בוקר/חצות/השרת), תיקון מנופח של השרת (רק מקטין, ובלי
// checkout קודם או מעל 12ש'), משימה חדשה בהיסטוריה (create). אין קריאות במסלול הרגיל — רק כשיש חשד/עריכה.
// לוגיקה טהורה ב-judgeAtt/judgeHist (בדיקה: node tools/audit-test.js).
const MIN = 60000;
const ilDay = ms => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'Asia/Jerusalem' });
const tms = v => { const n = v ? new Date(v).getTime() : NaN; return isNaN(n) ? null : n; };
const prevDay = d => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() - 1); return x.toISOString().slice(0, 10); };
const fresh = (a, b) => !!a.editAt && +a.editAt !== +((b && b.editAt) || 0) && !!a.editBy;
const ilHM = v => { const n = tms(v); return n == null ? '—' : new Date(n).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' }); };
const hrs = ms => (Math.round((+ms || 0) / 360000) / 10).toFixed(1);

// נוכחות: null = לא מעניין · {kind, sum, editBy?} = לרשום (ולהתריע אם לא עריכת מנהל/אחראי)
function judgeAtt(id, b, a, now) {
  if (!a) return null; // מחיקה — מנהל בלבד ב-Rules
  const today = ilDay(now), day = String(a.date || String(id).slice(-10));
  if (!b) {
    if (day >= prevDay(today)) return null; // היום/אתמול — החתמה, סגירת בוקר
    return { kind: 'att-create', day, sum: 'נוצרה נוכחות ליום שעבר · ' + ilHM(a.checkin) + '–' + ilHM(a.checkout) + ' · ' + hrs(a.netMs) + 'ש\'', editBy: fresh(a, b) ? a.editBy : '' };
  }
  const ci0 = tms(b.checkin), ci1 = tms(a.checkin), co0 = tms(b.checkout), co1 = tms(a.checkout);
  const dNet = (+a.netMs || 0) - (+b.netMs || 0);
  const earlierIn = ci0 != null && ci1 != null && ci0 - ci1 >= 10 * MIN;
  let bad = earlierIn;
  if (day < today && co0 != null) { // רשומה סגורה של יום שעבר — אוטומציה לא נוגעת בה (חוץ מתיקון מנופח)
    const srvFix = (+b.netMs || 0) > 12 * 3600000 && dNet < 0;
    if (!srvFix && (dNet >= 10 * MIN || dNet <= -30 * MIN || (co1 != null && Math.abs(co1 - co0) >= 10 * MIN) || (ci0 != null && ci1 != null && Math.abs(ci1 - ci0) >= 10 * MIN))) bad = true;
  }
  if (!bad) return fresh(a, b) && (dNet || ci0 !== ci1 || co0 !== co1) ? { kind: 'att-edit', day, sum: attSum(b, a), editBy: a.editBy } : null;
  return { kind: 'att-edit', day, sum: attSum(b, a), editBy: fresh(a, b) ? a.editBy : '' };
}
const attSum = (b, a) => 'כניסה ' + ilHM(b.checkin) + '⇐' + ilHM(a.checkin) + ' · יציאה ' + ilHM(b.checkout) + '⇐' + ilHM(a.checkout) + ' · נטו ' + hrs(b.netMs) + '⇐' + hrs(a.netMs) + 'ש\'';

// היסטוריית משימות: רק עדכון של משימה שהסתיימה ביום שעבר
function judgeHist(id, b, a, now) {
  if (!a || !b) return null;
  const end = tms(b.endTime);
  if (end == null || ilDay(end) >= ilDay(now)) return null;
  const q0 = +b.qty || 0, q1 = +a.qty || 0, d0 = +b.duration || 0, d1 = +a.duration || 0;
  const ch = [];
  if (q1 !== q0) ch.push('כמות ' + q0 + '⇐' + q1);
  if (d1 - d0 >= 600 || d0 - d1 >= 1800) ch.push('משך ' + Math.round(d0 / 60) + '⇐' + Math.round(d1 / 60) + ' דק\'');
  if (String(a.workerId || '') !== String(b.workerId || '')) ch.push('עובד ' + (b.workerName || b.workerId || '?') + '⇐' + (a.workerName || a.workerId || '?'));
  if (String(a.bc || '') !== String(b.bc || '') || String(a.taskType || '') !== String(b.taskType || '')) ch.push('ברקוד/שלב ' + (b.bc || '') + ' ' + (b.taskType || '') + '⇐' + (a.bc || '') + ' ' + (a.taskType || ''));
  if (!ch.length) return null;
  // השרת רק מקטין משך מנופח (מעל 8ש') — לא חשוד
  if (ch.length === 1 && d0 > 8 * 3600 && d1 < d0 && q0 === q1) return null;
  return { kind: 'hist-edit', day: ilDay(end), sum: ch.join(' · '), editBy: fresh(a, b) ? a.editBy : '' };
}

// מוצרים (26/12/2026): ה-Rules משאירים create/update פתוחים לכל מחובר (עובד סורק ומעדכן stageLog וכו').
// עריכות מוצר רגילות של המנהל (מחיקת תעודה, שינוי כמויות) *לא* נושאות חותמת editBy, ולכן אי אפשר להבדיל
// אותן ממחיקה זדונית לפי החותמת — סימון לפי שדה בודד היה מציף. לכן רק המקרה החד-משמעי: ריקון/דריסת המסמך
// (איבוד השם, או מסמך מלא שהפך לכמעט-ריק) — דבר שסריקה רגילה ועריכת מנהל לעולם לא עושות. יצירה רגילה
// (b=null) ומחיקה (מנהל/אחראי ב-Rules) — שקט. הנתיב השקט לא קורא כלום (רץ בכל סריקה), כמו auditHist.
function judgeProd(id, b, a, now) {
  if (!a || !b) return null;
  const nm = o => String(o.name || o.productName || '');
  const lostName = nm(b) && !nm(a);
  const emptied = Object.keys(b).length >= 5 && Object.keys(a).length <= 2; // דריסה ב-{} או באובייקט זעיר
  if (!lostName && !emptied) {
    // ✍ (29/12/2026) תעודה שנהייתה "נחתמה": dnSign בשרת כותב גם ב-dnSign/{טוקן}. verify (index.js) בודק שיש שם חתימה כזו
    const had = new Set((b.shipments || []).filter(s => s && s.rcv).map(s => s.rcv.at));
    const nw = (Array.isArray(a.shipments) ? a.shipments : []).filter(s => s && s.rcv && !had.has(s.rcv.at));
    return nw.length ? { kind: 'sign-direct', day: ilDay(now), who: nm(a) || a.prod || id, editBy: '', at: nw.map(s => s.rcv.at),
      sum: 'תעודה ' + nw.map(s => String(s.no || 0).padStart(4, '0') + ' (' + String(s.rcv.n || '?').slice(0, 60) + ')').join(', ') + ' סומנה "נחתמה" בלי חתימה של הלקוח בקישור' } : null;
  }
  const sum = 'ריקון/דריסת מוצר' + (lostName ? ' · אבד השם ("' + nm(b) + '")' : '') +
    (emptied ? ' · המסמך רוקן (' + Object.keys(b).length + '⇐' + Object.keys(a).length + ' שדות)' : '') +
    ((b.shipments || []).length ? ' · היו ' + b.shipments.length + ' תעודות משלוח' : '');
  return { kind: 'prod-wipe', day: ilDay(now), sum, who: nm(b) || b.prod || id, editBy: fresh(a, b) ? a.editBy : '' };
}

// trigger משותף: j = judge, nm = שם העובד ברשומה
function makeAuditTrigger({ functions, db, tg, escTg, col, judge, label, verify }) {
  return functions.firestore.document(col + '/{id}').onWrite(async (ch, ctx) => {
    try {
      const b = ch.before.exists ? ch.before.data() : null, a = ch.after.exists ? ch.after.data() : null;
      const r = judge(ctx.params.id, b, a, Date.now());
      if (!r || (verify && !await verify(ctx.params.id, r))) return;
      let ed = null;
      if (r.editBy) { const s = await db.doc('workers/' + String(r.editBy).replace(/\//g, '')).get(); ed = s.exists ? { id: r.editBy, name: s.data().name || r.editBy, role: s.data().role || '' } : null; }
      const ok = !!(ed && (ed.role === 'manager' || ed.role === 'supervisor'));
      const x = a || b, who = String(r.who || x.workerName || x.name || x.workerId || ctx.params.id);
      await db.collection('auditLog').add({ at: Date.now(), col, id: ctx.params.id, kind: r.kind, day: r.day, who, sum: r.sum, ok,
        by: ed ? ed.id : '', byName: ed ? ed.name : '', byRole: ed ? ed.role : '' });
      if (ok) return;
      await tg('🕵 TextileOps — שינוי ב' + label + ' לא ממסך העריכה של מנהל/אחראי\n👤 ' + escTg(who) + ' · ' + r.day + '\n✏ ' + escTg(r.sum) +
        (ed ? '\n🖊 נחתם ע"י ' + escTg(ed.name) + ' (' + escTg(ed.role) + ')' : '\n🖊 בלי חותמת עורך — כתיבה ישירה למסד, לא מהאפליקציה') + '\n🗂 ' + col + '/' + escTg(ctx.params.id));
    } catch (e) { console.error('audit ' + col + ':', e); }
  });
}

module.exports = { judgeAtt, judgeHist, judgeProd, makeAuditTrigger, ilDay, prevDay };
