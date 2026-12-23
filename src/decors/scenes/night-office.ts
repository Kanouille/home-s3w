// @ts-nocheck — décor 6 « Bureau de nuit », repris de decors/decor-6-bureau-de-nuit.html.
// Seuls changements : en-tête du module et, le cas échéant, adaptation au damier variable (voir « damier »).
import { THREE, BLOB, add, mesh, inst, blobs, lights, basic, mat, hsl, mix, rnd, revolve, box, plane, walls, lines, HW, HD, TAU, RS } from '../kit';
// ===== Proposition 6 : bureau / open-space de nuit — murs infinis vers le haut, baie vitrée sur la ville =====
export default (p) => {const dk=p.dk,h=p.h,G=THREE,rgb=(r,g,b)=>new G.Color(r,g,b),RX=HW+4.4,RZ=HD+4.4,WH=4.6,
bg=hsl(h,.2,dk?.045:.9),wall=hsl(h,.12,dk?.12:.84),wallLo=hsl(h,.1,dk?.08:.76),floor=hsl(h,.1,dk?.085:.6),seam=hsl(h,.1,dk?.14:.5),
frame=hsl(h,.1,dk?.2:.4),neon=hsl(h+170,.95,dk?.62:.5),neon2=hsl(h+300,.9,dk?.62:.55),woodC=dk?hsl(30,.25,.2):hsl(32,.35,.6),dark=hsl(h,.1,.1);
// Sol en dalles de moquette + joints
plane(0,-.03,0,RX*2,RZ*2,floor);
const sm=[];for(let x=-RX;x<=RX+.01;x+=2)sm.push([x,-.02,-RZ],[x,-.02,RZ]);for(let z=-RZ;z<=RZ+.01;z+=2)sm.push([-RX,-.02,z],[RX,-.02,z]);lines(sm,seam,.16);
// Murs qui montent à l'infini : fondu vers la couleur du fond (l'extérieur reste masqué)
const C=[[-RX,-RZ],[RX,-RZ],[RX,RZ],[-RX,RZ]];
walls(C,[[-.04,wallLo],[WH,wall],[WH+8,mix(wall,bg,.5)],[WH+24,bg],[90,bg]],{shade:[1,.93,1,.88]});
walls(C.map(([x,z])=>[x-Math.sign(x)*.06,z-Math.sign(z)*.06]),[[0,frame],[.2,frame]]);
// Baie vitrée sur la ville (mur du fond) : ciel, silhouettes d'immeubles, fenêtres allumées
const zw=-RZ+.03,sky=dk?hsl(h+10,.55,.1):hsl(h-10,.5,.82),bd=dk?hsl(h,.4,.05):hsl(h,.25,.62),lit=[];
[-6,0,6].forEach(x0=>{mesh(new G.PlaneGeometry(4.6,3.2),basic(sky),x0,2.8,zw);
for(let i=0;i<7;i++){const bx=x0-2.0+i*.66,bh=.5+rnd()*1.9;mesh(new G.PlaneGeometry(.6,bh).translate(0,bh/2,0),basic(bd),bx,1.2,zw+.01);
for(let r=0;r<Math.floor(bh/.25);r++)for(let c=0;c<3;c++)if(rnd()<.45)lit.push([bx-.18+c*.18,1.3+r*.25,zw+.02,1,0,dk?hsl(40+rnd()*25,.9,.65):hsl(h,.2,.9)])}
box(x0-2.35,1.1,zw,.1,3.5,.14,frame);box(x0+2.35,1.1,zw,.1,3.5,.14,frame);box(x0,1.1,zw,4.8,.1,.14,frame);box(x0,4.5,zw,4.8,.1,.14,frame)});
inst(new G.PlaneGeometry(.1,.1),basic(0xffffff),lit);
// Enseigne néon au-dessus de la baie + halo vertical
[[-5,neon],[0,neon2],[5,neon]].forEach(([x,c],i)=>{box(x,5.2,zw+.04,i==1?2.2:1.6,.08,.05,basic(c));box(x,5.8,zw+.04,.08,.5,.05,basic(c))});
const glow=new G.Mesh(new G.PlaneGeometry(18,4),new G.MeshBasicMaterial({map:BLOB,color:neon,transparent:true,opacity:dk?.45:.12,blending:G.AdditiveBlending,depthWrite:false,fog:false}));glow.position.set(0,5.4,zw+.05);add(glow);
// Bureaux : plateau, pieds, écran allumé, clavier, chaise. ax=1 : bureau contre le mur du fond
function desk(x,z,ax){const B=(u,y,v,du,h,dv,c)=>ax?box(x+v,y,z+u,dv,h,du,c):box(x+u,y,z+v,du,h,dv,c),Q=(u,v)=>ax?[x+v,z+u]:[x+u,z+v];
B(0,.72,0,1,.06,1.9,woodC);[[-.45,-.9],[-.45,.9],[.45,-.9],[.45,.9]].forEach(([u,v])=>B(u,0,v*.95,.05,.72,.05,frame));
B(-.3,.78,0,.05,.5,.85,basic(dark));B(-.28,.78,0,.12,.06,.2,dark);B(.1,.78,0,.25,.02,.5,dark);
const[sx,sz]=Q(-.27,0),s=mesh(new G.PlaneGeometry(.78,.44),basic(dk?hsl(h+190,.8,.6):hsl(h,.5,.8)),sx,1.06,sz);if(!ax)s.rotation.y=Math.PI/2;
const[cx,cz]=Q(.9,0);revolve([[.04,0],[.04,.45]],6,dark,cx,0,cz);revolve([[0,.45],[.3,.45],[.3,.5],[0,.5]],8,hsl(h+200,.3,dk?.2:.4),cx,0,cz);
const[bx,bz]=Q(1.15,0),b=box(bx,.5,bz,ax?.55:.06,.55,ax?.06:.55,hsl(h+200,.3,dk?.2:.4));
blobs([[sx+(ax?0:.35),sz+(ax?.35:0),1.2]],dk?hsl(h+190,.8,.5):rgb(1,1,1),dk?.16:.0);blobs([[x,z,1.6]],0,.22);
if(dk){const pl=new G.PointLight(hsl(h+190,.8,.6),6,0,2);const[lx,lz]=Q(.3,0);pl.position.set(lx,1.3,lz);add(pl)}}
[-3.8,-.6,2.6].forEach(z=>desk(-RX+1.1,z,0));[-6,-2,2,6].forEach(x=>desk(x,-RZ+1.1,1));
// Plante, canapé d'angle, imprimante
const px=RX-1.2,pz=-RZ+1.2,leaf=hsl(118,.3,dk?.24:.38);revolve([[.32,0],[.44,.62],[.4,.64]],8,hsl(h,.2,dk?.5:.7),px,0,pz);
for(let k=0;k<8;k++){const o=mesh(new G.ConeGeometry(.2,1.4,4).translate(0,.7,0),mix(leaf,rgb(0,0,0),rnd()*.25),px,.55,pz);o.rotation.order='YXZ';o.rotation.set(.25+rnd()*.5,k/8*TAU,0)}
const sf=hsl(h+20,.35,dk?.22:.5);box(RX-2.6,0,-2,1.3,.45,3.2,sf);box(RX-1.2,0,-2,.4,.9,3.2,sf);blobs([[RX-2.2,-2,2.2],[px,pz,.9]],0,.25);
lights(dk?rgb(.3,.33,.5):rgb(.75,.76,.8),dk?rgb(.1,.1,.14):rgb(.5,.5,.52),Math.PI,dk?rgb(.2,.22,.35):rgb(.55,.55,.55),Math.PI,[-4,10,6]);
return{bg,grid:hsl(h,.3,dk?.45:.55),gridA:.6,shadowA:dk?.5:.28}};
