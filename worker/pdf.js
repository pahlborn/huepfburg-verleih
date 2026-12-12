// A4 text PDF with embedded pagination and a WinAnsi standard font.
function pdf(paragraphs) {
  const lines=[]
  for(const p of paragraphs){
    const words=String(p||'').trim().split(/\s+/)
    let line=''
    for(const word of words){
      if(line.length+word.length>84){lines.push(line);line=''}
      line+=(line?' ':'')+word
    }
    lines.push(line)
  }
  const objects=[]
  const add=body=>(objects.push(body),objects.length)
  add('<< /Type /Catalog /Pages 2 0 R >>');add('')
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')
  const ids=[]
  for(let pos=0;pos<lines.length;pos+=51){
    const escape=text=>text.replace(/[–—]/g,'-').replace(/€/g,'EUR').replace(/[^\x20-\xff]/g,' ').replace(/[()\\]/g,'\\$&')
    const stream='BT /F1 11 Tf 14 TL 44 797 Td '+lines.slice(pos,pos+51).map(l=>'('+escape(l)+') Tj T*').join('\n')+' ET'
    const content=add('<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream')
    ids.push(add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents '+content+' 0 R >>'))
  }
  objects[1]='<< /Type /Pages /Count '+ids.length+' /Kids ['+ids.map(id=>id+' 0 R').join(' ')+'] >>'
  let out='%PDF-1.4\n';const offsets=[]
  objects.forEach((v,i)=>{offsets.push(out.length);out+=(i+1)+' 0 obj\n'+v+'\nendobj\n'})
  const start=out.length
  out+='xref\n0 '+(objects.length+1)+'\n0000000000 65535 f \n'+offsets.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+(objects.length+1)+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF'
  return btoa(out)
}
module.exports={pdf}
