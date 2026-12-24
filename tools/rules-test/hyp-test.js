// 🧾 בדיקת הפקת חשבונית מס / קבלה דרך Hyp (functions/hyp.js) מול אמולטור Firestore — Hyp מדומה.
// הרצה: cd tools/rules-test && npm run hyp   (דורש Java). HYP_SANDBOX=<מפתח סביבת הניסיון> ⇒ גם מול demo.ezcount.co.il האמיתי.
process.env.GCLOUD_PROJECT = 'demo-test';
process.env.HYP_KEY = 'SECRETKEY';
const real = globalThis.fetch; let up = null, calls = [];
globalThis.fetch = async (u, o) => { if (!/ezcount/.test(String(u)) || !up) return real(u, o); const b = o && o.body ? JSON.parse(o.body) : null; calls.push([String(u), b]); return up(String(u), b); };
const fns = require('../../functions/index.js');
const { hypRun, crnOf } = require('../../functions/hyp.js');
const admin = require('../../functions/node_modules/firebase-admin');
const db = admin.firestore(), FieldValue = admin.firestore.FieldValue;
let pass = 0, fail = 0; const t = (n, c) => { if (c) pass++; else { fail++; console.log('✗', n); } };
const J = o => new Response(JSON.stringify(o)); let seq = 100; const docs = {};
const okHyp = (u, b) => {
  if (/createDoc/.test(u)) { const d = docs[b.transaction_id] = docs[b.transaction_id] || { success: true, doc_uuid: 'uuid-' + (++seq), doc_number: seq, pdf_link: 'https://x/' + seq, calculatedData: { price_total: b.price_total } }; return J(d); }
  if (/Allocation/.test(u)) return J({ success: true, data: { allocationNumber: '999' } });
  return new Response(new Uint8Array([37, 80, 68, 70]), { headers: { 'content-type': 'application/pdf' } });
};
const mgr = { auth: { uid: 'm1', token: { role: 'manager' } } };
const P = db.collection('proformaInvoices'), get = async i => (await P.doc(i).get()).data();
const run = (d, c = mgr) => fns.hypDoc.run(d, c);
const old = i => P.doc(i).update({ 'hypPend.at': Date.now() - 120000 });
const cfg = o => db.doc('adminSettings/hyp').set({ on: true, env: 'live', email: 'dev@example.com', ...o });
const mk = (i, o) => P.doc(i).set({ no: 5, cust: '01', custName: 'לקוח', total: 11800, net: 10000, vat: 1800, vatPct: 18, checks: [{ id: 'c1', chk: '11', bank: '10 לאומי', branch: '1', acct: '2', due: '2026-12-20', amount: 5900 }, { id: 'c2', chk: '12', bank: '', due: '2027-01-20', amount: 5900 }], ...o });
const L = { env: 'live', a: 'issue', kind: 'inv', desc: 'x' };
(async () => {
  await db.doc('workers/m1').set({ name: 'Boss' }); await db.doc('appSettings/customerInfo').set({ '01': { taxId: '515000008', phone: '050', addr: 'a' } });
  let denied = 0; for (const c of [{}, { auth: { uid: 'x', token: { role: 'supervisor' } } }]) try { await run({ a: 'ping' }, c); } catch (e) { denied++; } t('רק מנהל', denied === 2);
  t('בלי מפתח', (await hypRun({ a: 'ping' }, {}, { db, FieldValue, key: '' })).err === 'setup');
  up = () => { throw new Error('must not call'); };
  await mk('p1'); t('כבוי', (await run({ ...L, pf: 'p1', total: 5 })).err === 'off'); await cfg();
  t('מצב אחר', (await run({ ...L, env: 'demo', pf: 'p1', total: 5 })).err === 'env');
  t('יותר מהיתרה', (await run({ ...L, pf: 'p1', total: 11800.5 })).err === 'over'); t('אפס', (await run({ ...L, pf: 'p1', total: 0 })).err === 'total');
  t('שיק לא קיים', (await run({ ...L, pf: 'p1', total: 5, chkIds: ['zz'] })).err === 'chk'); t('סוג', (await run({ ...L, kind: '330', pf: 'p1', total: 5 })).err === 'kind');
  t('נתיב', (await run({ ...L, pf: 'a/b', total: 5 })).err === 'pf'); t('לא קיימת', (await run({ ...L, pf: 'nope', total: 5 })).err === 'pf');
  await mk('v', { void: true }); t('מבוטלת', (await run({ ...L, pf: 'v', total: 5 })).err === 'void');
  await mk('n', { cust: '02' }); t('בלי ח.פ מעל 5000', (await run({ ...L, pf: 'n', total: 11800 })).err === 'crn');
  t('שיק בלי בנק', (await run({ ...L, kind: 'rcpt', pf: 'p1', chk: 'c2' })).err === 'chkinfo'); t('לא נשאר רישום', !(await get('p1')).hypPend);
  // הפקה רגילה
  up = okHyp; let r = await run({ ...L, pf: 'p1', total: 5900, chkIds: ['c1'] }), d = await get('p1');
  t('הופקה', r.ok && d.taxInvs.length === 1 && !d.hypPend && d.taxInvs[0].net === 5000 && d.taxInvs[0].vat === 900 && !d.taxInvs[0].need && d.taxInvs[0].by === 'Boss');
  t('שרת אמיתי + ח.פ', calls[0][0].startsWith('https://api.ezcount.co.il/') && calls[0][1].customer_crn === '515000008' && calls[0][1].item[0].vat_type === 'INC');
  t('שיק כבר כלול', (await run({ ...L, pf: 'p1', total: 5, chkIds: ['c1'] })).err === 'chk');
  r = await run({ env: 'live', a: 'check', pf: 'p1', uuid: d.taxInvs[0].uuid }); d = await get('p1'); const im = (await db.doc('checkImages/p1_' + d.taxInvs[0].id).get()).data();
  t('PDF צורף', r.done && d.taxInvs[0].imgs === 1 && im.imgs[0].startsWith('data:application/pdf;base64,'));
  r = await run({ ...L, kind: 'rcpt', pf: 'p1', chk: 'c1' }); d = await get('p1'); t('קבלה', r.ok && d.checks[0].rc.no && calls[calls.length - 1][1].parent === d.taxInvs[0].uuid && calls[calls.length - 1][1].payment[0].date === '20/12/2026');
  t('קבלה פעמיים', (await run({ ...L, kind: 'rcpt', pf: 'p1', chk: 'c1' })).err === 'dup');
  // לחיצה כפולה
  await mk('d'); const n0 = Object.keys(docs).length; const two = await Promise.all([run({ ...L, pf: 'd', total: 11800 }), run({ ...L, pf: 'd', total: 11800 })]); d = await get('d');
  t('לחיצה כפולה ⇒ מסמך אחד', d.taxInvs.length === 1 && Object.keys(docs).length === n0 + 1 && two.filter(x => x.ok).length === 1);
  t('צריך הקצאה', d.taxInvs[0].need === true); await run({ env: 'live', a: 'check', pf: 'd', uuid: d.taxInvs[0].uuid }); t('הקצאה', (await get('d')).taxInvs[0].alloc === '999');
  // ההפקה הצליחה אבל התשובה אבדה
  await mk('net'); up = (u, b) => { okHyp(u, b); throw new Error('reset SECRETKEY'); }; const n1 = Object.keys(docs).length;
  t('רשת נפלה', (await run({ ...L, pf: 'net', total: 1180 })).err === 'net' && !!(await get('net')).hypPend);
  t('עוד רצה', (await run({ ...L, pf: 'net', total: 1180 })).err === 'busy'); await old('net'); up = okHyp;
  t('לא מפיקים חדש', (await run({ ...L, pf: 'net', total: 1180 })).err === 'pend'); r = await run({ env: 'live', a: 'issue', pf: 'net', resume: 1 }); d = await get('net');
  t('השלמה ⇒ אותו מסמך', r.ok && d.taxInvs.length === 1 && d.taxInvs[0].total === 1180 && !d.hypPend && Object.keys(docs).length === n1 + 1);
  t('אין מה להשלים', (await run({ env: 'live', a: 'issue', pf: 'net', resume: 1 })).err === 'nopend');
  up = () => new Response('<html>', { status: 503 }); await mk('h5'); t('503', (await run({ ...L, pf: 'h5', total: 1180 })).err === 'net' && !!(await get('h5')).hypPend);
  up = () => J({ success: false, errNum: 7, errMsg: 'bad SECRETKEY' }); await mk('rf'); r = await run({ ...L, pf: 'rf', total: 1180 }); t('סירוב', r.err === 'hyp' && !JSON.stringify(r).includes('SECRETKEY') && !(await get('rf')).hypPend && !(await get('rf')).taxInvs);
  // ניסיון
  up = okHyp; await cfg({ env: 'demo' }); await mk('dm'); r = await run({ ...L, env: 'demo', pf: 'dm', total: 11800, chkIds: ['c1'] }); d = await get('dm');
  t('ניסיון לא נספר', r.ok && !d.taxInvs && d.hypDemo.length === 1 && calls[calls.length - 1][0].startsWith('https://demo.'));
  t('הפקה אמיתית פתוחה חוסמת ניסיון', (await run({ ...L, env: 'demo', pf: 'h5', total: 5 })).err === 'pendenv');
  t('ח.פ', crnOf('515000004') === '' && crnOf('51-5000008') === '515000008' && crnOf('') === '');
  if (process.env.HYP_SANDBOX) {
    up = null; const k = { db, FieldValue, key: process.env.HYP_SANDBOX }, S = (q) => hypRun({ env: 'demo', ...q }, { uid: 'm1', name: 'Boss' }, k); await mk('sb', { total: 6354.31 });
    r = await S({ a: 'issue', kind: 'inv', pf: 'sb', total: 6354.31, desc: 'ייצור בגדים', chkIds: ['c1'] }); console.log('  Hyp:', r.err || r.no, r.msg || ''); t('Hyp אמיתי: חשבונית', r.ok && r.diff == null);
    const r2 = await S({ a: 'issue', kind: 'rcpt', pf: 'sb', chk: 'c1' }); console.log('  Hyp:', r2.err || r2.no, r2.msg || ''); t('Hyp אמיתי: קבלה', r2.ok && r2.diff == null);
    let c; for (const s of [6, 8, 12]) { await new Promise(z => setTimeout(z, s * 1000)); c = await S({ a: 'check', pf: 'sb', uuid: r2.uuid }); if (c.done) break; } t('Hyp אמיתי: PDF', c.done);
    c = await S({ a: 'check', pf: 'sb', uuid: r.uuid }); console.log('  הקצאה:', c.wait, c.msg);
  }
  console.log('עבר', pass, 'נכשל', fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
