/* One small interaction layer: reveal-once, native media controls, local A/B with switch isolation and explicit sound. */
(()=>{'use strict';
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 if('IntersectionObserver' in window&&!reduced.matches){const nodes=[...document.querySelectorAll('[data-reveal]')];let observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){entry.target.classList.add('seen');observer.unobserve(entry.target);}},{threshold:.08});for(const el of nodes){if(el.getBoundingClientRect().top<innerHeight)el.classList.add('seen');else observer.observe(el);}document.documentElement.classList.add('motion-ready');reduced.addEventListener?.('change',()=>{if(reduced.matches){observer.disconnect();document.documentElement.classList.remove('motion-ready');}});}
 const menu=document.querySelector('.header-menu');if(menu){menu.addEventListener('keydown',e=>{if(e.key==='Escape'){menu.open=false;menu.querySelector('summary').focus();}});menu.addEventListener('click',e=>{if(e.target.closest('a'))menu.open=false;});}
 // A direct link to a nested detail must reveal its target, including on load.
 function openHash(){let id;try{id=decodeURIComponent(location.hash.slice(1));}catch(_){return;}if(!id)return;const target=document.getElementById(id);if(!target)return;let changed=false;for(let el=target;el;el=el.parentElement){if(el.tagName==='DETAILS'&&!el.open){el.open=true;changed=true;}}if(changed)requestAnimationFrame(()=>target.scrollIntoView({block:'start',behavior:'instant'}));}
 openHash();addEventListener('hashchange',openHash);
 const players=[...document.querySelectorAll('[data-player]')];
 const clips={before:{src:'/v10/assets/ios-before.mp4',poster:'/v10/assets/before.webp'},after:{src:'/v10/assets/ios-after.mp4',poster:'/v10/assets/after.webp'}};
 players.forEach(box=>{
  const v=box.querySelector('video'),sound=box.querySelector('[data-sound]'),status=box.querySelector('[data-status]'),choices=[...box.querySelectorAll('[data-clip]')];if(!v||!sound)return;
  v.defaultMuted=true;v.muted=true;sound.hidden=false;let active='before',job=null,epoch=0;
  const paint=()=>{const on=!v.muted&&v.volume>0;sound.setAttribute('aria-pressed',String(on));sound.textContent=on?'Выкл. звук':'Вкл. звук';sound.disabled=!!job;};
  const note=text=>{if(status)status.textContent=text;};
  function silence(pause=true){if(job){job.sound=false;job.play=false;}v.muted=true;if(pause)v.pause();paint();}
  function tryPlay(){try{Promise.resolve(v.play()).catch(()=>{note('Нажмите кнопку воспроизведения в видео.');});}catch(_){note('Нажмите кнопку воспроизведения в видео.');}}
  sound.addEventListener('click',()=>{if(job)return;if(v.muted||v.volume===0){v.muted=false;if(v.volume===0)v.volume=1;paint();tryPlay();}else silence(false);});
  v.addEventListener('volumechange',paint);v.addEventListener('play',()=>{players.forEach(o=>{if(o!==box){const other=o.querySelector('video');if(other){other.muted=true;other.pause();}}});});
  function finish(ok){if(!job)return;const j=job;job=null;v.muted=!j.sound;if(!ok){v.muted=true;note('Не удалось сохранить позицию. Запись открыта с начала.');}else note('');paint();if(ok&&j.play)tryPlay();}
  function verify(){if(!job||v.currentSrc!==new URL(clips[active].src,location.href).href||v.readyState<1)return;const t=Math.min(job.time,Math.max(0,Number.isFinite(v.duration)?v.duration-.05:7.75));if(!v.seeking&&v.readyState>=2&&Math.abs(v.currentTime-t)<.14){finish(true);return;}if(!v.seeking&&job.attempts<4){job.attempts++;try{v.currentTime=t;}catch(_){}}}
  choices.forEach(button=>button.addEventListener('click',()=>{const key=button.dataset.clip;if(!clips[key]||key===active)return;const prior=job;const current=v.currentTime;const j={time:prior?prior.time:Math.max(0,Math.min(7.75,Number.isFinite(current)?current:0)),play:prior?prior.play:!v.paused,sound:prior?prior.sound:!v.muted&&v.volume>0,attempts:0,epoch:++epoch};v.pause();v.muted=true;job=j;active=key;choices.forEach(c=>c.setAttribute('aria-pressed',String(c===button)));v.poster=clips[key].poster;v.src=clips[key].src;v.preload='auto';v.load();note('Сохраняем позицию…');paint();setTimeout(()=>{if(job===j&&job.epoch===epoch){try{v.currentTime=0;}catch(_){}finish(false);}},7000); }));
  for(const name of ['loadedmetadata','loadeddata','canplay','seeked','progress'])v.addEventListener(name,verify);
  v.addEventListener('error',()=>{if(job)finish(false);else note('Не удалось воспроизвести запись.');});
  if('IntersectionObserver' in window)new IntersectionObserver(es=>{if(!es[0].isIntersecting)silence();},{threshold:0}).observe(box);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)silence();});addEventListener('pagehide',()=>silence());paint();
 });
})();
