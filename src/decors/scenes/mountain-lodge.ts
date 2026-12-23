// @ts-nocheck — décor 8 « Refuge de montagne », repris de decors/decor-8-refuge-de-montagne.html.
// Seuls changements : en-tête du module et, le cas échéant, adaptation au damier variable (voir « damier »).
import { THREE, add, mesh, inst, blobs, skyFn, lights, basic, mat, hsl, mix, rnd, revolve, box, plane, body, soup, stars, HW, HD, TAU, RS } from '../kit';
// ===== Proposition 8 : refuge de montagne, neige et ciel d'altitude =====
export default (p) => {const dk=p.dk,h=p.h,G=THREE,rgb=(r,g,b)=>new G.Color(r,g,b),blk=rgb(0,0,0),
top=dk?hsl(h,.55,.04):hsl(h,.7,.38),hor=dk?hsl(h+10,.4,.16):hsl(h+10,.5,.9),snow=hsl(h,.35,dk?.34:.96),snowS=hsl(h,.4,dk?.24:.82),rock=hsl(h,.14,dk?.2:.48),
wood=dk?rgb(.3,.18,.1):rgb(.55,.34,.2),warm=rgb(1,.72,.38);
skyFn(e=>e<0?hor:mix(hor,top,Math.pow(e,.5)),180);
if(dk){body([70,60,-120],9,rgb(.95,.97,1),hor,50,.22);const S=[];for(let k=0;k<500;k++){const d=[rnd()*2-1,rnd()*.9+.1,rnd()*2-1],l=Math.hypot(...d),m=rnd();S.push([d[0]/l*160,d[1]/l*160,d[2]/l*160,rgb(m,m,m).multiplyScalar(.5+rnd()*.5)])}stars(S,1.8)}
// Neige vallonnée (anneaux à facettes, teinte bleutée dans les creux)
// damier : anneaux, massif et sapins écartés de RS (relief calculé sur le rayon d'origine)
const R=[0,12,18,26,38,55,80,110].map(r=>r*RS),seg=28,Y=(j,i)=>{const r=R[j]/RS,a=i/seg*TAU;return r<16?-.06:Math.sin(a*2+r*.25)*.9*(r-16)/12+Math.sin(a*5)*.4*(r-16)/20+(r-16)*.06},
pt=(j,i)=>{const a=i/seg*TAU;return[R[j]*Math.cos(a),Y(j,i),R[j]*Math.sin(a)]},T=[];
for(let j=0;j<R.length-1;j++)for(let i=0;i<seg;i++){const c=()=>mix(snow,snowS,rnd()*.7);T.push([pt(j,i),pt(j+1,i+1),pt(j+1,i),c()],[pt(j,i),pt(j,i+1),pt(j+1,i+1),c()])}
soup(T);plane(0,-.04,0,HW*2+3.5,HD*2+3.5,mix(snow,rgb(1,1,1),.2));
// Massif : pics rocheux à calotte de neige, en couronne
for(let k=0;k<11;k++){const a=k/11*TAU+rnd()*.3,r=(62+rnd()*28)*RS,x=r*Math.cos(a),z=r*Math.sin(a),H=30+rnd()*34,B=15+rnd()*12,y=-3+r*.03,rot=rnd()*3;
revolve([[B,0],[B*.55,H*.45],[B*.3,H*.72],[0,H]],6,mix(rock,blk,rnd()*.15),x,y,z,1,{rot});
revolve([[B*.62,H*.4],[B*.34,H*.68],[B*.2,H*.78],[0,H]],6,snow,x,y+.3,z,1.02,{rot})}
// Sapins enneigés (instances)
const pn=[],cap=[],tk=[];for(let k=0;k<46;k++){const a=rnd()*TAU,r=(17+rnd()*22)*RS,x=r*Math.cos(a),z=r*Math.sin(a),y=Math.max(0,r/RS-16)*.06,s=.7+rnd()*.8,g=hsl(150+rnd()*30,.3,dk?.1:.22);
tk.push([x,y,z,[.7,1.2*s,.7],0,rgb(.25,.17,.1)]);for(let j=0;j<3;j++){const q=(1.5-j*.4)*s;pn.push([x,y+(.9+j*1.1)*s,z,[q,1.5*s,q],0,g]);cap.push([x,y+(1.35+j*1.1)*s,z,[q*.78,1.1*s,q*.78]])}
blobs([[x,z,2*s]],0,dk?.3:.14,false,y+.02)}
inst(new G.CylinderGeometry(.16,.24,1,5).translate(0,.5,0),mat(0xffffff),tk);inst(new G.ConeGeometry(1,1,7).translate(0,.5,0),mat(0xffffff),pn);inst(new G.ConeGeometry(1,1,7).translate(0,.5,0),mat(snow),cap);
// Rochers sortant de la neige
inst(new G.DodecahedronGeometry(1),mat(rock),[[-HW-3,.1,HD+1.5,[1.4,.8,1.1]],[-HW-1.8,0,HD+2.4,.5],[HW+8,.2,HD+2,[1.8,1,1.3]]]);
// Refuge en bois : corps, toit enneigé, cheminée, fenêtre et porte lumineuses
const cx=HW+4.6,cz=-HD-1,cb=box(cx,0,cz,3.6,2.3,3.4,wood);
revolve([[2.8,0],[0,1.5]],4,snow,cx,2.3,cz,1,{rot:Math.PI/4,sy:1});revolve([[2.95,-.12],[2.8,0]],4,wood,cx,2.3,cz,1,{rot:Math.PI/4});
box(cx+.9,2.4,cz-.5,.5,1.4,.5,rock);box(cx+.9,3.8,cz-.5,.56,.12,.56,snow);
box(cx-.7,1.1,cz+1.71,.8,.7,.04,basic(mix(warm,rgb(1,1,1),dk?0:.4)));box(cx+.9,0,cz+1.71,.7,1.5,.05,mix(wood,blk,.35));
const a2=box(cx-.7,.5,cz+1.74,1,.12,.2,snow);
blobs([[cx-.4,cz+3,2.4]],warm,dk?.35:.12,false,.02);
if(dk){const pl=new G.PointLight(warm,30,0,2);pl.position.set(cx-.4,1.4,cz+2.6);add(pl)}
lights(dk?rgb(.28,.32,.5):rgb(.72,.78,.9),dk?rgb(.1,.12,.2):rgb(.55,.6,.72),Math.PI,dk?rgb(.2,.24,.4):rgb(.75,.65,.5),Math.PI,dk?[7,6,-12]:[-9,7,5]);
return{bg:hor,fog:[hor,22,170],grid:dk?hsl(h,.3,.5):hsl(h,.35,.6),gridA:.65,shadow:hsl(h,.5,.3),shadowA:dk?.5:.25}};
