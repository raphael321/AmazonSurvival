// onça contra quem está em casa: 0 mordidas através da parede; do lado de fora continua mordendo
import { abre } from './cru.mjs';
const { THREE, World3D, Dinos, Obras, Casa } = await abre("export { World3D } from './world3d.js'; export { Dinos } from './dinos.js'; export { Obras } from './obras.js'; export {Casa} from './casa.js'; import './cavelife.js';");
let semente = 11; Math.random = () => { semente = (semente * 1664525 + 1013904223) >>> 0; return semente / 4294967296; };
const DT=1/60,W=new World3D(new THREE.Scene(),{}),f=W.field,D=new Dinos(new THREE.Scene(),W);
const fogo={x:1e6,y:1e6,z:0,cinza:{geometry:new THREE.BoxGeometry()},base:{geometry:new THREE.BoxGeometry()}};
const O=new Obras(new THREE.Scene(),W,{aviso(){},som(){},relva:{tapete:{apaga(){}}},impactos:{solta(){}},fogo});
O.mostra=()=>{};O.malha=()=>new THREE.Object3D();
const L=[-780.25,856.66,242.23];let hi=L[2];
const c={x:L[0]-72,y:L[1]-72,z:Math.max(hi+19,36),ang:0,r:192,casa:new Casa()};O.casas.push(c);
const poe=(t,x,y,z)=>{const v=t==='fundacao'?[x/3,z/3,0,-1]:c.casa.procura(t,x,y,z,2.4);if(!v)return console.log('sem vaga',t);O.ergue(c,c.casa.poe(t,v,0),true)};
for(const [x,z] of [[0,0],[3,0],[0,3],[3,3]])poe('fundacao',x,0,z);
const paredes=()=>{for(const z of [0,3]){poe('parede',-1.5,1.4,z);poe(z?'parede':'parede_porta',4.5,1.4,z)}for(const X of [0,3]){poe('parede_janela',X,1.4,-1.5);poe('parede',X,1.4,4.5)}poe('porta',4.5,1,0)};
const roda=(nome,px,py,pz)=>{let m=0,dentro=0,preso=0,n=8;for(let k=0;k<n;k++){const P={x:px,y:py,z:pz??f.H(px,py),hp:100};W.streamer.clear();for(let i=0;i<400;i++){W.streamer.update(px,py);if(!W.streamer.stats.queue)break}
D.todos=[];let A=k*0.785,d=D.spawn('onca',px+Math.cos(A)*420,py+Math.sin(A)*420);for(let j=0;j<24&&!d.okGround(W,d.x,d.y);j++){A+=.26;d.x=px+Math.cos(A)*420;d.y=py+Math.sin(A)*420}d.home=[d.x,d.y];let parado=0;
for(let i=0;i<60*30;i++){if(i%30===0)W.streamer.update(P.x,P.y);d.bodyR=20;d.pelvis=null;d.chest=[d.x+Math.cos(d.a)*21,d.y+Math.sin(d.a)*21,0];d.mouth=d.chest;const o=[d.x,d.y];d.update(DT,W,P);D.separate(DT);if(d.bit){d.bit=false;m++}if(W.ocupado(d.x,d.y,0))dentro+=DT;parado=Math.hypot(d.x-o[0],d.y-o[1])<.05&&d.state!=='idle'?parado+DT:0;preso=Math.max(preso,parado)}}
console.log(nome,'mordidas',m,'· segundos dentro da casa',dentro.toFixed(1),'· maior parada sem descanso',preso.toFixed(1),'s')};
paredes();
roda('dentro, junto da parede',c.x-1.1*48,c.y+48,c.z);
roda('dentro, no meio',c.x+72,c.y+72,c.z);
roda('fora, encostado na parede',c.x-1.5*48-30,c.y+48);
