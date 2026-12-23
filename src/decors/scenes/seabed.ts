// @ts-nocheck — décor 10 « Fonds sous-marins », repris de decors/decor-10-fonds-sous-marins.html.
// Seuls changements : en-tête du module et, le cas échéant, adaptation au damier variable (voir « damier »).
import { THREE, add, mesh, inst, blobs, skyFn, lights, basic, mat, hsl, mix, rnd, revolve, box, plane, soup, stars, SPH, HW, HD, TAU, RS } from '../kit';
// ===== Proposition 10 : fonds sous-marins (caustiques, bulles, coraux, poissons) =====
export default (p) => {const dk=p.dk,h=p.h,G=THREE,rgb=(r,g,b)=>new G.Color(r,g,b),blk=rgb(0,0,0),
wh=h+(180-230)*0,top=dk?hsl(h-10,.7,.05):hsl(h-5,.65,.55),hor=dk?hsl(h-5,.65,.1):hsl(h-10,.6,.62),
sand=hsl(40+(h-230)*.05,.3,dk?.2:.5),sandD=mix(sand,hsl(h,.5,.3),.35);
skyFn(e=>e<0?mix(hor,top,Math.min(1,-e*3)):mix(hor,top,Math.pow(e,.6)),180);
// Fond sableux ondulé (anneaux à facettes) + dalle plate sous le quadrillage
// damier : anneaux, coraux, bancs de poissons et bulles écartés de RS (relief calculé sur le rayon d'origine)
const R=[0,12,18,26,38,55,80,110].map(r=>r*RS),seg=28,Y=(j,i)=>{const r=R[j]/RS,a=i/seg*TAU;return r<15?-.06:Math.sin(a*3+r*.4)*.45*(r-15)/12+(r-15)*.03},
pt=(j,i)=>{const a=i/seg*TAU;return[R[j]*Math.cos(a),Y(j,i),R[j]*Math.sin(a)]},T=[];
for(let j=0;j<R.length-1;j++)for(let i=0;i<seg;i++){const c=()=>mix(sand,sandD,rnd()*.5);T.push([pt(j,i),pt(j+1,i+1),pt(j+1,i),c()],[pt(j,i),pt(j,i+1),pt(j+1,i+1),c()])}
soup(T);revolve([[0,0],[HW+2.4,0]],6,mix(sand,rgb(1,1,1),.1),0,-.04,0,1,{rot:TAU/12});
// Caustiques : taches de lumière additives mouvantes… figées, sur le fond
const cl=[];for(let k=0;k<60;k++){const a=rnd()*TAU,r=Math.sqrt(rnd())*26*RS;cl.push([Math.cos(a)*r,Math.sin(a)*r,.5+rnd()*1.3])}blobs(cl,hsl(h+20,.7,.8),dk?.1:.22,true,.015);
// Coraux (branches = cônes, tables = disques, éventails = sphères), algues (cônes empilés)
const cc=[hsl(350,.6,dk?.4:.62),hsl(20,.8,dk?.45:.62),hsl(300,.5,dk?.4:.66),hsl(50,.8,dk?.45:.64)],br=[],ta=[],kp=[],gl=hsl(130,.5,dk?.22:.4);
for(let k=0;k<40;k++){const a=rnd()*TAU,r=(k<10?HW+1.5:16*RS)+rnd()*(k<10?3:20*RS),x=Math.cos(a)*r*1.1,z=Math.sin(a)*r*.95,y=Math.max(0,r/RS-15)*.03,s=.6+rnd()*.9,c=cc[k%4];
if(z>0&&Math.abs(x)<HW+3)continue; // damier : pas de corail entre la caméra de l'extension (plus proche du bord avant) et le damier

if(k%3==0)for(let j=0;j<5;j++){const aa=j/5*TAU+rnd();br.push([x+Math.cos(aa)*.3*s,y,z+Math.sin(aa)*.3*s,[.22*s,(1+rnd()*.9)*s,.22*s],0,c])}
else if(k%3==1){revolve([[.1,0],[.1,.5*s]],5,sandD,x,y,z);ta.push([x,y+.5*s,z,[1.1*s,.35*s,1.1*s],0,c])}
else for(let j=0;j<4;j++)kp.push([x+(j%2)*.15,y+j*.9*s,z,[.4*s,.9*s,.4*s],j,mix(gl,blk,j*.06)]);
if(k%3==2)for(let j=0;j<3;j++)kp.push([x-.4,y+j*.9*s,z+.3,[.3*s,.9*s,.3*s],j,mix(gl,blk,j*.06)])}
inst(new G.ConeGeometry(1,1,5).translate(0,.5,0),mat(0xffffff),br);inst(new G.CylinderGeometry(1,.6,1,8),mat(0xffffff),ta);inst(new G.ConeGeometry(1,1,5).translate(0,.5,0),mat(0xffffff),kp);
blobs(br.concat(ta).map(([x,,z])=>[x,z,.8]),0,dk?.3:.15,false,.02);
// Rochers
inst(new G.DodecahedronGeometry(1),mat(hsl(h,.2,dk?.15:.4)),[[-HW-2.8,.2,-HD-1,[1.6,1,1.3]],[-HW-1.5,0,-HD-.2,.6],[HW+3.5,.3,HD+1.5,[2,1.4,1.5]],[HW+2,0,HD+2.4,.7]]);
// Poissons : corps + queue, en bancs (statiques)
const fb=[],ft=[];[[-14,5,-6,0],[10,3.2,-12,2.2],[-6,2.4,12,4.3],[16,6,8,1]].forEach(([cx,cy,cz,ang],g)=>{cx*=RS;cz*=RS;const col=g%2?hsl(h+170,.8,dk?.5:.6):hsl(25,.9,dk?.5:.62);for(let k=0;k<9;k++){const x=cx+rnd()*5-2.5,y=cy+rnd()*2.5-1,z=cz+rnd()*5-2.5,a=ang+rnd()*.5;fb.push([x,y,z,[.9,.35,.3],-a,col]);ft.push([x-Math.cos(a)*.55,y,z+Math.sin(a)*.55,[.4,.4,.08],-a,col])}});
inst(new G.SphereGeometry(1,7,5),mat(0xffffff),fb);inst(new G.ConeGeometry(1,1,3).rotateZ(Math.PI/2),mat(0xffffff),ft);
// Bulles qui montent
const bb=[];for(let k=0;k<110;k++){const a=rnd()*TAU,r=Math.sqrt(rnd())*19*RS;bb.push([Math.cos(a)*r,.2+rnd()*9,Math.sin(a)*r,hsl(h+10,.6,.8).multiplyScalar(dk?.45:.3)])}stars(bb,dk?3:4);
lights(dk?rgb(.25,.4,.55):rgb(.5,.66,.72),dk?rgb(.05,.1,.12):rgb(.3,.36,.34),Math.PI,dk?rgb(.25,.4,.5):rgb(.6,.68,.64),Math.PI,[-2,10,3]);
return{bg:hor,fog:[hor,4,52],grid:dk?hsl(h,.5,.55):hsl(h,.5,.35),gridA:.6,shadow:hsl(h,.5,.15),shadowA:dk?.4:.25}};
