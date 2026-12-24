// Usage: node scripts/soon-photo.mjs <preview folder> <image folder> 47.6 33.1
// Misty mountains of the "coming soon" band: an eroded height field, drawn front to back, with fog.
import sharp from 'sharp';
const W=2000,H=760,D=process.argv[2];
const hash=(x,y)=>{let h=Math.imul(x,374761393)^Math.imul(y,668265263);h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967295};
const N=[0,0,0];
const noised=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*f*(f*(f*6-15)+10),v=g*g*g*(g*(g*6-15)+10),du=30*f*f*(f*(f-2)+1),dv=30*g*g*(g*(g-2)+1);
 const a=hash(i,j),b=hash(i+1,j),c=hash(i,j+1),d=hash(i+1,j+1),k1=b-a,k2=c-a,k4=a-b-c+d;N[0]=a+k1*u+k2*v+k4*u*v;N[1]=du*(k1+k4*v);N[2]=dv*(k2+k4*u)};
const terrain=(x,y,o)=>{let a=0,b=1,dx=0,dy=0;for(let i=0;i<o;i++){noised(x,y);dx+=N[1];dy+=N[2];a+=b*N[0]/(1+dx*dx+dy*dy);b*=.5;const t=1.6*x-1.2*y;y=1.2*x+1.6*y;x=t}return a};
const fbm=(x,y,o)=>{let a=0,b=.5;for(let i=0;i<o;i++){noised(x,y);a+=b*N[0];b*=.5;const t=1.6*x-1.2*y;y=1.2*x+1.6*y;x=t}return a};
const bump=(x,z,cx,cz,r,h)=>h*Math.exp(-((x-cx)**2+(z-cz)**2)/(r*r));
const OX=Number(process.argv[4]??3.7),OZ=Number(process.argv[5]??8.2);
const height=(x,z,o)=>terrain(x*.62+OX,z*.62+OZ,o)*1.35+bump(x,z,1.75,6.2,1.25,2.15)+bump(x,z,3.7,6.6,.9,1.0)+bump(x,z,-2.6,9.5,1.8,.9)-.95;
const cam=1.0,foc=1.45,hor=H*.60;
const img=new Float64Array(W*H);
for(let y=0;y<H;y++)for(let x=0;x<W;x++)img[y*W+x]=232-7*y/H+(fbm(x/420,y/210+4,5)-.48)*34;
for(let x=0;x<W;x++){const sx=(x-W/2)/(W/2)*(W/H)*.5*1.35/foc;let floor=H;
 for(let z=2.2;z<16;z*=1.0016){const wx=sx*z,h=height(wx,z,11);const py=Math.floor(hor-(h-cam)/z*H*foc*.74);if(py>=floor)continue;
  const e=.006*z*.5,hx=height(wx+e,z,11)-h,hz=height(wx,z+e,11)-h;let nx=-hx/e,ny=1,nz=-hz/e;const l=Math.hypot(nx,ny,nz);nx/=l;ny/=l;nz/=l;
  const dif=Math.max(0,nx*-.62+ny*.52-nz*.58),amb=.5+.5*ny,snow=Math.max(0,Math.min(1,(ny-.62)*3.2))*.35;let c=58+dif*92+amb*42+snow*70;
  const low=Math.max(0,(1.25-h)/1.25),mist=fbm(wx*.9+z*.25,h*1.6+z*.35,5);
  let f=1-Math.exp(-z*.085)+low*.62+Math.max(0,mist-.44)*2.1+Math.max(0,(.35-wx)/1.4)*.42;f=Math.max(.2,Math.min(.985,f));
  c=c*(1-f)+(226+(mist-.45)*26)*f;
  for(let y=Math.max(0,py);y<floor;y++)img[y*W+x]=c;floor=Math.max(0,py);if(floor===0)break}}
const out=Buffer.alloc(W*H*3);for(let i=0;i<W*H;i++){const g=(hash(i%W,(i/W|0)+999)-.5)*3,c=img[i]+g,b=v=>Math.max(0,Math.min(255,v));out[i*3]=b(c);out[i*3+1]=b(c-1);out[i*3+2]=b(c+4)}
const pic=sharp(await sharp(out,{raw:{width:W,height:H,channels:3}}).blur(.7).png().toBuffer());
await pic.clone().png().toFile(D+'/mount.png');
if(process.argv[3]&&process.argv[3]!=='-')for(const w of[1000,2000]){await pic.clone().resize({width:w}).avif({quality:50}).toFile(`${process.argv[3]}/soon-${w}.avif`);await pic.clone().resize({width:w}).webp({quality:74}).toFile(`${process.argv[3]}/soon-${w}.webp`)}
