(()=>{'use strict';
const menu=document.querySelector('.editorial-menu'), header=document.querySelector('.masthead');
if(menu){document.addEventListener('click',e=>{if(!menu.contains(e.target))menu.open=false;});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.open){e.preventDefault();menu.open=false;menu.querySelector('summary').focus();}});menu.addEventListener('click',e=>{if(e.target.closest('a'))menu.open=false;});}
if(header&&window.ResizeObserver){const measure=()=>{const css=getComputedStyle(header);const sticky=css.position==='sticky'||css.position==='fixed';document.documentElement.style.setProperty('--ed-sticky',(sticky?Math.ceil(header.getBoundingClientRect().height+(parseFloat(css.top)||0)):0)+'px');};new ResizeObserver(measure).observe(header);window.addEventListener('resize',measure,{passive:true});measure();}
})();
