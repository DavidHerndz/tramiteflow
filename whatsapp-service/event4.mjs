export function event4(m){
 const k=m?.key,groupId=k?.remoteJid,sourceId=k?.id;
 if(!groupId?.endsWith('@g.us')||!sourceId)return;
 let body=m.message;
 for(let i=0;i<4;i++){
  const child=body?.ephemeralMessage?.message||body?.documentWithCaptionMessage?.message;
  if(!child)break;
  body=child;
 }
 const ts=Number(m.messageTimestamp);
 if(!Number.isFinite(ts)||ts<=0)return;
 const base={groupId,sourceId,at:new Date(ts*1000),sender:k.participant||m.participant};
 const d=body?.documentMessage;
 if(d){
  if(!d||!(d.mimetype?.toLowerCase()==='application/pdf'||(!d.mimetype&&/\.pdf$/i.test(d.fileName))))return;
  return {...base,fromMe:k.fromMe===true,text:'',pdf:{filename:d.fileName||'',caption:d.caption||'',quote:d.contextInfo?.stanzaId||'',digest:d.fileSha256?Buffer.from(d.fileSha256).toString('hex'):''}};
 }
 if(k.fromMe===true)return;
 const text=body?.conversation||body?.extendedTextMessage?.text;
 if(typeof text==='string')return {...base,fromMe:false,text};
}
