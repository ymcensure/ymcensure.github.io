/* Progressive enhancement of a native disclosure; all choices are actual links.
   No click interception, network requests, layout polling, timers or storage. */
(() => {
  const menu=document.querySelector('[data-platform-select]');
  if(!menu)return;
  const trigger=menu.querySelector('summary');
  const links=[...menu.querySelectorAll('.platform-select-option')];
  if(!trigger||!links.length)return;
  menu.dataset.platformEnhanced='';
  const close=(returnFocus=false)=>{
    if(returnFocus)trigger.focus({preventScroll:true});
    menu.open=false;
  };
  document.querySelectorAll('[data-platform-open]').forEach(anchor=>{
    anchor.addEventListener('click',event=>{
      if(!event.defaultPrevented&&event.button===0&&!event.altKey&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey){
        menu.open=true;
        // After the ordinary anchor action, announce the expanded disclosure
        // to keyboard/screen-reader users without changing its scroll target.
        window.requestAnimationFrame(()=>{
          const focus=document.activeElement;
          if(menu.open&&(focus===anchor||focus===document.getElementById('versions')||focus===document.body))trigger.focus({preventScroll:true});
        });
      }
    });
  });
  menu.addEventListener('keydown',event=>{
    if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    const index=links.indexOf(document.activeElement);
    if(event.key==='ArrowDown'||event.key==='ArrowUp'){
      event.preventDefault();menu.open=true;
      const next=index===-1?(event.key==='ArrowDown'?0:links.length-1):(index+(event.key==='ArrowDown'?1:-1)+links.length)%links.length;
      links[next].focus();
    }else if(menu.open&&(event.key==='Home'||event.key==='End')){
      event.preventDefault();links[event.key==='Home'?0:links.length-1].focus();
    }
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&menu.open){event.preventDefault();close(true);}
  });
  document.addEventListener('pointerdown',event=>{
    if(menu.open&&!menu.contains(event.target)&&!event.target.closest('[data-platform-open]'))close();
  });
  menu.addEventListener('focusout',event=>{
    if(menu.open&&event.relatedTarget&&!menu.contains(event.relatedTarget))close();
  });
  window.addEventListener('pagehide',()=>close());
})();
