// Verified against the 2027 official ÖSYM calendar on 2026-12-16.
// https://osym.gov.tr/Sayfa/SinavTakvimi/tr-TR
export const YKS_2027 = {tyt:'2027-06-19',ayt:'2027-06-20',ydt:'2027-06-20'} as const;
function daysBetween(a:string,b:string){
 const start=new Date(a+'T00:00:00Z'),end=new Date(b+'T00:00:00Z');
 if(!Number.isFinite(start.valueOf())||start.toISOString().slice(0,10)!==a)return null;
 return Math.round((end.valueOf()-start.valueOf())/86400000);
}
export function getYksCountdown(today:string){
 const session=today<=YKS_2027.tyt?'TYT':'AYT / YDT';
 const target=session==='TYT'?YKS_2027.tyt:YKS_2027.ayt;
 const remaining=daysBetween(today,target);
 return {session,target,remaining:remaining===null?null:Math.max(0,remaining),label:remaining===null?'Sınav tarihi':remaining<0?'YKS tarihi geçti':remaining===0?`${session} bugün`:`${session} sınavına kalan`};
}
