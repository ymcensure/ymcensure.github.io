/* Original native scroll world: five sculpted signal filaments fold into YMC.
   No third-party code, media, timer loop, custom scrolling, or UI hit surface. */
(()=>{
'use strict';
const reduced=matchMedia('(prefers-reduced-motion: reduce)'), hero=document.querySelector('.hero'), stage=hero?.querySelector('.hero-visual');
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)), ease=x=>{x=clamp(x);return x*x*(3-2*x)};
let alive=true, raf=0, gl=null, renderer=null, canvas=null, stageVisible=false, motionObserver=null, worldObserver=null, resizeObserver=null, previous=-1, paintedP=null, lastTime=0;
const active=new Set(), sections=[...document.querySelectorAll('main .visual-scene,main .feature-grid,main .mini-list')];
const onScreen=(r)=>r.bottom>0&&r.top<innerHeight;
function request(){if(!alive||reduced.matches||document.hidden||raf)return;raf=requestAnimationFrame(update);}
function shader(gl,type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){gl.deleteShader(s);throw Error(gl.getShaderInfoLog(s)||'shader unavailable');}return s;}
function makeRenderer(c){
 const g=c.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false,preserveDrawingBuffer:false,powerPreference:'low-power'});if(!g)return null;
 const vs=shader(g,g.VERTEX_SHADER,`
 precision mediump float;attribute vec3 position,normal; attribute float lane;
 uniform float aspect,progress; varying vec3 vN,vP; varying float vLane;
 void main(){vec3 p=position;float yaw=mix(-.29,.17,progress),pitch=mix(.14,-.06,progress);
 mat3 ry=mat3(cos(yaw),0.,-sin(yaw),0.,1.,0.,sin(yaw),0.,cos(yaw));
 mat3 rx=mat3(1.,0.,0.,0.,cos(pitch),sin(pitch),0.,-sin(pitch),cos(pitch));
 p=rx*ry*p;vN=rx*ry*normal;vP=p;vLane=lane;
 float z=6.9-p.z;gl_Position=vec4(p.x*3.1/aspect,p.y*3.1,(z-5.)*.50,z);}
 `);
 const fs=shader(g,g.FRAGMENT_SHADER,`
 precision mediump float;varying vec3 vN,vP;varying float vLane;
 uniform float progress;
 vec3 studio(vec3 r){
   float soft=pow(max(0.,dot(r,normalize(vec3(-.6,.8,.55)))),10.);
   float strip=pow(max(0.,dot(r,normalize(vec3(.84,.24,.68)))),27.);
   float top=pow(max(0.,dot(r,normalize(vec3(.0,1.,.1)))),4.);
   float base=.17+.16*max(0.,r.y);
   return vec3(base)+soft*vec3(1.35,1.15,.85)+strip*vec3(1.65,1.45,1.08)+top*vec3(.29,.34,.41);
 }
 void main(){
   vec3 N=normalize(vN),V=normalize(vec3(0.,0.,6.9)-vP);vec3 R=reflect(-V,N);
   vec3 T=refract(-V,N,.69);float fres=.20+.80*pow(1.-max(0.,dot(V,N)),4.);
   vec3 light=studio(R);vec3 through=studio(T);
   vec3 gold=mix(vec3(.70,.60,.44),vec3(1.0,.81,.45),smoothstep(.20,.88,progress));
   vec3 silver=vec3(.64,.69,.74);float k=1.-abs(vLane-2.)*.23;
   vec3 metal=mix(silver,gold,.42+.45*k);
   float rim=pow(1.-abs(dot(V,N)),3.);float lit=.24+.66*max(0.,dot(N,normalize(vec3(-.45,.75,1.))));
   vec3 col=metal*(lit*.37+light*(.66+fres*.45))+
       through*vec3(.42,.34,.22)*(1.-fres)*.42+rim*vec3(.44,.35,.19);
   col=pow(max(col,vec3(0.)),vec3(.83));gl_FragColor=vec4(col,1.);
 }`);
 const program=g.createProgram();g.attachShader(program,vs);g.attachShader(program,fs);g.linkProgram(program);g.deleteShader(vs);g.deleteShader(fs);if(!g.getProgramParameter(program,g.LINK_STATUS)){const message=g.getProgramInfoLog(program);g.deleteProgram(program);throw Error(message);}
 g.useProgram(program);const n=64, sides=20, stride=7, count=5*(n+1)*(sides+1), data=new Float32Array(count*stride), inds=new Uint16Array(5*n*sides*6);
 let o=0;for(let i=0;i<5;i++)for(let r=0;r<n;r++)for(let j=0;j<sides;j++){let a=i*(n+1)*(sides+1)+r*(sides+1)+j,b=a+sides+1;inds.set([a,b,a+1,b,b+1,a+1],o);o+=6;}
 const vb=g.createBuffer(),ib=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,vb);g.bufferData(g.ARRAY_BUFFER,data.byteLength,g.DYNAMIC_DRAW);g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,ib);g.bufferData(g.ELEMENT_ARRAY_BUFFER,inds,g.STATIC_DRAW);
 for(const [name,size,off] of [['position',3,0],['normal',3,3],['lane',1,6]]){const loc=g.getAttribLocation(program,name);g.enableVertexAttribArray(loc);g.vertexAttribPointer(loc,size,g.FLOAT,false,stride*4,off*4);}
 const asp=g.getUniformLocation(program,'aspect'),pu=g.getUniformLocation(program,'progress');
 g.enable(g.DEPTH_TEST);g.clearColor(0,0,0,0); // no background texture or opacity over the UI
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const unit=a=>{let l=Math.hypot(...a)||1;return a.map(v=>v/l);};
 function center(t,i,p,aspect){
  const u=t*2-1,k=i-2,m=ease((p-.06)/.62),phase=t*5.25+k*.36;
  const span=Math.min(3.0,aspect*2.15),w=[u*span, .89*Math.sin(phase+.18)+.21*Math.sin(t*9.5)+k*.19+.35*u, .75*Math.cos(phase)+.15*k];
  const h=[.15,.86,1.34,.59,.22][i],mid=-aspect*1.20,
   logo=[mid+k*(aspect<.83?.175:.24), -.37+u*h*.64, .04*k];
  return w.map((v,j)=>v+(logo[j]-v)*m);
 }
 function draw(p,w,h){
  const aspect=w/h;g.viewport(0,0,w,h);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);g.uniform1f(asp,aspect);g.uniform1f(pu,p);
  let o=0, m=ease((p-.06)/.62);
  for(let i=0;i<5;i++)for(let r=0;r<=n;r++){
   const t=r/n,c=center(t,i,p,aspect),c1=center(clamp(t+.004),i,p,aspect),c0=center(clamp(t-.004),i,p,aspect);
   const T=unit(c1.map((v,j)=>v-c0[j]));let B=unit(cross(T,[0,0,1])),N=unit(cross(B,T));
   const radiusBase=.057+.014*m, logoLength=[.15,.86,1.34,.59,.22][i]*1.28, waveLength=Math.min(3.0,aspect*2.15)*2+3, length=waveLength+(logoLength-waveLength)*m, cap=clamp(Math.min(t,1-t)*length/radiusBase),taper=Math.sqrt(Math.max(.002,1-(1-cap)*(1-cap))),radius=radiusBase*taper;
   for(let j=0;j<=sides;j++){const a=j/sides*Math.PI*2,norm=N.map((v,k)=>v*Math.cos(a)+B[k]*Math.sin(a));const pos=c.map((v,k)=>v+norm[k]*radius);data.set([...pos,...norm,i],o);o+=stride;}
  }
  g.bindBuffer(g.ARRAY_BUFFER,vb);g.bufferSubData(g.ARRAY_BUFFER,0,data);g.drawElements(g.TRIANGLES,inds.length,g.UNSIGNED_SHORT,0);
 }
 function dispose(){g.deleteBuffer(vb);g.deleteBuffer(ib);g.deleteProgram(program)}
 return {g,draw,dispose};
}
function mount(){
 if(!stage||reduced.matches||canvas)return;
 canvas=document.createElement('canvas');canvas.className='signal-world';canvas.setAttribute('aria-hidden','true');canvas.setAttribute('role','presentation');stage.prepend(canvas);
 try{renderer=makeRenderer(canvas);gl=renderer?.g}catch(e){console.warn('signal world:',e.message);renderer=null;}
 if(renderer){stage.classList.add('world-rendered');canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();renderer=null;stage.classList.remove('world-rendered');canvas.remove();canvas=null;gl=null;},{once:true});}
 else{canvas.remove();canvas=null;stage.classList.add('world-static');}
}
function update(ts=performance.now()){
 raf=0;if(!alive||reduced.matches||document.hidden)return;
 if(stage&&stageVisible){
  if(!canvas&&!stage.classList.contains('world-static'))mount();
  const r=hero.getBoundingClientRect(),s=stage.getBoundingClientRect();const target=clamp((72-r.top)/Math.max(300,r.height*.53));const dt=lastTime?Math.min(50,Math.max(1,ts-lastTime)):16;lastTime=ts;if(paintedP===null)paintedP=target;else paintedP+=(target-paintedP)*(1-Math.exp(-dt/155));if(Math.abs(target-paintedP)<.0025)paintedP=target;const p=paintedP;stage.dataset.motionTarget=target.toFixed(4);if(Math.abs(target-p)>.0025)request();
  const compact=innerWidth<=640;
  stage.style.setProperty('--world-progress',p.toFixed(4));
  stage.style.setProperty('--device-x',((compact?28:22)+(compact?16:44)*ease(p))+'px');
  stage.style.setProperty('--device-y',(-13*ease(p))+'px');
  stage.style.setProperty('--device-angle',((compact?0:-6)+8*ease(p))+'deg');
  stage.style.setProperty('--device-tilt',((compact?0:4)-4*ease(p))+'deg');
  if(canvas&&renderer&&onScreen(s)){const cw=canvas.clientWidth,ch=canvas.clientHeight;if(cw>0&&ch>0){const dpr=Math.min(devicePixelRatio||1,1.35,Math.sqrt(770000/(cw*ch))),w=Math.ceil(cw*dpr),h=Math.ceil(ch*dpr);
   const resized=canvas.width!==w||canvas.height!==h;if(resized){canvas.width=w;canvas.height=h}
   if(resized||Math.abs(p-previous)>.0009){renderer.draw(p,w,h);previous=p;stage.dataset.worldFrame=(+(stage.dataset.worldFrame||0)+1).toString();stage.dataset.motionProgress=p.toFixed(4);}
  }}
 }
 for(const node of active){const r=node.getBoundingClientRect();if(!onScreen(r))continue;
  const p=clamp((innerHeight-r.top)/(Math.min(r.height,innerHeight)*.74+innerHeight*.38)),v=ease(p);
  node.style.setProperty('--scene-progress',v.toFixed(4));
  node.style.setProperty('--scene-y',((1-v)*26).toFixed(2)+'px');
  node.style.setProperty('--scene-scale',(0.83+.17*v).toFixed(4));
  node.style.setProperty('--scene-angle',((1-v)*-17).toFixed(2)+'deg');
  node.style.setProperty('--scene-light',((-45+v*145)).toFixed(1)+'%');
  node.style.setProperty('--ring-scale',(1.34-.34*v).toFixed(3));node.style.setProperty('--ring-angle',(-29+21*v).toFixed(2)+'deg');
  if(node.classList.contains('feature-grid')||node.classList.contains('mini-list')){for(const child of node.children){if(!child.matches('.feature'))continue;const cr=child.getBoundingClientRect();if(cr.bottom<0||cr.top>innerHeight)continue;const q=ease((innerHeight-cr.top)/(innerHeight*.29));child.style.setProperty('--row-line',(.20+.80*q).toFixed(3));child.style.setProperty('--row-shift',((1-q)*8).toFixed(2)+'px');}}
 }
}
function stop(){paintedP=null;lastTime=0;if(raf)cancelAnimationFrame(raf);raf=0;active.clear();motionObserver?.disconnect();worldObserver?.disconnect();resizeObserver?.disconnect();if(renderer)renderer.dispose();renderer=null;gl=null;canvas?.remove();canvas=null;stage?.classList.remove('world-rendered');document.documentElement.classList.remove('premium-motion');}
function start(){if(reduced.matches||!('IntersectionObserver' in window)||!alive)return;
 document.documentElement.classList.add('premium-motion');
 if(stage){worldObserver=new IntersectionObserver(es=>{stageVisible=es[0].isIntersecting;if(!stageVisible){paintedP=null;lastTime=0}stage.dataset.worldActive=String(stageVisible&&!document.hidden);if(stageVisible)request();},{threshold:0});worldObserver.observe(stage);
 if('ResizeObserver' in window){resizeObserver=new ResizeObserver(()=>{previous=-1;request()});resizeObserver.observe(stage);}}
 motionObserver=new IntersectionObserver(es=>{for(const e of es){if(e.isIntersecting){active.add(e.target)}else active.delete(e.target)}request();},{threshold:0});
 sections.forEach(e=>motionObserver.observe(e));request();
}
addEventListener('scroll',request,{passive:true});addEventListener('resize',()=>{previous=-1;request()},{passive:true});document.addEventListener('visibilitychange',()=>{if(document.hidden){lastTime=0;if(raf)cancelAnimationFrame(raf);raf=0;if(stage)stage.dataset.worldActive='false'}else{if(stage)stage.dataset.worldActive=String(stageVisible);request()}});
reduced.addEventListener?.('change',()=>{stop();if(!reduced.matches)start()});addEventListener('pagehide',e=>{if(!e.persisted){alive=false;stop()}});addEventListener('pageshow',()=>request());
start();
})();
