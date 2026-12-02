'use strict';
// Entrika sunucusu: hiçbir paket gerektirmez (sadece Node.js). Odalar bellekte tutulur.
const http=require('http'),fs=require('fs'),path=require('path'),G=require('./game');
const PORT=process.env.PORT||3000,PUB=path.join(__dirname,'public');
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon'};
const AS=require('./assets');
const MANI=JSON.stringify({name:'Entrika',short_name:'Entrika',start_url:'/',scope:'/',display:'standalone',orientation:'portrait',background_color:'#0f1f17',theme_color:'#0f1f17',lang:'tr',icons:[{src:'/img/icon-192.png',sizes:'192x192',type:'image/png',purpose:'any'},{src:'/img/icon-512.png',sizes:'512x512',type:'image/png',purpose:'any'},{src:'/img/icon-512.png',sizes:'512x512',type:'image/png',purpose:'maskable'}]});
const SW="const C='entrika-v4';self.addEventListener('install',e=>{self.skipWaiting()});self.addEventListener('activate',e=>e.waitUntil(clients.claim()));self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!='GET'||u.pathname=='/events'||u.pathname=='/api')return;e.respondWith(fetch(e.request).then(r=>{const k=r.clone();caches.open(C).then(c=>c.put(e.request,k));return r}).catch(()=>caches.match(e.request)))});";
const rooms=new Map();
let cid=0;
const okPid=p=>typeof p=='string'&&/^[a-z0-9]{6,24}$/i.test(p);
const roomName=n=>String(n||'').trim().toLowerCase().replace(/[^a-z0-9ığüşöç_\- ]/g,'').slice(0,24);
function getRoom(n,create,cfg){let r=rooms.get(n);if(!r&&create){if(rooms.size>=300)return null;r={s:G.newRoom(cfg),clients:new Set(),last:Date.now(),chat:[],lastChat:{}};rooms.set(n,r)}return r}
function mark(r){const on=new Set([...r.clients].map(c=>c.pid));r.s.players.forEach(p=>{p.on=on.has(p.id)})}
function send(r,c){try{const v=G.view(r.s,c.pid);v.chat=r.chat;c.res.write('data: '+JSON.stringify(v)+'\n\n')}catch(e){}}
function broadcast(r){r.last=Date.now();mark(r);r.clients.forEach(c=>send(r,c))}
setInterval(()=>{rooms.forEach((r,k)=>{r.clients.forEach(c=>{try{c.res.write(': ping\n\n')}catch(e){}});
 if(!r.clients.size&&Date.now()-r.last>3*3600e3)rooms.delete(k)})},15000);
function serveStatic(req,res,u){let p=decodeURIComponent(u.pathname);if(p=='/')p='/index.html';
 if(p=='/manifest.webmanifest')return res.writeHead(200,{'Content-Type':MIME['.webmanifest']}).end(MANI);
 if(p=='/sw.js')return res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-cache'}).end(SW);

 const ok=/\.(html|png|jpg|webmanifest|ico|svg)$/.test(p)||p=='/sw.js';if(!ok)return res.writeHead(404).end('Bulunamadı');
 // Dosyalar public klasöründe ya da (GitHub'a düz yüklendiyse) ana klasörde olabilir
 const tries=[path.join(PUB,p),path.join(__dirname,path.basename(p))];
 (function next(){const f=tries.shift();if(!f){const an=path.basename(p);if(AS[an])return res.writeHead(200,{'Content-Type':MIME[path.extname(an)],'Cache-Control':'public, max-age=86400'}).end(Buffer.from(AS[an],'base64'));return res.writeHead(404).end('Bulunamadı')}
  if(!path.normalize(f).startsWith(__dirname))return res.writeHead(403).end();
  fs.readFile(f,(e,d)=>{if(e)return next();const x=path.extname(f);
   res.writeHead(200,{'Content-Type':MIME[x]||'application/octet-stream','Cache-Control':x=='.jpg'||x=='.png'?'public, max-age=86400':'no-cache'});res.end(d)})})()}
http.createServer((req,res)=>{
 const u=new URL(req.url,'http://x');
 if(u.pathname=='/health')return res.writeHead(200).end('ok');
 if(u.pathname=='/room'){const n=roomName(u.searchParams.get('room')),r=n&&getRoom(n,false);res.setHeader('Content-Type','application/json');
  return res.end(r?JSON.stringify({ok:1,room:n,cfg:r.s.cfg,players:r.s.players.length,started:r.s.phase!='lobby'}):'{"err":"Oda bulunamadı"}')}
 if(u.pathname=='/events'){const n=roomName(u.searchParams.get('room')),pid=u.searchParams.get('pid');
  if(!n||!okPid(pid))return res.writeHead(400).end();const r=getRoom(n,false);if(!r)return res.writeHead(404).end('Oda yok');
  res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});
  res.write('retry: 2000\n\n');const c={res,pid};r.clients.add(c);broadcast(r);
  req.on('close',()=>{r.clients.delete(c);broadcast(r);
   setTimeout(()=>{mark(r);if(r.s.phase=='lobby'){const k=r.s.players.length;r.s.players=r.s.players.filter(p=>p.on);if(r.s.players.length!=k)broadcast(r)}},8000)});
  return}
 if(u.pathname=='/api'&&req.method=='POST'){let b='';req.on('data',d=>{b+=d;if(b.length>20000)req.destroy()});
  req.on('end',()=>{let j;try{j=JSON.parse(b)}catch(e){return res.writeHead(400).end('{"err":"Geçersiz istek"}')}
   let n=roomName(j.room);res.setHeader('Content-Type','application/json');
   if(j.t=='create'){if(!okPid(j.pid))return res.end('{"err":"Geçersiz"}');if(!n)n=Math.random().toString(36).slice(2,6);
    if(getRoom(n,false))return res.end('{"err":"Bu oda adı kullanılıyor, başka bir ad dene."}');
    const r0=getRoom(n,true,j.cfg);if(!r0)return res.end('{"err":"Çok fazla oda var, sonra dene."}');
    const e0=G.join(r0.s,j.pid,j.name);if(e0){rooms.delete(n);return res.end(JSON.stringify({err:e0}))}
    r0.last=Date.now();return res.end(JSON.stringify({ok:1,room:n}))}
   const r=getRoom(n,false);
   if(!r||!okPid(j.pid))return res.end('{"err":"Oda bulunamadı"}');
   const s=r.s,t=j.t;let err='Geçersiz';
   const me=s.players.findIndex(p=>p.id==j.pid);
   if(t=='chat'){const x=String(j.x||'').trim().slice(0,140);if(me<0)err='Önce odaya katıl.';else if(!x)err='Boş mesaj.';
    else if(Date.now()-(r.lastChat[j.pid]||0)<700)err='Çok hızlı yazıyorsun.';
    else{r.lastChat[j.pid]=Date.now();r.chat.push({id:++cid,mi:me,n:s.players[me].name,x});if(r.chat.length>40)r.chat.shift();broadcast(r);return res.end('{"ok":1}')}
    return res.end(JSON.stringify({err}))}
   if(t=='sig'){const to=Number.isInteger(j.to)?s.players[j.to]:null;if(me<0||!to||j.to==me||JSON.stringify(j.d||'').length>15000)return res.end('{"err":"Geçersiz"}');
    r.clients.forEach(c=>{if(c.pid==to.id){try{c.res.write('event: sig\ndata: '+JSON.stringify({from:me,d:j.d})+'\n\n')}catch(e){}}});return res.end('{"ok":1}')}
   if(t=='join')err=G.join(s,j.pid,j.name);else if(t=='start')err=G.start(s,j.pid);else if(t=='again')err=G.again(s,j.pid);
   else if(t=='act')err=G.act(s,j.pid,j.k,j.to);else if(t=='resp')err=G.resp(s,j.pid,j.kind,j.ch);
   else if(t=='lose')err=G.lose(s,j.pid,j.k);else if(t=='manip')err=G.manip(s,j.pid,j.d);
   if(!err)broadcast(r);res.end(JSON.stringify(err?{err}:{ok:1}))});return}
 serveStatic(req,res,u)
}).listen(PORT,()=>console.log('Entrika hazır: http://localhost:'+PORT));
