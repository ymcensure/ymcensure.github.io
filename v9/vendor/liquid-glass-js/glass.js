/* Adapted from Liquid Glass JS container.js, MIT (c) 2025 Armagan Amcalar.
 * Pinned upstream: 78cb6ccb0b9987bb60a88b14ccbd13a9e6e8ab2a. See LICENSE.txt.
 * Bounded decorative refraction only; no page capture or DOM text sampling. */
(() => {
  'use strict';
  if (!window.matchMedia || !window.IntersectionObserver || !window.ResizeObserver) return;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const transparency = matchMedia('(prefers-reduced-transparency: reduce)');
  const forced = matchMedia('(forced-colors: active)');
  const disabled = () => transparency.matches || forced.matches;
  const root = document.documentElement;
  const selector = '.button,.telegram-button,.platform-badge,.platform-select-trigger,.theme-toggle,.ios-demo-control';
  const vertex = `attribute vec2 a_position; varying vec2 v_texcoord;
    void main(){gl_Position=vec4(a_position,0.,1.);v_texcoord=vec2((a_position.x+1.)*.5,(1.-a_position.y)*.5);}`;
  const fragment = `precision mediump float;
    uniform sampler2D u_image; uniform vec2 u_resolution,u_texOrigin,u_texExtent,u_light;
    uniform float u_borderRadius,u_edgeIntensity,u_rimIntensity,u_tone,u_press;
    varying vec2 v_texcoord;
    // Signed distance and shape-aware surface normal, adapted from upstream.
    float roundedRectDistance(vec2 coord,vec2 size,float radius){
      vec2 center=size*.5;vec2 toCorner=abs(coord*size-center)-(center-radius);
      return length(max(toCorner,0.))+min(max(toCorner.x,toCorner.y),0.)-radius;
    }
    void main(){
      vec2 coord=v_texcoord;vec2 size=u_resolution;
      float sd=roundedRectDistance(coord,size,u_borderRadius);
      vec2 p=coord*size-size*.5;
      vec2 q=abs(p)-(size*.5-u_borderRadius);
      vec2 n=sign(p)*max(q,0.);
      if(length(n)<.001){n=q.x>q.y?vec2(sign(p.x),0.):vec2(0.,sign(p.y));}
      n/=max(length(n),.001);
      float d=max(-sd,0.);
      // Upstream exponential edge and rim falloff, tuned for compact UI.
      float edge=exp(-d*.15),rim=exp(-d*.8);
      float totalIntensity=edge*u_edgeIntensity+rim*u_rimIntensity;
      vec2 baseRefraction=n*totalIntensity;
      vec2 uv=u_texOrigin+coord*u_texExtent+baseRefraction;
      // Bounded 5-tap blur of authored decorative background (not page pixels).
      vec2 t=vec2(.004,.006);
      vec3 col=texture2D(u_image,uv).rgb*.40;
      col+=texture2D(u_image,uv+vec2(t.x,0.)).rgb*.15;
      col+=texture2D(u_image,uv-vec2(t.x,0.)).rgb*.15;
      col+=texture2D(u_image,uv+vec2(0.,t.y)).rgb*.15;
      col+=texture2D(u_image,uv-vec2(0.,t.y)).rgb*.15;
      float upper=clamp(dot(n,normalize(vec2(-.45,-1.))),0.,1.);
      float lower=clamp(dot(n,normalize(vec2(.65,1.))),0.,1.);
      float shine=pow(max(0.,1.-distance(coord,u_light)),3.);
      vec3 warm=mix(vec3(1.,.77,.44),vec3(1.,.98,.88),u_tone);
      vec3 reflected=mix(col,warm,clamp(.18+upper*.40+shine*.30,0.,.8));
      reflected=mix(reflected,vec3(.23,.12,.055),lower*.38);
      float mask=1.-smoothstep(-.6,.7,sd);
      float alpha=mask*clamp(.035+edge*.18+rim*(.32+upper*.18)+shine*.065+u_press*.035,0.,.59);
      gl_FragColor=vec4(reflected,alpha);
    }`;
  function makeRenderer(){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
    const gl=canvas.getContext('webgl',{alpha:true,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:true,premultipliedAlpha:false,failIfMajorPerformanceCaveat:true});
    if(!gl)return null;
    function compile(type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){gl.deleteShader(s);return null;}return s;}
    const vs=compile(gl.VERTEX_SHADER,vertex),fs=compile(gl.FRAGMENT_SHADER,fragment);
    if(!vs||!fs){gl.getExtension('WEBGL_lose_context')?.loseContext();return null;}
    const p=gl.createProgram();gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);gl.deleteShader(vs);gl.deleteShader(fs);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS)){gl.getExtension('WEBGL_lose_context')?.loseContext();return null;}
    gl.useProgram(p);const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
    const pos=gl.getAttribLocation(p,'a_position');gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
    const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    const names=['u_image','u_resolution','u_texOrigin','u_texExtent','u_light','u_borderRadius','u_edgeIntensity','u_rimIntensity','u_tone','u_press'];const u=Object.fromEntries(names.map(n=>[n,gl.getUniformLocation(p,n)]));
    gl.uniform1i(u.u_image,0);gl.clearColor(0,0,0,0);
    return {canvas,gl,tex,u,buf,p,dispose(){gl.deleteTexture(tex);gl.deleteBuffer(buf);gl.deleteProgram(p);gl.getExtension('WEBGL_lose_context')?.loseContext();}};
  }
  let renderer=null,failed=false,raf=0,initialized=false;
  const states=new Map(),visible=new Set(),dirty=new Set();
  const texCanvas=document.createElement('canvas');texCanvas.width=512;texCanvas.height=288;
  const paint=texCanvas.getContext('2d');if(!paint)return;
  const stage=document.querySelector('.ymc-stage-atmosphere img');
  let textureKey='';
  function texture(hero,light){
    const key=`${hero}:${light}:${stage?.complete}`;if(textureKey===key)return;textureKey=key;
    paint.fillStyle=light?'#faf8f4':'#0b0907';paint.fillRect(0,0,512,288);
    const grad=paint.createRadialGradient(256,210,0,256,210,320);
    grad.addColorStop(0,light?'#ffe2b3':'#6a2a10');grad.addColorStop(.46,light?'#fff2dd':'#2a190e');grad.addColorStop(1,light?'#faf8f4':'#0b0907');paint.fillStyle=grad;paint.fillRect(0,0,512,288);
    if(hero&&stage?.complete&&stage.naturalWidth){paint.globalAlpha=light?.42:.9;paint.drawImage(stage,0,0,512,288);paint.globalAlpha=1;}
    const {gl}=renderer;gl.bindTexture(gl.TEXTURE_2D,renderer.tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,texCanvas);
  }
  function fallback(){failed=true;renderer?.dispose();renderer=null;for(const s of states.values()){s.node.remove();delete s.el.dataset.liquidGlass;}dirty.clear();}
  function draw(s){
    if(!s.el.isConnected)return;const r=s.el.getBoundingClientRect();if(r.width<1||r.height<1||r.width>900||r.height>240)return;
    const light=root.dataset.theme==='light';const hero=s.el.closest('.download-hero,.platform-hero');texture(Boolean(hero),light);
    const {gl,canvas,u}=renderer;
    const scale=Math.min(window.devicePixelRatio||1,1.5,720/r.width,160/r.height);
    const w=Math.max(1,Math.round(r.width*scale)),h=Math.max(1,Math.round(r.height*scale));
    canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT);
    const border=parseFloat(getComputedStyle(s.el).borderTopLeftRadius)||12;
    gl.uniform2f(u.u_resolution,r.width,r.height);gl.uniform1f(u.u_borderRadius,Math.min(border,r.width/2,r.height/2));
    const hr=hero?.getBoundingClientRect();
    const ox=hr?(r.left-hr.left)/hr.width:.15,oy=hr?(r.top-hr.top)/hr.height:.15;
    gl.uniform2f(u.u_texOrigin,Math.max(0,Math.min(ox,.95)),Math.max(0,Math.min(oy,.95)));
    gl.uniform2f(u.u_texExtent,hr?r.width/hr.width:.70,hr?r.height/hr.height:.70);
    gl.uniform2f(u.u_light,s.x,s.y);gl.uniform1f(u.u_edgeIntensity,.027);gl.uniform1f(u.u_rimIntensity,.055);
    gl.uniform1f(u.u_tone,light?1:0);gl.uniform1f(u.u_press,s.press?1:0);
    gl.drawArrays(gl.TRIANGLES,0,6);
    if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR){fallback();return;}
    s.node.width=w;s.node.height=h;const context=s.node.getContext('2d');if(!context){fallback();return;}context.drawImage(canvas,0,0);
    if(!s.node.isConnected)s.el.insertBefore(s.node,s.el.children.length>1?s.el.children[1]:null);
    s.el.dataset.liquidGlass='webgl';
  }
  function schedule(s){if(s)dirty.add(s);if(!raf&&!document.hidden&&!disabled()&&!failed)raf=requestAnimationFrame(flush);}
  function flush(){raf=0;if(document.hidden||disabled()||failed)return;
    if(!renderer){renderer=makeRenderer();if(!renderer){fallback();return;}renderer.canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback();},{once:true});}
    // Render no more than four small controls in one frame, no perpetual loop.
    try{let count=0;for(const s of dirty){dirty.delete(s);if(!visible.has(s))continue;draw(s);if(failed)return;if(++count>=4)break;}}catch(_){fallback();return;}
    if(dirty.size)schedule();
  }
  function refresh(){textureKey='';for(const s of visible)schedule(s);}
  function attach(el){if(states.has(el))return;const node=document.createElement('canvas');node.className='liquid-glass-lens';node.setAttribute('aria-hidden','true');node.setAttribute('role','presentation');const s={el,node,x:.35,y:.12,press:false};states.set(el,s);io.observe(el);ro.observe(el);
    function point(e){if(motion.matches||disabled()||document.hidden)return;const r=el.getBoundingClientRect();if(!r.width||!r.height)return;s.x=Math.round(Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*8)/8;s.y=Math.round(Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))*5)/5;schedule(s);}
    const reset=()=>{s.x=.35;s.y=.12;s.press=false;schedule(s);};
    el.addEventListener('pointermove',point,{passive:true});el.addEventListener('pointerdown',e=>{if(e.button!==0||motion.matches)return;s.press=true;point(e);},{passive:true});el.addEventListener('pointerleave',reset,{passive:true});el.addEventListener('pointerup',reset,{passive:true});el.addEventListener('pointercancel',reset,{passive:true});el.addEventListener('blur',reset);
  }
  const io=new IntersectionObserver(records=>{for(const rec of records){const s=states.get(rec.target);if(!s)continue;if(rec.isIntersecting){visible.add(s);schedule(s);}else{visible.delete(s);dirty.delete(s);}}});
  const ro=new ResizeObserver(records=>{for(const r of records){const s=states.get(r.target);if(s&&visible.has(s))schedule(s);}});
  function prefs(){if(disabled()){if(raf)cancelAnimationFrame(raf);raf=0;dirty.clear();for(const s of states.values()){s.node.remove();delete s.el.dataset.liquidGlass;}return;}refresh();}
  function start(){if(initialized)return;initialized=true;document.querySelectorAll(selector).forEach(attach);new MutationObserver(refresh).observe(root,{attributes:true,attributeFilter:['data-theme']});stage?.addEventListener('load',refresh,{once:true});for(const m of [motion,transparency,forced])m.addEventListener?.('change',prefs);window.addEventListener('resize',refresh,{passive:true});document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});window.addEventListener('pageshow',refresh);window.addEventListener('pagehide',()=>{if(raf)cancelAnimationFrame(raf);raf=0;dirty.clear();});}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
