/* Theme preference only. This small external, blocking head script applies
   the known saved preference before paint. The native control is inserted
   after DOMContentLoaded; no tracking, network request, or system inference. */
(() => {
  const key='ymc-theme';
  const root=document.documentElement;
  const isTheme=value=>value==='dark'||value==='light';
  let theme='dark',control=null;
  try {const saved=localStorage.getItem(key);if(isTheme(saved))theme=saved;}catch(_){}
  function apply(value){
    if(!isTheme(value))return;
    theme=value;root.dataset.theme=value;
    const meta=document.querySelector('meta[name="theme-color"]');
    if(meta)meta.content=value==='light'?'#faf8f4':'#070605';
    if(control){control.setAttribute('aria-pressed',String(value==='light'));control.title=value==='light'?'Включить тёмную тему':'Включить светлую тему';}
  }
  apply(theme);
  function mount(){
    const header=document.querySelector('.masthead-inner');
    if(!header||control)return;
    control=document.createElement('button');control.type='button';control.className='theme-toggle';
    control.setAttribute('aria-label','Светлая тема');
    control.innerHTML='<svg class="theme-sun" aria-hidden="true" focusable="false" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 2.5v2.2m0 14.6v2.2M2.5 12h2.2m14.6 0h2.2M5.28 5.28l1.56 1.56m10.32 10.32 1.56 1.56m0-13.44-1.56 1.56M6.84 17.16l-1.56 1.56" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg><svg class="theme-moon" aria-hidden="true" focusable="false" viewBox="0 0 24 24"><path d="M20.8 15.1A8.8 8.8 0 0 1 8.9 3.2 8.8 8.8 0 1 0 20.8 15.1Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>';
    control.addEventListener('click',()=>{
      apply(theme==='light'?'dark':'light');
      try{localStorage.setItem(key,theme);}catch(_){}
    });
    header.append(control);apply(theme);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
  window.addEventListener('storage',event=>{if(event.key===key&&isTheme(event.newValue))apply(event.newValue);});
})();
