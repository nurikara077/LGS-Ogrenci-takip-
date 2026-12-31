export type DurationTotals={minutes:number;studyCount:number;missingMinutes?:number};
export function durationText({minutes,studyCount,missingMinutes=0}:DurationTotals){
 if(!studyCount)return 'Çalışma kaydı yok';
 if(missingMinutes===studyCount)return 'Süre girilmedi';
 return minutes+' dk'+(missingMinutes?' · '+missingMinutes+' kayıtta süre eksik':'');
}
export function recordedDuration(minutes:number,rows:readonly {minutesMissing?:boolean}[]){
 return durationText({minutes,studyCount:rows.length,missingMinutes:rows.filter(r=>r.minutesMissing).length});
}
export function durationPercent(target:number,actual:number,incomplete:boolean){
 return incomplete||target<=0?null:Math.min(100,Math.floor(actual*100/target));
}
