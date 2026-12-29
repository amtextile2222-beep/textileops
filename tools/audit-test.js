// 🕵 בדיקת הלוגיקה של יומן השינויים (functions/audit.js) — בלי Firestore. הרצה: node tools/audit-test.js
const { judgeAtt, judgeHist, judgeProd } = require('../functions/audit');
let pass = 0, fail = 0;
const t = (name, cond) => { if (cond) pass++; else { fail++; console.log('✗', name); } };
const NOW = new Date('2026-12-19T10:00:00Z').getTime(); // 12:00 בישראל
const H = 3600000, iso = s => new Date(s).toISOString();
const rec = (d, ci, co, net, x) => ({ workerId: 'w1', workerName: 'w', date: d, checkin: ci && iso(ci), checkout: co && iso(co), netMs: net, ...x });

// נוכחות
const y = rec('2026-12-17', '2026-12-17T04:30:00Z', '2026-12-17T13:00:00Z', 8 * H);
t('נוכחות: בלי שינוי ⇒ שקט', judgeAtt('w1_2026-12-17', y, { ...y }, NOW) === null);
t('נוכחות: הארכת יציאה ביום שעבר ⇒ חשוד', judgeAtt('w1_2026-12-17', y, { ...y, checkout: iso('2026-12-17T15:00:00Z'), netMs: 10 * H }, NOW)?.editBy === '');
t('נוכחות: כניסה מוקדמת יותר ⇒ חשוד', !!judgeAtt('w1_2026-12-17', y, { ...y, checkin: iso('2026-12-17T03:00:00Z') }, NOW));
t('נוכחות: הורדה גדולה ⇒ חשוד', !!judgeAtt('w1_2026-12-17', y, { ...y, netMs: 7 * H }, NOW));
t('נוכחות: שינוי של 5 דק\' ⇒ שקט', judgeAtt('w1_2026-12-17', y, { ...y, netMs: 8 * H + 5 * 60000 }, NOW) === null);
t('נוכחות: עריכת מנהל עם חותמת ⇒ נרשם עם editBy', judgeAtt('w1_2026-12-17', y, { ...y, netMs: 9 * H, editBy: 'm1', editAt: 5 }, NOW)?.editBy === 'm1');
t('נוכחות: חותמת ישנה שלא השתנתה ⇒ editBy ריק', judgeAtt('w1_2026-12-17', { ...y, editBy: 'm1', editAt: 5 }, { ...y, editBy: 'm1', editAt: 5, netMs: 10 * H }, NOW)?.editBy === '');
t('נוכחות: עריכת מנהל בלי שינוי בשעות ⇒ שקט', judgeAtt('w1_2026-12-17', y, { ...y, editBy: 'm1', editAt: 5 }, NOW) === null);
const open = rec('2026-12-18', '2026-12-18T04:30:00Z', null, 0);
t('נוכחות: סגירת רשומה פתוחה (בוקר/חצות) ⇒ שקט', judgeAtt('w1_2026-12-18', open, { ...open, checkout: iso('2026-12-18T13:00:00Z'), netMs: 8 * H }, NOW) === null);
const infl = rec('2026-12-10', '2026-12-10T04:30:00Z', '2026-12-11T04:00:00Z', 23 * H);
t('נוכחות: תיקון מנופח של השרת ⇒ שקט', judgeAtt('w1_2026-12-10', infl, { ...infl, netMs: 8 * H }, NOW) === null);
const td = rec('2026-12-19', '2026-12-19T04:30:00Z', '2026-12-19T08:00:00Z', 3 * H);
t('נוכחות: היום — יציאה שנייה ⇒ שקט', judgeAtt('w1_2026-12-19', td, { ...td, checkout: iso('2026-12-19T09:30:00Z'), netMs: 4 * H }, NOW) === null);
t('נוכחות: היום — כניסה הוקדמה ⇒ חשוד', !!judgeAtt('w1_2026-12-19', td, { ...td, checkin: iso('2026-12-19T03:00:00Z') }, NOW));
t('נוכחות: יצירה של אתמול ⇒ שקט', judgeAtt('w1_2026-12-18', null, open, NOW) === null);
t('נוכחות: יצירה ליום ישן ⇒ חשוד', judgeAtt('w1_2026-12-01', null, rec('2026-12-01', '2026-12-01T04:30:00Z', '2026-12-01T13:00:00Z', 8 * H), NOW)?.kind === 'att-create');
t('נוכחות: מחיקה ⇒ שקט', judgeAtt('w1_2026-12-17', y, null, NOW) === null);

// היסטוריית משימות
const h = { workerId: 'w1', workerName: 'w', qty: 50, duration: 3600, bc: '1', taskType: 'a', endTime: iso('2026-12-17T10:00:00Z') };
t('משימה: יצירה ⇒ שקט', judgeHist('t', null, h, NOW) === null);
t('משימה: שינוי כמות ביום שעבר ⇒ חשוד', judgeHist('t', h, { ...h, qty: 500 }, NOW)?.sum.includes('כמות'));
t('משימה: העברה לעובד אחר ⇒ חשוד', !!judgeHist('t', h, { ...h, workerId: 'w2' }, NOW));
t('משימה: הארכת משך 20 דק\' ⇒ חשוד', !!judgeHist('t', h, { ...h, duration: 4800 }, NOW));
t('משימה: שינוי קטן במשך ⇒ שקט', judgeHist('t', h, { ...h, duration: 3700 }, NOW) === null);
t('משימה: שדה אחר (closeNote) ⇒ שקט', judgeHist('t', h, { ...h, closeNote: 'x' }, NOW) === null);
t('משימה: של היום ⇒ שקט', judgeHist('t', { ...h, endTime: iso('2026-12-19T08:00:00Z') }, { ...h, endTime: iso('2026-12-19T08:00:00Z'), qty: 9 }, NOW) === null);
t('משימה: השרת מקטין משך מנופח ⇒ שקט', judgeHist('t', { ...h, duration: 20 * 3600 }, { ...h, duration: 7000 }, NOW) === null);
t('משימה: עריכת אחראי עם חותמת ⇒ editBy', judgeHist('t', h, { ...h, qty: 40, editBy: 's1', editAt: 3 }, NOW)?.editBy === 's1');

// מוצרים: רק ריקון/דריסה
const p = { cust: '01', prod: '14775', name: 'חולצה', quantities: [1, 2], shipments: [{ no: 1 }], stageLog: ['a'] };
t('מוצר: סריקה רגילה (stageLog גדל) ⇒ שקט', judgeProd('p1', p, { ...p, stageLog: ['a', 'b'] }, NOW) === null);
t('מוצר: שינוי כמויות (עריכת מנהל) ⇒ שקט', judgeProd('p1', p, { ...p, quantities: [5, 6] }, NOW) === null);
t('מוצר: מחיקת תעודה בודדת ⇒ שקט (אין רעש)', judgeProd('p1', p, { ...p, shipments: [] }, NOW) === null);
t('מוצר: דריסה ב-{} ⇒ חשוד', judgeProd('p1', p, {}, NOW)?.kind === 'prod-wipe');
t('מוצר: איבוד השם ⇒ חשוד', judgeProd('p1', p, { ...p, name: '' }, NOW)?.sum.includes('אבד השם'));
t('מוצר: who = שם המוצר', judgeProd('p1', p, {}, NOW)?.who === 'חולצה');
t('מוצר: יצירה (b=null) ⇒ שקט', judgeProd('p1', null, p, NOW) === null);
t('מוצר: מחיקה (a=null) ⇒ שקט', judgeProd('p1', p, null, NOW) === null);
t('מוצר: דריסה עם חותמת מנהל ⇒ נרשם עם editBy', judgeProd('p1', p, { name: '', editBy: 'm1', editAt: 9 }, NOW)?.editBy === 'm1');
{ const s = { no: 813, rcv: { n: 'דנה', d: '2026-12-29', at: 5 } }, q = { ...p, shipments: [s] }; const r = judgeProd('p1', p, q, NOW);
t('מוצר: חתימה חדשה ⇒ לבדיקה', r?.kind === 'sign-direct' && r.at[0] === 5 && r.sum.includes('0813'));
t('מוצר: חתימה קיימת ⇒ שקט', judgeProd('p1', q, { ...q, stageLog: [1] }, NOW) === null); }
t('מוצר: מסמך קטן שגדל ⇒ שקט', judgeProd('p1', { cust: '01', prod: '1' }, { cust: '01', prod: '1', name: 'x', quantities: [1] }, NOW) === null);

console.log(`══ ${pass} עברו · ${fail} נכשלו ══`);
process.exit(fail ? 1 : 0);
