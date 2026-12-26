/* Progressive enhancement only. Base content is visible without scripts.
   One finite entrance per selected element; no scroll handlers, timers,
   network, persistent frame loops, inline styles or navigation interception. */
(() => {
  if(!('IntersectionObserver' in window)||typeof window.matchMedia!=='function')return;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const groups=[
    ['.hero-copy',0],['.device-figure',0],['.phone-figure',0],
    ['.feature-item',1],['.versions h2',0],['.platform-badge',1],
    ['.reading-head',0],['.doc-row',1]
  ];
  const entries=new Set();
  for(const [selector,stagger] of groups){
    const fromParent=new Map();
    document.querySelectorAll(selector).forEach(el=>{
      if(entries.has(el))return;
      entries.add(el);
      if(stagger){
        const parent=el.parentElement;
        const index=fromParent.get(parent)||0;
        fromParent.set(parent,index+1);
        el.dataset.motionDelay=String(Math.min(index,3));
      }
    });
  }
  if(!entries.size)return;
  const seen=new WeakSet();
  const playing=new Set();
  let observer=null;
  function clear(el){
    el.classList.remove('motion-enter');playing.delete(el);
  }
  function stop(){
    if(observer){observer.disconnect();observer=null;}
    playing.forEach(clear);playing.clear();
  }
  function start(){
    if(reduced.matches||document.hidden||observer)return;
    const pending=[...entries].filter(el=>!seen.has(el));
    if(!pending.length)return;
    observer=new IntersectionObserver(records=>{
      if(reduced.matches||document.hidden){stop();return;}
      for(const record of records){
        if(!record.isIntersecting)continue;
        const el=record.target;
        if(!seen.has(el)){
          seen.add(el);
          // Never disturb keyboard focus, active selection or disabled form controls.
          if(!el.matches(':focus-within')&&!el.closest('#appointment-form')){
            playing.add(el);el.classList.add('motion-enter');
          }
        }
        if(observer)observer.unobserve(el);
        entries.delete(el);
      }
      if(!entries.size&&observer){observer.disconnect();observer=null;}
    },{threshold:.08,rootMargin:'0px 0px -3% 0px'});
    pending.forEach(el=>observer.observe(el));
  }
  // Delegated event cleanup; CSS durations are bounded even if animationend
  // is omitted by a browser. No content relies on the transient class.
  document.addEventListener('animationend',e=>{if(['lightRise','lightSolid'].includes(e.animationName)&&playing.has(e.target))clear(e.target);});
  document.addEventListener('animationcancel',e=>{if(['lightRise','lightSolid'].includes(e.animationName)&&playing.has(e.target))clear(e.target);});
  document.addEventListener('focusin',e=>{playing.forEach(el=>{if(el.contains(e.target))clear(el);});});
  const preferenceChanged=()=>{if(reduced.matches)stop();else start();};
  if(reduced.addEventListener)reduced.addEventListener('change',preferenceChanged);
  else if(reduced.addListener)reduced.addListener(preferenceChanged);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else start();});
  window.addEventListener('pagehide',stop);
  window.addEventListener('pageshow',start);
  start();
})();

/* Glass-control light and spring cues, plus one finite rigid laptop entrance.
   No click interception, network, timers or frame loops; CSS provides the
   first-paint fallback and reduced-preference behaviour. */
(()=>{
  if(typeof window.matchMedia!=='function')return;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const transparency=window.matchMedia('(prefers-reduced-transparency: reduce)');
  const fine=window.matchMedia('(hover: hover) and (pointer: fine)');
  const coarse=window.matchMedia('(pointer: coarse)');
  const controls=[...document.querySelectorAll('.button,.telegram-button,.platform-badge,.ios-demo-control,.ios-ab-button')];
  const pressed=new Set();
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const attr=(el,key,value)=>{const s=String(value);if(el.dataset[key]!==s)el.dataset[key]=s;};
  function light(el,ev){
    if(reduced.matches||transparency.matches||document.hidden)return;
    const r=el.getBoundingClientRect();if(!r.width||!r.height)return;
    attr(el,'glassX',clamp(Math.round((ev.clientX-r.left)/r.width*6),0,6));
    attr(el,'glassY',clamp(Math.round((ev.clientY-r.top)/r.height*3),0,3));
  }
  function clearLight(el){delete el.dataset.glassX;delete el.dataset.glassY;}
  function press(el){if(reduced.matches)return;pressed.add(el);attr(el,'glassPressed','true');}
  function release(el){pressed.delete(el);delete el.dataset.glassPressed;}
  function releaseAll(){pressed.forEach(release);pressed.clear();}
  for(const control of controls){
    control.addEventListener('pointerenter',ev=>{if(fine.matches)light(control,ev);});
    control.addEventListener('pointermove',ev=>{if(fine.matches||pressed.has(control))light(control,ev);},{passive:true});
    control.addEventListener('pointerleave',()=>{clearLight(control);release(control);});
    control.addEventListener('pointerdown',ev=>{if(ev.isPrimary===false||ev.button!==0)return;light(control,ev);press(control);},{passive:true});
    control.addEventListener('keydown',ev=>{if(ev.key==='Enter'||((ev.key===' '||ev.key==='Spacebar')&&control.tagName==='BUTTON'))press(control);});
    control.addEventListener('keyup',ev=>{if(ev.key==='Enter'||ev.key===' '||ev.key==='Spacebar')release(control);});
    control.addEventListener('blur',()=>{release(control);clearLight(control);});
  }
  document.addEventListener('pointerup',releaseAll,{passive:true});document.addEventListener('pointercancel',releaseAll,{passive:true});window.addEventListener('blur',releaseAll);
  const laptops=[];
  for(const figure of document.querySelectorAll('.device-figure')){
    const shell=figure.querySelector('.laptop');if(!shell||!shell.querySelector('.screen--photo img'))continue;
    const state={figure,shell,visible:false,seen:false};laptops.push(state);
    function pose(x,y){
      if(!state.visible||document.hidden||reduced.matches||shell.classList.contains('laptop-intro'))return;
      if(x===0&&y===0){rest(state);return;}
      attr(shell,'lapX',x);attr(shell,'lapY',y);attr(shell,'lapActive','true');
    }
    state.pose=pose;
    shell.addEventListener('animationend',ev=>{if(ev.animationName==='laptop-arrive'){shell.classList.remove('laptop-intro');if(coarse.matches)scrollPose(state);}});
    shell.addEventListener('animationcancel',ev=>{if(ev.animationName==='laptop-arrive')shell.classList.remove('laptop-intro');});
    figure.addEventListener('pointermove',ev=>{
      if(!fine.matches||!state.visible||reduced.matches||document.hidden||shell.classList.contains('laptop-intro'))return;
      const r=figure.getBoundingClientRect();if(!r.width||!r.height)return;
      const width=shell.offsetWidth,left=r.left+r.width/2-width/2,top=r.top;
      pose(clamp(Math.round((.5-(ev.clientY-top)/Math.max(1,shell.offsetHeight))*4),-2,2),clamp(Math.round(((ev.clientX-left)/Math.max(1,width)-.5)*4),-2,2));
    },{passive:true});
    figure.addEventListener('pointerleave',()=>{if(fine.matches)rest(state);});
  }
  function rest(state){const s=state.shell;delete s.dataset.lapX;delete s.dataset.lapY;delete s.dataset.lapActive;}
  function stop(state){state.shell.classList.remove('laptop-intro');rest(state);}
  function scrollPose(state){
    if(!coarse.matches||!state.visible||document.hidden||reduced.matches||state.shell.classList.contains('laptop-intro'))return;
    const r=state.figure.getBoundingClientRect(),at=(r.top+r.height*.46)/Math.max(1,window.innerHeight);
    state.pose(0,clamp(Math.round((.53-at)*4),-2,2));
  }
  if(laptops.length&&'IntersectionObserver' in window){
    const observer=new IntersectionObserver(entries=>{for(const entry of entries){const state=laptops.find(item=>item.figure===entry.target);if(!state)continue;state.visible=entry.isIntersecting&&entry.intersectionRatio>=.12;if(!state.visible){stop(state);continue;}if(!state.seen&&!reduced.matches&&!document.hidden){state.seen=true;state.shell.classList.add('laptop-intro');}else if(coarse.matches)scrollPose(state);}}, {threshold:[0,.12,.4]});
    laptops.forEach(state=>observer.observe(state.figure));
    window.addEventListener('scroll',()=>{for(const state of laptops)scrollPose(state);},{passive:true});
  }
  function stopAll(){releaseAll();controls.forEach(clearLight);laptops.forEach(stop);}
  function listen(media,fn){if(media.addEventListener)media.addEventListener('change',fn);else if(media.addListener)media.addListener(fn);}
  listen(reduced,()=>{if(reduced.matches)stopAll();else laptops.forEach(scrollPose);});
  listen(transparency,()=>{if(transparency.matches)controls.forEach(clearLight);});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAll();});window.addEventListener('pagehide',stopAll);
})();
