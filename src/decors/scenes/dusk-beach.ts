// @ts-nocheck — décor 5 « Plage au crépuscule », repris de decors/decor-5-plage-crepuscule.html.
// Seuls changements : en-tête du module et, le cas échéant, adaptation au damier variable (voir « damier »).
import { THREE, BLOB, add, mesh, inst, blobs, sky, lights, basic, hsl, mix, rnd, HW, HD, TAU, RS } from '../kit';
// ===== Proposition 5 : plage au crépuscule (lune la nuit) =====
export default (p) => {const dk=p.dk,h=p.h,G=THREE;
const top=hsl(h,.45,dk?.06:.5),hor=hsl(h+150,.75,dk?.28:.74),sea=hsl(h-10,.45,dk?.12:.42),
sand=dk?hsl(h,.14,.22):hsl(40,.38,.76),wet=mix(sand,sea,.35),SZ=-HD-4; // SZ : ligne de rivage
sky(top,hor,sea);
// Soleil couchant (ou lune) + halo : sprites toujours face caméra
const sun=new G.Sprite(new G.SpriteMaterial({color:dk?0xf4f1e4:hsl(h+160,.9,.7),fog:false}));sun.position.set(-30,dk?40:7,-170);sun.scale.setScalar(dk?7:16);
const halo=new G.Sprite(new G.SpriteMaterial({map:BLOB,color:hor,transparent:true,opacity:.7,blending:G.AdditiveBlending,depthWrite:false,fog:false}));halo.position.copy(sun.position);halo.scale.setScalar(dk?40:90);add(halo,sun);
// Mer (plan), reflets en bandes, écume le long du rivage
mesh(new G.PlaneGeometry(500,250).rotateX(-Math.PI/2),sea,0,-.12,SZ-125);
inst(new G.PlaneGeometry(1,.12).rotateX(-Math.PI/2),basic(mix(sea,hor,.6),{transparent:true,opacity:.5}),
Array.from({length:26},(_,k)=>[-30+sun.position.x*.05*k+(rnd()-.5)*k*.8,-.1,SZ-3-k*2.2,[2+k*.4,1,1+k*.05]]));
inst(new G.BoxGeometry(1,.06,.25),basic(dk?hsl(h,.2,.5):0xffffff,{transparent:true,opacity:.75}),Array.from({length:9},(_,k)=>[-40+k*10+rnd()*3,-.08,SZ-.4-rnd()*.6,[9,1,1],(rnd()-.5)*.1]));
// Sable : grande bande + sable mouillé près de l'eau
mesh(new G.PlaneGeometry(500,120).rotateX(-Math.PI/2),sand,0,-.02,SZ+60);
mesh(new G.PlaneGeometry(500,2.4).rotateX(-Math.PI/2),wet,0,-.015,SZ+1.2);
// Palmiers : troncs inclinés + palmes (instances partagées)
const P=[[HW+4,-3,.3],[HW+6,3,1.2],[-HW-4,-1,2.6],[-HW-6.5,4,3.4],[HW+2,HD+6,.9],[-HW-2,HD+7,4.4]],tr=new G.CylinderGeometry(.16,.28,5,6).translate(0,2.5,0).rotateZ(.25);
inst(tr,dk?hsl(30,.25,.2):hsl(30,.35,.42),P.map(([x,z,r])=>[x,0,z,1,r]));
const fr=[],green=hsl(115+(h-230)*.1,.4,dk?.17:.33);P.forEach(([x,z,r])=>{const tx=x-1.24*Math.cos(r),tz=z+1.24*Math.sin(r);for(let k=0;k<7;k++)fr.push([tx,4.84,tz,1,k/7*TAU+r,mix(green,new G.Color(0),rnd()*.25)])});
inst(new G.BoxGeometry(3,.06,.7).translate(1.5,0,0).rotateZ(-.4),0xffffff,fr);
// Rochers, parasol et serviette
inst(new G.DodecahedronGeometry(1),hsl(h,.08,dk?.25:.5),[[-HW-3,.1,SZ+1,[1.6,1,1.3]],[-HW-1.6,0,SZ+.6,.7],[HW+7,.2,SZ+.8,[2,1.3,1.6]],[HW+5.4,0,SZ+1.6,.6]]);
const ux=HW+2.6,uz=HD-.5;mesh(new G.CylinderGeometry(.05,.05,3,5),0xdddddd,ux,1.5,uz);
mesh(new G.ConeGeometry(1.8,.7,8),hsl(h+180,.55,dk?.35:.6),ux,3.1,uz);
mesh(new G.PlaneGeometry(1.1,2.2).rotateX(-Math.PI/2),hsl(h+40,.5,dk?.3:.62),ux+.4,.01,uz+1.6);
blobs([[ux+.4,uz+.3,2],...P.map(([x,z,r])=>[x-1.2*Math.cos(r),z+1.2*Math.sin(r),2.6])],0,dk?.35:.22);
lights(dk?hsl(h,.4,.5):hsl(h,.4,.85),sand,dk?.8:1.6,dk?0x9aaaff:hsl(h+160,.8,.8),dk?.8:2.2,[-30,dk?40:12,-60]);
return{bg:hor,fog:[hor,20,110],grid:hsl(h,.25,dk?.45:.52),gridA:.6}};
