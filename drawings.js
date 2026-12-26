/* 도면 출력 — 평면 · 단면 · 입면은 3D 모델을 실제로 잘라서, 유닛 상세 단면은 같은 치수표(CAPS)로 그린다.
   index.html이 PavilionDrawings(ctx)를 부르고, 각 함수는 { canvas, name } 을 돌려준다. 모든 PNG는 300dpi라 100% 크기로 넣으면 축척이 맞는다. */
window.PavilionDrawings=function(ctx){
'use strict';
const {THREE,S,CT,CAPS,byN,matKey,pEdges,roundPts,loopRest,ringPieces,rectPts}=ctx;
const PI=Math.PI,DPI=300,MM=DPI/25.4,INK='#1b1f22',MID='#7b8287',LIGHT='#c4c8ca';
const FONT='"Pretendard","Apple SD Gothic Neo","Malgun Gothic","Noto Sans CJK KR","Noto Sans KR",system-ui,sans-serif';
const add=(a,b)=>[a[0]+b[0],a[1]+b[1]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],mul=(a,k)=>[a[0]*k,a[1]*k],len=a=>Math.hypot(a[0],a[1]),nrm=a=>mul(a,1/(len(a)||1)),dot2=(a,b)=>a[0]*b[0]+a[1]*b[1];
const V=(x,y,z)=>new THREE.Vector3(x,y,z),num=v=>Math.round(v*1000).toLocaleString('en-US');

/* ---------------- sheet: a canvas measured in paper millimetres ---------------- */
function sheet(w,h,transparent){
  const c=document.createElement('canvas');c.width=Math.round(w*MM);c.height=Math.round(h*MM);const x=c.getContext('2d');
  if(!transparent){x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);}
  x.scale(MM,MM);x.lineJoin='miter';x.lineCap='butt';return{c,x,w,h};
}
function text(sh,X,Y,str,o){o=o||{};const x=sh.x;x.save();x.font=(o.b?600:400)+' '+(o.h||2.4)+'px '+FONT;x.fillStyle=o.col||INK;x.textAlign=o.al||'left';x.textBaseline=o.bl||'middle';
  x.translate(X,Y);if(o.rot)x.rotate(o.rot);
  if(o.bg){const w=x.measureText(str).width+1,k=(o.h||2.4)*1.3;x.save();x.fillStyle='#fff';x.fillRect(x.textAlign==='center'?-w/2:-.5,-k/2,w,k);x.restore();x.fillStyle=o.col||INK;}
  x.fillText(str,0,0);x.restore();}
function sheetTitle(sh,t,subt,scale){text(sh,12,12,t,{h:5.2,b:1});text(sh,12,18.6,subt,{h:2.6,col:MID});if(scale)text(sh,sh.w-12,12,scale,{h:4.2,b:1,al:'right'});}

/* DXF recorder: real size in mm, y up. Written as R12 so AutoCAD, SketchUp and Rhino all open it. */
const LAYERS={CUT:[7,'절단'],LAYER:[8,'벽 구성'],BEYOND:[8,'보이는 선'],HATCH:[9,'단열'],FURN:[30,'가구'],FRAME:[8,'틀'],JOINT:[4,'부착부'],DOOR:[5,'문·창'],SHEET:[9,'도면틀'],DIM:[1,'치수'],TEXT:[3,'글자']};
function dxfRec(){
  let ox=0,oy=0;const X=v=>f(v+ox),Y=v=>f(v+oy); /* at(x,y) moves the origin, so several sheets can share one file */
  const e=[],f=v=>(+v.toFixed(3)).toString(),uni=s=>[...s].map(ch=>{const k=ch.codePointAt(0);return k<127?ch:'\\U+'+k.toString(16).toUpperCase().padStart(4,'0');}).join('');
  /* line work waits in buf; flush() drops every stretch that already lies under a more important line, so nothing is drawn twice */
  const RANK=['CUT','FRAME','DOOR','LAYER','JOINT','BEYOND','FURN'];let buf=[];
  const pip=(p,P)=>{let o=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const m=P[i],n=P[j];if((m[1]>p[1])!==(n[1]>p[1])&&p[0]<(n[0]-m[0])*(p[1]-m[1])/(n[1]-m[1])+m[0])o=!o;}return o;};
  /* the stretches of a→b that a later filled shape does not paint over */
  const unmasked=(a,b,masks)=>{const d=sub(b,a),L=len(d);if(L<1e-6)return[];const u=mul(d,1/L),t=[0,L],n=[-u[1],u[0]];
    masks.forEach(M=>M.forEach((p,i)=>{const e=sub(M[(i+1)%M.length],p),D=u[0]*e[1]-u[1]*e[0];if(Math.abs(D)<1e-9)return;const w=sub(p,a),k=(w[0]*e[1]-w[1]*e[0])/D;if(k>0&&k<L)t.push(k);}));t.sort((p,q)=>p-q);
    const out=[];for(let i=1;i<t.length;i++){if(t[i]-t[i-1]<.01)continue;const m=add(a,mul(u,(t[i]+t[i-1])/2)),A=add(m,n),C=sub(m,n);if(masks.some(M=>pip(A,M)&&pip(C,M)))continue;const z=out[out.length-1];if(z&&t[i-1]-z[1]<.02)z[1]=t[i];else out.push([t[i-1],t[i]]);}
    return out.map(z=>[add(a,mul(u,z[0])),add(a,mul(u,z[1]))]);};
  const paintOver=()=>{const out=[];buf.forEach((q,i)=>{if(q.mask)return;const M=buf.slice(i+1).filter(m=>m.mask).map(m=>m.pts);if(!M.length){out.push(q);return;}
      const n=q.pts.length,E=[];for(let k=0;k<(q.closed?n:n-1);k++)E.push([q.pts[k],q.pts[(k+1)%n]]);const R=E.map(([a,b])=>unmasked(a,b,M));
      if(R.every((x,k)=>x.length===1&&Math.abs(len(sub(x[0][1],x[0][0]))-len(sub(E[k][1],E[k][0])))<.05))out.push(q);else R.flat().forEach(x=>out.push({pts:x,closed:false,l:q.l}));});buf=out;};
  const flush=()=>{paintOver();const acc=[],TOL=2.5,cover=(a,b,l)=>{const L=len(sub(b,a)),d=mul(sub(b,a),1/L);let free=[[0,L]];
      for(const s of acc){const T=l==='JOINT'&&s[2]==='FRAME'?12:l==='BEYOND'&&s[2]==='FRAME'?6:TOL,u=sub(s[0],a),w=sub(s[1],a),h=u[0]*d[1]-u[1]*d[0],g=w[0]*d[1]-w[1]*d[0];if(Math.abs(h)>T||Math.abs(g)>T||Math.abs(h-g)>TOL)continue; /* a clamp 10 mm outside its column reads as the column line */ const p=dot2(u,d),q=dot2(w,d),lo=Math.min(p,q)-1,hi=Math.max(p,q)+1;if(hi-lo<6)continue;
        free=free.flatMap(([x,y])=>hi<=x||lo>=y?[[x,y]]:[[x,lo],[hi,y]].filter(([m,n])=>n-m>(l==='JOINT'?14:4)));}
      return{L,d,free};};
    buf.filter(q=>q.pts.length>2||len(sub(q.pts[0],q.pts[1]))>(q.l==='JOINT'?14:8)).map((q,i)=>Object.assign(q,{i,r:RANK.indexOf(q.l)*2+(q.closed?0:1)})).sort((a,b)=>a.r-b.r||a.i-b.i).forEach(({pts,closed,l})=>{
      const S=[];pts.forEach((p,i)=>{const n=i+1<pts.length?pts[i+1]:closed?pts[0]:null;if(n&&len(sub(n,p))>.5)S.push([p,n,l]);});
      const R=S.map(([a,b])=>cover(a,b,l)),whole=R.every(r=>r.free.length===1&&r.free[0][0]===0&&r.free[0][1]===r.L);
      if(whole||(l==='CUT'&&closed&&R.some(r=>r.free.length)))raw(pts,closed,l);
      else R.forEach((r,i)=>r.free.forEach(([x,y])=>raw([add(S[i][0],mul(r.d,x)),add(S[i][0],mul(r.d,y))],false,l)));
      S.forEach(s=>acc.push(s));});
    buf=[];};
  const bb=[1e9,1e9,-1e9,-1e9];
  const raw=(pts,closed,l)=>{pts.forEach(p=>{const x=p[0]+ox,y=p[1]+oy;bb[0]=Math.min(bb[0],x);bb[1]=Math.min(bb[1],y);bb[2]=Math.max(bb[2],x);bb[3]=Math.max(bb[3],y);});e.push('0','POLYLINE','8',l,'66','1','10','0','20','0','30','0','70',closed?'1':'0');pts.forEach(p=>e.push('0','VERTEX','8',l,'10',X(p[0]),'20',Y(p[1]),'30','0'));e.push('0','SEQEND','8',l);};
  return{at(x,y){flush();ox=x;oy=y;},mask(pts){buf.push({pts,mask:true});},poly(pts,closed,l){RANK.includes(l)?buf.push({pts,closed,l}):raw(pts,closed,l);},
    line(a,b,l){e.push('0','LINE','8',l,'10',X(a[0]),'20',Y(a[1]),'30','0','11',X(b[0]),'21',Y(b[1]),'31','0');},
    circle(c,r,l){e.push('0','CIRCLE','8',l,'10',X(c[0]),'20',Y(c[1]),'30','0','40',f(r));},
    text(p,h,s,l,al,rot){const j=al==='center'?1:al==='right'?2:0;e.push('0','TEXT','8',l,'10',X(p[0]),'20',Y(p[1]),'30','0','40',f(h),'1',uni(s),'50',f(rot||0),'7','KOR');if(j)e.push('72',''+j,'11',X(p[0]),'21',Y(p[1]),'31','0');},
    toString(){flush();const L=Object.keys(LAYERS);return['0','SECTION','2','HEADER','9','$ACADVER','1','AC1009',...(bb[0]<bb[2]?['9','$EXTMIN','10',f(bb[0]),'20',f(bb[1]),'30','0','9','$EXTMAX','10',f(bb[2]),'20',f(bb[3]),'30','0']:[]),'0','ENDSEC','0','SECTION','2','TABLES',
      /* opening view: the whole drawing, not an empty corner */
      ...(bb[0]<bb[2]?['0','TABLE','2','VPORT','70','1','0','VPORT','2','*ACTIVE','70','0','10','0','20','0','11','1','21','1','12',f((bb[0]+bb[2])/2),'22',f((bb[1]+bb[3])/2),'13','0','23','0','14','10','24','10','15','10','25','10','16','0','26','0','36','1','17','0','27','0','37','0','40',f(Math.max(bb[3]-bb[1],(bb[2]-bb[0])/1.9)*1.05),'41','1.9','42','50','43','0','44','0','50','0','51','0','71','0','72','100','73','1','74','1','75','0','76','0','77','0','78','0','0','ENDTAB']:[]),
      '0','TABLE','2','LTYPE','70','1','0','LTYPE','2','CONTINUOUS','70','0','3','Solid line','72','65','73','0','40','0','0','ENDTAB',
      '0','TABLE','2','LAYER','70',''+L.length,...L.flatMap(k=>['0','LAYER','2',k,'70','0','62',''+LAYERS[k][0],'6','CONTINUOUS']),'0','ENDTAB',
      '0','TABLE','2','STYLE','70','1','0','STYLE','2','KOR','70','0','40','0','41','1','50','0','71','0','42','2.5','3','malgun.ttf','4','','0','ENDTAB',
      '0','ENDSEC','0','SECTION','2','ENTITIES',...e,'0','ENDSEC','0','EOF'].join('\r\n')+'\r\n';}};
}
/* frame: model metres → paper mm at 1:n, optionally echoed to the DXF at real size */
function frame(sh,X0,Y0,n,rec,rx,ry){
  const k=1000/n,P=p=>[X0+p[0]*k,Y0-p[1]*k],D=p=>[p[0]*1000+(rx||0),p[1]*1000+(ry||0)],x=sh.x;
  const f={n,k,P,sh,
    path(pts,o){o=o||{};if(!pts.length)return;x.beginPath();pts.forEach((p,i)=>{const q=P(p);i?x.lineTo(q[0],q[1]):x.moveTo(q[0],q[1]);});if(o.close)x.closePath();
      if(o.fill){x.fillStyle=o.fill;x.fill();}
      if(o.w!==0){x.save();x.strokeStyle=o.col||INK;x.lineWidth=(o.w||.18)*(f.wk||1);x.setLineDash(o.dash||[]);if(o.round){x.lineCap='round';x.lineJoin='round';}x.stroke();x.restore();}
      if(rec&&f.over&&o.close&&o.fill)rec.mask(pts.map(D));
      if(rec&&o.l!==null){if(o.dash&&pts.length===2){const a=D(pts[0]),b=D(pts[1]),L=len(sub(b,a)),u=mul(sub(b,a),1/L);for(let t=0,i=0;t<L;i++){const s=o.dash[i%o.dash.length]*n;if(i%2===0)rec.poly([add(a,mul(u,t)),add(a,mul(u,Math.min(L,t+s)))],false,o.l||'BEYOND');t+=s;}}
        else rec.poly(pts.map(D),!!o.close,o.l||'BEYOND');}},
    line(a,b,o){f.path([a,b],o);},
    rect(u0,v0,u1,v1,o){f.path([[u0,v0],[u1,v0],[u1,v1],[u0,v1]],Object.assign({close:true},o));},
    circle(c,r,o){o=o||{};const q=P(c);x.beginPath();x.arc(q[0],q[1],r*k,0,PI*2);if(o.fill){x.fillStyle=o.fill;x.fill();}if(o.w!==0){x.strokeStyle=o.col||INK;x.lineWidth=o.w||.18;x.stroke();}if(rec&&o.l!==null)rec.circle(D(c),r*1000,o.l||'BEYOND');},
    text(p,s,o){o=o||{};const q=P(p);text(sh,q[0]+(o.dx||0),q[1]+(o.dy||0),s,o);if(rec&&o.l!==null){const d=D(p),h=(o.h||2.4)*n*.75;rec.text([d[0]+(o.dx||0)*n,d[1]-(o.dy||0)*n-h/2],h,s,o.l||'TEXT',o.al,o.rot?-o.rot*180/PI:0);}},
    /* dimension between a and b, line pushed off by `off` paper-mm (+ = left of a→b) */
    dim(a,b,off,label){const d=nrm(sub(b,a)),nn=[-d[1],d[0]],m=off/k,A=add(a,mul(nn,m)),B=add(b,mul(nn,m)),t=.9/k,g=.8/k*Math.sign(off||1);
      const o={w:.1,col:'#50575c',l:'DIM'};if(off){f.line(add(a,mul(nn,g)),add(A,mul(nn,g)),o);f.line(add(b,mul(nn,g)),add(B,mul(nn,g)),o);}f.line(A,B,o);
      [A,B].forEach(q=>f.line(add(q,[-t*.7,-t*.7]),add(q,[t*.7,t*.7]),{w:.22,l:'DIM'}));
      const s=label||num(len(sub(b,a))),L=len(sub(b,a))*k,vert=Math.abs(d[1])>.7,tw=s.length*1.25,mid=mul(add(A,B),.5),o2={h:2.1,al:'center',l:'DIM'};
      if(L<tw+.6&&!vert)f.text(mid,s,Object.assign(o2,{dy:3.0}));
      else if(vert)f.text(mid,s,Object.assign(o2,L<tw+.6?{dx:-(tw/2+1.2)}:{dx:-1.7,rot:-PI/2}));else f.text(mid,s,Object.assign(o2,{dy:-1.7}));},
  };return f;
}
function scaleBar(sh,X,Y,n){const x=sh.x,u=n>=40?1:.5,cnt=n>=100?5:n>=40?3:4,w=u*1000/n;x.lineWidth=.15;x.strokeStyle=INK;
  for(let i=0;i<cnt;i++){x.fillStyle=i%2?'#fff':INK;x.fillRect(X+i*w,Y,w,1.2);x.strokeRect(X+i*w,Y,w,1.2);}
  for(let i=0;i<=cnt;i++)text(sh,X+i*w,Y+3.2,String(+(i*u).toFixed(1))+(i===cnt?' m':''),{h:2,al:'center'});}

/* ---------------- people ---------------- */
function person(f,u,v,pose,dir){
  const st=(pts,w)=>f.path(pts.map(p=>[u+p[0]*(dir||1),v+p[1]]),{w:w*f.k,col:'#a9afb3',round:1,l:null}),hd=(a,b)=>f.circle([u+a*(dir||1),v+b],.105,{fill:'#a9afb3',w:0,l:null});
  if(pose==='lie'){st([[-.72,.1],[-.05,.1]],.11);st([[.08,.12],[.5,.12]],.19);hd(.74,.13);}
  else if(pose==='floor'){st([[0,.1],[.02,.5]],.2);st([[.04,.08],[.38,.3],[.62,.07]],.11);st([[.02,.45],[.3,.28]],.07);hd(.03,.74);}
  else if(pose==='sit'){st([[0,.12],[.02,.5]],.2);st([[.02,.09],[.42,.1],[.44,-.3]],.12);st([[.02,.45],[.26,.24]],.07);hd(.03,.74);}
  else{st([[-.07,.07],[-.05,.82]],.12);st([[.08,.07],[.05,.82]],.12);st([[0,.9],[0,1.32]],.24);st([[-.17,1.34],[-.2,.85]],.07);st([[.17,1.34],[.2,.85]],.07);hd(0,1.57);}
}

/* ================= MODEL VIEWS: cut + hidden-line projection ================= */
const FACE={frame:'#fff',brace:'#fff',joint:'#fff',capsule:'#eef1f6',deck:'#fbf7ef',stair:'#fff',facade:'#f3f2f6',perf:'#e6e6ec',cloth:'#ecebf1',glassF:null,deckGlass:null,leaf:'#d3e1cc',pot:'#eee',soil:'#e9e4dc',paving:'#f3f3f1',door:'#cfd6e2',furn:'#f6f0e2',win:'#dcebf2',winF:'#fff',skin:'#eef1f6',insul:'#eef1f6',ply:'#eef1f6'};
const EDGE={win:null,leaf:null,facade:'#9a9fa8',perf:'#9a9fa8',cloth:'#9a9fa8',glassF:'#8a9096',deckGlass:'#8a9096',pot:'#8f9a8a',furn:'#6f6a5e'};
const CUTFILL={win:'#8fb8c9',winF:'#fff',insul:'#f7f1e1',ply:'#cfa878',facade:'#8f94a3',furn:'#fff',door:'#aab3c2',soil:'#b9b2a6',pot:'#8f9a8a',leaf:null,glassF:null,perf:null,cloth:null,deckGlass:'#7b8287'};
function collect(root){
  root.updateMatrixWorld(true);const out=[];
  root.traverse(o=>{if(!(o.isMesh||o.isLineSegments))return;let inst=null,bin=o;for(let p=o;p&&p!==root;p=p.parent){if(p.userData.inst&&!inst)inst=p.userData.inst;bin=p;}
    if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
    out.push({geo:o.geometry,line:!!o.isLineSegments,noEdge:!!o.userData.noEdge,key:o.isMesh?matKey(o.material):'capsule',mw:o.matrixWorld.clone(),inst,bin:bin.name||'',box:o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)});});
  return out;
}
const matF={},matE={};
const mf=k=>matF[k]||(matF[k]=new THREE.MeshBasicMaterial({color:FACE[k]||'#fff',side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:2}));
const me=k=>{const c=k in EDGE?EDGE[k]:'#3d4347';return matE[k]||(matE[k]=new THREE.LineBasicMaterial({color:c}));};
/* view: o origin on the cut plane, r right, u up, d look direction (r × u = -d), far */
function mkView(o,d,u,far){const r=new THREE.Vector3().crossVectors(d,u);return{o,d,u,r,far,uv:p=>{const q=p.clone().sub(o);return[q.dot(r),q.dot(u),q.dot(d)];}};}
let PR=null;
function project(items,vw,b,pxm){
  if(!PR){PR=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});PR.setPixelRatio(1);PR.setClearColor(0xffffff,1);}
  const g=new THREE.Scene();
  items.forEach(i=>{const put=o=>{o.matrixAutoUpdate=false;o.matrix.copy(i.mw);if(i.shift)o.matrix.premultiply(new THREE.Matrix4().makeTranslation(i.shift[0],i.shift[1],i.shift[2]));g.add(o);};
    if(i.line){put(new THREE.LineSegments(i.geo,me('capsule')));return;}
    if(FACE[i.key]!==null)put(new THREE.Mesh(i.geo,mf(i.key)));
    if(!i.noEdge&&EDGE[i.key]!==null)put(new THREE.LineSegments(pEdges(i.geo),me(i.key)));});
  const W=Math.ceil((b.u1-b.u0)*pxm),H=Math.ceil((b.v1-b.v0)*pxm),c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');
  x.fillStyle='#fff';x.fillRect(0,0,W,H);x.globalCompositeOperation='darken';
  const cam=new THREE.OrthographicCamera(-1,1,1,-1,0,vw.far);cam.matrixAutoUpdate=false;cam.matrix.makeBasis(vw.r,vw.u,vw.d.clone().negate()).setPosition(vw.o);cam.updateMatrixWorld(true);
  const T=2048;
  for(let ty=0;ty<H;ty+=T)for(let tx=0;tx<W;tx+=T){const w=Math.min(T,W-tx),h=Math.min(T,H-ty);PR.setSize(w,h,false);
    /* three one-pixel offsets thicken the 1px GL lines to about 0.17 mm on paper */
    for(const [jx,jy] of [[0,0],[1,0],[0,1]]){cam.left=b.u0+(tx+jx)/pxm;cam.right=cam.left+w/pxm;cam.top=b.v1-(ty+jy)/pxm;cam.bottom=cam.top-h/pxm;cam.updateProjectionMatrix();PR.render(g,cam);x.drawImage(PR.domElement,tx,ty);}}
  return c;
}
/* exact section of every mesh with the view's plane → closed loops in (u,v) */
function slice(items,vw){
  const res=[],v=V(0,0,0);
  items.forEach(i=>{if(i.line||i.key==='leaf')return;
    let lo=1e9,hi=-1e9;const bx=i.box;for(let q=0;q<8;q++){v.set(q&1?bx.max.x:bx.min.x,q&2?bx.max.y:bx.min.y,q&4?bx.max.z:bx.min.z);if(i.shift)v.add(V(...i.shift));const w=v.sub(vw.o).dot(vw.d);lo=Math.min(lo,w);hi=Math.max(hi,w);}
    if(lo>0||hi<0)return;
    const pos=i.geo.attributes.position,ix=i.geo.index,n=ix?ix.count:pos.count,P=[];
    for(let q=0;q<pos.count;q++){v.fromBufferAttribute(pos,q).applyMatrix4(i.mw);if(i.shift)v.add(V(...i.shift));P.push(vw.uv(v));}
    const seg=[],cr=(a,b)=>{if(a[0]>b[0]||(a[0]===b[0]&&(a[1]>b[1]||(a[1]===b[1]&&a[2]>b[2])))){const t=a;a=b;b=t;}const t=a[2]/(a[2]-b[2]);return[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];};
    for(let q=0;q<n;q+=3){const T=[0,1,2].map(k=>P[ix?ix.getX(q+k):q+k]),c=[];for(let k=0;k<3;k++){const a=T[k],b=T[(k+1)%3];if(a[2]<0!==b[2]<0)c.push(cr(a,b));}if(c.length===2&&len(sub(c[0],c[1]))>1e-7)seg.push(c);}
    if(!seg.length)return;
    const key=p=>Math.round(p[0]*2e4)+','+Math.round(p[1]*2e4),map=new Map(),put=(k,s)=>{map.has(k)?map.get(k).push(s):map.set(k,[s]);};
    seg.forEach((s,k)=>{put(key(s[0]),k);put(key(s[1]),k);});
    const used=new Set(),loops=[];let closed=true;
    seg.forEach((s,k)=>{if(used.has(k))return;used.add(k);const L=[s[0],s[1]];
      for(let g=0;g<seg.length;g++){const kk=key(L[L.length-1]);if(kk===key(L[0]))break;const nx=(map.get(kk)||[]).find(z=>!used.has(z));if(nx===undefined){closed=false;break;}used.add(nx);const z=seg[nx];L.push(key(z[0])===kk?z[1]:z[0]);}
      loops.push(L);});
    res.push({key:i.key,loops,closed,inst:i.inst});});
  return res;
}
function drawCuts(f,cuts,skip){
  const x=f.sh.x,ORDER=k=>k==='furn'?0:1;
  cuts.slice().sort((a,b)=>ORDER(a.key)-ORDER(b.key)).forEach(c=>{if(skip&&skip.includes(c.key))return;const fill=c.key in CUTFILL?CUTFILL[c.key]:INK;
    x.beginPath();c.loops.forEach(L=>{L.forEach((p,k)=>{const q=f.P(p);k?x.lineTo(q[0],q[1]):x.moveTo(q[0],q[1]);});if(c.closed)x.closePath();});
    if(c.closed&&fill){x.fillStyle=fill;x.fill('evenodd');}
    x.strokeStyle=c.key==='furn'?'#6f6a5e':fill||INK;x.lineWidth=c.closed?(c.key==='furn'?.13:.12):.35;x.stroke();});
}
/* paint a cut view: projection first, then the poché on top */
function paint(f,items,vw,b,skipCut){
  const img=project(items,vw,b,DPI/25.4*1000/f.n),p=f.P([b.u0,b.v1]);f.sh.x.drawImage(img,p[0],p[1],img.width/MM,img.height/MM);
  const cuts=slice(items,vw);drawCuts(f,cuts,skipCut);return cuts;
}
function extents(items,vw){const b={u0:1e9,u1:-1e9,v0:1e9,v1:-1e9},v=V(0,0,0);items.forEach(i=>{const x=i.box;for(let q=0;q<8;q++){v.set(q&1?x.max.x:x.min.x,q&2?x.max.y:x.min.y,q&4?x.max.z:x.min.z);const p=vw.uv(v);b.u0=Math.min(b.u0,p[0]);b.u1=Math.max(b.u1,p[0]);b.v0=Math.min(b.v0,p[1]);b.v1=Math.max(b.v1,p[1]);}});return b;}
const grow=(b,m)=>({u0:b.u0-m,u1:b.u1+m,v0:b.v0-m,v1:b.v1+m});

/* square frames get lettered axes; hexagon frames have three directions, so only overall sizes are given */
function axes(res){if(res.frame!==1&&res.frame!==4)return null;const X=new Set(),Z=new Set();res.cells.forEach(c=>{if(res.frame===4&&c.level%2)return;c.poly.forEach(p=>{X.add(Math.round(p[0]*1e3)/1e3);Z.add(Math.round(p[1]*1e3)/1e3);});});
  const s=a=>[...a].sort((p,q)=>p-q);return{X:s(X).map((v,i)=>({v,t:String(i+1)})),Z:s(Z).map((v,i)=>({v,t:String.fromCharCode(65+i)}))};}
function bubble(sh,X,Y,t){const x=sh.x;x.beginPath();x.arc(X,Y,2.7,0,PI*2);x.fillStyle='#fff';x.fill();x.strokeStyle=INK;x.lineWidth=.18;x.stroke();text(sh,X,Y+.1,t,{h:2.5,al:'center'});}
const rot=(c,k)=>{const th=c.fr.th+(k||0)*PI/2;return{x:[Math.cos(th),-Math.sin(th)],z:[Math.sin(th),Math.cos(th)]};};
const toW=(c,k,l)=>{const f=rot(c,k);return add(c.c,add(mul(f.x,l[0]-1.5),mul(f.z,l[1]-1.5)));};
const capCenter=(res,c)=>{const o=c.occ;if(o.pair)return mul(add(res.cells[o.pair[0]].c,res.cells[o.pair[1]].c),.5);if(o.group)return c.hexC;if(o.n===7){const a=c.poly[o.out],b=c.poly[(o.out+1)%4];return mul(add(a,b),.5);}return c.c;};
const caption=(res,seed)=>'배치 '+seed+' · '+byN[res.frame].name+' '+res.info.text.replace(/^\S+ (?=\d+×)/,'')+' · 최고 '+res.topH+'층';

/* ---------------- where to cut ---------------- */
function sectionPlanes(res){
  const caps=res.cells.filter(c=>c.occ&&c.occ.cat==='capsule'&&(!(c.occ.pair||c.occ.group)||c.occ.main)),doors={};res.doors.forEach(d=>{(doors[d.cap]=doors[d.cap]||[]).push(d);});
  const score=(p,dir)=>{const nn=[-dir[1],dir[0]];let s=0;const kinds=new Set();
    caps.forEach(c=>{const w=Math.abs(dot2(sub(capCenter(res,c),p),nn));if(w>.6)return;s+=2;kinds.add(c.occ.n);const d=(doors[c.id]||[])[0];if(d&&Math.abs(dot2(d.n,dir))>.95&&Math.abs(dot2(sub(d.p,p),nn))<d.w/2-.05)s+=2.5;});
    res.cells.forEach(c=>{if(Math.abs(dot2(sub(c.c,p),nn))<.6)s+=.25;});return s+kinds.size*2;};
  let A=null;
  res.cells.forEach(c=>{const o=c.occ;if(!o||o.cat!=='stair')return;let p,dir,look=null,bonus=0;
    if(o.n===24){const f=rot(c,o.rot);p=toW(c,o.rot,[1.2,.81]);dir=f.x;look=f.z;bonus=8;}
    else if(o.n===25&&o.pair[0]===c.id){const q=res.cells[o.pair[1]];dir=nrm(sub(q.c,c.c));p=c.c;bonus=8;}
    else if(o.n===26&&o.main){p=c.hexC;dir=nrm(sub(c.poly[1],c.poly[0]));bonus=6;}
    else if(o.n===28){p=c.c;dir=c.fr?c.fr.x:nrm(sub(c.poly[1],c.poly[0]));bonus=1;}
    else return;
    const s=score(p,dir)+bonus+c.level*.1;if(!A||s>A.s)A={p,dir,look,s,why:'계단'};});
  let B0=null;
  caps.forEach(c=>{const d=(doors[c.id]||[])[0];(d?[d.n]:[[1,0]]).forEach(dir=>{if(A&&Math.abs(dot2(dir,A.dir))>.5)return;const p=d?d.p:capCenter(res,c),s=score(p,dir);if(!B0||s>B0.s)B0={p,dir,s,why:'캡슐'};});});
  if(!A){let s=-1;caps.forEach(c=>{const d=(doors[c.id]||[])[0];if(!d)return;const dir=B0&&Math.abs(dot2(d.n,B0.dir))>.5?[-d.n[1],d.n[0]]:d.n,k=score(capCenter(res,c),dir);if(k>s){s=k;A={p:capCenter(res,c),dir,why:'캡슐'};}});}
  if(!B0&&A)B0={p:res.cells[0].c,dir:[-A.dir[1],A.dir[0]],why:'칸 중심'};
  if(!A){A={p:res.cells[0].c,dir:[1,0],why:'칸 중심'};B0=B0||{p:res.cells[0].c,dir:[0,1],why:'칸 중심'};}
  return[A,B0].map((q,i)=>{let look=q.look||[-q.dir[1],q.dir[0]];const jog=.0137; /* never lie exactly on a face */
    const o=add(q.p,mul(look,jog));const d=V(look[0],0,look[1]);return{id:'AB'[i],why:q.why,p:o,look,vw:mkView(V(o[0],0,o[1]),d,V(0,1,0),200)};});
}

/* ---------------- plans ---------------- */
const PLAN_CUT=1.38;            /* 1.2 m above the finished floor (+180) */
function planView(y){return mkView(V(0,y||0,0),V(0,-1,0),V(0,0,-1),1.6);}
function drawPlan(f,items,res,L,b,planes,first){
  const y0=L*S,vw=planView(y0+PLAN_CUT+.0037);
  const its=items.filter(i=>i.box.max.y>y0-.09&&i.box.min.y<y0+3.0&&!/조인트/.test(i.bin)&&!(i.key==='capsule'&&i.box.max.y<y0+.05)&&!(i.box.max.y<y0+.02&&!/^0[1-4]_/.test(i.bin)))
    /* the lower bunk's roof and the upper bunk's floor sit right at the cut height: lower the two-tier unit so its upper room is what gets cut */
    .map(i=>i.inst&&i.inst.n===6?Object.assign({},i,{shift:[0,-.42,0]}):i);
  /* only the storey below's stairs show through openings: everything else under the floor is left out */
  paint(f,its,vw,b,['door']);
  const uv=p=>[p[0],-p[1]];
  /* openings and voids */
  res.cells.filter(c=>c.level===L).forEach(c=>{
    if(L>0&&c.occ&&c.occ.n===21){const P=c.poly.map(uv),o={w:.12,col:MID,dash:[1.2,.8]};if(P.length===4){f.line(P[0],P[2],o);f.line(P[1],P[3],o);}else P.forEach((p,i)=>f.line(p,uv(c.c),o));}
    (c.holes||[]).forEach(h=>{if(!c.fr)return;const q=[[h[0],h[2]],[h[1],h[2]],[h[1],h[3]],[h[0],h[3]]].map(l=>uv(add(c.fr.p0,add(mul(c.fr.x,l[0]),mul(c.fr.z,l[1])))));f.path(q,{close:1,w:.16});f.line(q[0],q[2],{w:.1,dash:[1,.7]});const m=mul(add(q[0],q[2]),.5);if((h[1]-h[0])*(h[3]-h[2])>.6)f.text(m,'DN',{h:2.1,al:'center',bg:1});});
  });
  /* doors: leaf swung outwards */
  res.doors.filter(d=>Math.abs(Math.floor(d.y/S+1e-6)-L)<1e-6).forEach((d,i,all)=>{if(d.n0===6&&d.rungs)return;
    const t=[d.n[1],-d.n[0]],h=add(add(d.p,mul(t,-d.w/2)),mul(d.n,.05)),e=add(add(d.p,mul(t,d.w/2)),mul(d.n,.05)),tip=add(h,mul(d.n,d.w)),arc=[];
    for(let k=0;k<=14;k++){const a=k/14*PI/2;arc.push(uv(add(h,add(mul(t,Math.cos(a)*d.w),mul(d.n,Math.sin(a)*d.w)))));}
    f.path(arc,{w:.1,col:MID});f.line(uv(h),uv(tip),{w:.4});});
  /* stairs */
  const arrow=(pts,t)=>{const P=pts.map(uv);f.path(P,{w:.2});const a=P[P.length-2],e=P[P.length-1],d=nrm(sub(a,e)),q=1.8/f.k;[.45,-.45].forEach(r=>f.line(e,add(e,mul([d[0]*Math.cos(r)-d[1]*Math.sin(r),d[0]*Math.sin(r)+d[1]*Math.cos(r)],q)),{w:.2}));f.text(P[0],t,{h:2.1,al:'center',bg:1});};
  res.cells.filter(c=>c.level===L&&c.occ&&c.occ.cat==='stair').forEach(c=>{const o=c.occ;
    if(o.n===24)arrow([[.5,.81],[2.55,.81],[2.55,2.19],[1.5,2.19]].map(l=>toW(c,o.rot,l)),'UP');
    else if(o.n===25&&o.pair[0]===c.id){const q=res.cells[o.pair[1]],d=nrm(sub(q.c,c.c));arrow([add(c.c,mul(d,-.2)),add(q.c,mul(d,.35))],'UP');}
    else if(o.n===26&&o.main)f.text(uv(c.hexC),'UP',{h:2.1,al:'center',bg:1});
    else if(o.n===28)f.text(uv(c.c),'UP',{h:2.1,al:'center',bg:1});});
  /* unit tags */
  res.cells.filter(c=>c.level===L&&c.occ&&c.occ.cat==='capsule'&&(!(c.occ.pair||c.occ.group)||c.occ.main)).forEach(c=>tag(f,uv(capCenter(res,c)),c.occ.n));
  res.roof.filter(r=>r.n===12&&res.cells[r.id].level+1===L).forEach(r=>tag(f,uv(res.cells[r.id].c),12));
  if(first&&planes)planes.forEach(pl=>{const r=[pl.vw.r.x,pl.vw.r.z],ends=[];
    /* clip the section line to the plan's extents */
    let t0=-1e9,t1=1e9;[[pl.p[0],r[0],b.u0,b.u1],[-pl.p[1],-r[1],b.v0,b.v1]].forEach(([p,d,lo,hi])=>{if(Math.abs(d)<1e-6)return;let a=(lo-p)/d,z=(hi-p)/d;if(a>z)[a,z]=[z,a];t0=Math.max(t0,a);t1=Math.min(t1,z);});
    ends.push(add(pl.p,mul(r,t0)),add(pl.p,mul(r,t1)));f.line(uv(ends[0]),uv(ends[1]),{w:.22,col:'#c4472b',dash:[5,1.2,1,1.2]});
    ends.forEach(e=>{const q=f.P(uv(e)),x=f.sh.x,lk=[pl.look[0],pl.look[1]];x.fillStyle='#c4472b';x.beginPath();x.moveTo(q[0]+lk[0]*3.4,q[1]+lk[1]*3.4);x.lineTo(q[0]+lk[1]*1.5,q[1]-lk[0]*1.5);x.lineTo(q[0]-lk[1]*1.5,q[1]+lk[0]*1.5);x.fill();text(f.sh,q[0]-lk[0]*2.6,q[1]-lk[1]*2.6,pl.id,{h:3.2,b:1,al:'center',col:'#c4472b',bg:1});});});
}
function tag(f,p,n){const q=f.P(p),x=f.sh.x;x.beginPath();x.arc(q[0],q[1],2,0,PI*2);x.fillStyle='#fff';x.fill();x.strokeStyle='#4a67a5';x.lineWidth=.25;x.stroke();text(f.sh,q[0],q[1]+.1,String(n),{h:2.2,al:'center',col:'#2f4a86',b:1});}
function planAxes(f,ax,b){const u0=b.u0,v1=b.v1;
  if(!ax){return;}
  f.sh.x.save();f.sh.x.globalCompositeOperation='multiply'; /* keep the axes from drawing over the poché */
  ax.X.forEach(a=>{const p=f.P([a.v,v1]),q=f.P([a.v,b.v0]);f.line([a.v,v1],[a.v,b.v0],{w:.09,col:LIGHT,dash:[4,1,.6,1]});bubble(f.sh,p[0],p[1]-9,a.t);const x=f.sh.x;x.strokeStyle=MID;x.lineWidth=.1;x.beginPath();x.moveTo(p[0],p[1]-6.3);x.lineTo(p[0],p[1]);x.stroke();});
  ax.Z.forEach(a=>{const p=f.P([u0,-a.v]);f.line([u0,-a.v],[b.u1,-a.v],{w:.09,col:LIGHT,dash:[4,1,.6,1]});bubble(f.sh,p[0]-9,p[1],a.t);const x=f.sh.x;x.strokeStyle=MID;x.lineWidth=.1;x.beginPath();x.moveTo(p[0]-6.3,p[1]);x.lineTo(p[0],p[1]);x.stroke();});
  f.sh.x.restore();
  for(let i=1;i<ax.X.length;i++)f.dim([ax.X[i-1].v,v1],[ax.X[i].v,v1],3.6);
  for(let i=1;i<ax.Z.length;i++)f.dim([u0,-ax.Z[i].v],[u0,-ax.Z[i-1].v],3.6);
}
function plans(root,res,seed,tr,cols_){
  const items=collect(root),vw=planView(),n=100,ax=axes(res),planes=sectionPlanes(res),b=grow(extents(items.filter(i=>!/^3[67]_/.test(i.bin)),vw),.75);
  const N=res.topH,cols=cols_||(N>4?3:N>1?2:1),rows=Math.ceil(N/cols),pw=(b.u1-b.u0)*10,ph=(b.v1-b.v0)*10,cw=pw+26,ch=ph+32,sh=sheet(Math.max(150,12+cw*cols+4),26+ch*rows+16,tr);
  sheetTitle(sh,'층별 평면도',caption(res,seed)+' · 각 층 바닥 마감에서 1.2 m 위를 절단 (2단 캡슐은 위칸)','1:100');
  for(let L=0;L<N;L++){const X=12+13+(L%cols)*cw,Y=26+14+Math.floor(L/cols)*ch,f=frame(sh,X-b.u0*10,Y+b.v1*10,n);
    drawPlan(f,items,res,L,b,planes,L===0);planAxes(f,ax,b);
    if(!ax){const e=extents(items.filter(i=>/^0[1-4]_/.test(i.bin)),vw);f.dim([e.u0,b.v1],[e.u1,b.v1],3);f.dim([b.u0,e.v0],[b.u0,e.v1],3);}
    text(sh,X,Y+ph+6,(L+1)+'층 평면도',{h:3.6,b:1});text(sh,X+27,Y+ph+6.2,L?'+'+num(L*S):'±0',{h:2.6,col:MID});}
  const Y=sh.h-9;scaleBar(sh,12,Y-2,n);let X=74;[...new Set(res.cells.filter(c=>c.occ&&c.occ.cat==='capsule').map(c=>c.occ.n).concat(res.roof.filter(r=>r.n===12).map(()=>12)))].sort((p,q)=>p-q).forEach(k=>{if(X>sh.w-30)return;const f=frame(sh,X,Y,100);tag(f,[0,0],k);text(sh,X+3,Y,byN[k].name,{h:2.4});sh.x.font='400 2.4px '+FONT;X+=9+sh.x.measureText(byN[k].name).width;});
  return{canvas:sh.c,name:'drawing_plan_100.png'};
}

/* ---------------- sections ---------------- */
function levels(f,b,top){for(let L=0;L<=top;L++){const v=L*S;f.line([L?b.u0-.2:b.u1+.5,v],[b.u1+.9,v],{w:.09,col:MID,dash:[3,1]});const q=f.P([b.u1+.9,v]);
    const x=f.sh.x;x.fillStyle=INK;x.beginPath();x.moveTo(q[0],q[1]);x.lineTo(q[0]-1.2,q[1]-1.9);x.lineTo(q[0]+1.2,q[1]-1.9);x.fill();
    text(f.sh,q[0]+2.2,q[1]-1.4,L===0?'GL ±0':L===top?'틀 상단 +'+num(v):(L+1)+'층 +'+num(v),{h:2.3});}
  for(let L=0;L<top;L++)f.dim([b.u0-.2,L*S],[b.u0-.2,(L+1)*S],4);}
function groundLine(f,b){const x=f.sh.x,p=f.P([b.u0-.5,0]),q=f.P([b.u1+.5,0]);x.fillStyle='#d9d7d2';x.fillRect(p[0],p[1],q[0]-p[0],2.2);x.strokeStyle=INK;x.lineWidth=.5;x.beginPath();x.moveTo(p[0],p[1]);x.lineTo(q[0],p[1]);x.stroke();}
function drawSection(f,items,res,pl,b,withDims){
  const vw=pl.vw;
  paint(f,items,vw,{u0:b.u0,u1:b.u1,v0:0,v1:b.v1});groundLine(f,b);
  const nn=pl.look,U=p=>{const q=sub(p,pl.p);return q[0]*vw.r.x+q[1]*vw.r.z;};let k=0;
  res.cells.forEach(c=>{const o=c.occ;if(!o)return;const cap=o.cat==='capsule';if(cap&&(o.pair||o.group)&&!o.main)return;const q=cap?capCenter(res,c):c.c;if(Math.abs(dot2(sub(q,pl.p),nn))>.75)return;const y=c.level*S;
    if(cap){const d=res.doors.find(z=>z.cap===c.id),to=d?dot2(d.n,[vw.r.x,vw.r.z]):0,u=U(q);
      if(o.n===6){if(Math.abs(to)>.5)[.4,1.55].forEach(v=>person(f,u-.1*Math.sign(to),y+v,'lie',-Math.sign(to)));}
      else if(o.n===11)person(f,u-.8*Math.sign(to||1),y+1.25,'floor',Math.sign(to||1));
      else if(o.n===9)return;else person(f,u+.35*Math.sign(to||0),y+.25,'stand');}
    else if((o.cat==='floor'&&!c.holes&&![17,18,27].includes(o.n)||(o.n===21&&c.level===0))&&k++%2===0)person(f,U(q)+.3,y+(o.cat==='floor'?(o.n===13?.08:o.n===15?.07:o.n===16?.06:.18):0),'stand');});
  if(withDims)levels(f,b,res.topH);
}
function secAxes(f,ax,pl,b){if(!ax)return;const r=[pl.vw.r.x,pl.vw.r.z],along=Math.abs(r[0])>.7?['X',0]:['Z',1];
  const L=ax[along[0]].map(a=>({u:(a.v-pl.p[along[1]])*r[along[1]],t:a.t})).sort((p,q)=>p.u-q.u);
  L.forEach(a=>{f.line([a.u,-.25],[a.u,-1.0],{w:.1,col:MID});const q=f.P([a.u,-1.0]);bubble(f.sh,q[0],q[1]+2.7,a.t);});
  for(let i=1;i<L.length;i++)f.dim([L[i-1].u,-.62],[L[i].u,-.62],0);}
function secBounds(items,pl){const e=extents(items,pl.vw);return{u0:e.u0-.5,u1:e.u1+.5,v0:0,v1:e.v1+.25};}
function sections(root,res,seed,tr,side){
  const items=collect(root),ax=axes(res),pls=sectionPlanes(res),n=100,bs=pls.map(p=>secBounds(items,p)),w=Math.max(...bs.map(b=>(b.u1-b.u0)*10)),hs=bs.map(b=>b.v1*10+31),sh=side?sheet(bs.reduce((a,b)=>a+(b.u1-b.u0)*10+62,0),28+Math.max(...hs)+4,tr):sheet(Math.max(150,w+70),28+hs[0]+hs[1]+12,tr);
  sheetTitle(sh,'단면도',caption(res,seed),'1:100');let Y=28,X0=side?20:26;
  pls.forEach((pl,i)=>{const b=bs[i],f=frame(sh,X0-b.u0*10,Y+b.v1*10,n);drawSection(f,items,res,pl,b,true);secAxes(f,ax,pl,b);text(sh,X0,Y+b.v1*10+22,pl.id+' – '+pl.id+"' 단면도",{h:3.6,b:1});text(sh,X0+32,Y+b.v1*10+22.2,pl.why+'을 지나는 절단면',{h:2.6,col:MID});if(side)X0+=(b.u1-b.u0)*10+62;else Y+=hs[i];});
  if(!side)scaleBar(sh,26,sh.h-9,n);return{canvas:sh.c,name:'drawing_section_100.png'};
}
function section50(root,res,seed,tr){
  const items=collect(root),ax=axes(res),pl=sectionPlanes(res)[0],b=secBounds(items,pl),n=50,sh=sheet((b.u1-b.u0)*20+90,28+b.v1*20+46,tr),f=frame(sh,30-b.u0*20,28+b.v1*20,n);
  sheetTitle(sh,'대표 단면도 A – A\'',caption(res,seed),'1:50');drawSection(f,items,res,pl,b,true);secAxes(f,ax,pl,b);scaleBar(sh,30,sh.h-9,n);
  return{canvas:sh.c,name:'drawing_section_50.png'};
}
function elevations(root,res,seed,tr){
  const items=collect(root),n=100,all=new THREE.Box3();items.forEach(i=>all.union(i.box));const c=all.getCenter(V(0,0,0));
  const vs=[['정면도',V(0,0,-1),V(0,0,all.max.z+5)],['우측면도',V(-1,0,0),V(all.max.x+5,0,0)]].map(([t,d,o])=>({t,vw:mkView(o,d,V(0,1,0),200)}));
  const bs=vs.map(v=>{const e=extents(items,v.vw);return{u0:e.u0-.5,u1:e.u1+.5,v0:0,v1:e.v1+.25};}),w=Math.max(...bs.map(b=>(b.u1-b.u0)*10)),hs=bs.map(b=>b.v1*10+20),sh=sheet(Math.max(150,w+70),28+hs[0]+hs[1]+10,tr);
  sheetTitle(sh,'입면도',caption(res,seed),'1:100');let Y=28;
  vs.forEach((v,i)=>{const b=bs[i],f=frame(sh,26-b.u0*10,Y+b.v1*10,n);paint(f,items,v.vw,{u0:b.u0,u1:b.u1,v0:0,v1:b.v1});groundLine(f,b);person(f,b.u0+.55,0,'stand');person(f,b.u1-.4,0,'stand');levels(f,b,res.topH);text(sh,26,Y+b.v1*10+9,v.t,{h:3.6,b:1});Y+=hs[i];});
  scaleBar(sh,26,sh.h-8,n);return{canvas:sh.c,name:'drawing_elevation_100.png'};
}

/* ================= UNIT SECTIONS =================
   u runs along the door axis (door on the right), v is height above the storey level. The numbers come from CAPS / CT and the
   same positions index.html uses, so model and drawing stay in step. */
const CW={skin:.005,ins:.08,ply:.015};   /* 외장 5 + 단열·경량 프레임 80 + 내장 합판 15 = 100 */
const UNIT={
  5:{u0:.3,u1:2.7,cell:3,dw:.85,dh:2.0,W:2.34}, 6:{u0:.3,u1:2.7,cell:3,dw:.8,dh:.75,W:2.34}, 7:{u0:-1.2,u1:1.2,cell:3,dw:.85,dh:2.0,W:2.34},
  8:{u0:.3,u1:5.7,cell:6,dw:.9,dh:2.0,W:2.34}, 9:{u0:.5975,u1:2.3642,i0:.777,cell:2.5981,dw:.8,dh:2.0,sq:1}, 10:{u0:.5196,u1:4.6765,cell:5.1962,dw:.9,dh:2.0,sq:1},
  11:{u0:.3,u1:2.7,cell:3,dw:.8,dh:1.15,W:2.0}, 12:{u0:.33,u1:2.67,cell:3,dw:.8,dh:1.45,W:2.4,sq:1}};
function zigzag(f,L,amp,step,closed){ /* insulation symbol along a polyline */
  const P=closed?L.concat([L[0]]):L,out=[];let acc=0,s=1;
  for(let i=1;i<P.length;i++){const a=P[i-1],b=P[i],l=len(sub(b,a));if(l<1e-6)continue;const d=mul(sub(b,a),1/l),nn=[-d[1],d[0]];let t=step-acc;while(t<=l){out.push(add(add(a,mul(d,t)),mul(nn,amp*s)));s=-s;t+=step;}acc=l-(t-step);}
  f.path(out,{w:.09,col:'#a08a5c',l:'HATCH'});}
function shellCut(f,U,yb,h,detail,win){
  const cu=(U.u0+U.u1)/2,cv=yb+h/2,hw=(U.u1-U.u0)/2,hh=h/2,r=U.sq?.001:Math.min(.2,h*.2),fl=-hh+CT;
  const loop=o=>{const R=Math.max(.001,r-o/2),L=roundPts(rectPts(hw-o,hh-o),R);return L.map(p=>U.i0&&p[0]<0?[p[0]+(U.i0-U.u0-CT)*(o/CT),p[1]]:p);};
  const ops=[{n:[1,0],b0:fl,b1:fl+U.dh}];if(win)ops.push({n:[-1,0],b0:-(fl+win.y1),b1:-(fl+win.y0)});
  const mv=L=>L.map(p=>[p[0]+cu,p[1]+cv]),rings=ringPieces(loop(0),loop(CT),ops).map(mv);
  if(!detail)rings.forEach(R=>f.path(R,{close:1,fill:INK,w:.1,l:'CUT'}));
  else{rings.forEach(R=>f.path(R,{close:1,fill:'#f7f1e1',w:.45,l:'CUT'}));
    loopRest(loop(CW.skin+CW.ins/2),ops).forEach(L=>zigzag(f,mv(L),.033,.032,false));
    [CW.skin,CW.skin+CW.ins].forEach(o=>loopRest(loop(o),ops).forEach(L=>f.path(mv(L),{w:.13,l:'LAYER'})));
    rings.forEach(R=>f.path(R,{close:1,w:.45,l:null}));}
  if(win){const a=yb+CT+win.y0,b=yb+CT+win.y1,u=U.u0+.05;[[a,a+.04],[b-.04,b]].forEach(([p,q])=>f.rect(u-.04,p,u+.04,q,{fill:'#fff',w:detail?.25:.12,l:'DOOR'}));f.rect(u-.012,a+.04,u+.012,b-.04,{fill:'#8fb8c9',w:detail?.18:.08,l:'DOOR'});}
}
/* one unit. detail=true → 1:20 with layers; false → 1:50 silhouette for the comparison row */
function drawUnit(f,n,detail){
  const U=UNIT[n],C=CAPS[n],h=C.h,yb=C.yb,cell=U.cell,ybs=n===6?[C.yb,C.yb2]:[yb],top=n===12?null:S,B=.075,thin={w:.13,col:'#5d6469'},jt=Object.assign({fill:'#dfe9ea'},thin,{l:'JOINT'}),fm=Object.assign({fill:'#fff',l:'FRAME'},thin);f.over=true; /* later shapes cover earlier ones, in the DXF too */
  const beam=(u,v)=>{if(detail){f.rect(u-B,v-B,u+B,v+B,{fill:INK,w:.1,l:'CUT'});f.rect(u-B+.009,v-B+.009,u+B-.009,v+B-.009,{fill:'#fff',w:.1,l:'CUT'});}else f.rect(u-B,v-B,u+B,v+B,{fill:INK,w:.05,l:'CUT'});};
  /* beyond: columns, rails, anchors */
  if(n!==12){[0,cell].concat(n===8?[3]:[]).forEach(u=>f.rect(u-B,B,u+B,S-B,fm));f.rect(B,S-B,cell-B,S+B,fm);f.rect(B,-B,cell-B,B,fm);}
  else{f.rect(-B,-1.0,B,-B,fm);f.rect(cell-B,-1.0,cell+B,-B,fm);f.rect(B,-B,cell-B,B,fm);}
  /* triangle and hexagon: sloping brackets from the capsule's underside to the top of the beam */
  if(n===9||n===10)[[U.u0,B],[U.u1,cell-B]].forEach(([a,b])=>f.path([[a,yb-.09],[b,.075],[b,.155],[a,yb-.01]],Object.assign({close:1},jt)));
  if([5,6,7,8].includes(n)){f.rect(Math.min(0,U.u0),yb-.075,Math.max(cell>3?cell:3,U.u1),yb,jt);
    const H=n===6?2.2:h;(n===7?[]:[[U.u0,0],[U.u1,cell]]).forEach(([a,b])=>[yb+.3,yb+H-.3].forEach(v=>{f.rect(Math.min(a,b),v-.025,Math.max(a,b),v+.025,jt);f.rect(b-.085,v-.085,b+.085,v+.085,jt);}));}
  /* cut frame */
  if(n===12){beam(0,0);beam(cell,0);}else{beam(0,0);beam(cell,0);beam(0,S);beam(cell,S);if(n===8){beam(3,0);beam(3,S);}}
  /* floor outside the door */
  const dk0=n===7?1.5:cell+B,dk1=n===7?3-B:cell+(detail?.85:.4),deck={fill:detail?'#e9e2d3':INK,w:detail?.4:.1,l:'CUT'};
  if(n===12)f.path([[B,.08],[U.u1+.03,.08]],{w:.12,l:'BEYOND'});
  else{f.rect(dk0,0,dk1,.18,deck);if(n!==7)f.path([[dk1,-.06],[dk1,.06],[dk1-.05,.09],[dk1+.05,.12],[dk1,.15],[dk1,.26]],{w:.13});}
  if(n===12){f.rect(U.u1-.45,0,U.u1-.15,.08,{fill:detail?'#dfe9ea':INK,w:.2,l:'CUT'});f.rect(U.u0+.15,0,U.u0+.45,.08,{fill:detail?'#dfe9ea':INK,w:.2,l:'CUT'});}
  /* interior, then shell */
  ybs.forEach((y,i)=>{const fl=y+CT,iu0=U.i0||U.u0+CT,iu1=U.u1-CT,FN={fill:'#f3ead6',w:.2,col:'#6f6a5e',l:'FURN'};
    f.rect(iu0,fl,iu1,y+h-CT,{fill:'#fff',w:0,l:null});
    if(n===5||n===7){f.rect(iu1-1.1,fl+.7,iu1-.1,fl+.74,Object.assign({},FN,{w:.13}));f.rect(iu1-.14,fl,iu1-.1,fl+.7,Object.assign({},FN,{w:.13}));f.rect(iu1-.79,fl,iu1-.45,fl+.44,Object.assign({},FN,{w:.13}));
      f.rect(iu0,fl,iu0+.9,fl+.4,FN);f.rect(iu0,fl+1.55,iu0+.25,fl+1.58,FN);person(f,iu1-.72,fl,'stand');}
    if(n===6){f.rect(iu0,fl,iu0+2.0,fl+.15,FN);person(f,iu0+1.02,fl+.15,'lie',-1);}
    if(n===8){f.rect(iu0+.3,fl+.03,iu0+4.9,fl+.45,Object.assign({},FN,{w:.13}));f.rect(iu0+1.7,fl+.7,iu0+3.5,fl+.74,Object.assign({},FN,{w:.13}));[1.78,3.38].forEach(a=>f.rect(iu0+a,fl,iu0+a+.04,fl+.7,Object.assign({},FN,{w:.13})));person(f,iu0+.75,fl+.45,'sit');person(f,iu1-.55,fl,'stand');}
    if(n===9){f.rect(iu0+.31,fl+.7,iu0+1.29,fl+.74,Object.assign({},FN,{w:.13}));person(f,iu1-.35,fl,'stand');}
    if(n===10){f.rect(iu0,fl,iu0+.45,fl+.42,FN);f.rect(iu0+.75,fl,iu1-1.0,fl+.42,Object.assign({},FN,{w:.13}));person(f,iu0+.24,fl+.42,'sit');person(f,iu1-.6,fl,'stand');}
    if(n===11){f.rect(iu0,fl,iu0+.9,fl+.15,FN);person(f,iu0+.25,fl+.15,'floor');}
    if(n===12){f.rect(iu0,fl,iu0+.62,fl+.08,FN);f.rect(iu0+.87,fl,iu0+1.47,fl+.32,FN);person(f,iu0+.22,fl+.08,'floor');}
    if(n===9)f.rect(1.03,fl+C.win.y0,1.81,fl+C.win.y1,{fill:'#dcebf2',w:.15,col:'#5d6469',l:'DOOR'});
    shellCut(f,U,y,h,detail,n===9?null:C.win);
    /* door leaf (closed), hinged to open out */
    f.rect(U.u1-.08,fl,U.u1-.02,fl+U.dh,{fill:'#cfd6e2',w:.2,l:'DOOR'});if(n!==6)f.rect(U.u1-.02,fl+.95,U.u1+.03,fl+.99,{fill:INK,w:.05,l:'BEYOND'});
  });
  if(n===6){[.55,2.45].forEach(u=>f.rect(u-.05,1.2,u+.05,1.3,{fill:detail?'#dfe9ea':INK,w:.2,l:'BEYOND'}));for(let i=1;i<=3;i++)f.circle([U.u1+.23,.2+i*.32],.015,{fill:INK,w:.05});}
  if(n===11){[.6,2.4].forEach(u=>{f.rect(u-.015,2.4,u+.015,S-B,{fill:'#dfe9ea',w:.13});f.rect(u-.11,2.4,u+.11,2.44,{fill:'#dfe9ea',w:.13});});[[U.u1+.1,cell+B,.075,.67],[cell+B,cell+B+.3,.18,.33]].forEach(([a,b,v,H])=>f.rect(a,v,b,H,Object.assign({fill:'#fff'},thin)));}
  /* threshold plate from capsule face to deck */
  if(n!==11&&n!==12)f.rect(U.u1,yb+CT-.04,n===7?1.5:cell,yb+CT,{fill:detail?'#9fc3c7':INK,w:.2,l:'CUT'});
  if(n===7){f.rect(-1.1-.0375,yb-.075,-1.1+.0375,yb,{fill:detail?'#9fc3c7':INK,w:.2,l:'CUT'});f.line([-1.1,yb],[-.075,2.794],{l:'JOINT',w:detail?.45:.3,col:'#5d8a90',dash:detail?[3,1.2]:[1.6,.8]}); /* behind the far side wall, so dashed */}
}
const LAYERNOTE=['외장 알루미늄 패널 5','단열재 + 경량 형강 프레임 80','내장 합판 15'];
const NOTES={
 5:[[[.3025,.7],LAYERNOTE[0]],[[.345,1.95],LAYERNOTE[1]],[[.392,1.78],LAYERNOTE[2]],[[1.9,.1125],'받침 레일 □75 × 75 (보 위에 얹음)'],[[.15,2.25],'모서리 앵커 (기둥에 볼트 고정)'],[[3,-.03],'보 □150 × 150 각관'],[[2.85,.23],'문턱판 t40, 틈 300을 덮음'],[[3.45,.09],'앞 칸 바닥 (슬래브 t180)'],[[2.65,1.75],'여닫이문 850 × 2,000 (밖으로 열림)'],[[.8,.45],'침대 900 × 2,000 × 400'],[[.35,1.0],'고정창 1,400 × 850 (바닥 위 600)']],
 6:[[[.3025,.42],LAYERNOTE[0]],[[.7,1.325],LAYERNOTE[1]],[[1.35,1.115],LAYERNOTE[2]],[[1.9,.1125],'받침 레일 □75 × 75 (보 위에 얹음)'],[[2.45,1.25],'받침 블록 100 (아래·위 캡슐 사이)'],[[.15,2.05],'모서리 앵커 (기둥에 볼트 고정)'],[[3,-.03],'보 □150 × 150 각관'],[[2.85,.23],'문턱판 t40, 틈 300을 덮음'],[[2.65,1.75],'출입문 800 × 750 (위칸은 발판 3단)'],[[1.1,.32],'매트리스 1,400 × 2,000 × 150'],[[.35,.75],'고정창 1,000 × 400']],
 7:[[[-1.1975,.7],LAYERNOTE[0]],[[-1.155,1.95],LAYERNOTE[1]],[[-1.108,1.78],LAYERNOTE[2]],[[.5,.1125],'받침 레일 □75 × 75, 바깥으로 1,200 돌출'],[[-1.1,.1125],'가로 레일 □75 × 75 (타이 로드 하단 고정)'],[[-.235,2.38],'타이 로드 40 × 40 (옆벽 바깥, 숨은선)'],[[0,-.03],'보 □150 × 150 각관'],[[1.35,.23],'문턱판 t40, 틈 300을 덮음'],[[2.3,.09],'안쪽 반 칸 바닥 (슬래브 t180)'],[[1.15,1.75],'여닫이문 850 × 2,000 (밖으로 열림)'],[[-.7,.45],'침대 900 × 2,000 × 400'],[[-1.15,1.2],'고정창 1,800 × 850 (전망 쪽)']]};
function marker(sh,X,Y,t){const x=sh.x;x.beginPath();x.arc(X,Y,2.1,0,PI*2);x.fillStyle='#fff';x.fill();x.strokeStyle='#c4472b';x.lineWidth=.25;x.stroke();text(sh,X,Y+.1,String(t),{h:2.3,al:'center',col:'#c4472b',b:1});}
function unitDims(f,n){
  const U=UNIT[n],C=CAPS[n],h=C.h,yb=C.yb,ext=n===7?U.u0:0,x0=n===7?-1.2:-.075;
  f.dim([x0,0],[x0,S],15);
  if(n===6){[[0,.15],[.15,1.2],[1.2,1.3],[1.3,2.35],[2.35,3]].forEach(([a,b])=>f.dim([x0,a],[x0,b],7));[C.yb,C.yb2].forEach(y=>f.dim([1.95,y+CT],[1.95,y+h-CT],0));}
  else{[[0,yb],[yb,yb+h],[yb+h,S]].forEach(([a,b])=>f.dim([x0,a],[x0,b],7));f.dim([.12+(n===7?0:1.3),yb+CT],[.12+(n===7?0:1.3),yb+h-CT],0,'내부 높이 '+num(h-2*CT));}
  const y=-.075;
  if(n===7){f.dim([-1.2,y],[0,y],-9);f.dim([0,y],[1.2,y],-9);f.dim([1.2,y],[1.5,y],-9);f.dim([1.5,y],[3,y],-9);f.dim([0,y],[3,y],-16);}
  else{f.dim([0,y],[U.u0,y],-9);f.dim([U.u0,y],[U.u1,y],-9);f.dim([U.u1,y],[U.cell,y],-9);f.dim([0,y],[U.cell,y],-16);}
  f.dim([U.u0+CT,S+.075],[U.u1-CT,S+.075],5,'내부 깊이 '+num(U.u1-U.u0-2*CT));
}
function miniPlan(sh,X,Y,n){ /* 1:50, door to the right */
  const U=UNIT[n],f=frame(sh,X,Y,50),z0=.33,z1=2.67,F={fill:'#f3ead6',w:.13,col:'#6f6a5e'},c=1.5;
  f.rect(0,0,3,3,{w:.1,col:MID,dash:[2,1]});
  f.rect(U.u0,z0,U.u1,z1,{fill:INK,w:.1});f.rect(U.u0+CT,z0+CT,U.u1-CT,z1-CT,{fill:'#fff',w:.1});f.rect(U.u1-CT-.01,c-U.dw/2,U.u1+.01,c+U.dw/2,{fill:'#fff',w:0});
  const ww=CAPS[n].win.w/2;f.rect(U.u0,c-ww,U.u0+CT,c+ww,{fill:'#fff',w:.1});f.line([U.u0+.05,c-ww],[U.u0+.05,c+ww],{w:.25,col:'#5b9ab3'});
  [[0,0],[3,0],[0,3],[3,3]].forEach(p=>f.rect(p[0]-.075,p[1]-.075,p[0]+.075,p[1]+.075,{fill:INK,w:.05}));
  if(n===6)f.rect(U.u0+CT,c-.7,U.u0+CT+2,c+.7,F);else{f.rect(U.u0+CT,c-1,U.u0+CT+.9,c+1,F);f.rect(U.u1-CT-1.1,z1-CT-.5,U.u1-CT-.1,z1-CT,F);f.rect(U.u1-CT-.79,z1-CT-.67,U.u1-CT-.45,z1-CT-.33,F);}
  const h=[U.u1,c-U.dw/2],arc=[];for(let k=0;k<=12;k++){const a=k/12*PI/2;arc.push([h[0]+Math.sin(a)*U.dw,h[1]+Math.cos(a)*U.dw]);}f.path(arc,{w:.1,col:MID});f.line(h,[h[0]+U.dw,h[1]],{w:.35});
  const a=U.u0-.35,b=U.u1+.55;f.line([a,c],[b,c],{w:.2,col:'#c4472b',dash:[3,1,.8,1]});
  f.dim([U.u0,z0],[U.u1,z0],-13);f.dim([Math.max(3,U.u1),z0],[Math.max(3,U.u1),z1],n===7?-4:-15);
}
const JOINT={5:{t:'문턱 · 받침 레일 · 보',u:[2.38,3.48],v:[-.14,.56],L:[[[2.5,.1125],'레일'],[[3,0],'보'],[[2.85,.23],'문턱판'],[[3.3,.09],'앞 칸 바닥']]},
  6:{t:'아래·위 캡슐 사이',u:[-.14,.96],v:[.92,1.62],L:[[[.55,1.25],'받침 블록'],[[.75,1.15],'아래 캡슐 지붕'],[[.75,1.35],'위 캡슐 바닥'],[[0,1.1],'기둥']]},
  7:{t:'돌출 끝 · 타이 로드 하단',u:[-1.36,-.26],v:[-.1,.6],L:[[[-1.1,.1125],'가로 레일'],[[-.6,.1125],'받침 레일'],[[-.965,.48],'타이 로드'],[[-.75,.2],'캡슐 바닥']]}};
function unitMarks(f,n){const sh=f.sh,off=n===6?[[-6,2],[-6,-9],[7,6],[4,-7],[-5,-5],[-1,-10],[4,-9],[6,-7],[7,-6],[6,-7],[-6,-6]]:[[-6,4],[-7,-5],[7,4],[4,-7],[-5,-5],[7,6],[4,-9],[6,-7],[7,-6],[6,-7],[n===7?6:-7,n===7?-7:-5],[-7,-5]];
  NOTES[n].forEach(([p],i)=>{const q=f.P(p),d=off[i],x=sh.x;x.strokeStyle='#c4472b';x.lineWidth=.15;x.beginPath();x.moveTo(q[0],q[1]);x.lineTo(q[0]+d[0],q[1]+d[1]);x.stroke();x.fillStyle='#c4472b';x.beginPath();x.arc(q[0],q[1],.45,0,PI*2);x.fill();marker(sh,q[0]+d[0],q[1]+d[1],i+1);});}
function unitSheet(n,tr){
  const sh=sheet(420,297,tr),U=UNIT[n],C=CAPS[n],X=n===7?112:78,f=frame(sh,X,222,20);
  sheetTitle(sh,'유닛 상세 단면 · '+n+' '+byN[n].name,'외형 '+[2.4,U.W,n===6?C.h:C.h].map(num).join(' × ')+(n===6?' × 2단':'')+' · 벽·바닥·천장 100 · 용도: '+C.use+' (벽 구성은 가안)','1:20');
  drawUnit(f,n,true);unitDims(f,n);
  unitMarks(f,n);
  scaleBar(sh,20,276,20);
  const RX=300;text(sh,RX,30,'재료 · 부재',{h:3.4,b:1});NOTES[n].forEach(([p,t],i)=>{marker(sh,RX+2.2,37+i*5.9,i+1);text(sh,RX+7,37+i*5.9,t,{h:2.6});});
  /* joint blow-up, 1:10, drawn by the same routine and clipped */
  const J=JOINT[n],jy=118,jw=110,jh=70;text(sh,RX,jy-5,'접합부 · '+J.t,{h:3.4,b:1});text(sh,RX+jw,jy-5,'1:10',{h:3,b:1,al:'right'});
  const x=sh.x;x.save();x.beginPath();x.rect(RX,jy,jw,jh);x.clip();const jf=frame(sh,RX-J.u[0]*100,jy+J.v[1]*100,10);drawUnit(jf,n,true);x.restore();
  x.strokeStyle=INK;x.lineWidth=.2;x.strokeRect(RX,jy,jw,jh);J.L.forEach(([p,t])=>{const q=jf.P(p);text(sh,q[0],q[1],t,{h:2.4,al:'center',bg:1});});
  const a=f.P([J.u[0],J.v[1]]),b=f.P([J.u[1],J.v[0]]);x.save();x.strokeStyle='#c4472b';x.lineWidth=.2;x.setLineDash([2,1]);x.strokeRect(a[0],a[1],b[0]-a[0],b[1]-a[1]);x.restore();
  text(sh,RX,199,'유닛 평면',{h:3.4,b:1});text(sh,RX+jw,199,'1:50',{h:3,b:1,al:'right'});miniPlan(sh,RX+(n===7?32:12),269,n);
  return{canvas:sh.c,name:'unit_detail_0'+n+'_20.png'};
}
function unitRow(tr){
  const sh=sheet(420,238,tr),rows=[[5,7,6,11,12],[9,10,8]];sheetTitle(sh,'유닛 단면 비교 · 캡슐 8종','같은 3,000 틀 안에서 외형 높이와 용도만 달라짐 · 벽·바닥·천장 모두 100','1:50');
  rows.forEach((r,ri)=>{const wd=r.map(n=>(UNIT[n].cell+(n===7?1.2:0)+.45)*20),gap=(396-wd.reduce((a,b)=>a+b,0))/r.length;let X=12;
    r.forEach((n,i)=>{const U=UNIT[n],C=CAPS[n],o=X+gap/2+(n===7?24:0),Y=102+ri*98-(n===12?22:0),f=frame(sh,o,Y,50);drawUnit(f,n,false);
      const du=U.u0+CT+.12+(n===8?2.5:n===10?1.9:n===9?.55:n===6?1.62:n===11?1.2:n===12?1.62:1.02);(n===6?[C.yb,C.yb2]:[C.yb]).forEach(y=>f.dim([du,y+CT],[du,y+C.h-CT],0));
      const ty=Y+(n===12?22:0)+9;text(sh,X+gap/2,ty,n+' '+byN[n].name,{h:3.4,b:1});text(sh,X+gap/2,ty+5,'외부 높이 '+num(C.h)+(n===6?' × 2':'')+' · 내부 '+num(C.h-2*CT),{h:2.5});text(sh,X+gap/2,ty+9.2,C.use,{h:2.5,col:MID});X+=wd[i]+gap;});});
  scaleBar(sh,350,228,50);return{canvas:sh.c,name:'unit_section_all_50.png'};
}

/* ================= VECTOR VIEWS (hidden lines removed) =================
   Edges of the model are projected, then every edge is tested against the triangles in front of it. Gives real line work for CAD. */
function hiddenLine(items,vw){
  const T=[],v=V(0,0,0),G=.08,grid=new Map();
  items.forEach(i=>{if(i.line)return;const pos=i.geo.attributes.position,ix=i.geo.index,n=ix?ix.count:pos.count,P=[];
    for(let q=0;q<pos.count;q++)P.push(vw.uv(v.fromBufferAttribute(pos,q).applyMatrix4(i.mw)));
    for(let q=0;q<n;q+=3){const [a,b,c]=[0,1,2].map(k=>P[ix?ix.getX(q+k):q+k]);if(Math.max(a[2],b[2],c[2])<0)continue;
      const d=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]);if(Math.abs(d)<1e-7)continue;const id=T.push([a,b,c,d])-1;
      for(let x=Math.floor(Math.min(a[0],b[0],c[0])/G);x<=Math.floor(Math.max(a[0],b[0],c[0])/G);x++)for(let y=Math.floor(Math.min(a[1],b[1],c[1])/G);y<=Math.floor(Math.max(a[1],b[1],c[1])/G);y++){const k=x*100003+y;grid.has(k)?grid.get(k).push(id):grid.set(k,[id]);}}});
  const seen=p=>{const l=grid.get(Math.floor(p[0]/G)*100003+Math.floor(p[1]/G));if(!l)return true;
    for(const id of l){const [a,b,c,d]=T[id],s=((b[0]-p[0])*(c[1]-p[1])-(c[0]-p[0])*(b[1]-p[1]))/d;if(s<1e-4)continue;const t=((c[0]-p[0])*(a[1]-p[1])-(a[0]-p[0])*(c[1]-p[1]))/d;if(t<1e-4||s+t>1-1e-4)continue;
      const w=s*a[2]+t*b[2]+(1-s-t)*c[2];if(w>0&&w<p[2]-2e-3)return false;}return true;};
  const segs=[],LY=k=>k==='furn'?'FURN':k==='frame'?'FRAME':k==='joint'?'JOINT':['door','win','winF'].includes(k)?'DOOR':'BEYOND';
  items.forEach(i=>{if(!i.line&&(i.noEdge||i.key==='win'))return;const g=i.line?i.geo:pEdges(i.geo),pos=g.attributes.position;
    for(let q=0;q<pos.count;q+=2){let a=vw.uv(v.fromBufferAttribute(pos,q).applyMatrix4(i.mw)),b=vw.uv(v.fromBufferAttribute(pos,q+1).applyMatrix4(i.mw));
      if(a[2]<0&&b[2]<0)continue;const at=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];if(a[2]<0||b[2]<0){const t=a[2]/(a[2]-b[2]),m=at(t);if(a[2]<0)a=m;else b=m;}
      const L=Math.hypot(b[0]-a[0],b[1]-a[1]);if(L<1e-3)continue;const N=Math.min(400,Math.max(3,Math.ceil(L/.012)));
      const nx=-(b[1]-a[1])/L*1e-3,ny=(b[0]-a[0])/L*1e-3,vis=p=>seen([p[0]+nx,p[1]+ny,p[2]])||seen([p[0]-nx,p[1]-ny,p[2]]); /* look just beside the line, so seams in a face in front never let it through */
      const cut=(t0,t1,s0)=>{for(let k=0;k<9;k++){const m=(t0+t1)/2;if(vis(at(m))===s0)t0=m;else t1=m;}return(t0+t1)/2;};
      let st=null,pv=false,pt=0;for(let k=0;k<=N;k++){const t=k===0?.002:k===N?.998:k/N,o=vis(at(t));if(o&&!pv)st=k?cut(pt,t,false):0;if(!o&&pv)segs.push([at(st),at(cut(pt,t,true)),LY(i.key)]);pv=o;pt=t;}
      if(pv)segs.push([at(st),b,LY(i.key)]);}});
  /* join overlapping pieces that lie on one line */
  const B=new Map();segs.forEach(([a,b,l])=>{let d=nrm(sub(b,a));if(d[0]<-1e-6||(Math.abs(d[0])<1e-6&&d[1]<0))d=mul(d,-1);const o=-d[1]*a[0]+d[0]*a[1],k=Math.round(Math.atan2(d[1],d[0])*2000)+'|'+Math.round(o*1000),t=[dot2(d,a),dot2(d,b)].sort((p,q)=>p-q);
    (B.get(k)||B.set(k,{d,o,r:[]}).get(k)).r.push([t[0],t[1],l]);});
  const out=[];B.forEach(({d,o,r})=>{r.sort((p,q)=>p[0]-q[0]);let c=null;const put=()=>{if(c&&c[1]-c[0]>4e-3)out.push([add(mul(d,c[0]),mul([-d[1],d[0]],o)),add(mul(d,c[1]),mul([-d[1],d[0]],o)),c[2]]);};
    r.forEach(q=>{if(c&&q[0]<=c[1]+1.5e-3){if(q[1]>c[1])c[1]=q[1];}else{put();c=q.slice();}});put();});
  return out;
}
/* drop points that sit on a straight run */
const tidy=L=>{const P=L.slice();if(P.length>2&&len(sub(P[0],P[P.length-1]))<1e-5)P.pop();return P.filter((p,i)=>{const a=P[(i-1+P.length)%P.length],b=P[(i+1)%P.length];const u=sub(p,a),w=sub(b,p);return Math.abs(u[0]*w[1]-u[1]*w[0])>1e-7||dot2(u,w)<0;});};
/* fixing blocks are drawn as whole squares: the rod that starts inside a block shows only from the block's edge on */
function wholeBlocks(H,items,vw){
  const sc=V(0,0,0),q=new THREE.Quaternion(),p=V(0,0,0);
  items.forEach(i=>{if(i.key!=='joint')return;i.mw.decompose(p,q,sc);if(Math.abs(sc.x-sc.y)>1e-3||Math.abs(sc.x-sc.z)>1e-3||sc.x>.3)return;
    const c=vw.uv(p),h=sc.x/2,x0=c[0]-h,x1=c[0]+h,y0=c[1]-h,y1=c[1]+h,E=1e-3,sides=[[[x0,y0],[x1,y0]],[[x1,y0],[x1,y1]],[[x1,y1],[x0,y1]],[[x0,y1],[x0,y0]]];if(c[2]<0)return;
    const on=sides.map(([a,b])=>{const ax=Math.abs(a[0]-b[0])<1e-9?1:0,o=1-ax,lo=Math.min(a[ax],b[ax]),hi=Math.max(a[ax],b[ax]);return H.reduce((t,s)=>s[2]==='JOINT'&&Math.abs(s[0][o]-a[o])<E&&Math.abs(s[1][o]-a[o])<E?t+Math.max(0,Math.min(hi,Math.max(s[0][ax],s[1][ax]))-Math.max(lo,Math.min(s[0][ax],s[1][ax]))):t,0)>=h*.6;});
    if(on.filter(Boolean).length<4)return;
    H=H.flatMap(s=>s[2]!=='JOINT'?[s]:outsideCut(s[0],s[1],[{closed:true,loops:[[[x0+E,y0+E],[x1-E,y0+E],[x1-E,y1-E],[x0+E,y1-E]]]}]).map(([a,b])=>[a,b,'JOINT']));sides.forEach(([a,b])=>H.push([a,b,'JOINT']));});
  return H;
}
/* parts of a line outside the cut faces: whatever is below a cut wall or column stays hidden */
function outsideCut(a,b,cuts){
  const d=sub(b,a),L=len(d);if(L<1e-6)return[];const ts=[0,1];
  cuts.forEach(c=>{if(c.closed)c.loops.forEach(P=>P.forEach((p,i)=>{const q=P[(i+1)%P.length],e=sub(q,p),D=d[0]*e[1]-d[1]*e[0];if(Math.abs(D)<1e-9)return;const w=sub(p,a),t=(w[0]*e[1]-w[1]*e[0])/D,s=(w[0]*d[1]-w[1]*d[0])/D;if(t>0&&t<1&&s>=-1e-6&&s<=1+1e-6)ts.push(t);}));});
  ts.sort((p,q)=>p-q);
  const inside=p=>cuts.some(c=>{if(!c.closed)return false;let o=false;for(const P of c.loops)for(let i=0,j=P.length-1;i<P.length;j=i++){const m=P[i],n=P[j];if((m[1]>p[1])!==(n[1]>p[1])&&p[0]<(n[0]-m[0])*(p[1]-m[1])/(n[1]-m[1])+m[0])o=!o;}return o;});
  const out=[];for(let i=1;i<ts.length;i++){if((ts[i]-ts[i-1])*L<1e-4)continue;const t=(ts[i]+ts[i-1])/2;if(inside(add(a,mul(d,t))))continue;const z=out[out.length-1];if(z&&ts[i-1]-z[1]<1e-6)z[1]=ts[i];else out.push([ts[i-1],ts[i]]);}
  return out.filter(z=>(z[1]-z[0])*L>4e-3).map(z=>[add(a,mul(d,z[0])),add(a,mul(d,z[1]))]);
}
function vecView(f,items,vw,cut){
  const COL={FURN:'#6f6a5e',FRAME:'#7b8287',JOINT:'#5d8a90'},cuts=cut?slice(items,vw):[];
  wholeBlocks(hiddenLine(items,vw),items,vw).forEach(([a,b,l])=>(cut?outsideCut(a,b,cuts):[[a,b]]).forEach(([p,q])=>f.line(p,q,{w:COL[l]?.2:.3,col:COL[l]||'#2b3034',l})));
  if(cut)cuts.sort((a,b)=>(a.key==='furn'?0:1)-(b.key==='furn'?0:1)).forEach(c=>{const F={skin:'#1b1f22',insul:'#f7f1e1',ply:'#cfa878',frame:INK,furn:'#f3ead6',win:'#8fb8c9',winF:'#fff',door:'#cfd6e2'}[c.key]||'#dfe9ea',l={skin:'CUT',insul:'LAYER',ply:'LAYER',frame:'FRAME',furn:'FURN',win:'DOOR',winF:'DOOR',door:'DOOR'}[c.key]||'JOINT';
    if(c.key==='insul')c.loops.forEach(L=>{const p=tidy(L);f.path(p,{close:1,fill:F,w:.08,l});});else c.loops.forEach(L=>{const p=tidy(L);f.path(p,{close:1,fill:F,w:c.key==='skin'?.3:.1,l});});});
}
/* one unit, five views, on an A3 sheet (1:40, 1:50 or 1:60, whichever fits) — the DXF holds the same sheet at real size in mm */
/* all eight unit sheets in one drawing, 4 × 2, unit 5 top left. Every sheet stays at real size. */
function unitCADAll(){const rec=dxfRec();[5,6,7,8,9,10,11,12].forEach((n,i)=>{rec.at(i%4*27000,-Math.floor(i/4)*19500);unitCAD(n,rec).canvas.width=0;});return rec.toString();}
function unitCAD(n,into){
  const U=UNIT[n],C=CAPS[n],unit=ctx.buildUnit(n),all=collect(unit.g),name=String(n).padStart(2,'0'),up=n===12?S:0;
  const body=all.filter(i=>!/^앞 칸/.test(i.bin)),zc=unit.zc,rec=into||dxfRec(),sh=sheet(420,297),Y=V(0,1,0);
  const cutY=n===6?C.yb2+CT+.5:n===11?C.yb+CT+.7:n===12?S+C.yb+CT+.9:C.yb+CT+1.2,mk=(o,d,u)=>mkView(o,d,u,200);
  const vP=mk(V(0,cutY+.0037,0),V(0,-1,0),V(0,0,-1)),vF=mk(V(50,0,zc),V(-1,0,0),Y),vB=mk(V(-50,0,zc),V(1,0,0),Y),vS=mk(V(0,0,50),V(0,0,-1),Y);
  const eP=extents(all,vP),eF=extents(body,vF),eB=extents(body,vB),eS=extents(all,vS),eC={u0:Math.min(-.085,U.u0),u1:n===7?3.085:U.cell+(n===12?.085:.9),v0:n===12?-1:-.085,v1:n===12?C.yb+C.h:S+.085};
  const wid=e=>e.u1-e.u0,hei=e=>e.v1-e.v0,L=22,R=16; /* mm kept free left / right of a view for dimensions */
  const fits=K=>{const k=1000/K,c1=Math.max(wid(eP),wid(eC))*k+L+R,c2=Math.max(wid(eF),wid(eS))*k+R,c3=wid(eB)*k,r1=Math.max(hei(eP),hei(eF),hei(eB))*k,r2=Math.max(hei(eC),hei(eS))*k;return{K,k,c1,c2,c3,r1,r2,ok:c1+c2+c3<=400&&r1+r2<=192};};
  const G=[40,50,60].map(fits).find(q=>q.ok)||fits(75),{K,k}=G,free=(396-G.c1-G.c2-G.c3)/3,x1=12+free/2+L,x2=12+G.c1+free*1.4,x3=x2+G.c2+free,vf=Math.max(0,262-(64+G.r1+G.r2))/3,b1=34+vf+G.r1,b2=b1+30+vf+G.r2;
  /* a view whose left edge / bottom edge sit at X / Yb on the paper */
  const fr=(e,X,Yb)=>{const x=X-e.u0*k,y=Yb+e.v0*k,f=frame(sh,x,y,K,rec,x*K,-y*K);f.wk=.55;return f;};
  const cap=(X,Yt,t,s)=>{text(sh,X,Yt,t,{h:3.4,b:1});text(sh,X,Yt+4.6,s,{h:2.3,col:MID});rec.text([X*K,-Yt*K-60],3.2*K*.75,t,'TEXT');rec.text([X*K,-(Yt+4.6)*K-45],2.2*K*.75,s,'TEXT');};
  /* plan and section share the left edge of the frame, so they line up */
  const ax=Math.min(eP.u0,eC.u0),eP2=Object.assign({},eP,{u0:ax}),eC2=Object.assign({},eC,{u0:ax});
  const fp=fr(eP2,x1,b1);vecView(fp,all,vP,true);
  const ctr=-zc,h0=[U.u1,ctr-U.dw/2],arc=[];for(let q=0;q<=16;q++){const a=q/16*PI/2;arc.push([h0[0]+Math.sin(a)*U.dw,h0[1]+Math.cos(a)*U.dw]);}
  fp.path(arc,{w:.2,col:MID,l:'DOOR'});fp.line(h0,[h0[0]+U.dw,h0[1]],{w:.5,l:'DOOR'});
  const dB=n===12?{u0:.33,u1:2.67,v0:ctr-1.2,v1:ctr+1.2}:n===9||n===10?eBody(all,vP):{u0:U.u0,u1:U.u1,v0:ctr-U.W/2,v1:ctr+U.W/2};
  fp.dim([dB.u0,eP.v0],[dB.u1,eP.v0],-4);fp.dim([0,eP.v0],[U.cell,eP.v0],-9.5);
  const xl=Math.min(0,U.u0)-.09;fp.dim([xl,dB.v0],[xl,dB.v1],n===9?4:9.5);if(n!==9)fp.dim([xl,ctr-C.win.w/2],[xl,ctr+C.win.w/2],4,'창 '+num(C.win.w));
  const inD=n===7||n===12,xr=inD?U.u1:eP.u1;fp.dim([xr,ctr-U.dw/2],[xr,ctr+U.dw/2],inD?-3:-4,'문 '+num(U.dw));
  const sA=xl-18/k,sB=eP.u1+(inD?3:9)/k,red={w:.4,col:'#c4472b',l:'DIM'};[[sA+1.6/k,sA+4.6/k],[sB-4.6/k,sB-1.6/k]].forEach(([p,q])=>fp.line([p,ctr],[q,ctr],red));
  fp.line([U.u0-.05,ctr],[U.u1+.05,ctr],Object.assign({dash:[4,1,.8,1]},red,{w:.25}));[[sA,'A'],[sB,"A'"]].forEach(([u,t])=>fp.text([u,ctr],t,{h:3,b:1,al:'center',col:'#c4472b'}));
  cap(x1,b1+16,'평면도','바닥 마감 위 '+num(cutY-up-(n===6?C.yb2:C.yb)-CT)+' 높이에서 절단'+(n===6?' (위칸)':''));
  const fs=fr(eC2,x1,b2);drawUnit(fs,n,true);unitDimsCAD(fs,n);cap(x1,b2+16,"A – A' 단면도",'문과 '+(n===9?'꼭짓점':'창')+' 가운데를 지나는 절단면');
  const fw=n===9?2.19:n===10?4.8:n===12?2.4:U.W,cw=n===10?3:1.5,V1=n===12?[S+C.yb,S+C.yb+C.h]:[C.yb,n===6?C.yb2+C.h:C.yb+C.h];
  [[vF,eF,x2,'정면도','문 쪽에서 본 모습'],[vB,eB,x3,'배면도',n===9?'꼭짓점 쪽에서 본 모습':'창 쪽에서 본 모습']].forEach(([vw,e,X,t,s],i)=>{const f=fr(e,X,b1);vecView(f,body,vw,false);
    f.dim([-fw/2,e.v0],[fw/2,e.v0],-4);f.dim([-cw,e.v0],[cw,e.v0],-9.5);
    if(!i){f.dim([e.u1,V1[0]],[e.u1,V1[1]],-4);f.dim([e.u1,0],[e.u1,S],n===12?-4:-9.5);}
    else if(n!==9){const y=V1[0]+CT;f.dim([C.win.w/2-.16,y+C.win.y0+.04],[C.win.w/2-.16,y+C.win.y1-.04],0,'창 '+num(C.win.y1-C.win.y0));}
    cap(X,b1+16,t,s);});
  const f2=fr(eS,x2,b2);vecView(f2,all,vS,false);cap(x2,b2+16,'측면도','단면도와 같은 방향에서 본 모습'+(n===9?' (뒤쪽 벽에 창)':''));
  /* data */
  const X=x3,Yt=b1+30,T=[['외부 크기',[n===9?'변 2,190 (삼각)':n===10?'변 2,400 (육각)':n===12?'2,400 × 2,340':num(U.u1-U.u0)+' × '+num(U.W),num(C.h)+(n===6?' × 2단':'')].join(' × ')],['내부 높이',num(C.h-2*CT)],['벽·바닥·천장','100 (외장 5 / 단열 80 / 합판 15)'],['문',num(U.dw)+' × '+num(U.dh)],['창',num(C.win.w)+' × '+num(C.win.y1-C.win.y0)+', 바닥 위 '+num(C.win.y0)],['용도',C.use]];
  T.forEach(([a,b],i)=>{const y=Yt+4+i*10;text(sh,X,y,a,{h:2.3,col:MID});text(sh,X,y+4,b,{h:2.7});rec.text([X*K,-(y+1)*K],2.2*K*.75,a,'TEXT');rec.text([X*K,-(y+5)*K],2.6*K*.75,b,'TEXT');});
  const t1=n+' '+byN[n].name;sheetTitle(sh,t1,'모듈 파빌리온 · 그룹 2 · 단위 mm · 벽 구성은 가안','1:'+K);rec.text([12*K,-14*K],5*K*.75,t1,'TEXT');rec.text([370*K,-14*K],4*K*.75,'A3 1:'+K,'TEXT');
  rec.poly([[5,5],[415,5],[415,292],[5,292]].map(p=>[p[0]*K,-p[1]*K]),true,'SHEET');sh.x.strokeStyle=LIGHT;sh.x.lineWidth=.2;sh.x.strokeRect(5,5,410,287);
  scaleBar(sh,408-3*1000/K,281,K);
  unit.g.traverse(o=>{if(o.geometry&&!o.geometry.userData.shared)o.geometry.dispose();});
  return{canvas:sh.c,name:'unit_'+name+'_cad.png',dxf:into?'':rec.toString(),dxfName:'unit_'+name+'.dxf',scale:K};
}
function eBody(items,vw){return extents(items.filter(i=>i.key==='skin'),vw);}
function unitDimsCAD(f,n){const U=UNIT[n],C=CAPS[n],h=C.h,yb=C.yb,x0=n===7?-1.2:-.085,V=n===6?[0,yb,yb+h,C.yb2,C.yb2+h,S]:n===12?[0,yb,yb+h]:[0,yb,yb+h,S];
  for(let i=1;i<V.length;i++)f.dim([x0,V[i-1]],[x0,V[i]],4);if(n!==12)f.dim([x0,0],[x0,S],9.5);
  const du=(U.i0||U.u0+CT)+{5:1.0,6:1.75,7:1.0,8:2.5,9:.12,10:2.1,11:1.3,12:1.65}[n];(n===6?[yb,C.yb2]:[yb]).forEach(y=>f.dim([du,y+CT],[du,y+h-CT],0));
  const W=[0,U.u0,U.u1,n===7?1.5:U.cell].sort((a,b)=>a-b),y=n===12?-1.0:-.085;for(let i=1;i<W.length;i++)if(W[i]-W[i-1]>.01)f.dim([W[i-1],y],[W[i],y],-4);if(n!==7)f.dim([0,y],[U.cell,y],-9.5);}

/* ================= PANELS 2 · 3 (A1 portrait, 1 canvas = 1 sheet at 300 dpi) ================= */
const PW=594,PH=841,PMG=22;
const place=(sh,src,X,Y,sx,sy,w,h,scale)=>{const q=scale||1;sh.x.imageSmoothingQuality='high';sh.x.drawImage(src,sx*MM,sy*MM,w*MM,h*MM,X,Y,w*q,h*q);};
const fit=(sh,src,X,Y,W,H)=>{const r=Math.min(W/src.width,H/src.height),w=src.width*r,h=src.height*r;sh.x.imageSmoothingQuality='high';sh.x.drawImage(src,X+(W-w)/2,Y+(H-h)/2,w,h);};
function panelHead(sh,no,t,sub){text(sh,PMG,30,no,{h:20,b:1,col:'#d85a30'});text(sh,PMG+22,26,t,{h:11,b:1});text(sh,PMG+22,37,sub,{h:5,col:MID});text(sh,PW-PMG,26,'모듈 파빌리온 · 그룹 2',{h:5,al:'right',col:MID});}
function panelSec(sh,X,Y,W,t,r){const x=sh.x;x.strokeStyle=INK;x.lineWidth=.35;x.beginPath();x.moveTo(X,Y);x.lineTo(X+W,Y);x.stroke();text(sh,X,Y+6,t,{h:6,b:1});if(r)text(sh,X+W,Y+6,r,{h:4.4,al:'right',col:MID});}
function panel2(root,res,seed,matrix,facts){
  const sh=sheet(PW,PH),W=PW-2*PMG;panelHead(sh,'2','같은 규칙, 다른 결과','변주 매트릭스에서 고른 한 안을 평면과 단면으로 자세히 보기');
  const mh=226,mw=Math.min(W-150,mh*matrix.width/matrix.height);panelSec(sh,PMG,50,W,'변주 매트릭스','층수 × 배치');fit(sh,matrix,PMG,60,mw,mh);
  let ty=76;const tx=PMG+mw+16;(facts||[]).forEach(([h,l])=>{text(sh,tx,ty,h,{h:5.6,b:1});ty+=9;l.forEach(t=>{text(sh,tx,ty,t,{h:4.2});ty+=7.2;});ty+=9;});
  const P=plans(root,res,seed,false,2).canvas,pw=P.width/MM-14,ph=P.height/MM-24,q=Math.min(1,W/pw,326/ph),y=60+mh+8;
  place(sh,P,PMG+(W-pw*q)/2,y+8,8,23,pw,ph,q);panelSec(sh,PMG,y,W,'층별 평면도',ratio(100/q)+' · '+caption(res,seed));
  const Q=sections(root,res,seed,false,true).canvas,sw=Q.width/MM,shh=Q.height/MM-24,y2=y+10+ph*q+4,q2=Math.min(1,W/sw,(PH-10-y2-9)/shh);
  panelSec(sh,PMG,y2,W,'단면도',ratio(100/q2));place(sh,Q,PMG+(W-sw*q2)/2+10,y2+9,0,24,sw,shh,q2);
  return{canvas:sh.c,name:'panel_2_A1.png',scale:[q,q2]};
}
const ratio=v=>Math.abs(v-Math.round(v))<.02?'1:'+Math.round(v):'약 1:'+Math.round(v);
function panel3(root,res,seed,exploded,floors,render){
  const sh=sheet(PW,PH),W=PW-2*PMG,x=sh.x;panelHead(sh,'3','고른 한 안','렌더 · 분해 · 층별 구성 · 유닛 상세');
  const lw=330,rw=W-lw-14,rx=PMG+lw+14,rh=220;
  panelSec(sh,PMG,50,lw,'대표 렌더');panelSec(sh,rx,50,rw,'분해 다이어그램');panelSec(sh,PMG,288,lw,'층별 아이소');
  if(render){x.fillStyle='#fafaf8';x.fillRect(PMG,60,lw,rh);fit(sh,render,PMG,60,lw,rh);}
  else{x.fillStyle='#f1f1ee';x.fillRect(PMG,60,lw,rh);text(sh,PMG+lw/2,60+rh/2-4,'렌더 자리 · '+lw+' × '+rh+' mm (3:2)',{h:7,al:'center',col:MID});text(sh,PMG+lw/2,60+rh/2+6,'스케치업에서 뽑은 render_iso.png를 여기에',{h:4.4,al:'center',col:MID});}
  fit(sh,exploded,rx,62,rw,388);fit(sh,floors,PMG,298,lw,154);
  const y2=460,k=30,Yb=y2+126;panelSec(sh,PMG,y2,W,'유닛 상세 단면','1:'+k);
  let X=PMG+22;[5,6,7].forEach(n=>{const f=frame(sh,X+(n===7?40:0),Yb,k);f.wk=.8;drawUnit(f,n,true);unitDimsCAD(f,n);text(sh,X-14,Yb+22,n+' '+byN[n].name,{h:4.6,b:1});text(sh,X-14,Yb+28,'내부 높이 '+num(CAPS[n].h-2*CT)+' · '+CAPS[n].use,{h:3.4,col:MID});X+=n===6?188:182;});
  const y3=Yb+36,R=unitRow(false).canvas,w3=420-14,h3=R.height/MM-39;place(sh,R,PMG-4,y3+10,8,34,w3,h3);panelSec(sh,PMG,y3,W,'캡슐 8종 비교','1:50');
  const nx=PMG+w3+2,list=(y,h,l)=>{text(sh,nx,y,h,{h:4.6,b:1});l.forEach((t,i)=>text(sh,nx,y+8+i*6.5,t,{h:3.8}));};
  list(y3+22,'벽·바닥·천장 100',LAYERNOTE);list(y3+58,'붙이는 부재',['받침 레일 □75 × 75','모서리 앵커','보·기둥 □150 × 150','문턱판 t40']);
  return{canvas:sh.c,name:'panel_3_A1.png'};
}
/* PDF: one full-page picture per page, at true size */
async function toPDF(pages){ /* pages = [{canvas,w,h}] in mm */
  const enc=new TextEncoder(),parts=[],off=[];let n=0;const push=b=>{const u=typeof b==='string'?enc.encode(b):b;parts.push(u);n+=u.length;},obj=(id,s)=>{off[id]=n;push(id+' 0 obj\n'+s+'\nendobj\n');},pt=v=>(v*72/25.4).toFixed(2);
  push('%PDF-1.4\n');obj(1,'<</Type/Catalog/Pages 2 0 R>>');obj(2,'<</Type/Pages/Count '+pages.length+'/Kids['+pages.map((p,i)=>3+i*3+' 0 R').join(' ')+']>>');
  for(let i=0;i<pages.length;i++){const p=pages[i],a=3+i*3,j=p.jpg||new Uint8Array(await(await new Promise(r=>p.canvas.toBlob(r,'image/jpeg',.93))).arrayBuffer()),c='q '+pt(p.w)+' 0 0 '+pt(p.h)+' 0 0 cm /I Do Q';
    obj(a,'<</Type/Page/Parent 2 0 R/MediaBox[0 0 '+pt(p.w)+' '+pt(p.h)+']/Resources<</XObject<</I '+(a+1)+' 0 R>>>>/Contents '+(a+2)+' 0 R>>');
    off[a+1]=n;push((a+1)+' 0 obj\n<</Type/XObject/Subtype/Image/Width '+p.pw+'/Height '+p.ph+'/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length '+j.length+'>>\nstream\n');push(j);push('\nendstream\nendobj\n');obj(a+2,'<</Length '+c.length+'>>\nstream\n'+c+'\nendstream');}
  const N=3+pages.length*3,x=n;push('xref\n0 '+N+'\n0000000000 65535 f \n'+Array.from({length:N-1},(_,i)=>String(off[i+1]).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<</Size '+N+'/Root 1 0 R>>\nstartxref\n'+x+'\n%%EOF');
  return new Blob(parts,{type:'application/pdf'});
}
const toJPG=async c=>new Uint8Array(await(await new Promise(r=>c.toBlob(r,'image/jpeg',.93))).arrayBuffer());

/* PNG with its resolution written in, so LayOut / InDesign / Word place it at true scale */
const CRC=(()=>{const t=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c>>>0;}return b=>{let c=0xffffffff;for(const v of b)c=t[(c^v)&255]^(c>>>8);return(c^0xffffffff)>>>0;};})();
async function toPNG(canvas){const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));if(!blob)throw new Error('그림이 너무 커서 저장하지 못했어요');
  const ch=new Uint8Array(21),dv=new DataView(ch.buffer),ppm=Math.round(DPI/.0254);dv.setUint32(0,9);ch.set([112,72,89,115],4);dv.setUint32(8,ppm);dv.setUint32(12,ppm);ch[16]=1;dv.setUint32(17,CRC(ch.subarray(4,17)));
  return new Blob([blob.slice(0,33),ch,blob.slice(33)],{type:'image/png'});}
return{plans,sections,section50,elevations,unitSheet,unitRow,unitCAD,unitCADAll,panel2,panel3,toPDF,toJPG,PW,PH,toPNG,slice,collect,sectionPlanes};
};
