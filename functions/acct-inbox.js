// 📨 (25/12/2026) חשבוניות הוצאה דרך בוט הטלגרם ⇒ "ממתינות לאישור" בלשונית רואה חשבון (48-tg-inbox.js בלקוח).
// adminSettings/acctInbox = {uid: משתמש הטלגרם המחובר, name, linkedAt, link:{h,exp}, items:{m<message>:{f,u,n,t,s,at,cap}}, r:{id,at,c}}
// נשמר רק תיאור — הקובץ נשאר בטלגרם (file_id) ונמשך ב-acctTg {a:'file'} בזמן האישור. שום הוצאה לא נרשמת כאן.
// 🔒 ה-webhook מתקבל רק עם הסוד שנגזר מהטוקן; קבצים — רק מצ'אט פרטי של המשתמש שחיבר את עצמו בקישור חד-פעמי מהאפליקציה.
const crypto = require('crypto');
const DOC = 'adminSettings/acctInbox', LINK_MS = 15 * 60 * 1000, MAX_ITEMS = 150;
const FILE_MAX = 7 * 1024 * 1024; // תשובת callable מוגבלת ל-10MB, ו-base64 מגדיל ב-⅓
const sha = v => crypto.createHash('sha256').update(String(v)).digest('hex');
const secretOf = token => crypto.createHmac('sha256', String(token)).update('acct-inbox-webhook').digest('hex');
const same = (a, b) => { const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || '')); return x.length === y.length && crypto.timingSafeEqual(x, y); };

async function tg(token, method, body) {
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  return r.json().catch(() => ({ ok: false, error_code: r.status }));
}
// הקובץ שבהודעה: PDF/תמונה כמסמך, או צילום (הגדול ביותר). null = אין קובץ · {bad} = לא מתאים
function fileOf(m) {
  if (m.document) {
    const d = m.document, n = String(d.file_name || 'קובץ').slice(0, 120), pdf = d.mime_type === 'application/pdf' || /\.pdf$/i.test(n);
    if (!pdf && !/^image\/(jpeg|png|webp)$/.test(d.mime_type || '')) return { bad: 'type', n };
    if (!(+d.file_size <= FILE_MAX)) return { bad: 'size', n };
    return { f: d.file_id, u: d.file_unique_id, n, t: pdf ? 'application/pdf' : d.mime_type, s: +d.file_size };
  }
  if (Array.isArray(m.photo) && m.photo.length) {
    const p = m.photo.filter(x => (+x.file_size || 0) <= FILE_MAX).sort((a, b) => b.width * b.height - a.width * a.height)[0];
    if (!p) return { bad: 'size', n: 'צילום' };
    return { f: p.file_id, u: p.file_unique_id, n: 'צילום_' + m.message_id + '.jpg', t: 'image/jpeg', s: +p.file_size || 0 };
  }
  return null;
}
async function hook(upd, { db, FieldValue, token }) {
  const m = upd && upd.message; if (!m || !m.from || !m.chat || m.chat.type !== 'private' || m.from.is_bot) return;
  const ref = db.doc(DOC), uid = String(m.from.id), say = text => tg(token, 'sendMessage', { chat_id: m.chat.id, text });
  const st = /^\/start\s+([a-f0-9]{32})$/.exec(String(m.text || '').trim());
  if (st) {
    const ok = await db.runTransaction(async tx => {
      const d = (await tx.get(ref)).data() || {}, L = d.link;
      if (!L || !(L.exp > Date.now()) || !same(L.h, sha(st[1]))) return false;
      tx.set(ref, { uid, name: [m.from.first_name, m.from.last_name].filter(Boolean).join(' ').slice(0, 60), linkedAt: Date.now(), link: FieldValue.delete() }, { merge: true });
      return true;
    });
    await say(ok ? '✅ הטלגרם הזה חובר ל-TextileOps.\nשלח או שתף לכאן חשבוניות (PDF או צילום), והן יחכו לאישור שלך בלשונית "רואה חשבון".' : '⚠ הקישור כבר לא בתוקף. באפליקציה: רואה חשבון ⇒ חבר את הטלגרם, ופתח את הקישור החדש.');
    return;
  }
  const cur = (await ref.get()).data() || {};
  if (!cur.uid || cur.uid !== uid) return; // זר — בלי תשובה
  const f = fileOf(m);
  if (!f) { await say('📎 שלח לכאן חשבונית כקובץ PDF או כצילום. הודעות טקסט לא נשמרות.'); return; }
  if (f.bad) { await say('⚠ ' + f.n + '\n' + (f.bad === 'size' ? 'הקובץ גדול מדי (עד 7MB). שלח צילום או קובץ קטן יותר.' : 'מתקבלים רק PDF ותמונות (JPG, PNG).') + ' הוא לא נשמר.'); return; }
  const id = 'm' + m.message_id;
  const out = await db.runTransaction(async tx => {
    const d = (await tx.get(ref)).data() || {}, items = d.items || {};
    if (d.uid !== uid) return null;
    if (items[id]) return { again: true }; // טלגרם שלח שוב את אותה הודעה
    if (Object.values(items).some(x => x.u === f.u)) return { dup: true };
    const n = Object.keys(items).length; if (n >= MAX_ITEMS) return { full: true };
    // כמה קבצים ברצף ⇒ תשובה אחת שמתעדכנת, ולא הודעה לכל קובץ
    const r = d.r && Date.now() - d.r.at < 60000 ? d.r : null, c = (r ? r.c : 0) + 1;
    tx.set(ref, { items: { [id]: { ...f, at: Date.now(), cap: String(m.caption || '').slice(0, 200) } }, r: { id: r ? r.id : 0, at: Date.now(), c } }, { merge: true });
    return { n: n + 1, c, edit: r ? r.id : 0 };
  });
  if (!out || out.again) return;
  if (out.dup) { await say('ℹ ' + f.n + '\nהקובץ הזה כבר ממתין לאישור.'); return; }
  if (out.full) { await say('⚠ יש כבר ' + MAX_ITEMS + ' חשבוניות ממתינות. אשר אותן באפליקציה ושלח שוב. הקובץ האחרון לא נשמר.'); return; }
  const text = (out.c === 1 ? '✅ התקבלה חשבונית.' : '✅ התקבלו ' + out.c + ' חשבוניות.') + '\n📨 ממתינות לאישור באפליקציה: ' + out.n;
  try {
    if (out.edit && (await tg(token, 'editMessageText', { chat_id: m.chat.id, message_id: out.edit, text })).ok) return;
    const j = await say(text); if (j.ok && j.result) await ref.set({ r: { id: j.result.message_id } }, { merge: true });
  } catch (e) { console.warn('acctInbox reply:', e.message); } // הקובץ כבר נרשם — לא מחזירים שגיאה לטלגרם
}
// 📧 (28/12/2026) חשבוניות מהמייל invoice@ — סקריפט Google Apps Script בתיבת העסק (הקוד שלו: _tiScript ב-48-tg-inbox.js) שולח לכאן כל קובץ.
// השרת לא ניגש לתיבה. הקובץ נשלח לצ'אט של המשתמש עם הבוט ⇒ file_id ⇒ אותה רשימה ואותו אישור כמו חשבונית מטלגרם (src:'mail').
// acctInbox.mail={h: hash של המפתח, at, seen} · ms={מפתח הודעה+קובץ: מועד} (מה שכבר טופל, 45 יום) · mq={d,c} (מכסה יומית — כל אחד יכול לשלוח מייל)
const MAIL_DAY = 80, MS_KEEP = 45 * 864e5;
const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, n);
// הסוג לפי תחילת הקובץ, לא לפי השם שהשולח כתב
function kindOf(b) {
  if (b.subarray(0, 1024).includes('%PDF-')) return ['application/pdf', '.pdf'];
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return ['image/jpeg', '.jpg'];
  if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return ['image/png', '.png'];
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return ['image/webp', '.webp'];
  return null;
}
async function mail(q, { db, FieldValue, token }) {
  const k = String((q && q.k) || ''); if (!token || !/^[a-f0-9]{64}$/.test(k)) return { err: 'auth' };
  const ref = db.doc(DOC), d = (await ref.get()).data() || {}, now = Date.now();
  if (!d.mail || !d.mail.h || !same(d.mail.h, sha(k))) return { err: 'auth' };
  if (q.ping) { await ref.set({ mail: { seen: now } }, { merge: true }); return { ok: true }; }
  if (!d.uid) return { err: 'nolink' }; // אין צ'אט לשמור בו — הסקריפט ינסה שוב
  const mid = String(q.id || ''); if (!/^[A-Za-z0-9_-]{5,64}$/.test(mid)) return { err: 'id' };
  const key = 'x' + sha(mid + '|' + (Number(q.i) || 0)).slice(0, 24); if ((d.ms || {})[key]) return { ok: true, again: true };
  const day = new Date(now).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }), used = d.mq && d.mq.d === day ? +d.mq.c || 0 : 0;
  if (used >= MAIL_DAY) return { err: 'day' };
  const from = clean(q.from, 100), subj = clean(q.subj, 150), who = 'מאת: ' + (from || '?') + (subj ? '\nנושא: ' + subj : '');
  // נרשם כ"טופל" (+ הפריט, אם יש) בפעולה אחת, ורק אחרי שההודעה הגיעה לטלגרם
  const close = it => db.runTransaction(async tx => {
    const c = (await tx.get(ref)).data() || {}, ms = { [key]: now };
    for (const [x, at] of Object.entries(c.ms || {})) if (now - at > MS_KEEP) ms[x] = FieldValue.delete();
    tx.set(ref, { ms, mq: { d: day, c: (c.mq && c.mq.d === day ? +c.mq.c || 0 : 0) + 1 }, mail: { seen: now }, ...(it ? { items: it } : {}) }, { merge: true });
  });
  const note = async text => { const r = await tg(token, 'sendMessage', { chat_id: d.uid, text }); if (!r.ok) return { err: 'tg' }; await close(); return { ok: true }; };
  if (q.none) return note('📧 הגיע מייל לכתובת החשבוניות בלי קובץ PDF או צילום.\n' + who + '\nפתח אותו ב-Gmail. אם יש בו קישור לחשבונית, הורד אותה ושלח לכאן. אל תפתח קישור משולח שאתה לא מכיר.');
  const name = clean(q.n, 100).replace(/[\\/:*?"<>|]/g, '_') || 'חשבונית';
  if (q.big) return note('⚠ ' + name + '\nהקובץ מהמייל גדול מדי (עד 7MB) ולא נכנס לרשימה.\n' + who);
  const b = Buffer.from(String(q.b64 || ''), 'base64'); if (!b.length) return note('⚠ ' + name + '\nהקובץ מהמייל ריק, ולא נכנס לרשימה. בקש מהספק לשלוח שוב.\n' + who); // נרשם כטופל — אחרת הסקריפט מנסה 30 יום
  if (b.length > FILE_MAX) return note('⚠ ' + name + '\nהקובץ מהמייל גדול מדי (עד 7MB) ולא נכנס לרשימה.\n' + who);
  const t = kindOf(b); if (!t) return note('⚠ ' + name + '\nהקובץ מהמייל אינו PDF או תמונה, ולא נכנס לרשימה.\n' + who);
  const items = d.items || {}, h = sha(b);
  if (Object.values(items).some(x => x.h === h)) { await close(); return { ok: true, dup: true }; }
  if (Object.keys(items).length >= MAX_ITEMS) return { err: 'full' };
  const fn = name.toLowerCase().endsWith(t[1]) || (t[1] === '.jpg' && /\.jpeg$/i.test(name)) ? name : name + t[1];
  const fd = new FormData(); fd.append('chat_id', d.uid); fd.append('caption', '📧 התקבלה חשבונית מהמייל — ממתינה לאישור באפליקציה.\n' + who); fd.append('document', new Blob([b], { type: t[0] }), fn);
  const j = await (await fetch(`https://api.telegram.org/bot${token}/sendDocument`, { method: 'POST', body: fd })).json().catch(() => ({ ok: false }));
  const f = j.ok && j.result ? (j.result.document || (j.result.photo || []).slice(-1)[0]) : null; if (!f || !f.file_id) return { err: 'tg' };
  await close({ ['m' + j.result.message_id]: { f: f.file_id, u: f.file_unique_id || '', n: fn, t: t[0], s: b.length, at: now, cap: ('📧 ' + from + (subj ? ' · ' + subj : '')).slice(0, 200), src: 'mail', h } });
  return { ok: true };
}
// נקרא מהאפליקציה (מנהל): link / unlink / file / done / mailLink / mailUnlink
async function run(q, { db, FieldValue, token, url, mailUrl }) {
  if (!token) return { err: 'token' };
  const ref = db.doc(DOC), a = String((q && q.a) || '');
  if (a === 'link') {
    const wi = await tg(token, 'getWebhookInfo'), me = await tg(token, 'getMe');
    if (!wi.ok || !me.ok) return { err: 'tg' };
    if (wi.result.url && wi.result.url !== url) return { err: 'busy' }; // הבוט כבר מחובר לשירות אחר — לא דורסים
    const w = await tg(token, 'setWebhook', { url, secret_token: secretOf(token), allowed_updates: ['message'], max_connections: 1 });
    if (!w.ok) return { err: 'tg' };
    const code = crypto.randomBytes(16).toString('hex');
    await ref.set({ link: { h: sha(code), exp: Date.now() + LINK_MS } }, { merge: true });
    return { ok: true, url: 'https://t.me/' + me.result.username + '?start=' + code };
  }
  if (a === 'unlink') {
    await ref.set({ uid: FieldValue.delete(), name: FieldValue.delete(), linkedAt: FieldValue.delete(), link: FieldValue.delete() }, { merge: true });
    const wi = await tg(token, 'getWebhookInfo'); if (wi.ok && wi.result.url === url) await tg(token, 'deleteWebhook');
    return { ok: true };
  }
  if (a === 'mailLink') { // מפתח חדש מבטל את הקודם; נשמר רק ה-hash
    if (!((await ref.get()).data() || {}).uid) return { err: 'nolink' };
    const k = crypto.randomBytes(32).toString('hex');
    await ref.set({ mail: { h: sha(k), at: Date.now(), seen: 0 } }, { merge: true });
    return { ok: true, key: k, url: mailUrl };
  }
  if (a === 'mailUnlink') { await ref.set({ mail: FieldValue.delete() }, { merge: true }); return { ok: true }; }
  if (a === 'file') {
    const it = (((await ref.get()).data() || {}).items || {})[String(q.id)]; if (!it) return { err: 'gone' };
    const g = await tg(token, 'getFile', { file_id: it.f }); if (!g.ok || !g.result.file_path) return { err: 'tg' };
    const r = await fetch(`https://api.telegram.org/file/bot${token}/${g.result.file_path}`); if (!r.ok) return { err: 'tg' };
    const b = Buffer.from(await r.arrayBuffer()); if (!b.length || b.length > FILE_MAX) return { err: 'size' };
    return { ok: true, b64: b.toString('base64') };
  }
  if (a === 'done') {
    const ids = (Array.isArray(q.ids) ? q.ids : []).map(String).filter(x => /^m\d{1,15}$/.test(x)).slice(0, MAX_ITEMS); if (!ids.length) return { ok: true };
    await ref.set({ items: Object.fromEntries(ids.map(x => [x, FieldValue.delete()])) }, { merge: true });
    return { ok: true };
  }
  return { err: 'action' };
}
module.exports = { hook, run, mail, secretOf, same };
