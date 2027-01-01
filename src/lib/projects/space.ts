// @ts-nocheck
// design/Projects.html 의 <script> 를 그대로 옮긴 모듈. 그리는 로직과 숫자는 바꾸지 않았다. 바꾼 것은 아래 감싸기뿐이다.
//  - 전체를 initSpace(root, opts) 로 감싸고 cleanup 함수를 돌려준다 (rAF·이벤트·ResizeObserver·타이머 정리)
//  - 배열 P → opts.projects (src/lib/projects.ts). HTML 문자열에 넣는 값은 esc()로 감쌌다
//  - DOM 조회는 전부 root(.st) 안에서만 한다
//  - EXPLORED 게이지: 공통 푸터에 opts.onExplored(열어 본 수, 전체 수) 로 넘긴다
//  - 시계는 공통 푸터에 있으므로 옮기지 않았다
// @ts-nocheck: 원본 JS를 그대로 두기 위해 이 파일은 타입 검사를 하지 않는다.
import type { Project } from '#lib/projects.ts';

export type SpaceOptions = {
	projects: Project[];
	/** 프로젝트를 열 때마다: 지금까지 열어 본 수, 전체 수 */
	onExplored?: (seen: number, total: number) => void;
};

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function initSpace(root: HTMLElement, { projects, onExplored }: SpaceOptions): () => void {
const P = projects.map((p) => ({ name: p.title, tab: p.tab, type: p.type, status: p.status, stack: p.stack, desc: p.description, url: p.url, src: p.source }));
const ac = new AbortController(), { signal } = ac;

/* 90°마다 같은 묶음을 반복 → 좌우로 끝없이 이어진다. [경도, 위도, 거리, 폭, 고유 기울기] */
const SPOT=[[-24,12.5,8.3,2.45,.42],[24,-12.5,8,2.45,-.4],[-8,-13.5,8.8,2.1,.28],[8,13.5,8.8,2.2,-.32],[-38,-12,8.4,2.3,.38],[38,12,8.4,2.3,-.42]];
const FONT={T:`######..######...#####.......##.#######...####...######..#####..
##...##.##...##.##...##......##.##.......##..##....##...##...##.
##...##.##...##.##...##......##.##......##.........##...##......
##...##.##..###.##...##......##.######..##.........##....#####..
######..#####...##...##......##.##......##.........##........##.
##......##.###..##...##.##...##.##.......##..##....##...##...##.
##......##..###..#####...#####..#######...####.....##....#####..`.split('\n'),
N:`..###......##....#####...######....###..######....####..#######..####....#####..
.#..##....###...##...##.....##....####..##.......##.....##...##.##...#..##...##.
##...##....##.......###....##....##.##..######..##..........##..###..#..##...##.
##...##....##.....####....####..##..##.......##.######.....##....####....######.
##...##....##....####........##.#######......##.##...##...##....#..####......##.
.##..#.....##...###.....##...##.....##..##...##.##...##...##....#....##.....##..
..###....######.#######..#####......##...#####...#####....##.....#####...####...`.split('\n')};
const runs=(rows,a,b)=>{const o=[];rows.forEach((r,y)=>{for(let x=a;x<b;x++)if(r[x]==='#'){let e=x;while(e<b&&r[e]==='#')e++;o.push([x-a,y,e-a]);x=e}});return o};
const DIG=[...Array(10)].map((_,d)=>runs(FONT.N,d*8,d*8+8));

const $=q=>root.querySelector(q),st=root,lo=$('#lo'),hi=$('#hi'),sky=$('#sky'),ico=$('#ico'),K=sky.getContext('2d'),I=ico.getContext('2d'),L=lo.getContext('2d'),H=hi.getContext('2d');
const still=matchMedia('(prefers-reduced-motion:reduce)').matches,touch=matchMedia('(pointer:coarse)').matches;
const clamp=(x,a,b)=>x<a?a:x>b?b:x,mix=(a,b,t)=>a+(b-a)*t,ease=x=>1-(1-clamp(x,0,1))**4,rnd=k=>{const x=Math.sin(k*127.1+11.7)*43758.5453;return x-Math.floor(x)},RAD=Math.PI/180;
const rgb=h=>{const n=parseInt(h.slice(1),16);return(255<<24|(n&255)<<16|(n>>8&255)<<8|n>>16)>>>0};
const C={bg:rgb('#0a1206'),lcd:rgb('#8dc300'),hi:rgb('#d6ff5c'),mid:rgb('#6f9a00'),dim:rgb('#4f7000'),line:rgb('#4a6a00'),deep:rgb('#22330a'),t1:rgb('#b4e23c'),dot:rgb('#3a5509')};
const TINT=[C.lcd,C.t1,C.mid];

/* ───── 2. 저해상도 도트 래스터라이저: 선에 계단이 남아 도트처럼 보인다 ───── */
let W,Hh,S,w,h,img,buf,dpr,imS,bufS,bufF;
const size=()=>{W=st.clientWidth;Hh=st.clientHeight;S=W<760?2:3;w=Math.ceil(W/S);h=Math.ceil(Hh/S);for(const c of[lo,sky]){c.width=w;c.height=h;c.style.width=w*S+'px';c.style.height=h*S+'px'}img=L.createImageData(w,h);bufF=new Uint32Array(img.data.buffer);imS=K.createImageData(w,h);buf=bufS=new Uint32Array(imS.data.buffer);dpr=Math.min(devicePixelRatio||1,2);for(const c of[hi,ico]){c.width=W*dpr;c.height=Hh*dpr}};
const BAY=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
const dot=(x,y,c)=>{x|=0;y|=0;if(x>=0&&y>=0&&x<w&&y<h)buf[y*w+x]=c};
const line=(a,b,c,t=1)=>{let x=Math.round(a[0]),y=Math.round(a[1]);const X=Math.round(b[0]),Y=Math.round(b[1]);if(Math.abs(X-x)+Math.abs(Y-y)>4*(w+h))return;const dx=Math.abs(X-x),dy=-Math.abs(Y-y),sx=x<X?1:-1,sy=y<Y?1:-1;let e=dx+dy;for(;;){dot(x,y,c);if(t>1){dot(x+1,y,c);dot(x,y+1,c);dot(x+1,y+1,c)}if(x===X&&y===Y)break;const f=2*e;if(f>=dy){e+=dy;x+=sx}if(f<=dx){e+=dx;y+=sy}}};
const fill=(p,c0,c1,lv=0)=>{let a=1e9,b=-1e9;for(const q of p){a=Math.min(a,q[1]);b=Math.max(b,q[1])}a=Math.max(0,Math.ceil(a-.5));b=Math.min(h-1,Math.floor(b-.5));
 for(let y=a;y<=b;y++){const xs=[],Y=y+.5;for(let i=0,n=p.length;i<n;i++){const u=p[i],v=p[(i+1)%n];if((u[1]<=Y)!==(v[1]<=Y))xs.push(u[0]+(Y-u[1])/(v[1]-u[1])*(v[0]-u[0]))}xs.sort((m,n)=>m-n);
  for(let i=0;i+1<xs.length;i+=2){const e=Math.min(w-1,Math.floor(xs[i+1]-.5));for(let x=Math.max(0,Math.ceil(xs[i]-.5));x<=e;x++)buf[y*w+x]=BAY[(y&3)*4+(x&3)]<lv?c1:c0}}};
const mixC=(a,b,t)=>{let o=255<<24;for(const s of[0,8,16])o|=Math.round(mix(a>>s&255,b>>s&255,t))<<s;return o>>>0};
const loop=(p,c,t)=>{for(let i=0;i<p.length;i++)line(p[i],p[(i+1)%p.length],c,t)};

/* ───── 3. 카메라 ───── */
const cam={y:0,p:0,x:0,u:0,f:1,z:1},base={y:0,p:0},off={y:0,p:0},co={y:0,p:0},ZL=[.62,1,1.85];let zl=1,cy,sy,cp,sp;
const toCam=(x,y,z)=>{x-=cam.x*cy;z+=cam.x*sy;y-=cam.u;const a=x*cy-z*sy,b=x*sy+z*cy;return[a,y*cp+b*sp,-y*sp+b*cp]};
const pr=v=>{const k=cam.f/Math.max(.05,-v[2]);return[w/2+v[0]*k,h/2-v[1]*k]};
const dirv=(lon,lat)=>[Math.sin(lon)*Math.cos(lat),Math.sin(lat),-Math.cos(lon)*Math.cos(lat)];

/* ───── 4. 우주: 블로그 도트 그리드를 구면으로 + 별 + 행성 + 파편 ───── */
const GRID=[];for(let la=-72;la<=72;la+=3){const n=Math.round(120*Math.cos(la*RAD));for(let i=0;i<n;i++)GRID.push(dirv(i/n*2*Math.PI,la*RAD))}
const STAR=[...Array(620)].map((_,i)=>{const la=Math.asin(rnd(i)*1.9-.95),d=dirv(rnd(i+900)*6.2832,la),r=i%3?i%3===1?30:16:9;return{d:d.map(v=>v*r),b:rnd(i+77),s:rnd(i+41)>.93,l:i%3,q:null}});
const PLAN=[{lon:-.5,lat:.42,r:.15,ring:1,k:1},{lon:.98,lat:-.36,r:.24,ring:0,k:2},{lon:2.6,lat:.3,r:.2,ring:1,k:3},{lon:-2.3,lat:-.3,r:.13,ring:0,k:4}];
/* 추억의 도트 아이콘. #=선 o=도트 채움 -=안쪽 .=투명. 이름2가 있으면 두 장면을 번갈아 보여 준다 */
const FW=1,FH=.7,FD=.17,CH=.07,TAB=[.03,.35,.67];
/* 자리는 24곳(90°마다 6곳). 프로젝트를 차례로 채우고 모자라면 처음부터 반복한다 → 1~24개까지 그대로 동작 */
const F=[];for(let rep=0;rep<4;rep++)SPOT.forEach((s,i)=>F.push({i:(rep*6+i)%P.length,lon:(s[0]+rep*90)*RAD,lat:s[1]*RAD,r:s[2],s:s[3]/2,t:s[4],ph:rnd(i+rep*9)*6,hov:0,sel:0,dk:0,dl:.5+rnd(i*3+rep)*.7,tint:TINT[(rep*6+i)%P.length%3],tab:TAB[(rep*6+i)%P.length%3]}));
const ICON={trash:'......####....../.....#----#...../.##############./.#oooooooooooo#./.##############./..#----------#../..#-#--##--#-#../..#-#--##--#-#../..#-#--##--#-#../..#-#--##--#-#../..#-#--##--#-#../..#-#--##--#-#../..#-#--##--#-#../..#----------#../...##########.../................',
trash2:'.........####.../.......##---##../....####oooo##../.####oooo####.../.##o#####......./..####........../..############../..#----------#../..#-#--##--#-#../..#-#--##--#-#../..#-#--##--#-#../..#-#--##--#-#../..#-#--##--#-#../..#----------#../...##########.../................',
floppy:'###############./#oo#--------#oo#/#oo#-----##-#oo#/#oo#-----##-#oo#/#oo#-----##-#oo#/#oo##########oo#/#oooooooooooooo#/#oooooooooooooo#/#oo##########oo#/#oo#--------#oo#/#oo#-######-#oo#/#oo#--------#oo#/#oo#-######-#oo#/#oo#--------#oo#/#oo#--------#oo#/################',
crt:'.##############./.#------------#./.#-##########-#./.#-#oooooooo#-#./.#-#o##ooooo#-#./.#-#oo##oooo#-#./.#-#o##ooooo#-#./.#-#oooooooo#-#./.#-##########-#./.#---------##-#./.##############./.....#----#...../.##############./#-#-#-#-#-#-#--#/#--------------#/################',
hourglass:'.##############./.#------------#./.##############./..#----------#../..#-oooooooo-#../...#-oooooo-#.../....#-oooo-#..../.....#-oo-#...../.....#-oo-#...../....#--oo--#..../...#---oo---#.../..#---oooo---#../..#-oooooooo-#../.##############./.#------------#./.##############.',
mail:'................/................/################/##------------##/#-#----------#-#/#--#--------#--#/#---#------#---#/#----#----#----#/#---#-####-#---#/#--#--------#--#/#-#----------#-#/##------------##/################/................/................/................',
pointer:'.##............./.#-#............/.#--#.........../.#---#........../.#----#........./.#-----#......../.#------#......./.#-------#....../.#--------#...../.#---------#..../.#-----#####..../.#--#--#......../.#-#.#--#......./.##..#--#......./......#--#....../.......##.......',
cd:'.....######...../...##oo----##.../..#ooo-------#../.#oooo--------#./.#-ooo--------#./#---oo###------#/#----#---#-----#/#----#-.-#-----#/#----#---#-----#/#-----###oo----#/.#-------ooo--#./.#-------oooo-#./..#------ooo-#../...##----oo##.../.....######...../................',
cassette:'................/.##############./#--------------#/#-############-#/#-#oooooooooo#-#/#-############-#/#--------------#/#--###----###--#/#-#---####---#-#/#-#-#-#oo#-#-#-#/#-#---####---#-#/#--###----###--#/#---########---#/#--#-#----#-#--#/.##############./................',
gamepad:'.......##......./.......#......../.......##......./........#......./..############../.#------------#./#---##------##-#/#---##------##-#/#-######-##----#/#-######-##----#/#---##---------#/#---##--####---#/#------#....#--#/.#----#......##./..####........../................',
lens:'....######....../..##------##..../.#--oo------#.../.#-oo-------#.../#--o---------#../#--o---------#../#------------#../#------------#../.#----------#.../.#----------#.../..##------###.../....######ooo#../..........#ooo#./...........#ooo#/............#oo#/.............##.',
phone:'..##............/..##............/..##############/..#------------#/..#-##########-#/..#-#oooooooo#-#/..#-#o####ooo#-#/..#-#oooooooo#-#/..#-##########-#/..#----####----#/..#-##------##-#/..#-##-####-##-#/..#------------#/..#-##-####-##-#/..#------------#/...############.',
note:'....############/....#oooooooooo#/....############/....##........##/....##........##/....##........##/....##........##/....##........##/....##........##/....##......####/..####.....#ooo#/.#ooo#....#oooo#/#oooo#....#oooo#/#oooo#.....#oo#./.#oo#.......##../..##............',
crt2:'.##############./.#------------#./.#-##########-#./.#-#oooooooo#-#./.#-#o##ooooo#-#./.#-#oo##oooo#-#./.#-#o##o###o#-#./.#-#oooooooo#-#./.#-##########-#./.#---------##-#./.##############./.....#----#...../.##############./#-#-#-#-#-#-#--#/#--------------#/################',
hourglass2:'.##############./.#------------#./.##############./..#----------#../..#----------#../...#-oooooo-#.../....#-oooo-#..../.....#-oo-#...../.....#-oo-#...../....#--oo--#..../...#---oo---#.../..#--oooooo--#../..#-oooooooo-#../.##############./.#------------#./.##############.'};
/* 32칸 스프라이트로 미리 그려 두고 기울여 붙인다(작아도 도트가 또렷하다). o는 바둑판 무늬 */
const spr=(t,sil)=>{const c=document.createElement('canvas');c.width=c.height=32;const g=c.getContext('2d');t.split('/').forEach((r,y)=>[...r].forEach((k,x)=>{if(k==='.')return;g.fillStyle=sil?'#22330a':k==='#'?'#6f9a00':'#0a1206';g.fillRect(x*2,y*2,2,2);if(!sil&&k==='o'){g.fillStyle='#4f7000';g.fillRect(x*2,y*2,1,1);g.fillRect(x*2+1,y*2+1,1,1)}}));return c};
const KIND=['floppy','trash','crt','cassette','hourglass','mail','gamepad','cd','phone','pointer','note','lens'].map(k=>[k,ICON[k+2]?k+2:k].map(n=>[spr(ICON[n]),spr(ICON[n],1)]));
/* 자리: [경도, 위도, 종류, 거리, 크기, 밝기]. 폴더와 태양을 피하되 간격은 일부러 고르지 않게 */
const BITS=[[4.1,-10.2,0,10.7,0.42,0.97],[-24.4,-6.2,1,12.6,0.45,0.87],[-107.8,-2.7,4,16.8,0.51,0.66],[-114.1,-21.3,11,13,0.43,0.85],[18.9,12.3,2,10.2,0.44,0.99],[133.1,26.2,9,14.2,0.47,0.79],[-167.9,-21.6,6,16.4,0.51,0.68],[-133.6,-23.8,3,15.4,0.43,0.73],[-164.5,23.8,10,12.7,0.4,0.87],[115,5.4,7,15.5,0.44,0.73],[-171.7,2.2,5,10.8,0.38,0.96],[-33.6,-1,8,14.7,0.53,0.76],[-81.3,23.2,7,12.2,0.44,0.89],[88.5,-26.8,4,11.4,0.43,0.93],[-66.8,15.3,9,13,0.46,0.85],[128.5,-17.4,8,14.6,0.49,0.77],[173.3,23,0,15.2,0.48,0.74],[155.9,-7,1,12.6,0.5,0.87],[-43,21.6,5,12.8,0.49,0.86],[-11.9,-23.8,6,16.3,0.52,0.68],[-6.3,7,10,12.8,0.48,0.86],[-99.8,16.3,2,12.2,0.41,0.89],[-26.2,-24.7,3,17,0.47,0.65],[-80.9,-17.3,11,13.7,0.46,0.82]].map((b,i)=>({k:b[2],lon:b[0]*RAD,lat:b[1]*RAD,r:b[3],s:b[4],al:b[5],a:rnd(i+83)*6,v:.4+rnd(i+94)*.4,dk:0}));
const drawB=(b,T,any)=>{const t=still?0:T,lat=b.lat*(W<760?1.3:1),d=dirv(b.lon,lat),yw=Math.sin(t*b.v+b.a)*.5,rl=Math.sin(t*b.v*.7+b.a*2)*.2+(b.a-3)*.05,bob=Math.sin(t*.8+b.a)*.1,c=Math.cos(yw),e=Math.sin(yw),cr=Math.cos(rl),sr=Math.sin(rl);
 const R=[Math.cos(b.lon),0,Math.sin(b.lon)],U=[-Math.sin(b.lon)*Math.sin(lat),Math.cos(lat),Math.cos(b.lon)*Math.sin(lat)],m=toCam(d[0]*b.r,d[1]*b.r,d[2]*b.r);if(m[2]>-2)return;const p=pr(m),Q=b.s*cam.f/-m[2]*1.6;if(p[0]<-Q||p[0]>w+Q||p[1]<-Q||p[1]>h+Q)return;
 const v=(gx,gy,gz)=>{const u=b.s/8,x0=(gx-8)*u,y0=(8-gy)*u,x1=x0*cr-y0*sr,y=x0*sr+y0*cr+bob,z0=gz*u,x=x1*c+z0*e,z=-x1*e+z0*c,r=b.r-z,q=pr(toCam(d[0]*r+R[0]*x+U[0]*y,d[1]*r+U[1]*y,d[2]*r+R[2]*x+U[2]*y));return[q[0]*S,q[1]*S]};
 /* 제목 뒤에서는 폴더처럼 어두워진다 */
 const A=tq(0,0),Z=tq(63,7),mx=clamp((p[0]*S-A[0])/(Z[0]-A[0]),0,1),ty=mix(tq(0,3.5)[1],tq(63,3.5)[1],mx),hit=tn>=64&&p[0]*S>A[0]-Q*S*.5&&p[0]*S<Z[0]+Q*S*.5&&Math.abs(p[1]*S-ty)<tu*4.4+Q*S*.5;b.dk+=((hit?ta:0)-b.dk)*.13;
 const put=(im,z)=>{const o=v(0,0,z),x=v(16,0,z),y=v(0,16,z);I.setTransform((x[0]-o[0])/32*dpr,(x[1]-o[1])/32*dpr,(y[0]-o[0])/32*dpr,(y[1]-o[1])/32*dpr,o[0]*dpr,o[1]*dpr);I.drawImage(im,0,0)};
 const k=KIND[b.k][(t*1.4+b.a|0)&1];I.imageSmoothingEnabled=false;I.globalAlpha=b.al*(1-b.dk*.65)*(1-any)*(still?1:clamp(T-.6,0,1));put(k[1],-2);put(k[1],-1);put(k[0],0);I.globalAlpha=1};
/* 태양: 하나뿐이라 길잡이가 된다. 쌀알 무늬 표면 + 흑점 + 가장자리 어두워짐 + 바깥으로 흐르는 코로나 */
const NZ=(()=>{const N=256,o=new Float32Array(N*N),g=(n,k)=>{const v=[];for(let i=0;i<n*n;i++)v.push(rnd(i+k*977));return(x,y)=>{x*=n/N;y*=n/N;const a=x|0,b=y|0;let u=x-a,w=y-b;u=u*u*(3-2*u);w=w*w*(3-2*w);const q=(i,j)=>v[(j%n)*n+i%n];return mix(mix(q(a,b),q(a+1,b),u),mix(q(a,b+1),q(a+1,b+1),u),w)}},L=[8,16,32,64].map(g);let a=9,b=-9;for(let y=0;y<N;y++)for(let x=0;x<N;x++){const v=L[0](x,y)*.5+L[1](x,y)*.27+L[2](x,y)*.15+L[3](x,y)*.08;o[y*N+x]=v;a=Math.min(a,v);b=Math.max(b,v)}for(let i=0;i<o.length;i++)o[i]=(o[i]-a)/(b-a);return(x,y)=>o[((y|0)&255)<<8|((x|0)&255)]})();
const RAMP=[C.bg,C.dot,C.dim,C.mid,C.lcd,C.t1];
const SUN={lon:.4,lat:.44,r:.155};let sv=[0,0,-1];
const sun=T=>{const v=toCam(...dirv(W<760?.03:SUN.lon,W<760?.45:SUN.lat).map(x=>x*40)),n=Math.hypot(...v);sv=v.map(x=>x/n);if(v[2]>-2)return;const[X,Y]=pr(v),R=focal()/S*SUN.r*(W<760?.78:1)*Math.pow(cam.f/(focal()/S),.7),G=3.1,t=still?0:T;if(X<-R*G||X>w+R*G||Y<-R*G||Y>h+R*G)return;
 for(let y=Math.max(0,Math.ceil(Y-R*G));y<Math.min(h,Y+R*G);y++)for(let x=Math.max(0,Math.ceil(X-R*G));x<Math.min(w,X+R*G);x++){const a=(x+.5-X)/R,b=(y+.5-Y)/R,q2=a*a+b*b;if(q2>G*G)continue;const q=Math.sqrt(q2),B=(BAY[(y&3)*4+(x&3)]+.5)/16;let l;
  if(q<=1){const z=Math.sqrt(1-q2),lo=Math.atan2(a,z)*62,la=Math.asin(clamp(b,-1,1))*62,big=NZ(lo+t*1.6+400,la+300),fine=NZ(lo*2.6+t*3+big*26+500,la*2.6-t*1.2+500),sp=clamp((.27-NZ(lo*.8+t*1.3+290,la*1.1+340))*9,0,1)*clamp(z*2,0,1);
   l=1.55+2.85*Math.pow(z,.6)+(fine-.5)*1.9+(big-.5)*.9-sp*2.6}
  else{const an=(Math.atan2(b,a)/Math.PI+1)*128,d=q-1,s1=NZ(an+Math.sin(t*.13)*5,d*26-t*3.2+600),s2=NZ(an*3,d*12-t*2+900),st=.35+.95*s1*s1+.35*s2,fl=clamp((s1-.62)*4,0,1)*clamp(1-d*5,0,1);
   l=(1.75*Math.exp(-d*6)+1.5*Math.exp(-d*1.55)*st)*clamp((G-q)*1.1,0,1)+fl*1.1;if(l<.06)continue}
  l=clamp(l,0,4.99);const i=l|0;buf[y*w+x]=RAMP[l-i>B?i+1:i]}};
const planet=(o,T)=>{const v=toCam(...dirv(o.lon,o.lat).map(x=>x*40));if(v[2]>-2)return;const[X,Y]=pr(v),R=cam.f*o.r;if(X<-R*2||X>w+R*2||Y<-R*2||Y>h+R*2)return;
 const nv=Math.hypot(...v);let lx=sv[0]-v[0]/nv,ly=sv[1]-v[1]/nv,lz=sv[2]-v[2]/nv+.45;const ln=Math.hypot(lx,ly,lz);lx/=ln;ly/=ln;lz/=ln;const ring=half=>{for(const q of[1.45,1.6,1.9])for(let i=0,n=R*7;i<n;i++){const a=i/n*Math.PI+(half?0:Math.PI),x=Math.cos(a)*R*q,y=Math.sin(a)*R*q*.27;dot(X+x*.95-y*.3,Y+y*.95+x*.3,q===1.6?C.mid:C.dim)}};
 if(o.ring)ring(0);
 for(let y=Math.max(0,Math.ceil(Y-R));y<Math.min(h,Y+R);y++)for(let x=Math.max(0,Math.ceil(X-R));x<Math.min(w,X+R);x++){const a=(x-X)/R,b=(y-Y)/R,q=a*a+b*b;if(q>1)continue;const z=Math.sqrt(1-q);let l=clamp(a*lx-b*ly+z*lz,0,1);const u=Math.asin(clamp(a*.9-b*.3,-1,1))+T*.06*o.k,g=b*.95+a*.3;l*=.62+.38*(o.k%2?Math.sin(g*13+Math.sin(u*3)*.7)>0:Math.sin(u*5+Math.sin(g*7)*1.6)*Math.sin(g*6+u)>-.1);buf[y*w+x]=q>1-3.2/R&&l>.1?C.dim:l*13>BAY[(y&3)*4+(x&3)]+.6?C.dim:C.bg}
 if(o.ring)ring(1)};

/* ───── 5. 폴더 모델: 뒷판(탭)·속지·옆면·앞판. 앞판은 아래 모서리를 축으로 열린다 ───── */
const model=(f,op)=>{const T0=-FW+2*FW*f.tab*.92,T1=T0+.62,z=-FD;
 const back=[[-FW,-FH,z],[-FW,FH,z],[T0,FH,z],[T0+.08,FH+.2,z],[T1-.08,FH+.2,z],[T1,FH,z],[FW-CH,FH,z],[FW,FH-CH,z],[FW,-FH,z]];
 const a=op*.6,ca=Math.cos(a),sa=Math.sin(a),fr=(x,y,e=0)=>{const v=y+FH;return[x,-FH+v*ca-e*sa,FD+v*sa+e*ca]},ft=FH-.14;
 return{back,fr,front:[fr(-FW,-FH),fr(-FW,ft-CH),fr(-FW+CH,ft),fr(FW-CH,ft),fr(FW,ft-CH),fr(FW,-FH)],
 sheets:[0,1].map(k=>{const u=op*(.42-k*.14),x=.86-k*.04,zz=-FD+.09+k*.1;return[[-x,-FH+.05,zz],[-x,FH-.1+u,zz],[x,FH-.1+u,zz],[x,-FH+.05,zz]]})}};
const place=(f,T)=>{const i=still?1:ease((T-f.dl)/1.3),la=f.lat*(W<760?1.3:1),d=dirv(f.lon,la),r=(f.r-f.hov*.9)*(.3+.7*i),bob=still?0:Math.sin(T*.7+f.ph)*.12,yw=(f.t+(still?0:Math.sin(T*.45+f.ph)*.16))*(1-f.hov*.6),pt=still?.1:.12+Math.sin(T*.38+f.ph*2)*.08;
 const R=[Math.cos(f.lon),0,Math.sin(f.lon)],U=[-Math.sin(f.lon)*Math.sin(la),Math.cos(la),Math.cos(f.lon)*Math.sin(la)],a=Math.cos(yw),b=Math.sin(yw),c=Math.cos(pt),e=Math.sin(pt),s=f.s*i;
 /* 선택되면 카메라 앞 자리로 꼭짓점째 이동(모핑) */
 const mob=W<760,low=mob&&innerHeight<=760,mid=W<1100,D=6,k=D/cam.f,tx=(mob?0:mid?-.225*w:-.205*w)*k,ty=(mob?(low?.29:.25)*h:-.02*h)*k,ts=(mob?Math.min(.235*w,(low?.115:.17)*h):Math.min((mid?.105:.138)*w,.3*h))*k,ya=.5+(still?0:Math.sin(T*.8)*.13),sa=Math.sin(ya),cc=Math.cos(ya),E=f.sel<.5?4*f.sel**3:1-(2-2*f.sel)**3/2;
 return v=>{let x=v[0]*a+v[2]*b,z=-v[0]*b+v[2]*a,y=v[1]*c-z*e;z=v[1]*e+z*c;x*=s;y=y*s+bob;z*=s;const q=toCam(d[0]*(r-z)+R[0]*x+U[0]*y,d[1]*(r-z)+U[1]*y,d[2]*(r-z)+R[2]*x+U[2]*y);if(!E)return q;
  let X=v[0]*cc+v[2]*sa,Z=-v[0]*sa+v[2]*cc,Y=v[1]*.97-Z*.24;Z=v[1]*.24+Z*.97;return[mix(q[0],X*ts+tx,E),mix(q[1],Y*ts+ty,E),mix(q[2],Z*ts-D,E)]}};
const drawF=(f,T)=>{const g=f.g,m=model(f,Math.max(f.hov*.32,clamp(f.sel*1.8-.8,0,1))),v=p=>pr(g(p)),z=f.cz,big=f.s*cam.f/z>(S===3?50:62)?2:1,on=f.hov>.5||f.sel>.5,k=f.dk*(1-f.sel),Q=c=>k>.02?mixC(c,C.bg,k*.68):c,col=Q(on?C.hi:f.tint),cd=Q(C.dim),cl=Q(C.line);
 const back=m.back.map(v),front=m.front.map(v),bk=back;
 fill(back,C.bg,cd,5);loop(back,col,big);
 for(const s of m.sheets){const q=s.map(v);fill(q,C.bg,cl,1);loop(q,on?C.t1:cd);for(let i=1;i<4;i++)line(v([s[0][0]+.14,s[1][1]-i*.11,s[0][2]]),v([s[2][0]-(i===3?.8:.2),s[1][1]-i*.11,s[0][2]]),cd)}
 const eye=s=>{const a=v([s*FW,-FH,-FD]),b=v([s*FW,-FH,FD]);return s*(b[0]-a[0])};
 for(const s of[-1,1]){const q=[[s*FW,-FH,-FD],[s*FW,FH-CH-(s<0?0:0),-FD],m.front[s<0?1:4],[s*FW,-FH,FD]].map(v);if(eye(s)<0){fill(q,C.bg,cd,9);loop(q,col,1)}}
 const bt=[[-FW,-FH,-FD],[FW,-FH,-FD],[FW,-FH,FD],[-FW,-FH,FD]].map(v);if(bt[0][1]>bt[3][1]){fill(bt,C.bg,cd,9);loop(bt,col,1)}
 fill(front,on?C.lcd:C.bg,on?C.hi:cl,on?3:3);loop(front,col,big);
 /* 앞판의 번호 */
 const n=[(f.i+1)/10|0,(f.i+1)%10],u=.075;if(f.s*cam.f/z>20)n.forEach((d,k)=>{for(const[a,y,b]of DIG[d]){const X=-FW+.16+k*8*u,Y=FH-.32;fill([[X+a*u,Y-y*u],[X+b*u,Y-y*u],[X+b*u,Y-y*u-u],[X+a*u,Y-y*u-u]].map(c=>v(m.fr(c[0],c[1]))),on?C.bg:col)}});
 f.hit=back.concat(front);f.v=v;f.m=m;f.big=big};

/* ───── 6. 고해상도 겹: 기울어진 이름표 + 입체 제목 ───── */
const label=f=>{if(f.sel>.02)return;const v=f.v,y=-FH-.06,p=q=>v(q).map(n=>n*S),a=p([-FW,y,FD]),b=p([FW,y,FD]),c=p([-FW,y-.3,FD]),lw=Math.hypot(b[0]-a[0],b[1]-a[1]);if(lw<44)return;
 const o=P[f.i],q=zl===0?o.tab:o.name,hh=28,k=lw/2/FW/100,ux=(b[0]-a[0])/200,uy=(b[1]-a[1])/200,vx=(c[0]-a[0])/30,vy=(c[1]-a[1])/30,on=f.hov>.5;
 H.setTransform(ux*dpr,uy*dpr,vx*dpr,vy*dpr,a[0]*dpr,a[1]*dpr);H.fillStyle=on?'#d6ff5c':`rgb(${[[141,10],[195,18],[0,6]].map(c=>Math.round(mix(c[0],c[1],f.dk*.68)))})`;H.fillRect(0,0,200,hh);H.fillStyle='#0a1206';let fs=zl===0?34:27;H.font=fs+'px VT323,monospace';const tw=H.measureText(q).width;if(tw>188){fs*=188/tw;H.font=fs+'px VT323,monospace'}H.textBaseline='middle';H.fillText(q,6,14.5);
 f.lab=[a,b,p([FW,y-.3*(hh/30),FD]),p([-FW,y-.3*(hh/30),FD])].map(q=>[q[0]/S,q[1]/S])};
const TR=runs(FONT.T,0,63);let tv=1;
/* 제목은 두께 없는 평면. 시점을 따라 기울고 휜다 */
let tq,tu,tn,ta;
const poseT=(T,hide)=>{tn=Math.floor((still?1:clamp((T-.35)/1.15,0,1))*8+.001)*8;tv+=((zl===2?0:1)-tv)*.12;ta=clamp(tv*1.3-.15,0,1)*(1-clamp(hide*2.5,0,1));
 const tw=(W<760?.9:.6)*W*mix(.72,1,clamp((cam.z-.62)/.38,0,1)),u=tu=tw/63,ya=-co.y*1.35,pa=co.p*1.2,ca=Math.cos(ya),sa=Math.sin(ya),cb=Math.cos(pa),sb=Math.sin(pa),D=tw*1.15,cx=W/2-co.y*W*.09,cyy=Hh/2+co.p*Hh*.2;
 tq=(gx,gy)=>{const x=(gx-31.5)*u,y=(gy-3.5)*u*1.25,z0=x*x/tw*.6,X=x*ca+z0*sa,z=-x*sa+z0*ca,Y=y*cb+z*sb,k=D/(D+y*sb-z*cb);return[cx+X*k,cyy+Y*k]}};
const cells=(g,dx,dy,cb)=>{for(const[a,y,b]of TR){if(a>=tn)continue;if(ta<1&&rnd(a*7+y*31)>ta)continue;const N=Math.max(1,Math.ceil((b-a)/3)),A=[],B=[];for(let i=0;i<=N;i++){const x=a-g+dx+(b-a+2*g)*i/N;A.push(tq(x,y-g+dy));B.unshift(tq(x,y+1.04+g+dy))}cb(A.concat(B))}};
/* 제목이 덮는 폴더일수록 어둡게: 겹친 넓이로 0~1 */
let tk=0;const under=(f,top)=>{if(!top&&f===hov||ta<.05||tn<64||f.sel>0||!f.hit)return 0;const a=tq(0,0),b=tq(63,0),c=tq(0,7),d=tq(63,7);let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const p of f.hit){x0=Math.min(x0,p[0]*S);x1=Math.max(x1,p[0]*S);y0=Math.min(y0,p[1]*S);y1=Math.max(y1,p[1]*S)}y1+=(y1-y0)*.18;
 const ox=Math.min(x1,Math.max(b[0],d[0]))-Math.max(x0,Math.min(a[0],c[0])),mx=clamp(((x0+x1)/2-a[0])/(b[0]-a[0]),0,1),oy=Math.min(y1,mix(c[1],d[1],mx))-Math.max(y0,mix(a[1],b[1],mx));return ox>0&&oy>0?clamp(ox/(x1-x0)*3,0,1)*clamp(oy/(tu*3),0,1)*ta:0};
const title=()=>{if(ta<=.02)return;H.setTransform(dpr,0,0,dpr,0,0);
 const face=g=>{H.beginPath();cells(g,0,0,A=>{A.forEach((p,i)=>i?H.lineTo(p[0],p[1]):H.moveTo(p[0],p[1]));H.closePath()});H.fill()};
 H.fillStyle=`rgb(${[[214,95],[255,134],[92,0]].map(c=>Math.round(mix(c[0],c[1],tk)))})`;face(0);
 if(tn<64){H.beginPath();[tq(tn,0),tq(tn+7,0),tq(tn+7,7),tq(tn,7)].forEach((p,i)=>i?H.lineTo(...p):H.moveTo(...p));H.fill()}
 /* 마우스를 올린 폴더는 제목 앞으로: 폴더 모양만큼 제목을 파낸다 */
 if(hov&&hov.on&&hov.v&&hov.hov>.3){const v=hov.v,m=hov.m;H.globalCompositeOperation='destination-out';for(const P of[m.back,m.front,...m.sheets,[m.back[0],m.back[1],m.front[1],m.front[0]],[m.back[8],m.back[7],m.front[4],m.front[5]]]){H.beginPath();P.map(v).forEach((p,i)=>i?H.lineTo(p[0]*S,p[1]*S):H.moveTo(p[0]*S,p[1]*S));H.closePath();H.fill();H.lineWidth=S*1.5;H.lineJoin='round';H.stroke()}H.globalCompositeOperation='source-over'}};

/* ───── 7. 입력 ───── */
let hov=null,sel=null,ptr=null,last=-1e9,mouse=null,acc=0,lock=0,pin=0;const pts=new Map(),seen=new Set();
const now=()=>performance.now(),used=()=>{last=now()};
const ins=(p,x,y)=>{let r=false;for(let i=0,j=p.length-1;i<p.length;j=i++)if((p[i][1]>y)!==(p[j][1]>y)&&x<(p[j][0]-p[i][0])*(y-p[i][1])/(p[j][1]-p[i][1])+p[i][0])r=!r;return r};
const pick=(X,Y)=>{const x=X/S,y=Y/S;let b=null;for(const f of F){if(!f.on)continue;const h=f.hit.reduce((a,p)=>[Math.min(a[0],p[0]),Math.min(a[1],p[1]),Math.max(a[2],p[0]),Math.max(a[3],p[1])],[1e9,1e9,-1e9,-1e9]);if((x>=h[0]&&x<=h[2]&&y>=h[1]&&y<=h[3]||f.lab&&ins(f.lab,x,y))&&(!b||f.cz<b.cz))b=f}return b};
const zoom=(n,X,Y)=>{n=clamp(n,0,2);if(n===zl)return;if(X!=null){const g=focal()/S*1,k=1/ZL[zl]-1/ZL[n];base.y-=(X-W/2)/S/g*k*.8;base.p=clamp(base.p-(Y-Hh/2)/S/g*k*.8,-.7,.7)}zl=n;ui();used()};
const focal=()=>Math.max(.62*W,.9*Hh);
const ui=()=>{const l=$('#lv');[...l.querySelectorAll('i')].forEach((e,i)=>e.className=i<=zl?'on':'');l.lastChild.textContent=zl+1+'X';$('#zo').setAttribute('aria-disabled',zl===0);$('#zi').setAttribute('aria-disabled',zl===2)};
const loc=e=>{const r=st.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]};
lo.addEventListener('pointerdown',e=>{lo.setPointerCapture(e.pointerId);const[x,y]=loc(e);pts.set(e.pointerId,[x,y]);if(pts.size===2){const[a,b]=[...pts.values()];pin=Math.hypot(a[0]-b[0],a[1]-b[1]);ptr=null}else if(pts.size===1)ptr={x,y,m:0};list(false)},{signal});
st.addEventListener('pointermove',e=>{const[x,y]=loc(e);if(e.pointerType==='mouse'){mouse=[x,y,e.target===lo];off.y=-(x/W*2-1)*.42;off.p=-(y/Hh*2-1)*.24;used()}
 if(!pts.has(e.pointerId))return;pts.set(e.pointerId,[x,y]);used();
 if(pts.size===2){const[a,b]=[...pts.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(d>pin*1.28){zoom(zl+1,(a[0]+b[0])/2,(a[1]+b[1])/2);pin=d}else if(d<pin/1.28){zoom(zl-1);pin=d}return}
 if(ptr&&!sel){const k=1/(focal()*ZL[zl]);base.y+=(x-ptr.x)*k*1.25;base.p=clamp(base.p+(y-ptr.y)*k*1.25,-.7,.7);ptr.m+=Math.abs(x-ptr.x)+Math.abs(y-ptr.y);ptr.x=x;ptr.y=y}},{signal});
const up=e=>{pts.delete(e.pointerId);const p=ptr;ptr=null;if(e.type==='pointercancel'||!p||p.m>8)return;if(sel)return open(null);const f=pick(p.x,p.y);if(f)open(f)};
lo.addEventListener('pointerup',up,{signal});lo.addEventListener('pointercancel',up,{signal});
st.addEventListener('pointerleave',()=>{mouse=null;off.y=off.p=0},{signal});
lo.addEventListener('wheel',e=>{e.preventDefault();if(sel)return;const t=now();if(t-(lo.w||0)>220)acc=0;lo.w=t;if(t<lock)return;acc+=(e.deltaMode===1?e.deltaY*33:e.deltaY)*(e.ctrlKey?6:1);if(Math.abs(acc)>70){const[x,y]=loc(e);zoom(zl-Math.sign(acc),x,y);acc=0;lock=t+420}},{passive:false,signal});
addEventListener('keydown',e=>{if(e.key==='Escape'){if(sel)open(null);list(false);return}const k={ArrowLeft:[1,0],ArrowRight:[-1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key];
 if(k&&document.activeElement===lo||k&&document.activeElement===document.body||k&&sel){e.preventDefault();used();if(sel)return k[0]&&step(-k[0]);base.y+=k[0]*.35;base.p=clamp(base.p+k[1]*.2,-.7,.7)}
 else if((e.key==='+'||e.key==='=')&&!e.ctrlKey&&!e.metaKey&&!sel)zoom(zl+1);else if(e.key==='-'&&!e.ctrlKey&&!e.metaKey&&!sel)zoom(zl-1)},{signal});
$('#zi').onclick=()=>zoom(zl+1);$('#zo').onclick=()=>zoom(zl-1);$('#hm').onclick=()=>{base.y=Math.round(base.y/(2*Math.PI))*2*Math.PI;base.p=0;zl=1;ui();list(false)};
const list=o=>{$('#idx').classList.toggle('on',o);$('#ls').setAttribute('aria-expanded',o)};$('#ls').onclick=()=>list(!$('#idx').classList.contains('on'));
$('#idx').innerHTML=P.map((p,i)=>`<button data-i="${i}"><span>${String(i+1).padStart(2,'0')}</span><span>${esc(p.name)}</span><span>${p.status}</span></button>`).join('');
const goto=i=>{let b,m=9;for(const f of F)if(f.i===i){const d=Math.atan2(Math.sin(-f.lon-cam.y),Math.cos(-f.lon-cam.y));if(Math.abs(d)<Math.abs(m)){m=d;b=f}}base.y=cam.y+m;base.p=b.lat;return b};
$('#idx').onclick=e=>{const b=e.target.closest('button');if(b){list(false);open(goto(+b.dataset.i))}};
const step=d=>open(goto((sel.i+d+P.length)%P.length));
let tt;const pn=$('#pn');
const open=f=>{const was=sel;sel=f;st.classList.toggle('opened',!!f);used();if(!f){if(was&&document.activeElement!==document.body)lo.focus({preventScroll:true});return}
 const o=P[f.i];seen.add(f.i);onExplored?.(seen.size,P.length);
 const h2=pn.querySelector('h2');h2.setAttribute('aria-label',o.name);clearInterval(tt);if(still)h2.textContent=o.name;else{let n=0;h2.textContent='';tt=setInterval(()=>{h2.textContent=o.name.slice(0,++n);if(n>=o.name.length)clearInterval(tt)},38)}
 pn.querySelector('.m1').innerHTML=`<span class="s">${o.status}</span><span>${esc(o.type)}</span>`;pn.querySelector('p').textContent=o.desc;
 const s=o.stack.length;pn.querySelector('.lb').style.display=s?'':'none';pn.querySelector('.m2').innerHTML=o.stack.map(x=>`<span>${esc(x)}</span>`).join('');
 pn.querySelector('.go').innerHTML=(o.url?`<a href="${esc(o.url)}">OPEN</a>`:'')+(o.src?`<a href="${esc(o.src)}">SOURCE</a>`:'')};
for(const b of root.querySelectorAll('.nv'))b.onclick=()=>+b.dataset.d?step(+b.dataset.d):open(null);
$('#hint').textContent=touch?'밀어서 회전 · 두 손가락 확대 · 눌러서 열기':'드래그로 회전 · 스크롤로 확대 · 폴더 클릭';

/* ───── 8. 매 프레임 ───── */
size();const ro=new ResizeObserver(size);ro.observe(st);ui();
const t0=now();let pt=t0;cam.f=focal()/S*(still?1:.3);
let raf=0;const frame=t=>{raf=requestAnimationFrame(frame);const dt=Math.min(.05,Math.max(0,t-pt)/1000),T=Math.max(0,t-t0)/1000,D=k=>still?1:1-Math.exp(-dt*k);pt=t;
 let oy=off.y,op=off.p;if(!still&&!mouse&&!ptr&&t-last>1800){oy=Math.sin(T*.4)*.32;op=Math.sin(T*.57+1)*.11}else if(!mouse)oy=op=0;if(sel){oy*=.15;op*=.15}
 co.y+=(oy-co.y)*D(3);co.p+=(op-co.p)*D(3);const py=cam.y,pf=cam.f;
 cam.y+=(base.y+co.y-cam.y)*D(7);cam.p+=(clamp(base.p+co.p,-.9,.9)-cam.p)*D(7);cam.x=-co.y*1.2;cam.u=co.p*1;
 cam.z+=(ZL[zl]-cam.z)*D(6);const tf=focal()/S*cam.z;cam.f+=(tf-cam.f)*D(T<1.6?3:14);
 cy=Math.cos(cam.y);sy=Math.sin(cam.y);cp=Math.cos(cam.p);sp=Math.sin(cam.p);
 buf=bufS;buf.fill(C.bg);
 const lim=Math.cos(Math.min(1.4,Math.atan(Math.hypot(w,h)/2/cam.f)+.1));
 for(const g of GRID){const v=toCam(g[0]*13,g[1]*13,g[2]*13);if(v[2]<-1){const p=pr(v);dot(p[0],p[1],C.dot)}}
 let any=0;for(const f of F)any=Math.max(any,f.sel);poseT(T,any);
 sun(T);for(const o of PLAN)planet(o,T);
 /* 별: 가까운 겹일수록 확대에 크게 반응. 빨리 움직이면 꼬리가 생긴다(워프) */
 const zz=cam.f/(focal()/S);
 for(const s of STAR){const v=toCam(...s.d);if(v[2]>-.5){s.q=null;continue}const f0=cam.f;cam.f=focal()/S*Math.pow(zz,[1.15,.5,.8][s.l]);const p=pr(v);cam.f=f0;const c=s.b>.8?C.hi:s.b>.45?C.lcd:C.mid,tw=still||Math.sin(T*(1+s.b*3)+s.b*40)>-.75;
  if(s.q&&!still){const m=Math.hypot(p[0]-s.q[0],p[1]-s.q[1]);if(m>2.5&&m<w*.4){const e=2.2;line([p[0]-(p[0]-s.q[0])*e,p[1]-(p[1]-s.q[1])*e],p,C.dim)}}
  if(tw){dot(p[0],p[1],c);if(s.s){dot(p[0]-1,p[1],C.mid);dot(p[0]+1,p[1],C.mid);dot(p[0],p[1]-1,C.mid);dot(p[0],p[1]+1,C.mid)}}s.q=p}
 I.setTransform(1,0,0,1,0,0);I.clearRect(0,0,ico.width,ico.height);if(any<.98)for(const b of BITS)drawB(b,T,any);
 buf=bufF;buf.fill(0);

 for(const f of F){f.sel+=((f===sel?1:0)-f.sel)*0+clamp((f===sel?1:0)-f.sel,-dt*1.7,still?1:dt*1.25)*(still?1:1);if(still)f.sel=f===sel?1:0;f.hov+=((f===hov?1:0)-f.hov)*D(10);any=Math.max(any,f.sel);f.g=place(f,T);const c=f.g([0,0,0]);f.cz=-c[2];const q=pr(c),R=f.s*cam.f/f.cz*1.5;f.on=f.sel>0||f.cz>1.5&&q[0]>-R&&q[0]<w+R&&q[1]>-R&&q[1]<h+R;f.lab=null}
 for(const f of F)f.dk+=(under(f)-f.dk)*D(9);tk+=((hov&&hov.on?under(hov,1):0)-tk)*D(9);
 const V=F.filter(f=>f.on).sort((a,b)=>(a.sel>0)-(b.sel>0)||(a===hov)-(b===hov)||b.cz-a.cz);
 let veil=false;for(const f of V){if(f.sel>0&&!veil){veil=true;const lv=any*17;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(BAY[(y&3)*4+(x&3)]<lv){buf[y*w+x]=0;bufS[y*w+x]=C.bg}}drawF(f,T)}
 if(hov&&hov.on&&!sel){const b=hov.hit.reduce((a,p)=>[Math.min(a[0],p[0]),Math.min(a[1],p[1]),Math.max(a[2],p[0]),Math.max(a[3],p[1])],[1e9,1e9,-1e9,-1e9]),g=5+(still?0:(T*3|0)%2),n=7;for(const[x,y,i,j]of[[b[0]-g,b[1]-g,1,1],[b[2]+g,b[1]-g,-1,1],[b[0]-g,b[3]+g,1,-1],[b[2]+g,b[3]+g,-1,-1]]){line([x,y],[x+i*n,y],C.hi);line([x,y],[x,y+j*n],C.hi)}}
 K.putImageData(imS,0,0);L.putImageData(img,0,0);
 H.setTransform(1,0,0,1,0,0);H.clearRect(0,0,hi.width,hi.height);if(any<.25)for(const f of V)if(f!==hov)label(f);title();if(any<.25&&hov&&hov.on)label(hov);
 hov=mouse&&mouse[2]&&!sel&&!(ptr&&ptr.m>8)?pick(mouse[0],mouse[1]):null;lo.className=ptr&&ptr.m>8?'g':hov||sel?'p':''};
raf=requestAnimationFrame(frame);

return () => {
	cancelAnimationFrame(raf);
	ac.abort();
	ro.disconnect();
	clearInterval(tt);
};
}
