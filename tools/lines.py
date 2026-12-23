"""Makes the glowing outlines of the loading scene: every edge of the model that the opening camera can see.
Run from the repo root after a build when the opening view changes, then build again."""
import base64,subprocess,time,numpy as np
from playwright.sync_api import sync_playwright
JS=r'''([narrow,tanX,tanY,W,H,least])=>{
 const {scene,camera}=shade, stop=stops[0], v=narrow?stop.narrow:stop;
 Object.defineProperty(window,'innerWidth',{value:narrow?500:1600,configurable:true});Object.defineProperty(window,'innerHeight',{value:900,configurable:true});
 shot(0,1,{...stop,eye:v.eye,look:v.look,night:0});
 camera.position.fromArray(v.eye);camera.lookAt(...v.look);camera.updateMatrixWorld(true);scene.updateMatrixWorld(true);
 const cam=camera.clone();cam.layers.enableAll();const n=.8,f=6000;cam.projectionMatrix.set(1/tanX,0,0,0, 0,1/tanY,0,0, 0,0,-(f+n)/(f-n),-2*f*n/(f-n), 0,0,-1,0);cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
 // distance of whatever is in front, trees left out
 const M=scene.constructor, Mesh=shade.scene.children.find(c=>c.isMesh), SM=Mesh.material.constructor, RT=shade.beautyRenderTarget.constructor;
 const paint=new SM({side:2,vertexShader:'varying vec3 q;void main(){vec4 p=vec4(position,1.0);\n#ifdef USE_INSTANCING\np=instanceMatrix*p;\n#endif\np=modelViewMatrix*p;q=p.xyz;gl_Position=projectionMatrix*p;}',fragmentShader:'varying vec3 q;void main(){gl_FragColor=vec4(length(q),0,0,1);}'});
 const hidden=[];scene.traverse(o=>{if(!o.visible)return;const m=o.material&&(o.material.name||'');if(o.isPoints||(o.isMesh&&(/leaf|bark|frond|guide|signblue|reed/.test(m)||o.geometry.type==='SphereGeometry'))){hidden.push(o);o.visible=false}});
 const rt=new RT(W,H,{type:1015});scene.overrideMaterial=paint;renderer.setRenderTarget(rt);renderer.setClearColor(0,1);renderer.clear();renderer.render(scene,cam);
 const deep=new Float32Array(W*H*4);renderer.readRenderTargetPixels(rt,0,0,W,H,deep);renderer.setRenderTarget(null);scene.overrideMaterial=null;hidden.forEach(o=>o.visible=true);
 const view=cam.matrixWorldInverse,V=camera.position.constructor,out=[],a=new V,b=new V,p=new V;
 const seg=(A,B,kind)=>{const small=kind===2?1:kind===5?2:kind===1?4:least; // A, B in world space
  a.copy(A).applyMatrix4(view);b.copy(B).applyMatrix4(view);if(a.z>-1&&b.z>-1)return;
  if(a.z>-1)a.lerp(b,(a.z+1)/(a.z-b.z));if(b.z>-1)b.lerp(a,(b.z+1)/(b.z-a.z));
  const px=q=>[(q.x/-q.z/tanX*.5+.5)*W,(q.y/-q.z/tanY*.5+.5)*H],[x0,y0]=px(a),[x1,y1]=px(b);const long=Math.hypot(x1-x0,y1-y0);if(long<small||(Math.max(x0,x1)<0)||Math.min(x0,x1)>W||Math.max(y0,y1)<0||Math.min(y0,y1)>H)return;
  const N=Math.min(900,Math.ceil(long/3));let from=-1;
  const at=t=>{const u=t/(-a.z)<0?0:(t*(-a.z))/((-b.z)+t*((-a.z)-(-b.z)));return p.copy(a).lerp(b,u)};
  const flush=(i,j)=>{const q=at(i/N).clone(),r=at(j/N).clone(),l=Math.hypot(x1-x0,y1-y0)*(j-i)/N;if(l<small)return;out.push([q.x/-q.z,q.y/-q.z,r.x/-r.z,r.y/-r.z,(q.length()+r.length())/2,kind,l])};
  for(let i=0;i<=N;i++){const q=at(i/N),X=Math.round((q.x/-q.z/tanX*.5+.5)*W),Y=Math.round((q.y/-q.z/tanY*.5+.5)*H);let ok=false;
   if(X>1&&Y>1&&X<W-2&&Y<H-2){let far=0;for(let u=-1;u<2;u++)for(let w=-1;w<2;w++){const d=deep[((Y+w)*W+X+u)*4];far=Math.max(far,d||1e6)}ok=q.length()<far*1.004+.25}
   if(ok&&from<0)from=i;if(!ok&&from>=0){flush(from,i-1);from=-1}}
  if(from>=0)flush(from,N)};
 const done=new Set();
 scene.traverse(o=>{if(!o.isMesh||o.isInstancedMesh||!o.visible)return;let q=o,root=o;while(q.parent){if(!q.visible)return;if(q.parent.parent)root=q.parent;q=q.parent}
  const m=(o.material.name||'');if(/terrain|line|yellow|blind|guide|signblue|turf|court|tower|puddle|water|lampglow|redlamp|seam/.test(m)||o.geometry.type==='PlaneGeometry'||o.geometry.type==='SphereGeometry')return;
  const P=o.geometry.getAttribute('position');if(!P||P.count<8)return;const ix=o.geometry.index;const names=[];for(let r=o;r;r=r.parent)names.push(r.name);const N=names.join(' ');
  const kind=/title/.test(N)?2:/ship/.test(N)?1:0;
  const C=ix?ix.count:P.count,I=i=>ix?ix.getX(i):i,key=new Map(),pts=[],id=i=>{const w=new V().fromBufferAttribute(P,i).applyMatrix4(o.matrixWorld),k=Math.round(w.x*50)+','+Math.round(w.y*50)+','+Math.round(w.z*50);let n=key.get(k);if(n===undefined){n=pts.length;pts.push(w);key.set(k,n)}return n};
  const edges=new Map();for(let t=0;t<C;t+=3){const T=[id(I(t)),id(I(t+1)),id(I(t+2))];if(T[0]===T[1]||T[1]===T[2]||T[0]===T[2])continue;const nrm=pts[T[1]].clone().sub(pts[T[0]]).cross(pts[T[2]].clone().sub(pts[T[0]])).normalize();
   for(let e=0;e<3;e++){const u=T[e],w=T[(e+1)%3],k=u<w?u*4194304+w:w*4194304+u,old=edges.get(k);if(!old)edges.set(k,{u,w,nrm,n:1});else{old.n++;if(Math.abs(old.nrm.dot(nrm))<.62)old.sharp=true}}}
  // some parts are not under a named group: the two barges
  let g=o;while(g.parent&&g.parent!==scene)g=g.parent;const far=g.position.distanceTo(camera.position);const barge=!g.name&&g.isGroup&&far<260;
  for(const e of edges.values())if(e.sharp||e.n===1)seg(pts[e.u],pts[e.w],kind||(barge?3:0))});
 // water: a grid on the surface
 const A=new V,B=new V;for(let g=-900;g<=900;g+=30)for(let s=-900;s<900;s+=30){seg(A.set(g,.12,s),B.set(g,.12,s+30),4);seg(A.set(s,.12,g),B.set(s+30,.12,g),4)}
 // trees: a trunk and a billowing crown, facing the camera
 const R=new V(1,0,0).applyQuaternion(camera.quaternion),mats=[];scene.traverse(o=>{if(o.isInstancedMesh&&(o.material.name==='bark')&&o.count<400&&!done.has(o)){const box=o.geometry.boundingBox||(o.geometry.computeBoundingBox(),o.geometry.boundingBox);if(box.max.y-box.min.y>3)mats.push(o)}});
 const mt=camera.matrixWorld.clone(),seen=new Set();for(const o of mats)for(let i=0;i<o.count;i++){o.getMatrixAt(i,mt);const c=new V().setFromMatrixPosition(mt);if(seen.has(Math.round(c.x)+','+Math.round(c.z)))continue;seen.add(Math.round(c.x)+','+Math.round(c.z));const d=c.distanceTo(camera.position);if(d>620)continue;
  let old=null;for(let k=0;k<=14;k++){const t=k/14*Math.PI*2,r=1+.13*Math.sin(t*5+i);const q=c.clone().addScaledVector(R,Math.cos(t)*4.6*r);q.y+=6.4+Math.sin(t)*3.1*r;if(old)seg(old,q,5);old=q}
  seg(c,c.clone().setY(c.y+3.4),5)}
 return out}'''
srv=subprocess.Popen(['python3','-m','http.server','8123','-d','docs'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);time.sleep(.6)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'])
    for name,narrow,tx,ty,W,H,cap in (('wide',False,.922,.73,3200,2534,9500),('tall',True,.565,.63,2200,2454,6500)):
        pg=b.new_page(viewport={'width':500 if narrow else 1200,'height':700});pg.set_default_timeout(400000);pg.on('pageerror',lambda e:print('E',e));pg.goto('http://localhost:8123/?preview&dpr=0.5');pg.wait_for_function('!!window.shot')
        r=pg.evaluate(JS,[narrow,tx,ty,W,H,7]);a=np.array(r,float);k=a[:,5]
        print(name,len(a),{int(q):int((k==q).sum()) for q in set(k)})
        # the longest lines matter most; letters, ship and barges keep all of theirs
        keep=np.isin(k,(1,2,3,5))*400+a[:,6];a=a[np.argsort(-keep)[:cap]];a=a[np.argsort(a[:,4])]
        q=np.empty((len(a),6),'<i2');q[:,:4]=np.clip(a[:,:4]*32000,-32767,32767);q[:,4]=np.minimum(a[:,4],32000);q[:,5]=a[:,5]
        q.tofile(f'src/lines-{name}.bin');print(q.nbytes)
        pg.close()
    b.close()
finally: srv.kill()
