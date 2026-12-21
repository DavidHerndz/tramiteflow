// PDF 1.4, fuentes estándar, sin servicios externos.
const hex=s=>Buffer.from(s.replace(/[–—]/g,'-').replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/[^\x20-\x7e\xa0-\xff]/gu,'?'),'latin1').toString('hex');
export function pdf(text,demo=false){
 const lines=text.split('\n').flatMap(s=>s.match(/.{1,68}/gu)||['']);
 const pages=Math.ceil(lines.length/36);
 const obj=['','<< /Type /Catalog /Pages 2 0 R >>','','<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
 const kids=[];
 for(let i=0;i<pages;i++){
  const n=obj.length;kids.push(n+' 0 R');
  const label=(s,y,size=11,f=1)=>'BT /F'+f+' '+size+' Tf 48 '+y+' Td <'+hex(s)+'> Tj ET\n';
  let out='0.04 0.2 0.25 rg 0 696 612 96 re f 1 1 1 rg\n'+label('Estado de cuenta semanal',741,20,2)+label((demo?'PRUEBA  /  ':'')+'MXN     '+(i+1)+' de '+pages,716)+'0.04 0.2 0.25 rg\n';
  lines.slice(i*36,i*36+36).forEach((s,j)=>{out+=label(s,661-j*16,11,/^(Total:|Saldo pendiente:)/.test(s)?2:1)});
  out+='0 .45 .42 rg 48 74 516 2 re f\n'+label('Control interno   /   Sin validez fiscal   /   No acredita pago',48,10);
  obj.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+(n+1)+' 0 R >>','<< /Length '+out.length+' >>\nstream\n'+out+'endstream');
 }
 obj[2]='<< /Type /Pages /Count '+pages+' /Kids ['+kids.join(' ')+'] >>';
 let data='%PDF-1.4\n',refs='0000000000 65535 f \n';
 for(let n=1;n<obj.length;n++){refs+=String(data.length).padStart(10,'0')+' 00000 n \n';data+=n+' 0 obj\n'+obj[n]+'\nendobj\n'}
 const pos=data.length;
 return Buffer.from(data+'xref\n0 '+obj.length+'\n'+refs+'trailer\n<< /Size '+obj.length+' /Root 1 0 R >>\nstartxref\n'+pos+'\n%%EOF\n');
}
