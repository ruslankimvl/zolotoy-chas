// Форма гор: одна и та же функция и для запекания сетки, и для столкновений в игре.
// solid(v,x,y,s) > 0 — внутри камня. s — вперёд, к солнцу. v: 0..2 — гора с ущельем и щелью, 3 — пик.
(function(R){
const P=new Uint8Array(512);{let s=91;const a=[...Array(256).keys()];for(let i=255;i>0;i--){s=(s*16807)%2147483647;const j=s%(i+1);[a[i],a[j]]=[a[j],a[i]]}for(let i=0;i<512;i++)P[i]=a[i&255]}
const mix=(a,b,t)=>a+(b-a)*t,cl=(v,a,b)=>v<a?a:v>b?b:v,ss=(a,b,v)=>{v=cl((v-a)/(b-a),0,1);return v*v*(3-2*v)};
const g3=(h,x,y,z)=>{h&=15;const u=h<8?x:y,v=h<4?y:h===12||h===14?x:z;return(h&1?-u:u)+(h&2?-v:v)};
function pn(x,y,z){const X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z);x-=X;y-=Y;z-=Z;const u=x*x*x*(x*(x*6-15)+10),v=y*y*y*(y*(y*6-15)+10),w=z*z*z*(z*(z*6-15)+10),A=P[X&255]+(Y&255),B=P[X+1&255]+(Y&255),a=P[A&255]+(Z&255),b=P[A+1&255]+(Z&255),c=P[B&255]+(Z&255),d=P[B+1&255]+(Z&255);
 return mix(mix(mix(g3(P[a&255],x,y,z),g3(P[c&255],x-1,y,z),u),mix(g3(P[b&255],x,y-1,z),g3(P[d&255],x-1,y-1,z),u),v),mix(mix(g3(P[a+1&255],x,y,z-1),g3(P[c+1&255],x-1,y,z-1),u),mix(g3(P[b+1&255],x,y-1,z-1),g3(P[d+1&255],x-1,y-1,z-1),u),v),w)}
const rid=(x,y,z)=>{const r=1-Math.abs(pn(x,y,z))*1.9;return r*r};
const GS=960,GW=[3.7,3.4,3.1,0],BND=[-30,38,-46,0],TOPY=[1e4,150,1e4,0]; // место щели, полуширина, изгиб ущелья, потолок (скальный мост)
const cen=(v,s)=>{const t=cl((s-150)/620,0,1);return BND[v]*Math.sin(t*6.28318)*ss(0,.15,t)*(1-ss(.85,1,t))};
const halfW=(v,s)=>{const g=GW[v];if(s>=GS)return g+ss(GS+46,GS+150,s)*600;const o=47+15*Math.sin(s*.013+v*2)+200*(1-ss(-160,250,s));return mix(o,g,ss(GS-70,GS-4,s))};
const floorY=s=>mix(-190,0,ss(-90,190,s))-ss(GS+44,GS+130,s)*260;
const near=(x,s)=>ss(420,120,Math.abs(x))*ss(40,260,s)*ss(GS+110,GS-40,s);
function crest0(v,x,s){ // исходный рельеф до эрозии
 const q=v*37.7,wx=x+pn(x/340,s/340,q)*150,ws=s+pn(x/340+9,s/340,q+5)*150;
 let a=.5,f=1/560,r=0,w=1;for(let i=0;i<6;i++){const n=rid(wx*f+q,ws*f,i*7.3+q)*w;r+=n*a;w=cl(n*1.5,0,1);a*=.47;f*=2.07}
 if(v===3){const d=Math.hypot(wx/600,(ws-600)/600);return -300+Math.max(0,1-d)*(560+330*r)+ss(1.1,.2,d)*90*r-Math.max(0,d-1)*400}
 const d=Math.hypot(x/1080,(s-560)/860),e=ss(1.08,.2,d);let h=-300+e*(400+620*r);
 h=Math.max(h,mix(-300,225+90*ss(GS-260,GS-30,s)+120*r,near(x,s)));return h}
// карта высот после эрозии: 512x512, x от -1250 до 1250, s от -520 до 1980
const HM=[],HN=512,HX=-1250,HS=-520,HL=2500;
function crest(v,x,s){const m=HM[v];if(!m)return -300;let u=cl((x-HX)/HL*(HN-1),0,HN-1.001),t=cl((s-HS)/HL*(HN-1),0,HN-1.001);const i=u|0,j=t|0;u-=i;t-=j;const k=j*HN+i;
 let h=mix(mix(m[k],m[k+1],u),mix(m[k+HN],m[k+HN+1],u),t);if(v===3)return h;
 h=Math.max(h,mix(-300,232+90*ss(GS-260,GS-30,s)+pn(x/80,s/80,v*9)*60,near(x,s)));
 return h-ss(GS+20,GS+240,s+pn(x/90,s/90,v*37.7)*60)*ss(900,350,Math.abs(x))*560}
function solid(v,x,y,s,fine){
 let d=(crest(v,x,s)-y)*.62,k=1,wall=0,ex=1;
 if(v<3){const cx=cen(v,s),w=halfW(v,s),fl=floorY(s);k=cl((w-GW[v])/36,0,1);ex=1-(1-ss(85,230,Math.abs(x-cx)))*ss(-60,120,s)*ss(GS+140,GS+70,s);
  const h=Math.max(0,y-fl),ax=Math.abs(x-cx);
  let c=ax-w-h*.17*k-k*(pn(x/70+4,y/110,s/75)*20-4); // >0 — в стене
  const f=(fl+(ax/Math.max(w,1))**4*9*k+pn(x/36,3.3,s/44)*7*k-y)*.9;
  c=Math.max(c,f);if(s>GS-30&&s<GS+110&&TOPY[v]<1e3)c=Math.max(c,(y-TOPY[v]-pn(x/30,1,s/30)*8)*.9);
  wall=c;d=Math.min(d,c)}
 if(fine===0)return d;
 if(d<34&&d>-34){ // трещины, рёбра и уступы
  const amp=(v<3?mix(.12,1,k):1)*mix(1,.62,ex),q=v*11.3;
  let n=(rid(x/64+q,y/150,s/64)-.55)*17+(rid(x/25,y/52+q,s/25)-.5)*7.5+(rid(x/10.5,y/19,s/10.5+q)-.5)*3+pn(x/4.6,y/7,s/4.6)*1.3;
  const led=y/21+pn(x/90,y/60,s/90)*2.2,l=led-Math.floor(led);n+=((ss(0,.75,l)-ss(.8,1,l))*4.2-2)*(1-.75*ex);
  d+=n*amp*(v<3&&wall<d+1&&y<floorY(s)+10*k?.35:1)}
 return d}
R.ROCK={pn,rid,mix,cl,ss,GS,GW,cen,halfW,floorY,solid,crest,crest0,HM,HN,HX,HS,HL};
})(typeof self!=='undefined'?self:globalThis);
