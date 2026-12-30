import { useLayoutEffect, useRef } from 'react';

/** Exact critically damped spring. Positions and velocity survive retargeting. */
export class Spring {
  velocity = 0;
  target: number;
  constructor(public value: number) { this.target = value; }
  snap(value: number) {
    this.target = this.value = value;
    this.velocity = 0;
  }
  step(dt: number, frequency: number) {
    const gap = this.value - this.target;
    const c = this.velocity + frequency * gap;
    const decay = Math.exp(-frequency * dt);
    this.value = this.target + (gap + c * dt) * decay;
    this.velocity = (this.velocity - frequency * c * dt) * decay;
    if (Math.abs(this.value - this.target) < .06 && Math.abs(this.velocity) < 1) {
      this.snap(this.target);
      return false;
    }
    return true;
  }
}

export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let flight: { slug: string; tile: HTMLElement; from: DOMRect; expiry: number; library: boolean; destination?: HTMLElement; stop?:()=>void } | undefined;
// A one-shot intent from an actual sidebar click (including keyboard activation).
// No pointerdown/navigation or transport behavior changes; Library/Home origins
// explicitly supersede it. The clicked row already owns a warmed flat cover.
let sidebarSelection: { slug: string; warmedArt: string; expires: number } | undefined;
let sidebarSwap: { stop: () => void } | undefined;
export function markSidebarSelection(slug: string, warmedArt: string) {
  sidebarSelection = { slug, warmedArt, expires: performance.now()+1200 };
}
function cancelSidebarSwap() {
  const active = sidebarSwap;
  sidebarSwap = undefined;
  active?.stop();
}
export function leaveCard(link: HTMLElement, slug: string) {
  sidebarSelection = undefined;
  cancelSidebarSwap();
  cancelFlight();
  const cover = link.querySelector<HTMLElement>('.cover');
  if (!cover || reduced()) return;
  const from = cover.getBoundingClientRect();
  if (!from.width || from.bottom < 0 || from.top > innerHeight) return;
  const tile = cover.cloneNode(true) as HTMLElement;
  tile.classList.add('travel-cover');
  tile.setAttribute('aria-hidden','true');
  Object.assign(tile.style, { left: from.left+'px', top: from.top+'px', width: from.width+'px', height: from.height+'px' });
  const library=!!link.closest('main.library');
  if(library)Object.assign(tile.style,{transformOrigin:'center',willChange:'transform,opacity',boxShadow:'0 12px 28px #0003'});
  document.body.append(tile);
  flight = { slug, tile, from, library, expiry: window.setTimeout(cancelFlight, 1200) };
}
export function cancelFlight() {
  if (!flight) return;
  const active=flight;
  flight = undefined;
  clearTimeout(active.expiry);
  active.destination?.style.removeProperty('opacity');
  active.stop?.();
  active.tile.remove();
}

let previous: { slug: string; art: string } | undefined;
export function arriveCover(slug: string, art: string, url: string, minimized: boolean) {
  const old = previous;
  const selection = sidebarSelection;
  sidebarSelection = undefined;
  cancelSidebarSwap();
  if (flight && flight.slug !== slug) cancelFlight();
  const target = document.querySelector<HTMLElement>(minimized ? '.mini-open .cover' : '.bar-song .cover');
  if (!target) { cancelFlight(); return; }
  if (!minimized && !flight && selection?.slug === slug && selection.expires >= performance.now()) {
    // Commit the requested artwork in this paint. A warmed sidebar cover has
    // already been drawn; do not await a second decode or force layout here.
    const warmed = selection.warmedArt === art.trim();
    previous = { slug, art };
    target.style.setProperty('--art', art);
    if (warmed && old && old.slug !== slug && !reduced() && target.parentElement) {
      // Paint-only crossfade: new artwork is visible underneath from the first
      // frame, no 390ms slide or geometry measurement. A rapid new selection
      // or navigation removes this outgoing layer immediately.
      const outgoing = document.createElement('span');
      outgoing.className = 'cover outgoing-cover';
      outgoing.dataset.sidebarSwap = '';
      outgoing.setAttribute('aria-hidden', 'true');
      outgoing.style.setProperty('--art', old.art);
      Object.assign(outgoing.style, { inset:'0', width:'100%', height:'100%' });
      target.parentElement.append(outgoing);
      const animation = outgoing.animate([{opacity:.72},{opacity:0}],{duration:140,easing:'ease-out',fill:'both'});
      let fallback: number;
      const active = { stop: () => {
        window.clearTimeout(fallback);
        animation.onfinish = animation.oncancel = null;
        animation.cancel();
        outgoing.remove();
      } };
      sidebarSwap = active;
      const finish = () => { if (sidebarSwap === active) cancelSidebarSwap(); };
      animation.onfinish = animation.oncancel = finish;
      fallback = window.setTimeout(finish, 240);
    }
    // An assigned CSS URL is not proof that the image loaded. Verify both
    // warm-looking and cold tiles without gating the visible handoff. A stale
    // failure must never overwrite a newer target or cancel its Library flight.
    const image = new Image();
    image.src = url;
    void image.decode().catch(() => {
      if(target.isConnected && !target.closest('[hidden]') && previous?.slug===slug && previous.art===art && target.style.getPropertyValue('--art').trim()===art.trim()) {
        const fallback = 'linear-gradient(var(--deep),var(--accent))';
        previous = {slug,art:fallback};
        target.style.setProperty('--art',fallback);
      }
    });
    return;
  }
  const image = new Image();
  image.src = url;
  if (old) target.style.setProperty('--art',old.art);
  const libraryFlight=flight?.library && flight.slug===slug && !minimized?flight:undefined;
  if(libraryFlight){
    libraryFlight.destination=target;
    target.style.opacity='0';
  }
  void image.decode().then(() => {
    if (!target.isConnected || target.closest('[hidden]')) {
      if(libraryFlight && flight===libraryFlight)cancelFlight();
      return;
    }
    previous = {slug,art};
    target.style.setProperty('--art',art);
    animateCover(target,slug,old);
  }).catch(() => {
    if (!target.isConnected) return;
    target.style.setProperty('--art','linear-gradient(var(--deep),var(--accent))');
    cancelFlight();
  });
}
function cinematicLibraryFlight(tile:HTMLElement,from:DOMRect,dest:DOMRect) {
  // Every Library card travels through the real visible application centre.
  // The two cubic Béziers share a tangent and velocity at the waypoint, so
  // the print flows through the centre instead of stopping there.
  const sx=from.left+from.width/2,sy=from.top+from.height/2;
  const viewport=window.visualViewport;
  const centre={x:(viewport?viewport.offsetLeft+viewport.width/2:innerWidth/2)-sx,
    y:(viewport?viewport.offsetTop+viewport.height/2:innerHeight/2)-sy};
  const dock={x:dest.left+dest.width/2-sx,y:dest.top+dest.height/2-sy};
  const lifted={x:0,y:-9},liftEnd=.09,waypoint=.46;
  const firstSpan=waypoint-liftEnd,secondSpan=1-waypoint;
  const inX=centre.x-lifted.x,inY=centre.y-lifted.y;
  const outX=dock.x-centre.x,outY=dock.y-centre.y;
  const inLength=Math.hypot(inX,inY)||1,outLength=Math.hypot(outX,outY)||1;
  let tx=inX/inLength+outX/outLength,ty=inY/inLength+outY/outLength;
  if(Math.hypot(tx,ty)<.15){tx=-outY/outLength;ty=outX/outLength;}
  const tangentLength=Math.hypot(tx,ty)||1;
  tx/=tangentLength;ty/=tangentLength;
  const speed=Math.min(1050,.85*inLength/firstSpan,.85*outLength/secondSpan);
  const before={x:centre.x-tx*speed*firstSpan/3,y:centre.y-ty*speed*firstSpan/3};
  const after={x:centre.x+tx*speed*secondSpan/3,y:centre.y+ty*speed*secondSpan/3};
  const endScale=Math.min(dest.width/from.width,dest.height/from.height);
  const clamp=(t:number)=>Math.min(1,Math.max(0,t));
  const ease=(t:number)=>t*t*(3-2*t);
  const bezier=(a:{x:number;y:number},b:{x:number;y:number},c:{x:number;y:number},d:{x:number;y:number},t:number)=>{
    const u=1-t;
    return {x:u*u*u*a.x+3*u*u*t*b.x+3*u*t*t*c.x+t*t*t*d.x,
      y:u*u*u*a.y+3*u*u*t*b.y+3*u*t*t*c.y+t*t*t*d.y};
  };
  // Include the precise centre offset in the dense compositor keyframes.
  const offsets=[...new Set([...Array.from({length:61},(_,i)=>i/60),liftEnd,waypoint])].sort((a,b)=>a-b);
  const frames:Keyframe[]=offsets.map(t=>{
    const position=t<=liftEnd?{x:0,y:lifted.y*ease(t/liftEnd)}:
      t<=waypoint?bezier(lifted,lifted,before,centre,(t-liftEnd)/firstSpan):
      bezier(centre,after,dock,dock,(t-waypoint)/secondSpan);
    // Lift intact, keep its full square at the exact centre, and only shrink
    // smoothly during the second half of the same 820ms journey.
    const raised=1+.015*ease(clamp(t/liftEnd));
    const size=raised+(endScale-raised)*ease(clamp((t-waypoint)/secondSpan));
    const opacity=1-ease(clamp((t-.86)/.14));
    return {offset:t,transform:`translate3d(${position.x}px,${position.y}px,0) scale(${size})`,opacity};
  });
  const options:KeyframeAnimationOptions={duration:820,easing:'linear'};
  // The player destination contains the print, not the editorial card's text.
  // Fade only the clone's labels before docking; never distort the artwork.
  const labels=Array.from(tile.querySelectorAll<HTMLElement>('.cover-title,.cover-stem'))
    .map(label=>label.animate([{opacity:1},{opacity:0}],{duration:180,easing:'ease-out',fill:'forwards'}));
  return {animation:tile.animate(frames,options),labels,options,endScale};
}

function animateCover(target:HTMLElement,slug:string,old:typeof previous) {
  if (reduced()) { cancelFlight(); return; }
  const dest = target.getBoundingClientRect();
  const options = {duration: 390, easing:'cubic-bezier(.2,.8,.22,1)'};
  if(flight?.library && flight.slug===slug && !target.closest('.mini') && dest.width){
    const active=flight;
    clearTimeout(active.expiry);
    const {animation,labels,options:travel}=cinematicLibraryFlight(active.tile,active.from,dest);
    // Both layers use the same clock and fade only when the print is near its dock.
    const reveal=target.animate([{opacity:0,offset:0},{opacity:0,offset:.86,easing:'ease-in-out'},{opacity:1,offset:1}],{...travel,fill:'both'});
    const onResize=()=>animation.cancel();
    window.addEventListener('resize',onResize,{once:true});
    active.stop=()=>{
      window.removeEventListener('resize',onResize);
      reveal.cancel();
      for(const label of labels)label.cancel();
      animation.cancel();
    };
    const finish=()=>{if(flight===active)cancelFlight()};
    animation.onfinish=animation.oncancel=finish;
    return;
  }
  if (flight && flight.slug === slug && !target.closest(".mini") && dest.width) {
    const {tile, from} = flight;
    const x = dest.left - from.left, y = dest.top - from.top;
    const scale = dest.width / from.width;
    const animation = tile.animate([
      {transform:'none'},
      {transform:'translate3d('+x+'px,'+y+'px,0) scale('+scale+')',offset:.86},
      {transform:'translate3d('+x+'px,'+y+'px,0) scale('+scale+')',opacity:0}
    ],options);
    target.animate([{opacity:0},{opacity:0,offset:.64},{opacity:1}],options);
    const onResize = () => animation.cancel();
    window.addEventListener('resize',onResize,{once:true});
    const finish = () => {
      window.removeEventListener('resize',onResize);
      if (flight?.tile === tile) cancelFlight();
    };
    animation.onfinish = animation.oncancel = finish;
  } else if (old && old.slug !== slug && dest.width) {
    const outgoing = document.createElement('span');
    outgoing.className = 'cover outgoing-cover';
    outgoing.style.setProperty('--art',old.art);
    outgoing.setAttribute('aria-hidden','true');
    target.parentElement!.append(outgoing);
    outgoing.style.left = target.offsetLeft+'px';
    outgoing.style.top = target.offsetTop+'px';
    target.animate([{transform:'translateX(100%)'},{transform:'none'}],options);
    const animation = outgoing.animate([{transform:'none'},{transform:'translateX(-100%)'}],options);
    animation.onfinish = animation.oncancel = () => outgoing.remove();
  }
}

// Keep the spring above the routed pages, so a click during a transition
// redirects the existing motion without replaying an entrance animation.
export function usePageMotion(page: string) {
  const axis = useRef(new Spring(0));
  const last = useRef(page);
  useLayoutEffect(() => {
    const from = last.current;
    last.current = page;
    const node = document.querySelector<HTMLElement>('.app > main.page');
    const spring = axis.current;
    if (!node || reduced() || from === page) { spring.snap(0); return; }
    const order = ['home','library','playlists','feed','discover','art','song'];
    const direction = order.indexOf(page) < order.indexOf(from) ? -1 : 1;
    if (spring.value === 0 && spring.velocity === 0) spring.value = direction * 10;
    else spring.velocity = spring.velocity * .4 + direction * 180;
    let id = 0, lastTime = performance.now();
    const clear = () => { node.style.removeProperty('translate'); };
    const tick = (time:number) => {
      const moving = spring.step(Math.max(0, time-lastTime)/1000, 26);
      lastTime = time;
      if (!moving) { clear(); return; }
      node.style.translate = spring.value.toFixed(2)+'px 0';
      id = requestAnimationFrame(tick);
    };
    tick(lastTime);
    return () => { cancelAnimationFrame(id); clear(); };
  }, [page]);
}
