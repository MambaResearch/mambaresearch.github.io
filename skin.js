/* Coiled black skin. Pass 1 bakes the surface (normals, occlusion, opal grain) once
   per resize; pass 2 only relights it, so the light can move every frame cheaply. */
(() => {
const cv = document.getElementById('skin'), body = document.body;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const VS = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`;

const BAKE = `#version 300 es
precision highp float;precision highp int;
layout(location=0) out vec4 o0;   // normal.xy, occlusion, per-scale random
layout(location=1) out vec4 o1;   // opal grain direction.xy, density, phase
layout(location=2) out vec4 o2;   // head: height, eye, cover
uniform sampler2D uTile;uniform vec2 uHead;uniform float uHr;
const vec4 BOX=vec4(-620.,10.,1240.,1280.);
uniform vec2 uRes,uCtr;uniform float uPx,uW,uS;uniform int uAA;
const float PI=3.14159265;
float h1(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13);}
vec2 h2(vec2 p){return vec2(h1(p),h1(p+71.7));}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y);}
float fbm(vec2 p){return vn(p)*.5+vn(p*2.03+9.1)*.3+vn(p*4.1+3.7)*.2;}
// opal: angular flecks of ordered silica, each with its own facing
vec4 opal(vec2 w,vec2 px,float open){w+=1.1*(vec2(vn(w*1.7),vn(w*1.7+31.))-.5);
 vec2 wi=floor(w);float d1=9.,d2=9.;vec2 cid=vec2(0);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 c=wi+vec2(x,y);vec2 o=c+h2(c+5.)-w;float d=dot(o,o);if(d<d1){d2=d1;d1=d;cid=c;}else d2=min(d2,d);}
 float an=h1(cid+8.)*6.2831;
 float pocket=smoothstep(.46,.72,fbm(px/uW*2.3+11.));
 float den=(.22+.78*pocket)*smoothstep(.35,.9,h1(cid+2.))*smoothstep(0.,.34,sqrt(d2)-sqrt(d1));
 float fan=dot(w,vec2(cos(an),sin(an)));                 // ordered layers read as fine striae
 den*=.30+.95*pow(vn(vec2(fan*15.,dot(w,vec2(-sin(an),cos(an)))*3.5)),1.5)*1.5;
 return vec4(cos(an),sin(an),den*open,h1(cid+44.));
}
void surf(vec2 px,out vec4 a,out vec4 b){
 vec2 p=px-uCtr;p.y*=1.16;
 vec2 q=p/uW;p+=uW*.20*(vec2(vn(q*.8+4.),vn(q*.8+17.))-.5);
 float r=length(p),th=atan(p.y,p.x);
 float rr=r/uW-th/(2.*PI)+.12;
 float k=floor(rr),f=rr-k;
 float ph=th+2.*PI*k;                       // unbroken angle along the spiral
 float t=mix(-.93,.985,f);                   // the inner coil rests on the outer one
 float bz=sqrt(1.-t*t);
 vec2 er=p/max(r,1.),et=vec2(-er.y,er.x);
 float R=uW*.5;
 float s=uW*(ph*ph/(4.*PI)+ph*.44);          // arc length down the body
 float v=asin(t)*R*.86;
 vec2 g=vec2(s/(uS*.80),v/uS);               // rows along, columns around
 float r0=floor(g.x);
 float best=1e9;vec2 id=vec2(0),lc=vec2(0);float fw=2.;
 float cover=9.;
 // nearest row toward the head wins: each scale lies over the next
 for(int i=-1;i<=2;i++){float row=r0+float(i);float off=.5*mod(row,2.);float c0=floor(g.y-off+.5);
  for(int j=-1;j<=1;j++){float col=c0+float(j);vec2 d=vec2(g.x-row,(g.y-off-col)*2.);
   vec2 e=abs(d);e.x/=(d.x>0.?1.16:1.);
   float ff=pow(e.x,1.24)+pow(e.y,1.24);
   if(ff<1.&&best>1e8){best=row;id=vec2(row,col);lc=d;fw=ff;}
   else if(best>1e8)cover=min(cover,ff-1.);
  }}
 float rnd=h1(id+3.);vec2 rn=h2(id+19.)-.5;
 float edge=pow(clamp(fw,0.,1.),2.6);
 vec2 dir=normalize(vec2(lc.x*.8,lc.y)+1e-4);
 // polished dome, rolled edge, trailing tip lifted, slight individual set
 vec2 sn=dir*(.16*fw+.62*edge)+vec2(-.10,0.)+rn*vec2(.13,.17);
 float grain=(vn(g*vec2(17.,26.))-.5)*.045+(vn(g*vec2(41.,58.))-.5)*.035;sn+=grain;
 vec3 n=normalize(vec3(et*sn.x+er*(sn.y*bz+t*.92),bz+.22));
 float groove=1.-smoothstep(.78,.99,fw)*.98;
 float under=smoothstep(0.,.62,cover);
 float seam=smoothstep(-.95,-.42,t)*(1.-smoothstep(.84,.975,t));
 float ao=groove*mix(.16,1.,under)*seam;
 a=vec4(n.xy,ao,rnd);
 b=opal(vec2(g.x*.6,g.y)*2.1,px,groove*seam);
}
void main(){vec2 px=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);
 vec4 A=vec4(0),B=vec4(0),a,b;
 for(int i=0;i<uAA;i++){vec2 j=vec2(fract(float(i)*.5+.25),fract(float(i)*.25+.125))-.5;if(uAA==1)j=vec2(0);
  surf((px+j)*uPx,a,b);A+=a;B+=b;}
 A/=float(uAA);B/=float(uAA);
 // the head: a sculpted relief laid into the same surface the coil lives in
 vec2 h=(px*uPx-uHead)/uHr*600.+vec2(0,640.),q=(h-BOX.xy)/BOX.zw;o2=vec4(0);
 vec2 cq=(h-vec2(0,650))/(BOX.zw*1.35)+.5;
 if(all(greaterThan(cq,vec2(.004)))&&all(lessThan(cq,vec2(.996))))o2.w=textureLod(uTile,(cq+vec2(3,1))*vec2(.25,.5),0.).r;
 if(all(greaterThan(q,vec2(.002)))&&all(lessThan(q,vec2(.998)))){
  float lod=log2(max(1.,600./uHr*uPx*1024./1240.));
  #define T(col,row) textureLod(uTile,(q+vec2(col,row))*vec2(.25,.5),lod).r
  float m=T(3.,0.);
  if(m>.002){vec2 n=vec2(T(0.,0.),T(1.,0.))*2.-1.004;float e=T(1.,1.),oc=T(2.,0.);
   n+=(1.-e)*((vn(h*.42)-.5)*.045+(vn(h*.21)-.5)*.03);
   vec4 ha=vec4(n,oc,T(2.,1.)),hb=opal(h/uHr*vec2(uHr/52.,uHr/52.),h*.9+300.,oc*(1.-e)*.62);
   // at the outline the two surfaces meet in shadow; never average them into a lit edge
   float open=min(1.,abs(m*2.-1.)*1.1);A=m<.5?A:ha;A.z*=open*open;B=m<.5?B:hb;B.z*=open;}
  o2=vec4(T(0.,1.)*640./600.*uHr,m>.002?T(1.,1.):0.,m,o2.w);}
 o0=A;o1=B;}`;

const LIGHT = `#version 300 es
precision highp float;
out vec4 o;uniform sampler2D uA,uB,uC;
uniform vec2 uRes,uSize,uHead;uniform float uGl,uPx,uHr,uExp,uOp,uT,uNarrow;uniform vec3 uL;uniform vec2 uK;
vec3 fire(float x){ // sapphire, teal, emerald; amber and crimson are rare
 vec3 c=mix(vec3(.05,.13,.95),vec3(.02,.55,.80),smoothstep(0.,.35,x));
 c=mix(c,vec3(.05,.80,.36),smoothstep(.35,.66,x));
 c=mix(c,vec3(.95,.52,.07),smoothstep(.76,.87,x));
 return mix(c,vec3(.92,.10,.12),smoothstep(.90,.98,x));}
float box(vec2 r,vec2 c,vec2 h,float s){vec2 d=abs(r-c)-h;return (1.-smoothstep(-s,s,d.x))*(1.-smoothstep(-s,s,d.y));}
void main(){
 ivec2 ip=ivec2(gl_FragCoord.xy);vec4 a=texelFetch(uA,ip,0),b=texelFetch(uB,ip,0),k=texelFetch(uC,ip,0);
 vec2 px=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)*uPx;
 vec3 n=vec3(a.xy,sqrt(max(.02,1.-dot(a.xy,a.xy))));
 float eye=k.y*k.z;
 vec3 toL=vec3(uL.xy-px,uL.z-k.x*.5);float dist=length(toL);vec3 L=toL/dist;
 vec3 H=normalize(L+vec3(0,0,1));float nh=max(dot(n,H),0.);
 float fall=1./(1.+pow(dist/(uL.z*2.1),3.));
 vec2 uv=px/uSize;
 float ground=max(1.*(1.-smoothstep(.32,1.,length((px-vec2(uNarrow>.5?120.:uSize.x*.115,uNarrow>.5?40.:min(uSize.y*.085,78.)))/vec2(max(300.,uSize.x*.24),140.)))),mix(smoothstep(.66,.86,uv.y)*smoothstep(.08,.40,uv.x),smoothstep(.70,.86,uv.y),uNarrow));
 fall*=1.-.93*ground;
 vec2 R=2.*n.z*n.xy;                          // mirror direction for a frontal eye
 float key=box(R,uK,vec2(.62,.20),.17);       // overhead softbox
 float fill=box(R,vec2(-uK.x*1.6+.5,.62),vec2(.20,.42),.24);
 float gloss=mix(.55,1.,a.w);
 vec3 c=vec3(.0065,.0075,.0090)*(.5+n.z);
 c+=vec3(.047,.056,.068)*key*gloss*uGl;
 c+=vec3(.018,.024,.032)*fill*gloss;
 c+=vec3(.46,.50,.54)*pow(nh,40.)*fall*gloss*uGl;
 c+=vec3(.032,.038,.046)*pow(nh,7.)*fall*uGl;
 // side reflectors model the cheeks and temples
 c+=vec3(.030,.036,.044)*k.z*gloss*(box(R,vec2(.80,-.12+uK.y*.2),vec2(.10,.40),.16)+box(R,vec2(-.80,-.12+uK.y*.2),vec2(.10,.40),.16));
 c+=vec3(.010,.012,.015)*k.z*pow(1.-n.z,1.5);
 // the head stands proud: march toward the light through its height
 float sh=1.;vec2 dl=uL.xy-px;float len=length(dl);
 if(length(px-uHead)<uHr*2.6&&len>1.){vec2 dn=dl/len;float slope=max((uL.z*1.9+uHr*.5-k.x)/len,.28),
  jit=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  for(int i=0;i<28;i++){float s=uHr*(.04+1.5*pow((float(i)+jit)/28.,1.5));if(s>len)break;
   vec2 q=(px+dn*s)/uPx;float hh=texelFetch(uC,ivec2(q.x,uRes.y-q.y),0).x;
   sh=min(sh,1.-smoothstep(0.,.10+.30*s/uHr,(hh-k.x-s*slope)/uHr-.015-.05*k.z));}}
 // wet black eye: one window, one point of light, a breath of iris
 vec3 wet=vec3(.0011,.0014,.0019);
 wet+=vec3(.17,.195,.22)*box(R,vec2(uK.x*.6,-.62),vec2(.34,.15),.06)*(.35+.65*a.z);
 wet+=vec3(.020,.025,.031)*box(R,vec2(uK.x*.6,.72),vec2(.5,.10),.12);
 wet+=(vec3(1.7,1.8,1.9)*pow(nh,520.)+vec3(.045,.052,.060)*pow(nh,18.))*(.3+.7*fall);
 float back=max(0.,dot(n.xy,-L.xy));                                   // light gathered on the far side of the lens
 wet+=mix(vec3(.004,.026,.046),vec3(.006,.034,.026),.5+.5*n.y)*pow(back,3.)*(.2+fall)*uOp;
 // play of colour: a fleck fires only while the half-angle matches its facing
 float w=dot(H.xy*1.35-n.xy*.55+uK*.35,b.xy)*1.5+b.w;
 float ph=fract(w);float win=smoothstep(.0,.22,ph)*smoothstep(1.,.72,ph);
 float amb=.085+.05*key;
 c+=fire(fract(b.w*3.7+w*.42+(a.w-.5)*.10))*b.z*win*(amb*uOp+.80*fall*pow(nh,3.))*uOp*.30;
 c*=a.z;
 c=mix(c,wet*smoothstep(.02,.40,a.z),eye);c*=mix(1.,sh,mix(.84,.25,eye));
 // the coil sinks away behind the head; type gets quiet ground
 vec2 hd=(px-uHead)/uHr-vec2(0,.05);c*=mix(mix(.42,1.,smoothstep(.8,1.6,length(hd*vec2(1.,.94))))*(1.-.97*pow(k.w,1.9)),1.,smoothstep(.45,.55,k.z));
 c*=1.-.72*ground;
 vec2 vg=(uv-.5)*vec2(1.,.9);c*=1.-.75*dot(vg,vg);
 c*=uExp;
 c=c/(1.+c*.55);c=pow(c,vec3(1./2.2));
 c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;
 o=vec4(c,1);}`;

const gl = cv.getContext('webgl2', {alpha:false, antialias:false, powerPreference:'low-power', preserveDrawingBuffer:/still/.test(location.hash)});
let bake, light, fbo, tA, tB, tC, tH, W=0, H=0, dpr=1, half=false, live=!!gl;
function prog(fs){const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,fs]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);
  if(!gl.getShaderParameter(h,gl.COMPILE_STATUS)&&!gl.isContextLost())throw Error(gl.getShaderInfoLog(h));gl.attachShader(p,h)}gl.linkProgram(p);
  const u={};for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS)||0;i<n;i++){const a=gl.getActiveUniform(p,i).name;u[a]=gl.getUniformLocation(p,a)}return{p,u}}
function init(){half=!!(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'));if(!half)throw Error('no float targets');bake=prog(BAKE);light=prog(LIGHT);fbo=gl.createFramebuffer();gl.bindVertexArray(gl.createVertexArray())}
function upload(){tH=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tH);gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,gl.RED,gl.UNSIGNED_BYTE,relief);gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,3)}
function tex(w,h){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA16F,w,h);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);return t}
if(live)try{init()}catch(e){console.warn(e);live=false}
if(!live){cv.remove();body.classList.add('still')}

let head={x:0,y:0,r:1}, relief=null;
function layout(){
  W=innerWidth;H=innerHeight;const tall=W<=760&&H>W;
  head=tall?{x:W/2,y:H*.455,r:Math.min(W*.43,H*.245)}:{x:W/2,y:H*(H<=520?.47:.485),r:Math.min(H*.315,W*.24)};
  if(!live||!relief)return;
  dpr=Math.min(devicePixelRatio||1,2,Math.sqrt(3.8e6/(W*H)));
  const w=Math.round(W*dpr),h=Math.round(H*dpr);cv.width=w;cv.height=h;
  gl.deleteTexture(tA);gl.deleteTexture(tB);gl.deleteTexture(tC);tA=tex(w,h);tB=tex(w,h);tC=tex(w,h);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tA,0);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT1,gl.TEXTURE_2D,tB,0);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT2,gl.TEXTURE_2D,tC,0);
  gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1,gl.COLOR_ATTACHMENT2]);
  gl.viewport(0,0,w,h);gl.useProgram(bake.p);const u=bake.u;
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tH);gl.uniform1i(u.uTile,0);gl.uniform2f(u.uHead,head.x,head.y);gl.uniform1f(u.uHr,head.r);
  const coil=Math.max(230,Math.min(430,Math.sqrt(W*H)*.33));
  gl.uniform2f(u.uRes,w,h);gl.uniform1f(u.uPx,W/w);gl.uniform2f(u.uCtr,head.x,head.y-head.r*.12);
  gl.uniform1f(u.uW,coil);gl.uniform1f(u.uS,coil*.122);gl.uniform1i(u.uAA,dpr>1.6?2:4);
  gl.drawArrays(gl.TRIANGLES,0,3);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
}

/* one light for the whole animal */
const L={x:0,y:0}; let ptr=null, ptrAt=-1e9, t0=0, last=0;
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
function target(t){
  const d=[W*(.5-.47*Math.cos(t*Math.PI*2/26)),H*.5];   // left to right and back, through the middle
  if(!ptr)return d;const k=clamp(1-(t-ptrAt-6)/4,0,1);return[d[0]+(ptr[0]-d[0])*k,d[1]+(ptr[1]-d[1])*k];
}
function draw(t){
  const ex=reduce.matches?1:1-Math.pow(1-clamp(t/2.6,0,1),3);
  if(live&&!gl.isContextLost()){
    gl.viewport(0,0,cv.width,cv.height);gl.useProgram(light.p);const u=light.u;
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tA);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,tB);gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,tC);gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(u.uA,0);gl.uniform1i(u.uB,1);gl.uniform1i(u.uC,2);
    gl.uniform2f(u.uRes,cv.width,cv.height);gl.uniform1f(u.uPx,W/cv.width);gl.uniform2f(u.uSize,W,H);
    gl.uniform2f(u.uHead,head.x,head.y);gl.uniform1f(u.uHr,head.r);gl.uniform1f(u.uExp,ex);gl.uniform1f(u.uOp,1);gl.uniform1f(u.uGl,1);
    gl.uniform1f(u.uNarrow,W<=760?1:0);gl.uniform3f(u.uL,L.x,L.y,Math.sqrt(W*H)*.27);
    gl.uniform2f(u.uK,-.18+Math.sin(t*.09)*.34,-.52+Math.sin(t*.07+1.)*.12);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
}
function step(now){
  const t=(now-t0)/1000,dt=Math.min(.1,(now-last)/1000);last=now;
  const[x,y]=target(t),k=1-Math.exp(-dt*4.5);L.x+=(x-L.x)*k;L.y+=(y-L.y)*k;
  draw(t);raf=requestAnimationFrame(step);
}
let raf=0;
function start(){cancelAnimationFrame(raf);if(document.hidden||!live||!relief)return;last=performance.now();
  if(reduce.matches){rest();return}raf=requestAnimationFrame(step)}
function rest(){L.x=W*.33;L.y=H*.34;draw(8)}
let seen=null; // browsers fire a move on load with a still mouse: only a change of position counts
addEventListener('pointermove',e=>{const s=e.clientX+','+e.clientY,moved=seen!==null&&seen!==s;seen=s;if(!moved)return;ptr=[e.clientX,e.clientY];ptrAt=(performance.now()-t0)/1000},{passive:true});
addEventListener('pointerdown',e=>{ptr=[e.clientX,e.clientY];ptrAt=(performance.now()-t0)/1000},{passive:true});
let rz;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>{layout();if(reduce.matches)rest()},80)});
document.addEventListener('visibilitychange',()=>document.hidden?cancelAnimationFrame(raf):start());
reduce.addEventListener('change',start);
cv.addEventListener('webglcontextlost',e=>e.preventDefault());
cv.addEventListener('webglcontextrestored',()=>{init();upload();layout();start()});

if(live){relief=new Image;relief.src='head.jpg';relief.decode().then(()=>{upload();layout();L.x=W*.03;L.y=H*.5;t0=performance.now();start()})
  .catch(()=>{live=false;cv.remove();body.classList.add('still')})}
})();
