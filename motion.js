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

/* Device tilt, with an explicit optional Safari permission gesture.
   Sensor values exist only in this page's transient animation state.
   No logging, storage, network or automatic permission prompts. */
(()=>{
  if(!window.isSecureContext||!('DeviceOrientationEvent' in window)||!('IntersectionObserver' in window)||typeof window.matchMedia!=='function')return;
  const coarse=window.matchMedia('(pointer: coarse)');
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const model=document.querySelector('.device-figure .laptop')||document.querySelector('[data-ios-demo-stage]');
  if(!model)return;
  const isPhone=model.matches('[data-ios-demo-stage]');
  const permissionAPI=typeof window.DeviceOrientationEvent.requestPermission==='function';
  let permission=permissionAPI?'unknown':'implicit';
  let pageActive=true,visible=false,listening=false,base=null,last=0,noDataTimer=0;
  let offer=false,unavailable=false,note=null,trigger=null,status=null;
  let fx=0,fy=0;
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const shortest=(n)=>((n+540)%360)-180;
  const allowed=()=>coarse.matches&&!reduced.matches;
  const eligible=()=>pageActive&&visible&&!document.hidden&&allowed();
  function neutral(){
    delete model.dataset.tiltActive;delete model.dataset.tiltX;delete model.dataset.tiltY;
    base=null;fx=fy=0;last=0;
  }
  function clearTimer(){if(noDataTimer){clearTimeout(noDataTimer);noDataTimer=0;}}
  function ensureAffordance(){
    if(note)return true;
    const caption=model.closest('figure')?.querySelector('figcaption');
    if(!caption)return false;
    note=document.createElement('span');
    note.className='tilt-permission-note';note.hidden=true;
    trigger=document.createElement('button');
    trigger.type='button';trigger.className='tilt-permission-trigger';
    trigger.textContent='Коснитесь корпуса, чтобы разрешить наклон.';
    trigger.setAttribute('aria-label','Разрешить доступ к датчику наклона для анимации модели');
    trigger.addEventListener('click',askPermission);
    status=document.createElement('span');
    status.className='tilt-permission-status';status.hidden=true;
    status.setAttribute('role','status');status.setAttribute('aria-live','polite');
    note.append(trigger,status);caption.append(note);
    return true;
  }
  function refreshAffordance(){
    const ask=permissionAPI&&eligible()&&permission==='unknown'&&offer&&!base;
    let message='';
    if(permissionAPI&&eligible()&&!ask){
      if(permission==='pending')message='Ожидаем разрешение на наклон…';
      else if(permission==='denied')message='Наклон не разрешён. Обычная анимация сохранена.';
      else if(unavailable)message='Датчик наклона недоступен. Обычная анимация сохранена.';
    }
    const show=ask||Boolean(message);
    if(!show){if(note)note.hidden=true;delete model.dataset.tiltRequest;return;}
    if(!ensureAffordance())return;
    note.hidden=false;trigger.hidden=!ask;status.hidden=ask;
    status.textContent=message;
    if(ask)model.dataset.tiltRequest='true';else delete model.dataset.tiltRequest;
  }
  function detach(){
    if(listening)window.removeEventListener('deviceorientation',orientation);
    listening=false;clearTimer();neutral();offer=false;refreshAffordance();
  }
  function angle(){return Number(window.screen?.orientation?.angle??window.orientation??0)||0;}
  function orientation(event){
    if(!listening)return;
    if(!eligible()){detach();return;}
    if(!Number.isFinite(event.beta)||!Number.isFinite(event.gamma))return;
    // Some Safari sessions already have permission and deliver events without
    // requesting anything. Valid data always wins over a permission hint.
    if(permissionAPI&&permission==='unknown')permission='granted';
    offer=false;unavailable=false;clearTimer();refreshAffordance();
    const a=angle();
    if(!base||base.angle!==a){
      base={beta:event.beta,gamma:event.gamma,angle:a};
      fx=fy=0;last=0;
      model.classList.remove('laptop-intro');
      model.querySelector('.ios-phone')?.classList.remove('intro-active');
      model.dataset.tiltX='0';model.dataset.tiltY='0';model.dataset.tiltActive='true';
      return;
    }
    const now=performance.now();if(now-last<33)return;last=now;
    const dx=shortest(event.gamma-base.gamma),dy=shortest(event.beta-base.beta);
    const radians=a*Math.PI/180;
    const x=clamp((-dy*Math.cos(radians)+dx*Math.sin(radians))*.48,-8,8);
    const y=clamp((dx*Math.cos(radians)+dy*Math.sin(radians))*.48,-8,8);
    fx+=.58*(x-fx);fy+=.58*(y-fy);
    const ix=String(Math.round(fx)),iy=String(Math.round(fy));
    if(model.dataset.tiltX!==ix)model.dataset.tiltX=ix;
    if(model.dataset.tiltY!==iy)model.dataset.tiltY=iy;
  }
  function attach(){
    if(!eligible()||listening||permission==='denied'||permission==='pending'){refreshAffordance();return;}
    listening=true;neutral();offer=false;unavailable=false;refreshAffordance();
    window.addEventListener('deviceorientation',orientation,{passive:true});
    // A short passive probe detects already-available data before offering an
    // explicit gesture. Other browsers keep the original silent fallback.
    const needsProbe=permissionAPI&&permission==='unknown';
    noDataTimer=setTimeout(()=>{
      noDataTimer=0;
      if(!listening||base)return;
      if(!eligible()){detach();return;}
      if(needsProbe&&permission==='unknown'){offer=true;refreshAffordance();return;}
      unavailable=permissionAPI&&permission==='granted';
      detach();
    },needsProbe?1200:4000);
  }
  function declinePermission(){
    permission='denied';offer=false;unavailable=false;detach();
  }
  function askPermission(event){
    // Calling requestPermission must happen synchronously in this deliberate
    // trusted tap/keyboard click, not in an observer, timer or unrelated click.
    if(!event.isTrusted||!permissionAPI||permission!=='unknown'||!offer||base||!eligible())return;
    permission='pending';offer=false;detach();
    let result;
    try{result=window.DeviceOrientationEvent.requestPermission();}catch(_){declinePermission();return;}
    Promise.resolve(result).then(value=>{
      // Only the explicit permission result can end this pending state.
      if(permission!=='pending')return;
      if(value!=='granted'){declinePermission();return;}
      permission='granted';unavailable=false;detach();attach();
    },()=>{if(permission==='pending')declinePermission();});
  }
  if(permissionAPI)model.addEventListener('click',event=>{
    const target=event.target;
    if(!(target instanceof Element)||target.closest('a,button,input,select,textarea,audio,[role="button"]'))return;
    // Treat the rendered phone body as one explicit tap surface. Its video
    // surface is included only when native controls have been replaced by
    // the separate, active custom controls; native media is never touched.
    if(isPhone){
      if(!target.closest('.ios-phone'))return;
      if(target.closest('video,.ios-video-pane')){
        const video=model.querySelector('video[data-ios-demo-video]');
        const controls=model.closest('figure')?.querySelector('[data-ios-demo-controls]');
        if(!video||video.controls||!controls||controls.hidden)return;
      }
    }else if(target.closest('video'))return;
    askPermission(event);
  });
  const observer=new IntersectionObserver(entries=>{
    const entry=entries.find(e=>e.target===model);
    if(!entry)return;
    const next=entry.isIntersecting&&entry.intersectionRatio>=.12;
    if(next===visible)return;
    visible=next;
    if(visible)attach();else detach();
  },{threshold:[0,.12]});
  observer.observe(model);
  const preferenceChanged=()=>{if(!allowed())detach();else attach();};
  for(const query of [coarse,reduced]){
    if(query.addEventListener)query.addEventListener('change',preferenceChanged);
    else if(query.addListener)query.addListener(preferenceChanged);
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)detach();else attach();});
  window.addEventListener('pagehide',()=>{pageActive=false;detach();});
  window.addEventListener('pageshow',()=>{pageActive=true;attach();});
})();
