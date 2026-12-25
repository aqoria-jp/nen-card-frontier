"use strict";
const $=id=>document.getElementById(id),canvas=$("worldCanvas"),cx=canvas.getContext("2d"),bc=$("battleCanvas"),bctx=bc.getContext("2d");
const SAVE="nenFrontierSaveV2";
const fresh=()=>({v:1,z:0,unlocked:0,x:4,y:11,level:1,xp:0,hp:100,aura:55,coins:100,cards:[],protected:[],stolen:{},allies:[],party:[],gear:0,free:{heal:4,warp:2,ward:2,return:2,scout:2,unlock:1,raid:1,reflect:2,exchange:1},manifested:[],stock:{},rivalShield:[true,true,true,true,true],scanned:[],lastRaid:-60,pendingRaid:null,bosses:[],wins:0,steps:0,logs:["島に到着した。港の案内人に話しかけよう。"]});
let S;try{const v=JSON.parse(localStorage.getItem(SAVE)||"null");S=v?.v===1?Object.assign(fresh(),v):fresh()}catch(e){S=fresh()}
S.z=Math.min(4,Math.max(0,S.z|0));S.unlocked=Math.max(S.z,Math.min(4,S.unlocked|0));S.x=Math.min(W-2,Math.max(1,S.x|0));S.y=Math.min(H-2,Math.max(1,S.y|0));S.cards=[...new Set(S.cards.filter(n=>Number.isInteger(n)&&n>=0&&n<TOTAL))];S.protected=S.protected.filter(n=>S.cards.includes(n));S.party=S.party.filter(n=>S.allies.includes(n)).slice(0,2);
S.free=Object.assign(fresh().free,S.free);S.manifested=Array.isArray(S.manifested)?S.manifested.filter(x=>x&&CARDS[x.id]&&!S.cards.includes(x.id)).slice(0,2):[];S.stock=S.stock&&typeof S.stock==="object"?S.stock:{};S.rivalShield=Array.isArray(S.rivalShield)?S.rivalShield:fresh().rivalShield;S.scanned=Array.isArray(S.scanned)?S.scanned:[];
const KEYS={ArrowUp:"up",w:"up",W:"up",ArrowDown:"down",s:"down",S:"down",ArrowLeft:"left",a:"left",A:"left",ArrowRight:"right",d:"right",D:"right"};
const DIR={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]};
let map=[],ents=[],px=S.x*TS+TS/2,py=S.y*TS+TS/2,face="down",camX=0,camY=0,keys=new Set(),route=[],autoAction=null,lastMove=0,toastTimer=0,battle=null,battleToken=0,modalMode="",bookRegion=-1,bookTab="designated",wardMode=false,monsterDown={},timeNow=0;
const rarColor={H:"#c5c8c9",G:"#a6c8ac",F:"#8cc5dc",E:"#a2b4e8",D:"#c6a7e2",C:"#adcc9c",B:"#8ecfe9",A:"#e6d299",S:"#fcb26a",SS:"#f2a5ef"};
function maxHP(){return 100+(S.level-1)*17+ARMOR[S.gear].hp+Math.floor((S.cards.length+S.manifested.length)/5)*5+relicBonus("hp")}
function maxAura(){return 55+(S.level-1)*6+relicBonus("aura")}
function xpNeed(){return 65+S.level*20}
function coins(n){return n.toLocaleString("ja-JP")}
function has(id){return S.cards.includes(id)}
function localCount(z=S.z){return S.cards.filter(id=>Math.floor(id/PER_REGION)===z).length}
function coreCount(z=S.z){return Array.from({length:7},(_,i)=>z*PER_REGION+i).filter(possesses).length}
function setMeter(id,val,max){$(id).style.width=Math.max(0,Math.min(100,val/max*100))+"%"}
function save(){try{localStorage.setItem(SAVE,JSON.stringify(S));$("saveStatus").textContent="自動セーブ済み"}catch(e){$("saveStatus").textContent="保存不可（ブラウザ設定を確認）"}}
function event(msg,gold=false){S.logs.unshift(msg);S.logs=S.logs.slice(0,14);renderLog();if(gold)toast(msg);save()}
function toast(msg){$("toast").textContent=msg;$("toast").hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").hidden=true,2700)}
function renderLog(){$("log").replaceChildren(...S.logs.map((l,i)=>{let e=document.createElement("div");e.className="log-event"+(i===0?" gold":"");e.textContent=l;return e}))}
function ui(){
 S.hp=Math.max(0,Math.min(S.hp,maxHP()));S.aura=Math.max(0,Math.min(S.aura,maxAura()));
 $("level").textContent="Lv."+S.level;$("rank").textContent=S.level>=20?"伝説の探索者":S.level>=12?"上級探索者":S.level>=6?"熟練探索者":"新人探索者";
 $("hp").textContent=S.hp+"/"+maxHP();$("aura").textContent=S.aura+"/"+maxAura();$("xpText").textContent=S.xp+"/"+xpNeed();setMeter("hpBar",S.hp,maxHP());setMeter("auraBar",S.aura,maxAura());setMeter("xpBar",S.xp,xpNeed());
 $("coins").textContent=coins(S.coins);$("bookCount").textContent=S.cards.length+"/100";$("zoneName").textContent=REGIONS[S.z].name;$("regionProgress").textContent=localCount()+"/20";
 $("healCount").textContent=S.free.heal;$("wardCount").textContent=S.free.ward;$("warpCount").textContent=S.free.warp;
 const z=S.z,r=REGIONS[z],n=z*PER_REGION,kill=[0,1,2].filter(i=>possesses(n+i)).length,explore=[3,4].filter(i=>possesses(n+i)).length,duel=possesses(n+5),quest=possesses(n+6),boss=S.bosses.includes(z);
 $("missionTitle").textContent=boss?(z===4?"世界樹の到達者":"次の領域へ"):(z===4?"最後の試練":"紋章を手に入れろ");
 $("missionDesc").textContent=boss?(z===4?(S.cards.length===TOTAL?"指定ポケット全100枚を制覇！":"残りのカードも集めて完全制覇しよう。"):"東側の転移門から次のエリアへ進もう。"):"メインクエストの7枚を集め、"+r.boss+"に挑戦。";
 $("questTasks").innerHTML=[["魔物のカード",kill+"/3",kill===3],["宝箱",explore+"/2",explore===2],["ライバルの札",duel?"取得":"未取得",duel],["案内人の依頼",quest?"達成":"未達成",quest],["領域ボス",boss?"撃破":"未撃破",boss]].map(x=>'<div class="task '+(x[2]?'done':'')+'"><span>'+x[0]+'</span><b>'+x[1]+'</b></div>').join("");
 $("partyMini").innerHTML=S.party.length?S.party.map(i=>{const a=REGIONS[i].ally;return '<div class="party-row"><i style="color:'+a.color+'">'+a.icon+'</i>'+a.name+'<small>'+a.role+'</small></div>'}).join(""):'<div class="empty">案内人から仲間を勧誘できる</div>';
 if(battle)battleUI();renderLog();
}
function rng(seed){let v=seed|0;return()=>{v=(v*1664525+1013904223)|0;return (v>>>0)/4294967296}}
function buildMap(z){
 const rand=rng(1129+z*777);map=Array.from({length:H},(_,y)=>Array.from({length:W},(_,x)=>x===0||y===0||x===W-1||y===H-1?"water":rand()<.09?"flower":"grass"));
 const roadCells=new Set();
 function carve(x,y){if(x>0&&y>0&&x<W-1&&y<H-1){map[y][x]="road";roadCells.add(x+","+y)}}
 for(let x=2;x<W-2;x++){carve(x,11);if(x<8||x>25)carve(x,12)}
 for(let y=3;y<H-3;y++){carve(10,y);carve(23,y)}
 for(let x=9;x<=23;x++){carve(x,6);carve(x,17)}
 const spots=[POS.camp,POS.guide,POS.shop,...POS.monsters,...POS.chests,POS.rival,POS.boss,POS.gate];
 for(const [x,y] of spots){for(let d=Math.min(y,11);d<=Math.max(y,11);d++)carve(x,d);for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){if(x+i>0&&y+j>0&&x+i<W-1&&y+j<H-1){if(i===0||j===0)carve(x+i,y+j);else roadCells.add((x+i)+","+(y+j))}}}
 // Original terrain, varied per region, with guaranteed accessible roads.
 for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){if(roadCells.has(x+","+y))continue;let v=rand();if(v<.14)map[y][x]="tree";else if(v<.205)map[y][x]="rock";else if(v<.23&&x>7)map[y][x]="pond";else if(v<.34)map[y][x]="flower"}
 ents=[{id:"camp",kind:"camp",name:"休憩所",x:POS.camp[0],y:POS.camp[1]},
 {id:"guide",kind:"guide",name:REGIONS[z].npc,x:POS.guide[0],y:POS.guide[1]},
 {id:"shop",kind:"shop",name:"カードショップ",x:POS.shop[0],y:POS.shop[1]},
 ...POS.monsters.map(([x,y],i)=>({id:"mob"+i,kind:"mob",species:i,name:REGIONS[z].mobs[i][0],x,y})),
 ...POS.chests.map(([x,y],i)=>({id:"chest"+i,kind:"chest",card:chestCard(z,i),puzzle:i===1,name:i===1?"封印宝箱":"宝箱",x,y})),
 {id:"rival",kind:"rival",name:REGIONS[z].rival,x:POS.rival[0],y:POS.rival[1]},
 {id:"boss",kind:"boss",name:REGIONS[z].boss,x:POS.boss[0],y:POS.boss[1]},
 {id:"gate",kind:"gate",name:"転移門",x:POS.gate[0],y:POS.gate[1]}];
 if(!walkable(S.x,S.y)){S.x=4;S.y=10}px=S.x*TS+TS/2;py=S.y*TS+TS/2;camX=Math.max(0,Math.min(W*TS-VW,px-VW/2));camY=Math.max(0,Math.min(H*TS-VH,py-VH/2));renderMini();
}
function walkable(x,y){return x>=1&&y>=1&&x<W-1&&y<H-1&&!["tree","rock","water","pond"].includes(map[y]?.[x])}
function alive(e){if(e.kind==="mob")return !monsterDown[S.z+":"+e.id]||monsterDown[S.z+":"+e.id]<Date.now();if(e.kind==="boss")return !S.bosses.includes(S.z);return true}
function entityAt(x,y){return ents.find(e=>e.x===x&&e.y===y&&alive(e))}
function nearby(){let e=ents.filter(alive).map(e=>[Math.abs(S.x-e.x)+Math.abs(S.y-e.y),e]).filter(a=>a[0]<=1).sort((a,b)=>a[0]-b[0]);return e[0]?.[1]||null}
function blocked(){return battle||!$("modal").hidden}
function step(dir){if(blocked())return;const d=DIR[dir];if(!d)return;face=dir;const nx=S.x+d[0],ny=S.y+d[1];if(!walkable(nx,ny))return;const e=entityAt(nx,ny);if(e&&e.kind==="mob"){engage(e);return}if(e&&e.kind==="boss"){interact(e);return}S.x=nx;S.y=ny;S.steps++;if(S.steps%5===0)save();renderMini();checkAmbush()}
function goTo(x,y,ent=null){
 if(blocked())return;let dests=ent?[...Object.values(DIR).map(d=>[ent.x+d[0],ent.y+d[1]]),[ent.x,ent.y]].filter(a=>walkable(...a)&&(!entityAt(...a)||a[0]===S.x&&a[1]===S.y)):[[x,y]];
 if(!dests.some(a=>walkable(...a))){toast("そこには移動できない");return}
 const target=new Set(dests.map(a=>a.join(","))),q=[[S.x,S.y]],prev=new Map([[S.x+","+S.y,null]]);let found=null;
 while(q.length){const [a,b]=q.shift(),id=a+","+b;if(target.has(id)){found=id;break}for(const [key,d] of Object.entries(DIR)){const xx=a+d[0],yy=b+d[1],k=xx+","+yy;if(!prev.has(k)&&walkable(xx,yy)&&(!entityAt(xx,yy)||target.has(k))){prev.set(k,[id,key]);q.push([xx,yy])}}}
 if(found===null){toast("道がない");return}let path=[];while(prev.get(found)){const [p,d]=prev.get(found);path.push(d);found=p}route=path.reverse();autoAction=ent;if(!route.length&&autoAction){let e=autoAction;autoAction=null;interact(e)}
}
function clearMove(){keys.clear();route=[];autoAction=null}
function travel(z,paid=false){if(z<0||z>4||z>S.unlocked)return;if(paid){if(S.free.warp<=0){toast("同行転移の札が足りない");return}S.free.warp--}S.z=z;S.x=4;S.y=10;clearMove();buildMap(z);closeModal();event((paid?"同行転移！ ":"")+REGIONS[z].name+"に到着",true);ui();save()}
function recoverCamp(){S.hp=maxHP();S.aura=maxAura();ui();event("休憩所でHPとオーラを全回復した。",true)}
function useHeal(inBattle=false){if(S.free.heal<=0)return false;if(S.hp>=maxHP()&&!inBattle){toast("HPは満タン");return false}S.free.heal--;let old=S.hp;S.hp=Math.min(maxHP(),S.hp+Math.ceil(maxHP()*.45));if(!inBattle){event("回復札でHPが"+(S.hp-old)+"回復",true);ui()}return true}
function earnCard(id,recovered=false){if(possesses(id))return false;if(S.stolen[id]!==undefined&&!recovered){toast("この札はライバルに奪われている。");return false}if(recovered)delete S.stolen[id];S.cards.push(id);S.cards.sort((a,b)=>a-b);event((recovered?"奪還！ ":"カード獲得！ ")+CARDS[id].name,true);flashCard("CARD GET",CARDS[id]);if(S.cards.length===TOTAL)event("完全制覇！ 指定カード100種類をコンプリートした！",true);ui();return true}
function gainXP(n){S.xp+=n;let levels=0;while(S.xp>=xpNeed()){S.xp-=xpNeed();S.level++;levels++}if(levels){S.hp=maxHP();S.aura=maxAura();event("レベルアップ！ Lv."+S.level,true)}}
function openModal(title,kicker,body,mode=""){clearMove();modalMode=mode;$("modalTitle").textContent=title;$("modalKicker").textContent=kicker;$("modalBody").innerHTML=body;$("modal").hidden=false;$("closeModal").focus({preventScroll:true});}
function closeModal(){if(S.pendingRaid){showAmbush();return}$("closeModal").hidden=false;$("modal").hidden=true;modalMode="";wardMode=false}
function dialog(title,text,buttons){openModal(title,"島の住人",'<p class="dialog-copy">'+text+'</p><div class="dialog-actions">'+buttons.map((b,i)=>'<button id="dlg'+i+'" '+(b.disabled?'disabled':'')+'>'+b.label+'</button>').join("")+'</div>');buttons.forEach((b,i)=>$("dlg"+i).onclick=b.action)}
const allyFor=z=>REGIONS[z].ally;
function recruit(z){if(S.allies.includes(z))return;S.allies.push(z);if(S.party.length<2)S.party.push(z);event(allyFor(z).name+"が仲間に加わった！",true);ui();closeModal()}
function guide(){
 const z=S.z,r=REGIONS[z],base=z*PER_REGION,n=[0,1,2].filter(i=>possesses(base+i)).length,q=possesses(base+5)&&n===3,recruitable=z===0||n>=2;
 let buttons=[];
 if(!possesses(base+6)){buttons.push({label:q?"依頼達成 — 報酬カードを受け取る":"依頼：魔物3枚と対戦カードを集める ("+(n+(possesses(base+5)?1:0))+"/4)",disabled:!q||S.stolen[base+6]!==undefined,action:()=>{if(!earnCard(base+6))return;S.coins+=80+z*65;S.free.warp+=2;S.free.ward++;S.free.heal+=2;gainXP(45+z*30);ui();save();guide()}})}
 else buttons.push({label:"依頼達成済み · ボスへ挑戦",action:closeModal});
 if(!S.allies.includes(z))buttons.push({label:recruitable?"仲間に誘う — "+r.ally.name+"（"+r.ally.role+"）":"仲間に誘う（魔物カード2枚で解放）",disabled:!recruitable,action:()=>recruit(z)});
 const ex=Array.from({length:8},(_,i)=>base+8+i).filter(possesses).length;
 if(!possesses(base+19))buttons.push({label:ex===8?"探究依頼の報酬を受け取る":"探究依頼：追加魔物・宝箱を集める ("+ex+"/8)",disabled:ex<8||S.stolen[base+19]!==undefined,action:()=>{if(!earnCard(base+19))return;S.coins+=110+z*60;gainXP(60+z*40);ui();save();guide()}});
 buttons.push({label:"封印宝箱のヒントを聞く",action:()=>dialog(r.npc,"「"+r.clue+"」<br>青い封印宝箱の謎を解いてみて。",[{label:"戻る",action:guide}])});
 buttons.push({label:"探索に戻る",action:closeModal});
 dialog(r.npc,"ようこそ"+r.name+"へ。<br>魔物を倒し、相手とカードを奪い合い、宝箱を探そう。依頼を終えて7枚揃えれば領域ボスと戦える。<br>追加の魔物・宝箱、ショップの限定カードも探して各地域20枚を揃えよう。<br>カードを失いたくなければ、封印結界で守るんだ。",buttons)
}
function chest(e){if(possesses(e.card)){toast("空っぽの宝箱");return}if(S.stolen[e.card]!==undefined){toast("このカードは盗まれている。ライバルから取り返そう。");return}if(e.puzzle){const r=REGIONS[S.z];dialog("封印宝箱","石碑にはこう刻まれている。<br>「"+r.clue+"」<br>正しい答えを選べ！",r.puzzle.map((q,i)=>({label:q,action:()=>{if(i!==r.answer){toast("封印は解けなかった");return}closeModal();earnCard(e.card);S.coins+=45+S.z*20;ui();save()}})));return}earnCard(e.card);S.coins+=30+S.z*20;S.free.heal++;ui();save()}
function interact(ent=nearby()){
 if(blocked())return;clearMove();if(!ent){toast("対象に近づいて E / 調べる");return}
 if(ent.kind==="guide")guide();
 else if(ent.kind==="camp")dialog("休憩所","ここで休憩するとHPとオーラが回復する。",[{label:"無料で全回復",action:()=>{recoverCamp();closeModal()}},{label:"エリア間移動",action:()=>worldMap(true)},{label:"戻る",action:closeModal}]);
 else if(ent.kind==="shop")openShop();
 else if(ent.kind==="chest")chest(ent);
 else if(ent.kind==="mob")engage(ent);
 else if(ent.kind==="rival")rivalMenu(ent);
 else if(ent.kind==="boss"){if(coreCount()<7){toast("メインクエストの7枚を集めよう（"+coreCount()+"/7）");return}dialog(ent.name,"領域紋章を守る強敵。仲間、装備、回復札を準備して挑もう。",[{label:"ボスに挑戦",action:()=>{closeModal();engage(ent)}},{label:"まだ準備する",action:closeModal}]);}
 else if(ent.kind==="gate"){if(S.z===4){toast(S.bosses.includes(4)?"最終エリアを制覇した！":"最終ボスを倒そう");return}if(S.unlocked<=S.z){toast("領域ボスを撃破すると転移門が開く");return}travel(S.z+1);}
}
function openBook(tab="designated",protect=false,filter=-1){
 bookTab=tab;bookRegion=filter;wardMode=protect;
 let body='<div class="tabs"><button id="designatedTab" class="'+(tab==="designated"?"active":"")+'">指定ポケット '+S.cards.length+'/100</button><button id="freeTab" class="'+(tab==="free"?"active":"")+'">自由ポケット</button><button id="artifactTab" class="'+(tab==="artifacts"?"active":"")+'">実体化 '+S.manifested.length+'/2</button></div>';
 if(tab==="designated"){
 body+='<div class="bookInfo">指定ポケット100枠。H〜SSの10段階。カードの左上が番号、右上が守護、下がレア度・所持上限。'+(protect?' 保護するカードを選択。封印結界 '+S.free.ward+'枚':'')+'</div><div class="tabs"><button data-filter="-1" class="'+(filter===-1?'active':'')+'">すべて</button>'+REGIONS.map((r,i)=>'<button data-filter="'+i+'" class="'+(filter===i?'active':'')+'">'+r.name+'</button>').join("")+'</div><div class="rarity-legend">'+RANKS.map(r=>'<span style="color:'+rarColor[r]+'">'+r+'</span>').join("")+'</div><div class="card-grid">'+CARDS.filter(c=>filter===-1||Math.floor(c.id/20)===filter).map(c=>{let own=has(c.id),real=possesses(c.id)&&!own,stolen=S.stolen[c.id]!==undefined;return '<button class="pocket-card illustrated '+(own?'':real?'manifested':stolen?'stolen':'locked')+'" data-card="'+c.id+'" style="--rarity:'+rarColor[c.rarity]+'"><span class="num">NO.'+String(c.id+1).padStart(3,"0")+'</span>'+(S.protected.includes(c.id)?'<span class="ward">⬡</span>':'')+artMarkup(c)+rarityMarkup(c)+'<b>'+c.name+'</b><small>'+(own?c.source:real?"実体化中":stolen?"盗難中":"未入手 · "+c.source)+'</small></button>'}).join("")+'</div>';
 }else if(tab==="artifacts")body+=artifactsHTML();
 else body+='<div class="notice">移動・回復・防衛・対人戦用の呪文札。ショップで補充できる。</div><div class="free-list">'+Object.entries(SPELLS).map(([id,x])=>'<div class="item-row"><span class="item-icon">'+x.icon+'</span><div><b>'+x.name+' ×'+S.free[id]+'</b><small>'+x.desc+'</small></div><button data-use="'+id+'" '+(!S.free[id]?'disabled':'')+'>使う</button></div>').join("")+'</div>';
 openModal("カードブック","CARD BOOK",body,"book");$("designatedTab").onclick=()=>openBook("designated",protect,filter);$("freeTab").onclick=()=>openBook("free");$("artifactTab").onclick=()=>openBook("artifacts");document.querySelectorAll("[data-filter]").forEach(b=>b.onclick=()=>openBook("designated",protect,Number(b.dataset.filter)));document.querySelectorAll("[data-card]").forEach(b=>b.onclick=()=>cardDetail(Number(b.dataset.card),protect));document.querySelectorAll("[data-use]").forEach(b=>b.onclick=()=>useSpell(b.dataset.use));document.querySelectorAll("[data-reseal]").forEach(b=>b.onclick=()=>reseal(Number(b.dataset.reseal)));
}
function cardDetail(id,protect){const c=CARDS[id],own=has(id),real=possesses(id)&&!own,stolen=S.stolen[id]!==undefined,ward=S.protected.includes(id);let buttons='<div class="dialog-actions">';
 if(own)buttons+='<button id="manifestCard" '+(S.manifested.length>=2?'disabled':'')+'>実体化する（装備枠 '+S.manifested.length+'/2）</button>';
 if(real)buttons+='<button id="resealCard">カードに戻す</button>';
 if(own&&!ward)buttons+='<button id="wardCard" '+(S.free.ward<=0?'disabled':'')+'>⬡ 封印結界を使う（残り '+S.free.ward+'枚）</button>';
 if(ward)buttons+='<div class="notice">⬡ 保護済み：ライバルには盗まれない</div>';
 buttons+='<button id="backBook">カードブックに戻る</button></div>';
 let detail='<div class="card-detail"><div class="pocket-card illustrated" style="--rarity:'+rarColor[c.rarity]+'"><span class="num">NO.'+String(id+1).padStart(3,"0")+'</span>'+artMarkup(c,true)+rarityMarkup(c)+'<b>'+c.name+'</b><small>'+c.source+' · '+REGIONS[Math.floor(id/20)].name+'</small></div><div class="card-stats"><div><span>レア度</span><b style="color:'+rarColor[c.rarity]+'">'+c.rarity+'</b></div><div><span>所持上限</span><b>'+c.limit+'枚</b></div><div><span>状態</span><b>'+(own?ward?"保護済":"所持済":real?"実体化":stolen?"盗難中":"未取得")+'</b></div><div><span>余剰</span><b>'+(S.stock[id]||0)+'枚</b></div></div></div><p class="dialog-copy">'+(stolen?'<span class="danger">'+REGIONS[S.stolen[id]].rival+'に奪われている。再戦または収奪札で奪還できる。</span>':c.lore+'<br><br>入手方法：'+c.desc)+'</p><div class="notice">実体化の効果：<b>'+powerText(id)+'</b><br>実体化中は道具となり、指定枠からは外れる。カードに戻せば収集数が戻る。</div>';
 openModal(c.name,"NO."+String(id+1).padStart(3,"0")+" · RANK "+c.rarity,detail+buttons);
 if(own)$("manifestCard").onclick=()=>manifestCard(id);if(real)$("resealCard").onclick=()=>reseal(id);
 if($("wardCard"))$("wardCard").onclick=()=>{if(S.free.ward<=0||!has(id)||S.protected.includes(id))return;S.free.ward--;S.protected.push(id);event(c.name+"を封印結界で保護した！",true);ui();openBook("designated",protect,bookRegion)};
 $("backBook").onclick=()=>openBook("designated",protect,bookRegion);
}
function useSpell(id){if(!S.free[id])return;closeModal();if(["scout","unlock","raid"].includes(id)){const r=ents.find(e=>e.kind==="rival");if(Math.abs(S.x-r.x)+Math.abs(S.y-r.y)<=1)rivalMenu(r);else{toast("ライバルへ向かう");goTo(r.x,r.y,r)}return}if(id==="reflect"){toast("襲撃時に反撃札を使える");return}if(id==="exchange"){openShop();return}if(id==="heal"){useHeal();return}if(id==="warp"){worldMap(false);return}if(id==="ward"){openBook("designated",true);return}if(id==="return"){S.free.return--;S.x=4;S.y=10;px=S.x*TS+20;py=S.y*TS+20;event("帰還札を発動。休憩所へ戻った。",true);ui();save()}}
function partyMenu(){
 let body='<div class="notice">最大2人を編成できる。戦闘で「仲間連携」を使うと役割ごとの効果が発動する。</div><div class="party-list">'+REGIONS.map((r,i)=>{let owned=S.allies.includes(i),on=S.party.includes(i);return '<div class="ally-row"><span class="item-icon" style="color:'+r.ally.color+'">'+r.ally.icon+'</span><div><b>'+ (owned?r.ally.name:"未加入の仲間")+'</b><small>'+r.name+' · '+r.ally.role+' · '+r.ally.skill+'</small></div><button data-ally="'+i+'" '+(!owned||!on&&S.party.length>=2?'disabled':'')+'>'+(on?"外す":owned?"編成":"未加入")+'</button></div>'}).join("")+'</div>';
 openModal("パーティー編成","PARTY",body,"party");document.querySelectorAll("[data-ally]").forEach(b=>b.onclick=()=>{let i=Number(b.dataset.ally);if(S.party.includes(i))S.party=S.party.filter(x=>x!==i);else if(S.allies.includes(i)&&S.party.length<2)S.party.push(i);ui();save();partyMenu()})
}
function worldMap(camp=false){
 let body='<div class="notice">'+(camp?"休憩所から踏破済みの領域へ無料で移動できる。":"同行転移を1枚使い、パーティーで解放済み領域へ移動する。 残り "+S.free.warp+"枚")+'</div><div class="region-list">'+REGIONS.map((r,i)=>'<div class="region-row"><span class="item-icon" style="color:'+r.c+'">✦</span><div><b>'+r.name+(i===S.z?"（現在地）":"")+'</b><small>'+r.sub+' · 指定カード '+localCount(i)+'/20</small></div><button data-zone="'+i+'" '+(i===S.z||i>S.unlocked||!camp&&S.free.warp<1?'disabled':'')+'>'+(i===S.z?"現在地":i>S.unlocked?"未解放":camp?"移動":"同行転移")+'</button></div>').join("")+'</div>';
 openModal("世界地図","AREA MAP",body,"map");document.querySelectorAll("[data-zone]").forEach(b=>b.onclick=()=>travel(Number(b.dataset.zone),!camp));
}
function openShop(){
 const inShop=ents.find(e=>e.kind==="shop");if(Math.abs(S.x-inShop.x)+Math.abs(S.y-inShop.y)>1){toast("カードショップへ向かう");goTo(inShop.x,inShop.y,inShop);return}
 let body='<div class="notice">所持金：<b class="shop-price">'+coins(S.coins)+' J</b>　カードや装備を購入できる。</div><div class="panel-label">自由ポケット用カード</div><div class="shop-list">'+Object.entries(SPELLS).map(([id,s])=>'<div class="shop-row"><span class="item-icon">'+s.icon+'</span><div><b>'+s.name+' <span class="shop-price">'+s.price+' J</span></b><small>'+s.desc+'（所持 '+S.free[id]+'枚）</small></div><button data-buy="'+id+'" '+(S.coins<s.price?'disabled':'')+'>購入</button></div>').join("")+'</div><div class="panel-label">装備</div><div class="shop-list">'+ARMOR.slice(1).map((a,k)=>{let i=k+1;return '<div class="shop-row"><span class="item-icon">⚔</span><div><b>'+a.name+' <span class="shop-price">'+a.price+' J</span></b><small>最大HP +'+a.hp+' · 攻撃 +'+a.attack+'</small></div><button data-gear="'+i+'" '+(S.gear>=i||S.coins<a.price||S.unlocked<i-1?'disabled':'')+'>'+(S.gear===i?"装備中":S.gear>i?"取得済":S.unlocked<i-1?"未解放":"購入・装備")+'</button></div>'}).join("")+'</div>';
 const featured=CARDS.filter(c=>Math.floor(c.id/PER_REGION)===S.z&&c.price);
 body='<div class="notice">所持金：<b class="shop-price">'+coins(S.coins)+' J</b>（ゲーム内通貨）</div><div class="panel-label">この地域限定の指定カード</div><div class="shop-list">'+featured.map(c=>'<div class="shop-row">'+artMarkup(c)+'<div><b>'+c.name+' <span class="shop-price">'+c.price+' J</span></b><small>指定ポケット NO.'+String(c.id+1).padStart(3,"0")+' · '+c.rarity+'</small></div><button data-featured="'+c.id+'" '+(possesses(c.id)||S.stolen[c.id]!==undefined||S.coins<c.price?'disabled':'')+'>'+(possesses(c.id)?"所持済":S.stolen[c.id]!==undefined?"盗難中":"購入")+'</button></div>').join("")+'</div>'+body;
 body+=tradeHTML();openModal("カードショップ","CARD SHOP",body,"shop");bindTrade();document.querySelectorAll("[data-featured]").forEach(b=>b.onclick=()=>{let c=CARDS[Number(b.dataset.featured)];if(possesses(c.id)||S.stolen[c.id]!==undefined||S.coins<c.price)return;S.coins-=c.price;earnCard(c.id);ui();save();openShop()});document.querySelectorAll("[data-buy]").forEach(b=>b.onclick=()=>{const id=b.dataset.buy,v=SPELLS[id].price;if(S.coins<v)return;S.coins-=v;S.free[id]++;event(SPELLS[id].name+"を購入した。");ui();openShop()});document.querySelectorAll("[data-gear]").forEach(b=>b.onclick=()=>{let i=Number(b.dataset.gear),a=ARMOR[i];if(S.coins<a.price||i<=S.gear||S.unlocked<i-1)return;let old=maxHP();S.coins-=a.price;S.gear=i;S.hp+=maxHP()-old;event(a.name+"を装備した！",true);ui();openShop()})
}
function menu(){openModal("メニュー","SYSTEM",'<div class="dialog-actions"><button id="saveManual">セーブする</button><button id="howto">操作方法・ルール</button><button id="resetGame" class="danger">最初からやり直す</button><button id="resume">ゲームに戻る</button></div>');$("saveManual").onclick=()=>{save();closeModal();toast("セーブしました")};$("resume").onclick=closeModal;$("howto").onclick=()=>dialog("遊び方","移動：WASD / 矢印キー / 画面タップ。<br>調べる：Eキー / ボタン。<br>魔物・宝箱・ライバル・依頼から指定カードを集め、領域ボスを倒す。<br>ライバル戦で敗北すると未保護カード1枚を奪われるが、再戦で回収できる。封印結界で守ろう。仲間を最大2人連れて戦える。",[{label:"戻る",action:menu}]);$("resetGame").onclick=()=>dialog("データを消去","冒険データがすべて消えます。本当に最初からやり直しますか？",[{label:"消去して最初から",action:()=>{S=fresh();monsterDown={};closeModal();buildMap(0);ui();save();toast("新しい冒険を開始！")}},{label:"キャンセル",action:menu}])}
// Turn-based tactical combat, including card duels and actual theft/recovery.
function enemyStats(e){let r=REGIONS[S.z];if(e.kind==="mob"){let m=r.mobs[e.species];return {name:m[0],sprite:m[1],hp:m[4],atk:m[5],card:mobCard(S.z,e.species),xp:40+S.z*28+e.species*12,money:28+S.z*18+e.species*7}}if(e.kind==="rival")return{name:r.rival,sprite:"rival",hp:84+S.z*45,atk:14+S.z*8,card:S.z*PER_REGION+5,xp:83+S.z*42,money:70+S.z*38};return{name:r.boss,sprite:"boss",hp:r.bossHP,atk:r.bossAtk,card:S.z*PER_REGION+7,xp:130+S.z*63,money:135+S.z*75}}
function intent(turn){if(turn%4===2)return "charge";if(turn%4===3)return "heavy";if(turn%4===0)return "guard";return "attack"}
const intentText={charge:"敵は力を溜めている。次のターンに強攻撃！",heavy:"強攻撃が来る！ 防御でダメージを軽減しよう。",guard:"敵は身を守っている。攻撃ダメージが減少。",attack:"敵は通常攻撃を構えた。"};
function engage(e){
 if(battle||!alive(e))return;clearMove();closeModal();if(S.hp<=0){recoverCamp()}let m=enemyStats(e);
 battle={e,m,hp:m.hp,turn:1,locked:false,guard:false,animation:null,started:performance.now()};
 $("battle").hidden=false;$("battleTag").textContent=e.kind==="rival"?"CARD DUEL":e.kind==="boss"?"BOSS BATTLE":"ENCOUNTER";$("battleMessage").textContent=m.name+"が現れた！";$("battleParty").textContent=S.party.map(i=>REGIONS[i].ally.name).join(" · ");battleUI();battleToken++;
}
function battleUI(){if(!battle)return;let b=battle;$("enemyName").textContent=b.m.name;$("enemyHp").textContent="HP "+Math.max(0,b.hp)+"/"+b.m.hp;setMeter("enemyBar",b.hp,b.m.hp);$("battleRound").textContent="TURN "+b.turn;$("battleIntent").textContent=intentText[intent(b.turn)];$("battleHP").textContent="HP "+S.hp+"/"+maxHP();$("battleAura").textContent="オーラ "+S.aura+"/"+maxAura();$("battleHero").textContent="Lv."+S.level+" 探索者";$("battleHealCount").textContent="残り "+S.free.heal;
 document.querySelectorAll("[data-act]").forEach(a=>{let k=a.dataset.act;a.disabled=b.locked||k==="skill"&&S.aura<12||k==="combo"&&(S.party.length===0||S.aura<18)||k==="heal"&&S.free.heal===0||k==="run"&&b.e.kind==="boss";});
}
function showDamage(dmg){let e=$("damageFloat");e.textContent="-"+dmg;e.classList.remove("play");void e.offsetWidth;e.classList.add("play")}
function battleAct(act){
 if(!battle||battle.locked)return;const b=battle,enemyIntent=intent(b.turn);if(act==="run"){if(b.e.kind==="boss")return;S.coins=Math.max(0,S.coins-8);battle=null;battleToken++;$("battle").hidden=true;event("戦闘から撤退した（8 J消費）。");ui();save();return}
 if(act==="skill"&&S.aura<12||act==="combo"&&(S.aura<18||!S.party.length)||act==="heal"&&!S.free.heal)return;
 b.locked=true;b.guard=false;let base=15+S.level*5+ARMOR[S.gear].attack+Math.floor((S.cards.length+S.manifested.length)/6)+relicBonus("attack"),dmg=0,msg="";
 if(act==="attack"){dmg=Math.round(base*(.89+Math.random()*.18));S.aura=Math.min(maxAura(),S.aura+7);msg="通常攻撃を放った！"}
 else if(act==="skill"){S.aura-=12;dmg=Math.round(base*1.82+6);msg="念撃が炸裂！"}
 else if(act==="guard"){S.aura=Math.min(maxAura(),S.aura+17);b.guard=true;msg="防御！ オーラを17回復。"}
 else if(act==="heal"){useHeal(true);msg="回復札を発動！"}
 else if(act==="combo"){S.aura-=18;dmg=Math.round(base*1.50+13+S.party.length*7);let skills=[];for(const i of S.party){const a=REGIONS[i].ally;skills.push(a.skill);if(a.role==="回復")S.hp=Math.min(maxHP(),S.hp+Math.ceil(maxHP()*.16));if(a.role==="防御")b.guard=true;if(a.role==="オーラ")S.aura=Math.min(maxAura(),S.aura+12);if(a.role==="攻撃")dmg+=Math.round(base*.46)}msg=skills.join(" ＋ ")+"！";}
 if(dmg){if(enemyIntent==="guard")dmg=Math.max(1,Math.round(dmg*.55));b.hp=Math.max(0,b.hp-dmg);msg+=" "+dmg+"ダメージ！";b.animation={who:"enemy",at:performance.now(),skill:act!=="attack"};showDamage(dmg)}
 $("battleMessage").textContent=msg;battleUI();let token=battleToken;setTimeout(()=>{if(!battle||token!==battleToken)return;if(b.hp<=0){winBattle();return}
 let damage=0,emsg;if(enemyIntent==="charge"){emsg=b.m.name+"は強攻撃の力を溜めた！"}else if(enemyIntent==="guard"){emsg=b.m.name+"は防御を解いた。"}else {damage=Math.round(b.m.atk*(enemyIntent==="heavy"?1.95:1));if(b.guard)damage=Math.max(1,Math.round(damage*.26));damage=Math.max(1,Math.round(damage*(1-Math.min(.42,relicBonus("guard")/100))));S.hp=Math.max(0,S.hp-damage);emsg=(enemyIntent==="heavy"?"強攻撃！":"敵の攻撃！")+damage+"ダメージ"+(b.guard?"（防御成功）":"");b.animation={who:"hero",at:performance.now(),skill:enemyIntent==="heavy"}}
 $("battleMessage").textContent=emsg;ui();if(S.hp<=0){setTimeout(()=>{if(token===battleToken)loseBattle()},440);return}b.turn++;b.locked=false;battleUI();save();
 },380)
}
function winBattle(){
 if(!battle)return;let b=battle,e=b.e,z=S.z,got=[],old=S.level;S.wins++;let reward=b.m.money+Math.floor(b.m.money*relicBonus("money")/100);S.coins+=reward;S.aura=Math.min(maxAura(),S.aura+11);S.hp=Math.min(maxHP(),S.hp+Math.ceil(maxHP()*.12)+relicBonus("regen"));gainXP(b.m.xp);
 if(e.kind==="mob")monsterDown[z+":"+e.id]=Date.now()+24000;
 if(e.kind==="rival"){for(const key of Object.keys(S.stolen)){if(S.stolen[key]===z){let id=Number(key);if(earnCard(id,true))got.push("奪還： "+CARDS[id].name)}}}
 if(earnCard(b.m.card))got.push(CARDS[b.m.card].name);else if(e.kind==="mob"&&possesses(b.m.card)&&(S.stock[b.m.card]||0)<CARDS[b.m.card].limit-1){S.stock[b.m.card]=(S.stock[b.m.card]||0)+1;got.push("余剰カード： "+CARDS[b.m.card].name);event("余剰カードを獲得。ショップで売却・交換できる。")}
 if(e.kind==="boss"){if(!S.bosses.includes(z))S.bosses.push(z);S.unlocked=Math.max(S.unlocked,Math.min(4,z+1));S.free.warp+=2;S.free.heal+=2;S.free.ward+=1;}
 battle=null;battleToken++;$("battle").hidden=true;ui();save();event(b.m.name+"に勝利！ "+reward+" J / EXP "+b.m.xp);
 let done=S.bosses.includes(4)&&S.cards.length===TOTAL;
 let msg='<div class="winbox">'+(done?"全100枚コンプリート！":e.kind==="boss"?"領域突破！":"VICTORY · 勝利")+'</div><p class="dialog-copy">'+b.m.name+'を倒した！<br>経験値 +'+b.m.xp+'　報酬 '+reward+' J'+(S.level>old?'<br>Lv.'+old+' → Lv.'+S.level:'')+'</p>';
 if(got.length)msg+='<div class="notice">指定ポケット獲得<br>'+got.map(x=>'✦ '+x).join("<br>")+'</div>';
 if(e.kind==="boss"&&z<4)msg+='<div class="notice">'+REGIONS[z+1].name+'を解放。東の転移門または同行転移で移動できる。</div>';
 if(done)msg+='<div class="notice">念の島のすべての指定ポケットを集めた。おめでとう！</div>';
 msg+='<div class="dialog-actions"><button id="winOK">探索に戻る</button>'+(got.length?'<button id="winBook">カードブックを開く</button>':'')+'</div>';
 openModal(done?"完全制覇":e.kind==="boss"?"ボス撃破！":"戦闘勝利","RESULT",msg,"victory");$("winOK").onclick=closeModal;if($("winBook"))$("winBook").onclick=()=>openBook();
 renderMini();
}
function loseBattle(){
 if(!battle)return;const b=battle,z=S.z;let stolen=null;
 if(b.e.kind==="rival"){let stealable=S.cards.filter(id=>!S.protected.includes(id));if(stealable.length){const local=stealable.filter(id=>Math.floor(id/PER_REGION)===z);let arr=local.length?local:stealable;stolen=arr[Math.floor(Math.random()*arr.length)];S.cards=S.cards.filter(x=>x!==stolen);S.stolen[stolen]=z;event(CARDS[stolen].name+"が"+b.m.name+"に奪われた！",true)}}
 const lost=Math.min(S.coins,Math.floor(S.coins*.12));S.coins-=lost;S.hp=maxHP();S.aura=maxAura();S.x=4;S.y=10;px=S.x*TS+20;py=S.y*TS+20;battle=null;battleToken++;$("battle").hidden=true;clearMove();ui();save();event("敗北。休憩所に戻った（"+lost+" J失った）。");
 let msg="戦闘に敗北し、休憩所まで戻された。HPとオーラは回復した。<br>"+lost+" Jを失った。";
 if(stolen!==null)msg+='<br><span class="danger">「'+CARDS[stolen].name+'」を奪われた！</span><br>ライバルに再戦して奪還できる。';
 else if(b.e.kind==="rival")msg+="<br>奪える未保護のカードがなかった。";
 dialog("敗北",msg,[{label:"再挑戦に向けて準備する",action:closeModal},{label:"カードブックを確認",action:()=>openBook()}]);
}
// Original pixel-art scene renderer.
function hash(x,y,s=0){let v=Math.sin(x*127.1+y*311.7+s*74.3)*43758.5453;return v-Math.floor(v)}
function rect(c,x,y,w,h,col){c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),Math.ceil(w),Math.ceil(h))}
function ellipse(c,x,y,rx,ry,col){c.fillStyle=col;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill()}
function poly(c,pts,col){c.fillStyle=col;c.beginPath();c.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)c.lineTo(pts[i][0],pts[i][1]);c.closePath();c.fill()}
function tree(c,x,y,r,s){let tint=hash(x,y,s),t1=s===2?"#ad7161":s===3?"#839fc4":s===4?"#a17db3":"#3f6940",t2=s===2?"#d29473":s===3?"#b2cae4":s===4?"#c0a0d6":"#74964f",t3=s===2?"#633a48":s===3?"#405e82":s===4?"#553e68":"#274d36";ellipse(c,x+21,y+33,18,6,"#14281d46");rect(c,x+17,y+17,7,20,s===2?"#5f3e3b":"#584c34");rect(c,x+21,y+22,3,13,"#2e392e");poly(c,[[x+5,y+25],[x+2,y+16],[x+8,y+10],[x+11,y+3],[x+21,y-3],[x+30,y+4],[x+35,y+12],[x+38,y+25],[x+29,y+31],[x+12,y+31]],t3);poly(c,[[x+6,y+18],[x+10,y+9],[x+19,y+1],[x+28,y+5],[x+34,y+15],[x+32,y+24],[x+14,y+25]],t1);poly(c,[[x+9,y+13],[x+17,y+3],[x+24,y+4],[x+30,y+10],[x+23,y+16],[x+12,y+18]],t2);rect(c,x+12+(tint*12|0),y+11,5,3,"#ffffff18")}
function rock(c,x,y,z){let col=z===2?"#b47872":z===3?"#8aacc0":z===4?"#a78fb9":"#8b9681";ellipse(c,x+21,y+33,15,4,"#17291c50");poly(c,[[x+6,y+29],[x+9,y+13],[x+18,y+7],[x+31,y+12],[x+35,y+29],[x+28,y+34],[x+13,y+33]],"#3b4948");poly(c,[[x+7,y+28],[x+10,y+14],[x+18,y+8],[x+29,y+13],[x+29,y+23],[x+18,y+28]],col);poly(c,[[x+10,y+16],[x+18,y+8],[x+29,y+13],[x+23,y+19]],"#c8d3b477")}
function tile(c,tx,ty,x,y,now){let r=REGIONS[S.z],type=map[ty][tx],v=hash(tx,ty,S.z);rect(c,x,y,TS,TS,r.ground[Math.floor(v*3)]);
 if(type==="road"){rect(c,x,y,TS,TS,r.path);rect(c,x+3,y+4,TS-6,TS-8,"#f3f3c20e");for(let i=0;i<3;i++){let xx=hash(tx+i*3,ty)*35,yy=hash(tx,ty+i*7)*35;rect(c,x+xx,y+yy,3+(i%2),2,"#584b3150")}}
 else if(type==="water"||type==="pond"){let cols=["#376e78","#3a666d","#6b5459","#496785","#51466e"];rect(c,x,y,TS,TS,cols[S.z]);for(let i=0;i<3;i++){let q=(now*.017+i*16+tx*9)%40;rect(c,x+q,y+7+i*13,10,2,"#c9e8eb35")}if(type==="pond"){rect(c,x,y,2,TS,r.dark);rect(c,x,y,TS,2,r.dark)}}
 else{for(let i=0;i<3;i++){let xx=hash(tx+i,ty,1)*36,yy=hash(tx,ty+i,2)*35;rect(c,x+xx,y+yy,2,4,r.dark+"44");rect(c,x+xx+1,y+yy+2,3,2,r.dark+"55")}if(type==="flower"){let xx=x+10+v*14,yy=y+13+v*10;rect(c,xx,yy,2,6,r.dark);rect(c,xx-3,yy-2,8,4,r.accent);rect(c,xx,yy-1,2,2,"#f6e3a5")}}
 if(type==="tree")tree(c,x,y,r,S.z);if(type==="rock")rock(c,x,y,S.z);
}
function human(c,x,y,color,dir="down",sc=1,moving=false,t=0,isHero=false){c.save();c.translate(Math.round(x),Math.round(y));c.scale(sc,sc);let b=moving?Math.sin(t*.033)*1.6:Math.sin(t*.006)*.8;ellipse(c,0,11,11,4,"#101b15a0");c.translate(0,b);let step=moving?Math.round(Math.sin(t*.025)*2):0;
 rect(c,-7,4+step,6,9,"#253b3e");rect(c,1,4-step,6,9,"#293a3b");rect(c,-8,11+step,7,4,"#152523");rect(c,0,11-step,8,4,"#152523");
 rect(c,-9,-6,18,13,color);rect(c,-7,-7,14,4,"#f2f2cc40");rect(c,-11,-5,4,10,"#344936");rect(c,7,-5,4,10,"#344936");
 rect(c,-6,-15,12,11,"#f2c69a");rect(c,-8,-18,16,8,isHero?"#bc8a54":"#584d3d");rect(c,-9,-15,3,5,isHero?"#ad7744":"#484635");rect(c,6,-15,3,6,isHero?"#ad7744":"#484635");rect(c,-6,-18,5,3,isHero?"#e0b774":"#7b6c52");
 if(dir!=="up"){rect(c,-4,-10,2,2,"#1d302e");rect(c,3,-10,2,2,"#1d302e")}else rect(c,-6,-15,12,6,isHero?"#b17c43":"#554b40");
 if(isHero){rect(c,-8,-5,16,3,"#e8c26e");rect(c,-1,-2,3,9,"#d2ac5e");rect(c,8,-1,3,9,"#ac8b54")}
 if(isHero){rect(c,-7,2,14,2,"#25392f");rect(c,-1,2,3,2,"#f1d7a2")}
 c.restore()}
function monster(c,x,y,style,color,t,scale=1){c.save();c.translate(Math.round(x),Math.round(y));c.scale(scale,scale);let bob=Math.sin(t*.007)*2;ellipse(c,0,12,15,5,"#19271980");c.translate(0,bob);
 if(style==="slime"){poly(c,[[-17,10],[-16,-1],[-11,-11],[-3,-14],[8,-12],[14,-5],[17,10],[10,14],[-10,14]],"#234339");poly(c,[[-14,9],[-13,-1],[-9,-9],[-1,-12],[8,-9],[13,-3],[14,10],[8,12],[-9,12]],color);rect(c,-7,-7,7,3,"#ffffff70");rect(c,-6,1,3,4,"#102b28");rect(c,5,1,3,4,"#102b28");rect(c,-2,8,6,2,"#30493b")}
 else if(style==="wolf"){poly(c,[[-17,11],[-19,1],[-15,-4],[-6,-3],[3,-10],[13,-10],[18,-2],[14,3],[11,6],[10,14],[6,14],[4,5],[-7,5],[-10,14],[-15,14],[-13,4]],"#283b3e");poly(c,[[-17,3],[-12,-4],[-3,-4],[3,-10],[13,-10],[18,-1],[9,4],[-6,4],[-12,7]],color);poly(c,[[3,-8],[3,-20],[10,-11],[15,-18],[15,-7]],color);rect(c,12,-6,3,2,"#f1c56b");rect(c,16,-2,3,3,"#192c32")}
 else if(style==="spider"){for(let i=-1;i<=1;i++){poly(c,[[i*3,0],[-14-i*3,-10+i*3],[-20-i*2,0],[-16-i*3,12+i*2],[-12-i*3,12+i*2],[-15-i*3,0]],"#26352e");poly(c,[[-i*3,0],[14+i*3,-10+i*3],[20+i*2,0],[16+i*3,12+i*2],[12+i*3,12+i*2],[15+i*3,0]],"#26352e")}ellipse(c,0,-3,11,12,color);ellipse(c,0,5,9,8,"#28413b");rect(c,-5,2,3,3,"#f6b56c");rect(c,4,2,3,3,"#f6b56c")}
 else if(style==="bat"){let flap=Math.sin(t*.018)*7;poly(c,[[-4,-3],[-18,-14-flap],[-24,-6-flap],[-15,9],[-9,4],[-7,10],[0,2],[7,10],[9,4],[15,9],[24,-6-flap],[18,-14-flap],[4,-3]],"#283748");poly(c,[[-4,0],[-18,-11-flap],[-21,-5-flap],[-14,5],[-10,2],[-4,6],[4,6],[10,2],[14,5],[21,-5-flap],[18,-11-flap],[4,0]],color);rect(c,-6,-8,12,16,"#4a415b");rect(c,-3,-4,2,3,"#ffe19a");rect(c,2,-4,2,3,"#ffe19a")}
 else if(style==="wraith"){poly(c,[[-14,13],[-17,-2],[-9,-14],[2,-19],[10,-11],[17,1],[12,11],[7,7],[0,15],[-6,8]],"#322844");poly(c,[[-12,9],[-13,-3],[-8,-13],[2,-17],[9,-8],[13,1],[9,7],[3,2],[-2,10],[-6,4]],color);rect(c,-6,-7,4,3,"#f5e3ff");rect(c,3,-7,4,3,"#f5e3ff")}
 else {let boss=style==="boss";let k=boss?1.2:1;c.scale(k,k);rect(c,-15,-9,9,16,"#39463f");rect(c,6,-9,9,16,"#39463f");rect(c,-19,-7,6,18,color);rect(c,13,-7,6,18,color);poly(c,[[-10,-13],[10,-13],[12,3],[8,11],[-8,11],[-12,3]],color);rect(c,-11,-2,22,3,"#e4d7a966");rect(c,-8,-20,16,13,"#35433e");rect(c,-6,-19,12,8,color);rect(c,-7,-13,5,3,"#f4cb7b");rect(c,2,-13,5,3,"#f4cb7b");rect(c,-10,10,8,6,"#253d34");rect(c,2,10,8,6,"#253d34");if(boss){poly(c,[[-7,-20],[-16,-30],[-13,-13],[-4,-13]],"#e7b77a");poly(c,[[7,-20],[16,-30],[13,-13],[4,-13]],"#e7b77a");rect(c,-2,-4,4,5,"#fff1a6");rect(c,-9,-16,18,2,"#e9c38b")}}
 c.restore()}
function house(c,x,y,kind){ellipse(c,x+20,y+34,18,6,"#101b1866");rect(c,x+4,y+13,32,23,"#c2ad81");rect(c,x+6,y+16,28,19,"#8d8060");rect(c,x+14,y+23,11,13,"#4a493b");rect(c,x+7,y+20,6,7,"#e8d597");poly(c,[[x,y+16],[x+20,y+1],[x+40,y+16]],kind==="shop"?"#866346":"#586c43");poly(c,[[x+3,y+15],[x+20,y+1],[x+36,y+15]],kind==="shop"?"#c08861":"#8fa65d");rect(c,x+1,y+15,38,3,"#2f4835");if(kind==="shop"){rect(c,x+8,y+18,24,7,"#ebd391");rect(c,x+13,y+20,14,3,"#866941")}else{rect(c,x+18,y+20,5,5,"#e9edbd")}}
function chestArt(c,x,y,done,locked,t){ellipse(c,x,y+13,13,4,"#1d291b85");rect(c,x-13,y-7,26,19,"#463b30");rect(c,x-11,y-5,22,15,done?"#756b52":locked?"#587d8b":"#b48847");rect(c,x-12,y-7,24,7,done?"#604f3e":locked?"#8ac3d7":"#f0ca73");rect(c,x-10,y-2,20,2,"#4a4731");rect(c,x-2,y,5,6,done?"#605b43":"#f7d78a");if(!done){c.globalAlpha=.45+.35*Math.sin(t*.009);rect(c,x+13,y-12,2,7,"#fff0b3");rect(c,x+10,y-9,8,2,"#fff0b3");c.globalAlpha=1}}
function label(c,x,y,s,color="#f4f0d9",bg="#182c22d9"){c.font="bold 11px system-ui,sans-serif";let w=c.measureText(s).width+10;rect(c,x-w/2,y-12,w,16,bg);c.fillStyle=color;c.textAlign="center";c.fillText(s,x,y);c.textAlign="left"}
function renderWorld(t){
 timeNow=t;let moving=Math.abs(px-(S.x*TS+20))+Math.abs(py-(S.y*TS+20))>1;px+=(S.x*TS+20-px)*.28;py+=(S.y*TS+20-py)*.28;let wantX=Math.max(0,Math.min(W*TS-VW,px-VW/2)),wantY=Math.max(0,Math.min(H*TS-VH,py-VH/2));camX+=(wantX-camX)*.17;camY+=(wantY-camY)*.17;
 let r=REGIONS[S.z];cx.clearRect(0,0,VW,VH);cx.save();cx.translate(-Math.round(camX),-Math.round(camY));let x0=Math.max(0,Math.floor(camX/TS)-1),x1=Math.min(W,Math.ceil((camX+VW)/TS)+1),y0=Math.max(0,Math.floor(camY/TS)-1),y1=Math.min(H,Math.ceil((camY+VH)/TS)+1);
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)tile(cx,x,y,x*TS,y*TS,t);
 let all=ents.filter(e=>alive(e)&&e.x>=x0-1&&e.x<=x1+1&&e.y>=y0-1&&e.y<=y1+1).map(e=>({...e,sort:e.y*TS+20}));all.push({kind:"player",sort:py});for(const x of all.sort((a,b)=>a.sort-b.sort)){
 if(x.kind==="player"){for(let j=S.party.length-1;j>=0;j--){let a=REGIONS[S.party[j]].ally,ox=face==="left"?17+j*20:face==="right"?-17-j*20:-16+j*29,oy=face==="up"?17+j*11:face==="down"?-15-j*10:8+j*10;human(cx,px+ox,py+oy,a.color,face,.79,moving,t+j*65)}human(cx,px,py,"#5e9a80",face,1.02,moving,t,true);rect(cx,px-3,py-29,6,3,"#eeefb0");continue}
 let xx=x.x*TS+20,yy=x.y*TS+20;
 if(x.kind==="camp"||x.kind==="shop"){house(cx,xx-20,yy-20,x.kind);label(cx,xx,yy-24,x.kind==="shop"?"SHOP":"CAMP",x.kind==="shop"?"#f0d292":"#d7eab3")}
 else if(x.kind==="guide"){human(cx,xx,yy,r.ally.color,"down",1,false,t);label(cx,xx,yy-25,S.allies.includes(S.z)?"案内人":"！ 仲間","#e5df9d")}
 else if(x.kind==="chest"){chestArt(cx,xx,yy,possesses(x.card),x.puzzle,t);if(!possesses(x.card))label(cx,xx,yy-18,x.puzzle?"封印宝箱":"宝箱","#f7dfa0")}
 else if(x.kind==="mob"){const m=r.mobs[x.species];monster(cx,xx,yy,m[1],r.c,t+x.species*50,.96);label(cx,xx,yy-28,m[0],"#f4eacb")}
 else if(x.kind==="rival"){human(cx,xx,yy,"#b26c60","down",1.05,false,t);label(cx,xx,yy-25,"⚔ ライバル","#ffc1a3","#5b312ddd")}
 else if(x.kind==="boss"){monster(cx,xx,yy,"boss",r.c,t,1.2);label(cx,xx,yy-43,"BOSS "+x.name,"#f4d296","#402e26e1")}
 else if(x.kind==="gate"){let open=S.unlocked>S.z||S.z===4&&S.bosses.includes(4);ellipse(cx,xx,yy+13,19,5,"#1a3027a0");rect(cx,xx-15,yy-23,30,37,"#435347");rect(cx,xx-12,yy-20,24,32,open?"#87dfe1":"#293a36");rect(cx,xx-9,yy-17,18,27,open?"#5db1af":"#203128");for(let i=0;i<3;i++){cx.globalAlpha=open?.45:.15;ellipse(cx,xx,yy-6,7+i*3,13+i*2,open?"#c8fff0":"#415247")}cx.globalAlpha=1;label(cx,xx,yy-29,open?"転移門・開通":"転移門・封鎖",open?"#c3f3c2":"#c8bfa1")}
 }
 if(route.length){let x=S.x,y=S.y;for(let i=0;i<Math.min(12,route.length);i++){const d=DIR[route[i]];x+=d[0];y+=d[1];ellipse(cx,x*TS+20,y*TS+20,3,3,"#f5e4a4b0")}}
 cx.restore();let vg=cx.createRadialGradient(VW/2,VH/2,Math.min(VW,VH)*.22,VW/2,VH/2,Math.max(VW,VH)*.64);vg.addColorStop(0,"#101c1a00");vg.addColorStop(1,"#10221d64");cx.fillStyle=vg;cx.fillRect(0,0,VW,VH);
 const n=nearby();$("interactHint").hidden=!n||!!battle;$("interactHint").textContent=n?n.name+"  ・  E / 調べる":"";
}
let mini=document.createElement("canvas");mini.width=116;mini.height=86;$("minimap").append(mini);let mc=mini.getContext("2d");
function renderMini(){if(!map.length)return;mc.fillStyle="#16271e";mc.fillRect(0,0,116,86);let sx=116/W,sy=86/H;for(let y=0;y<H;y++)for(let x=0;x<W;x++){let t=map[y][x];mc.fillStyle=t==="road"?"#a4a07b":t==="water"||t==="pond"?"#3f6570":t==="tree"||t==="rock"?"#334b38":"#537450";mc.fillRect(x*sx,y*sy,Math.ceil(sx),Math.ceil(sy))}for(const e of ents.filter(alive)){if(e.kind==="mob")mc.fillStyle="#bf8d6f";else if(e.kind==="chest")mc.fillStyle=possesses(e.card)?"#72816a":"#f3d780";else if(e.kind==="rival"||e.kind==="boss")mc.fillStyle="#db7862";else mc.fillStyle="#90d6ca";mc.fillRect(e.x*sx,e.y*sy,4,4)}mc.fillStyle="#fff9bd";mc.fillRect(S.x*sx-1,S.y*sy-1,5,5)}
function renderBattle(t){if(!battle)return;let r=REGIONS[S.z],b=battle;let g=bctx.createLinearGradient(0,0,0,280);g.addColorStop(0,r.dark);g.addColorStop(.52,r.ground[0]);g.addColorStop(1,"#293b2b");bctx.fillStyle=g;bctx.fillRect(0,0,720,280);for(let i=0;i<11;i++){let xx=i*72+Math.sin(i*3)*15;tree(bctx,xx,40+hash(i,7)*28,r,S.z)}rect(bctx,0,116,720,164,r.ground[0]);for(let i=0;i<65;i++){let x=hash(i,5)*720,y=120+hash(i,8)*160;rect(bctx,x,y,4,2,r.dark+"77")}ellipse(bctx,169,213,89,19,"#1e30267c");ellipse(bctx,531,213,106,25,"#17282080");
 let anim=b.animation,elapsed=anim?t-anim.at:1e9,shake=elapsed<360?Math.sin(elapsed*.085)*(1-elapsed/360)*9:0;
 for(let j=0;j<S.party.length;j++){let a=REGIONS[S.party[j]].ally;human(bctx,95+j*70,190-j*18,a.color,"right",2.0,false,t+j*50)}
 human(bctx,205+(anim?.who==="hero"?shake:0),195,"#5e9a80","right",2.8,false,t,true);
 if(b.m.sprite==="rival")human(bctx,541+(anim?.who==="enemy"?shake:0),195,"#a35e56","left",3.2,false,t);else monster(bctx,540+(anim?.who==="enemy"?shake:0),184,b.m.sprite,r.c,t,b.e.kind==="boss"?3.8:3.15);
 if(anim&&elapsed<360){let x=anim.who==="enemy"?540:205,y=173;bctx.globalAlpha=(1-elapsed/360)*.8;if(anim.skill){let gr=bctx.createRadialGradient(x,y,2,x,y,110);gr.addColorStop(0,"#fffad0");gr.addColorStop(.25,anim.who==="enemy"?"#92f5d4":"#ffc37f");gr.addColorStop(1,"#ffffff00");bctx.fillStyle=gr;bctx.fillRect(x-110,y-110,220,220)}poly(bctx,[[x-56,y+25],[x+44,y-41],[x+55,y-35],[x-47,y+36]],"#f4ffdf");bctx.globalAlpha=1}
}
function loop(t){if(!blocked()&&t-lastMove>125){let d=keys.size?[...keys].at(-1):route.shift();if(d){lastMove=t;if(keys.size){route=[];autoAction=null}step(d);if(!keys.size&&!route.length&&autoAction&&!blocked()){let e=autoAction;autoAction=null;if(Math.abs(S.x-e.x)+Math.abs(S.y-e.y)<=1)interact(e)}}}
 renderWorld(t);if(battle)renderBattle(t);requestAnimationFrame(loop)}
document.addEventListener("keydown",e=>{if(e.key==="Escape"){if(!$("modal").hidden)closeModal();return}if(blocked())return;let dir=KEYS[e.key];if(dir){e.preventDefault();keys.add(dir);route=[];autoAction=null;if(!e.repeat&&performance.now()-lastMove>50){lastMove=performance.now();step(dir)}}else if(e.key==="e"||e.key==="E"||e.code==="Space"){e.preventDefault();if(!e.repeat)interact()}});document.addEventListener("keyup",e=>{if(KEYS[e.key])keys.delete(KEYS[e.key])});window.addEventListener("blur",clearMove);
document.querySelectorAll("[data-dir]").forEach(b=>{let d=b.dataset.dir;b.onpointerdown=e=>{if(blocked())return;e.preventDefault();b.setPointerCapture?.(e.pointerId);keys.add(d);route=[];autoAction=null;lastMove=performance.now();step(d)};b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>keys.delete(d);b.oncontextmenu=e=>e.preventDefault()});
canvas.addEventListener("pointerdown",e=>{if(blocked())return;let r=canvas.getBoundingClientRect(),x=Math.floor(((e.clientX-r.left)*VW/r.width+camX)/TS),y=Math.floor(((e.clientY-r.top)*VH/r.height+camY)/TS);let ent=entityAt(x,y);goTo(x,y,ent)});
$("interactBtn").onclick=()=>interact();$("bookBtn").onclick=()=>openBook();$("partyBtn").onclick=$("partyOpen").onclick=partyMenu;$("menuBtn").onclick=menu;$("mapBtn").onclick=()=>worldMap(false);$("healQuick").onclick=()=>useHeal();$("travelQuick").onclick=()=>worldMap(false);$("wardQuick").onclick=()=>openBook("designated",true);$("shopQuick").onclick=openShop;$("spellQuick").onclick=()=>openBook("free");$("artifactQuick").onclick=()=>openBook("artifacts");$("closeModal").onclick=closeModal;$("modal").onclick=e=>{if(e.target===$("modal"))closeModal()};document.querySelectorAll("[data-act]").forEach(b=>b.onclick=()=>battleAct(b.dataset.act));window.addEventListener("pagehide",save);
buildMap(S.z);ui();save();if(S.pendingRaid)showAmbush();requestAnimationFrame(loop);
