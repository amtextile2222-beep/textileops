// firebase-functions 6: הייבוא הרגיל מפנה ל-API של הדור השני — כל הפונקציות כאן דור ראשון.
// ⚠️ לא לשדרג ל-7 לפני שמסירים את הנפילה ל-functions.config() ב-cfgSection (הסודות עברו ל-Secret Manager, 01/2027).
const functions = require('firebase-functions/v1');
const admin = require('firebase-admin');
const https = require('https');
const crypto = require('crypto');
// 🔗 (09/11/2026) חישובי לוח מצב הזמנות, משלוחים ומלאי — משותפים לאפליקציה (tools/build.js מכניס
// את אותו קובץ ל-index.html). שינוי בו ⇒ build + push **וגם** פריסת customerTrack.
const calc = require('./shared/calc');
const { pkList, pkRegOptions, pkRegVerify, pkAuthOptions, pkAuthVerify, pkAdd } = require('./passkey'); // 🔐 טביעת אצבע / Face ID
const { hypRun } = require('./hyp'); // 🧾 חשבונית מס / קבלה דרך Hyp

admin.initializeApp();
const db = admin.firestore();
const FieldValue = admin.firestore.FieldValue;
const workerTrash = require('./worker-trash').make({ db, admin }); // 🗑 סל מחזור לעובדים (01/01/2027)

function hashPass(p) { return '$h:' + crypto.createHash('sha256').update(String(p), 'utf8').digest('hex'); }
// 🔒 (12/11/2026) סיסמאות עובדים: scrypt עם salt אקראי לכל סיסמה — '$s:<salt>:<hash>' (hex).
// עד היום SHA-256 בלי salt: מי שהשיג את אוסף credentials (גיבוי, ייצוא) פענח סיסמאות קצרות בשניות מטבלה מוכנה.
// ישנות ('$h:' / טקסט רגיל) ממשיכות להתקבל ומשודרגות בכניסה המוצלחת הבאה (passOk ⇒ up). hashPass נשאר
// לקוד החירום בלבד — ה-hash שלו יושב ב-RUNTIME_CONFIG ולא משתנה מכאן.
function hashPassS(p) {
  const salt = crypto.randomBytes(16);
  return '$s:' + salt.toString('hex') + ':' + crypto.scryptSync(String(p), salt, 32).toString('hex');
}
// {ok, up}: ok = הסיסמה נכונה; up = שמורה בפורמט ישן ⇒ לשמור מחדש עם hashPassS
function passOk(stored, p) {
  stored = String(stored == null ? '' : stored); p = String(p == null ? '' : p);
  if (!stored || !p) return { ok: false };
  if (stored.startsWith('$s:')) {
    try {
      const [, sh, hh] = stored.split(':');
      const want = Buffer.from(hh, 'hex'), got = crypto.scryptSync(p, Buffer.from(sh, 'hex'), want.length || 32);
      return { ok: want.length > 0 && crypto.timingSafeEqual(want, got) };
    } catch (e) { return { ok: false }; }
  }
  if (stored.startsWith('$h:')) return { ok: stored === hashPass(p), up: true };
  return { ok: stored === p, up: true };
}
function ilTime() { return new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' }); }
function ilTimeOfIso(iso) { try { const d = new Date(iso); if (isNaN(d)) return ''; return d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' }); } catch (e) { return ''; } }
function callerRole(context) { return (context.auth && context.auth.token && context.auth.token.role) || ''; }
// 📱 (19/12/2026) מי שלח באמת — tgSend/sendPush/sendPushToWorker מקבלים טקסט חופשי מכל מחובר; בלי זה עובד יכול
// לשלוח הודעה שנראית כמו התראת מערכת ("קוד אימות", קישור). מנהל — בלי תוספת. השם מהמסמך שלו (מטמון 10 דק').
const _callerNm = new Map();
async function callerTag(context) {
  if (callerRole(context) === 'manager') return '';
  const uid = String(context.auth.uid || ''), hit = _callerNm.get(uid);
  if (hit && Date.now() - hit.at < 600000) return hit.nm;
  let nm = uid;
  try { const s = await db.collection('workers').doc(uid.replace(/\//g, '_')).get(); if (s.exists) nm = s.data().name || uid; } catch (e) {}
  _callerNm.set(uid, { nm, at: Date.now() });
  return nm;
}

// כתובת ה-IP האמיתית של הלקוח — האיבר הלפני-אחרון ב-x-forwarded-for
// (הראשונים ניתנים לזיוף ע"י הלקוח; האחרון הוא ה-LB של גוגל)
function callerIp(context) {
  try {
    const req = context.rawRequest;
    const xff = String(req.headers['x-forwarded-for'] || '');
    const parts = xff.split(',').map(s => s.trim()).filter(Boolean);
    if (parts.length >= 2) return parts[parts.length - 2];
    if (parts.length === 1) return parts[0];
    return (req.socket && req.socket.remoteAddress) || '';
  } catch (e) { return ''; }
}

function euclidean(a, b) {
  let s = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) { const d = a[i] - b[i]; s += d * d; }
  return Math.sqrt(s);
}

// רשימת תבניות הפנים השמורות — faceDescriptors (מפת דגימות) או faceDescriptor בודד ישן
function storedDescriptors(src) {
  if (!src) return [];
  const raw = src.faceDescriptors ? Object.values(src.faceDescriptors) : (src.faceDescriptor ? [src.faceDescriptor] : []);
  return raw.filter(Boolean).map(d => Object.values(d).map(Number));
}

// ─── קריאת תצורה שלא יכולה להפיל את הכניסה ───────────────────────────────
// functions.config() זורק כשה-Runtime Config אינו זמין למופע. הקריאה הזו יושבת
// בשורה הראשונה של login (הגדרות טלגרם), ולכן כשל שלה הפיל את *כל* הכניסות
// למערכת עם INTERNAL — והלקוח הציג "שגיאת חיבור לשרת" כאילו אין אינטרנט.
// הגדרות טלגרם/AI הן נלוות לאימות ואסור להן לחסום אותו: כשל = {} וממשיכים.
// 🔐 (01/01/2027) הסודות עברו ל-Secret Manager: סוד אחד RUNTIME_CONFIG = JSON של כל ה-config הישן
// (firebase functions:config:export --secret RUNTIME_CONFIG). Google סוגרת את functions.config() במרץ 2027.
// פונקציה רואה את הסוד רק אם הוגדרה דרך withCfg() — פונקציה חדשה ששולחת טלגרם / קוראת cfgVal חייבת אותו
// (בדיקה: node tools/secrets-test.js). הנפילה ל-functions.config() זמנית — להסיר לפני מרץ 2027, אחרי שאומת שהסוד עובד.
const CFG_SECRET = 'RUNTIME_CONFIG';
const withCfg = (opts = {}) => functions.runWith({ ...opts, secrets: [...(opts.secrets || []), CFG_SECRET] });
let _cfgRaw, _cfgObj = {};
function cfgSecret() {
  const raw = process.env[CFG_SECRET] || '';
  if (raw !== _cfgRaw) {
    _cfgRaw = raw; _cfgObj = {};
    // בלי e.message: שגיאת JSON.parse מצטטת חלק מהטקסט, והוא סוד
    if (raw) try { _cfgObj = JSON.parse(raw) || {}; } catch (e) { console.error('RUNTIME_CONFIG: JSON לא תקין'); }
  }
  return _cfgObj;
}
function cfgSection(name) {
  const sec = cfgSecret()[name];
  if (sec && typeof sec === 'object') return sec;
  try { return functions.config()[name] || {}; } catch (e) { console.error('functions.config() unavailable:', e && e.message); return {}; }
}
// ערך יחיד, עם נפילה למשתנה סביבה (הסוד עצמו לעולם לא בקוד)
function cfgVal(section, key, envName) {
  const v = cfgSection(section)[key];
  if (v) return String(v);
  const e = envName ? process.env[envName] : '';
  return e ? String(e) : '';
}

// הגדרות טלגרם — מ-RUNTIME_CONFIG telegram.token/chatid (לא ב-Firestore, לא בקוד לקוח)
function tgCfg() {
  return { token: cfgVal('telegram', 'token', 'TELEGRAM_TOKEN'), chatId: cfgVal('telegram', 'chatid', 'TELEGRAM_CHATID') };
}

// שולח הודעה לטלגרם. מחזיר true רק אם טלגרם אישר (ok).
// 🛑 (12/11/2026) עד היום התשובה לא נבדקה בכלל. ההודעות נשלחות כ-HTML (כמה מהן עם <b>), וטלגרם דוחה את **כל**
// ההודעה כשיש בטקסט < או & שאינם תג תקין — שם עובד/לקוח כמו "H&M", הודעה חופשית מהאפליקציה (tgSend).
// ההתראה פשוט נעלמה, בלי שום סימן. עכשיו: נדחתה בגלל הפענוח ⇒ נשלחת שוב כטקסט רגיל (התגים, אם יש,
// יופיעו כמו שהם — עדיף על הודעה שלא הגיעה); כל כישלון אחר נרשם ביומן. 4096 = אורך ההודעה המרבי בטלגרם.
async function sendTelegram(token, chatId, text) {
  const txt = String(text == null ? '' : text).slice(0, 4096);
  const post = async extra => {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: txt, ...extra })
    });
    return res.json().catch(() => ({ ok: false, error_code: res.status, description: 'HTTP ' + res.status }));
  };
  let j = await post({ parse_mode: 'HTML' });
  if (!j.ok && j.error_code === 400 && /parse entities/i.test(String(j.description || ''))) {
    console.warn('sendTelegram: HTML נדחה, נשלח כטקסט רגיל —', j.description);
    j = await post({});
  }
  if (!j.ok) console.error('sendTelegram failed:', j.error_code, j.description);
  return !!j.ok;
}

// שולח קובץ (CSV) לטלגרם כמסמך. מחזיר true רק אם Telegram אישר ok — משמש את הארכוב
// כדי לוודא שהנתונים נשמרו בהצלחה לפני שמוחקים אותם מ-Firestore.
async function sendTelegramDocument(token, chatId, filename, buffer, caption) {
  const fd = new FormData();
  fd.append('chat_id', chatId);
  if (caption) fd.append('caption', String(caption).slice(0, 1000));
  fd.append('document', new Blob([buffer], { type: 'text/csv' }), filename);
  const res = await fetch(`https://api.telegram.org/bot${token}/sendDocument`, { method: 'POST', body: fd });
  const j = await res.json().catch(() => ({}));
  return !!j.ok;
}

// ─── 🔐 מכשיר מנהל חדש ⇒ קוד חד-פעמי בטלגרם (13/11/2026, החלטת המשתמש) ───
// סיסמת המנהל / פנים / קוד החירום לבדם כבר לא מספיקים ממכשיר שהשרת לא מכיר: נשלח קוד בן 6 ספרות
// לטלגרם (הצ'אט של המנהל בלבד), והמכשיר נרשם ב-credentials.mgrDevices רק אחרי הקוד הנכון.
// מחזיר null = מותר · {needOtp:true} = הלקוח שולח שוב את אותה בקשה עם otp.
// טלגרם לא זמין ⇒ נחסם (otp-send), לא fail-open. מכשיר מוכר = UUID ב-localStorage (txops_device_uuid).
const OTP_TTL_MS = 5 * 60 * 1000, OTP_RESEND_MS = 60 * 1000, OTP_MAX_TRIES = 5;
// מפתח המכשיר ברשימה = hash של ה-UUID (המזהה עצמו לא נשמר ולא חוזר ללקוח)
const mgrDevKey = dev => crypto.createHash('sha256').update(String(dev)).digest('hex').slice(0, 32);
// שם המכשיר שהלקוח מתאר (_devLabel: "iPhone · Safari") — תצוגה בלבד, לא אמצעי זיהוי
const devLabelOf = d => String((d && d.devLabel) || '').replace(/[<>&"]/g, '').slice(0, 60);
async function mgrDeviceGate(uid, name, d, context, via) {
  const dev = String(d.deviceId || '');
  if (!dev) throw new functions.https.HttpsError('failed-precondition', 'device-unknown');
  const dk = mgrDevKey(dev);
  const ref = db.collection('credentials').doc(uid);
  const c = (await ref.get()).data() || {};
  const now = Date.now(), o = c.mgrOtp || null, ip = callerIp(context) || '?';
  if ((c.mgrDevices || {})[dk]) {
    // מכשיר מוכר — רק "נראה לאחרונה" לרשימת המכשירים בכרטיס המנהל
    await ref.set({ mgrDevices: { [dk]: { last: now, lastIp: ip } } }, { merge: true }).catch(() => {});
    return null;
  }
  const { token: tgToken, chatId: tgChatId } = tgCfg();
  if (d.otp != null && String(d.otp).trim()) {
    if (!o || o.dev !== dk || now > o.exp || (o.tries || 0) >= OTP_MAX_TRIES) throw new functions.https.HttpsError('permission-denied', 'otp-expired');
    if (hashPass(uid + ':' + String(d.otp).trim()) !== o.h) {
      await ref.set({ mgrOtp: { ...o, tries: (o.tries || 0) + 1 } }, { merge: true });
      throw new functions.https.HttpsError('permission-denied', 'otp-wrong');
    }
    const label = devLabelOf(d);
    await ref.set({ mgrDevices: { [dk]: { at: now, ip, via, label, last: now, lastIp: ip } }, mgrOtp: FieldValue.delete() }, { merge: true });
    if (tgToken && tgChatId) await sendTelegram(tgToken, tgChatId, '✅ TextileOps — מכשיר חדש אושר לכניסת מנהל\n👤 ' + name + (label ? '\n📱 ' + label : '') + '\n🔑 דרך: ' + via + '\n🌐 IP: ' + ip + '\n🕐 שעה: ' + ilTime()).catch(() => {});
    return null;
  }
  if (o && o.dev === dk && now < o.exp && now - (o.sent || 0) < OTP_RESEND_MS && (o.tries || 0) < OTP_MAX_TRIES) return { needOtp: true };
  if (!tgToken || !tgChatId) throw new functions.https.HttpsError('unavailable', 'otp-send');
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await ref.set({ mgrOtp: { h: hashPass(uid + ':' + code), dev: dk, exp: now + OTP_TTL_MS, sent: now, tries: 0 } }, { merge: true });
  const ok = await sendTelegram(tgToken, tgChatId, '🔐 TextileOps — קוד כניסה למנהל ממכשיר חדש\n\n<code>' + code + '</code>\n\n👤 ' + name + (devLabelOf(d) ? '\n📱 ' + devLabelOf(d) : '') + '\n🔑 דרך: ' + via + '\n🌐 IP: ' + ip + '\n🕐 שעה: ' + ilTime() + '\n⏱ בתוקף 5 דקות\n⚠️ אם זה לא אתה — מישהו יודע את הסיסמה (או קוד החירום)! החלף מיד.').catch(() => false);
  if (!ok) { await ref.set({ mgrOtp: FieldValue.delete() }, { merge: true }); throw new functions.https.HttpsError('unavailable', 'otp-send'); }
  return { needOtp: true };
}
// ─── 📱🔐 רישום מכשיר ראשון של עובד — באישור המנהל (14/11/2026) ───
// עד היום המכשיר הראשון שנכנס עם הסיסמה נרשם אוטומטית ⇒ מי שידע סיסמה של עובד חדש (או אחרי איפוס
// מכשיר) "תפס" את החשבון לטלפון שלו. עכשיו: הקוד נשלח לטלגרם של המנהל, המנהל מוסר אותו לעובד פנים
// מול פנים, ורק אחרי קוד נכון deviceId נשמר. אותם קבועים כמו mgrDeviceGate (5 דק', 5 ניסיונות, קוד חדש אחרי דקה).
// מחזיר null = נרשם (אפשר להמשיך להנפקת טוקן) | {needOtp, devApprove} = ממתין לקוד.
async function workerDeviceGate(w, credRef, d, context, via) {
  const dev = String(d.deviceId || '');
  const dk = mgrDevKey(dev);
  const c = (await credRef.get()).data() || {};
  if (c.deviceId) { // נרשם בינתיים (בקשה מקבילה) — ההחלטה נשארת של ההשוואה הרגילה
    if (c.deviceId === dev) return null;
    throw new functions.https.HttpsError('permission-denied', 'device');
  }
  const now = Date.now(), o = c.devOtp || null, ip = callerIp(context) || '?';
  const { token: tgToken, chatId: tgChatId } = tgCfg();
  const label = devLabelOf(d);
  if (d.otp != null && String(d.otp).trim()) {
    if (!o || o.dev !== dk || now > o.exp || (o.tries || 0) >= OTP_MAX_TRIES) throw new functions.https.HttpsError('permission-denied', 'otp-expired');
    if (hashPass(w.id + ':dev:' + String(d.otp).trim()) !== o.h) {
      await credRef.set({ devOtp: { ...o, tries: (o.tries || 0) + 1 } }, { merge: true });
      throw new functions.https.HttpsError('permission-denied', 'otp-wrong');
    }
    await credRef.set({ deviceId: dev, devOtp: FieldValue.delete() }, { merge: true });
    await db.collection('workers').doc(w.id).set({ deviceRegistered: true }, { merge: true });
    if (tgToken && tgChatId) await sendTelegram(tgToken, tgChatId, '✅ TextileOps — מכשיר עובד נרשם\n👤 ' + (w.name || '') + (label ? '\n📱 ' + label : '') + '\n🔑 דרך: ' + via + '\n🌐 IP: ' + ip + '\n🕐 ' + ilTime()).catch(() => {});
    return null;
  }
  if (o && o.dev === dk && now < o.exp && now - (o.sent || 0) < OTP_RESEND_MS && (o.tries || 0) < OTP_MAX_TRIES) return { needOtp: true, devApprove: true };
  if (!tgToken || !tgChatId) throw new functions.https.HttpsError('unavailable', 'otp-send');
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await credRef.set({ devOtp: { h: hashPass(w.id + ':dev:' + code), dev: dk, exp: now + OTP_TTL_MS, sent: now, tries: 0 } }, { merge: true });
  const ok = await sendTelegram(tgToken, tgChatId, '📱🔐 TextileOps — עובד מבקש לרשום מכשיר חדש\n\n<code>' + code + '</code>\n\n👤 ' + (w.name || '') + (label ? '\n📱 ' + label : '') + '\n🔑 דרך: ' + via + '\n🌐 IP: ' + ip + '\n🕐 ' + ilTime() + '\n\nמסור את הקוד לעובד <b>פנים מול פנים</b> (תקף 5 דק\'). לא ביקשת? אל תמסור — ובדוק מי מחזיק את הסיסמה.');
  if (!ok) { await credRef.set({ devOtp: FieldValue.delete() }, { merge: true }); throw new functions.https.HttpsError('unavailable', 'otp-send'); }
  return { needOtp: true, devApprove: true };
}

// ─── LOGIN — אימות בצד שרת + Custom Token עם role claim (שלב 2 אבטחה) ───
// קלט: {user, pass?} | {user, faceDescriptor?} | {user, registerDescriptors?} | {user, empBarcode?} | {emergencyCode} | {user, faceFailAlert, photoB64?}
// פלט הצלחה: {token, worker, needFaceRegister?} | {needFace:true, name, faceUpdateAllowed}
// קודי שגיאה (ב-message): wrong | disabled | locked | ip | device | device-unknown | face-mismatch | no-face-update | emergency-wrong
//                          | barcode-wrong | barcode-not-allowed | barcode-needs-setup
//                          | otp-wrong | otp-expired | otp-send   (+ פלט {needOtp:true} — מנהל ממכשיר חדש)
// 🔒 (12/11/2026) ניסיון הזדהות נספר **לפני** הבדיקה, בטרנזקציה. עד היום הכישלון נרשם אחרי הבדיקה ובלי
// טרנזקציה: מאות בקשות במקביל קראו כולן failCount=0, נבדקו כולן, והנעילה (5 ניסיונות) לא עצרה אף אחת.
// עכשיו כל בקשה תופסת מקום במונה לפני שהסוד נבדק ⇒ לכל היותר 5 בדיקות בחלון, גם במקביל.
// הצלחה מאפסת (failCount: 0 בסוף login); שלב ביניים שהצליח (סיסמה נכונה ⇒ needFace) מחזיר את המקום (unclaimAttempt).
// מחזיר {n: מספר הניסיון 1..5, lockMs: >0 אם הניסיון הזה נעל, prev/prevUntil: לשחזור ב-unclaimAttempt}.
// נעול ⇒ זורק 'locked' עם details.leftMs (הלקוח מציג ספירה לאחור ושומר אותה — רענון לא מבטל).
// ⏫ (14/11/2026) נעילה מתארכת: כל נעילה חוזרת ארוכה מהקודמת — LOGIN_LOCK_STEPS (1 → 5 → 15 → 60 דק').
// credentials: lockLevel (כמה נעילות ברצף), lockUntil (ms). הצלחה מאפסת הכל; יממה בלי כישלון ⇒ חוזרים לדקה.
// עד היום תמיד דקה ⇒ 5 ניחושים בדקה כל היום (~7,000 ביממה).
const LOGIN_MAX_FAILS = 5;
const LOGIN_LOCK_STEPS = [1, 5, 15, 60].map(m => m * 60 * 1000);
const LOCK_DECAY_MS = 24 * 3600 * 1000;
// כמה זמן נשאר לנעילה (0 = לא נעול). רשומה מלפני 14/11 (בלי lockUntil) — החלון הישן: steps[0] מ-lastFail
function lockLeftMs(c, now, steps) {
  if ((c.lockUntil || 0) > now) return c.lockUntil - now;
  if (!c.lockUntil && (c.failCount || 0) >= LOGIN_MAX_FAILS) return Math.max(0, steps[0] - (now - (c.lastFail || 0)));
  return 0;
}
const lockErr = ms => new functions.https.HttpsError('resource-exhausted', 'locked', { leftMs: Math.ceil(ms) });
const lockLbl = ms => ms >= 3600000 ? 'לשעה' : ms > 60000 ? 'ל-' + Math.round(ms / 60000) + ' דקות' : 'לדקה';
async function claimAttempt(credRef, steps) {
  steps = steps || LOGIN_LOCK_STEPS;
  const r = await db.runTransaction(async tx => {
    const s = await tx.get(credRef);
    const c = s.exists ? s.data() : {};
    const now = Date.now();
    const left = lockLeftMs(c, now, steps);
    if (left > 0) return { locked: left };
    let fc = c.failCount || 0;
    if (fc >= LOGIN_MAX_FAILS) fc = 0; // חלון הנעילה עבר — מתחילים לספור מחדש (בלי זה כל טעות בודדת הייתה נועלת שוב מיד)
    const prev = c.lockLevel || 0;
    const lvl = c.lastFail && now - c.lastFail > LOCK_DECAY_MS ? 0 : prev;
    fc++;
    const upd = { failCount: fc, lastFail: now };
    let lockMs = 0;
    if (fc >= LOGIN_MAX_FAILS) {
      lockMs = steps[Math.min(lvl, steps.length - 1)];
      upd.lockLevel = lvl + 1; upd.lockUntil = now + lockMs;
    } else if (lvl !== prev) upd.lockLevel = lvl;
    tx.set(credRef, upd, { merge: true });
    return { n: fc, lockMs, prev, prevUntil: c.lockUntil || 0 };
  });
  if (r.locked) throw lockErr(r.locked);
  return r;
}
// שלב ביניים שהצליח (סיסמה נכונה ⇒ needFace/OTP) — מחזיר את המקום, וגם מבטל נעילה שהניסיון הזה יצר
function unclaimAttempt(credRef, c) {
  const upd = { failCount: FieldValue.increment(-1) };
  if (c && c.lockMs) { upd.lockLevel = c.prev; upd.lockUntil = c.prevUntil; }
  return credRef.set(upd, { merge: true }).catch(() => {});
}
// תבנית פנים תקינה = 128 מספרים סופיים (face-api). אורך אחר נדחה: euclidean משווה לפי הקצר מבין השניים,
// ולכן וקטור של 64 הקטין את המרחק פי ~1.4 והסף 0.6 עבר בקלות (12/11/2026)
const FACE_DIM = 128;
const validDescriptor = a => Array.isArray(a) && a.length === FACE_DIM && a.every(x => typeof x === 'number' && Number.isFinite(x));
const validSamples = a => Array.isArray(a) && a.length > 0 && a.length <= 10 && a.every(validDescriptor);
function sanitizeWorker(w) {
  const out = { ...w };
  delete out.pass; delete out.faceDescriptor; delete out.faceDescriptors; delete out.deviceId;
  return out;
}

// ─── מצב גיבוי לבדיקת IP המפעל ───────────────────────────────
// בנפילת אינטרנט (מעבר לקו גיבוי/סים) ה-IP הציבורי משתנה, וכל עובד עם
// requireFactoryIP נחסם + מנטר ה-WiFi מציף התראות שווא. המתג משהה את הבדיקה
// לחלון קצוב במקום למחוק את factoryIP — הערך נשאר שמור וההגנה חוזרת לבד.
// החלון נמדד מול שעון השרת בלבד (ipBypassStart הוא serverTimestamp), כדי ששעון
// מכשיר סוטה לא יוכל להאריך או לקצר אותו. מחזיר מילישניות שנותרו, 0 = לא פעיל.
function ipBypassMsLeft(s) {
  const mins = Number((s || {}).ipBypassMin) || 0;
  const st = (s || {}).ipBypassStart;
  if (!mins || !st) return 0;
  const startMs = typeof st.toMillis === 'function' ? st.toMillis() : Number(st) || 0;
  if (!startMs) return 0;
  return Math.max(0, startMs + mins * 60000 - Date.now());
}
// ─── כניסה ───────────────────────────────────────────────────────────────────
// העטיפה למטה (exports.login) הופכת כל תקלה לא-צפויה להודעה שאפשר לקרוא. בלי
// זה כל חריגה שאינה HttpsError חוזרת ללקוח כ-INTERNAL עירום, והלקוח — שמזהה
// רק את מילות הקוד של השערים — הציג "שגיאת חיבור לשרת" גם כשהשרת ענה מצוין.
const loginImpl = async (data, context) => {
  const d = data || {};
  // ── ping לחימום הפונקציה (keepLoginWarm) — חוזר מיד, לפני כל לוגיקת אימות/נעילה/Firestore ──
  if (d.ping) return { pong: true };
  const { token: tgToken, chatId: tgChatId } = tgCfg();
  const tg = text => (tgToken && tgChatId) ? sendTelegram(tgToken, tgChatId, text).catch(() => {}) : Promise.resolve();

  // ── התראה על פתיחת פאנל החירום (5 לחיצות על הלוגו) ──
  // נשלחת מכאן ולא דרך tgSend: הפאנל נפתח במסך הכניסה, לפני שיש משתמש מחובר,
  // ו-tgSend דוחה קריאה לא מאומתת — ההתראה נבלעה בשקט. מוגבל להתראה אחת בדקה.
  if (d.emergencyPanel) {
    const emRef = db.collection('credentials').doc('_emergency');
    const emSnap = await emRef.get();
    const em = emSnap.exists ? emSnap.data() : {};
    if (Date.now() - (em.lastPanelAlert || 0) < 60 * 1000) return { ok: true, throttled: true };
    await emRef.set({ lastPanelAlert: Date.now() }, { merge: true });
    await tg('⚠️ TextileOps — נפתח פאנל כניסת חירום\n🕐 שעה: ' + ilTime() + '\n🌐 IP: ' + (callerIp(context) || '?') + '\nמישהו לחץ על הלוגו 5 פעמים ופתח את פאנל החירום.');
    return { ok: true };
  }

  // ── כניסת חירום ──
  if (d.emergencyCode !== undefined) {
    const cfgHash = cfgVal('app', 'emergencyhash', 'APP_EMERGENCYHASH');
    const emRef = db.collection('credentials').doc('_emergency');
    const emSnap = await emRef.get();
    const em = emSnap.exists ? emSnap.data() : {};
    const EM_STEPS = [10 * 60 * 1000]; // קוד חירום — תמיד 10 דק' (לא מתארך)
    const emLeft = lockLeftMs(em, Date.now(), EM_STEPS);
    if (emLeft > 0) throw lockErr(emLeft);
    await claimAttempt(emRef, EM_STEPS);
    if (!cfgHash || hashPass(String(d.emergencyCode)) !== cfgHash) {
      await tg('🚨 TextileOps — קוד חירום שגוי!\n🕐 שעה: ' + ilTime() + '\nמישהו הזין קוד חירום לא נכון. ייתכן ניסיון פריצה!');
      throw new functions.https.HttpsError('permission-denied', 'emergency-wrong');
    }
    await emRef.set({ failCount: 0, lockLevel: 0, lockUntil: 0 }, { merge: true });
    const mq = await db.collection('workers').where('role', '==', 'manager').limit(1).get();
    const mgr = mq.empty ? { id: 'emergency', name: 'מנהל חירום', role: 'manager' } : { id: mq.docs[0].id, ...mq.docs[0].data() };
    // 🔐 גם קוד החירום — רק ממכשיר מוכר של המנהל, או עם קוד בטלגרם
    if (!mq.empty) { const g = await mgrDeviceGate(mgr.id, mgr.name || 'מנהל', d, context, 'קוד חירום'); if (g) return g; }
    const token = await admin.auth().createCustomToken(mgr.id, { role: 'manager', sat: Date.now() });
    await tg('✅ TextileOps — כניסת חירום בוצעה\n🕐 שעה: ' + ilTime() + '\nנכנס דרך קוד חירום כמנהל.');
    return { token, worker: sanitizeWorker({ ...mgr, role: 'manager' }) };
  }

  const user = String(d.user || '').trim();
  if (!user) throw new functions.https.HttpsError('invalid-argument', 'wrong');
  const q = await db.collection('workers').where('user', '==', user).limit(1).get();
  if (q.empty) throw new functions.https.HttpsError('permission-denied', 'wrong');
  const wDoc = q.docs[0];
  const w = { id: wDoc.id, ...wDoc.data() };
  const credRef = db.collection('credentials').doc(w.id);
  const credSnap = await credRef.get();
  const creds = credSnap.exists ? credSnap.data() : {};

  // ── התראת כשל זיהוי פנים (לא מחזירה טוקן; נשלחת אחרי 3 כשלונות) ──
  // 🔒 (12/11/2026) הקריאה פתוחה בלי התחברות (מסך הכניסה) ⇒ התראה אחת לדקה לעובד, ורק לעובד שזיהוי
  // פנים דלוק אצלו. בלי זה כל מי שיודע שם משתמש הציף את הטלגרם של המנהל בתמונות (עד 9MB כל אחת).
  if (d.faceFailAlert) {
    if (!w.faceAuth) return { ok: true };
    const okSend = await db.runTransaction(async tx => {
      const c = (await tx.get(credRef)).data() || {};
      if (Date.now() - (c.lastFaceAlert || 0) < 60 * 1000) return false;
      tx.set(credRef, { lastFaceAlert: Date.now() }, { merge: true });
      return true;
    });
    if (!okSend) return { ok: true, throttled: true };
    const caption = '⚠️ TextileOps — זיהוי פנים נכשל\n👤 עובד: ' + (w.name || user) + '\n🕐 שעה: ' + ilTime() + '\nהעובד ניסה להיכנס 3 פעמים ולא זוהה.\nבדוק ואשר כניסה ידנית אם נדרש.';
    const b64 = String(d.photoB64 || '');
    if (b64 && b64.length < 9000000 && tgToken && tgChatId) {
      try {
        const fd = new FormData();
        fd.append('chat_id', tgChatId);
        fd.append('caption', caption);
        fd.append('photo', new Blob([Buffer.from(b64, 'base64')], { type: 'image/jpeg' }), 'face.jpg');
        await fetch(`https://api.telegram.org/bot${tgToken}/sendPhoto`, { method: 'POST', body: fd });
      } catch (e) { await tg(caption); }
    } else { await tg(caption); }
    return { ok: true };
  }

  // ── נעילה זמנית אחרי 5 כשלונות — מתארכת (LOGIN_LOCK_STEPS) ──
  // בדיקה מוקדמת וזולה; הספירה עצמה (והאיפוס אחרי שהחלון עבר) — ב-claimAttempt, בטרנזקציה
  { const left = lockLeftMs(creds, Date.now(), LOGIN_LOCK_STEPS); if (left > 0) throw lockErr(left); }
  // כישלון הזדהות: הניסיון כבר נספר ב-claimAttempt. בניסיון החמישי (= נעילה) — התראה אחת למנהל
  // details: n (n/5 במסך), lockMs (>0 ⇒ הניסיון הזה נעל — הלקוח מציג ספירה לאחור)
  const failAuth = async (c, code) => {
    if (c.lockMs) await tg('🔒 TextileOps — חשבון ננעל ' + lockLbl(c.lockMs) + ' אחרי ' + LOGIN_MAX_FAILS + ' ניסיונות כניסה כושלים' + (c.prev ? ' (נעילה ' + (c.prev + 1) + ' ברצף)' : '') + '\n👤 עובד: ' + (w.name || user) + '\n🌐 IP: ' + (callerIp(context) || '?') + '\n🕐 שעה: ' + ilTime());
    throw new functions.https.HttpsError('permission-denied', code, { n: c.n, lockMs: c.lockMs || 0 });
  };
  if (w.disabled) throw new functions.https.HttpsError('permission-denied', 'disabled');

  // ── בדיקת רשת המפעל (IP בצד שרת — לא ניתן לעקיפה מהלקוח) ──
  if (w.requireFactoryIP) {
    const tgSet = await db.collection('appSettings').doc('telegramSettings').get();
    const tgData = (tgSet.exists && tgSet.data()) || {};
    const factoryIP = tgData.factoryIP || '';
    const ip = callerIp(context);
    if (factoryIP && ip && ip !== factoryIP && !ipBypassMsLeft(tgData)) {
      await tg('⛔ TextileOps — ניסיון כניסה מחוץ למפעל\n👤 עובד: ' + w.name + '\n🌐 IP: ' + ip + '\n🕐 שעה: ' + ilTime() + '\nהעובד ניסה להיכנס מרשת שאינה רשת המפעל.');
      throw new functions.https.HttpsError('permission-denied', 'ip');
    }
  }

  // ── חלון גישה מוקצב (ימים בשבוע + שעות) — פר-עובד, מנהל פטור ──
  // days: מערך 0-6 (0=ראשון ... 6=שבת, כמו getDay). fail-open אם התצורה חסרה
  // כדי למנוע נעילה בטעות — חסימה מלאה נעשית דרך disabled.
  {
    const aw = w.accessWindow;
    if (w.role !== 'manager' && aw && aw.enabled
        && Array.isArray(aw.days) && aw.days.length && aw.from && aw.to) {
      const ilNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jerusalem' }));
      const day = ilNow.getDay();
      const mins = ilNow.getHours() * 60 + ilNow.getMinutes();
      const toMin = s => { const [h, m] = String(s).split(':').map(Number); return (h || 0) * 60 + (m || 0); };
      const dayOk = aw.days.map(Number).includes(day);
      const timeOk = mins >= toMin(aw.from) && mins <= toMin(aw.to);
      if (!dayOk || !timeOk) {
        await tg('⛔ TextileOps — כניסה מחוץ לחלון הזמן המותר\n👤 עובד: ' + w.name + '\n🕐 שעה: ' + ilTime() + '\nהעובד ניסה להיכנס מחוץ לימים/שעות שהוגדרו לו.');
        throw new functions.https.HttpsError('permission-denied', 'time-window');
      }
    }
  }

  // תבניות פנים: קודם credentials, אחרת שדות ישנים בworkers (טרום-מיגרציה)
  const faceSrc = storedDescriptors(creds).length ? creds : w;
  const hasFace = !!w.faceAuth && storedDescriptors(faceSrc).length > 0;
  let needFaceRegister = false;
  let lastClaim = null; // הניסיון שנספר (לשחזור ב-unclaimAttempt בשער המנהל)


  let pkUsed = null;    // 🔐 כניסה ב-Passkey שאומתה — המונה והאתגר נסגרים רק כשהטוקן יוצא (OTP שולח שוב את אותה בקשה)

  if (d.pkStart) {
    // ── 🔐 Passkey שלב 1: אתגר חדש לטלפון (16/12/2026). המנהל כיבה / הרישום אופס ⇒ pk-none (הלקוח חוזר לסיסמה) ──
    if (!creds.pkOk || !Object.keys(pkList(creds)).length) throw new functions.https.HttpsError('failed-precondition', 'pk-none');
    const opts = await pkAuthOptions(creds);
    await credRef.set({ pkChal: { c: opts.challenge, at: Date.now() } }, { merge: true });
    return { pkOptions: opts };
  } else if (d.pkAssert && typeof d.pkAssert === 'object') {
    // ── 🔐 Passkey שלב 2: הטלפון אימת (טביעה / פנים / קוד הטלפון) — מחליף סיסמה וזיהוי פנים ──
    if (!creds.pkOk) throw new functions.https.HttpsError('failed-precondition', 'pk-none');
    const n = lastClaim = await claimAttempt(credRef);
    try { pkUsed = await pkAuthVerify(d.pkAssert, creds.pkChal, creds); }
    catch (e) {
      if (e.message === 'pk-expired') { await unclaimAttempt(credRef, n); throw new functions.https.HttpsError('failed-precondition', 'pk-expired'); }
      await failAuth(n, 'pk-wrong');
    }
  } else if (Array.isArray(d.faceDescriptor) && d.faceDescriptor.length >= 64) {
    // ── אימות פנים בצד שרת ──
    if (!hasFace) throw new functions.https.HttpsError('failed-precondition', 'wrong');
    const n = lastClaim = await claimAttempt(credRef);
    // 🔒 רק וקטור מלא (128) מול תבניות באותו אורך — ראה validDescriptor
    const live = d.faceDescriptor.map(Number);
    const stored = storedDescriptors(faceSrc).filter(s => s.length === FACE_DIM);
    const dist = validDescriptor(live) && stored.length ? Math.min(...stored.map(s => euclidean(live, s))) : NaN;
    if (!(dist < 0.6)) await failAuth(n, 'face-mismatch');
  } else if (Array.isArray(d.registerDescriptors) && d.registerDescriptors.length) {
    // ── רישום פנים מחדש בכניסה — רק אם המנהל אישר מראש ──
    if (!w.faceUpdateAllowed) throw new functions.https.HttpsError('permission-denied', 'no-face-update');
    if (!validSamples(d.registerDescriptors)) throw new functions.https.HttpsError('invalid-argument', 'wrong');
    // 🔒 אישור המנהל לבדו אינו הזדהות: בלי סיסמה, כל מי שידע את שם המשתמש של עובד מאושר
    // היה רושם את פניו שלו ונכנס בשמו (נסגר 25/09/2026). אותה בדיקה כמו במסלול הסיסמה למטה.
    const n = lastClaim = await claimAttempt(credRef);
    const rp = String(d.pass || '');
    const rStored = creds.pass !== undefined ? creds.pass : (w.pass || '');
    const rChk = passOk(rStored, rp);
    if (!rChk.ok) await failAuth(n, 'wrong');
    if (rChk.up) await credRef.set({ pass: hashPassS(rp) }, { merge: true });
    // 📱🔐 מכשיר עוד לא רשום ⇒ קוד מהמנהל *לפני* שמירת הפנים: השמירה מכבה faceUpdateAllowed, והבקשה
    // החוזרת עם הקוד (אותו payload) הייתה נדחית ב-no-face-update
    if (w.deviceBinding && w.role !== 'manager' && !creds.deviceId) {
      const g = await workerDeviceGate(w, credRef, d, context, 'רישום פנים');
      if (g) { await unclaimAttempt(credRef, n); return g; }
    }
    await credRef.set({ faceDescriptors: Object.fromEntries(d.registerDescriptors.map((s, i) => [i, s.map(Number)])), faceDescriptor: FieldValue.delete() }, { merge: true });
    await wDoc.ref.set({ faceUpdateAllowed: false, faceRegistered: true, faceDescriptor: FieldValue.delete(), faceDescriptors: FieldValue.delete() }, { merge: true });
  } else if (d.empBarcode != null) {
    // ── כניסה בסריקת ברקוד העובד (EMP:{id}) — מסלול חלופי לעובד בלי זיהוי פנים ──
    // הברקוד מודבק בתחנה וגלוי לכולם, ולכן הוא *לא* סוד: הוא רק אומר "מי אני".
    // הזיהוי האמיתי = נעילת מכשיר. לכן המסלול פתוח רק לעובד עם deviceBinding
    // ומכשיר שכבר נרשם — ובמכוון בלי רישום-מכשיר-אוטומטי (בניגוד לסיסמה למטה),
    // אחרת הראשון שיסרוק מדבקה של חבר היה כובל את הטלפון שלו לחשבון הזר.
    if (w.faceAuth && hasFace) {
      // למי שמוגדר זיהוי פנים — הפנים נשארות חובה, אין עקיפה בברקוד
      return { needFace: true, name: w.name, faceUpdateAllowed: !!w.faceUpdateAllowed, faceLive: !!w.faceLive };
    }
    if (!w.deviceBinding || w.role === 'manager') {
      throw new functions.https.HttpsError('failed-precondition', 'barcode-not-allowed');
    }
    const bdev = String(d.deviceId || '');
    if (!bdev) throw new functions.https.HttpsError('failed-precondition', 'device-unknown');
    if (!creds.deviceId) {
      // כניסה ראשונה חייבת להיות בסיסמה — שם המכשיר נרשם תחת אימות אמיתי
      throw new functions.https.HttpsError('failed-precondition', 'barcode-needs-setup');
    }
    if (creds.deviceId !== bdev) {
      await tg('⛔ TextileOps — סריקת ברקוד עובד ממכשיר לא מורשה\n👤 עובד: ' + w.name + '\n🕐 שעה: ' + ilTime());
      throw new functions.https.HttpsError('permission-denied', 'device');
    }
    // הברקוד חייב להתאים בדיוק לעובד שהוזן/נשמר בשם המשתמש
    const n = lastClaim = await claimAttempt(credRef);
    if (String(d.empBarcode).trim() !== 'EMP:' + w.id) await failAuth(n, 'barcode-wrong');
  } else if (d.pass != null && String(d.pass).length) {
    // != null: ה-SDK של callable מעביר undefined כ-null — null אינו סיסמה (רהאם 10/11/2026)
    // ── אימות סיסמה ──
    const stored = creds.pass !== undefined ? creds.pass : (w.pass || '');
    const p = String(d.pass);
    const n = lastClaim = await claimAttempt(credRef);
    const chk = passOk(stored, p);
    if (!chk.ok) await failAuth(n, 'wrong');
    // סיסמה בפורמט ישן (SHA-256 בלי salt / טקסט רגיל) — שדרוג ל-scrypt עם salt
    if (chk.up) await credRef.set({ pass: hashPassS(p) }, { merge: true });
    // עובד עם פנים רשומות — סיסמה לבדה לא מספיקה, נדרש זיהוי פנים
    // (הסיסמה נכונה ⇒ הניסיון שנספר מוחזר; שלב הפנים ייספר בנפרד)
    if (w.faceAuth && hasFace) { await unclaimAttempt(credRef, n); return { needFace: true, name: w.name, faceUpdateAllowed: !!w.faceUpdateAllowed, faceLive: !!w.faceLive }; }
    if (w.faceAuth && !hasFace) needFaceRegister = true;
  } else {
    // אין סיסמה — אם יש זיהוי פנים רשום, הלקוח יפתח מצלמה
    if (hasFace) return { needFace: true, name: w.name, faceUpdateAllowed: !!w.faceUpdateAllowed, faceLive: !!w.faceLive };
    throw new functions.https.HttpsError('invalid-argument', 'missing-pass');
  }

  // ── נעילת מכשיר (בצד שרת) ──
  if (w.deviceBinding && w.role !== 'manager') {
    const dev = String(d.deviceId || '');
    if (!dev) throw new functions.https.HttpsError('failed-precondition', 'device-unknown');
    if (!creds.deviceId) {
      // (מסלול רישום הפנים כבר עבר את השער למעלה — workerDeviceGate קורא מחדש ורואה שנרשם ⇒ null)
      // 📱🔐 מכשיר ראשון ⇒ קוד מהמנהל (workerDeviceGate). ממתין ⇒ הניסיון שנספר מוחזר (הסיסמה הייתה נכונה)
      const g = await workerDeviceGate(w, credRef, d, context, pkUsed ? 'טביעת אצבע' : Array.isArray(d.registerDescriptors) ? 'רישום פנים' : Array.isArray(d.faceDescriptor) ? 'זיהוי פנים' : 'סיסמה');
      if (g) { await unclaimAttempt(credRef, lastClaim); return g; }
    } else if (creds.deviceId !== dev) {
      await tg('⛔ TextileOps — ניסיון כניסה ממכשיר לא מורשה\n👤 עובד: ' + w.name + '\n🕐 שעה: ' + ilTime());
      throw new functions.https.HttpsError('permission-denied', 'device');
    }
  }

  // ── 🔐 מנהל ממכשיר לא מוכר — קוד חד-פעמי בטלגרם (mgrDeviceGate) ──
  if ((w.role || 'worker') === 'manager') {
    const g = await mgrDeviceGate(w.id, w.name || user, d, context, pkUsed ? 'טביעת אצבע' : Array.isArray(d.faceDescriptor) ? 'זיהוי פנים' : 'סיסמה');
    if (g) { await unclaimAttempt(credRef, lastClaim); return g; }
  }

  await credRef.set({ failCount: 0, lockLevel: 0, lockUntil: 0,
    ...(pkUsed ? { pkChal: FieldValue.delete(), passkeys: { [pkUsed.id]: { c: pkUsed.newCounter, last: Date.now() } } } : {}) }, { merge: true });
  const role = w.role || 'worker';
  const token = await admin.auth().createCustomToken(w.id, { role, sat: Date.now() });
  return { token, worker: sanitizeWorker(w), needFaceRegister };
};
exports.login = withCfg().https.onCall(async (data, context) => {
  try {
    return await loginImpl(data, context);
  } catch (e) {
    if (e instanceof functions.https.HttpsError) throw e;
    console.error('login failed:', e);
    // 'srv:' מסמן ללקוח שזו תקלת שרת אמיתית (לא רשת) — ושאפשר להציג את הסיבה
    throw new functions.https.HttpsError('internal', 'srv:' + ((e && e.message) || String(e)).slice(0, 300));
  }
});

// ─── שחזור session אחרי טעינה מחדש ───────────────────────────────────────────
// הדפדפן ו-iOS הורגים את הטאב ברקע, ו-S.user חי בזיכרון בלבד ⇒ כל טעינה מחדש
// החזירה את העובדת למסך כניסה (נמדד: עד 5 פתיחות ביום לאותו עובד). ה-session של
// Firebase דווקא שורד את הטעינה (IndexedDB); מה שחסר היה שמישהו יאמת שהעובדת
// עדיין *רשאית* להיכנס עכשיו, מהמקום הזה — ורק אז יכניס אותה.
//
// הקלט אינו מכיל שום פרט הזדהות ⇒ אין מה לנחש כאן. מה ש*לא* נבדק מחדש: סיסמה,
// פנים, ברקוד — העובדת כבר עברה אחד מהם כדי לייצר את ה-session. מה ש*כן* נבדק
// מחדש: כל מה שיכול היה להשתנות מאז, ובדיוק בסדר של exports.login.
//
// מנפיק טוקן חדש במקום להישען על הישן: התפקיד נלקח מכרטיס העובד בכל שחזור
// (מנהל שהוריד אחראית לעובדת מתעדכן כבר בשחזור הבא), ואין תלות בשאלה אם ה-claim
// שרד את רענון הטוקן בדפדפן.
exports.resumeSession = withCfg().https.onCall(async (data, context) => {
  const d = data || {};
  const { token: tgToken, chatId: tgChatId } = tgCfg();
  const tg = text => (tgToken && tgChatId) ? sendTelegram(tgToken, tgChatId, text).catch(() => {}) : Promise.resolve();

  // ── שער 0: יש בכלל session? ──
  if (!context.auth || !context.auth.uid) throw new functions.https.HttpsError('unauthenticated', 'no-session');
  const uid = String(context.auth.uid);
  const claims = context.auth.token || {};

  const wSnap = await db.collection('workers').doc(uid).get();
  // העובד נמחק מאז — ה-session מצביע לכלום
  if (!wSnap.exists) throw new functions.https.HttpsError('permission-denied', 'no-session');
  const w = { id: wSnap.id, ...wSnap.data() };

  // ── שער 1: גיל ה-session ──
  // אין כאן הגדרה חדשה. accessWindow שבכרטיס העובד (שער 4) הוא הכלל הראשי, ולכן
  // מי שיש לו חלון שעות ממילא מוגבל לפיו — ושינוי שעות בכרטיס משפיע מיד, בלי קוד.
  // תקרת 12 השעות היא רשת ביטחון *רק* למי שאין לו חלון (וגם למנהל, שפטור משער 4).
  //
  // sat = רגע ההזדהות המקורי, נחתם בשרת בהנפקת הטוקן ב-login ומועבר הלאה בכל
  // שחזור. אי אפשר לסמוך כאן על auth_time: השחזור מנפיק טוקן חדש, ולכן auth_time
  // מתאפס בכל שחזור והתקרה לא הייתה נאכפת אף פעם. הנפילה חזרה ל-auth_time היא
  // בשביל session שנוצר לפני הפריסה הזאת ואין לו עדיין sat.
  const aw = w.accessWindow;
  const hasWindow = w.role !== 'manager' && aw && aw.enabled
    && Array.isArray(aw.days) && aw.days.length && aw.from && aw.to;
  const sat = Number(claims.sat) || (Number(claims.auth_time) || 0) * 1000;
  if (!hasWindow) {
    if (!sat || Date.now() - sat > 12 * 60 * 60 * 1000) {
      throw new functions.https.HttpsError('permission-denied', 'session-expired');
    }
  }

  // ── שער 1.5: הסיסמה/המכשיר אופסו אחרי הכניסה הזאת (26/12/2026) ──
  const cs0 = await db.collection('credentials').doc(uid).get();
  if (sat < ((cs0.exists && cs0.data().sessAfter) || 0)) throw new functions.https.HttpsError('permission-denied', 'no-session');

  // ── שער 2: השעיה ──
  if (w.disabled) throw new functions.https.HttpsError('permission-denied', 'disabled');

  // ── שער 2.5: זיהוי פנים דלוק ועדיין אין תבנית (12/11/2026) ──
  // login מנפיק טוקן אחרי הסיסמה ורק אז הלקוח פותח את מסך רישום הפנים (needFaceRegister). מי שרענן את
  // הדף במסך הזה שוחזר לכאן ונכנס בלי פנים. בלי תבנית אין שחזור — כניסה מלאה, שמחייבת את הרישום.
  if (w.faceAuth && w.role !== 'manager') {
    const fc = await db.collection('credentials').doc(w.id).get();
    if (!storedDescriptors(fc.exists ? fc.data() : null).length && !storedDescriptors(w).length) {
      throw new functions.https.HttpsError('permission-denied', 'no-session');
    }
  }

  // ── שער 3: רשת המפעל ──
  if (w.requireFactoryIP) {
    const tgSet = await db.collection('appSettings').doc('telegramSettings').get();
    const tgData = (tgSet.exists && tgSet.data()) || {};
    const factoryIP = tgData.factoryIP || '';
    const ip = callerIp(context);
    if (factoryIP && ip && ip !== factoryIP && !ipBypassMsLeft(tgData)) {
      await tg('⛔ TextileOps — שחזור session מחוץ למפעל\n👤 עובד: ' + w.name + '\n🌐 IP: ' + ip + '\n🕐 שעה: ' + ilTime() + '\nהאפליקציה נטענה מחדש מרשת שאינה רשת המפעל. הגישה נדחתה.');
      throw new functions.https.HttpsError('permission-denied', 'ip');
    }
  }

  // ── שער 4: חלון ימים/שעות — מנהל פטור, fail-open כשהתצורה חסרה ──
  if (hasWindow) {
    const ilNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jerusalem' }));
    const day = ilNow.getDay();
    const mins = ilNow.getHours() * 60 + ilNow.getMinutes();
    const toMin = s => { const [h, m] = String(s).split(':').map(Number); return (h || 0) * 60 + (m || 0); };
    const dayOk = aw.days.map(Number).includes(day);
    const timeOk = mins >= toMin(aw.from) && mins <= toMin(aw.to);
    if (!dayOk || !timeOk) {
      await tg('⛔ TextileOps — שחזור session מחוץ לחלון הזמן\n👤 עובד: ' + w.name + '\n🕐 שעה: ' + ilTime() + '\nהאפליקציה נטענה מחדש מחוץ לימים/שעות שהוגדרו לו.');
      throw new functions.https.HttpsError('permission-denied', 'time-window');
    }
  }

  // ── שער 5: נעילת מכשיר ──
  // בניגוד ל-login, כאן *אין* רישום מכשיר אוטומטי. מכשיר שהמנהל אִפס חייב לעבור
  // כניסה מלאה, שבה הרישום נעשה תחת אימות אמיתי — אחרת שחזור היה מקבע מכשיר
  // בלי שאף אחד הזדהה.
  if (w.deviceBinding && w.role !== 'manager') {
    const credSnap = await db.collection('credentials').doc(w.id).get();
    const creds = credSnap.exists ? credSnap.data() : {};
    const dev = String(d.deviceId || '');
    if (!dev) throw new functions.https.HttpsError('failed-precondition', 'device-unknown');
    if (!creds.deviceId) throw new functions.https.HttpsError('permission-denied', 'device');
    if (creds.deviceId !== dev) {
      await tg('⛔ TextileOps — שחזור session ממכשיר לא מורשה\n👤 עובד: ' + w.name + '\n🕐 שעה: ' + ilTime());
      throw new functions.https.HttpsError('permission-denied', 'device');
    }
  }

  const role = w.role || 'worker';
  const token = await admin.auth().createCustomToken(w.id, { role, sat });
  return { token, worker: sanitizeWorker(w) };
});

// 🔐 (26/12/2026) ניתוק חיבור קיים אחרי שינוי סיסמה / איפוס מכשיר. שני חלקים, ושניהם נחוצים:
// revokeRefreshTokens עוצר את הרענון (הטוקן הנוכחי תקף עד שעה), ו-credentials.sessAfter חוסם את resumeSession —
// בלעדיו פורץ מחובר קרא ל-resumeSession בתוך השעה וקיבל טוקן חדש. מי שביצע את הפעולה על עצמו (מנהל) מקבל
// טוקן חדש בתשובה (הלקוח נכנס איתו), אחרת ביטול של טלפון ישן היה מנתק גם את המחשב שהוא יושב מולו.
async function revokeSessions(uid, context, keep) {
  const now = Date.now();
  await db.collection('credentials').doc(uid).set({ sessAfter: now }, { merge: true });
  try { await admin.auth().revokeRefreshTokens(uid); } catch (e) { if (e.code !== 'auth/user-not-found') console.error('revokeSessions:', uid, e.code || e.message); }
  if (!keep || !context.auth || context.auth.uid !== uid) return {};
  return { token: await admin.auth().createCustomToken(uid, { role: callerRole(context), sat: now }) };
}

// ─── ניהול סודות כניסה — סיסמה/מכשיר/פנים (credentials חסומה לגמרי ללקוח) ───
exports.updateCredentials = functions.https.onCall(async (data, context) => {
  const role = callerRole(context);
  if (!role) throw new functions.https.HttpsError('unauthenticated', 'יש להתחבר תחילה');
  const d = data || {};
  const targetId = String(d.targetId || '');
  if (!targetId || targetId === '_emergency') throw new functions.https.HttpsError('invalid-argument', 'עובד לא תקין');
  if (d.action === 'setPassword') {
    if (role !== 'manager') throw new functions.https.HttpsError('permission-denied', 'מנהל בלבד');
    const p = String(d.newPass || '').trim();
    if (!p) throw new functions.https.HttpsError('invalid-argument', 'סיסמה ריקה');
    await db.collection('credentials').doc(targetId).set({ pass: hashPassS(p) }, { merge: true });
    return { ok: true, ...(await revokeSessions(targetId, context, true)) };
  }
  if (d.action === 'resetDevice') {
    if (role !== 'manager') throw new functions.https.HttpsError('permission-denied', 'מנהל בלבד');
    await db.collection('credentials').doc(targetId).set({ deviceId: FieldValue.delete() }, { merge: true });
    await db.collection('workers').doc(targetId).set({ deviceRegistered: false }, { merge: true });
    return { ok: true, ...(await revokeSessions(targetId, context, true)) };
  }
  if (d.action === 'listMgrDevices') {
    // 📱 רשימת המכשירים המאושרים של מנהל (credentials חסום ללקוח — רק דרך כאן, בלי ה-UUID עצמו)
    if (role !== 'manager') throw new functions.https.HttpsError('permission-denied', 'מנהל בלבד');
    const c = (await db.collection('credentials').doc(targetId).get()).data() || {};
    const cur = d.deviceId ? mgrDevKey(d.deviceId) : '';
    const list = Object.entries(c.mgrDevices || {}).map(([k, v]) => ({ k, label: v.label || '', at: v.at || 0, ip: v.ip || '', via: v.via || '', last: v.last || v.at || 0, lastIp: v.lastIp || v.ip || '', cur: k === cur }))
      .sort((a, b) => b.last - a.last);
    return { ok: true, list };
  }
  if (d.action === 'removeMgrDevice') {
    // 🗑 ביטול מכשיר אחד — בכניסה הבאה ממנו יידרש שוב קוד בטלגרם
    if (role !== 'manager') throw new functions.https.HttpsError('permission-denied', 'מנהל בלבד');
    const k = String(d.devKey || '');
    if (!/^[0-9a-f]{32}$/.test(k)) throw new functions.https.HttpsError('invalid-argument', 'מכשיר לא תקין');
    await db.collection('credentials').doc(targetId).set({ mgrDevices: { [k]: FieldValue.delete() } }, { merge: true });
    return { ok: true, ...(await revokeSessions(targetId, context, true)) };
  }
  if (d.action === 'resetMgrDevices') {
    // 🔐 ניתוק כל המכשירים המוכרים של המנהל — בכניסה הבאה מכל מכשיר יידרש קוד בטלגרם
    if (role !== 'manager') throw new functions.https.HttpsError('permission-denied', 'מנהל בלבד');
    await db.collection('credentials').doc(targetId).set({ mgrDevices: FieldValue.delete(), mgrOtp: FieldValue.delete() }, { merge: true });
    return { ok: true, ...(await revokeSessions(targetId, context, true)) };
  }
  // ── 🔐 Passkey (16/12/2026): מנהל מדליק/מכבה לעובד (pkSet) או מאפס את הטלפונים הרשומים (pkReset).
  // ההיתר נשמר ב-credentials.pkOk (חסום ללקוח) — workers.pkOk/pkN רק מראה לתצוגה.
  if (d.action === 'pkSet' || d.action === 'pkReset') {
    if (role !== 'manager') throw new functions.https.HttpsError('permission-denied', 'מנהל בלבד');
    const on = d.action === 'pkSet' ? !!d.on : true;
    const wipe = d.action === 'pkReset' || !on;
    await db.collection('credentials').doc(targetId).set({
      ...(d.action === 'pkSet' ? { pkOk: on } : {}),
      ...(wipe ? { passkeys: FieldValue.delete(), pkChal: FieldValue.delete(), pkRegChal: FieldValue.delete() } : {}),
    }, { merge: true });
    await db.collection('workers').doc(targetId).set({ ...(d.action === 'pkSet' ? { pkOk: on } : {}), ...(wipe ? { pkN: 0 } : {}) }, { merge: true });
    return { ok: true };
  }
  // 🔐 רישום הטלפון — רק העובד עצמו (מחובר), רק כשהמנהל הדליק
  if (d.action === 'pkRegOptions' || d.action === 'pkRegVerify') {
    if (context.auth.uid !== targetId) throw new functions.https.HttpsError('permission-denied', 'אין הרשאה');
    const cr = db.collection('credentials').doc(targetId);
    const [wS, cS] = await Promise.all([db.collection('workers').doc(targetId).get(), cr.get()]);
    const tw = wS.exists ? wS.data() : null, tc = cS.exists ? cS.data() : {};
    if (!tw || tw.disabled || !tc.pkOk) throw new functions.https.HttpsError('failed-precondition', 'pk-none');
    if (d.action === 'pkRegOptions') {
      const options = await pkRegOptions({ ...tw, id: targetId }, tc);
      await cr.set({ pkRegChal: { c: options.challenge, at: Date.now() } }, { merge: true });
      return { ok: true, options };
    }
    let rec;
    try { rec = await pkRegVerify(d.resp, tc.pkRegChal); }
    catch (e) { throw new functions.https.HttpsError('failed-precondition', e.message === 'pk-expired' ? 'pk-expired' : 'pk-wrong'); }
    const all = pkAdd(tc, rec, d.devLabel);
    await cr.update({ passkeys: all, pkRegChal: FieldValue.delete() }); // update = החלפה מלאה של המפה (הרביעי מוציא את הוותיק)
    await db.collection('workers').doc(targetId).set({ pkN: Object.keys(all).length }, { merge: true });
    return { ok: true, id: rec.id };
  }
  // 🗑 (01/01/2027) מחיקת עובד לסל המחזור / שחזור — worker-trash.js
  if (d.action === 'trashWorker' || d.action === 'restoreWorker') {
    if (role !== 'manager') throw new functions.https.HttpsError('permission-denied', 'מנהל בלבד');
    if (!/^[\w-]{1,128}$/.test(targetId)) throw new functions.https.HttpsError('invalid-argument', 'עובד לא תקין');
    try {
      if (d.action === 'restoreWorker') return { ok: true, name: await workerTrash.restore(targetId) };
      const uid = context.auth.uid, me = await db.collection('workers').doc(uid).get();
      await workerTrash.trash(targetId, { uid, name: (me.exists && me.data().name) || '' });
      return { ok: true };
    } catch (e) {
      if (e.trash) throw new functions.https.HttpsError('failed-precondition', 'trash-' + e.trash);
      throw e;
    }
  }
  if (d.action === 'registerFace') {
    if (role !== 'manager' && context.auth.uid !== targetId) throw new functions.https.HttpsError('permission-denied', 'אין הרשאה');
    const samples = d.descriptors;
    if (!validSamples(samples)) throw new functions.https.HttpsError('invalid-argument', 'דגימות חסרות');
    // 🔒 (12/11/2026) עובד רושם לעצמו פנים רק ב: (א) רישום ראשון — זיהוי פנים דלוק ואין עדיין תבנית
    // (needFaceRegister אחרי כניסה בסיסמה), או (ב) המנהל אישר עדכון (faceUpdateAllowed). עד היום כל מחובר
    // החליף לעצמו את התבנית מתי שרצה — למשל לפנים של חברה, שתחתים במקומו.
    if (role !== 'manager') {
      const [wS, cS] = await Promise.all([db.collection('workers').doc(targetId).get(), db.collection('credentials').doc(targetId).get()]);
      const tw = wS.exists ? wS.data() : null, tc = cS.exists ? cS.data() : {};
      if (!tw) throw new functions.https.HttpsError('permission-denied', 'אין הרשאה');
      const has = storedDescriptors(tc).length > 0 || storedDescriptors(tw).length > 0;
      if (!tw.faceUpdateAllowed && !(tw.faceAuth && !has)) throw new functions.https.HttpsError('permission-denied', 'no-face-update');
    }
    await db.collection('credentials').doc(targetId).set({ faceDescriptors: Object.fromEntries(samples.map((s, i) => [i, s.map(Number)])), faceDescriptor: FieldValue.delete() }, { merge: true });
    await db.collection('workers').doc(targetId).set({ faceRegistered: true, faceUpdateAllowed: false, faceDescriptor: FieldValue.delete(), faceDescriptors: FieldValue.delete() }, { merge: true });
    return { ok: true };
  }
  throw new functions.https.HttpsError('invalid-argument', 'פעולה לא מוכרת');
});

// ─── תמחור: שעה עמוסה + תקורה בצד שרת (שיקוף loadedHourBreakdown/overheadBreakdown מהלקוח) ───
// נדרש כאן כי workerRates ב-adminSettings שאחראי לא רשאי לקרוא — השרת מחזיר דקות בלבד.
function loadedRateServer(costs, nWorkers, wid) {
  const daily = (costs.workerRates || {})[wid] || 0;
  if (!daily) return 0;
  const wdy = costs.workDaysYear || 250;
  const base = daily / 8;
  const transport = ((costs.workerTransport || {})[wid] || 0) / 8;
  const sev = daily * ((costs.severancePct != null ? costs.severancePct : 8.33) / 100) / 8;
  const hol = daily * ((costs.holidayDays != null ? costs.holidayDays : 4) / wdy) / 8;
  const gifts = (costs.giftsAnnual || 0) / wdy / 8;
  const trip = (costs.tripAnnual || 0) / (nWorkers || 1) / wdy / 8;
  const ins = ((costs.workerInsurance || {})[wid] || 0) / wdy / 8;
  return base + transport + sev + hol + gifts + trip + ins;
}
function overheadPerHourServer(costs, nWorkers) {
  const fixedMonthly = (costs.fixedDaily || 0) * (costs.workDaysMonth || 22) + (costs.fixedMonthly || 0) + (costs.fixedAnnual || 0) / 12;
  // ⚠️ חלון החודשים הוא הגדרה של המשתמש (בורר "חודשים לממוצע" במסך העלויות). עד 11/08/2026
  // היה כאן 3 קשיח בעוד הלקוח כיבד את ההגדרה, ולכן פאנל התמחור הראה תקורה אחת והצפי של
  // העובדות חושב מאחרת: 4.10 מול 3.52 ₪/שעה = פער 3.6% בכל צפי במערכת.
  // חייב להישאר זהה ל-overheadPerHour בלקוח (index.html) — אותה נוסחה, אותו clamp.
  const win = Math.max(1, Math.min(3, parseInt(costs.overheadMonthsWindow) || 3));
  const months = (costs.costMonths || []).slice().sort((a, b) => String(b.month).localeCompare(String(a.month))).slice(0, win);
  const varAvg = months.length ? months.reduce((s, m) => s + (m.variableTotal || 0), 0) / months.length : 0;
  const varEst = varAvg * (1 + ((costs.overheadBufferPct != null ? costs.overheadBufferPct : 10) / 100));
  const hours = (nWorkers || 0) * (costs.workDaysMonth || 22) * 8;
  return hours ? (fixedMonthly + varEst) / hours : 0;
}

// צפי זמן למשימה — לפי תקציב ₪ של השלבים (מתמחור המוצר) ÷ עלות שעת העובד הספציפי.
// קלט: {cust, prod, workerId, qty, stepNames[]} — פלט: {ok, perStep:{שם:דקות}, totalMin}
exports.calcTaskExpected = functions.https.onCall(async (data, context) => {
  const role = callerRole(context);
  // מחזיר דקות בלבד (לא שכר) — בטוח לכל תפקיד מחובר: עובד/עוזר/אחראי/מנהל רואים צפי לסריקה שלהם
  if (!role) throw new functions.https.HttpsError('unauthenticated', 'יש להתחבר תחילה');
  const d = data || {};
  const cust = String(d.cust || ''), prod = String(d.prod || ''), workerId = String(d.workerId || '');
  const qty = Math.max(0, parseInt(d.qty) || 0);
  const stepNames = Array.isArray(d.stepNames) ? d.stepNames.map(String).slice(0, 60) : [];
  if (!cust || !prod || !workerId || !qty || !stepNames.length) return { ok: false, reason: 'missing' };
  const pq = await db.collection('products').where('cust', '==', cust).where('prod', '==', prod).get();
  if (pq.empty) return { ok: false, reason: 'no-product' };
  // כמו findProd בלקוח: בכפילות (מוצר ישן+חדש עם אותו cust/prod) בחר את הרשומה העדכנית ביותר
  // (createdAt מקסימלי, fallback למספר ב-id) — אחרת הצפי מחושב מרשומה ישנה עם שלבים/תמחור שונים ולא מופיע
  let p = null, mx = -1, pId = null;
  for (const doc of pq.docs) {
    const x = doc.data();
    const c = +x.createdAt || parseInt(String(x.id || doc.id).replace(/\D/g, '')) || 0;
    if (c > mx) { mx = c; p = x; pId = doc.id; }
  }
  if (!p) return { ok: false, reason: 'no-product' };
  // 💲 התמחור עבר ל-productPricing/{id} (25/09/2026) — מוסתר מטלפוני העובדות. ערך שם גובר;
  // מוצר שעוד לא עבר מיגרציה נושא את השדות במסמך עצמו ⇒ נופלים אליו.
  const prSnap = await db.collection('productPricing').doc(pId).get();
  if (prSnap.exists) p = { ...p, ...prSnap.data() };
  // ⏱ (09/11/2026, החלטת המשתמש) שלב עם דקות שהוזנו: שוויו בכסף = הדקות × עלות השעה **הממוצעת של המוצר**
  // (₪20.44 בחלון המוצר), והצפי לעובדת = השווי ÷ עלות השעה שלה (+תקורה). עובדת בעלות הממוצעת מקבלת בדיוק
  // את הדקות שהוזנו; יקרה — פחות, זולה — יותר. עד היום השווי נלקח מחלק השלב **בתקציב** (המחיר), ולכן
  // 14775 קיבל 18.2 דק' מול 13.5 שהוזנו. היחסים — appSettings/rateW (המנהל מפרסם, _rateWCalc):
  // w[עובד] = (תעריף+תקורה)/R, p[מוצר] = [תפירה, גזירה] = ממוצע השלבים/R ⇒ מקדם = p/w. חסר ⇒ 1.
  // ⚠️ זהה ל-alloc בדוח "מוקצב מול בפועל" (index.html, /_rwOf) — ולשקלול "בפועל" בשורת המחלקה (×_rwOf).
  const ws = (p.workSteps || []).filter(s => s && typeof s === 'object');
  const req = stepNames.map(n => ws.find(s => s.name === n)).filter(Boolean);
  const rwSnap = await db.collection('appSettings').doc('rateW').get();
  const rw = (rwSnap.exists && rwSnap.data()) || {};
  const rwOf = cut => { const a = +((rw.w || {})[workerId]), b = +(((rw.p || {})[pId] || (rw.p || {})[p.id] || [])[cut ? 1 : 0]); return a > 0 && b > 0 ? b / a : 1; };
  const mPer = {}; let mTot = 0;
  for (const s of req) if (+s.manualMin > 0) { const m = +s.manualMin * qty * rwOf(!!s.cut); mPer[s.name] = Math.round(m * 10) / 10; mTot += m; }
  const manualOnly = reason => Object.keys(mPer).length ? { ok: true, perStep: mPer, totalMin: Math.round(mTot * 10) / 10, qty } : { ok: false, reason };
  if (req.length && req.every(s => +s.manualMin > 0)) return manualOnly('no-steps');
  // שלב בלי דקות (רמת קושי) — נגזר מהתקציב ומעלות השעה; בלי תמחור/עלויות ⇒ רק השלבים שיש להם דקות
  const price = +p.unitPrice || 0, profit = +p.targetProfitPct || 0, mats = +p.directMaterialsCost || 0;
  if (!price) return manualOnly('no-pricing');
  const budget = price * (1 - profit / 100) - mats;
  if (budget <= 0) return manualOnly('negative-budget');
  const costsSnap = await db.collection('adminSettings').doc('costs').get();
  if (!costsSnap.exists) return manualOnly('no-costs');
  const costs = costsSnap.data();
  // 💱 (08/11/2026) rateCache = עלות השעה של כל עובד + התקורה **כפי שהלקוח מחשב אותן** (_pubRateCache,
  // נכתב מהמנהל). הנוסחה שכאן למטה התיישנה מול הלקוח: בלי מתנות/טיול לעובד, בלי מסים ועמלות בתקורה,
  // ותקורה לפי שעות תיאורטיות ⇒ שעה זולה ב-~22% וצפי גבוה ב-~28% מהדוחות (אימאן: 15.54 מול 19.99).
  // היא נשארת רק כ-fallback כשאין עדיין rateCache.
  const rc = costs.rateCache;
  const hasRc = rc && rc.w && typeof rc.w === 'object' && Object.keys(rc.w).length && isFinite(+rc.oh);
  let oh, rate;
  if (hasRc) {
    oh = +rc.oh || 0;
    rate = +rc.w[workerId] || 0;
    if (!rate) { // אין שכר לעובד — ממוצע כל העובדים עם שכר (כמו avgAll בלקוח)
      const v = Object.values(rc.w).map(Number).filter(x => x > 0);
      rate = v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
    }
  } else {
    const workersSnap = await db.collection('workers').get(); // רק במסלול הישן — חוסך קריאה של כל העובדים בכל סריקה
    const active = workersSnap.docs.map(x => ({ id: x.id, ...x.data() })).filter(w => w.role !== 'manager' && !w.disabled);
    const nW = active.length || 1;
    oh = overheadPerHourServer(costs, nW);
    rate = loadedRateServer(costs, nW, workerId);
    if (!rate) { // אין שכר לעובד — ממוצע כל העובדים עם שכר (כמו fallback בלקוח)
      const rated = active.filter(w => (costs.workerRates || {})[w.id]);
      rate = rated.length ? rated.reduce((s, w) => s + loadedRateServer(costs, nW, w.id), 0) / rated.length : 0;
    }
  }
  const hourCost = rate + oh;
  if (!(hourCost > 0)) return manualOnly('no-rate');
  const weights = costs.difficultyWeights || { 1: 1, 2: 1.5, 3: 2, 4: 2.5, 5: 3.5 };
  // שלב שמיש = יש לו רמת קושי או דקות ידניות (manualMin > 0 = override)
  const priced = (p.workSteps || []).filter(s => s && typeof s === 'object' && (+s.level > 0 || +s.manualMin > 0));
  if (!priced.length) return { ok: false, reason: 'no-levels' };
  // ✂ שלבי הגזירה יוצאים מתקציב התפירה (30/08) — עד כה קיבלו נתח ממנו **וגם** תקציב
  // גזירה משלהם = כפל תשלום. חייב להישאר תואם ל-_prodBudget בלקוח.
  // ⚠️ הצפי של שלבי התפירה עולה ב-~3.3%: אותו תקציב, פחות שלבים שמתחלקים בו.
  const usable = priced.filter(s => !s.cut);
  const cutUsable = priced.filter(s => !!s.cut);
  // רק שלבים אוטומטיים (קושי בלי override ידני) מתחלקים את התקציב לפי משקל
  const totW = usable.filter(s => +s.level > 0 && !(+s.manualMin > 0)).reduce((s, x) => s + (+weights[+x.level] || 1), 0);
  const perStep = {};
  let total = 0;
  for (const name of stepNames) {
    // ✂ שלב גזירה נמדד מול תקציב הגזירה ולא מול תקציב התפירה. בפועל הגזירה נסרקת
    // בברקוד ספירה ללא כמות, והקריאה נופלת קודם על `!qty` ⇒ הענף הזה יורה רק כשיש כמות.
    // ⏱ שלב עם דקות שהוזנו ⇒ mPer (דקות × כמות × מקדם העובדת, ראה למעלה). רק שלב בלי דקות (רמת קושי) נגזר מהתקציב.
    const cst = cutUsable.find(s => s.name === name);
    if (cst) {
      if (!(+cst.manualMin > 0)) continue;
      const cmin = +cst.manualMin * qty * rwOf(true);
      perStep[name] = Math.round(cmin * 10) / 10;
      total += cmin;
      continue;
    }
    const st = usable.find(s => s.name === name);
    if (!st) continue;
    let min;
    if (+st.manualMin > 0) min = +st.manualMin * qty * rwOf(false);
    else if (totW > 0) { min = budget * (+weights[+st.level] || 1) / totW * qty / hourCost * 60; }
    else continue;
    perStep[name] = Math.round(min * 10) / 10;
    total += min;
  }
  if (!Object.keys(perStep).length) return { ok: false, reason: 'no-steps' };
  return { ok: true, perStep, totalMin: Math.round(total * 10) / 10, qty };
});

// שליחת Push Notification
exports.sendPush = functions.https.onCall(async (data, context) => {
  if (!callerRole(context)) throw new functions.https.HttpsError('unauthenticated', 'יש להתחבר תחילה');
  const { title, alertType } = data || {};
  let body = data && data.body;
  if (!title && !body) return { sent: false, reason: 'empty' };
  { const who = await callerTag(context); if (who) body = String(body || '') + '\n📱 ' + who; } // 📱 השולח האמיתי
  try {
    const settingsSnap = await db.collection('appSettings').doc('pushSettings').get();
    if (!settingsSnap.exists) return { sent: false, reason: 'no settings' };
    const settings = settingsSnap.data();
    if (!settings.enabled) return { sent: false, reason: 'disabled' };

    const alertPrefs = settings.alertPrefs || {};
    const tokens = settings.tokens || {};
    const entries = Object.values(tokens)
      .map(t => typeof t === 'string' ? { token: t } : t)
      .filter(e => e && e.token);
    if (!entries.length) return { sent: false, reason: 'no tokens' };

    // העדפות פיקוח לכל אחראי — נשלפות מסמך העובד שלו (oversightPrefs)
    const supIds = [...new Set(entries.filter(e => e.role === 'supervisor' && e.workerId).map(e => e.workerId))];
    const supPrefs = {};
    await Promise.all(supIds.map(async id => {
      const s = await db.collection('workers').doc(id).get();
      supPrefs[id] = s.exists ? (s.data().oversightPrefs || {}) : {};
    }));

    // סנן לכל נמען בנפרד: אחראי לפי oversightPrefs, מנהל/טוקן ישן לפי alertPrefs הגלובלי
    const tokenList = entries.filter(e => {
      if (!alertType) return true;
      if (e.role === 'supervisor') return supPrefs[e.workerId] ? supPrefs[e.workerId][alertType] !== false : true;
      return alertPrefs[alertType] !== false;
    }).map(e => e.token);
    if (!tokenList.length) return { sent: false, reason: 'filtered out' };

    // שלח לכל הטוקנים שעברו סינון
    const results = await Promise.allSettled(tokenList.map(token =>
      admin.messaging().send(withTtl({
        token,
        notification: { title, body },
        android: { priority: 'high', notification: { sound: 'default', channelId: 'textileops' } },
        webpush: { notification: { icon: 'https://amtextile2222-beep.github.io/textileops/icon-192.png', requireInteraction: false, vibrate: [200, 100, 200] } }
      }, PUSH_TTL_FEED))
    ));

    const sent = results.filter(r => r.status === 'fulfilled').length;
    return { sent: sent > 0, count: sent };
  } catch (e) {
    console.error('sendPush error:', e);
    return { sent: false, error: e.message };
  }
});

// שליחת Push לעובד ספציפי
exports.sendPushToWorker = functions.https.onCall(async (data, context) => {
  if (!callerRole(context)) throw new functions.https.HttpsError('unauthenticated', 'יש להתחבר תחילה');
  const { workerId, title } = data || {};
  let body = data && data.body;
  { const who = await callerTag(context); if (who) body = String(body || '') + '\n📱 ' + who; } // 📱 השולח האמיתי
  if (!workerId || typeof workerId !== 'string' || workerId.includes('/')) return { sent: false, reason: 'worker not found' };
  try {
    const workerSnap = await db.collection('workers').doc(workerId).get();
    if (!workerSnap.exists) return { sent: false, reason: 'worker not found' };
    const token = workerSnap.data().fcmToken;
    if (!token) return { sent: false, reason: 'no fcm token' };
    await admin.messaging().send(withTtl({
      token,
      notification: { title, body },
      android: { priority: 'high', notification: { sound: 'default', channelId: 'textileops' } },
      apns: { payload: { aps: { sound: 'default', badge: 1, contentAvailable: true } }, headers: { 'apns-priority': '10', 'apns-push-type': 'alert' } },
      webpush: { notification: { icon: 'https://amtextile2222-beep.github.io/textileops/icon-192.png', requireInteraction: true, vibrate: [200, 100, 200] } }
    }, PUSH_TTL_ALERT));
    return { sent: true };
  } catch (e) {
    console.error('sendPushToWorker error:', e);
    return { sent: false, error: e.message };
  }
});

// שליחת טלגרם מהלקוח — ה-token נשאר בצד השרת בלבד
// kind: 'message' {text} | 'photo' {dataB64, caption} | 'document' {dataB64, filename, caption}
exports.tgSend = withCfg().https.onCall(async (data, context) => {
  if (!callerRole(context)) throw new functions.https.HttpsError('unauthenticated', 'יש להתחבר תחילה');
  const { token, chatId } = tgCfg();
  if (!token || !chatId) throw new functions.https.HttpsError('failed-precondition', 'הגדרות טלגרם חסרות בשרת');
  const kind = data && data.kind;
  const who = await callerTag(context); // 📱 השולח האמיתי — שורה אחרונה בכל הודעה (לא מנהל)
  try {
    if (kind === 'message') {
      const text = String(data.text || '').slice(0, 4000);
      if (!text) throw new functions.https.HttpsError('invalid-argument', 'טקסט ריק');
      return { ok: await sendTelegram(token, chatId, text + (who ? '\n📱 ' + escTg(who) : '')) };
    }
    if (kind === 'photo' || kind === 'document') {
      const b64 = String(data.dataB64 || '');
      if (!b64 || b64.length > 9000000) throw new functions.https.HttpsError('invalid-argument', 'קובץ חסר או גדול מדי');
      const buf = Buffer.from(b64, 'base64');
      const fd = new FormData();
      fd.append('chat_id', chatId);
      const cap = String(data.caption || '').slice(0, 1000) + (who ? (data.caption ? '\n' : '') + '📱 ' + who : '');
      if (cap) fd.append('caption', cap);
      if (kind === 'photo') {
        fd.append('photo', new Blob([buf], { type: 'image/jpeg' }), 'image.jpg');
      } else {
        fd.append('document', new Blob([buf]), String(data.filename || 'file.csv'));
      }
      const res = await fetch(`https://api.telegram.org/bot${token}/send${kind === 'photo' ? 'Photo' : 'Document'}`, { method: 'POST', body: fd });
      const j = await res.json().catch(() => ({}));
      return { ok: !!j.ok };
    }
    throw new functions.https.HttpsError('invalid-argument', 'סוג שליחה לא מוכר');
  } catch (e) {
    if (e instanceof functions.https.HttpsError) throw e;
    console.error('tgSend error:', e);
    throw new functions.https.HttpsError('internal', e.message || 'שגיאת טלגרם');
  }
});

// 🤖 עוזר AI — proxy מאובטח ל-AnythingLLM (שרת Railway). מנהל בלבד (הוחזר 11/11/2026; לפני 22/10 — גם אחראי באישור).
// כתובת/מפתח/slug מגיעים מ-RUNTIME_CONFIG anythingllm.* — לא מקודדים בקובץ הזה
exports.aiChat = withCfg().https.onCall(async (data, context) => {
  const role = callerRole(context);
  if (!role) throw new functions.https.HttpsError('unauthenticated', 'יש להתחבר תחילה');
  if (role !== 'manager') throw new functions.https.HttpsError('permission-denied', 'עוזר AI זמין למנהל בלבד');
  const message = String(data && data.message || '').slice(0, 8000);
  if (!message) throw new functions.https.HttpsError('invalid-argument', 'הודעה ריקה');
  try {
    const cfg = cfgSection('anythingllm');
    const aiUrl = cfg.url || '';
    const aiKey = cfg.key || '';
    const aiSlug = cfg.slug || '';
    if (!aiUrl || !aiKey || !aiSlug) throw new functions.https.HttpsError('failed-precondition', 'הגדרות שרת AI חסרות');
    // /chat (לא-סטרימינג) מחזיר textResponse ריק בהתקנה הזו — משתמשים ב-/stream-chat
    // ומרכיבים את הטקסט מה-chunks בצד השרת (בלי לחשוף streaming ללקוח)
    const res = await fetch(`${aiUrl.replace(/\/$/, '')}/api/v1/workspace/${aiSlug}/stream-chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + aiKey },
      body: JSON.stringify({ message, mode: 'chat' })
    });
    const raw = await res.text();
    let full = '', err = '';
    for (const line of raw.split('\n')) {
      if (!line.startsWith('data:')) continue;
      try {
        const obj = JSON.parse(line.slice(5).trim());
        if (obj.textResponse && obj.type === 'textResponseChunk') full += obj.textResponse;
        // שגיאת המודל (למשל פרמטר שהמודל לא מקבל) מגיעה כ-chunk מסוג abort עם error — עד 11/11 נבלעה ⇒ "לא התקבלה תשובה"
        if (obj.error) err = String(obj.error);
      } catch (e) {}
    }
    if (!full) {
      const why = err || (!res.ok ? 'HTTP ' + res.status + ' ' + raw.slice(0, 300) : '');
      if (why) console.warn('aiChat: AnythingLLM error', why);
      return { textResponse: why ? '⛔ שגיאה משרת ה-AI: ' + why : 'לא התקבלה תשובה' };
    }
    return { textResponse: full };
  } catch (e) {
    console.error('aiChat error:', e);
    throw new functions.https.HttpsError('internal', e.message || 'שגיאת AI');
  }
});

// ─── שמירת פונקציית login "חמה" בשעות העבודה (מונע cold-start / "מאמת..." ארוך) ───
// רץ כל 2 דקות בין 06:00-15:59 שעון ישראל (מכסה 6:10-15:20). מחוץ לחלון login מתקררת כרגיל.
// שולח ping ל-login עצמה כדי להשאיר מופע חי; ה-ping מזוהה בתחילת login וחוזר מיד.
exports.keepLoginWarm = functions.pubsub.schedule('*/2 6-15 * * *').timeZone('Asia/Jerusalem').onRun(() => {
  return new Promise(resolve => {
    const body = JSON.stringify({ data: { ping: true } });
    const req = https.request({
      hostname: 'us-central1-textileops-aef4a.cloudfunctions.net',
      path: '/login',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }
    }, res => { res.on('data', () => {}); res.on('end', () => resolve(null)); });
    req.on('error', e => { console.error('keepLoginWarm ping error:', e.message); resolve(null); });
    req.write(body);
    req.end();
  });
});

// קודי FCM שמשמעותם "הרישום הזה מת לתמיד" (טלפון הוחלף / דפדפן נוקה / התראות בוטלו) —
// לא תקלה זמנית, ולכן מוחקים את הרישום במקום לנסות שוב כל 5 דקות
const DEAD_FCM_CODES = ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'];
// ⏳ תוקף להתראה (23/10/2026): בלי TTL גוגל שומרת הודעה עד 4 שבועות — מחשב/דפדפן שהיה כבוי קיבל
// בהתחברות את כל ההתראות של אתמול בבת אחת. אחרי התוקף הודעה שלא נמסרה פשוט נזרקת.
// PUSH_TTL_FEED — זרם האירועים למנהל/אחראי (כניסה, משימה התחילה/הסתיימה…); PUSH_TTL_ALERT — התראה אישית/חריגה
const PUSH_TTL_FEED = 30 * 60, PUSH_TTL_ALERT = 60 * 60;
function withTtl(msg, sec) {
  const wp = msg.webpush || {};
  return {
    ...msg,
    android: { ...(msg.android || {}), ttl: sec * 1000 },
    webpush: { ...wp, headers: { ...(wp.headers || {}), TTL: String(sec) } },
    ...(msg.apns ? { apns: { ...msg.apns, headers: { ...(msg.apns.headers || {}), 'apns-expiration': String(Math.floor(Date.now() / 1000) + sec) } } } : {})
  };
}

// Push לאחראים שרשמו טלפון (appSettings/pushSettings.tokens, role=supervisor). סדר העדפה:
// 1) האחראי שפתח את המשימה (scannedBy — מי שעומד ליד העובדת ומכיר אותה)
// 2) מי שסומן "אחראי על" מחלקת המשימה/העובדת (מסך העלויות)  3) אחראי שרשום באותה מחלקה
// 4) כל האחראים. dept = שם מחלקה או מערך שמות. מחזיר את שמות האחראים שקיבלו.
// opts.exclude = מזהים שלא יקבלו (מי שלחץ) · opts.onlyOpeners = בלי נפילה לשאר האחראים
async function pushSupervisors(pushSnap, dept, title, body, openerIds, opts = {}) {
  const tokens = (pushSnap && pushSnap.exists && pushSnap.data().tokens) || {};
  const entries = Object.entries(tokens)
    .map(([key, t]) => ({ key, ...(typeof t === 'string' ? { token: t } : (t || {})) }))
    .filter(e => e.token && e.role === 'supervisor' && e.workerId);
  if (!entries.length) return [];
  const sups = {};
  await Promise.all([...new Set(entries.map(e => e.workerId))].map(async id => {
    const s = await db.collection('workers').doc(id).get();
    sups[id] = s.exists ? s.data() : null;
  }));
  const live = entries.filter(e => sups[e.workerId] && !sups[e.workerId].disabled && !(opts.exclude || []).includes(e.workerId));
  const depts = (Array.isArray(dept) ? dept : [dept]).filter(Boolean);
  const openers = (openerIds || []).length ? live.filter(e => openerIds.includes(e.workerId)) : [];
  // "אחראי על מחלקות" במסך העלויות (adminSettings/costs.oversightDepts: {workerId: [שמות מחלקות]})
  // קובע על מה האחראי ממונה — לא המחלקה שבה הוא עצמו רשום. נופל למחלקה שלו רק אם אין הגדרה.
  let responsible = [];
  if (depts.length) {
    const cs = await db.collection('adminSettings').doc('costs').get();
    const ov = (cs.exists && cs.data().oversightDepts) || {};
    responsible = live.filter(e => (ov[e.workerId] || []).some(d => depts.includes(d)));
  }
  const sameDept = depts.length ? live.filter(e => depts.includes(sups[e.workerId].dept)) : [];
  const targets = (openers.length || opts.onlyOpeners) ? openers : responsible.length ? responsible : (sameDept.length ? sameDept : live);
  const reached = new Set();
  await Promise.all(targets.map(async e => {
    try {
      // title/body יכולים להיות פונקציה של שפת האחראי (workers.lang) — כמו בתזכורת הידנית
      const lg = sups[e.workerId].lang;
      await admin.messaging().send(withTtl({
        token: e.token,
        notification: { title: typeof title === 'function' ? title(lg) : title, body: typeof body === 'function' ? body(lg) : body },
        android: { priority: 'high', notification: { sound: 'default', channelId: 'textileops' } },
        webpush: { notification: { icon: 'https://amtextile2222-beep.github.io/textileops/icon-192.png', requireInteraction: true } }
      }, PUSH_TTL_ALERT));
      reached.add(sups[e.workerId].name || e.workerId);
    } catch (err) {
      console.warn('pushSupervisors: push נכשל', e.workerId, e.key, err.code || err.message);
      if (DEAD_FCM_CODES.includes(err.code)) {
        // FieldPath — מפתח המכשיר עלול להכיל נקודות
        await pushSnap.ref.update(new admin.firestore.FieldPath('tokens', e.key), FieldValue.delete()).catch(() => {});
      }
    }
  }));
  return [...reached];
}

// 🔔 תזכורת ידנית על משימה שחרגה מהצפי — כפתור בכרטיס המשימה (מנהל).
// ההתראה האוטומטית (longTaskMonitor) נשלחת פעם אחת בלבד, ולא תמיד שמים לב אליה.
// נשלח לעובדת (אם יש לה טלפון) + לאחראית שפתחה את המשימה; מנהל — גם לפי סדר ההעדפה הרגיל.
// הגבלת קצב: תזכורת אחת לדקה לכל קבוצת משימות (taskAlerts/remind_<id>, בטרנזקציה).
const REMIND_COOLDOWN_MS = 60 * 1000;
exports.remindLateTask = functions.https.onCall(async (data, context) => {
  const role = callerRole(context);
  // בינתיים מנהל בלבד (27/09/2026). פתיחה לאחראים = להוסיף כאן 'supervisor' ובלקוח (remindBtn) —
  // הלוגיקה של "אחראי שלוחץ" למטה כבר קיימת ונבדקה
  if (role !== 'manager') throw new functions.https.HttpsError('permission-denied', 'למנהל בלבד');
  const ids = [...new Set((Array.isArray(data && data.taskIds) ? data.taskIds : []).map(String).filter(Boolean))].slice(0, 20);
  if (!ids.length) throw new functions.https.HttpsError('invalid-argument', 'לא נבחרה משימה');
  const snaps = await Promise.all(ids.map(id => db.collection('activeTasks').doc(id).get()));
  const tasks = snaps.filter(s => s.exists).map(s => s.data());
  if (!tasks.length) return { ok: false, reason: 'gone' };
  const lead = tasks[0];
  const now = Date.now();
  const lockRef = db.collection('taskAlerts').doc('remind_' + ids.slice().sort()[0]);
  const waitMs = await db.runTransaction(async tx => {
    const l = await tx.get(lockRef);
    const last = l.exists ? (l.data().ts || 0) : 0;
    if (now - last < REMIND_COOLDOWN_MS) return REMIND_COOLDOWN_MS - (now - last);
    tx.set(lockRef, { ts: now, by: context.auth.uid, taskIds: ids });
    return 0;
  });
  if (waitMs > 0) return { ok: false, reason: 'cooldown', waitSec: Math.ceil(waitMs / 1000) };

  const workerSnap = await db.collection('workers').doc(lead.workerId).get();
  const workerData = workerSnap.exists ? workerSnap.data() : {};
  const who = lead.workerName || workerData.name || lead.workerId;
  const expSum = tasks.reduce((s, t) => s + ((typeof t.expectedMin === 'number' && t.expectedMin > 0) ? t.expectedMin : 0), 0);
  // הדקות מגיעות מהטיימר שעל מסך המנהל (בלי ההפסקה — כמו שהוא רואה). שעון קיר רק כגיבוי:
  // הוא כולל את ההפסקה ולכן הראה עד 30 דק' יותר מהמסך.
  const cm = data && data.elapsedMin;
  const mins = (typeof cm === 'number' && isFinite(cm) && cm >= 0 && cm < 24 * 60) ? Math.round(cm)
    : Math.round(Math.max(...tasks.map(t => (t.accumulatedSec || 0) * 1000 + (t.startTime && !t.paused ? now - new Date(t.startTime).getTime() : 0))) / 60000);
  const stepsTxt = [...new Set(tasks.map(t => t.taskType).filter(Boolean))].join(', ');
  const prodsTxt = [...new Set(tasks.map(t => t.prod || ''))].join(', ');
  // טקסט לפי שפת הממשק של הנמען (workers.lang, נשמר מהלקוח); בלי שדה — עברית.
  // נוסח ניטרלי (בלי "חורגת") — מתאים לעובד ולעובדת.
  const RT = {
    he: { wTitle: '⏰ תזכורת — חריגה מהזמן המוקצב', sTitle: n => '⏰ תזכורת — ' + n + ': חריגה מהזמן', exp: x => 'הוקצבו ' + x + ' דק\'', el: x => 'עברו ' + x + ' דק\'' },
    ar: { wTitle: '⏰ تذكير — تجاوز الوقت المحدد', sTitle: n => '⏰ تذكير — ' + n + ': تجاوز الوقت', exp: x => 'الوقت المحدد ' + x + ' د', el: x => 'مضى ' + x + ' د' }
  };
  const rt = lg => RT[lg] || RT.he;
  const bodyOf = lg => (stepsTxt ? stepsTxt + ' · ' : '') + prodsTxt + ' · ' +
    (expSum > 0 ? rt(lg).exp(Math.round(expSum)) + (lg === 'ar' ? '، ' : ', ') : '') + rt(lg).el(mins);

  const toWorker = token => admin.messaging().send(withTtl({
    token,
    notification: { title: rt(workerData.lang).wTitle, body: bodyOf(workerData.lang) },
    android: { priority: 'high', notification: { sound: 'default', channelId: 'textileops' } },
    apns: { payload: { aps: { sound: 'default', badge: 1, contentAvailable: true } }, headers: { 'apns-priority': '10', 'apns-push-type': 'alert' } },
    webpush: { notification: { icon: 'https://amtextile2222-beep.github.io/textileops/icon-192.png', requireInteraction: true, vibrate: [200, 100, 200] } }
  }, PUSH_TTL_ALERT));
  let worker = false;
  if (workerData.fcmToken) {
    try {
      await toWorker(workerData.fcmToken);
      worker = true;
    } catch (e) {
      console.warn('remindLateTask: push לעובד נכשל', lead.workerId, e.code || e.message);
      if (DEAD_FCM_CODES.includes(e.code)) await workerSnap.ref.set({ fcmToken: FieldValue.delete() }, { merge: true }).catch(() => {});
    }
  }
  const pushSnap = await db.collection('appSettings').doc('pushSettings').get();
  // אחראית שהמשימה שלה: הטלפון שלה רשום ב-pushSettings (initFCM) ולא ב-fcmToken — שולחים לשם (מירפת 10/11/2026)
  if (!worker) {
    const own = Object.entries((pushSnap.exists && pushSnap.data().tokens) || {})
      .filter(([, t]) => t && typeof t === 'object' && t.token && t.workerId === lead.workerId);
    for (const [key, t] of own) {
      try { await toWorker(t.token); worker = true; }
      catch (e) {
        console.warn('remindLateTask: push לאחראית בעלת המשימה נכשל', lead.workerId, key, e.code || e.message);
        if (DEAD_FCM_CODES.includes(e.code)) await pushSnap.ref.update(new admin.firestore.FieldPath('tokens', key), FieldValue.delete()).catch(() => {});
      }
    }
  }
  // אחראים: מי שלחץ לא מקבל על עצמו. אחראי שלוחץ — רק לאחראית אחרת שפתחה (אם יש),
  // כדי לא להציף את כל האחראים; מנהל — לפי סדר ההעדפה המלא של pushSupervisors.
  const openerIds = [...new Set(tasks.map(t => t.scannedBy).filter(id => id && id !== lead.workerId && id !== context.auth.uid))];
  let sups = [];
  if (role === 'manager' || openerIds.length) {
    // בעלת המשימה לא נחשבת "אחראית המחלקה" על עצמה — אחרת כשהיא היחידה במחלקה רק היא נבחרת
    sups = await pushSupervisors(pushSnap, [...new Set([lead.dept, workerData.dept].filter(Boolean))],
      lg => rt(lg).sTitle(who), bodyOf,
      openerIds, { exclude: [context.auth.uid, lead.workerId], onlyOpeners: role !== 'manager' }
    ).catch(e => { console.warn('remindLateTask: push לאחראים נכשל', e.message); return []; });
  }
  // אף אחד לא קיבל — משחררים את הנעילה כדי שאפשר יהיה לנסות שוב מיד
  if (!worker && !sups.length) await lockRef.delete().catch(() => {});
  console.log('remindLateTask:', ids.join(','), 'by', context.auth.uid, 'worker:', worker, 'sups:', sups.join(','));
  return { ok: true, worker, sups };
});

// בדיקת משימות ארוכות כל 5 דקות
exports.longTaskMonitor = withCfg().pubsub.schedule('every 5 minutes').onRun(async () => {
  try {
    const settingsSnap = await db.collection('appSettings').doc('telegramSettings').get();
    const thresh = settingsSnap.exists ? (settingsSnap.data().thresh || 60) : 60;
    const threshMs = thresh * 60 * 1000;

    const pushSnap = await db.collection('appSettings').doc('pushSettings').get();
    const pushEnabled = pushSnap.exists && pushSnap.data().enabled;
    const alertPrefs = pushSnap.exists ? (pushSnap.data().alertPrefs || {}) : {};
    if (!pushEnabled || alertPrefs['task_long'] === false) return null;

    const tasksSnap = await db.collection('activeTasks').get();
    const now = Date.now();
    // קיבוץ לפי batchId: משימות שנפתחו יחד רצות על טיימר שעון-קיר אחד, ולכן הסף הקובע
    // הוא סכום הצפי של כל הקבוצה (כמו הכרטיס הקבוצתי בלקוח) — לא צפי פר-משימה
    const units = {};
    for (const doc of tasksSnap.docs) {
      const t = doc.data();
      if (!t.startTime || !t.workerId || t.paused) continue;
      const key = t.batchId ? ('B_' + t.workerId + '_' + t.batchId) : ('S_' + doc.id);
      if (!units[key]) units[key] = { docId: doc.id, tasks: [] };
      units[key].tasks.push(t);
    }
    for (const unit of Object.values(units)) {
      try {
      const tasks = unit.tasks;
      const lead = tasks[0];
      const start = Math.min(...tasks.map(t => new Date(t.startTime).getTime()));
      const elapsed = now - start;
      // סף לקבוצה: סכום הצפי מהתמחור של כל המשימות; בלי צפי — הסף הקבוע
      const expSum = tasks.reduce((s, t) => s + ((typeof t.expectedMin === 'number' && t.expectedMin > 0) ? t.expectedMin : 0), 0);
      const hasExpected = expSum > 0;
      const limitMs = hasExpected ? expSum * 60000 : threshMs;
      if (elapsed < limitMs) continue;

      // שלח רק פעם אחת — לקבוצה מפתח לפי ה-batch (לא פר-משימה)
      const alertKey = 'longAlert_' + (tasks.length > 1 ? lead.workerId + '_' + lead.batchId : unit.docId);
      const alertSnap = await db.collection('taskAlerts').doc(alertKey).get();
      if (alertSnap.exists) continue;

      const workerSnap = await db.collection('workers').doc(lead.workerId).get();
      if (!workerSnap.exists) continue;
      const workerData = workerSnap.data();
      const mins = Math.round(elapsed / 60000);
      const stepsTxt = tasks.map(t => t.taskType).filter(Boolean).join(', ');
      const prodsTxt = [...new Set(tasks.map(t => t.prod || ''))].join(', ');
      const qtySum = tasks.reduce((s, t) => s + (t.qty || 0), 0);

      // חריגה מצפי התמחור — גם טלגרם למנהל (לא רק push לעובד)
      if (hasExpected) {
        const { token: tgT, chatId: tgC } = tgCfg();
        if (tgT && tgC) {
          // תחנת העבודה של העובד + ערוץ המצלמה ב-DVR — קפיצה ישירה בהקלטה
          let stationTxt = '';
          try {
            const cs = workerData.currentStation;
            if (cs && cs.id) {
              const stSnap = await db.collection('stations').doc(cs.id).get();
              const st = stSnap.exists ? stSnap.data() : null;
              const nm = (st && st.name) || cs.name || cs.id;
              const ch = st && st.dvrChannel ? ' · 📹 ערוץ ' + st.dvrChannel : '';
              const since = cs.since ? ' (מ-' + ilTimeOfIso(cs.since) + ')' : '';
              stationTxt = '\n📍 תחנה: ' + nm + ch + since;
            }
          } catch (e) {}
          await sendTelegram(tgT, tgC,
            '⏱ TextileOps — חריגה מזמן מתוקצב\n👤 עובד: ' + (lead.workerName || lead.workerId) +
            stationTxt +
            (stepsTxt ? '\n🔧 שלב: ' + stepsTxt : '') +
            '\n📦 מוצר: ' + prodsTxt + ' · ' + qtySum + " יח'" +
            (tasks.length > 1 ? '\n🧺 ' + tasks.length + ' משימות במקביל — צפי מסוכם' : '') +
            '\n🎯 מוקצב: ' + Math.round(expSum) + ' דק\' · בפועל: ' + mins + ' דק\'' +
            '\n▶️ התחלה: ' + ilTimeOfIso(lead.startTime) +
            '\n🕐 שעה: ' + ilTime()).catch(() => {});
        }
      }

      // 🔔 Push לעובד. ⚠️ עד 26/09/2026 כשל כאן (טלפון שהרישום שלו פג) זרק מחוץ ללולאה:
      // הבדיקה נעצרה על המשימה הזו, taskAlerts לא נכתב — ולכן הטלגרם שלמעלה נשלח שוב כל 5 דק'
      // ושאר המשימות שחרגו לא נבדקו כלל. עכשיו הכשל נבלע, והרישום המת נמחק מכרטיס העובד.
      const fcmToken = workerData.fcmToken;
      const pushPrefs = workerData.pushPrefs || {};
      let workerReached = false;
      if (fcmToken && pushPrefs.task_long !== false) {
        try {
          await admin.messaging().send(withTtl({
            token: fcmToken,
            notification: {
              title: hasExpected ? '⏱ חריגה מהזמן המוקצב' : '⚠️ משימה ארוכה',
              body: hasExpected
                ? 'הוקצבו ' + Math.round(expSum) + ' דקות' + (tasks.length > 1 ? ' ל-' + tasks.length + ' המשימות' : ' למשימה') + ' — עברו כבר ' + mins + ' דקות'
                : 'המשימה שלך פעילה כבר ' + mins + ' דקות'
            },
            android: { priority: 'high', notification: { sound: 'default', channelId: 'textileops' } },
            webpush: { notification: { icon: 'https://amtextile2222-beep.github.io/textileops/icon-192.png', requireInteraction: true } }
          }, PUSH_TTL_ALERT));
          workerReached = true;
        } catch (e) {
          console.warn('longTaskMonitor: push לעובד נכשל', lead.workerId, e.code || e.message);
          if (DEAD_FCM_CODES.includes(e.code)) {
            await workerSnap.ref.set({ fcmToken: FieldValue.delete() }, { merge: true }).catch(() => {});
          }
        }
      }
      // 👔 חלק גדול מהעובדות בלי טלפון — האחראי פותח להן משימות בסורק. מי שלא קיבלה Push,
      // ההתראה עוברת לאחראים (מעדיפים את אחראי המחלקה של העובדת; אם אין — לכל האחראים).
      if (!workerReached) {
        const who = lead.workerName || workerData.name || lead.workerId;
        // מי פתח את המשימות (סורק המשימות שומר scannedBy) — בלי העובדת עצמה
        const openerIds = [...new Set(tasks.map(t => t.scannedBy).filter(id => id && id !== lead.workerId))];
        // מחלקת המשימה (איפה העבודה נעשית) וגם מחלקת העובדת
        await pushSupervisors(pushSnap, [...new Set([lead.dept, workerData.dept].filter(Boolean))],
          hasExpected ? '⏱ חריגה מהזמן — ' + who : '⚠️ משימה ארוכה — ' + who,
          (stepsTxt ? stepsTxt + ' · ' : '') + prodsTxt +
            (hasExpected ? ' · הוקצבו ' + Math.round(expSum) + ' דק\', עברו ' + mins : ' · פעילה ' + mins + ' דק\''),
          openerIds
        ).catch(e => console.warn('longTaskMonitor: push לאחראים נכשל', e.message));
      }
      await db.collection('taskAlerts').doc(alertKey).set({ sent: true, ts: now, taskId: unit.docId, batchId: lead.batchId || null, expected: hasExpected ? expSum : null, workerReached });
      console.log('longTaskMonitor: sent alert for', alertKey, workerReached ? '(worker)' : '(supervisors)');
      } catch (e) {
        // משימה אחת שנכשלה לא עוצרת את בדיקת האחרות
        console.error('longTaskMonitor unit error:', unit.docId, e);
      }
    }
  } catch (e) {
    console.error('longTaskMonitor error:', e);
  }
  return null;
});

// 📡 דיווח IP למנטר ה-WiFi (13/11/2026). השרת רושם את הכתובת שממנה הגיעה הבקשה (callerIp),
// לא כתובת שהטלפון טוען — קודם הטלפון כתב בעצמו ל-workerWifi (ipify) ועובד יכול היה לזייף.
// עובד — רק את עצמו; אחראי/מנהל — גם עובד אחר (החתמה מהמכשיר שלו). קריאה אחת + כתיבה אחת.
exports.wifiPing = functions.https.onCall(async (data, context) => {
  const role = callerRole(context);
  if (!role) throw new functions.https.HttpsError('unauthenticated', 'login');
  const uid = context.auth.uid;
  const wid = String((data && data.wid) || uid);
  if (wid !== uid && role !== 'manager' && role !== 'supervisor') throw new functions.https.HttpsError('permission-denied', 'self');
  const ws = await db.collection('workers').doc(wid).get();
  if (!ws.exists) return { ok: false, reason: 'nf' };
  const w = ws.data();
  if (!w.requireFactoryIP) return { ok: false, reason: 'off' };
  const ip = callerIp(context);
  if (!ip) return { ok: false, reason: 'noip' };
  await db.collection('workerWifi').doc(wid).set({ ip, lastSeen: Date.now(), name: w.name || '', dept: w.dept || '' });
  return { ok: true };
});

// בדיקת WiFi כל 5 דקות
exports.wifiMonitor = withCfg().pubsub.schedule('every 5 minutes').onRun(async () => {
  try {
    // קרא הגדרות טלגרם
    const settingsSnap = await db.collection('appSettings').doc('telegramSettings').get();
    if (!settingsSnap.exists) return null;
    const settings = settingsSnap.data();
    const { factoryIP, waEnabled } = settings;
    const { token: waToken, chatId: waChatId } = tgCfg();
    if (!waEnabled || !waToken || !waChatId || !factoryIP) return null;

    // ── מצב גיבוי: בזמן failover ה-IP הציבורי אינו זה של המפעל, וכל התראה כאן
    // היא שווא. כשהחלון נסגר מודיעים פעם אחת שההגנה חזרה — כדי שלא יישאר ספק. ──
    if (ipBypassMsLeft(settings)) {
      if (settings.ipBypassEnded) await settingsSnap.ref.update({ ipBypassEnded: false });
      return null;
    }
    if (settings.ipBypassMin && !settings.ipBypassEnded) {
      await settingsSnap.ref.update({ ipBypassEnded: true });
      await sendTelegram(waToken, waChatId,
        `🔒 TextileOps — מצב גיבוי הסתיים\n🏭 בדיקת IP המפעל חזרה לפעול (${factoryIP})\n🕐 שעה: ${ilTime()}`
      );
    }

    // קרא את כל העובדים שבפנים
    const workersSnap = await db.collection('workers').where('status', '==', 'in').get();
    if (workersSnap.empty) return null;

    const now = new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' });

    for (const doc of workersSnap.docs) {
      const w = doc.data();
      if (!w.requireFactoryIP) continue;

      // קרא IP אחרון של העובד
      const wifiSnap = await db.collection('workerWifi').doc(w.id).get();
      if (!wifiSnap.exists) continue;
      const wifi = wifiSnap.data();

      // אם לא עדכן ב-15 דקות — לא ידוע, דלג (הטלפון ישן)
      if (!wifi.lastSeen || Date.now() - wifi.lastSeen > 15 * 60 * 1000) continue;

      const wifiAlertDoc = db.collection('wifiAlerts').doc(w.id);
      const alertSnap = await wifiAlertDoc.get();
      const alertSent = alertSnap.exists ? alertSnap.data().sent : false;

      if (wifi.ip !== factoryIP) {
        // IP שונה מהמפעל — יצא מהרשת
        if (!alertSent) {
          await sendTelegram(waToken, waChatId,
            `📡 TextileOps — עובד יצא מרשת המפעל\n👤 עובד: ${w.name}\n🏭 מחלקה: ${w.dept}\n🌐 IP נוכחי: ${wifi.ip}\n🕐 שעה: ${now}`
          );
          await wifiAlertDoc.set({ sent: true });
        }
      } else {
        // חזר לרשת המפעל — אפס התראה
        if (alertSent) {
          await sendTelegram(waToken, waChatId,
            `✅ TextileOps — עובד חזר לרשת המפעל\n👤 עובד: ${w.name}\n🕐 שעה: ${now}`
          );
          await wifiAlertDoc.set({ sent: false });
        }
      }
    }
  } catch (e) {
    console.error('wifiMonitor error:', e);
  }
  return null;
});

// ─── ארכוב היסטוריית משימות ישנה — חודשי (1 בחודש, 03:00) ───
// שולף משימות מעל ARCHIVE_AFTER_DAYS יום, שולח CSV לטלגרם, ומוחק רק אחרי אישור שליחה.
// חלון חי בלקוח = 14 יום; שמירה ב-Firestore עד 365 יום; מעבר לכך — בקבצי CSV אצל המנהל.
// ⚠️ היה 60 עד 25/09/2026: הארכוב של 01/10 היה מוחק את כל יולי (~2,400 משימות, ~1,960 שע')
// ודוחות הרווח של הזמנות יולי-אוגוסט היו מאבדים את השעות = רווח מנופח בשקט.
const ARCHIVE_AFTER_DAYS = 365;
const ARCHIVE_MAX_DOCS = 8000;
async function runArchive() {
  const { token, chatId } = tgCfg();
  if (!token || !chatId) return { ok: false, reason: 'telegram config missing' };
  const cutoffISO = new Date(Date.now() - ARCHIVE_AFTER_DAYS * 86400000).toISOString();

  // שליפת המשימות הישנות (הישנות ביותר קודם), בעימוד
  const docs = [];
  let last = null;
  while (docs.length < ARCHIVE_MAX_DOCS) {
    let qy = db.collection('histTasks').where('endTime', '<', cutoffISO).orderBy('endTime').limit(500);
    if (last) qy = qy.startAfter(last);
    const snap = await qy.get();
    if (snap.empty) break;
    snap.docs.forEach(d => docs.push(d));
    last = snap.docs[snap.docs.length - 1];
    if (snap.size < 500) break;
  }
  if (!docs.length) return { ok: true, archived: 0 };

  // בניית CSV (זמנים/תאריכים בשעון ישראל)
  const q = v => {
    const s = (v == null ? '' : String(v)).replace(/"/g, '""');
    return /[",\n]/.test(s) ? `"${s}"` : s;
  };
  const ilDate = x => x ? x.toLocaleDateString('sv-SE', { timeZone: 'Asia/Jerusalem' }) : '';
  const ilTime = x => x ? x.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Jerusalem' }) : '';
  const header = ['תאריך', 'עובד', 'מחלקה', 'לקוח', 'מוצר', 'מידה', 'כמות', 'צבע', 'סוג משימה', 'התחלה', 'סיום', 'משך (דק)', 'ברקוד'];
  const lines = [header.join(',')];
  for (const d of docs) {
    const t = d.data();
    const st = t.startTime ? new Date(t.startTime) : null;
    const et = t.endTime ? new Date(t.endTime) : null;
    lines.push([
      q(ilDate(et || st)), q(t.workerName), q(t.dept), q(t.cust), q(t.prod), q(t.size),
      t.qty || 0, q(t.col), q(t.taskType), q(ilTime(st)), q(ilTime(et)),
      Math.round((t.duration || 0) / 60), q(t.bc)
    ].join(','));
  }
  const csv = '﻿' + 'sep=,\n' + lines.join('\n');
  const buffer = Buffer.from(csv, 'utf8');

  const monthLabel = new Date().toISOString().slice(0, 7);
  const filename = `TextileOps_archive_${monthLabel}.csv`;
  const caption = `🗄️ TextileOps — ארכוב היסטוריית משימות\n${docs.length} משימות מעל ${ARCHIVE_AFTER_DAYS} יום\n⚠️ שמור קובץ זה — הנתונים נמחקים מהמערכת החיה.`;

  // שליחה לטלגרם — מחיקה מתבצעת אך ורק אם השליחה אושרה
  const sent = await sendTelegramDocument(token, chatId, filename, buffer, caption);
  if (!sent) return { ok: false, reason: 'telegram send failed', found: docs.length };

  // מחיקה באצוות של 500
  let deleted = 0;
  for (let i = 0; i < docs.length; i += 500) {
    const batch = db.batch();
    docs.slice(i, i + 500).forEach(d => batch.delete(d.ref));
    await batch.commit();
    deleted += Math.min(500, docs.length - i);
  }
  return { ok: true, archived: deleted, filename };
}
exports.archiveOldTasks = withCfg().pubsub.schedule('0 3 1 * *').timeZone('Asia/Jerusalem').onRun(async () => {
  try {
    const r = await runArchive();
    console.log('archiveOldTasks:', JSON.stringify(r));
  } catch (e) {
    console.error('archiveOldTasks error:', e);
  }
  return null;
});
// טריגר ידני למנהל — ארכוב מיידי (גם לבדיקה)
exports.archiveOldTasksNow = withCfg().https.onCall(async (data, context) => {
  if (callerRole(context) !== 'manager') throw new functions.https.HttpsError('permission-denied', 'מנהל בלבד');
  try {
    return await runArchive();
  } catch (e) {
    console.error('archiveOldTasksNow error:', e);
    throw new functions.https.HttpsError('internal', e.message || 'שגיאת ארכוב');
  }
});

// ─── סגירת נוכחות ומשימות מהשרת — "נתוני נוכחות אמינים" ─────────────
// הבעיה: רשומת נוכחות בלי חתימת יציאה חושבה עד "עכשיו" של הבוקר שאחרי (22-30 שעות),
// ומשימות שנשארו רצות נעצרו רק ע"י "רשת ביטחון" בדפדפן פתוח (משימת 18 שעות של 30/06).
// הפתרון: ריצה יומית מהשרת ב-23:30 שסוגרת הכל בשעת סוף המשמרת + מתקנת רשומות מנופחות.

// תאריך IL (YYYY-MM-DD) של רגע נתון
function ilDateOf(iso) { return new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Jerusalem' }); }
// Date של "תאריך+שעה" בשעון ישראל (מטפל בקיץ/חורף)
function ilDateTime(dateStr, timeStr) {
  const guess = new Date(`${dateStr}T${timeStr}:00+03:00`);
  const back = guess.toLocaleString('sv-SE', { timeZone: 'Asia/Jerusalem' });
  if (back.startsWith(`${dateStr} ${timeStr}`)) return guess;
  return new Date(`${dateStr}T${timeStr}:00+02:00`);
}
// נטו שעות עבודה: sessions פתוחות נחתכות ב-cutoff, בניכוי חלון ההפסקה
function calcNetCapped(rec, cutoffMs) {
  const sessions = (rec.sessions && rec.sessions.length) ? rec.sessions : (rec.checkin ? [{ in: rec.checkin, out: rec.checkout || null }] : []);
  let total = 0;
  for (const s of sessions) {
    if (!s.in) continue;
    const ci = new Date(s.in).getTime();
    const co = s.out ? new Date(s.out).getTime() : cutoffMs;
    let dur = co - ci;
    if (rec.breakActive && rec.breakStart && rec.breakEnd) {
      const dStr = ilDateOf(s.in);
      const bs = ilDateTime(dStr, rec.breakStart).getTime();
      const be = ilDateTime(dStr, rec.breakEnd).getTime();
      if (be > bs) { const os = Math.max(ci, bs); const oe = Math.min(co, be); if (oe > os) dur -= (oe - os); }
    }
    total += Math.max(0, dur);
  }
  return total;
}

async function runAttendanceCloser() {
  const setSnap = await db.collection('appSettings').doc('telegramSettings').get();
  const shiftEnd = (setSnap.exists && setSnap.data().shiftEnd) || '15:00';
  const closed = [], pausedNames = [];
  let repaired = 0;

  // 1) עובדים שלא חתמו יציאה — סגירת רשומת הנוכחות בשעת סוף המשמרת
  const workersSnap = await db.collection('workers').where('status', '==', 'in').get();
  for (const doc of workersSnap.docs) {
    const w = doc.data();
    const firstIn = (w.sessions && w.sessions[0] && w.sessions[0].in) || w.checkin;
    if (!firstIn) continue;
    const day = ilDateOf(firstIn);
    const cutISO = ilDateTime(day, shiftEnd).toISOString();
    const cutMs = new Date(cutISO).getTime();
    if (Date.now() < cutMs) continue; // המשמרת עוד לא נגמרה — לא נוגעים
    const histRef = db.collection('attHistory').doc(w.id + '_' + day);
    const histSnap = await histRef.get();
    if (histSnap.exists && histSnap.data().checkout) continue; // יש יציאה אמיתית
    const baseSessions = (w.sessions && w.sessions.length) ? w.sessions : [{ in: firstIn, out: null }];
    // checkout = היציאה האחרונה בפועל. עד 04/10/2026 נכתב תמיד סוף המשמרת — גם לעובדת שכבר
    // יצאה ב-10:09 — ודוח הנוכחות הראה 15:00 לכולן (ה-netMs עצמו היה נכון).
    const closedSessions = baseSessions.map(s => s.out ? s : { ...s, out: cutISO });
    const lastOut = closedSessions.map(s => s.out).sort().pop() || cutISO;
    const rec = {
      workerId: w.id, workerName: w.name || '', dept: w.dept || '', date: day,
      sessions: closedSessions,
      checkin: baseSessions[0].in, checkout: lastOut,
      breakStart: w.breakStart || '', breakEnd: w.breakEnd || '', breakActive: !!w.breakActive,
      autoClosed: baseSessions.some(s => s.in && !s.out),
      netMs: calcNetCapped({ ...w, sessions: baseSessions }, cutMs)
    };
    await histRef.set(rec);
    closed.push(w.name || w.id);
    // לא נוגעים במסמך העובד — האיפוס היומי בלקוח מנקה אותו בבוקר
  }

  // 2) ריפוי-עצמי: רשומות היסטוריות מנופחות (מעל 12 שעות נטו) — חיתוך בסוף המשמרת של אותו יום
  const inflSnap = await db.collection('attHistory').where('netMs', '>', 12 * 3600000).get();
  for (const doc of inflSnap.docs) {
    const r = doc.data();
    if (!r.date) continue;
    const cutISO = ilDateTime(r.date, shiftEnd).toISOString();
    const cutMs = new Date(cutISO).getTime();
    const baseSessions = (r.sessions && r.sessions.length) ? r.sessions : (r.checkin ? [{ in: r.checkin, out: r.checkout || null }] : []);
    const netMs = calcNetCapped({ ...r, sessions: baseSessions }, cutMs);
    await doc.ref.set({
      ...r,
      sessions: baseSessions.map(s => s.out ? s : { ...s, out: cutISO }),
      checkout: r.checkout || cutISO,
      autoClosed: true,
      netMs
    });
    repaired++;
  }

  // 2.5) רישומי תחנה (stationLog) שנשארו פתוחים — סגירה בשעת סוף המשמרת של יום ההתחלה
  // 🔑 **וגם ניקוי `workers.currentStation`** — סגירת הרישום לבדה לא מספיקה. עד 21/09
  // השיוך על מסמך העובד נשאר, ולכן הוא נכנס למחרת עם התחנה של אתמול: `stationGate`
  // מאשר לו להתחיל משימה בלי שסרק כלום, והמשימה נחתמת במכונה שלא ישב עליה.
  // נמדד אצל ابوزكي — אפס רשומות stationLog ב-21/09, ומשימה מ-06:30 עם station:"درزه 1".
  let stationsCleared = 0;
  try {
    const clearWorkerStation = async (workerId, logId) => {
      if (!workerId) return;
      // ⚠️ מנקים **רק** אם זה עדיין הרישום הפעיל של העובד. בלי הבדיקה, סגירת רישום
      // ישן הייתה מוחקת שיוך חדש ותקף שנסרק אחריו.
      const wRef = db.collection('workers').doc(workerId);
      const wSnap = await wRef.get();
      if (!wSnap.exists || wSnap.data().stationLogId !== logId) return;
      await wRef.set({ currentStation: null, stationLogId: null }, { merge: true });
      stationsCleared++;
    };
    const openLogs = await db.collection('stationLog').where('to', '==', null).get();
    for (const doc of openLogs.docs) {
      const r = doc.data();
      if (!r.from) {
        await doc.ref.set({ to: new Date().toISOString() }, { merge: true });
        await clearWorkerStation(r.workerId, doc.id).catch(() => {});
        continue;
      }
      const day = ilDateOf(r.from);
      const cutISO = ilDateTime(day, shiftEnd).toISOString();
      if (Date.now() < new Date(cutISO).getTime()) continue; // המשמרת עוד לא נגמרה
      await doc.ref.set({ to: cutISO, autoClosed: true }, { merge: true });
      await clearWorkerStation(r.workerId, doc.id).catch(() => {});
    }
  } catch (e) { console.error('attendanceCloser stationLog:', e); }

  // 3) משימות שנשארו רצות — השהיה מהשרת (רשת הביטחון בלקוח רצה רק בדפדפן פתוח)
  const tasksSnap = await db.collection('activeTasks').get();
  for (const doc of tasksSnap.docs) {
    const t = doc.data();
    if (t.paused || !t.startTime) continue;
    const st = new Date(t.startTime).getTime();
    if (isNaN(st)) continue;
    const day = ilDateOf(t.startTime);
    // עדיפות לשעת היציאה האמיתית של העובד באותו יום; אחרת סוף משמרת
    let cutMs = ilDateTime(day, shiftEnd).getTime();
    try {
      const hSnap = await db.collection('attHistory').doc(String(t.workerId) + '_' + day).get();
      const co = hSnap.exists && hSnap.data().checkout;
      if (co) cutMs = new Date(co).getTime();
    } catch (e) {}
    const pauseAt = Math.max(st, cutMs);
    if (Date.now() < pauseAt) continue; // המשימה עוד בתוך שעות העבודה של היום
    let workedMs = pauseAt - st;
    try {
      const wSnap = await db.collection('workers').doc(String(t.workerId)).get();
      const w = wSnap.exists ? wSnap.data() : null;
      if (w && w.breakActive && w.breakStart && w.breakEnd) {
        const bs = ilDateTime(day, w.breakStart).getTime(), be = ilDateTime(day, w.breakEnd).getTime();
        if (be > bs) { const os = Math.max(st, bs); const oe = Math.min(pauseAt, be); if (oe > os) workedMs -= (oe - os); }
      }
    } catch (e) {}
    const totalSec = (t.accumulatedSec || 0) + Math.max(0, Math.round(workedMs / 1000));
    await doc.ref.set({
      paused: true, pausedAt: new Date(pauseAt).toISOString(),
      accumulatedSec: totalSec, elapsed: totalSec,
      autoPausedByServer: true
    }, { merge: true });
    pausedNames.push((t.workerName || t.workerId || '?') + (t.taskType ? ' (' + t.taskType + ')' : ''));
  }

  // 4) ריפוי duration מנופח בהיסטוריית משימות — מעל 8 שעות נטו בלתי אפשרי במשמרת.
  // נגרם מסגירות ישנות שחישבו endTime-startTime (כולל לילה/השהיות). לעולם רק מקטין, אף פעם לא מגדיל.
  let fixedDur = 0;
  const workersAll = await db.collection('workers').get();
  const wMap = {};
  workersAll.docs.forEach(d => { wMap[d.id] = d.data(); });
  const histSnap = await db.collection('histTasks').where('duration', '>', 8 * 3600).get();
  for (const doc of histSnap.docs) {
    const t = doc.data();
    // משימה שחודשה מיום קודם (origStart) שוברת את ההנחה "מעל 8 שעות בלתי אפשרי במשמרת" —
    // היא באמת נמשכה כמה ימים. הענף שחותך לפי סוף המשמרת של יום ההתחלה היה מוחק
    // את הימים הקודמים, כי startTime הוא יום החידוש. ראה סעיף 5 ו-9eddc2d בלקוח.
    if (t.origStart) continue;
    let newDur = null;
    if (typeof t.accumulatedSec === 'number' && (t.paused || !t.elapsed)) {
      // הושהתה ולא חודשה — הזמן האמיתי הוא מה שנצבר
      newDur = t.accumulatedSec;
    } else if (typeof t.elapsed === 'number' && t.elapsed > 0 && t.elapsed < t.duration) {
      // יש מדידת טיימר אמיתית קטנה מה-duration — היא הנכונה
      newDur = t.elapsed;
    } else if (t.startTime) {
      // אין מדידה שמישה — חיתוך בסוף המשמרת של יום ההתחלה, בניכוי הפסקת העובד
      const st = new Date(t.startTime).getTime();
      if (!isNaN(st)) {
        const day = ilDateOf(t.startTime);
        const cut = ilDateTime(day, shiftEnd).getTime();
        let end = t.endTime ? new Date(t.endTime).getTime() : cut;
        if (isNaN(end)) end = cut;
        end = Math.min(end, cut);
        let dur = Math.max(0, end - st);
        const w = wMap[String(t.workerId)] || {};
        if (w.breakActive && w.breakStart && w.breakEnd) {
          const bs = ilDateTime(day, w.breakStart).getTime(), be = ilDateTime(day, w.breakEnd).getTime();
          const os = Math.max(st, bs), oe = Math.min(end, be);
          if (oe > os) dur -= (oe - os);
        }
        newDur = Math.round(dur / 1000);
      }
    }
    if (newDur !== null && newDur >= 0 && newDur < t.duration) {
      await doc.ref.set({ duration: newDur, durationFixed: true }, { merge: true });
      fixedDur++;
    }
  }

  // 5) ריפוי זמן batch מנופח — משימות שחולקות batchId ונשמרו עם הזמן המלא על כל אחת
  // (במקום חלוקה יחסית לכמות). מזוהה לפי סכום duration >> הזמן המשותף של ה-batch. לעולם רק מקטין.
  let fixedBatch = 0;
  try {
    const sinceISO = new Date(Date.now() - 65 * 86400000).toISOString();
    const bSnap = await db.collection('histTasks').where('startTime', '>=', sinceISO).get();
    const groups = {};
    bSnap.docs.forEach(d => {
      const t = d.data();
      if (!t.batchId) return;
      const k = String(t.workerId) + '|' + t.batchId;
      (groups[k] = groups[k] || []).push({ ref: d.ref, t });
    });
    for (const g of Object.values(groups)) {
      if (g.length < 2) continue;
      // משימה שחודשה מיום קודם (origStart): ה-duration כולל בכוונה זמן שנצבר בימים
      // קודמים, בעוד clock מודד רק את חלון היום — ולכן sumDur>clock*1.5 תמיד מתקיים
      // וההשוואה חסרת משמעות. בלי הדילוג הזה החיתוך מוחק את עבודת אתמול
      // (ندوه 03/08: 56.2 דק' → 2.5). מקביל לתיקון 9eddc2d ב-normalizeBatchDurations בלקוח.
      if (g.some(x => x.t.origStart)) continue;
      const starts = g.map(x => new Date(x.t.startTime).getTime()).filter(n => !isNaN(n));
      const ends = g.map(x => x.t.endTime ? new Date(x.t.endTime).getTime() : NaN).filter(n => !isNaN(n));
      if (!starts.length || !ends.length) continue;
      const clock = Math.max(0, Math.round((Math.max(...ends) - Math.min(...starts)) / 1000));
      const sumDur = g.reduce((s, x) => s + (x.t.duration || 0), 0);
      if (!(clock > 0 && sumDur > clock * 1.5)) continue; // כבר חולק נכון
      const totQ = g.reduce((s, x) => s + (x.t.qty || 0), 0);
      for (const x of g) {
        const nd = totQ > 0 ? Math.round(clock * (x.t.qty || 0) / totQ) : Math.round(clock / g.length);
        if (nd >= 0 && nd < (x.t.duration || 0)) {
          await x.ref.set({ duration: nd, batchFixed: true }, { merge: true });
          fixedBatch++;
        }
      }
    }
  } catch (e) { console.error('batch heal error:', e); }

  // דיווח לטלגרם — רק אם היה מה לסגור
  if (closed.length || repaired || pausedNames.length || fixedDur || fixedBatch) {
    const { token, chatId } = tgCfg();
    if (token && chatId) {
      let msg = '🌙 TextileOps — סגירה אוטומטית מהשרת';
      if (closed.length) msg += '\n📋 נוכחות נסגרה ב-' + shiftEnd + ' (' + closed.length + '): ' + closed.join(', ');
      if (repaired) msg += '\n🛠 תוקנו ' + repaired + ' רשומות נוכחות מנופחות';
      if (pausedNames.length) msg += '\n⏸ משימות הושהו (' + pausedNames.length + '): ' + pausedNames.join(', ');
      if (fixedDur) msg += '\n⏱ תוקן משך מנופח ב-' + fixedDur + ' משימות בהיסטוריה';
      if (fixedBatch) msg += '\n🧮 תוקן זמן batch מנופח ב-' + fixedBatch + ' משימות';
      if (stationsCleared) msg += '\n📍 נוקו ' + stationsCleared + ' שיוכי תחנה שנשארו פתוחים';
      await sendTelegram(token, chatId, msg).catch(() => {});
    }
  }
  return { closed: closed.length, repaired, paused: pausedNames.length, fixedDur, fixedBatch, stationsCleared };
}

exports.attendanceCloser = withCfg().pubsub.schedule('30 23 * * *').timeZone('Asia/Jerusalem').onRun(async () => {
  try {
    const r = await runAttendanceCloser();
    console.log('attendanceCloser:', JSON.stringify(r));
  } catch (e) {
    console.error('attendanceCloser error:', e);
  }
  return null;
});
// טריגר ידני מוגן במפתח (לתיקון מיידי של רשומות קיימות; אותה הגנה כמו migratePhase2)
exports.attendanceCloserNow = withCfg().https.onRequest(async (req, res) => {
  const key = cfgVal('app', 'migratekey', 'APP_MIGRATEKEY');
  if (!key || String(req.query.key || '') !== key) { res.status(403).send('forbidden'); return; }
  try {
    res.json(await runAttendanceCloser());
  } catch (e) {
    console.error('attendanceCloserNow error:', e);
    res.status(500).json({ error: String(e.message || e) });
  }
});

// ─── 📦 מעקב הזמנות ללקוח (10/10/2026) ─────────────────────────────
// דף track.html — הלקוח נכנס עם קישור במייל (Firebase Email Link, פעם אחת למכשיר) ורואה רק את ההזמנות שלו.
// 🔐 הזיהוי = המייל המאומת שב-ID token. המיילים המורשים נשמרים ע"י מנהל ב-adminSettings/custLinks.emails =
// {קוד לקוח: [מיילים]} — מסמך שעובד לא קורא ולא כותב (בפרטי הלקוח ב-appSettings כל עובד יכול לכתוב,
// והיה מכניס את המייל של עצמו). הסרת מייל = חסימה מיידית, גם במכשיר שכבר מחובר (נבדק בכל בקשה).
// משתמש מייל אין לו role ⇒ ה-Rules וכל ה-callables חוסמים אותו; הלקוח לא נוגע במסד בכלל.
// מוחזרים **רק** שדות תצוגה: מס' הזמנה, שם, כמות, תאריכים, שלב ואחוזים. בלי מחירים/עובדים/ברקודים.
//
// 🔗 (09/11/2026) מצב ההזמנה, המשלוחים והמלאי מחושבים ב-functions/shared/calc.js — **אותו קוד** של
// "לוח מצב הזמנות" וחלון המלאי באפליקציה, כך שהלקוח רואה בדיוק את מה שהמנהל רואה.
// כאן נשאר רק מה שייחודי לדף הלקוח: שיוך משימה להזמנה מתוך רשימת המוצרים של הלקוח, תאריכים, אחוזים.
const TRACK_LISTS = calc.PIPE_IDS;
const TRACK_SHIP_DAYS = 30;
const _trackCache = new Map(); // קוד לקוח → {at, body, prods}, 15 דק' — מגן מפני רענון חוזר שקורא שוב את כל ההיסטוריה
const TRACK_CACHE_MS = 900000; // 💰 (02/11/2026) היה 3 דק': כל בנייה של לקוח 02 קוראת ~6,100 משימות
const trackFamOfDept = calc.pipeFamOfDept;
const trackStamp = calc.prodStampOf;
const trackOrderNoOf = calc.orderNoOf;
const trackQty = calc._prodQty;
const trackCoverKey = calc.coverKey;
const trackShipDate = calc.pipeShipDate;
const trackDnDate = calc.pipeDnDate;
const trackEntryDate = calc.pipeEntryDate;
const trackShipInfo = calc.pipeShipInfo;
// 📦 מלאי החומרים שהלקוח סיפק (23/10/2026). 🔗 היתרה וה"נדרש" — stockBalances/stockNeed בקובץ המשותף,
// אותו חישוב של חלון המלאי באפליקציה (מפתח מלאי|חומר[|מידה]); כאן רק המפתחות של הלקוח הזה.
// מחזיר רק חומר שנספר: [{k, name, unit, dept, n, low, need}]. low = מתחת למינימום (בלי לחשוף את המינימום).
// שמות החומרים המובנים בלשון רבים לדף הלקוח (המפתחות — PACK_MATS בקובץ המשותף)
const TRACK_MAT_NAMES = { hanger: 'קולבים', clip: 'קולבי קליפס', nylon: 'ניילון', cello: 'ניילון צלופן', paper: 'נייר A4' };
function trackPackStock(cust, prods, ps) {
  const moves = (Array.isArray(ps.moves) ? ps.moves : []).filter(m => m && m.pool === cust && m.k);
  if (!moves.length) return [];
  const own = new Map((Array.isArray(ps.items) ? ps.items : []).filter(i => i && i.own && (!i.cust || i.cust === cust)).map(i => [i.id, i]));
  const pre = cust + '|', bal = {}, need = {};
  const all = calc.stockBalances(ps, prods), allNeed = calc.stockNeed(ps, prods, Date.now()).need;
  for (const k in all) if (k.startsWith(pre)) bal[k.slice(pre.length)] = all[k];
  for (const k in allNeed) if (k.startsWith(pre)) need[k.slice(pre.length)] = allNeed[k];
  const min = ps.min || {};
  const DEPT_ORD = { cut: 0, sew: 1, pack: 2 };
  const list = calc.PACK_MATS.map(m => ({ k: m.k, name: TRACK_MAT_NAMES[m.k] || m.name, unit: "יח'", dept: 'pack' }))
    .concat([...own.values()].flatMap(i => {
      const b = { name: String(i.name || ''), unit: String(i.unit || "יח'"), dept: i.dept || '' };
      if (!i.bySize) return [{ k: i.id, ...b }];
      const pre = i.id + '|';
      return Object.keys(bal).filter(k => k.startsWith(pre)).sort().map(k => ({ ...b, k, name: b.name + ' · מידה ' + k.slice(pre.length) }));
    }));
  return list.filter(x => x.k in bal).sort((a, b) => (DEPT_ORD[a.dept] ?? 3) - (DEPT_ORD[b.dept] ?? 3)).map(x => {
    const mn = +min[cust + '|' + x.k] || 0, n = Math.round(bal[x.k] * 100) / 100;
    // min (11/11/2026) — לריכוז החוסרים בדף: כמה לשלוח עד המינימום
    // 🖼 img = מועד תמונת החומר (packStock.imgs[לקוח|פריט], 08/11/2026) — הדף טוען אותה ב-?img=pk_<לקוח>_<פריט>
    const ib = String(x.k).split('|')[0], img = +((ps.imgs || {})[cust + '|' + ib]) || 0;
    return { ...x, n, low: mn > 0 && bal[x.k] < mn, ...(mn > 0 ? { min: mn } : {}), need: Math.round((need[x.k] || 0) * 100) / 100, ...(img ? { img, imgId: 'pk_' + cust + '_' + ib } : {}) };
  });
}
// 🖼 {img: מזהה המסמך ב-thumbs, iv: מועד} — products.thumbAt נכתב באפליקציה בשמירת תמונות
function trackThumb(p, prods) {
  let b = +p.thumbAt > 0 ? p : null;
  if (!b) for (const x of prods) if (x.prod === p.prod && +x.thumbAt > 0 && (!b || trackStamp(x) > trackStamp(b))) b = x;
  return b ? { img: b.id, iv: +b.thumbAt } : {};
}
// prods = כל רשומות המוצר של הלקוח (prodByOrderNo/findProd/prodStampOldest מסננים ממילא לפי לקוח)
function trackStates(prods, tasks) {
  const byNo = (prod, no) => no ? prods.find(p => p.prod === prod && (parseInt(p.orderNo, 10) || 0) === no) || null : null;
  const newest = prod => { let b = null, mx = -1; for (const p of prods) { if (p.prod !== prod) continue; const c = trackStamp(p); if (c > mx) { mx = c; b = p; } } return b; };
  const oldest = prod => { let mn = Infinity; for (const p of prods) { if (p.prod !== prod) continue; const c = trackStamp(p); if (c < mn) mn = c; } return isFinite(mn) ? mn : 0; };
  const orderStamp = t => {
    const no = trackOrderNoOf(t.bc);
    if (no) { const r = byNo(t.prod, no); if (r) return trackStamp(r); }
    if (t.prodStamp != null) return t.prodStamp;
    return oldest(t.prod);
  };
  const units = t => {
    const q = +t.qty || 0;
    if (q > 0) return q;
    if (!t.isTotal) return 0;
    const r = byNo(t.prod, trackOrderNoOf(t.bc)) || newest(t.prod);
    return r ? trackQty(r) : 0;
  };
  const byOrder = {};
  for (const t of tasks) { const k = t.prod + '|' + orderStamp(t); (byOrder[k] || (byOrder[k] = [])).push(t); }
  return prods.map(p => {
    const ts = byOrder[p.prod + '|' + trackStamp(p)] || [];
    // 🔗 מצב, שלבים, משלוחים, דחיפה ידנית ופיצול — pipeCore (functions/shared/calc.js), אותו חישוב של הלוח
    const c = calc.pipeCore(p, ts, units);
    const { qty, steps, done, sew, pack, shipped, partial, departed, depU, outU, id, nat } = c;
    const ov = c.ovList, st = TRACK_LISTS.indexOf(id);
    // ✂️ פיצול (18/10/2026): חלק באריזה והתפירה עוד לא הסתיימה ⇒ הלקוח רואה את שני האחוזים. כמו split בלוח:
    // יחידות שעוד בתפירה = qty − max(sewDone = השלב הנמוך בתפירה, packIn = השלב הגבוה באריזה כולל רצות)
    const split = id === 'packing' && nat === 'packing' && !!sew && sew.full < sew.of && qty > 0 && Math.max(c.sewDone, c.packIn) < qty;
    // אחוז בשלב הנוכחי בלבד; שלב שכבר עבר = 100 (חוץ מתפירה בפיצול)
    const sewPct = split ? sew.pct : st > 3 ? 100 : (st === 3 && sew ? sew.pct : null);
    const packPct = st > 5 ? 100 : (st === 5 && pack ? pack.pct : null);
    // 📅 תאריך לכל שלב שהגיעו אליו (22/10/2026) — מהסריקות עצמן, לתצוגת הלקוח בלבד:
    // התחלת שלב = הסריקה הראשונה במשפחה; "מוכן ל…" = היום שבו כל שלבי המשפחה הגיעו לכמות
    // (או סימון ✔ ידני); מוכן ליציאה = אריזה הושלמה / התעודה הראשונה; יצא = תאריך היציאה.
    const dOf = iso => { if (!iso || isNaN(new Date(iso))) return ''; return ilDateOf(iso); };
    const minD = a => a.filter(Boolean).sort()[0] || '';
    const famT = (f, k) => ts.filter(t => trackFamOfDept(t.dept) === f).map(t => dOf(t[k]));
    const doneAt = f => {
      if (!steps[f].length || !(qty > 0)) return '';
      let last = '';
      for (const nm of steps[f]) {
        const sn = new Set(); let sum = 0, at = '';
        const list = ts.filter(t => t.duration > 0 && t.endTime && String(t.taskType || '').trim() === nm).sort((a, b) => String(a.endTime).localeCompare(String(b.endTime)));
        for (const t of list) { const k = trackCoverKey(t); if (sn.has(k)) continue; sn.add(k); sum += units(t); if (sum >= qty) { at = dOf(t.endTime); break; } }
        const m = (p.stepMarks || []).find(x => x && x.n === nm);
        if (!at && m) at = dOf(m.at);
        if (!at) return '';
        if (at > last) last = at;
      }
      return last;
    };
    const realSh = calc.shipsReal(p); // 👕 דגם לאישור — לא "מוכן ליציאה"
    const firstDn = minD(Array.isArray(p.shipments) && p.shipments.length ? (realSh.length ? realSh : p.shipments).map(s => String(s.date || '').slice(0, 10)) : [trackDnDate(p)]);
    const dates = [trackEntryDate(p), minD(famT('recv', 'startTime')), minD(famT('recv', 'endTime')), minD(famT('sew', 'startTime')),
      doneAt('sew'), minD(famT('pack', 'startTime')), minD([doneAt('pack'), shipped ? firstDn : '']), departed ? trackShipDate(p) : '']
      .map((d, i) => i > st ? '' : (i === st && !d && ov === id ? dOf(p.pipeOverride.at) : d));
    // est = כמות משוערת (products.estQty) כשאין עדיין כמות בטבלה — כמו "~N משוער" בלוח
    return { no: parseInt(p.orderNo, 10) || 0, prod: p.prod, name: p.name || '', qty, est: qty ? 0 : Math.max(0, parseInt(p.estQty) || 0), entry: trackEntryDate(p),
      ship: departed ? trackShipDate(p) : '', stage: st, sewPct, packPct, split, dates,
      // ✂️ דוח גזירה (08/11/2026): מזהה המוצר כשיש עותק מעודכן ב-cutPrints (pAt = at) — הדף טוען אותו בלחיצה (?cutp=)
      cut: p.cutReport && +p.cutReport.pAt && +p.cutReport.pAt === +p.cutReport.at ? p.id : '',
      // 👕 דגם לאישור (15/11/2026): תעודות smp — מתי ממה נשלח; smpOk = תאריך האישור. pid — לכפתור האישור (POST approve)
      pid: p.id, ...trackSmp(p),
      // 🖼 תמונת הדגם (08/11/2026): thumbs/{מזהה} של ההזמנה, ובלי — של ההזמנה החדשה ביותר של הדגם שיש לה (תמונות לא עוברות להזמנה חדשה)
      ...trackThumb(p, prods),
      // out = יחידות שיצאו: משלוח חלקי, או כמה תעודות שרק חלקן סומנו כיציאה (A251, 22/10/2026 — כמו parts בלוח)
      out: partial || (shipped && depU > 0 && depU < outU) ? depU : 0,
      // ⚠ הערות חוסרים לפי שלב (25/10/2026, products.shortages — נכתב מלוח מצב הזמנות). פתוחות — כולן,
      // שנפתרו — 30 יום אחרונים. st = אינדקס ב-TRACK_LISTS
      short: (Array.isArray(p.shortages) ? p.shortages : []).filter(x => x && x.txt && (!x.res || Date.now() - x.res < 30 * 86400000))
        .map(x => ({ id: String(x.id || ''), st: Math.max(0, Math.min(7, parseInt(x.st, 10) || 0)), txt: String(x.txt).slice(0, 200), at: +x.at || 0, res: +x.res || 0 })) };
  });
}
// 👕 דגמים לאישור של הזמנה לדף הלקוח: smp=[{d, n}] (תאריך תעודה, יחידות) · smpOk = תאריך האישור (YYYY-MM-DD) או ''
function trackSmp(p) {
  // b = תאריך החזרה למפעל (shipments[].back.at) או '' · t = "הערה לתעודה" — בדגם לאישור גם הודעה ללקוח (מה לבדוק)
  const smp = calc.shipsSmp(p).map(s => ({ d: String(s.date || '').slice(0, 10), n: (+s.total || 0) + calc.shUnsewn(s),
    b: s.back && +s.back.at ? ilDateOf(new Date(+s.back.at).toISOString()) : '', t: String(s.note || '').slice(0, 200) }));
  // sd = ההחלטה האחרונה {k:'ok'|'no', d, why} · so = מחכים להחלטה (דגם חדש אחרי ההחלטה = שוב פתוח)
  // smpOk נשאר לדף ישן (מלפני "לא אושר"): תאריך האישור רק כשהאישור הוא ההחלטה התקפה
  const st = calc.smpState(p), dec = st.dec;
  if (!smp.length && !dec) return {};
  const day = x => ilDateOf(new Date(+x.at).toISOString());
  return { smp, so: st.open, sd: dec ? { k: dec.k, d: day(dec), why: String(dec.why || '').slice(0, 300) } : null,
    smpOk: dec && dec.k === 'ok' && !st.open ? day(dec) : '' };
}
// רשומת מייל מורשה: {e, at, max} — at = מתי נוסף (ms), max = מכשירים מותרים (0/חסר = ללא הגבלה).
// מחרוזת = רשומה מלפני 10/10/2026 בלי at
const trackEmailEnt = x => typeof x === 'string' ? { e: x.toLowerCase(), at: 0, max: 0 }
  : { e: String((x && x.e) || '').toLowerCase(), at: +(x && x.at) || 0, max: Math.max(0, parseInt(x && x.max, 10) || 0) };

// 📱 מכשירים מורשים למעקב (16/10/2026). adminSettings/custDevices.entries = {devId: {e, cust, dev, at, seen, st}}
// devId = UUID שהדף יוצר ושומר ב-localStorage (כותרת X-Dev). st: ok | pending (ממתין לאישור מנהל) | blocked.
// מכשיר חדש: יש מקום (max) ⇒ ok אוטומטית; אין ⇒ pending + טלגרם, והמנהל מאשר/חוסם בחלון "פרטי לקוח".
// רשומה מלפני הוספת המייל מחדש (at < ent.at) לא נחשבת — הוספה מחדש מאפסת גם את המכשירים.
// השרת כותב רק רשומות חדשות/שינוי מצב, ו-seen לכל היותר פעם ב-15 דק' (09/11/2026, היה 6 שעות; כדי לא לרענן את חלון המנהל בכל טעינה).
const TRACK_DEV_RE = /^[A-Za-z0-9-]{8,64}$/;
const TRACK_IMG_RE = /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/;
async function trackDeviceGate(email, cust, ent, devId, req) {
  if (!TRACK_DEV_RE.test(devId)) return ent.max ? 'pending' : 'ok'; // דף ישן בלי מזהה — חוסם רק כשיש הגבלה
  const ref = db.doc('adminSettings/custDevices');
  const now = Date.now();
  const res = await db.runTransaction(async tx => {
    const s = await tx.get(ref);
    const all = (s.data() || {}).entries || {};
    const cur = all[devId];
    const valid = cur && cur.e === email && (+cur.at || 0) >= ent.at - 120000;
    if (valid && cur.st === 'ok') {
      if (now - (+cur.seen || 0) > 15 * 60000) tx.update(ref, { ['entries.' + devId + '.seen']: now });
      return { st: 'ok' };
    }
    if (valid && cur.st === 'blocked') return { st: 'blocked' };
    const okCnt = Object.entries(all).filter(([k, x]) => k !== devId && x && x.e === email && x.st === 'ok' && (+x.at || 0) >= ent.at - 120000).length;
    const st = !ent.max || okCnt < ent.max ? 'ok' : 'pending';
    if (valid && cur.st === 'pending' && st === 'pending') return { st };
    const rec = { e: email, cust, dev: trackDevice(req.get('user-agent')), at: now, seen: now, st };
    if (!s.exists) tx.set(ref, { entries: { [devId]: rec } });
    else {
      const upd = { ['entries.' + devId]: rec };
      // גיזום: 300 רשומות לכל היותר — קודם חסומות/ממתינות, אחר כך הכי פחות נראו
      const keys = Object.keys(all).filter(k => k !== devId);
      if (keys.length >= 300) keys.sort((a, b) => ((all[a].st === 'ok') - (all[b].st === 'ok')) || ((+all[a].seen || 0) - (+all[b].seen || 0)))
        .slice(0, keys.length - 299).forEach(k => { upd['entries.' + k] = FieldValue.delete(); });
      tx.update(ref, upd);
    }
    return { st, isNew: true, rec };
  });
  if (res.isNew && res.st === 'pending') {
    const { token: tgT, chatId: tgC } = tgCfg();
    if (tgT && tgC) {
      const nm = (((await db.doc('appSettings/customerNames').get()).data() || {})[cust]) || cust;
      await sendTelegram(tgT, tgC, `⏳ <b>מעקב הזמנות — מכשיר חדש ממתין לאישור</b>\nלקוח: ${escTg(nm)}\nמייל: ${escTg(email)}\nמכשיר: ${escTg(res.rec.dev)}\nמותר: ${ent.max} מכשירים — כולם בשימוש.\nלאישור: ניהול ← פרטי לקוח ← מכשירים.\nשעה: ${ilTime()}`).catch(() => {});
    }
  }
  return res.st;
}
function trackDevice(ua) {
  ua = String(ua || '');
  const os = /iPad/.test(ua) ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'Windows' : /Macintosh|Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'לא ידוע';
  const br = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung' : /CriOS|Chrome\//.test(ua) ? 'Chrome'
    : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
  return os + (br ? ' · ' + br : '');
}
const escTg = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// 🕘 יומן כניסות + טלגרם. כניסה = session חדש (uid + auth_time) — רענונים של אותו מכשיר לא נרשמים.
// adminSettings/custTrackLog.entries = {uid_authTime: {cust, email, at, dev, ip, ok}} — מנהל בלבד ב-Rules
// (מסמך ב-adminSettings ⇒ אין שינוי ב-Rules). נשמרות 300 האחרונות. cust='' ⇒ מייל לא מורשה (ok:false).
const _trackSeen = new Set();
async function trackLogSignIn(tok, email, cust, req) {
  const key = tok.uid + '_' + (Number(tok.auth_time) || 0);
  if (_trackSeen.has(key)) return;
  try {
    const ref = db.doc('adminSettings/custTrackLog');
    const rec = { cust, email, at: Date.now(), dev: trackDevice(req.get('user-agent')), ip: callerIp({ rawRequest: req }), ok: !!cust };
    let quiet = false;
    const isNew = await db.runTransaction(async tx => {
      const s = await tx.get(ref);
      const ent = (s.data() || {}).entries || {};
      if (ent[key]) return false;
      // 🔒 מייל לא מורשה שנכנס שוב ושוב (session חדש בכל פעם) — נרשם ביומן, אבל טלגרם פעם בשעה למייל
      quiet = !cust && Object.values(ent).some(x => x && !x.ok && x.email === email && rec.at - (x.at || 0) < 3600000);
      const upd = { ['entries.' + key]: rec };
      const old = Object.keys(ent).sort((a, b) => (ent[a].at || 0) - (ent[b].at || 0));
      for (const k of old.slice(0, Math.max(0, old.length - 299))) upd['entries.' + k] = FieldValue.delete();
      if (s.exists) tx.update(ref, upd); else tx.set(ref, { entries: { [key]: rec } });
      return true;
    });
    _trackSeen.add(key);
    if (!isNew || quiet) return;
    const { token: tgT, chatId: tgC } = tgCfg();
    if (!tgT || !tgC) return;
    const nm = cust ? (((await db.doc('appSettings/customerNames').get()).data() || {})[cust] || cust) : '';
    const txt = cust
      ? `🔐 <b>כניסה למעקב הזמנות</b>\nלקוח: ${escTg(nm)}\nמייל: ${escTg(email)}\nמכשיר: ${escTg(rec.dev)}\nשעה: ${ilTime()}`
      : `⚠️ <b>ניסיון כניסה למעקב הזמנות — מייל לא מורשה</b>\nמייל: ${escTg(email)}\nמכשיר: ${escTg(rec.dev)}\nשעה: ${ilTime()}`;
    await sendTelegram(tgT, tgC, txt).catch(() => {});
  } catch (e) { console.error('trackLogSignIn error:', e); } // היומן לא מפיל את הצגת ההזמנות
}

// 🔐 אימות דף הלקוח — משותף ל-customerTrack ול-customerPush. מחזיר {cust, email, asCust, tok}
// או null אחרי שכבר נשלחה תשובת שגיאה. סדר הבדיקות זהה למה שהיה ב-customerTrack (23/10/2026 הוצא לפונקציה)
async function trackAuth(req, res) {
  const m = /^Bearer (.+)$/.exec(String(req.get('Authorization') || ''));
  if (!m) { res.status(401).json({ error: 'auth' }); return null; }
  let tok;
  try {
    tok = await admin.auth().verifyIdToken(m[1]);
  } catch (e) { res.status(401).json({ error: 'auth' }); return null; }
  // 👁 תצוגת לקוח למנהל (22/10/2026): טוקן האפליקציה עם role=manager + ?cust=קוד ⇒ אותו מידע שהלקוח רואה,
  // בלי מייל, בלי יומן כניסות ובלי שער מכשירים
  const asCust = tok.role === 'manager' ? String(req.query.cust || '') : '';
  if (!asCust && (!tok.email || !tok.email_verified)) { res.status(401).json({ error: 'auth' }); return null; }
  if (asCust && !/^\d{1,4}$/.test(asCust)) { res.status(400).json({ error: 'cust' }); return null; }
  const email = asCust ? '' : String(tok.email).toLowerCase();
  if (asCust) return { cust: asCust, email, asCust, tok };
  // נקרא בכל בקשה (גם כשיש מטמון) — כך הסרת מייל חוסמת מיד
  const map = ((await db.doc('adminSettings/custLinks').get()).data() || {}).emails || {};
  let cust = '', ent = null;
  for (const c of Object.keys(map)) {
    const x = (map[c] || []).map(trackEmailEnt).find(x => x.e === email);
    if (x) { cust = c; ent = x; break; }
  }
  if (!cust) { await trackLogSignIn(tok, email, '', req); res.status(403).json({ error: 'denied', email }); return null; }
  // 🔐 הוספה מחדש של מייל מנתקת כל מכשיר שנכנס לפניה: auth_time = רגע הכניסה עם הקישור (לא מתאפס
  // ברענון טוקן). 2 דק' סובלנות לשעון של מחשב המנהל (at נחתם בלקוח). 401 ⇒ הדף מתנתק ומבקש קישור חדש
  if (ent.at && (Number(tok.auth_time) || 0) * 1000 < ent.at - 120000) { res.status(401).json({ error: 'reauth' }); return null; }
  await trackLogSignIn(tok, email, cust, req);
  const dst = await trackDeviceGate(email, cust, ent, String(req.get('x-dev') || ''), req);
  if (dst !== 'ok') { res.status(403).json({ error: dst }); return null; } // pending | blocked
  return { cust, email, asCust: '', tok };
}

// מצב ההזמנות + המלאי של לקוח — מה שדף הלקוח מציג. משותף ל-customerTrack ול-customerNotify
// 💰 (02/11/2026) כל בנייה קראה את כל ההיסטוריה של כל דגם מוצג (לקוח 02: ~6,100 משימות, 27 דגמים, 3 בייצור):
// 1. הזמנה שיצאה — המשימות משפיעות בה רק על התאריכים (שלב/אחוזים נקבעים מהמוצר), לכן התאריכים נשמרים פעם אחת
//    ב-adminSettings/custDone_<לקוח> = {dates: {מזהה מוצר: {s: תאריך יציאה, d: dates[8]}}}. ביטול/שינוי יציאה (s שונה) ⇒ חישוב מחדש.
// 2. הזמנה פתוחה — רק משימות מתאריך ההזמנה פחות מרווח. חריג: ההזמנה הישנה של הדגם קוראת הכל,
//    כי משימה בלי מספר הזמנה ובלי prodStamp משויכת אליה (oldest ב-trackStates).
const TRACK_CUT_MARGIN_MS = 14 * 86400000;
async function trackBuild(cust) {
  const t0 = Date.now();
  const doneRef = db.doc('adminSettings/custDone_' + cust);
  const [pS, aS, nS, kS, fS, iS] = await Promise.all([
    db.collection('products').where('cust', '==', cust).get(),
    db.collection('activeTasks').where('cust', '==', cust).get(),
    db.doc('appSettings/customerNames').get(),
    db.doc('appSettings/packStock').get(),
    doneRef.get(),
    db.doc('appSettings/customerInfo').get()
  ]);
  const prods = pS.docs.map(d => ({ id: d.id, ...d.data() }));
  const saved = (fS.data() || {}).dates || {};
  const from = new Date(Date.now() - TRACK_SHIP_DAYS * 86400000).toISOString().slice(0, 10);
  // "נשלח" נקבע מהמוצר בלבד, ולכן הסינון לא משנה אף מצב שמוצג
  const shipOf = p => trackShipInfo(p, trackQty(p)).departed ? (trackShipDate(p) || '0') : '';
  const frozen = p => { const v = saved[p.id], sh = shipOf(p); return !!v && !!sh && sh >= from && v.s === sh && Array.isArray(v.d); };
  const need = prods.filter(p => { const sh = shipOf(p); return (!sh || sh >= from) && !frozen(p); });
  const codes = [...new Set(need.map(p => p.prod))];
  const cutOf = prod => {
    const st = need.filter(p => p.prod === prod).map(trackStamp), first = Math.min(...st);
    const oldest = Math.min(...prods.filter(p => p.prod === prod).map(trackStamp));
    return first === oldest || !(first > 1.6e12 && first <= Date.now()) ? '' : new Date(first - TRACK_CUT_MARGIN_MS).toISOString();
  };
  // cust+prod — בלי אינדקס מורכב; עם startTime — אינדקס ב-firestore.indexes.json. אינדקס שעוד לא נבנה ⇒ קריאה מלאה
  const readModel = async prod => {
    const base = db.collection('histTasks').where('cust', '==', cust).where('prod', '==', prod), cut = cutOf(prod);
    if (!cut) return base.get();
    try { return await base.where('startTime', '>=', cut).get(); } catch (e) {
      if (e.code !== 9) throw e;
      console.warn('trackBuild: index not ready, full read of model ' + prod);
      return base.get();
    }
  };
  const hSs = await Promise.all(codes.map(readModel));
  const hRead = hSs.reduce((n, x) => n + x.size, 0);
  const tasks = [...hSs.flatMap(x => x.docs), ...aS.docs].map(d => d.data()).filter(t => t.cust === cust);
  const all = trackStates(prods, tasks), nextDone = {}, ci = (iS.data() || {})[cust] || {};
  all.forEach((o, i) => {
    const p = prods[i];
    if (frozen(p)) {
      const v = saved[p.id];
      nextDone[p.id] = v;
      o.dates = o.dates.map((d, j) => (j >= 1 && j <= 6 && v.d[j]) || d);
    } else if (o.stage === 7 && o.ship && o.ship >= from) nextDone[p.id] = { s: o.ship, d: o.dates };
    // 🚚 (02/12/2026) תאריך אספקה שביקש (dueDate) / צפי הגעה מתוכנית העבודה (products.eta, נכתב באפליקציה) —
    // רק אם המנהל סימן בפרטי הלקוח, רק הזמנה שעוד לא יצאה, וצפי רק אם חושב ב-3 הימים האחרונים
    if (o.stage < 7) {
      if (ci.showDue && /^\d{4}-\d\d-\d\d$/.test(String(p.dueDate || ''))) o.due = p.dueDate;
      if (ci.showEta && p.eta && /^\d{4}-\d\d-\d\d$/.test(String(p.eta.d || '')) && Date.now() - (+p.eta.at || 0) < 3 * 86400000 && p.eta.d >= ilDateOf(new Date().toISOString())) o.eta = p.eta.d;
    }
  });
  // נשמר רק כשמשהו השתנה; כשל בשמירה לא מפיל את הדף — פשוט יחושב שוב בבנייה הבאה
  const ids = Object.keys(nextDone);
  if (ids.length !== Object.keys(saved).length || ids.some(k => nextDone[k] !== saved[k])) await doneRef.set({ dates: nextDone }).catch(e => console.error('custDone ' + cust + ':', e));
  // פעילות לפי סדר כניסה (הוותיקה ראשונה), ואחריהן שנשלחו — החדשה ראשונה
  const orders = all
    .filter(o => o.stage < 7 || (o.ship && o.ship >= from))
    .sort((a, b) => ((a.stage === 7) - (b.stage === 7)) ||
      (a.stage === 7 ? String(b.ship).localeCompare(String(a.ship)) : String(a.entry || '9999').localeCompare(String(b.entry || '9999'))));
  console.log(`trackBuild ${cust}: ${hRead} hist read, ${tasks.length} tasks, ${codes.length} models, ${ids.length} saved, ${Date.now() - t0} ms`);
  const body = { name: (nS.data() || {})[cust] || '', at: new Date().toISOString(), orders,
    stock: trackPackStock(cust, prods, kS.data() || {}) };
  _trackCache.set(cust, { at: t0, body, prods }); // t0 — שינוי שנרשם (trackBump) בזמן הבנייה יגרום לבנייה נוספת
  return body;
}
// 💰 (28/10/2026) במטמון: רק מסמך המלאי נקרא מחדש, והמלאי מחושב מהמוצרים שבמטמון — עד 23/10 נקראו כל המוצרים
// של הלקוח בכל רענון (כל דקה לכל דף פתוח) ⇒ רוב 21M הקריאות של אוקטובר. משלוח חדש משפיע על המלאי תוך 3 דק'.
// 🔄 (15/11/2026) לכל עותק של הפונקציה מטמון משלו ⇒ "רענן עכשיו" / אישור דגם עדכנו רק עותק אחד, ועותק אחר המשיך
// להחזיר את המצב הישן עד 15 דק'. adminSettings/trackBump = {לקוח: מתי השתנה} (נכתב ב-trackBumpOnProduct) —
// נקרא יחד עם המלאי בכל בקשה (קריאה אחת נוספת), ושינוי אחרי בניית המטמון ⇒ בנייה מחדש בכל העותקים
async function trackBody(cust) {
  const hit = _trackCache.get(cust);
  if (!hit || Date.now() - hit.at >= TRACK_CACHE_MS) return trackBuild(cust);
  const [hk, bk] = await Promise.all([db.doc('appSettings/packStock').get(), db.doc('adminSettings/trackBump').get()]);
  if ((+((bk.data() || {})[cust]) || 0) > hit.at) return trackBuild(cust);
  return { ...hit.body, stock: trackPackStock(cust, hit.prods, hk.data() || {}) };
}
// 🔄 שינוי במוצר שדף הלקוח מציג ⇒ trackBump[לקוח] = עכשיו. רק שדות שמשתנים ידנית (תעודות ודגמים, יציאה, חוסרים,
// דחיפה/סימון בלוח) — לא stageLog, שמשתנה בכל סריקה (המשימות עצמן נקראות ממילא בבנייה כל 15 דק')
const TRACK_BUMP_KEYS = ['shipments', 'smpOk', 'smpNo', 'departedAt', 'shortages', 'pipeOverride', 'stepMarks', 'orderNo', 'name', 'dueDate', 'eta'];
exports.trackBumpOnProduct = functions.firestore.document('products/{id}').onWrite(async (change) => {
  const a = change.before.exists ? change.before.data() : null, b = change.after.exists ? change.after.data() : null;
  const cust = String((b && b.cust) || (a && a.cust) || '');
  if (!/^\d{1,4}$/.test(cust)) return null;
  const j = v => JSON.stringify(v === undefined ? null : v);
  if (a && b && String(a.cust) === String(b.cust) && TRACK_BUMP_KEYS.every(k => j(a[k]) === j(b[k]))) return null;
  const at = Date.now(), upd = { [cust]: at };
  if (a && b && String(a.cust) !== String(b.cust) && /^\d{1,4}$/.test(String(a.cust))) upd[String(a.cust)] = at; // הועבר ללקוח אחר
  await db.doc('adminSettings/trackBump').set(upd, { merge: true });
  return null;
});

// ⚡ 1GB: בדור הראשון המעבד גדל עם הזיכרון — עיבוד אלפי משימות על ברירת המחדל (256MB) לקח 11 שנ'
// (נמדד 10/10/2026). רק לפונקציה הזו; נקראת לעיתים רחוקות, כך שהעלות זניחה
exports.customerTrack = withCfg({ memory: '1GB' }).https.onRequest(async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') {
    res.set('Access-Control-Allow-Methods', 'GET, POST');
    res.set('Access-Control-Allow-Headers', 'Authorization, X-Dev, Content-Type');
    res.status(204).send(''); return;
  }
  try {
    const a = await trackAuth(req, res);
    if (!a) return;
    const { cust } = a;
    // 👕 החלטה על דגם (15/11/2026) — POST {approve: מזהה, why?: הערה לא חובה (16/11/2026)} או {reject: מזהה, why: מה לתקן}. רק לקוח (לא תצוגת
    // מנהל — המנהל מסמן באפליקציה), רק הזמנה של הלקוח הזה עם תעודת דגם. אין דגם שמחכה להחלטה (calc.smpState) ⇒
    // מחזיר את ההחלטה הקיימת בלי לכתוב ובלי טלגרם. דגם חדש אחרי "לא אושר" ⇒ שוב פתוח
    if (req.method === 'POST') {
      if (a.asCust) { res.status(403).json({ error: 'manager' }); return; }
      const b = (req.body && typeof req.body === 'object') ? req.body : {};
      const rej = !b.approve && !!b.reject, pid = String(b.approve || b.reject || '');
      if (!/^[\w-]{1,128}$/.test(pid)) { res.status(400).json({ error: 'approve' }); return; }
      const why = String(b.why || '').trim().slice(0, 300);
      if (rej && !why) { res.status(400).json({ error: 'why' }); return; }
      const ref = db.doc('products/' + pid);
      const r = await db.runTransaction(async tx => {
        const s = await tx.get(ref), p = s.data();
        if (!p || String(p.cust) !== cust) return null;
        const st = calc.smpState(p);
        if (!st.l.length) return null;
        if (!st.open) return { p, already: true };
        const rec = { at: Date.now(), by: a.email, via: 'cust', ...(why ? { why } : {}) };
        tx.update(ref, { [rej ? 'smpNo' : 'smpOk']: rec });
        return { p: { ...p, [rej ? 'smpNo' : 'smpOk']: rec } };
      });
      if (!r) { res.status(404).json({ error: 'none' }); return; }
      // המטמון (15 דק') — מעדכנים במקום, כדי שהרענון הבא יראה את ההחלטה
      const hit = _trackCache.get(cust);
      if (hit) {
        const i = hit.prods.findIndex(x => x.id === pid); if (i >= 0) hit.prods[i] = { ...hit.prods[i], smpOk: r.p.smpOk, smpNo: r.p.smpNo };
        const o = (hit.body.orders || []).find(x => x.pid === pid); if (o) { delete o.smpOk; Object.assign(o, trackSmp(r.p)); }
      }
      if (!r.already) {
        const { token: tgToken, chatId: tgChatId } = tgCfg();
        const nm = (hit && hit.body.name) || ((await db.doc('appSettings/customerNames').get()).data() || {})[cust] || ('לקוח ' + cust);
        const no = parseInt(r.p.orderNo, 10) || 0;
        if (tgToken && tgChatId) await sendTelegram(tgToken, tgChatId, (rej ? '👕✖ TextileOps — הלקוח <b>לא אישר</b> את הדגם' : '👕✅ TextileOps — הלקוח אישר את הדגם') + '\n👤 ' + escTg(nm) + '\n📦 ' + escTg(r.p.name || r.p.prod) + (no ? ' · הזמנה #' + String(no).padStart(3, '0') : '') + (why ? (rej ? '\n📝 מה לתקן: ' : '\n📝 הערה: ') + escTg(why) : '') + '\n📧 ' + escTg(a.email) + '\n🕐 ' + ilTime()).catch(() => {});
      }
      res.json({ ok: true, ...trackSmp(r.p) }); return;
    }
    // ✂️ דוח גזירה של הזמנה (08/11/2026) — רק בלחיצה: 2 קריאות (המוצר — לוודא שהוא של הלקוח הזה, ודף ההדפסה)
    const cutp = String(req.query.cutp || '');
    if (cutp) {
      if (!/^[\w-]{1,128}$/.test(cutp)) { res.status(400).json({ error: 'cutp' }); return; }
      const [ps, cs] = await Promise.all([db.doc('products/' + cutp).get(), db.doc('cutPrints/' + cutp).get()]);
      const p = ps.data(), c = cs.data();
      if (!p || String(p.cust) !== cust || !c || !c.html) { res.status(404).json({ error: 'none' }); return; }
      res.json({ html: String(c.html), at: +c.at || 0 }); return;
    }
    // 🖼 תמונה (08/11/2026): pk_<לקוח>_<פריט> = חומר של הלקוח הזה; אחרת מזהה מוצר שלו. בלחיצה/טעינה בלבד, והדפדפן
    // שומר (הכתובת כוללת &v=מועד ⇒ תמונה חדשה = כתובת חדשה)
    const imgId = String(req.query.img || '');
    if (imgId) {
      if (!/^[\w-]{1,160}$/.test(imgId)) { res.status(400).json({ error: 'img' }); return; }
      if (imgId.startsWith('pk_')) { if (!imgId.startsWith('pk_' + cust + '_')) { res.status(404).json({ error: 'none' }); return; } }
      else {
        const hit = _trackCache.get(cust);
        let own = !!(hit && hit.prods.some(p => p.id === imgId));
        if (!own) { const ps = await db.doc('products/' + imgId).get(); own = ps.exists && String((ps.data() || {}).cust) === cust; }
        if (!own) { res.status(404).json({ error: 'none' }); return; }
      }
      const t = (await db.doc('thumbs/' + imgId).get()).data();
      // 🔒 (12/11/2026) thumbs נכתב מהלקוח — מחזירים רק תמונת data: תקינה (ערך אחר היה מוזרק ל-HTML של הדף)
      if (!t || !t.img || !TRACK_IMG_RE.test(String(t.img))) { res.status(404).json({ error: 'none' }); return; }
      res.set('Cache-Control', 'private, max-age=604800');
      res.json({ img: String(t.img), at: +t.at || 0 }); return;
    }
    // ⏱ מטמון 15 דק' (trackBody): הדף מרענן כל דקה; תנועת מלאי (מסמך packStock) מגיעה ללקוח תוך דקה.
    // גם תצוגת המנהל (asCust) דרך המטמון — בלעדיו דף פתוח קרא את כל ההיסטוריה בכל דקה.
    // 🔄 תצוגת מנהל: ?fresh=1 ⇒ בנייה מחדש בלי המטמון (בדיקה מיד אחרי שינוי). ללקוח — תמיד דרך המטמון
    res.json(a.asCust && req.query.fresh === '1' ? await trackBuild(cust) : await trackBody(cust));
  } catch (e) {
    console.error('customerTrack error:', e);
    res.status(500).json({ error: 'server' });
  }
});

// 🔔 התראות Push ללקוח (23/10/2026). adminSettings/custPush.tokens = {devId: {token, cust, e, at}} — מכשיר
// של לקוח שלחץ "קבלו התראות" בדף המעקב. GET ⇒ {vapid, on} · POST {token} ⇒ רישום · POST {off:true} ⇒ ביטול.
// אותו אימות כמו customerTrack (מייל מורשה + שער מכשירים); תצוגת המנהל לא נרשמת (הטוקן הוא של המנהל).
// המייל מוסר / המכשיר נחסם ⇒ customerNotify לא שולח אליו (בודק מחדש מול custLinks ו-custDevices)
exports.customerPush = withCfg().https.onRequest(async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') {
    res.set('Access-Control-Allow-Methods', 'GET, POST');
    res.set('Access-Control-Allow-Headers', 'Authorization, X-Dev, Content-Type');
    res.status(204).send(''); return;
  }
  try {
    const a = await trackAuth(req, res);
    if (!a) return;
    if (a.asCust) { res.status(403).json({ error: 'manager' }); return; }
    const devId = String(req.get('x-dev') || '');
    if (!TRACK_DEV_RE.test(devId)) { res.status(400).json({ error: 'dev' }); return; }
    const ref = db.doc('adminSettings/custPush');
    if (req.method === 'GET') {
      const [ps, cp] = await Promise.all([db.doc('appSettings/pushSettings').get(), ref.get()]);
      const cur = ((cp.data() || {}).tokens || {})[devId];
      res.json({ vapid: (ps.data() || {}).vapidKey || '', on: !!(cur && cur.cust === a.cust) }); return;
    }
    if (req.method !== 'POST') { res.status(405).json({ error: 'method' }); return; }
    const b = (req.body && typeof req.body === 'object') ? req.body : {};
    const token = String(b.token || '');
    if (!b.off && !/^[\w:.-]{20,4096}$/.test(token)) { res.status(400).json({ error: 'token' }); return; }
    await db.runTransaction(async tx => {
      const s = await tx.get(ref);
      const all = (s.data() || {}).tokens || {};
      const upd = {};
      // אותו טוקן תחת מזהה מכשיר אחר (נתוני הדפדפן נמחקו) — רשומה כפולה שהייתה שולחת פעמיים
      Object.keys(all).forEach(k => { if (k !== devId && token && all[k] && all[k].token === token) upd['tokens.' + k] = FieldValue.delete(); });
      upd['tokens.' + devId] = b.off ? FieldValue.delete() : { token, cust: a.cust, e: a.email, at: Date.now() };
      if (s.exists) tx.update(ref, upd);
      else if (!b.off) tx.set(ref, { tokens: { [devId]: upd['tokens.' + devId] } });
    });
    res.json({ ok: true, on: !b.off });
  } catch (e) {
    console.error('customerPush error:', e);
    res.status(500).json({ error: 'server' });
  }
});

// 🔔 שליחת העדכונים ללקוחות — כל 15 דק', לכל לקוח רק בתוך שעות ההתראות שלו (adminSettings/custNotifyCfg =
// {def:{יום:[מ,עד]}, cust:{קוד:{...}}}, יום 0=א'…6=ש', נערך בחלון "פרטי לקוח"; בלי הגדרה — NOTIFY_DEF_WIN).
// מחוץ לחלון הלקוח לא מעובד ולכן גם המצב השמור לא מתקדם ⇒ מה שקרה בינתיים נשלח מאוחד בתחילת החלון הבא.
// לכל לקוח עם מכשיר רשום: trackBuild ⇒ השוואה למצב ששמרנו בריצה הקודמת (adminSettings/custNotifyState)
// ⇒ הודעה אחת מאוחדת. נשלח רק על: הזמנה חדשה, מעבר לשלב מרכזי (תפירה/אריזה/מוכן ליציאה/יצא),
// וחומר שירד עכשיו מתחת למינימום. ריצה ראשונה ללקוח רק שומרת מצב (בלי הודעה על כל מה שכבר קיים).
// ⚠️ מספרי השלבים = TRACK_LISTS (0 התקבלה … 7 יצא ללקוח)
const NOTIFY_STAGES = { 3: 'התחילה תפירה 🧵', 5: 'התחילה אריזה 📦', 6: 'מוכנה ליציאה ✅', 7: 'יצאה אליכם 🚚' };
const NOTIFY_LINK = 'https://amtextile2222-beep.github.io/textileops/track.html';
// שמות השלבים בדף הלקוח (STAGES ב-track.html) — לשורת "חוסר ב…"
const NOTIFY_STAGE_NAMES = ['קבלת ההזמנה', 'ספירה וגזירה', 'מוכן לתפירה', 'תפירה', 'מוכן לאריזה', 'אריזה', 'מוכן ליציאה', 'יציאה ללקוח'];
// 🔗 ברירת המחדל (א'-ה' 07:00-18:00, ו' 07:00-13:00) — בקובץ המשותף, אותה של חלון ההגדרות באפליקציה
const NOTIFY_DEF_WIN = calc.NOTIFY_DEF_WIN;
function notifyInWin(win, il) {
  const w = win && win[il.getDay()];
  if (!Array.isArray(w) || w.length < 2) return false;
  const hm = String(il.getHours()).padStart(2, '0') + ':' + String(il.getMinutes()).padStart(2, '0');
  return hm >= w[0] && hm < w[1];
}
exports.customerNotify = functions.runWith({ memory: '1GB', timeoutSeconds: 300 }).pubsub
  .schedule('*/30 * * * *').timeZone('Asia/Jerusalem').onRun(async () => {
  const il = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jerusalem' }));
  const pushRef = db.doc('adminSettings/custPush'), stRef = db.doc('adminSettings/custNotifyState');
  // שתי קריאות קלות קודם — רוב הריצות (לילה/שבת) נעצרות כאן
  const [pS, cS] = await Promise.all([pushRef.get(), db.doc('adminSettings/custNotifyCfg').get()]);
  const toks = (pS.data() || {}).tokens || {};
  const cfg = cS.data() || {}, winOf = c => (cfg.cust && cfg.cust[c]) || cfg.def || NOTIFY_DEF_WIN;
  if (!Object.values(toks).some(t => t && t.cust && notifyInWin(winOf(t.cust), il))) return null;
  const [lS, dS, sS] = await Promise.all([db.doc('adminSettings/custLinks').get(),
    db.doc('adminSettings/custDevices').get(), stRef.get()]);
  const links = (lS.data() || {}).emails || {}, devs = (dS.data() || {}).entries || {};
  const state = sS.data() || {};
  // מכשיר תקף = המייל עדיין מורשה לאותו לקוח, והמכשיר לא נחסם/ממתין בשער המכשירים
  const byCust = {};
  Object.entries(toks).forEach(([devId, t]) => {
    if (!t || !t.token || !t.cust || !notifyInWin(winOf(t.cust), il)) return;
    const ent = (links[t.cust] || []).map(trackEmailEnt).find(x => x.e === t.e);
    if (!ent || (ent.at && (+t.at || 0) < ent.at - 120000)) return;
    const dv = devs[devId];
    if (dv && dv.st !== 'ok') return;
    (byCust[t.cust] = byCust[t.cust] || []).push({ devId, token: t.token });
  });
  const dead = [];
  for (const cust of Object.keys(byCust)) {
    try {
      const body = await trackBuild(cust);
      const prev = state[cust], cur = { o: {}, low: [], sh: [], at: Date.now() };
      const lines = [];
      body.orders.forEach(o => {
        const key = o.prod + '#' + (o.no || 0), nm = o.name || ('דגם ' + o.prod);
        cur.o[key] = o.stage;
        // ⚠ חוסר חדש (פתוח, לא היה בריצה הקודמת) ⇒ שורה בהודעה
        (o.short || []).filter(x => !x.res && x.id).forEach(x => {
          cur.sh.push(x.id);
          if (prev && !(prev.sh || []).includes(x.id)) lines.push('⚠️ ' + nm + ': חוסר ב' + NOTIFY_STAGE_NAMES[x.st] + ' — ' + x.txt);
        });
        if (!prev) return;
        const was = prev.o ? prev.o[key] : undefined;
        if (was == null) { if (o.stage < 7) lines.push('🆕 ' + nm + ': הזמנה חדשה התקבלה'); return; }
        // השלב המרכזי הגבוה ביותר שעברו מאז הריצה הקודמת (קפיצה של כמה שלבים = הודעה אחת)
        const hit = Object.keys(NOTIFY_STAGES).map(Number).filter(s => s > was && s <= o.stage).pop();
        if (hit != null) lines.push(nm + ': ' + NOTIFY_STAGES[hit]);
      });
      (body.stock || []).forEach(s => {
        if (!s.low) return;
        cur.low.push(s.k);
        if (prev && !(prev.low || []).includes(s.k))
          lines.push('⚠️ ' + s.name + ': נשארו ' + s.n + (s.unit && s.unit !== "יח'" ? ' ' + s.unit : '') + ' — כדאי לשלוח עוד');
      });
      // החלפה מלאה של שדה הלקוח (update) — set עם merge היה ממזג ומשאיר הזמנות ישנות לנצח
      if (sS.exists) await stRef.update({ [cust]: cur }); else await stRef.set({ [cust]: cur }, { merge: true });
      if (!lines.length) continue;
      const title = '📦 ' + (body.name ? body.name + ' — ' : '') + 'עדכון הזמנות';
      const text = lines.slice(0, 4).join('\n') + (lines.length > 5 ? '\nועוד ' + (lines.length - 4) + ' עדכונים' : lines.length === 5 ? '\nועוד עדכון אחד' : '');
      // data בלבד: track-sw.js מציג את ההתראה בעצמו ופותח את דף המעקב בלחיצה (בלי הצגה כפולה של ה-SDK)
      const rs = await Promise.allSettled(byCust[cust].map(d => admin.messaging().send(withTtl({
        token: d.token,
        data: { title, body: text, link: NOTIFY_LINK },
        webpush: { headers: { Urgency: 'high' } }
      }, 2 * 3600))));
      rs.forEach((r, i) => { if (r.status === 'rejected' && DEAD_FCM_CODES.includes(r.reason && r.reason.code)) dead.push(byCust[cust][i].devId); });
      console.log(`customerNotify ${cust}: ${lines.length} updates → ${rs.filter(r => r.status === 'fulfilled').length}/${rs.length} devices`);
    } catch (e) { console.error('customerNotify ' + cust + ':', e); }
  }
  if (dead.length) {
    const upd = {}; dead.forEach(k => { upd['tokens.' + k] = FieldValue.delete(); });
    await pushRef.update(upd).catch(() => {});
  }
  return null;
});

// 🎙 מכשיר קשר (06/11/2026): הודעה קולית חדשה ⇒ Push לכל נמען (גם כשהאפליקציה סגורה).
// עובד ⇒ workers/{id}.fcmToken · מנהל/אחראי ⇒ appSettings/pushSettings.tokens עם workerId שלו.
// מי שהאפליקציה פתוחה אצלו שומע מיד מהמאזין; ה-Push הוא לטלפון בכיס. ההרשאות (מי רשאי לשלוח) נאכפות ב-Rules.
exports.voicePush = functions.firestore.document('voiceMsgs/{id}').onCreate(async (snap) => {
  const d = snap.data() || {};
  const to = (Array.isArray(d.to) ? d.to : []).filter(x => typeof x === 'string' && x && x !== d.from).slice(0, 300);
  if (!to.length) return null;
  const from = await db.collection('workers').doc(String(d.from || '-')).get();
  const name = (from.exists && from.data().name) || 'מנהל';
  const sec = Math.round((+d.dur || 0) / 1000);
  const title = '🎙 ' + name, body = 'הודעה קולית' + (sec ? ' · ' + sec + ' שנ\'' : '') + ' — לחצי לשמיעה · رسالة صوتية';
  // tag לפי ההודעה — אם בכל זאת נשלחו שתיים לאותו מכשיר, הטלפון מציג אחת (השנייה מחליפה)
  const tag = 'vc_' + snap.id;
  const msg = token => withTtl({
    token, notification: { title, body },
    android: { priority: 'high', notification: { sound: 'default', channelId: 'textileops', tag } },
    apns: { payload: { aps: { sound: 'default', contentAvailable: true } }, headers: { 'apns-priority': '10', 'apns-push-type': 'alert', 'apns-collapse-id': tag } },
    webpush: { notification: { icon: 'https://amtextile2222-beep.github.io/textileops/icon-192.png', requireInteraction: true, vibrate: [200, 100, 200], tag } }
  }, PUSH_TTL_ALERT);
  const want = new Set(to);
  const pushRef = db.collection('appSettings').doc('pushSettings');
  const pushSnap = await pushRef.get();
  const tokens = (pushSnap.exists && pushSnap.data().tokens) || {};
  // רישום אחד לכל נמען (06/11/2026 — התראה כפולה): מי שרשום ברשימת המנהלים/אחראים (pushSettings)
  // מקבל רק משם; fcmToken של כרטיס העובד — רק למי שאין לו שם רישום. וכל טוקן נשלח פעם אחת.
  const sendTo = new Map(), viaMgr = new Set();
  Object.entries(tokens).forEach(([key, t]) => {
    if (!t || typeof t !== 'object' || !t.token || !want.has(t.workerId)) return;
    viaMgr.add(t.workerId);if (!sendTo.has(t.token)) sendTo.set(t.token, key);
  });
  // נמענים שהם עובדים — fcmToken בכרטיס (קריאה במנות של 30 עם 'in')
  const rest = to.filter(id => !viaMgr.has(id));
  for (let i = 0; i < rest.length; i += 30) {
    const ws = await db.collection('workers').where(admin.firestore.FieldPath.documentId(), 'in', rest.slice(i, i + 30)).get();
    ws.forEach(w => { const tk = w.data().fcmToken; if (tk && !w.data().disabled && !sendTo.has(tk)) sendTo.set(tk, null); });
  }
  await Promise.all([...sendTo].map(([tk, key]) => admin.messaging().send(msg(tk)).catch(err => {
    if (key && DEAD_FCM_CODES.includes(err.code)) return pushRef.update(new admin.firestore.FieldPath('tokens', key), FieldValue.delete()).catch(() => {});
  })));
  return null;
});

// 🧹 הודעות קוליות נמחקות אחרי 3 ימים (המאזין קורא את כל התיבה בכל כניסה — שומרים אותה קטנה)
exports.voiceCleanup = functions.pubsub.schedule('15 3 * * *').timeZone('Asia/Jerusalem').onRun(async () => {
  // 🗑 אותה ריצה לילית: עובדים שבסל המחזור מעל 30 יום — מחיקה סופית
  try { const n = await workerTrash.purge(); if (n) console.log('workerTrash: purged', n); } catch (e) { console.error('workerTrash purge:', e); }
  const cut = Date.now() - 3 * 24 * 3600 * 1000;
  const old = await db.collection('voiceMsgs').where('at', '<', cut).limit(400).get();
  if (old.empty) return null;
  const b = db.batch(); old.forEach(x => b.delete(x.ref)); await b.commit();
  console.log('voiceCleanup: deleted', old.size);
  return null;
});

// 🔒 ניתוק session בהשעיה / שינוי תפקיד / מחיקת עובד (12/11/2026).
// disabled, התפקיד, חלון הגישה וה-IP נבדקים רק ב-login וב-resumeSession; ה-Rules רואים רק את ה-role
// שבטוקן, וטוקן שכבר הונפק ממשיך להתרענן לבד. לכן עובדת שהושעתה (או מי שהעתיק את ה-session שלה)
// המשיכה לקרוא ולכתוב במסד בלי הגבלת זמן. ביטול ה-refresh tokens עוצר את הרענון: הגישה נגמרת
// כשהטוקן הנוכחי פג (עד שעה), וכניסה מחדש עוברת את כל השערים של login.
// שינוי תפקיד: הטוקן הישן נושא את התפקיד הישן ⇒ מבוטל; שחזור/כניסה מנפיקים טוקן עם התפקיד החדש.
exports.sessionGuard = functions.firestore.document('workers/{id}').onWrite(async (change, context) => {
  const b = change.before.exists ? change.before.data() : null;
  const a = change.after.exists ? change.after.data() : null;
  const why = !a ? 'deleted'
    : (a.disabled && !(b && b.disabled)) ? 'disabled'
    : (b && (a.role || 'worker') !== (b.role || 'worker')) ? 'role'
    : '';
  if (!why) return null;
  try {
    await admin.auth().revokeRefreshTokens(context.params.id);
    console.log('sessionGuard: revoked', context.params.id, why);
  } catch (e) {
    // עובד שמעולם לא נכנס — אין לו משתמש ב-Auth ואין מה לבטל
    if (e.code !== 'auth/user-not-found') console.error('sessionGuard:', context.params.id, why, e.code || e.message);
  }
  // 🗑 נמחק ישירות (גרסה ישנה של האפליקציה) ⇒ בכל זאת לסל המחזור
  if (!a) try { await workerTrash.caught(context.params.id, b); } catch (e) { console.error('workerTrash caught:', e); }
  return null;
});

// ✍ חתימת לקוח על תעודת משלוח (05/12/2026). המנהל/מפיק התעודות שולח קישור sign.html?t=<טוקן> ⇒
// dnSign/{טוקן} = צילום התעודה (html, נוצר בלקוח — Rules: מפיקי תעודות בלבד, בלי rcv).
// GET ?t= ⇒ {no, cust, html, rcv} · POST {t, n: שם המקבל, d: תאריך קבלה, sig: חתימה PNG} ⇒ נשמר בקישור
// (עם התמונה) ועל המשלוח במוצר (shipments[i].rcv={n,d,at}, בלי התמונה — המסמך נטען לכל טלפון), פעם אחת.
// בלי כניסה: הטוקן (128 ביט) הוא ההרשאה, והוא נותן רק את התעודה הזו. טלגרם על כל חתימה.
// 🔒 (29/12/2026) במוצר נשמרת רק טביעה של הטוקן (sgn.h) — המסמך נטען לכל טלפון. sgn.t = קישורים מלפני כן.
const dnsHash = t => require('crypto').createHash('sha256').update(t).digest('hex').slice(0, 32);
const DNS_TOK = /^[a-f0-9]{32}$/, DNS_SIG = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;
exports.dnSign = withCfg().https.onRequest(async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') {
    res.set('Access-Control-Allow-Methods', 'GET, POST');
    res.set('Access-Control-Allow-Headers', 'Content-Type');
    res.status(204).send(''); return;
  }
  try {
    const b = (req.method === 'POST' && req.body && typeof req.body === 'object') ? req.body : {};
    const t = String(req.method === 'POST' ? b.t || '' : req.query.t || '');
    if (!DNS_TOK.test(t)) { res.status(400).json({ error: 'token' }); return; }
    const ref = db.doc('dnSign/' + t);
    if (req.method === 'GET') {
      const d = (await ref.get()).data();
      if (!d) { res.status(404).json({ error: 'none' }); return; }
      const r = d.rcv || null;
      res.json({ no: +d.no || 0, custName: String(d.custName || ''), name: String(d.name || d.prod || ''), html: String(d.html || ''),
        rcv: r ? { n: String(r.n || ''), d: String(r.d || ''), at: +r.at || 0, sig: String(r.sig || '') } : null });
      return;
    }
    if (req.method !== 'POST') { res.status(405).json({ error: 'method' }); return; }
    const n = String(b.n || '').trim().replace(/\s+/g, ' ').slice(0, 60), dd = String(b.d || ''), sig = String(b.sig || '');
    if (n.length < 2) { res.status(400).json({ error: 'name' }); return; }
    if (!DNS_SIG.test(sig) || sig.length > 200000) { res.status(400).json({ error: 'sig' }); return; }
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dd) || dd > today) { res.status(400).json({ error: 'date' }); return; }
    const out = await db.runTransaction(async tx => {
      const ls = await tx.get(ref), L = ls.data();
      if (!L) return { err: 'none' };
      if (L.rcv) return { already: true, L };
      const pref = db.doc('products/' + String(L.pid || '_')), P = (await tx.get(pref)).data();
      const list = P && Array.isArray(P.shipments) ? P.shipments.map(x => ({ ...x })) : [];
      const i = list.findIndex(s => s && s.sgn && (s.sgn.t === t || s.sgn.h === dnsHash(t)));
      if (i < 0) return { err: 'gone' }; // התעודה נמחקה / הקישור בוטל
      if (dd < String(list[i].date || '').slice(0, 10)) return { err: 'date' };
      const at = Date.now();
      list[i].rcv = { n, d: dd, at };
      tx.update(pref, { shipments: list });
      tx.update(ref, { rcv: { n, d: dd, at, sig } });
      return { L };
    });
    if (out.err) { res.status(out.err === 'date' ? 400 : 404).json({ error: out.err }); return; }
    if (!out.already) {
      const { token: tgToken, chatId: tgChatId } = tgCfg();
      const L = out.L, no = String(+L.no || 0).padStart(4, '0');
      if (tgToken && tgChatId) await sendTelegram(tgToken, tgChatId, '✍ TextileOps — הלקוח אישר קבלה ✅\n👤 ' + escTg(L.custName || ('לקוח ' + L.cust)) + '\n📄 תעודה ' + no + ' · ' + escTg(L.name || L.prod || '') + '\n🖊 המקבל: ' + escTg(n) + ' · ' + dd.slice(8, 10) + '/' + dd.slice(5, 7) + '\n🕐 ' + ilTime()).catch(() => {});
    }
    res.json({ ok: true, already: !!out.already });
  } catch (e) {
    console.error('dnSign error:', e);
    res.status(500).json({ error: 'server' });
  }
});

// 🕵 יומן שינויים בנוכחות ובהיסטוריית משימות (19/12/2026) — ראה audit.js
const { judgeAtt, judgeHist, judgeProd, makeAuditTrigger } = require('./audit');
const auditTg = text => { const { token, chatId } = tgCfg(); return (token && chatId) ? sendTelegram(token, chatId, text).catch(() => {}) : Promise.resolve(); };
exports.auditAtt = makeAuditTrigger({ functions: withCfg(), db, tg: auditTg, escTg, col: 'attHistory', judge: judgeAtt, label: 'נוכחות' });
exports.auditHist = makeAuditTrigger({ functions: withCfg(), db, tg: auditTg, escTg, col: 'histTasks', judge: judgeHist, label: 'היסטוריית משימות' });
exports.auditProd = makeAuditTrigger({ functions: withCfg(), db, tg: auditTg, escTg, col: 'products', judge: judgeProd, label: 'מוצר',
  // ✍ "נחתמה" במוצר בלי חתימה אמיתית בקישור (השרת כותב את שניהם באותה טרנזקציה)
  verify: async (id, r) => {
    if (r.kind !== 'sign-direct') return true;
    const at = new Set((await db.collection('dnSign').where('pid', '==', id).select('rcv.at').get()).docs.map(d => ((d.data() || {}).rcv || {}).at));
    return r.at.some(x => !at.has(x));
  } });

// 🧾 (24/12/2026) הפקת חשבונית מס / קבלה דרך Hyp — מנהל בלבד. המפתח ב-Secret (HYP_KEY), הלוגיקה ב-hyp.js
// ⚠️ לפני הפריסה הראשונה: firebase functions:secrets:set HYP_KEY — בלי ה-Secret הפריסה של הפונקציה הזו נכשלת.
exports.hypDoc = functions.runWith({ secrets: ['HYP_KEY'], timeoutSeconds: 90 }).https.onCall(async (data, context) => {
  if (callerRole(context) !== 'manager') throw new functions.https.HttpsError('permission-denied', 'למנהל בלבד');
  const uid = String(context.auth.uid || ''); let name = '';
  try { const s = await db.collection('workers').doc(uid.replace(/\//g, '_')).get(); name = (s.data() || {}).name || ''; } catch (e) {}
  return hypRun(data, { uid, name }, { db, FieldValue, key: String(process.env.HYP_KEY || '').trim() });
});

// 📨 (25/12/2026) חשבוניות הוצאה דרך בוט הטלגרם — ראה acct-inbox.js. acctTgHook = מה שטלגרם קורא לו; acctTg = האפליקציה (מנהל)
const acctInbox = require('./acct-inbox');
const ACCT_HOOK_URL = `https://us-central1-${process.env.GCLOUD_PROJECT || 'textileops-aef4a'}.cloudfunctions.net/acctTgHook`;
exports.acctTgHook = withCfg().https.onRequest(async (req, res) => {
  const { token } = tgCfg();
  if (req.method !== 'POST' || !token || !acctInbox.same(req.get('X-Telegram-Bot-Api-Secret-Token'), acctInbox.secretOf(token))) { res.status(403).send(''); return; }
  try { await acctInbox.hook(req.body, { db, FieldValue, token }); res.status(200).send('ok'); }
  catch (e) { console.error('acctTgHook error:', e && e.message); res.status(500).send(''); } // טלגרם ישלח שוב; המזהה לפי ההודעה ⇒ בלי כפילות
});
exports.acctTg = withCfg({ memory: '512MB' }).https.onCall(async (data, context) => {
  if (callerRole(context) !== 'manager') throw new functions.https.HttpsError('permission-denied', 'למנהל בלבד');
  return acctInbox.run(data, { db, FieldValue, token: tgCfg().token, url: ACCT_HOOK_URL, mailUrl: ACCT_HOOK_URL.replace(/acctTgHook$/, 'acctMail') });
});
// 📧 (28/12/2026) חשבוניות מהמייל — נקרא רק מהסקריפט שבתיבת העסק, עם מפתח מהאפליקציה (acct-inbox.js mail)
exports.acctMail = withCfg({ memory: '512MB', maxInstances: 2 }).https.onRequest(async (req, res) => {
  if (req.method !== 'POST') { res.status(403).json({ err: 'auth' }); return; }
  try { const r = await acctInbox.mail(req.body, { db, FieldValue, token: tgCfg().token }); res.status(r.err === 'auth' ? 403 : 200).json(r); }
  catch (e) { console.error('acctMail error:', e && e.message); res.status(500).json({ err: 'server' }); } // הסקריפט ינסה שוב
});
