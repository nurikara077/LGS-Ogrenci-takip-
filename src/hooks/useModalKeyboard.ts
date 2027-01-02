import {useLayoutEffect,useRef} from 'react';

const selector='button,input:not([type="hidden"]),select,textarea,a[href],[tabindex],[contenteditable="true"]';
export function useModalKeyboard<T extends HTMLElement>(open:boolean, close:()=>void, busy=false) {
  const ref=useRef<T>(null);
  const latest=useRef({close,busy});
  useLayoutEffect(()=>{latest.current={close,busy};});
  useLayoutEffect(()=>{
    const panel=ref.current;
    if(!open || !panel)return;
    const opener=document.activeElement;
    const controls=()=>Array.from<HTMLElement>(panel.querySelectorAll<HTMLElement>(selector)).filter(el=>
      !el.matches(':disabled') && el.tabIndex>=0 && !el.closest('[inert],[hidden]') &&
      el.getClientRects().length && getComputedStyle(el).visibility==='visible');
    const focusFirst=()=> (controls()[0]??panel).focus();
    focusFirst();
    function handle(e:KeyboardEvent){
      if(e.defaultPrevented || e.isComposing || !panel)return;
      const target=document.activeElement;
      const nested=target?.closest('[role="dialog"],dialog');
      if(nested && nested!==panel && !nested.contains(panel))return;
      if(e.key==='Escape'){
        e.preventDefault();
        if(!latest.current.busy)latest.current.close();
      }else if(e.key==='Tab'){
        const items=controls();
        const first=items[0], last=items[items.length-1];
        if(!first || !panel.contains(target) || target===panel ||
          target===(e.shiftKey?first:last)){
          e.preventDefault();
          ((e.shiftKey?last:first)??panel).focus();
        }
      }
    }
    window.addEventListener('keydown',handle);
    return ()=>{
      window.removeEventListener('keydown',handle);
      if(opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  },[open]);
  return ref;
}
