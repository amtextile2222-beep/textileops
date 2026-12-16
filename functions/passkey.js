// 🔐 כניסה בטביעת אצבע / Face ID / קוד הטלפון (Passkey · WebAuthn) — 16/12/2026, החלטת המשתמש.
// המנהל מדליק לעובד (credentials.pkOk); העובד רושם את הטלפון אחרי כניסה רגילה; מאז — הטלפון מאמת אותו
// והשרת בודק את החתימה מול המפתח הציבורי ששמור ב-credentials.passkeys. מחליף סיסמה + זיהוי פנים;
// נעילת מכשיר, WiFi מפעל, חלון שעות וקוד מנהל ממכשיר חדש — נשארים (ב-loginImpl).
// לוגיקה טהורה (בלי Firestore) — כדי שאפשר לבדוק אותה מקומית (tools/passkey-test.js).
const {
  generateRegistrationOptions, verifyRegistrationResponse,
  generateAuthenticationOptions, verifyAuthenticationResponse,
} = require('@simplewebauthn/server');

const RP = { id: 'amtextile2222-beep.github.io', origin: 'https://amtextile2222-beep.github.io', name: 'TextileOps' };
const PK_CHAL_MS = 5 * 60 * 1000; // אתגר בתוקף 5 דק' (כולל קוד OTP למכשיר חדש — אותה בקשה נשלחת שוב)
const PK_MAX = 3;                 // עד 3 טלפונים לעובד — הרביעי מחליף את הישן ביותר

const b64u = u8 => Buffer.from(u8).toString('base64url');
const ub64u = s => new Uint8Array(Buffer.from(String(s || ''), 'base64url'));
const pkList = creds => (creds && creds.passkeys && typeof creds.passkeys === 'object') ? creds.passkeys : {};

async function pkRegOptions(w, creds, rp = RP) {
  return generateRegistrationOptions({
    rpName: rp.name, rpID: rp.id,
    userName: String(w.user || w.id), userDisplayName: String(w.name || w.user || ''),
    userID: new TextEncoder().encode(String(w.id)),
    attestationType: 'none',
    excludeCredentials: Object.keys(pkList(creds)).map(id => ({ id })),
    authenticatorSelection: { residentKey: 'preferred', userVerification: 'required', authenticatorAttachment: 'platform' },
    timeout: 120000,
  });
}
// מחזיר את הרשומה לשמירה {id, pk, c, at} או זורק
async function pkRegVerify(resp, chal, rp = RP) {
  if (!chal || !chal.c || Date.now() - (chal.at || 0) > PK_CHAL_MS) throw new Error('pk-expired');
  const v = await verifyRegistrationResponse({
    response: resp, expectedChallenge: chal.c, expectedOrigin: rp.origin, expectedRPID: rp.id, requireUserVerification: true,
  });
  if (!v.verified || !v.registrationInfo) throw new Error('pk-wrong');
  const c = v.registrationInfo.credential;
  return { id: c.id, pk: b64u(c.publicKey), c: c.counter || 0, at: Date.now() };
}
async function pkAuthOptions(creds, rp = RP) {
  return generateAuthenticationOptions({
    rpID: rp.id, userVerification: 'required', timeout: 120000,
    allowCredentials: Object.keys(pkList(creds)).map(id => ({ id, transports: ['internal', 'hybrid'] })),
  });
}
// אימות כניסה ⇒ {id, newCounter} או זורק pk-wrong / pk-expired
async function pkAuthVerify(resp, chal, creds, rp = RP) {
  if (!chal || !chal.c || Date.now() - (chal.at || 0) > PK_CHAL_MS) throw new Error('pk-expired');
  const id = String((resp && resp.id) || '');
  const rec = pkList(creds)[id];
  if (!rec) throw new Error('pk-wrong');
  let v;
  try {
    v = await verifyAuthenticationResponse({
      response: resp, expectedChallenge: chal.c, expectedOrigin: rp.origin, expectedRPID: rp.id, requireUserVerification: true,
      credential: { id, publicKey: ub64u(rec.pk), counter: rec.c || 0 },
    });
  } catch (e) { throw new Error('pk-wrong'); }
  if (!v.verified) throw new Error('pk-wrong');
  return { id, newCounter: v.authenticationInfo.newCounter || 0 };
}
// הוספה לרשימה (עד PK_MAX — הוותיק ביותר יוצא)
function pkAdd(creds, rec, label) {
  const all = { ...pkList(creds), [rec.id]: { pk: rec.pk, c: rec.c, at: rec.at, dev: String(label || '').slice(0, 60) } };
  const ids = Object.keys(all).sort((a, b) => (all[b].at || 0) - (all[a].at || 0)).slice(0, PK_MAX);
  return Object.fromEntries(ids.map(k => [k, all[k]]));
}
module.exports = { RP, PK_CHAL_MS, pkList, pkRegOptions, pkRegVerify, pkAuthOptions, pkAuthVerify, pkAdd };
