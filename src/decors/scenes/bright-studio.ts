// @ts-nocheck — décor 3 « Studio lumineux », repris de decors/decor-3-studio-lumineux.html.
// Seuls changements : en-tête du module et, le cas échéant, adaptation au damier variable (voir « damier »).
import { THREE, add, mesh, inst, blobs, lights, basic, mat, hsl, mix, revolve, mirror, SPH, TAU, RS } from '../kit';
// ===== Proposition 3 : studio minimal lumineux (cyclorama) =====
export default (p) => {const dk=p.dk,h=p.h,G=THREE,rgb=(r,g,b)=>new G.Color(r,g,b),R0=15*RS,// damier : cyclorama et accessoires écartés de RS
RC=3.4,WH=15,
fl=hsl(h,.2,dk?.14:.88),fc=hsl(h,.22,dk?.2:.94),wall=hsl(h,.24,dk?.16:.93),wt=hsl(h,.3,dk?.09:.97),sh=hsl(h,.3,dk?.02:.45);
// Cyclorama : sol → gorge arrondie → mur, en révolution, faces vers l'intérieur
// (le côté proche de la caméra s'efface tout seul par élimination des faces arrière) ; le haut du mur se fond dans le fond
const pr=[],cs=[];for(let k=0;k<=6;k++){const a=k/6*Math.PI/2;pr.push([R0+RC*Math.sin(a),RC-RC*Math.cos(a)]);cs.push(mix(fl,wall,k/6))}
pr.push([R0+RC,WH]);cs.push(wt);
revolve(pr,48,basic(0xffffff,{vertexColors:true,fog:false}),0,0,0,1,{cols:cs});
// Sol mat légèrement translucide (laisse voir un reflet discret des tuiles)
const f=revolve([[0,0],[R0*.55,0],[R0,0]],48,basic(0xffffff,{vertexColors:true,transparent:true,opacity:.86,depthWrite:false,fog:false}),0,-.01,0,1,{cols:[fc,mix(fc,fl,.5),fl]});f.renderOrder=-1;
// damier : reflets des tuiles de démonstration retirés (les éléments de l'extension n'en ont pas)
// Accessoires pastel (sphère, cylindre, cône, podium) en périphérie + reflets
[[200,1.2,[[0,-1],[.5,-.87],[.87,-.5],[1,0],[.87,.5],[.5,.87],[0,1]],14,60,1.2,1.2],[245,.9,[[.9,0],[.9,2.4],[0,2.4]],14,-50,0,1],
[290,1,[[1,0],[0,2.8]],12,150,0,1],[60,1.6,[[1.6,0],[1.6,.5],[1.1,.5],[1.1,1.1],[0,1.1]],16,20,0,1],[110,.9,SPH,10,-100,.9,.9]]
.forEach(([deg,r,pf,sg,dh,y,s])=>{const a=deg*Math.PI/180,x=12.6*RS*Math.sin(a),z=12.6*RS*Math.cos(a);mirror(revolve(pf,sg,hsl(h+dh,.42,dk?.42:.8),x,y,z,s));blobs([[x+.4,z+.3,r*1.6]],sh,.22)});
// Projecteurs à boîte à lumière (pied + caisson incliné vers le centre + face lumineuse)
[30,160,320].forEach(deg=>{const a=deg*Math.PI/180,x=13.5*RS*Math.sin(a),z=13.5*RS*Math.cos(a),dc=dk?rgb(.2,.2,.22):rgb(.25,.25,.28);
revolve([[.06,0],[.05,3.6]],5,dc,x,0,z);
[0,1,2].forEach(k=>{const o=mesh(new G.CylinderGeometry(.04,.04,1.3,4).translate(0,.65,0),dc,x,1.2,z);o.rotation.order='YXZ';o.rotation.set(2.6,k*2.09,0)});
[revolve([[.3,-.5],[1.1,.3]],4,dc,x,3.6,z,1,{rot:.785}),revolve([[1.1,.31],[0,.31]],4,basic(rgb(1,1,.97),{side:G.DoubleSide}),x,3.6,z,1,{rot:.785})].forEach(o=>{o.rotation.order='YXZ';o.rotation.set(Math.PI/2+.35,a+Math.PI,0)});
blobs([[x,z,1.2]],sh,.2)});
lights(dk?rgb(.42,.42,.52):rgb(.78,.78,.82),dk?rgb(.18,.18,.22):rgb(.6,.6,.62),Math.PI,dk?rgb(.32,.32,.38):rgb(.42,.42,.42),Math.PI,[3,10,4.5]);
return{bg:wt,grid:hsl(h,.25,dk?.36:.66),gridA:.6,shadow:sh,shadowA:dk?.4:.2}};
