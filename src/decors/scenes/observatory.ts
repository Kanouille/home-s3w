// @ts-nocheck — décor 4 « Observatoire nocturne », repris de decors/decor-4-observatoire.html.
// Seuls changements : en-tête du module et, le cas échéant, adaptation au damier variable (voir « damier »).
import { THREE, add, mesh, blobs, skyFn, lights, basic, mat, hsl, mix, rnd, revolve, disc, box, soup, stars, body, SPH, TAU, RS } from '../kit';
// ===== Proposition 4 : observatoire nocturne / ciel étoilé =====
export default (p) => {const dk=p.dk,h=p.h,G=THREE,rgb=(r,g,b)=>new G.Color(r,g,b),blk=rgb(0,0,0),R=12.6*RS,// damier : terrasse et lunette écartées de RS

// Clair = crépuscule bleuté ; sombre = pleine nuit
top=dk?hsl(h,.55,.035):hsl(h,.45,.24),hor=dk?hsl(h+10,.45,.15):hsl(h+40,.5,.66),band=dk?hsl(h+35,.55,.3):hsl(h+60,.75,.8),
ground=hsl(h,.25,dk?.045:.16),stone=hsl(h,.14,dk?.16:.3),metal=hsl(h,.1,dk?.55:.78),warm=rgb(1,.78,.5);
skyFn(e=>e<0?mix(hor,ground,.5):e<.1?mix(band,hor,e*10):mix(hor,top,Math.pow((e-.1)/.9,.5)),170);
// Lune + halo doux (additif)
const mo=[-70,85,-100];body(mo,10,rgb(1,1,.92),band,68,dk?.3:.18);
// Étoiles : points sur la voûte, plus une bande « voie lactée » plus dense ; moins visibles au crépuscule
const S1=[],S2=[],star=(d,big,a)=>{const l=Math.hypot(...d),v=d.map(x=>x/l),k=a*(dk?1:.45)*Math.max(0,Math.min(1,v[1]*4));
(big?S2:S1).push([v[0]*150,v[1]*150,v[2]*150,mix(rgb(1,1,1),hsl(h+rnd()*80-40,.6,.8),rnd()*.6).multiplyScalar(k)])};
for(let k=0;k<420;k++)star([rnd()*2-1,rnd()*.95+.05,rnd()*2-1],rnd()<.18,.5+rnd()*.5);
for(let k=0;k<320;k++){const t=rnd()*Math.PI,w=(rnd()-.5)*.25;star([Math.cos(t),Math.sin(t)*.8+w,Math.sin(t)*.6-w],0,.25+rnd()*.35)}
stars(S1,1.6);stars(S2,3);
// Sol + crêtes lointaines en silhouette
disc(0,-.8,0,160,ground,32);
const H=[];for(let i=0;i<64;i++)H.push(3+5*Math.abs(Math.sin(i*.29))+3*Math.abs(Math.sin(i*.83))+rnd()*1.5);H.push(H[0]);
const hl=[],cb=mix(ground,hor,.25),P=(t,y)=>[110*Math.cos(t),y,110*Math.sin(t)];
for(let i=0;i<64;i++){const a=i/64*TAU,b=(i+1)/64*TAU;hl.push([P(a,-1),P(b,-1),P(b,H[i+1]),cb],[P(a,-1),P(b,H[i+1]),P(a,H[i]),cb])}
soup(hl.map(t=>t),basic(0xffffff,{vertexColors:true,side:G.DoubleSide,fog:false}));
// Terrasse octogonale + parapet + cercle gravé
revolve([[R+.4,-.8],[R+.4,-.01],[0,-.01]],8,stone,0,0,0,1,{rot:.3927});
revolve([[R+.4,-.01],[R+.4,.5],[R-.1,.5],[R-.1,-.01]],8,mix(stone,rgb(1,1,1),.08),0,0,0,1,{rot:.3927});
revolve([[R-1.7,0],[R-1.55,0]],64,basic(hsl(h+40,.35,dk?.32:.5)),0,.003,0);
// Lunette astronomique sur trépied, pointée vers la lune
const tx=-3.5*RS,tz=-9.3*RS,rot=(o,x,y)=>{o.rotation.order='YXZ';o.rotation.set(x,y,0)};
[0,1,2].forEach(k=>rot(mesh(new G.CylinderGeometry(.05,.05,1.9,4).translate(0,.95,0),metal,tx,1.7,tz),2.75,k*2.09));
box(tx,1.6,tz,.35,.35,.35,mix(metal,blk,.4));
rot(revolve([[.22,-.8],[.22,2.2],[.3,2.25],[.3,2.6],[0,2.6]],10,metal,tx,1.9,tz),.95,-2.53);
// Petites sphères lumineuses aux angles du parapet + flaques de lumière
for(let k=0;k<8;k+=2){const a=k/8*TAU+.3927,x=(R+.15)*Math.cos(a),z=(R+.15)*Math.sin(a);revolve(SPH,8,basic(mix(warm,rgb(1,1,1),.3)),x,.75,z,.22);blobs([[x*.96,z*.96,2.4]],warm,dk?.2:.1,true)}
lights(dk?rgb(.32,.34,.5):rgb(.5,.5,.65),dk?rgb(.06,.06,.1):rgb(.25,.22,.25),Math.PI,dk?rgb(.25,.28,.42):rgb(.6,.5,.5),Math.PI,mo);
return{bg:top,fog:[hor,15,110],grid:hsl(h,.35,dk?.45:.62),gridA:.55,shadow:blk,shadowA:.45}};
