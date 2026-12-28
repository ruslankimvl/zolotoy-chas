// Связь игроков без своего сервера.
// 1) Знакомство через публичные MQTT-ретрансляторы. 2) Дальше напрямую по WebRTC.
// 3) Если напрямую не вышло (строгий NAT, мобильная сеть) — состояние идёт через ретранслятор.
(function(){
const local=['localhost','127.0.0.1'].includes(location.hostname)&&new URLSearchParams(location.search).get('broker');
const BROKERS=local?[local]:['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt'];
const roomName=(decodeURIComponent(location.hash.slice(1)).toLowerCase().replace(/[^\p{L}\p{N}_-]/gu,'').slice(0,24))||'main';
const BASE='zolotoy-chas-ruslan/v1/'+encodeURIComponent(roomName).replace(/%/g,'_')+'/';
const ICE=[{urls:['stun:stun.l.google.com:19302','stun:stun.cloudflare.com:3478']}];
const me=[...crypto.getRandomValues(new Uint8Array(8))].map(b=>'abcdefghjkmnpqrstuvwxyz23456789'[b%31]).join('');
const enc=new TextEncoder(),dec=new TextDecoder(),ID=/^[a-z2-9]{8}$/;
// --- крошечный MQTT 3.1.1 поверх WebSocket, только QoS 0 ---
const str=s=>{const b=enc.encode(s);return[b.length>>8,b.length&255,...b]};
const pkt=(t,b)=>{const L=[];let n=b.length;do{let x=n%128;n=n>>7;L.push(n?x|128:x)}while(n);const o=new Uint8Array(1+L.length+b.length);o[0]=t;o.set(L,1);o.set(b,1+L.length);return o};
class Broker{
 constructor(url,onMsg,subs){Object.assign(this,{url,onMsg,subs,ok:false,wait:1500,buf:new Uint8Array(0)});this.open()}
 open(){let w;try{w=this.ws=new WebSocket(this.url,'mqtt')}catch{return}w.binaryType='arraybuffer';
  w.onopen=()=>w.send(pkt(0x10,[...str('MQTT'),4,2,0,30,...str('zc'+me+Math.random().toString(36).slice(2,6))]));
  w.onmessage=e=>{const a=new Uint8Array(e.data),b=new Uint8Array(this.buf.length+a.length);b.set(this.buf);b.set(a,this.buf.length);this.buf=b;this.read()};
  w.onclose=()=>{this.ok=false;clearInterval(this.ping);this.buf=new Uint8Array(0);setTimeout(()=>this.open(),this.wait);this.wait=Math.min(30000,this.wait*1.8)};w.onerror=()=>{}}
 read(){for(;;){const b=this.buf;if(b.length<2)return;let n=0,m=1,i=1;for(;;){if(i>=b.length)return;n+=(b[i]&127)*m;m*=128;if(!(b[i++]&128))break;if(i>5){this.ws.close();return}}if(n>65536){this.ws.close();return}if(b.length<i+n)return;const p=b.subarray(i,i+n);this.buf=b.slice(i+n);const t=b[0]>>4;
  if(t===2&&p[1]===0){this.ok=true;this.wait=1500;this.ws.send(pkt(0x82,[0,1,...this.subs.flatMap(s=>[...str(s),0])]));this.ping=setInterval(()=>{if(this.ws.readyState===1)this.ws.send(new Uint8Array([0xc0,0]))},20000);this.onUp?.()}
  else if(t===3){const l=p[0]<<8|p[1];this.onMsg(dec.decode(p.subarray(2,2+l)),dec.decode(p.subarray(2+l)))}}}
 pub(topic,text){if(this.ok&&this.ws.readyState===1&&this.ws.bufferedAmount<65536){const b=enc.encode(text),h=str(topic),o=new Uint8Array(h.length+b.length);o.set(h);o.set(b,h.length);this.ws.send(pkt(0x30,o))}}}
// --- игроки ---
const P=new Map(),mine={peer:me,by:null,isMe:true,sameTab:true,kind:'viewer',guest:false,presence:{}};let seq=0,sigN=0,lastHb=0,lastRelay=0;const seenSig=new Set();
const get=id=>{let q=P.get(id);if(!q){if(P.size>=24)return null;q={id,at:0,seq:-1,view:{peer:id,by:null,isMe:false,sameTab:false,kind:'viewer',guest:false,presence:{}},pc:null,dc:null,q:[],tries:0,t0:0,bye:false};P.set(id,q)}return q};
const open=q=>q.dc&&q.dc.readyState==='open';
function state(id,s,n){if(!s||typeof s!=='object')return;const q=get(id);if(!q||typeof n!=='number'||(n<=q.seq&&q.seq-n<1e6))return;q.seq=n;q.at=performance.now();q.view={...q.view,presence:s}}
function onMsg(topic,text){if(text.length>12000||!topic.startsWith(BASE))return;let m;try{m=JSON.parse(text)}catch{return}if(!m||!ID.test(m.i)||m.i===me)return;const k=topic.slice(BASE.length);
 if(k==='p'){if(m.x){drop(m.i);return}state(m.i,m.s,m.n);const q=P.get(m.i);if(q&&!q.pc&&me<m.i&&q.tries<3&&performance.now()-q.t0>12000*(q.tries?1:0))offer(q)}
 else if(k==='s/'+me){const u=m.i+m.k;if(seenSig.has(u))return;seenSig.add(u);if(seenSig.size>600)seenSig.clear();signal(m.i,m)}}
const subs=[BASE+'p',BASE+'s/'+me],B=BROKERS.map(u=>new Broker(u,onMsg,subs));
const pub=(t,o)=>{const s=JSON.stringify(o);for(const b of B)b.pub(BASE+t,s)};
const sig=(id,o)=>pub('s/'+id,{i:me,k:++sigN,...o});
function mk(q){const c=q.pc=new RTCPeerConnection({iceServers:ICE});q.q=[];q.t0=performance.now();c.onicecandidate=e=>{if(e.candidate&&q.pc===c)sig(q.id,{c:e.candidate.toJSON()})};c.onconnectionstatechange=()=>{if(['failed','closed'].includes(c.connectionState)&&q.pc===c)shut(q)};c.ondatachannel=e=>wire(q,e.channel);return c}
function wire(q,d){q.dc=d;d.onmessage=e=>{if(typeof e.data!=='string'||e.data.length>6000)return;try{const m=JSON.parse(e.data);state(q.id,m.s,m.n)}catch{}};d.onclose=()=>{if(q.dc===d)shut(q)}}
function shut(q){const c=q.pc;q.pc=q.dc=null;q.t0=performance.now();try{c?.close()}catch{}}
function drop(id){const q=P.get(id);if(q){P.delete(id);shut(q)}}
async function offer(q){q.tries++;const c=mk(q);wire(q,c.createDataChannel('g',{ordered:false,maxRetransmits:0}));try{await c.setLocalDescription(await c.createOffer());sig(q.id,{d:c.localDescription.toJSON()})}catch{shut(q)}}
async function signal(id,m){const q=get(id);if(!q)return;if(!q.at)q.at=performance.now();try{
 if(m.d&&m.d.type==='offer'){if(q.pc)shut(q);const c=mk(q);await c.setRemoteDescription(m.d);await c.setLocalDescription(await c.createAnswer());sig(id,{d:c.localDescription.toJSON()});for(const x of q.q.splice(0))await c.addIceCandidate(x)}
 else if(m.d&&m.d.type==='answer'&&q.pc){await q.pc.setRemoteDescription(m.d);for(const x of q.q.splice(0))await q.pc.addIceCandidate(x)}
 else if(m.c){if(q.pc&&q.pc.remoteDescription)await q.pc.addIceCandidate(m.c);else if(q.q.length<40)q.q.push(m.c)}}catch{}}
function send(){const t=performance.now(),n=++seq,s=JSON.stringify({n,s:mine.presence});let relay=false;
 for(const q of P.values()){if(open(q)){if(q.dc.bufferedAmount<32768)q.dc.send(s)}else relay=true}
 if((relay&&t-lastRelay>110)||t-lastHb>2500){lastRelay=lastHb=t;pub('p',{i:me,n,s:mine.presence})}}
setInterval(()=>{const t=performance.now();for(const q of[...P.values()]){if(t-q.at>8000)drop(q.id);else if(q.pc&&!open(q)&&t-q.t0>12000)shut(q)}if(t-lastHb>2500)send()},1000);
addEventListener('pagehide',()=>pub('p',{i:me,x:1}));
self.gameRoom={name:roomName,me,up:()=>B.some(b=>b.ok),direct:()=>[...P.values()].filter(open).length,
 peers:()=>[mine,...[...P.values()].filter(q=>q.seq>=0).map(q=>q.view)],onPeers:()=>()=>{},
 presence(p){const s={...mine.presence};for(const k in p)if(p[k]===null)delete s[k];else s[k]=p[k];mine.presence=s;send();return Promise.resolve()}};
})();
