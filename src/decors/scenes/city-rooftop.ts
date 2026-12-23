// @ts-nocheck — décor 11 « Toit en ville », repris de decors/decor-11-ville-low-poly.html.
// Seuls changements : en-tête du module et, le cas échéant, adaptation au damier variable (voir « damier »).
import { THREE, add, mesh, inst, blobs, skyFn, lights, basic, mat, hsl, mix, rnd, revolve, box, plane, body, stars, lines, SPH, HW, HD, TAU, RS } from '../kit';
// ===== Proposition 11 : terrasse sur un toit, ville low-poly (toits, enseignes lumineuses) =====
export default (p) => {const dk=p.dk,h=p.h,G=THREE,rgb=(r,g,b)=>new G.Color(r,g,b),blk=rgb(0,0,0),
top=dk?hsl(h,.55,.06):hsl(h-10,.55,.58),hor=dk?hsl(h+30,.6,.2):hsl(h+40,.7,.86),conc=hsl(h,.08,dk?.12:.62),concD=hsl(h,.1,dk?.08:.5),
nc=[hsl(h+170,.95,.6),hsl(h+300,.9,.62),hsl(h+60,.95,.6)];
skyFn(e=>e<0?hor:mix(hor,top,Math.pow(e,.5)),190);if(dk)body([-80,60,-150],9,rgb(1,1,.92),hor,50,.2);
// Toit : dalle, parapet, joints de dilatation
const RX=HW+2.8,RZ=HD+2.8;plane(0,-.02,0,RX*2,RZ*2,conc);
const sm=[];for(let x=-RX;x<=RX+.01;x+=2.4)sm.push([x,-.01,-RZ],[x,-.01,RZ]);for(let z=-RZ;z<=RZ+.01;z+=2.4)sm.push([-RX,-.01,z],[RX,-.01,z]);lines(sm,concD,.35);
const P=hsl(h,.08,dk?.2:.7),pw=.35,ph=.9;
box(0,0,-RZ-pw/2,RX*2+pw*2,ph,pw,P);box(-RX-pw/2,0,0,pw,ph,RZ*2,P);box(0,0,RZ+pw/2,RX*2+pw*2,ph,pw,P);box(RX+pw/2,0,0,pw,ph,RZ*2,P);
// Ville : immeubles en grille jusqu'au loin, toits et fenêtres allumées, enseignes néon
const B=[],W=[],NE=[],bC=()=>hsl(h+rnd()*50-25,.18,dk?.1+rnd()*.06:.52+rnd()*.3),Y0=-70;
for(let ix=-9;ix<=9;ix++)for(let iz=-9;iz<=9;iz++){const x=ix*9+rnd()*2,z=iz*9+rnd()*2;if(Math.abs(x)<RX+5&&Math.abs(z)<RZ+5)continue;
const d=Math.hypot(x,z),H=Y0+30+rnd()*38+(d<45?rnd()*8:0)-d*.12,w=4+rnd()*3.5,e=4+rnd()*3.5;if(H<Y0+8)continue;
B.push([x,Y0,z,[w,H-Y0,e],0,bC()]);
if(d<70){for(let k=0;k<Math.min(26,(H-Y0)*.5);k++){const side=k%4,y=Y0+4+rnd()*(H-Y0-5),f=.5-rnd();const s=[[f*w,y,e/2+.03,0],[f*w,y,-e/2-.03,0],[w/2+.03,y,f*e,1],[-w/2-.03,y,f*e,1]][side];
if(rnd()<(dk?.55:.2))W.push([x+s[0],s[1],z+s[2],1,s[3]?Math.PI/2:0,dk?hsl(35+rnd()*25,.9,.6):hsl(h,.3,.95)])}
if(d<40&&rnd()<.35)NE.push([x,H+.4,z,[w*.6,.4,.3],0,nc[(ix+iz+20)%3]])}}
inst(new G.BoxGeometry(1,1,1).translate(0,.5,0),mat(0xffffff),B);
inst(new G.PlaneGeometry(.7,.5),basic(0xffffff),W);inst(new G.BoxGeometry(1,1,1),basic(0xffffff),NE);
if(dk)blobs(NE.map(([x,,z])=>[x,z,5]),nc[0],.0,true,Y0+.1);
// Mobilier de toit : château d'eau, blocs de ventilation, antenne, transats, guirlande lumineuse
const tx=-RX+1.8,tz=-RZ+1.8;revolve([[1.1,0],[1.1,1.7],[0,1.7]],10,hsl(h+20,.3,dk?.25:.6),tx,1.4,tz);
[[-.7,-.7],[.7,-.7],[-.7,.7],[.7,.7]].forEach(([a,b])=>box(tx+a,0,tz+b,.12,1.4,.12,concD));revolve([[1.1,1.7],[0,2.3]],10,hsl(h+20,.3,dk?.2:.5),tx,1.4,tz);
box(RX-1.6,0,-RZ+1.2,1.8,.9,1.1,hsl(h,.1,dk?.3:.8));box(RX-1.5,.9,-RZ+1.2,1.3,.1,.8,concD);box(RX-3.4,0,-RZ+1.2,1.1,.7,1.1,hsl(h,.1,dk?.26:.76));
revolve([[.05,0],[.05,3.5]],5,concD,RX-.8,0,RZ-1);[1,2,3].forEach(k=>box(RX-.8,k*.9,RZ-1,.9-k*.2,.05,.05,concD));
const lc=hsl(h+70,.4,dk?.35:.5);[[-RX+1,RZ-1.5],[-RX+3.2,RZ-1.5]].forEach(([x,z])=>{box(x,.3,z,1.8,.14,.6,lc);box(x,.3,z+.5,1.8,.7,.1,lc).rotation.x=.6});
const gl=[];for(let i=0;i<=16;i++){const x=-RX+i*(RX*2/16);gl.push([x,2.4-Math.sin(i/16*Math.PI)*-.6,-RZ+.1])}
gl.forEach(([x,y,z],i)=>{revolve(SPH,5,basic(hsl(40+i*17,.9,.65)),x,y,z,.11);if(dk)blobs([[x,z+.8,.9]],hsl(40+i*17,.9,.6),.2,true,.02)});
blobs([[tx,tz,1.8],[RX-1.6,-RZ+1.2,1.8],[RX-3.4,-RZ+1.2,1.2]],0,.3);
lights(dk?rgb(.3,.32,.5):rgb(.7,.74,.9),dk?rgb(.08,.08,.14):rgb(.5,.45,.45),Math.PI,dk?rgb(.25,.28,.45):rgb(.95,.8,.6),Math.PI*(dk?1:.7),dk?[6,8,-9]:[-8,9,6]);
return{bg:hor,fog:[hor,20,150],grid:dk?hsl(h,.3,.5):hsl(h,.2,.35),gridA:.65,shadow:blk,shadowA:dk?.5:.25}};
