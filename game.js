'use strict';
// Entrika oyun mantığı (sunucuda çalışır, kartlar sadece burada durur)
const CH=['İş Adamı','Subay','Bürokrat','Politikacı','Aktivist','Avukat','Gazeteci','Polis','Dedektif','Suikastçı'];
const A={yerel:{n:'Yerel Destek (+1)'},ulus:{n:'Uluslararası Destek (+2)',blk:['İş Adamı'],any:1},
donusme:{n:'Dönüşüm: kendin (1 altın)',cost:1},donus:{n:'Dönüşüm: rakip (2 altın)',cost:2,t:1},
karapara:{n:'Kara Para (havuzu al)',ch:'İş Adamı',neg:1},entrika:{n:'Entrika',t:1},
holding:{n:'Holding Desteği (+3)',ch:'İş Adamı'},baski:{n:'Baskı',ch:'Subay',t:1,blk:['Aktivist','Avukat']},
yolsuz:{n:'Yolsuzluk',ch:'Bürokrat',t:1,blk:['Bürokrat','Politikacı']},cevre:{n:'Çevre Sağlama',ch:'Politikacı'},
manip:{n:'Manipülasyon',ch:'Gazeteci',t:1,blk:['Gazeteci','Polis']},
polis:{n:'Polis: Vur',ch:'Polis',t:1,blk:['Aktivist']},
dedektif:{n:'Dedektif: Kart gör',ch:'Dedektif',t:1,blk:['Dedektif']},
suikast:{n:'Suikast',ch:'Suikastçı',t:1},kayyum:{n:'Kayyum (elenenin altınları)',ch:'Avukat',t:1}};
const TN={L:'Liberal',U:'Ulusalcı'};
const lv=P=>P.cards.filter(c=>!c.up);
const shuf=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const lg=(s,t)=>{s.log.unshift(t);if(s.log.length>14)s.log.pop()};
const ev=(s,o)=>{o.id=++s.evn;s.evs.push(o);if(s.evs.length>40)s.evs.shift()};
const coin=(s,f,t,n)=>{if(n>0)ev(s,{t:'coin',f,to:t,n})};
const DEF={entrika:10,suikast:7,polis:5,baski:3,yolsuz:2,copies:4,voice:1};
const LIM={entrika:[1,30],suikast:[1,30],polis:[1,30],baski:[1,30],yolsuz:[1,10],copies:[2,6],voice:[0,1]};
function cfgOf(c){const r={};for(const k in DEF){let v=parseInt(c&&c[k]);if(isNaN(v))v=DEF[k];r[k]=Math.max(LIM[k][0],Math.min(LIM[k][1],v))}return r}
const cst=(s,k)=>({entrika:s.cfg.entrika,suikast:s.cfg.suikast,polis:s.cfg.polis,baski:s.cfg.baski}[k]??A[k].cost??0);
const forced=s=>Math.max(10,s.cfg.entrika);
function newRoom(cfg){return{cfg:cfgOf(cfg),players:[],phase:'lobby',turn:0,deck:[],pool:0,p:null,lose:null,mp:null,peek:null,log:[],evs:[],evn:0,winner:null}}
function alive(s){return s.players.map((p,i)=>p.alive?i:-1).filter(i=>i>=0)}
function allSame(s){return new Set(alive(s).map(i=>s.players[i].team)).size<2}
function ok(s,i,j){return i!=j&&(s.players[i].team!=s.players[j].team||allSame(s))}
function vt(s,k,me,i){const q=s.players[i];if(k=='kayyum')return !q.alive&&q.coins>0;if(k=='donus'||k=='dedektif'||k=='suikast')return q.alive&&i!=me;return q.alive&&ok(s,me,i)}
function opts(s,mi){const P=s.players[mi],r={};
 for(const k in A){const a=A[k],ts=a.t?s.players.map((_,i)=>i).filter(i=>vt(s,k,mi,i)):null;
  r[k]={cost:cst(s,k),ok:!(cst(s,k)>P.coins)&&!(a.t&&!ts.length)&&!(k=='karapara'&&!s.pool)&&(P.coins<forced(s)||k=='entrika'),ts}}
 return r}
function endTurn(s){s.p=null;s.lose=null;s.mp=null;const w=alive(s);
 if(w.length<2){s.phase='over';s.winner=w[0];lg(s,'Kazanan: '+s.players[w[0]].name);ev(s,{t:'win',i:w[0]});return}
 do{s.turn=(s.turn+1)%s.players.length}while(!s.players[s.turn].alive);s.phase='action';if(s.peek&&s.peek.by==s.turn)s.peek=null}
function kill(s,i){const P=s.players[i];if(!lv(P).length&&P.alive){P.alive=false;lg(s,P.name+' elendi')}}
function loseCard(s,P,i,card){card.up=true;lg(s,P.name+' bir destekçisini kaybetti: '+card.c);ev(s,{t:'lose',i,c:card.c})}
function hit(s,i,c){const P=s.players[i],l=lv(P);
 if(l.length<=1){if(l[0])loseCard(s,P,i,l[0]);kill(s,i);after(s,c)}else{s.phase='lose';s.lose={i,c}}}
function after(s,c){if(alive(s).length<2||c=='end'||c=='bstand'){if(c=='bstand')lg(s,'Karşı hamle başarılı');return endTurn(s)}
 if(c=='claimok')return goCounter(s);if(c=='bfail')return exec(s)}
function swap(s,card){s.deck.push(card.c);shuf(s.deck);card.c=s.deck.shift()}
function redraw2(s,P){const L=lv(P);s.deck.push(...L.map(c=>c.c));shuf(s.deck);L.forEach(c=>{c.c=s.deck.shift()});while(lv(P).length<2)P.cards.push({c:s.deck.shift(),up:false})}
function redraw(s,P){const L=lv(P);s.deck.push(...L.map(c=>c.c));shuf(s.deck);L.forEach(c=>{c.c=s.deck.shift()})}
function goCounter(s){const p=s.p,a=A[p.a];
 if(!a.blk||(a.t&&!s.players[p.t].alive))return exec(s);
 p.stage='counter';p.pass=[];s.phase='resp';if(!who(s).length)exec(s)}
function exec(s){const p=s.p,a=A[p.a],me=s.players[p.i],T=a.t?s.players[p.t]:null;
 if(T&&p.a!='kayyum'&&!T.alive)return endTurn(s);
 const flip=(q,i)=>{q.team=q.team=='L'?'U':'L';lg(s,q.name+' artık '+TN[q.team]);ev(s,{t:'team',i})};
 if(p.a=='ulus'){me.coins+=2;coin(s,'bank',p.i,2);lg(s,me.name+' 2 altın aldı')}
 if(p.a=='holding'){me.coins+=3;coin(s,'bank',p.i,3);lg(s,me.name+' 3 altın aldı')}
 if(p.a=='donusme')flip(me,p.i);
 if(p.a=='donus')flip(T,p.t);
 if(p.a=='karapara'){lg(s,me.name+' Kara Para havuzundan '+s.pool+' altın aldı');coin(s,'pool',p.i,s.pool);me.coins+=s.pool;s.pool=0}
 if(p.a=='kayyum'){lg(s,me.name+' Kayyum ile '+T.coins+' altın aldı');coin(s,p.t,p.i,T.coins);me.coins+=T.coins;T.coins=0}
 if(p.a=='yolsuz'){const k=Math.min(s.cfg.yolsuz,T.coins);T.coins-=k;me.coins+=k;coin(s,p.t,p.i,k);lg(s,me.name+', '+T.name+' oyuncusundan '+k+' altın aldı')}
 if(p.a=='baski'||p.a=='polis'||p.a=='suikast'){const w={baski:'Baskı',polis:'Polis vuruşu',suikast:'Suikast'}[p.a];lg(s,w+' başarılı: '+T.name);if(p.a!='baski')ev(s,{t:'banner',x:w.toUpperCase()+'!'});return hit(s,p.t,'end')}
 if(p.a=='dedektif'){const L=lv(T),c=L[Math.floor(Math.random()*L.length)];s.peek={by:p.i,t:p.t,c:c.c};lg(s,me.name+', '+T.name+' oyuncusunun bir kartına baktı');ev(s,{t:'swap',i:p.t})}
 if(p.a=='cevre'){redraw2(s,me);lg(s,me.name+' çevresini yeniledi');ev(s,{t:'swap',i:p.i})}
 if(p.a=='manip'){const mL=lv(me),tL=lv(T),a1=mL[Math.floor(Math.random()*mL.length)],b1=tL[Math.floor(Math.random()*tL.length)];
  s.phase='manip';s.mp={i:p.i,t:p.t,si:me.cards.indexOf(a1),ti:T.cards.indexOf(b1),cs:[a1.c,b1.c,s.deck.shift()]};return}
 endTurn(s)}
function who(s){const p=s.p;if(!p||s.phase!='resp')return[];let l;
 if(p.stage=='claim')l=alive(s).filter(i=>i!=p.i);
 else if(p.stage=='counter')l=A[p.a].any?alive(s).filter(i=>ok(s,p.i,i)):[p.t];
 else l=alive(s).filter(i=>i!=p.b);
 return l.filter(i=>!p.pass.includes(i))}
const idx=(s,pid)=>s.players.findIndex(p=>p.id==pid);
// ---- hamleler: hata varsa metin döner ----
function join(s,pid,name){name=String(name||'').trim().slice(0,16);if(!name)return 'Bir ad yaz.';
 const i=idx(s,pid);if(i>=0){s.players[i].name=name;return null}
 if(s.phase!='lobby')return 'Oyun başlamış.';if(s.players.length>=8)return 'Oda dolu (8 kişi).';
 s.players.push({id:pid,name,coins:2,cards:[],alive:true,team:'L',on:true});return null}
function start(s,pid){if(s.phase!='lobby'||idx(s,pid)!=0)return 'Sadece ilk katılan başlatabilir.';if(s.players.length<2)return 'En az 2 kişi gerekli.';
 const d=[],cp=s.cfg.copies;CH.forEach(c=>{const n=c=='Suikastçı'?1:c=='Politikacı'?Math.max(1,cp-1):cp;for(let i=0;i<n;i++)d.push(c)});
 if(d.length<s.players.length*2+6)return 'Kart sayısı az: karakter başı kart sayısını artır.';shuf(d);s.peek=null;
 s.players.forEach((p,i)=>{p.coins=2;p.alive=true;p.team=i%2?'U':'L';p.cards=[{c:d.shift(),up:false},{c:d.shift(),up:false}]});
 s.deck=d;s.pool=0;s.turn=Math.floor(Math.random()*s.players.length);s.phase='action';s.p=null;s.winner=null;s.log=['Oyun başladı!'];ev(s,{t:'deal'});return null}
function again(s,pid){if(s.phase!='over'||idx(s,pid)!=0)return 'Sadece ilk katılan başlatabilir.';
 s.players=s.players.filter(p=>p.on);s.players.forEach(p=>{p.cards=[];p.coins=2;p.alive=true});s.phase='lobby';s.p=null;s.log=[];return null}
function act(s,pid,k,t){const mi=idx(s,pid);if(s.phase!='action'||mi!=s.turn)return 'Sıra sende değil.';
 const a=A[k],o=opts(s,mi)[k];if(!a||!o.ok)return 'Bu hamle şu an yapılamaz.';if(a.t&&!o.ts.includes(t))return 'Geçersiz hedef.';
 const P=s.players[mi];
 const cs=cst(s,k);if(cs){P.coins-=cs;if(k.startsWith('donus')){s.pool+=cs;coin(s,mi,'pool',cs)}else coin(s,mi,'bank',cs)}
 s.p={a:k,i:mi,t:a.t?t:null,pass:[],stage:null};
 lg(s,P.name+': '+a.n+(a.t?' → '+s.players[t].name:''));
 if(k=='entrika')hit(s,t,'end');
 else if(k=='yerel'){P.coins++;coin(s,'bank',mi,1);endTurn(s)}
 else if(a.ch){s.p.stage='claim';s.phase='resp'}else goCounter(s);
 return null}
function resp(s,pid,kind,ch){const mi=idx(s,pid);if(s.phase!='resp'||!who(s).includes(mi))return 'Şu an cevap veremezsin.';
 const p=s.p,a=A[p.a],me=s.players[mi];
 if(kind=='pass'){p.pass.push(mi);if(!who(s).length){
   if(p.stage=='claim')goCounter(s);else if(p.stage=='counter')exec(s);else{lg(s,'Karşı hamle geçti');endTurn(s)}}}
 else if(kind=='block'){if(p.stage!='counter'||!a.blk.includes(ch))return 'Geçersiz engelleme.';
  p.b=mi;p.bc=ch;p.stage='cclaim';p.pass=[];lg(s,me.name+' '+ch+' diyerek engelliyor');ev(s,{t:'banner',x:'ENGEL: '+ch.toUpperCase()})}
 else if(kind=='chal'){if(p.stage=='counter')return 'Burada meydan okunamaz.';
  const cl=p.stage=='claim',claimer=cl?p.i:p.b,need=cl?a.ch:p.bc,C=s.players[claimer],card=lv(C).find(c=>c.c==need),neg=cl&&a.neg;
  lg(s,me.name+', '+C.name+' oyuncusuna meydan okudu');ev(s,{t:'banner',x:'MEYDAN OKUMA!'});
  const win=neg?!card:!!card;
  if(win){if(neg){redraw(s,C);lg(s,C.name+' kartlarını gösterdi: İş Adamı yok');ev(s,{t:'banner',x:'İŞ ADAMI YOK'})}
   else{lg(s,C.name+' '+need+' gösterdi');ev(s,{t:'reveal',i:claimer,c:need});swap(s,card)}
   hit(s,mi,cl?'claimok':'bstand')}
  else{lg(s,C.name+(neg?' İş Adamı sakladığı ortaya çıktı!':' blöf yaptı!'));ev(s,{t:'bluff',i:claimer});
   if(cl){const rc=cst(s,p.a);C.coins+=rc;coin(s,'bank',claimer,rc);hit(s,claimer,'end')}else hit(s,claimer,'bfail')}}
 else return 'Geçersiz.';
 return null}
function lose(s,pid,k){const i=idx(s,pid);if(s.phase!='lose'||s.lose.i!=i)return 'Kart kaybetme sırası sende değil.';
 const P=s.players[i],card=P.cards[k];if(!card||card.up)return 'Geçersiz kart.';
 const c=s.lose.c;loseCard(s,P,i,card);kill(s,i);s.lose=null;s.phase='resp';after(s,c);return null}
function manip(s,pid,d){const m=s.mp;if(s.phase!='manip'||idx(s,pid)!=m.i)return 'Sıra sende değil.';
 if(!Array.isArray(d)||d.length!=3||new Set(d).size!=3||d.some(x=>!['me','opp','deck'].includes(x)))return 'Her kart farklı bir yere gitmeli.';
 d.forEach((w,k)=>{if(w=='me')s.players[m.i].cards[m.si].c=m.cs[k];else if(w=='opp')s.players[m.t].cards[m.ti].c=m.cs[k];else s.deck.push(m.cs[k])});
 shuf(s.deck);lg(s,s.players[m.i].name+' manipülasyon yaptı');ev(s,{t:'swap',i:m.i});ev(s,{t:'swap',i:m.t});endTurn(s);return null}
// ---- kişiye özel görünüm: rakip kartları ve deste gizli ----
function view(s,pid){const mi=idx(s,pid);
 return{cfg:s.cfg,forced:forced(s),me:mi,phase:s.phase,turn:s.turn,deck:s.deck.length,pool:s.pool,winner:s.winner,log:s.log,evs:s.evs,evn:s.evn,
  players:s.players.map((p,i)=>({name:p.name,coins:p.coins,team:p.team,alive:p.alive,on:p.on,cards:p.cards.map(c=>c.up||i==mi?{c:c.c,up:c.up}:{up:false})})),
  p:s.p&&{a:s.p.a,i:s.p.i,t:s.p.t,stage:s.p.stage,b:s.p.b,bc:s.p.bc},who:s.phase=='resp'?who(s):[],lose:s.lose?{i:s.lose.i}:null,
  peek:s.peek&&s.peek.by==mi?s.peek:null,mp:s.mp?(s.mp.i==mi?{i:s.mp.i,t:s.mp.t,cs:s.mp.cs}:{i:s.mp.i}):null,opts:s.phase=='action'&&s.turn==mi?opts(s,mi):null}}
module.exports={cfgOf,newRoom,join,start,again,act,resp,lose,manip,view,A,CH,vt,who,opts};
