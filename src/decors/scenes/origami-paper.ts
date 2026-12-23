// @ts-nocheck — décor 12 « Papier et origami », repris de decors/decor-12-papier-origami.html.
// Seuls changements : en-tête du module et, le cas échéant, adaptation au damier variable (voir « damier »).
import { THREE, add, mesh, lights, basic, mat, hsl, mix, rnd, soup, HW, HD, TAU, RS } from '../kit';
// ===== Proposition 12 : papier découpé et origami — aplats pastel, ombres portées nettes =====
export default (p) => {const dk=p.dk,h=p.h,G=THREE,rgb=(r,g,b)=>new G.Color(r,g,b),bg=hsl(h,.18,dk?.08:.94),sh=hsl(h,.4,dk?.02:.35),
DS={vertexColors:true,side:G.DoubleSide},L=[.6,-1,.5];
// Strates de papier découpé : bords ondulés, tranche plus sombre, ombre portée nette sur la strate inférieure
// damier : strates et origamis écartés de RS
const layers=[[70,-2.4],[48,-1.9],[35,-1.4],[26,-.9],[19,-.45],[13.8,-.04]].map(([r,y])=>[r*RS,y]),tris=[],shd=[];
const edge=(r,k,a)=>r*(1+.09*Math.sin(3*a+k*2)+.05*Math.sin(5*a+k)+.03*Math.sin(9*a+k*3)),pt=(r,k,a,y,dx=0,dz=0)=>{const q=edge(r,k,a);return[q*Math.cos(a)+dx,y,q*Math.sin(a)+dz]};
layers.forEach(([r,y],k)=>{const c=hsl(h+k*24,dk?.3:.42,dk?.12+k*.035:.5+k*.05),cs=mix(c,rgb(0,0,0),.22),N=72;
for(let i=0;i<N;i++){const a=i/N*TAU,b=(i+1)/N*TAU,A=pt(r,k,a,y),B=pt(r,k,b,y);
tris.push([[0,y,0],A,B,c]);const A2=[A[0],y-.5,A[2]],B2=[B[0],y-.5,B[2]];tris.push([A,A2,B2,cs],[A,B2,B,cs]);
if(k>0){const ly=layers[k-1][1];shd.push([[0,ly+.012,0],pt(r,k,a,ly+.012,.7,.6),pt(r,k,b,ly+.012,.7,.6),sh])}}});
soup(tris);
// Origami : listes de triangles transformées (échelle, rotation y, position) + ombre projetée à l'horizontale
const put=(T,x,y,z,s,r)=>T.map(([a,b,c,k])=>[a,b,c].map(([px,py,pz])=>{const X=px*s,Z=pz*s;return[x+X*Math.cos(r)+Z*Math.sin(r),y+py*s,z-X*Math.sin(r)+Z*Math.cos(r)]}).concat([k])),
cast=(T,yg)=>T.map(([a,b,c])=>[a,b,c].map(q=>{const t=(q[1]-yg)/L[1];return[q[0]-L[0]*t,yg+.02,q[2]-L[2]*t]}).concat([sh]));
const c1=hsl(h+200,.5,dk?.45:.62),c2=hsl(h+330,.55,dk?.5:.7),c3=hsl(h+60,.6,dk?.5:.72),w=dk?hsl(h,.1,.6):rgb(1,1,1);
const boat=[[[-1.2,0,0],[1.2,0,0],[1.7,.8,.6],c1],[[-1.2,0,0],[1.7,.8,.6],[-1.7,.8,.6],c1],[[-1.2,0,0],[1.2,0,0],[1.7,.8,-.6],mix(c1,rgb(0,0,0),.12)],[[-1.2,0,0],[1.7,.8,-.6],[-1.7,.8,-.6],mix(c1,rgb(0,0,0),.12)],
[[-1.2,0,0],[-1.7,.8,-.6],[-1.7,.8,.6],mix(c1,rgb(0,0,0),.25)],[[1.2,0,0],[1.7,.8,-.6],[1.7,.8,.6],mix(c1,rgb(0,0,0),.25)],[[-.9,.8,0],[.9,.8,0],[0,2.3,0],w],[[-.9,.8,0],[0,2.3,0],[.4,.8,0],c2]];
const plane=[[[0,0,-1.8],[-1.3,.15,1],[0,-.25,1],c2],[[0,0,-1.8],[1.3,.15,1],[0,-.25,1],mix(c2,rgb(1,1,1),.2)],[[0,0,-1.8],[0,-.25,1],[0,.5,1],c3]];
const pyr=(c,n)=>{const T=[];for(let i=0;i<n;i++){const a=i/n*TAU+.4,b=(i+1)/n*TAU+.4;T.push([[Math.cos(a),0,Math.sin(a)],[Math.cos(b),0,Math.sin(b)],[0,1.5,0],mix(c,rgb(0,0,0),(i%3)*.09)])}return T};
const crane=[[[0,0,-1],[0,0,1],[0,.9,0],c3],[[0,.9,0],[0,0,1],[0,1.6,1.6],mix(c3,rgb(0,0,0),.12)],[[0,.9,0],[0,0,-1],[0,.7,-2],mix(c3,rgb(0,0,0),.1)],[[0,.5,0],[-2,1.2,.2],[0,.3,.8],c3],[[0,.5,0],[2,1.2,.2],[0,.3,.8],mix(c3,rgb(1,1,1),.15)]];
const objs=[[boat,-15,-.45,-6,1.5,.4],[boat,-4,-.9,-23,1.3,2.2],[plane,10,4,-14,1.6,.5],[crane,-18,-.45,7,1.2,-.6],[crane,8,-.9,-22,1,1.5],
[pyr(c2,4),6,-.45,-16,1.3,0],[pyr(c1,4),8.5,-.45,-17,.8,.5],[pyr(c3,3),-22,-.9,9,1.6,.2],[pyr(c1,4),22,-.9,-8,1.8,.3],[pyr(c2,3),24.5,-.9,-6,1,.1],[pyr(c3,4),-11,-.45,12,1,.9]],all=[],sd=[];
objs.forEach(([T,x,y,z,s,r])=>{const P=put(T,x*RS,y,z*RS,s,r);all.push(...P);sd.push(...cast(P,T===plane?-.45:y))});
soup(all);soup(shd.concat(sd),basic(0xffffff,{...DS,transparent:true,opacity:dk?.5:.3,depthWrite:false}));
lights(dk?rgb(.4,.4,.55):rgb(.5,.5,.56),dk?rgb(.2,.2,.3):rgb(.4,.4,.4),Math.PI,dk?rgb(.4,.4,.55):rgb(.7,.65,.55),Math.PI*(dk?1:.6),[-L[0]*10,10,-L[2]*10]);
return{bg,grid:hsl(h,.3,dk?.5:.5),gridA:.6,shadow:sh,shadowA:dk?.5:.28}};
