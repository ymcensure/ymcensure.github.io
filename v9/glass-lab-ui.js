/* Glass Lab UI v0.5 — original flat optical bevel from the local Glass Lab.
   One shared renderer, local geometry and images only. No DOM rasterization,
   external resources, hidden text sampling or continuous render loop. */
(() => {
 'use strict';
 if (!window.IntersectionObserver || !window.ResizeObserver) return;
 const root=document.documentElement;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),transparency=matchMedia('(prefers-reduced-transparency: reduce)'),forced=matchMedia('(forced-colors: active)');
 const connection=navigator.connection;
 const disabled=()=>transparency.matches||forced.matches||connection?.saveData||['slow-2g','2g'].includes(connection?.effectiveType);
 const selector=[
  '.masthead-inner','.editorial-menu>summary','.editorial-menu>nav','.editorial-menu nav>a','.masthead .subnav','.masthead .subnav>a',
  '.studio-primary','.studio-secondary','.studio-product-bottom','.studio-product-bottom>a','.studio-strip','.studio-strip>a',
  '.studio-product','.ed-scene','.ed-scene-meter','.ed-step-controls>button','.ed-scene-link',
  '.studio-tile','.studio-tile-icon','.studio-tile a','.privacy-card','.privacy-icon','.versions .ed-platform-links>a','.ui-tgl','.ui-tgl__item',
  '.theme-toggle','.button','.telegram-button','.platform-badge','.platform-select-trigger','.platform-select-option',
  '.ios-segments','.ios-ab-button','.ios-demo-control','.ios-demo-controls','.ios-demo-status','.device-figure figcaption','.phone-figure figcaption',
  '.platform-hero','.feature-item','.feature-line-icon','.lab-section','.about-note','.about-flow li','.about-result',
  '.doc-row','.legal-toc','.legal-toc a','.legal-section','.legal-notice','.legal-rating','.about-step','.quiet-link','.release-hub-cta',
  '.footer-inner nav>a','.footer-external>a'
 ].join(',');
 const vertex='attribute vec2 p;varying vec2 uv;void main(){gl_Position=vec4(p,0.,1.);uv=vec2((p.x+1.)*.5,(1.-p.y)*.5);}';
 const fragment=`precision highp float;varying vec2 uv;
 uniform sampler2D image;uniform vec2 size,textureSize,origin,light;uniform float radius,tone,press,opaque,photo;
 float sdR(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return min(max(q.x,q.y),0.)+length(max(q,0.))-r;}
 vec3 readAt(vec2 pixel){return texture2D(image,clamp(pixel/textureSize,vec2(.002),vec2(.998))).rgb;}
 vec3 environment(vec3 d){
  vec3 c=mix(vec3(.12,.12,.13),vec3(.77,.78,.80),tone);
  float soft=pow(max(0.,dot(d,normalize(vec3(-.50,-.74,1.)))),12.);
  float rim=pow(max(0.,dot(d,normalize(vec3(.70,.40,1.)))),64.);
  return c+vec3(.97,.98,1.)*soft*.65+vec3(.9,.94,1.)*rim*.22;
 }
 void main(){
  vec2 p=(uv-.5)*size,b=size*.5;
  float d=sdR(p,b,radius);
  vec2 grad=normalize(vec2(sdR(p+vec2(.3,0.),b,radius)-sdR(p-vec2(.3,0.),b,radius),sdR(p+vec2(0.,.3),b,radius)-sdR(p-vec2(0.,.3),b,radius))+vec2(.0001));
  float width=min(9.,size.y*.19), e=clamp(1.+d/max(width,1.),0.,1.);
  float slope=e*1.24;vec3 n=normalize(vec3(grad*sin(slope),cos(slope)));
  vec3 ray=vec3(0.,0.,-1.);
  float ior=1.42+press*.035;float dispersion=.016;
  vec3 rr=refract(ray,n,1./(ior-dispersion)),rg=refract(ray,n,1./ior),rb=refract(ray,n,1./(ior+dispersion));
  vec2 base=origin+uv*size;
  float shift=mix(25.,57.,photo);
  vec3 transmitted=vec3(readAt(base+rr.xy*shift).r,readAt(base+rg.xy*shift).g,readAt(base+rb.xy*shift).b);
  float f=.06+.94*pow(1.-n.z,3.8);
  float glint=pow(max(0.,1.-distance(uv,light)),3.);
  vec3 reflection=environment(reflect(ray,n));
  vec3 glass=mix(transmitted,reflection,clamp(f+e*.17,0.,.88));
  glass+=vec3(.28,.29,.31)*pow(e,6.)*(.60+.40*dot(grad,normalize(vec2(-.68,-.82))));
  glass+=vec3(.06,.065,.07)*glint*e;
  // Only the modeled edge is optically displaced. The actual center remains
  // native CSS glass, not a screenshot of text or a fake opaque replacement.
  float mask=1.-smoothstep(-.45,.65,d);
  float alpha=mask*clamp((.012+e*.27+pow(e,5.)*.36+glint*e*.08)*opaque,0.,.76);
  gl_FragColor=vec4(clamp(glass,0.,1.),alpha);
 }`;
 let renderer=null,unusable=false,raf=0,timer=0;
 const states=new Map(),visible=new Set(),dirty=new Set();
 const texture=document.createElement('canvas'),paint=texture.getContext('2d',{alpha:false});
 if(!paint)return;
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 function makeRenderer(){
  const c=document.createElement('canvas');c.width=c.height=1;
  const gl=c.getContext('webgl',{alpha:true,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:true,premultipliedAlpha:false,powerPreference:'low-power'});
  if(!gl)return null;
  const compile=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){gl.deleteShader(s);throw Error('shader');}return s;};
  let program;
  try {
   const vs=compile(gl.VERTEX_SHADER,vertex),fs=compile(gl.FRAGMENT_SHADER,fragment);
   program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('program');
   gl.useProgram(program);
   const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
   const a=gl.getAttribLocation(program,'p');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
   const tex=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);
   for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
   for(const filter of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,filter,gl.LINEAR);
   const u=Object.fromEntries(['image','size','textureSize','origin','light','radius','tone','press','opaque','photo'].map(k=>[k,gl.getUniformLocation(program,k)]));gl.uniform1i(u.image,0);
   c.addEventListener('webglcontextlost',event=>{event.preventDefault();if(renderer?.kind==='webgl')fail();},{once:true});
   return {kind:'webgl',canvas:c,gl,u,tex,program,b};
  }catch(_){try{gl.getExtension('WEBGL_lose_context')?.loseContext();}catch{}return null;}
 }
 function remove(s){s.layer.remove();delete s.el.dataset.optics;delete s.el.dataset.opticsSource;delete s.el.dataset.opticsRenderer;}
 function fail(){
  const r=renderer;
  if(r?.kind==='canvas2d'){unusable=true;for(const s of states.values())remove(s);dirty.clear();return;}
  renderer={kind:'canvas2d'};
  if(r?.gl&&!r.gl.isContextLost()){try{r.gl.deleteTexture(r.tex);r.gl.deleteBuffer(r.b);r.gl.deleteProgram(r.program);r.gl.getExtension('WEBGL_lose_context')?.loseContext();}catch{}}
  refresh();
 }
 function overlap(a,b){return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;}
 function sameOrigin(img){try{return img.complete&&img.naturalWidth&&img.naturalHeight&&new URL(img.currentSrc||img.src,location.href).origin===location.origin;}catch{return false;}}
 function squareBackground(context,el,region){
  const r=el.getBoundingClientRect();if(!overlap(r,region))return;
  const c=getComputedStyle(el).backgroundColor;if(c==='transparent'||c==='rgba(0, 0, 0, 0)')return;
  context.fillStyle=c;context.fillRect(r.left,r.top,r.width,r.height);
 }
 function offset(pos,remaining){if(pos==='left'||pos==='top')return 0;if(pos==='right'||pos==='bottom')return remaining;if(pos?.endsWith('%'))return remaining*parseFloat(pos)/100;if(pos?.endsWith('px'))return parseFloat(pos);return remaining*.5;}
 function drawImage(context,img,region){
  if(!sameOrigin(img))return false;
  const r=img.getBoundingClientRect();if(!overlap(r,region)||r.width<24||r.height<24)return false;
  const style=getComputedStyle(img);if(style.visibility==='hidden'||style.display==='none')return false;
  // Axis-aligned known image boxes only: rotated or transformed device photos
  // stay as native CSS backdrop, never misregistered raster copies.
  let parent=img;while(parent&&parent!==document.body){const transform=getComputedStyle(parent).transform;if(transform!=='none'){try{const m=new DOMMatrixReadOnly(transform);if(Math.abs(m.b)>.01||Math.abs(m.c)>.01||!m.is2D)return false;}catch{return false;}}parent=parent.parentElement;}
  const scale=style.objectFit==='cover'?Math.max(r.width/img.naturalWidth,r.height/img.naturalHeight):Math.min(r.width/img.naturalWidth,r.height/img.naturalHeight);
  const w=style.objectFit==='fill'?r.width:img.naturalWidth*scale,h=style.objectFit==='fill'?r.height:img.naturalHeight*scale;
  const pos=style.objectPosition.split(/\s+/);context.save();context.beginPath();context.rect(r.left,r.top,r.width,r.height);context.clip();context.globalAlpha=clamp(Number(style.opacity)||1,0,1);
  context.drawImage(img,r.left+offset(pos[0],r.width-w),r.top+offset(pos[1],r.height-h),w,h);context.restore();return true;
 }
 function makeTexture(s,r){
  // 32px of padding allows samples outside the lens edge. Bound memory by
  // using at most 1800x400 actual source pixels per target.
  const pad=64,wide=r.width+pad*2,high=r.height+pad*2,scale=Math.min(1,1800/wide,700/high,Math.sqrt(600000/(wide*high)));
  texture.width=Math.max(1,Math.ceil(wide*scale));texture.height=Math.max(1,Math.ceil(high*scale));
  const l=r.left-pad,t=r.top-pad,region={left:l,top:t,right:r.right+pad,bottom:r.bottom+pad};
  const light=root.dataset.theme==='light';const base=light?'#f6f6f7':'#101011';
  paint.fillStyle=base;paint.fillRect(0,0,texture.width,texture.height);
  paint.save();paint.scale(texture.width/wide,texture.height/high);paint.translate(-l,-t);
  const main=document.querySelector('main');
  if(s.el.matches('.masthead-inner')){
   const sections=[...Array.from(main?.children||[]),...document.querySelectorAll('footer')];sections.forEach(el=>squareBackground(paint,el,region));
  }else{
   const parents=[];for(let el=s.el.parentElement;el&&el!==document.body;el=el.parentElement)parents.unshift(el);parents.forEach(el=>squareBackground(paint,el,region));
  }
  let source='local-surface',count=0;
  if(s.el.matches('.masthead-inner,.studio-product-bottom,.studio-product-bottom>a,.ed-scene-meter,.ios-demo-control,.ios-demo-controls')){
   const images=(s.el.matches('.masthead-inner')?(matchMedia('(max-width:900px)').matches?null:main):s.el.closest('.studio-product,.ed-visual,.ios-demo-stage'))?.querySelectorAll('img')||[];
   for(const img of images){if(count>=4)break;if(drawImage(paint,img,region))count++;}
   if(count)source='local-image';
  }
  if(!count){
   // A quiet authored reflection of the project's original yellow palette,
   // not claimed to be refracted text or captured live page content.
   const g=paint.createLinearGradient(l,t,r.right+pad,r.bottom+pad);g.addColorStop(0,light?'#ffffffb0':'#d9e1eb35');g.addColorStop(.29,light?'#aab0b81c':'#70809016');g.addColorStop(.47,'#00000000');g.addColorStop(.70,light?'#a8b2bc22':'#b0c1d02a');g.addColorStop(1,light?'#ffffff88':'#e3ebf044');paint.fillStyle=g;paint.fillRect(l,t,wide,high);
  }
  paint.restore();return {pad,wide,high,source};
 }
 function draw(s){
  const el=s.el,r=el.getBoundingClientRect();if(!el.isConnected||r.width<2||r.height<2||r.width>1600||r.height>1200){remove(s);return;}
  const bg=makeTexture(s,r);
  if(renderer.kind==='canvas2d'){drawCPU(s,r,bg);return;}
  const {gl,canvas,u,tex}=renderer;
  const scale=Math.min(devicePixelRatio||1,1.5,1450/r.width,680/r.height,Math.sqrt(260000/(r.width*r.height)));
  const w=Math.max(1,Math.round(r.width*scale)),h=Math.max(1,Math.round(r.height*scale));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,texture);
  gl.uniform2f(u.size,r.width,r.height);gl.uniform2f(u.textureSize,bg.wide,bg.high);gl.uniform2f(u.origin,bg.pad,bg.pad);gl.uniform2f(u.light,s.x,s.y);
  const raw=getComputedStyle(el).borderTopLeftRadius;const n=parseFloat(raw)||0;gl.uniform1f(u.radius,Math.min(raw.includes('%')?n*Math.min(r.height,r.width)/100:n,r.width/2,r.height/2));
  gl.uniform1f(u.tone,root.dataset.theme==='light'?1:0);gl.uniform1f(u.press,s.press?1:0);
  gl.uniform1f(u.opaque,el.matches('.studio-primary,.button,.studio-tile-main,.studio-tile-main a,.studio-tile-main .studio-tile-icon,.ui-tgl__item[aria-pressed=true],.ios-ab-button[aria-pressed=true]')?.42:(r.height>120?.73:1));gl.uniform1f(u.photo,bg.source==='local-image'?1:0);
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4);if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR){fail();return;}
  s.layer.width=w;s.layer.height=h;const c=s.layer.getContext('2d');if(!c){fail();return;}c.drawImage(canvas,0,0);
  if(!s.layer.isConnected)el.append(s.layer);el.dataset.optics='glass-lab';el.dataset.opticsSource=bg.source;el.dataset.opticsRenderer='webgl';
 }
 
 function drawCPU(s,r,bg){
  const el=s.el,scale=Math.min(.85,780/r.width,370/r.height,Math.sqrt(90000/(r.width*r.height)));
  const w=Math.max(1,Math.round(r.width*scale)),h=Math.max(1,Math.round(r.height*scale));
  const src=paint.getImageData(0,0,texture.width,texture.height).data,tw=texture.width,th=texture.height;
  s.layer.width=w;s.layer.height=h;
  const ctx=s.layer.getContext('2d');if(!ctx){fail();return;}
  const out=ctx.createImageData(w,h),data=out.data;
  const light=root.dataset.theme==='light',primary=el.matches('.studio-primary,.button,.studio-tile-main,.studio-tile-main a,.studio-tile-main .studio-tile-icon,.ui-tgl__item[aria-pressed=true],.ios-ab-button[aria-pressed=true]');
  const raw=getComputedStyle(el).borderTopLeftRadius,n=parseFloat(raw)||0;
  const radius=Math.min(raw.includes('%')?n*Math.min(r.height,r.width)/100:n,r.width/2,r.height/2);
  const edgeWidth=Math.min(9,r.height*.19),shift=bg.source==='local-image'?57:25;
  const eta=1.42+(s.press?.035:0),bx=r.width/2,by=r.height/2,fx=tw/bg.wide,fy=th/bg.high;
  const sample=(x,y,k)=>{x=clamp(x*fx,0,tw-1);y=clamp(y*fy,0,th-1);const ax=Math.floor(x),ay=Math.floor(y),xx=Math.min(ax+1,tw-1),yy=Math.min(ay+1,th-1),u=x-ax,v=y-ay;return ((1-u)*src[(ay*tw+ax)*4+k]+u*src[(ay*tw+xx)*4+k])*(1-v)+((1-u)*src[(yy*tw+ax)*4+k]+u*src[(yy*tw+xx)*4+k])*v;};
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const ux=(x+.5)/w,uy=(y+.5)/h,px=ux*r.width-bx,py=uy*r.height-by;
   const qx=Math.abs(px)-bx+radius,qy=Math.abs(py)-by+radius;
   const ox=Math.max(qx,0),oy=Math.max(qy,0),m=Math.hypot(ox,oy);
   const d=Math.min(Math.max(qx,qy),0)+m-radius;if(d>.65)continue;
   const edge=clamp(1+d/edgeWidth,0,1),mask=clamp((.65-d)/1.1,0,1);
   const idx=(y*w+x)*4;
   if(edge<=0){data[idx+3]=0;continue;}
   let gx,gy;
   if(m>.0001){gx=Math.sign(px)*ox/m;gy=Math.sign(py)*oy/m;}else if(qx>qy){gx=Math.sign(px)||1;gy=0;}else{gx=0;gy=Math.sign(py)||1;}
   const slope=edge*1.24,nz=Math.cos(slope),nx=gx*Math.sin(slope),ny=gy*Math.sin(slope);
   const f=.06+.94*Math.pow(1-nz,3.8),reflection=clamp(f+edge*.17,0,.88);
   const glint=Math.pow(Math.max(0,1-Math.hypot(ux-s.x,uy-s.y)),3);
   const rim=Math.pow(edge,6)*(.60+.40*(-.638*gx-.770*gy));
   const spec=Math.pow(Math.max(0,(-.50*2*nz*nx-.74*2*nz*ny+2*nz*nz-1)/1.34),12);
   for(let k=0;k<3;k++){
    const rayEta=1/(eta+(k-1)*.016);
    const a=rayEta*nz-Math.sqrt(Math.max(0,1-rayEta*rayEta*(1-nz*nz)));
    const raw=sample(bg.pad+ux*r.width+a*nx*shift,bg.pad+uy*r.height+a*ny*shift,k)/255;
    const env=(light?[.77,.78,.80]:[.12,.12,.13])[k]+[.97,.98,1.][k]*spec*.65;
    data[idx+k]=Math.round(255*clamp(raw*(1-reflection)+env*reflection+[.28,.29,.31][k]*rim+[.06,.065,.07][k]*glint*edge,0,1));
   }
   data[idx+3]=Math.round(255*mask*clamp((.012+edge*.27+Math.pow(edge,5)*.36+glint*edge*.08)*(primary?.42:(r.height>120?.73:1)),0,.76));
  }
  ctx.putImageData(out,0,0);if(!s.layer.isConnected)el.append(s.layer);
  el.dataset.optics='glass-lab';el.dataset.opticsSource=bg.source;el.dataset.opticsRenderer='canvas2d';
 }

 function schedule(s){if(s&&visible.has(s))dirty.add(s);if(!raf&&dirty.size&&!document.hidden&&!disabled()&&!unusable)raf=requestAnimationFrame(flush);}
 function flush(){
  raf=0;if(document.hidden||disabled()||unusable)return;
  if(!renderer){renderer=makeRenderer()||{kind:'canvas2d'};}
  try{let count=0;for(const s of dirty){dirty.delete(s);if(!visible.has(s))continue;draw(s);if(unusable)return;if(++count===(renderer.kind==='canvas2d'?2:3))break;}}catch{fail();return;}if(dirty.size)schedule();
 }
 function refresh(){for(const s of visible)schedule(s);}
 const io=new IntersectionObserver(entries=>{for(const r of entries){const s=states.get(r.target);if(!s)continue;if(r.isIntersecting){visible.add(s);schedule(s);}else{visible.delete(s);dirty.delete(s);}}});
 const ro=new ResizeObserver(entries=>{for(const r of entries){const s=states.get(r.target);if(s)schedule(s);}});
 function attach(el){
  if(states.has(el))return;const layer=document.createElement('canvas');layer.className='glass-lab-lens';layer.setAttribute('aria-hidden','true');layer.setAttribute('role','presentation');const s={el,layer,x:.23,y:.12,press:false};states.set(el,s);io.observe(el);ro.observe(el);
  function point(e){if(reduced.matches||disabled())return;const b=el.getBoundingClientRect();if(b.height>150)return;s.x=Math.round(clamp((e.clientX-b.left)/b.width,0,1)*8)/8;s.y=Math.round(clamp((e.clientY-b.top)/b.height,0,1)*6)/6;schedule(s);}
  function reset(){s.x=.23;s.y=.12;s.press=false;schedule(s);}
  el.addEventListener('pointermove',point,{passive:true});el.addEventListener('pointerdown',e=>{if(e.button===0&&!reduced.matches){s.press=true;point(e);}}, {passive:true});
  for(const name of ['pointerleave','pointerup','pointercancel','blur'])el.addEventListener(name,reset,{passive:true});
 }
 function scan(){document.querySelectorAll(selector).forEach(attach);for(const [el,s] of states){if(!el.isConnected){visible.delete(s);dirty.delete(s);io.unobserve(el);ro.unobserve(el);states.delete(el);}}}
 document.addEventListener('toggle',()=>{scan();refresh();},true);
 document.addEventListener('click',e=>{if(e.target instanceof Element&&e.target.closest('.ui-tgl,.ios-segments,.ed-step-controls'))requestAnimationFrame(refresh);});
 function prefs(){if(disabled()){if(raf)cancelAnimationFrame(raf);raf=0;dirty.clear();for(const s of states.values())remove(s);return;}refresh();}
 function afterScroll(){clearTimeout(timer);timer=setTimeout(()=>{for(const s of visible){if(s.el.matches('.masthead-inner,.studio-product-bottom,.studio-product-bottom>a,.ed-scene-meter,.ios-demo-control,.ios-demo-controls'))schedule(s);}},140);}
 scan();
 // React inserts the platform filter after parsing; observe the small mount
 // point only, and ignore our own added decorative canvases.
 const mount=document.querySelector('#motion-platform-filter');if(mount)new MutationObserver(entries=>{if(entries.some(e=>Array.from(e.addedNodes).some(n=>n instanceof HTMLElement&&!n.matches('canvas'))))scan();}).observe(mount,{childList:true,subtree:true});
 new MutationObserver(refresh).observe(root,{attributes:true,attributeFilter:['data-theme']});
 for(const m of [reduced,transparency,forced])m.addEventListener?.('change',prefs);
 connection?.addEventListener?.('change',prefs);window.addEventListener('resize',refresh,{passive:true});window.addEventListener('scroll',afterScroll,{passive:true});window.addEventListener('pageshow',refresh);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
 window.addEventListener('pagehide',()=>{if(raf)cancelAnimationFrame(raf);raf=0;clearTimeout(timer);dirty.clear();});
 document.addEventListener('load',e=>{if(e.target instanceof HTMLImageElement)afterScroll();},true);
})();
