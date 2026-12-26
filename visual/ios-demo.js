/* One local, user-provided A/B video player. The two excerpts are aligned
   to the same playback position; default muted, sound only by explicit input.
   A bounded local-only fetch-to-Blob fallback supports Python http.server
   without HTTP Range; exact paths, sizes and hashes are pinned. One video,
   no external requests, audio mixing, storage or frame loops. */
(()=>{
  const stage=document.querySelector('[data-ios-demo-stage]');
  const player=document.querySelector('[data-ios-demo-video]');
  const controls=document.querySelector('[data-ios-demo-controls]');
  const button=document.querySelector('[data-ios-demo-toggle]');
  const label=button?.querySelector('[data-ios-demo-label]');
  const status=document.querySelector('[data-ios-demo-status]');
  const phone=stage?.querySelector('.ios-phone');
  const comparison=document.querySelector('[data-ios-compare]');
  const comparisonLabel=document.querySelector('[data-ios-compare-label]');
  const choices=[...document.querySelectorAll('[data-ios-clip]')];
  const soundButton=document.querySelector('[data-ios-demo-sound]');
  const soundLabel=soundButton?.querySelector('[data-ios-sound-label]');
  if(!stage||!player||!controls||!button||!label||!phone||!status||!comparison||!comparisonLabel||!soundButton||!soundLabel||choices.length!==2||!('IntersectionObserver' in window)||typeof window.matchMedia!=='function')return;
  const clips={
    before:{src:'../visual/ios-before.mp4',poster:'../visual/ios-before-poster.png',label:'До · Подмена выключена',bytes:955308,sha256:'4ea55488bb69dcbe66075625f9051029adb1323e9295fff84fc37c167594a3ac'},
    after:{src:'../visual/ios-after.mp4',poster:'../visual/ios-after-poster.png',label:'После · Подмена включена',bytes:1000539,sha256:'ffc7ce80c8318e33629302148c81beab36b607d1ae43457723c06d9d8ea04978'}
  };
  const excerptDuration=7.8;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const coarse=window.matchMedia('(pointer: coarse)');
  const fine=window.matchMedia('(hover: hover) and (pointer: fine)');
  let visible=false,wanted=!reduced.matches,userPaused=false,manualReduced=false,pending=false,serial=0,introPlayed=false;
  let active='before',soundOn=false,seekTarget=null,seekTimer=0,currentBlob=null,blobMode=false,integrityBlocked=false;
  let poseX=1,poseY=-1;
  player.defaultMuted=true;player.muted=true;
  player.controls=false;controls.hidden=false;button.hidden=false;comparison.hidden=false;soundButton.hidden=false;
  function updateButton(){const playing=!player.paused||pending||Boolean(seekTarget&&shouldPlay());button.dataset.playing=String(playing);label.textContent=playing?'Пауза видео':'Смотреть запись';}
  function updateSound(){const enabled=soundOn&&!player.muted;soundButton.disabled=Boolean(seekTarget);soundButton.dataset.sound=String(enabled);soundButton.setAttribute('aria-pressed',String(enabled));soundButton.setAttribute('aria-label',enabled?'Выключить звук':'Включить звук');soundLabel.textContent=enabled?'Выкл. звук':'Вкл. звук';}
  function setSound(enable){soundOn=Boolean(enable&&visible&&!document.hidden);player.muted=!soundOn;updateSound();}
  function updateSelection(){for(const choice of choices)choice.setAttribute('aria-pressed',String(choice.dataset.iosClip===active));comparisonLabel.textContent=clips[active].label;}
  function pose(x,y){if(reduced.matches||document.hidden||!visible||x===poseX&&y===poseY)return;poseX=x;poseY=y;stage.dataset.poseX=String(x);stage.dataset.poseY=String(y);}
  function rest(){if(reduced.matches){stage.dataset.poseX='0';stage.dataset.poseY='0';poseX=poseY=0;}else pose(1,-1);}
  function removeIntro(){phone.classList.remove('intro-active');}
  function startIntro(){if(introPlayed||reduced.matches||document.hidden||!visible)return;introPlayed=true;phone.classList.add('intro-active');}
  phone.addEventListener('animationend',e=>{if(e.animationName==='ios-phone-arrive'){removeIntro();onScroll();}});
  function shouldPlay(){return visible&&!document.hidden&&wanted&&(!reduced.matches||manualReduced);}
  function pause(clearSound=false){
    const needsPause=!player.paused||pending;serial++;pending=false;
    if(clearSound){if(seekTarget)seekTarget.sound=false;setSound(false);}
    if(needsPause)player.pause();updateButton();
  }
  function failedPlay(){wanted=false;pause(true);status.textContent='Нажмите «Смотреть запись», чтобы запустить видео.';updateButton();}
  function sync(explicit=false){
    if(integrityBlocked){wanted=false;pause(true);status.textContent='Не удалось проверить файл выбранной записи.';return;}
    if(seekTarget){if(seekTarget.deferred&&visible&&!document.hidden)startResource(seekTarget);if(!visible||document.hidden)pause(true);updateButton();return;}
    if(!shouldPlay()){pause(!visible||document.hidden||reduced.matches&&!manualReduced);return;}
    if(!player.paused||pending){updateButton();return;}
    // Any resumed automatic playback is muted. Only an explicit play, sound
    // button or A/B click in the same visible session may retain opt-in sound.
    if(!explicit)setSound(false);else player.muted=!soundOn;
    const token=++serial;pending=true;updateButton();
    try{
      Promise.resolve(player.play()).then(()=>{if(!shouldPlay())pause(true);if(token===serial){pending=false;status.textContent='';updateButton();updateSound();}}).catch(()=>{if(token===serial)failedPlay();});
    }catch(_){if(token===serial)failedPlay();}
  }
  function clearTimer(){if(seekTimer){window.clearTimeout(seekTimer);seekTimer=0;}}
  function clearSeek(){const old=seekTarget;seekTarget=null;clearTimer();if(old?.controller)old.controller.abort();}
  function revokeBlob(){if(currentBlob){URL.revokeObjectURL(currentBlob);currentBlob=null;}}
  function seekableAt(time){for(let i=0;i<player.seekable.length;i++)if(time>=player.seekable.start(i)-.03&&time<=player.seekable.end(i)+.03)return true;return false;}
  function nativeCanSeek(){for(let i=0;i<player.seekable.length;i++)if(player.seekable.end(i)-player.seekable.start(i)>.5)return true;return false;}
  function canBlob(){return ['http:','https:'].includes(location.protocol)&&typeof fetch==='function'&&typeof AbortController==='function'&&typeof URL.createObjectURL==='function'&&Boolean(window.crypto?.subtle);}
  function integrityError(message){const error=new Error(message);error.name='ClipIntegrityError';return error;}
  function failIntegrity(job){if(seekTarget!==job)return;clearSeek();integrityBlocked=true;wanted=false;userPaused=true;pause(true);player.removeAttribute('src');player.load();revokeBlob();status.textContent='Не удалось проверить файл выбранной записи.';updateButton();}
  function clipURL(key){
    const url=new URL(clips[key].src,document.baseURI);
    if(!url.pathname.endsWith('/visual/ios-'+key+'.mp4')||url.search||url.hash||!(location.protocol==='file:'&&url.protocol==='file:'||['http:','https:'].includes(url.protocol)&&url.origin===location.origin))throw integrityError('Invalid local clip path');
    return url.href;
  }
  function replaceResource(key,src,blob=false){
    player.pause();player.poster=clips[key].poster;player.preload='auto';
    const old=currentBlob;currentBlob=blob?src:null;player.src=src;player.load();
    if(old&&old!==currentBlob)URL.revokeObjectURL(old);
  }
  function finishSeek(job,ok){
    if(seekTarget!==job)return;
    const restore=job.sound&&visible&&!document.hidden;
    clearSeek();
    if(!ok){wanted=false;userPaused=true;manualReduced=false;pause(true);try{const direct=clipURL(active);if(!player.currentSrc||job.resourceUrl!==player.currentSrc)replaceResource(active,direct);player.currentTime=0;}catch(_){}status.textContent='Не удалось сохранить позицию в этом браузере. Запись открыта с начала.';updateButton();return;}
    status.textContent='';setSound(restore);if(shouldPlay())sync(true);else updateButton();
  }
  function armTimer(job){clearTimer();seekTimer=window.setTimeout(()=>{
    if(seekTarget!==job)return;
    if(job.mode==='direct'&&!job.triedBlob&&job.time>.08&&canBlob()){job.mode='blob';job.triedBlob=true;job.attempts=0;startResource(job);}
    else finishSeek(job,false);
  },8000);}
  function attachResource(job,src,blob=false){
    if(seekTarget!==job){if(blob)URL.revokeObjectURL(src);return;}
    job.resourceUrl=src;job.attempts=0;job.fetching=false;job.deferred=false;
    replaceResource(job.key,src,blob);player.muted=true;
    try{player.currentTime=job.time;}catch(_){}
    armTimer(job);
  }
  async function localBlob(job,generation){
    const clip=clips[job.key],url=clipURL(job.key),controller=new AbortController();job.controller=controller;
    const response=await fetch(url,{method:'GET',mode:'same-origin',credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal});
    if(!response.ok)throw new Error('Local clip unavailable');if(response.url!==url)throw integrityError('Unexpected local clip URL');const mime=(response.headers.get('content-type')||'').split(';')[0].trim();if(mime&&!['video/mp4','application/octet-stream'].includes(mime))throw integrityError('Unexpected clip type');
    const declared=response.headers.get('content-length');if(declared&&!response.headers.get('content-encoding')&&Number(declared)!==clip.bytes)throw integrityError('Clip size mismatch');
    const bytes=new Uint8Array(clip.bytes);let offset=0;
    if(response.body?.getReader){const reader=response.body.getReader();try{while(true){const {done,value}=await reader.read();if(done)break;if(offset+value.byteLength>bytes.byteLength){await reader.cancel();throw integrityError('Clip too large');}bytes.set(value,offset);offset+=value.byteLength;}}finally{reader.releaseLock();}}
    else {if(!declared)throw integrityError('Missing local clip size');const raw=new Uint8Array(await response.arrayBuffer());if(raw.byteLength!==clip.bytes)throw integrityError('Clip size mismatch');bytes.set(raw);offset=raw.byteLength;}
    if(offset!==clip.bytes)throw integrityError('Clip size mismatch');
    const hash=Array.from(new Uint8Array(await window.crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');if(hash!==clip.sha256)throw integrityError('Clip integrity mismatch');
    if(seekTarget!==job||job.fetchGeneration!==generation||controller.signal.aborted||document.hidden||!visible)return null;
    return URL.createObjectURL(new Blob([bytes],{type:'video/mp4'}));
  }
  function startResource(job){
    if(seekTarget!==job)return;
    if(!visible||document.hidden){job.deferred=true;clearTimer();status.textContent='Прокрутите запись в область просмотра.';return;}
    job.deferred=false;status.textContent='Синхронизация позиции…';
    if(job.mode!=='blob'||!canBlob()){
      job.mode='direct';try{attachResource(job,clipURL(job.key));}catch(error){if(error?.name==='ClipIntegrityError')failIntegrity(job);else finishSeek(job,false);}return;
    }
    job.triedBlob=true;job.fetching=true;job.resourceUrl=null;const generation=++job.fetchGeneration;player.poster=clips[job.key].poster;
    // Detach the prior paused media before fetching; only the selected real
    // poster is shown while the new same-origin bytes are prepared.
    player.removeAttribute('src');player.load();revokeBlob();armTimer(job);
    localBlob(job,generation).then(url=>{
      if(seekTarget!==job||job.fetchGeneration!==generation){if(url)URL.revokeObjectURL(url);return;}
      job.controller=null;
      if(!url){job.fetching=false;job.deferred=true;clearTimer();return;}
      blobMode=true;attachResource(job,url,true);
    }).catch(error=>{
      if(seekTarget!==job||job.fetchGeneration!==generation||job.deferred)return;
      job.controller=null;job.fetching=false;if(error?.name==='ClipIntegrityError'){failIntegrity(job);return;}job.mode='direct';job.attempts=0;startResource(job);
    });
  }
  function verifySeek(reason){
    const job=seekTarget;
    if(!job||job.fetching||!job.resourceUrl||job.key!==active||player.currentSrc!==job.resourceUrl||player.readyState<1)return;
    const target=Math.min(job.time,Number.isFinite(player.duration)?Math.max(0,player.duration-1/30):excerptDuration-1/30);
    // HAVE_CURRENT_DATA without an active seek is actual decoded position,
    // unlike currentTime's default start value while metadata is loading.
    if(!player.seeking&&player.readyState>=2&&Math.abs(player.currentTime-target)<=.10){finishSeek(job,true);return;}
    if(player.seeking||job.attempts>=4)return;
    if(seekableAt(target)||['loadedmetadata','loadeddata','canplay','canplaythrough','seeked'].includes(reason)){
      job.attempts++;try{player.currentTime=target;}catch(_){}
    }
  }
  function choose(key){
    if(!Object.prototype.hasOwnProperty.call(clips,key)||key===active)return;
    // Save the aligned relative timestamp, silence/pause the sole existing
    // stream, and verify a decoded seek on its new resource before playback.
    const previousPosition=seekTarget?seekTarget.time:player.currentTime;
    const pos=Number.isFinite(previousPosition)?Math.max(0,Math.min(excerptDuration-1/30,previousPosition)):0;
    const keepSound=(seekTarget?seekTarget.sound:soundOn)&&visible&&!document.hidden;
    const needsBlob=canBlob()&&(blobMode||(pos>.08&&!nativeCanSeek()));
    pause(false);clearSeek();integrityBlocked=false;active=key;
    const job={key,time:pos,sound:keepSound,attempts:0,mode:needsBlob?'blob':'direct',triedBlob:false,fetching:false,fetchGeneration:0,deferred:false,controller:null,resourceUrl:null};seekTarget=job;
    setSound(false);updateSelection();status.textContent='Синхронизация позиции…';updateButton();startResource(job);
  }
  for(const choice of choices){
    choice.addEventListener('click',()=>choose(choice.dataset.iosClip));
    choice.addEventListener('keydown',e=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
      e.preventDefault();const next=e.key==='Home'?'before':e.key==='End'?'after':choice.dataset.iosClip==='before'?'after':'before';
      const target=choices.find(c=>c.dataset.iosClip===next);if(target){target.focus();choose(next);}
    });
  }
  for(const event of ['loadedmetadata','loadeddata','canplay','canplaythrough','progress','seeked','suspend'])player.addEventListener(event,()=>verifySeek(event));
  button.addEventListener('click',()=>{
    if(!player.paused||pending||seekTarget&&shouldPlay()){wanted=false;userPaused=true;manualReduced=false;pause(false);return;}
    wanted=true;userPaused=false;manualReduced=reduced.matches;status.textContent='';
    if(!visible){status.textContent='Прокрутите запись в область просмотра.';updateButton();return;}
    sync(true);
  });
  soundButton.addEventListener('click',()=>{
    if(!visible||document.hidden){setSound(false);status.textContent='Прокрутите запись в область просмотра, чтобы включить звук.';return;}
    status.textContent='';setSound(!soundOn);
  });
  // No unexpected unmuting through native media state changes. Once a user
  // opts in, actual muted state is reflected honestly in the speaker control.
  player.addEventListener('volumechange',()=>{if(!soundOn&&!player.muted)player.muted=true;else if(soundOn&&player.muted)soundOn=false;updateSound();});
  player.addEventListener('play',()=>{if(!shouldPlay()||seekTarget)pause(true);else updateButton();});
  player.addEventListener('pause',updateButton);
  player.addEventListener('ended',updateButton);
  player.addEventListener('timeupdate',()=>{if((!shouldPlay()||seekTarget)&&!player.paused)pause(true);});
  player.addEventListener('error',()=>{if(integrityBlocked||seekTarget?.fetching||seekTarget?.deferred)return;wanted=false;clearSeek();pause(true);status.textContent='Не удалось открыть выбранную запись.';updateButton();});
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  stage.addEventListener('pointermove',ev=>{if(!fine.matches||reduced.matches||!visible||document.hidden)return;removeIntro();const r=stage.getBoundingClientRect();if(!r.width||!r.height)return;pose(clamp(Math.round((.5-(ev.clientY-r.top)/r.height)*4),-2,2),clamp(Math.round(((ev.clientX-r.left)/r.width-.5)*4),-2,2));});
  stage.addEventListener('pointerleave',()=>{if(fine.matches)rest();});
  function onScroll(){if(!coarse.matches||reduced.matches||!visible||document.hidden||phone.classList.contains('intro-active'))return;const r=stage.getBoundingClientRect(),at=(r.top+r.height/2)/Math.max(1,window.innerHeight);const next=clamp(Math.round((.62-at)*4),-2,2);if(next!==poseY)pose(1,next);}
  window.addEventListener('scroll',onScroll,{passive:true});
  function leaveVisible(){removeIntro();if(reduced.matches){wanted=false;manualReduced=false;}pause(true);if(seekTarget?.fetching){const job=seekTarget;job.deferred=true;job.fetching=false;job.fetchGeneration++;clearTimer();job.controller?.abort();job.controller=null;status.textContent='Прокрутите запись в область просмотра.';}}
  const observer=new IntersectionObserver(entries=>{for(const entry of entries){if(entry.target!==stage)continue;const was=visible;visible=entry.isIntersecting&&entry.intersectionRatio>=.18;if(visible){if(!was)startIntro();if(coarse.matches&&introPlayed&&!phone.classList.contains('intro-active'))onScroll();sync();}else leaveVisible();}},{threshold:[0,.18,.5,1]});
  observer.observe(stage);
  function preferenceChanged(){removeIntro();if(reduced.matches){wanted=false;manualReduced=false;clearSeek();pause(true);rest();player.preload='none';player.load();updateButton();}else{rest();manualReduced=false;if(!userPaused){wanted=true;sync();}}}
  function listen(media,fn){if(media.addEventListener)media.addEventListener('change',fn);else if(media.addListener)media.addListener(fn);}
  listen(reduced,preferenceChanged);
  listen(coarse,()=>{if(coarse.matches)onScroll();else rest();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)leaveVisible();else sync();});
  window.addEventListener('pagehide',e=>{leaveVisible();if(!e.persisted&&document.hidden){clearSeek();revokeBlob();}});
  window.addEventListener('pageshow',()=>sync());
  updateSelection();updateSound();updateButton();
})();
