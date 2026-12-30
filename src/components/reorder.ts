import type {PointerEvent as ReactPointer} from 'react';

// Keep the DOM order stable until release. Row centers are measured once in scroll coordinates.
export function dragRow(e:ReactPointer<HTMLButtonElement>,commit:(from:number,to:number)=>void){
  if(e.button!==0||!e.isPrimary)return;
  const grip=e.currentTarget, row=grip.closest('li')!, list=row.parentElement!;
  const rows=Array.from(list.children) as HTMLElement[], from=rows.indexOf(row);
  if(rows.length<2)return;
  e.preventDefault();
  let scroller=list.parentElement!;
  while(scroller!==document.body && !/auto|scroll/.test(getComputedStyle(scroller).overflowY))scroller=scroller.parentElement!;
  const root=scroller===document.body;
  if(root)scroller=document.documentElement;
  const start=scroller.scrollTop, y0=e.clientY;
  const boxes=rows.map(r=>r.getBoundingClientRect()), centers=boxes.map(b=>b.top+b.height/2);
  const rect=scroller.getBoundingClientRect(), top=root?70:rect.top, bottom=root?innerHeight-(document.querySelector('.mini')?80:0):rect.bottom;
  let y=y0,to=from, frame=0, last=performance.now();
  const id=e.pointerId;
  grip.setPointerCapture(id);
  row.classList.add('dragging');
  list.classList.add('dragging-rows');
  const draw=(time:number)=>{
    const speed=Math.max(-1,Math.min(1,y<top+76?(y-top-76)/76:y>bottom-76?(y-bottom+76)/76:0));
    if(speed)scroller.scrollTo({top:scroller.scrollTop+speed*Math.min(70,Math.max(0,time-last))*1.55,behavior:'instant'});
    last=time;
    const dy=y-y0+scroller.scrollTop-start;
    row.style.transform='translate3d(0,'+dy+'px,0)';
    const center=centers[from]+dy;
    let next=0,end=rows.length-1;
    while(next<end){
      const mid=(next+end)>>1;
      if(center>(centers[mid]+centers[mid+1])/2)next=mid+1;
      else end=mid;
    }
    if(next===to)return;
    rows[to].classList.remove('drop-before','drop-after');
    to=next;
    if(to!==from)rows[to].classList.add(to<from?'drop-before':'drop-after');
  };
  const tick=(time:number)=>{if(!row.isConnected){finish();return}draw(time);frame=requestAnimationFrame(tick)};
  function move(ev:PointerEvent){if(ev.pointerId===id&&ev.isPrimary&&(ev.buttons||ev.type==='pointerup'))y=ev.clientY}
  function finish(ev?:Event){
    cancelAnimationFrame(frame);
    if(ev?.type==='pointerup'){move(ev as PointerEvent);draw(performance.now())}
    rows[to].classList.remove('drop-before','drop-after');
    row.style.transition='none';row.style.transform='';
    row.classList.remove('dragging');
    requestAnimationFrame(()=>{row.style.transition=''});
    list.classList.remove('dragging-rows');
    grip.removeEventListener('pointermove',move);
    for(const name of ['pointerup','pointercancel','lostpointercapture'])grip.removeEventListener(name,finish);
    window.removeEventListener('blur',finish);window.removeEventListener('keydown',escape);
    if(grip.hasPointerCapture(id))grip.releasePointerCapture(id);
    if(ev?.type==='pointerup'&&from!==to&&rows.every((r,i)=>list.children[i]===r))commit(from,to);
  }
  function escape(ev:KeyboardEvent){if(ev.key==='Escape')finish()}
  grip.addEventListener('pointermove',move);
  for(const name of ['pointerup','pointercancel','lostpointercapture'])grip.addEventListener(name,finish);
  window.addEventListener('blur',finish);window.addEventListener('keydown',escape);
  frame=requestAnimationFrame(tick);
}
