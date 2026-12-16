// בדיקת functions/passkey.js מול "טלפון" מדומה (מפתח EC P-256 אמיתי ב-Node): רישום, כניסה, חתימה מזויפת,
// אתגר שפג, מפתח לא רשום, origin אחר. הרצה: node tools/passkey-test.js
const crypto=require('crypto'),path=require('path');
const F=path.join(__dirname,'..','functions');
const pk=require(path.join(F,'passkey.js'));
const{isoCBOR}=require(require.resolve('@simplewebauthn/server/helpers',{paths:[F]}));
const RP=pk.RP,b=x=>Buffer.from(x).toString('base64url'),sha=x=>crypto.createHash('sha256').update(x).digest();
function phone(){
  const{privateKey,publicKey}=crypto.generateKeyPairSync('ec',{namedCurve:'P-256'});
  const j=publicKey.export({format:'jwk'}),credId=crypto.randomBytes(16);
  const cose=new Map([[1,2],[3,-7],[-1,1],[-2,Buffer.from(j.x,'base64url')],[-3,Buffer.from(j.y,'base64url')]]);
  let cnt=0;
  const cd=(type,ch,origin)=>Buffer.from(JSON.stringify({type,challenge:ch,origin:origin||RP.origin,crossOrigin:false}));
  return{credId,
    create(opts,origin){
      const flags=0x45,ad=Buffer.concat([sha(RP.id),Buffer.from([flags]),Buffer.alloc(4),Buffer.alloc(16),Buffer.from([0,credId.length]),credId,Buffer.from(isoCBOR.encode(cose))]);
      const att=isoCBOR.encode(new Map([['fmt','none'],['attStmt',new Map()],['authData',ad]]));
      return{id:b(credId),rawId:b(credId),type:'public-key',response:{clientDataJSON:b(cd('webauthn.create',opts.challenge,origin)),attestationObject:b(att),transports:['internal']},clientExtensionResults:{}};
    },
    get(opts,{origin,badSig,uv=true}={}){
      cnt++;const c=Buffer.alloc(4);c.writeUInt32BE(cnt);
      const ad=Buffer.concat([sha(RP.id),Buffer.from([uv?0x05:0x01]),c]),cj=cd('webauthn.get',opts.challenge,origin);
      let sig=crypto.sign('sha256',Buffer.concat([ad,sha(cj)]),privateKey);if(badSig)sig[sig.length-1]^=1;
      return{id:b(credId),rawId:b(credId),type:'public-key',response:{clientDataJSON:b(cj),authenticatorData:b(ad),signature:b(sig),userHandle:b('w1')},clientExtensionResults:{}};
    }};
}
const ok=(n,c)=>{console.log((c?'✓ ':'✗ ')+n);if(!c)process.exitCode=1;};
const fails=async(n,f,code)=>{try{await f();ok(n+' (לא נדחה!)',false);}catch(e){ok(n+' ⇒ '+e.message,!code||e.message===code);}};
(async()=>{
  const w={id:'w1',user:'rana',name:'رنا'},ph=phone();let creds={pkOk:true};
  const ro=await pk.pkRegOptions(w,creds);
  ok('אפשרויות רישום: platform + UV required',ro.authenticatorSelection.authenticatorAttachment==='platform'&&ro.authenticatorSelection.userVerification==='required');
  const rec=await pk.pkRegVerify(ph.create(ro),{c:ro.challenge,at:Date.now()});
  ok('רישום עבר',rec.id===b(ph.credId)&&rec.pk.length>50);
  creds.passkeys=pk.pkAdd(creds,rec,'iPhone');
  await fails('רישום עם אתגר אחר',()=>pk.pkRegVerify(ph.create({challenge:'xyz'}),{c:ro.challenge,at:Date.now()}));
  await fails('רישום מאתר אחר',()=>pk.pkRegVerify(ph.create(ro,'https://evil.example'),{c:ro.challenge,at:Date.now()}));
  const ao=await pk.pkAuthOptions(creds);
  ok('אפשרויות כניסה מכילות את המפתח',ao.allowCredentials.length===1&&ao.allowCredentials[0].id===rec.id);
  const ch={c:ao.challenge,at:Date.now()};
  const r=await pk.pkAuthVerify(ph.get(ao),ch,creds);ok('כניסה עברה',r.id===rec.id&&r.newCounter===1);
  creds.passkeys[rec.id].c=r.newCounter;
  await fails('חתימה מזויפת',()=>pk.pkAuthVerify(ph.get(ao,{badSig:true}),ch,creds),'pk-wrong');
  await fails('בלי אימות משתמש (UV)',()=>pk.pkAuthVerify(ph.get(ao,{uv:false}),ch,creds),'pk-wrong');
  await fails('אתגר שפג (6 דק\')',()=>pk.pkAuthVerify(ph.get(ao),{c:ao.challenge,at:Date.now()-6*60000},creds),'pk-expired');
  await fails('אתגר אחר',()=>pk.pkAuthVerify(ph.get({challenge:b('other')}),ch,creds),'pk-wrong');
  await fails('מאתר אחר',()=>pk.pkAuthVerify(ph.get(ao,{origin:'https://evil.example'}),ch,creds),'pk-wrong');
  await fails('טלפון לא רשום',()=>pk.pkAuthVerify(phone().get(ao),ch,creds),'pk-wrong');
  await fails('אין אתגר',()=>pk.pkAuthVerify(ph.get(ao),null,creds),'pk-expired');
  let c2={passkeys:{}};for(let i=0;i<4;i++)c2.passkeys=pk.pkAdd(c2,{id:'k'+i,pk:'x',c:0,at:1000+i},'d'+i);
  ok('עד 3 טלפונים — הוותיק יוצא',Object.keys(c2.passkeys).sort().join()==='k1,k2,k3');
})();
