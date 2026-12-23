// @ts-nocheck — décor 1 « Atelier cosy », repris de decors/decor-1-atelier-cosy.html.
// Seuls changements : en-tête du module et, le cas échéant, adaptation au damier variable (voir « damier »).
import { THREE, add, mesh, inst, blobs, lights, basic, mat, hsl, mix, rnd, revolve, disc, box, plane, walls, HW, HD, TAU, RS } from '../kit';
// ===== Proposition 1 : atelier / salon cosy, lumière chaude — murs montant à l'infini, l'extérieur est masqué =====
export default (p) => {const dk=p.dk,h=p.h,G=THREE,RX=HW+4.4,RZ=HD+4.4,WH=4.2,rgb=(r,g,b)=>new G.Color(r,g,b),
bg=hsl(h,.12,dk?.06:.9),wood=dk?rgb(.25,.16,.1):rgb(.68,.49,.33),wall=hsl(h,.16,dk?.18:.87),wallLo=hsl(h,.14,dk?.13:.79),trim=dk?hsl(h,.1,.24):rgb(.97,.95,.92),
rug=hsl(h,.24,dk?.17:.8),rugB=hsl(h,.3,dk?.25:.7),warm=rgb(1,.72,.42),leaf=hsl(118,.3,dk?.24:.38),dw=mix(wood,rgb(0,0,0),.25);
// Parquet : lames le long de x, nuances aléatoires, joints décalés (une seule instanciation)
plane(0,-.04,0,RX*2,RZ*2,mix(wood,rgb(0,0,0),.4));
const pl=[];for(let z=-RZ;z<RZ-.01;z+=.8){let x=-RX;while(x<RX-.01){const l=Math.min(RX-x,2.5+rnd()*3);pl.push([x+l/2,-.03,z+.4,[l-.03,1,.78],0,mix(wood,rgb(0,0,0),rnd()*.16)]);x+=l}}
inst(new G.PlaneGeometry(1,1).rotateX(-Math.PI/2),mat(0xffffff),pl);
// Tapis sous le quadrillage (bordure + champ)
plane(0,-.015,0,(HW+.9)*2,(HD+.9)*2,rugB);plane(0,-.01,0,(HW+.5)*2,(HD+.5)*2,rug);
// Murs : couleur claire en bas, puis fondu vers la couleur du fond tout en haut → ils « montent à l'infini » et cachent l'extérieur
// (faces tournées vers l'intérieur : le mur côté caméra disparaît par élimination des faces arrière)
const C=[[-RX,-RZ],[RX,-RZ],[RX,RZ],[-RX,RZ]];
walls(C,[[-.04,wallLo],[WH,wall],[WH+8,mix(wall,bg,.55)],[WH+24,bg],[80,bg]],{shade:[1,.94,1,.9]});
walls(C.map(([x,z])=>[x-Math.sign(x)*.06,z-Math.sign(z)*.06]),[[0,trim],[.24,trim]]); // plinthes
// Fenêtres lumineuses sur le mur du fond + taches de lumière au sol
const sky=dk?hsl(h,.45,.24):hsl(h-20,.5,.92),zw=-RZ+.03;
[-4,4].forEach(x=>{mesh(new G.PlaneGeometry(2.6,2.2),basic(mix(sky,new G.Color(1,1,1),.12)),x,2.3,zw);
box(x,1.1,zw,2.8,.1,.16,trim);box(x,3.4,zw,2.8,.1,.12,trim);box(x,1.2,zw+.02,.07,2.2,.05,trim);box(x,2.25,zw+.02,2.6,.06,.05,trim);
blobs([[x+.6,-RZ+2.6,2]],dk?sky:rgb(1,.95,.8),dk?.1:.2)});
// Bibliothèque basse (mur gauche) et livres
box(-RX+.4,0,0,.7,1.5,5,dw);
const bk=[];for(let z=-2.3;z<2.2;){const t=.14+rnd()*.12,hh=.35+rnd()*.25;bk.push([-RX+.45,1.5,z+t/2,[.5,hh,t],0,hsl(h+rnd()*120-60,.4,dk?.35:.55)]);z+=t+.02}
inst(new G.BoxGeometry(1,1,1).translate(0,.5,0),mat(0xffffff),bk);
// Tableau sur le mur droit
box(RX-.05,1.6,-1,.08,1.6,2.4,trim);box(RX-.1,1.75,-1,.04,1.3,2.1,hsl(h+30,.35,dk?.3:.62));
// Lampadaire (abat-jour lumineux + lumière ponctuelle chaude)
const lx=-RX+1.3,lz=-RZ+1.3;revolve([[.4,0],[.34,.07],[.05,.09],[.05,2.15]],10,dw,lx,0,lz);
revolve([[.6,2.05],[.34,2.7]],12,basic(mix(warm,new G.Color(1,1,1),dk?.15:.55),{side:G.DoubleSide}),lx,0,lz);
blobs([[lx,lz,3.4]],warm,dk?.28:.12);
const pt=new G.PointLight(warm,dk?55:9,0,2);pt.position.set(lx,2.3,lz);add(pt);
// Plante en pot (feuilles = cônes inclinés)
const px=RX-1.3,pz=-RZ+1.3;revolve([[.32,0],[.44,.62],[.4,.64]],8,dk?rgb(.42,.22,.14):rgb(.72,.4,.27),px,0,pz);
for(let k=0;k<8;k++){const o=mesh(new G.ConeGeometry(.2,1.4,4).translate(0,.7,0),mix(leaf,rgb(0,0,0),rnd()*.25),px,.55,pz);o.rotation.order='YXZ';o.rotation.set(.25+rnd()*.5,k/8*TAU,0)}
// Pouf près du tapis
revolve([[.55,0],[.62,.2],[.58,.42],[0,.48]],10,hsl(h+40,.35,dk?.3:.68),HW+2.2,0,HD-1);
blobs([[px,pz,1],[HW+2.2,HD-1,1.05],[lx,lz,.7]],0,.25);
lights(dk?rgb(.44,.39,.42):rgb(.72,.68,.66),dk?rgb(.15,.12,.1):rgb(.48,.41,.36),Math.PI,dk?rgb(.16,.13,.12):rgb(.5,.43,.35),Math.PI,[-4,10,6]);
return{bg,grid:hsl(h,.25,dk?.4:.58),gridA:.6,shadow:rgb(.18,.09,.04),shadowA:dk?.4:.28}};
