export function makePdf():Uint8Array{
 const stream=['BT /F1 10 Tf 10 700 Td (No) Tj ET','BT /F1 10 Tf 70 700 Td (Ad Soyad) Tj ET','BT /F1 10 Tf 270 700 Td (Yabanci Dil D) Tj ET','BT /F1 10 Tf 400 700 Td (Yabanci Dil Y) Tj ET','BT /F1 10 Tf 10 670 Td (001) Tj ET','BT /F1 10 Tf 70 670 Td (Ali Kaya) Tj ET','BT /F1 10 Tf 290 670 Td (70) Tj ET','BT /F1 10 Tf 420 670 Td (5) Tj ET'].join('\n');
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
 let pdf='%PDF-1.4\n';const offsets=[0];objects.forEach((obj,i)=>{offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';});
 const xref=pdf.length;pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n';for(const offset of offsets.slice(1))pdf+=String(offset).padStart(10,'0')+' 00000 n \n';pdf+='trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 return new TextEncoder().encode(pdf);
}
