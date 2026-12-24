// 🧾 (24/12/2026) הפקת חשבונית מס / קבלה דרך Hyp Invoice (EZcount) — מנהל בלבד.
// המפתח = Secret בשם HYP_KEY (firebase functions:secrets:set HYP_KEY) — לא בקוד, לא ב-Firestore, לא בלקוח.
// adminSettings/hyp = {on, env:'demo'|'live', email}. הסכומים, הלקוח והשיקים נקראים כאן מהשרת — הלקוח שולח רק מה לבחור.
// 🔒 בלי כפילות: לפני הפנייה ל-Hyp נרשם proformaInvoices.hypPend עם מזהה וגוף הבקשה. תשובה ⇒ נמחק יחד עם רישום
// המסמך. רשת שנפלה ⇒ נשאר, ו"השלם" שולח את אותה בקשה עם אותו transaction_id ⇒ Hyp מחזירה את אותו מסמך.
// אמיתי ⇒ taxInvs[] (כמו רישום מהפנקס, + hyp) / checks[].rc. ניסיון ⇒ רק hypDemo[] — לא נכנס לחישובים ולא לרואה חשבון.
const crypto = require('crypto');
const HOST = { demo: 'https://demo.ezcount.co.il', live: 'https://api.ezcount.co.il' };
const ALLOC_FROM = 5000; // ₪ לפני מע"מ — מעל זה חייבים מספר הקצאה (מ-1.6.2026)
const BUSY_MS = 60000, FILE_MAX = 900000;
const r2 = n => Math.round((+n || 0) * 100) / 100;
const s = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const dmy = d => d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4);
const ilDay = ms => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'Asia/Jerusalem' });
// ח.פ/ע.מ עם ספרת ביקורת — שגוי ⇒ המסמך מופק אבל רשות המסים לא נותנת מספר הקצאה
function crnOf(v) {
  const n = String(v || '').replace(/\D/g, ''); if (n.length < 7 || n.length > 9) return '';
  const c = n.padStart(9, '0');
  return [...c].reduce((t, x, i) => { const k = +x * (i % 2 + 1); return t + (k > 9 ? k - 9 : k); }, 0) % 10 === 0 ? c : '';
}
class HypErr extends Error { constructor(code, msg) { super(code); this.code2 = code; this.info = msg || ''; } }

const sumInv = (d, demo) => r2((d.taxInvs || []).concat(demo ? (d.hypDemo || []).filter(x => x.kind === 'inv') : []).reduce((t, x) => t + (+x.total || 0), 0));
const base = (d, ci, id) => {
  const name = s(d.custName, 120); if (!name) throw new HypErr('name');
  const o = { transaction_id: id, customer_name: name, dont_send_email: 1, lang: 'he' }, crn = crnOf(ci.taxId), addr = [ci.addr, ci.city].filter(Boolean).join(', ');
  if (crn) o.customer_crn = crn; if (addr) o.customer_address = s(addr, 200); if (ci.phone) o.customer_phone = s(ci.phone, 30);
  return o;
};
// בונה בקשה + רשומה. זורק HypErr אם משהו לא מסתדר — לפני שפונים ל-Hyp
function buildInv(d, ci, q, demo, vatDef, id) {
  const total = r2(q.total), left = r2((+d.total || 0) - sumInv(d, demo));
  if (!(total > 0)) throw new HypErr('total');
  if (total > left + 0.009) throw new HypErr('over', left);
  const vatPct = +(d.vatPct != null ? d.vatPct : vatDef); if (!(vatPct > 0 && vatPct < 50)) throw new HypErr('vat');
  const net = r2(total / (1 + vatPct / 100)), o = base(d, ci, id), desc = s(q.desc, 200); if (!desc) throw new HypErr('desc');
  if (net > ALLOC_FROM && !o.customer_crn) throw new HypErr('crn');
  const all = (d.taxInvs || []).concat(demo ? d.hypDemo || [] : []);
  const ids = [...new Set((Array.isArray(q.chkIds) ? q.chkIds : []).map(String))];
  if (ids.some(x => !(d.checks || []).some(c => c.id === x) || all.some(t => (t.chkIds || []).includes(x)))) throw new HypErr('chk');
  // המחיר נשלח כולל מע"מ (INC) — סכום כמו 100.00 לא מתחלק בדיוק, ו-PRE היה נותן 100.01
  return { body: { type: 305, ...o, vat: vatPct, price_total: total, item: [{ details: desc, amount: 1, price: total, vat_type: 'INC' }] },
    rec: { kind: 'inv', total, net, vat: r2(total - net), vatPct, chkIds: ids, ...(net > ALLOC_FROM ? { need: true } : {}) } };
}
function buildRcpt(d, ci, q, demo, id) {
  const c = (d.checks || []).find(x => x.id === String(q.chk)); if (!c) throw new HypErr('chk');
  if (demo ? (d.hypDemo || []).some(x => x.kind === 'rcpt' && x.chk === c.id) : c.rc) throw new HypErr('dup');
  const a = r2(c.amount); if (!(a > 0)) throw new HypErr('total');
  if (!s(c.chk, 30) || !s(c.bank, 40) || !/^\d{4}-\d{2}-\d{2}$/.test(c.due || '')) throw new HypErr('chkinfo');
  const inv = (demo ? d.hypDemo || [] : d.taxInvs || []).filter(t => t.uuid && t.kind !== 'rcpt').find(t => (t.chkIds || []).includes(c.id));
  return { body: { type: 400, ...base(d, ci, id), price_total: a, description: s('עבור חשבונית עסקה ' + d.no + (inv ? ' · חשבונית מס ' + inv.no : ''), 200), ...(inv ? { parent: inv.uuid } : {}),
    payment: [{ payment_type: 2, payment_sum: a, date: dmy(c.due), checks_bank_name: s(c.bank, 40), checks_bank_branch: s(c.branch, 20), checks_bank_account: s(c.acct, 30), checks_number: s(c.chk, 30) }] },
    rec: { kind: 'rcpt', total: a, chk: c.id } };
}
const pub = d => ({ taxInvs: d.taxInvs || [], checks: d.checks || [], hypDemo: d.hypDemo || [], hypPend: d.hypPend ? { env: d.hypPend.env, kind: d.hypPend.rec.kind, total: d.hypPend.rec.total, at: d.hypPend.at } : null });
// מוצא מסמך של Hyp לפי uuid ומחזיר עדכון שלו (taxInvs / checks.rc / hypDemo)
function find(d, u) { return (d.taxInvs || []).find(x => x.uuid === u) || (d.hypDemo || []).find(x => x.uuid === u) || ((d.checks || []).find(c => c.rc && c.rc.uuid === u) || {}).rc; }
function patch(d, u, p) {
  const m = l => l.map(x => x.uuid === u ? { ...x, ...p } : x);
  if ((d.taxInvs || []).some(x => x.uuid === u)) return { taxInvs: m(d.taxInvs) };
  if ((d.hypDemo || []).some(x => x.uuid === u)) return { hypDemo: m(d.hypDemo) };
  if ((d.checks || []).some(c => c.rc && c.rc.uuid === u)) return { checks: d.checks.map(c => c.rc && c.rc.uuid === u ? { ...c, rc: { ...c.rc, ...p } } : c) };
  return null;
}

// deps: {db, FieldValue, key, now?}
async function hypRun(q, who, { db, FieldValue, key, now = Date.now }) {
  q = q || {};
  if (!key) return { err: 'setup' };
  if (q.a === 'ping') return { ok: 1 };
  const cfg = (await db.doc('adminSettings/hyp').get()).data() || {};
  const mode = cfg.env === 'live' ? 'live' : 'demo', demo = mode === 'demo';
  if (!cfg.on || !cfg.email) return { err: 'off' };
  if (q.env !== mode) return { err: 'env' }; // המסך הציג מצב אחר (ניסיון/אמיתי) — לא מפיקים
  const pf = String(q.pf || ''); if (!pf || /[\/]/.test(pf)) return { err: 'pf' };
  const ref = db.collection('proformaInvoices').doc(pf);
  const clean = m => s(m, 500).split(key).join('***'); // הודעת שגיאה של Hyp עלולה לצטט את המפתח
  const call = async (path, body) => {
    const r = await fetch(HOST[mode] + path, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(40000),
      body: JSON.stringify({ api_key: key, developer_email: cfg.email, ...body }) });
    const j = JSON.parse(await r.text()); if (!j || typeof j !== 'object' || !('success' in j)) throw new Error('upstream ' + r.status);
    return j;
  };
  try {
    if (q.a === 'issue') {
      const [iS, tS] = await Promise.all([db.doc('appSettings/customerInfo').get(), db.doc('appSettings/telegramSettings').get()]);
      const vatDef = (tS.data() || {}).vatPct; let pend = null;
      await db.runTransaction(async tx => {
        const sn = await tx.get(ref); if (!sn.exists) throw new HypErr('pf');
        const d = sn.data(), p = d.hypPend && d.hypPend.env === mode ? d.hypPend : null;
        if (p) {
          if (now() - p.at < BUSY_MS) throw new HypErr('busy');
          if (!q.resume) throw new HypErr('pend');
          pend = { ...p, at: now() };
        } else {
          if (q.resume) throw new HypErr('nopend');
          if (d.void) throw new HypErr('void');
          if (d.hypPend && d.hypPend.env === 'live') throw new HypErr('pendenv'); // הפקה אמיתית פתוחה — קודם משלימים אותה
          const id = 'tx-' + crypto.randomBytes(12).toString('hex'), ci = (iS.data() || {})[d.cust] || {};
          const b = q.kind === 'rcpt' ? buildRcpt(d, ci, q, demo, id) : q.kind === 'inv' ? buildInv(d, ci, q, demo, vatDef != null ? vatDef : 18, id) : null;
          if (!b) throw new HypErr('kind');
          pend = { ...b, id, env: mode, at: now(), by: s(who.name, 60), byId: who.uid };
        }
        tx.update(ref, { hypPend: pend });
      });
      const endPend = (d, up) => d.hypPend && d.hypPend.id === pend.id ? { ...up, hypPend: FieldValue.delete() } : up;
      let j; try { j = await call('/api/createDoc', pend.body); } catch (e) { console.error('hyp issue:', clean(e.message)); return { err: 'net' }; }
      if (!j.success || !j.doc_uuid) {
        await db.runTransaction(async tx => { const d = (await tx.get(ref)).data(); const up = endPend(d, {}); if (Object.keys(up).length) tx.update(ref, up); });
        return { err: 'hyp', no: j.errNum || 0, msg: clean(j.errMsg) };
      }
      const got = j.calculatedData && j.calculatedData.price_total != null ? r2(j.calculatedData.price_total) : null;
      const rec = { id: (pend.rec.kind === 'inv' ? 't' : 'r') + pend.id.slice(3, 15), hyp: true, no: String(j.doc_number), uuid: String(j.doc_uuid), url: s(j.pdf_link, 500), date: ilDay(now()), ...pend.rec, by: pend.by, byId: pend.byId, at: now(), imgs: 0 };
      const d2 = await db.runTransaction(async tx => {
        const d = (await tx.get(ref)).data(); let up = {};
        if (!find(d, rec.uuid)) {
          if (demo) up = { hypDemo: [...(d.hypDemo || []), rec] };
          else if (rec.kind === 'inv') up = { taxInvs: [...(d.taxInvs || []), rec] };
          else if ((d.checks || []).some(c => c.id === rec.chk)) up = { checks: d.checks.map(c => c.id === rec.chk ? { ...c, rc: rec } : c) };
          else throw new Error('check gone'); // השיק נמחק באמצע — hypPend נשאר, המסמך קיים ב-Hyp
        }
        up = endPend(d, up); if (Object.keys(up).length) tx.update(ref, up);
        const o = { ...d, ...up }; if ('hypPend' in up) delete o.hypPend; return o;
      });
      return { ok: 1, d: pub(d2), no: rec.no, uuid: rec.uuid, diff: got != null && Math.abs(got - rec.total) > 0.005 ? got : null, tax: j.isHaveAccessTokenAndValid === false ? 0 : 1 };
    }
    if (q.a === 'check') { // מספר הקצאה + צירוף ה-PDF לחשבונית (checkImages ⇒ נכנס לבד ל-ZIP של רואה החשבון)
      let d = (await ref.get()).data(); if (!d) return { err: 'pf' };
      const u = String(q.uuid || ''); let x = find(d, u); if (!x) return { err: 'uuid' };
      const save = p => db.runTransaction(async tx => { d = (await tx.get(ref)).data(); const up = patch(d, u, p); if (up) { tx.update(ref, up); d = { ...d, ...up }; } x = find(d, u) || x; });
      let wait = false, msg = '';
      if (x.need && !x.alloc) {
        const j = await call('/api/documents/getTaxMinistryAllocationNumber/' + encodeURIComponent(u), {});
        if (j.success && j.data && j.data.allocationNumber) await save({ alloc: String(j.data.allocationNumber) });
        else { wait = j.errNum === 901; msg = wait ? '' : clean(j.errMsg); }
      }
      if (!x.file && (!x.need || x.alloc)) { // עד שיש מספר הקצאה Hyp לא מוציאה PDF (429)
        const r = await fetch(HOST[mode] + '/front/documents/get/' + encodeURIComponent(u), { signal: AbortSignal.timeout(30000) });
        if (r.status === 200 && /pdf/.test(r.headers.get('content-type') || '')) {
          const url = 'data:application/pdf;base64,' + Buffer.from(await r.arrayBuffer()).toString('base64');
          const iref = db.collection('checkImages').doc(pf + '_' + x.id), cur = ((await iref.get()).data() || {}).imgs || [];
          if (url.length + cur.reduce((t, z) => t + z.length, 0) <= FILE_MAX) {
            const imgs = cur.some(z => z === url) ? cur : [url, ...cur];
            await iref.set({ imgs, invNo: pf, taxNo: x.no, by: who.name || '', at: now() }, { merge: true });
            await save({ file: 1, imgs: imgs.length });
          } else await save({ file: 2 }); // גדול מדי לצירוף — נשאר הקישור
        }
      }
      return { ok: 1, d: pub(d), done: !!x.file, wait, msg };
    }
    return { err: 'action' };
  } catch (e) {
    if (e instanceof HypErr) return { err: e.code2, info: e.info };
    console.error('hyp:', clean(e && e.message)); return { err: 'net' };
  }
}
module.exports = { hypRun, buildInv, buildRcpt, crnOf, HypErr };
