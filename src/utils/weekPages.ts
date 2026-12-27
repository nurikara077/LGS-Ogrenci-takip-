export const PAGE_SIZE=500;

export function weekOffset(value:unknown):number {
 if(typeof value!=='number'||!Number.isSafeInteger(value)||value<0||value>2147483647||value%PAGE_SIZE!==0)
  throw new Error('Invalid week offset');
 return value;
}

type Page<T>={tasks:T[];taskCount:number};
export async function loadWeek<T extends {id:string}>(
 read:(offset:number)=>Promise<Page<T>>, signal:AbortSignal
):Promise<Page<T>> {
 const tasks:T[]=[];
 const seen=new Set<string>();
 let total:number|undefined;
 do {
  signal.throwIfAborted();
  const page=await read(tasks.length);
  signal.throwIfAborted();
  total??=page.taskCount;
  if(!Number.isSafeInteger(total)||total<0||page.taskCount!==total||
     page.tasks.length!==Math.min(PAGE_SIZE,total-tasks.length))
   throw new Error('Week changed during paging');
  for(const task of page.tasks){
   if(seen.has(task.id))throw new Error('Duplicate weekly task');
   seen.add(task.id);
   tasks.push(task);
  }
 } while(tasks.length<total);
 return {tasks,taskCount:total};
}
