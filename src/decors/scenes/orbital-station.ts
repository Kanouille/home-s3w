// @ts-nocheck — décor 9 « Station orbitale », repris de decors/decor-9-station-orbitale.html.
// Seuls changements : en-tête du module et, le cas échéant, adaptation au damier variable (voir « damier »).
import { THREE, add, mesh, inst, blobs, skyFn, lights, basic, mat, hsl, mix, rnd, revolve, box, plane, body, stars, lines, HW, HD, CELL, TAU, RS } from '../kit';
// ===== Proposition 9 : station orbitale (planète, panneaux solaires) =====
export default (p) => {const dk=p.dk,h=p.h,G=THREE,rgb=(r,g,b)=>new G.Color(r,g,b),blk=rgb(0,0,0),
top=dk?hsl(h,.5,.025):hsl(h,.4,.56),hor=dk?hsl(h+40,.5,.08):hsl(h+30,.5,.8),hull=hsl(h,.08,dk?.3:.7),hullD=hsl(h,.1,dk?.16:.62),acc=hsl(h+160,.9,dk?.6:.5),panel=hsl(h+10,.6,dk?.2:.36);
skyFn(e=>mix(hor,top,Math.pow(Math.abs(e),.45)),190);
// Étoiles (plus discrètes côté « jour »)
const S1=[],S2=[];for(let k=0;k<900;k++){const d=[rnd()*2-1,rnd()*2-1,rnd()*2-1],l=Math.hypot(...d)||1,m=(.4+rnd()*.6)*(dk?1:.35);(rnd()<.12?S2:S1).push([d[0]/l*170,d[1]/l*170,d[2]/l*170,mix(rgb(1,1,1),hsl(h+rnd()*100-50,.7,.8),rnd()*.6).multiplyScalar(m)])}
stars(S1,1.5);stars(S2,3);
// Planète + atmosphère + anneau, au loin
const pc=hsl(h+120,.45,dk?.22:.5),pl=mesh(new G.IcosahedronGeometry(40,2),mat(pc),-125,-8,-200);
body([-125,-8,-200],150,rgb(1,1,1),hsl(h+130,.7,.55),150,dk?.28:.18).material.opacity=0;
[[0,.4,.2],[1,.7,.35]].forEach(([k,sc,l])=>{const c=mesh(new G.IcosahedronGeometry(40*1.005,2),mat(hsl(h+60+k*40,.4,dk?.3:.8),{transparent:true,opacity:.18}),-125,-8,-200);c.scale.y=1});
const ring=mesh(new G.RingGeometry(52,72,48).rotateX(-Math.PI/2.4),basic(hsl(h+30,.3,dk?.3:.7),{transparent:true,opacity:.35,side:G.DoubleSide,fog:false}),-125,-8,-200);
// Plateforme hexagonale sous le quadrillage : dalle, liseré lumineux, rainures
// damier : plateau hexagonal assez grand pour contenir tout le damier, même profond
const R=Math.max(HW/.866,.577*HW+HD)+.6,hx=(r,y)=>Array.from({length:6},(_,k)=>[r*Math.cos(k/6*TAU+TAU/12),y,r*Math.sin(k/6*TAU+TAU/12)]);
revolve([[0,-.02],[R,-.02],[R,-.5],[R*.7,-.9]],6,hull,0,0,0,1,{rot:TAU/12});
revolve([[R-.35,0],[R,0]],6,mix(hullD,blk,.2),0,-.01,0,1,{rot:TAU/12});
revolve([[R-.45,0],[R-.35,0]],6,basic(acc),0,-.005,0,1,{rot:TAU/12});
const gv=[];hx(R*.75,0).forEach((a,i,A)=>{const b=A[(i+1)%6];gv.push(a,b)});lines(gv,mix(hullD,blk,.3),.5);
blobs([[0,0,R+3]],acc,dk?.12:.0,true,-.1);
// Panneaux solaires : mât + deux ailes (cellules quadrillées) à gauche et à droite
[-1,1].forEach(sd=>{const x=sd*(R+1.2);box(x,0,0,.5,.4,.5,hullD);
mesh(new G.CylinderGeometry(.12,.12,7,6).rotateX(Math.PI/2),hull,x,.5,0);
[-1,1].forEach(w=>{const z=w*5.5,pn=mesh(new G.BoxGeometry(2.8,.08,4.2),mat(panel),x,.5,z);pn.rotation.z=sd*.15;
const gl=[];for(let i=1;i<4;i++)gl.push([x-1.4+i*.7,.56,z-2.1],[x-1.4+i*.7,.56,z+2.1]);for(let j=1;j<5;j++)gl.push([x-1.4,.56,z-2.1+j*.84],[x+1.4,.56,z-2.1+j*.84]);lines(gl,hsl(h+30,.5,dk?.5:.7),.55)})});
// Module cylindrique, antenne parabolique, balises
revolve([[1.2,0],[1.2,4],[0,4]],12,hull,-HW-1,0,HD+3.4,1,{sy:1}).rotation.z=Math.PI/2;
revolve([[1.2,0],[1.2,.2]],12,basic(acc),-HW-1,1.3,HD+3.4);
const ax=HW+2,az=-HD-2;revolve([[.05,0],[.05,2.5]],5,hullD,ax,0,az);revolve([[.9,2.2],[0,2.7]],10,hull,ax,0,az).rotation.z=.4;
[[R-.2,0],[-R+.2,0],[0,R-.2],[0,-R+.2]].forEach(([x,z])=>{revolve([[.1,0],[.1,.5]],6,hullD,x,0,z);revolve(([[.16,.5],[0,.7]]),6,basic(hsl(h+330,.95,.6)),x,0,z);blobs([[x,z,1.6]],hsl(h+330,.9,.6),dk?.3:.1,true)});
lights(dk?rgb(.2,.24,.4):rgb(.55,.57,.7),dk?rgb(.04,.04,.08):rgb(.45,.46,.6),Math.PI,dk?rgb(.8,.85,1):rgb(.95,.9,.8),Math.PI*(dk?1:.45),[-6,10,5]);
return{bg:top,grid:dk?hsl(h,.4,.55):hsl(h,.35,.4),gridA:.7,shadow:blk,shadowA:dk?.5:.2}};
