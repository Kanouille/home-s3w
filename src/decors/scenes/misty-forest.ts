// @ts-nocheck — décor 7 « Forêt brumeuse », repris de decors/decor-7-foret-brumeuse.html.
// Seuls changements : en-tête du module et, le cas échéant, adaptation au damier variable (voir « damier »).
import { THREE, add, mesh, inst, blobs, sky, lights, basic, mat, hsl, mix, rnd, revolve, box, plane, body, soup, stars, HW, HD, TAU, RS } from '../kit';
// ===== Proposition 7 : clairière en forêt, brume (lucioles la nuit) =====
export default (p) => {const dk=p.dk,h=p.h,G=THREE,rgb=(r,g,b)=>new G.Color(r,g,b),blk=rgb(0,0,0),
mist=dk?hsl(h+20,.3,.09):hsl(h+60,.28,.84),top=dk?hsl(h,.4,.05):hsl(h+30,.35,.7),gh=105+(h-230)*.1,
grass=hsl(gh,.3,dk?.11:.42),moss=hsl(gh+8,.32,dk?.15:.5),bark=dk?rgb(.18,.13,.1):rgb(.38,.27,.18);
sky(top,mist,mist,160);if(dk)body([60,60,-120],9,rgb(.9,.95,1),mist,50,.22);
// Sol : anneaux à facettes, vallonnés au-delà de la clairière
// damier : anneaux, forêt et lucioles écartés de RS (relief calculé sur le rayon d'origine)
const R=[0,12,18,26,38,55,80,110].map(r=>r*RS),seg=28,Y=(j,i)=>{const r=R[j]/RS,a=i/seg*TAU;return r<16?-.06:Math.sin(a*3+r*.35)*.5*(r-16)/12+(r-16)*.05},
pt=(j,i)=>{const a=i/seg*TAU;return[R[j]*Math.cos(a),Y(j,i),R[j]*Math.sin(a)]},T=[];
for(let j=0;j<R.length-1;j++)for(let i=0;i<seg;i++){const c=()=>mix(grass,blk,rnd()*.14);T.push([pt(j,i),pt(j+1,i+1),pt(j+1,i),c()],[pt(j,i),pt(j,i+1),pt(j+1,i+1),c()])}
soup(T);
// Tapis de mousse sous le quadrillage
revolve([[0,0],[HW+1.8,0]],28,moss,0,-.03,0);revolve([[0,0],[HW+3.6,0]],28,mix(grass,moss,.5),0,-.05,0);
// Forêt (instances) : conifères, bouleaux, feuillus — dense en couronne
const tr=[],trB=[],cn=[],ball=[],bx=[];
for(let k=0;k<95;k++){const a=rnd()*TAU,r=(15+Math.pow(rnd(),.8)*38)*RS,x=r*Math.cos(a),z=r*Math.sin(a),y=Math.max(0,r/RS-16)*.05,s=.8+rnd()*.9,t=k%3;
if(r/RS<34&&Math.abs(Math.atan2(Math.sin(a-Math.PI/2),Math.cos(a-Math.PI/2)))<.95)continue; // pas d'arbre entre la caméra de départ (côté +z dans l'extension) et la clairière

if(t==0){const g=hsl(gh+rnd()*25-10,.33,dk?.12+rnd()*.04:.26+rnd()*.08);tr.push([x,y,z,[.8,2.2*s,.8],0,bark]);
for(let j=0;j<4;j++)cn.push([x,y+(1.2+j*1.5)*s,z,[(1.5-j*.28)*s,1.3*s,(1.5-j*.28)*s],0,mix(g,blk,j*.05)])}
else if(t==1){tr.push([x,y,z,[.7,5*s,.7],0,dk?hsl(40,.1,.5):hsl(40,.1,.92)]);ball.push([x,y+5.3*s,z,[1.4*s,1.7*s,1.4*s],rnd()*3,hsl(gh+20+rnd()*20,.4,dk?.2:.5)])}
else{tr.push([x,y,z,[1,3*s,1],0,bark]);ball.push([x,y+3.6*s,z,[2*s,1.7*s,2*s],rnd()*3,hsl(gh-10+rnd()*25,.35,dk?.14:.3+rnd()*.06)])}
blobs([[x,z,2.4*s]],0,dk?.3:.18,false,y+.01)}
inst(new G.CylinderGeometry(.16,.26,1,5).translate(0,.5,0),mat(0xffffff),tr);
inst(new G.ConeGeometry(1,1,7).translate(0,.5,0),mat(0xffffff),cn);
inst(new G.IcosahedronGeometry(1,0),mat(0xffffff),ball);
// Souche, tronc couché, champignons, rochers dans la clairière
const lg=mesh(new G.CylinderGeometry(.45,.5,5,7),bark,-HW-3.2,.5,HD+2);lg.rotation.set(0,.5,Math.PI/2);box(-HW-5.8,0,HD+3.1,.01,.01,.01,blk);
revolve([[.6,0],[.55,.55],[0,.58]],7,bark,HW+3.5,0,-HD-2.5);blobs([[-HW-3.2,HD+2,2.4],[HW+3.5,-HD-2.5,1.2]],0,.25);
const st=[],cp=[];for(let k=0;k<14;k++){const a=rnd()*TAU,r=HW+2+rnd()*3.5,x=Math.cos(a)*r*1.1,z=Math.sin(a)*r*.9,s=.5+rnd()*.7;st.push([x,0,z,[s,s,s]]);cp.push([x,.4*s,z,[s,s*.7,s],0,hsl(rnd()<.5?4:30,.7,dk?.4:.5)])}
inst(new G.CylinderGeometry(.06,.08,.4,5).translate(0,.2,0),mat(dk?hsl(40,.2,.5):hsl(40,.2,.9)),st);inst(new G.SphereGeometry(.25,7,4,0,TAU,0,Math.PI/2),mat(0xffffff),cp);
inst(new G.DodecahedronGeometry(1),mat(hsl(h,.08,dk?.2:.45)),[[HW+2.5,.2,HD+1.5,[.9,.6,.8]],[HW+3.6,0,HD+.8,.4],[-HW-2.6,.1,-HD-1.4,[.7,.5,.6]]]);
// Lucioles (nuit) / poussières de lumière (jour)
const ff=[];for(let k=0;k<70;k++){const a=rnd()*TAU,r=Math.sqrt(rnd())*17*RS;ff.push([Math.cos(a)*r,.3+rnd()*3.5,Math.sin(a)*r,dk?hsl(70+rnd()*20,.9,.55):hsl(50,.6,.85).multiplyScalar(.25)])}
stars(ff,dk?5:3);
lights(dk?rgb(.22,.28,.4):rgb(.62,.7,.62),dk?rgb(.06,.08,.07):rgb(.34,.38,.28),Math.PI,dk?rgb(.2,.25,.4):rgb(.6,.55,.42),Math.PI,dk?[6,8,-9]:[-6,10,4]);
return{bg:mist,fog:[mist,6,62],grid:dk?hsl(h,.25,.45):hsl(h,.2,.4),gridA:.6,shadow:blk,shadowA:dk?.4:.25}};
