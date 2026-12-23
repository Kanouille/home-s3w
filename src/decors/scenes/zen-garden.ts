// @ts-nocheck — décor 2 « Jardin zen », repris de decors/decor-2-jardin-zen.html.
// Seuls changements : en-tête du module et, le cas échéant, adaptation au damier variable (voir « damier »).
import { THREE, add, mesh, blobs, sky, lights, basic, mat, hsl, mix, rnd, revolve, box, plane, body, soup, lines, SPH, HW, HD, TAU, RS } from '../kit';
// ===== Proposition 2 : jardin zen / clairière =====
export default (p) => {const dk=p.dk,h=p.h,G=THREE,rgb=(r,g,b)=>new G.Color(r,g,b),blk=rgb(0,0,0),
top=dk?hsl(h,.45,.07):hsl(h,.5,.7),hor=dk?hsl(h+15,.35,.2):hsl(h+25,.45,.9),gh=95+(h-230)*.1,
grass=hsl(gh,.32,dk?.14:.5),sand=dk?hsl(h,.08,.21):hsl(40+(h-230)*.05,.16,.74),stone=hsl(h,.06,dk?.3:.56),
lantern=rgb(1,.75,.45),GX=HW+1.4,GZ=HD+1.4,EX=GX+5.5; // bac de gravier, prolongé côté −x pour les pierres ratissées
// Ciel en dégradé (+ lune la nuit)
sky(top,hor,hor,160);
if(dk)body([-60,70,-110],10,rgb(.95,.95,.88),hor,52,.25);
// Prairie low-poly : anneaux à facettes, collines douces au loin
// damier : anneaux et couronne d'arbres écartés de RS (relief calculé sur le rayon d'origine)
const R=[0,13,19,26,36,50,70,100].map(r=>r*RS),seg=28,Y=(j,i)=>{const r=R[j]/RS,a=i/seg*TAU;return r<22?-.06:Math.sin(a*3+r*.3)*.5*(r-22)/14+(r-22)*.07},
pt=(j,i)=>{const a=i/seg*TAU;return[R[j]*Math.cos(a),Y(j,i),R[j]*Math.sin(a)]},T=[];
for(let j=0;j<R.length-1;j++)for(let i=0;i<seg;i++){const c=()=>mix(grass,blk,rnd()*.12);T.push([pt(j,i),pt(j+1,i+1),pt(j+1,i),c()],[pt(j,i),pt(j,i+1),pt(j+1,i+1),c()])}
soup(T);
// Bac de gravier + bordure de pierre
plane((GX-EX)/2,-.02,0,GX+EX,GZ*2,sand);
const ed=mix(stone,blk,.15);box((GX-EX)/2,-.03,GZ+.15,GX+EX+.6,.12,.3,ed);box((GX-EX)/2,-.03,-GZ-.15,GX+EX+.6,.12,.3,ed);
box(GX+.15,-.03,0,.3,.12,GZ*2,ed);box(-EX-.15,-.03,0,.3,.12,GZ*2,ed);
// Rochers + sillons ratissés concentriques
const rock=(x,z,s,sy)=>{revolve([[0,-.2],[1,0],[.85,.5],[.35,.9],[0,1]],6,mix(stone,blk,rnd()*.2),x,-.05,z,s,{sy:s*sy,rot:rnd()*6});blobs([[x+.2,z+.2,s*1.5]],0,.22)};
const sx=-HW-3.4;rock(sx,-1.2,1.1,1.3);rock(sx+.6,.6,.6,.6);rock(sx-.9,3.2,.5,.45);
const rk=[];for(let r=1.6;r<3.3;r+=.35)for(let i=0;i<40;i++){const a=i/40*TAU,b=(i+1)/40*TAU;rk.push([sx+r*Math.cos(a),.002,-.9+r*Math.sin(a)],[sx+r*Math.cos(b),.002,-.9+r*Math.sin(b)])}
lines(rk,mix(sand,blk,.18),.7);
// Pas japonais vers la prairie
for(let k=0;k<5;k++){const o=mesh(new G.CylinderGeometry(.5,.5,.04,7),mix(stone,rgb(1,1,1),.1),GX+1.2+k*1.3,.01,-1+Math.sin(k)*.8);o.scale.z=.84}
// Arbres low-poly en couronne (conifères et feuillus) + quelques rochers dans l'herbe
for(let k=0;k<16;k++){const a=k/16*TAU+rnd()*.3,r=(19+rnd()*13)*RS,x=r*Math.cos(a),z=r*Math.sin(a),y=Math.max(0,r/RS-23)*.07,s=.8+rnd()*.7,g=hsl(gh+rnd()*30-12,.35,dk?.16:.33+rnd()*.08);
revolve([[.25,0],[.18,1.4]],5,dk?rgb(.2,.14,.1):rgb(.45,.3,.2),x,y,z,s);
if(k%3)for(let t=0;t<3;t++)revolve([[1.4-t*.3,0],[0,1.6]],7,g,x,y+(1.1+t*.9)*s,z,s);else revolve(SPH,7,g,x,y+2.4*s,z,1.5*s,{sy:1.3*s});
blobs([[x,z,2.2*s]],0,.2,false,y+.01)}
for(let k=0;k<6;k++){const a=rnd()*TAU,r=(15+rnd()*8)*RS;rock(r*Math.cos(a),r*Math.sin(a),.4+rnd()*.5,.3+rnd()*.3)}
// Lanterne de pierre (tōrō) près du gravier, lumière chaude la nuit
const tx=HW+3,tz=-HD-2.4;box(tx,0,tz,.9,.25,.9,stone);revolve([[.18,.25],[.18,1.3]],6,stone,tx,0,tz);box(tx,1.3,tz,.8,.15,.8,stone);
box(tx,1.45,tz,.5,.45,.5,basic(mix(lantern,rgb(1,1,1),dk?0:.5)));revolve([[.75,1.9],[0,2.4]],4,stone,tx,0,tz,1,{rot:.785});
if(dk){blobs([[tx,tz,3]],lantern,.22,false,.01);const pl=new G.PointLight(lantern,40,0,2);pl.position.set(tx,1.7,tz);add(pl)}
lights(dk?rgb(.24,.27,.4):rgb(.58,.63,.72),dk?rgb(.1,.1,.12):rgb(.4,.42,.32),Math.PI,dk?rgb(.17,.19,.3):rgb(.55,.5,.42),Math.PI,dk?[-5,8,-9]:[5,10,3]);
return{bg:hor,fog:[hor,8,85],grid:dk?hsl(h,.2,.42):hsl(h,.2,.58),gridA:.6,shadow:blk,shadowA:dk?.35:.22}};
