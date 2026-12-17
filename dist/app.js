import {MultiPV,arrowLayer,variationRows} from './analysis.js'
import {historyPanel,stopHistory} from './history.js'
import {Chess,DEFAULT_POSITION} from './assets/chess.mjs'
import {Engine,sanLine,classify,grades,opera,win,key} from './engine.js'
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)]
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const icon=name=>'<svg class="ico" aria-hidden="true"><use href="assets/icons.svg#'+name+'"/></svg>'
const btn=(act,ic,title,cls='',disabled=false)=>`<button class="${cls}" data-do="${act}" title="${title}" aria-label="${title}" ${disabled?'disabled':''}>${icon(ic)}</button>`
const piece=(t,c,cls='')=>`<img class="${cls}" draggable="false" src="assets/${c+t}.svg" alt="">`
const color=c=>'<span class="color '+c+'"></span>'
const modal=$('#modal'),files='abcdefgh',names={w:'White',b:'Black'},pieces={k:'king',p:'pawn',n:'knight',r:'rook',b:'bishop',q:'queen'}
const read=(name,d)=>{try{return JSON.parse(localStorage.getItem('rw-'+name))??d}catch{return d}}
const save=(name,d)=>{try{localStorage.setItem('rw-'+name,JSON.stringify(d))}catch{toast('Local storage is full. Download your PGN to keep a copy.')}}
const engines={lite:'Stockfish 19 Lite',full:'Stockfish 19'}
let options={engine:'lite',coords:true,sound:true,theme:'Lilac',depth:12,...read('settings',{})}
let library=read('library',[]),sampleGames,review,play,explore,mode='review',flipped=false,tab='moves',hint=false,selected='',lastBoard='',timer,book,toastTimer,audio,analysis,thinking,liveData,liveKey,liveWaiting=false,database='local',liveController
let original=null
let setup={kind:'bot',side:'w',level:6}
const themes={Lilac:['#e8e1f4','#9380b8'],Sage:['#e5eedb','#77926f'],Maple:['#f0d9b5','#b58863'],Ocean:['#dbe8f2','#6887a4']}
function setTheme(){for(let [i,x] of ['--light','--dark'].entries())document.documentElement.style.setProperty(x,themes[options.theme][i])}
function toast(msg){clearTimeout(toastTimer);$('#toast').textContent=msg;toastTimer=setTimeout(()=>$('#toast').textContent='',3200)}
function sound(capture){
 if(!options.sound)return
 try{audio??=new AudioContext();audio.resume();let o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.type='triangle';o.frequency.value=capture?430:290;o.frequency.exponentialRampToValueAtTime(90,t+.07);g.gain.value=.28;g.gain.exponentialRampToValueAtTime(.0001,t+.105);o.connect(g).connect(audio.destination);o.start();o.stop(t+.11)}catch{}
}
function prepare(data={}){
 let g={engine:data.sample!=null?'lite':options.engine,w:'White',b:'Black',moves:[],start:DEFAULT_POSITION,result:'*',evals:[],...data}
 let c=new Chess(g.start);g.details=[];g.fens=[g.start]
 for(let m of g.moves){g.details.push(c.move(m));g.fens.push(c.fen())}
 g.at=g.at??g.moves.length
 g.position=c
 return g
}
const game=()=>mode==='review'?review:mode==='play'?play:mode==='analysis'?study:explore
const fen=()=>game().fens[game().at]
function badge(type){
 if(!type)return ''
 const [label,bg,mark]=grades[type]
 return `<span title="${label}" aria-label="${label}" class="badge ${type}" style="--badge:${bg}">${mark.length>2?icon(mark):mark}</span>`
}
function score(a,digits=2){
 if(!a)return '–'
 if(a.mate!=null)return a.mate===0?'#':(a.cp<0?'−':'')+'M'+Math.abs(a.mate)
 return (a.cp>0?'+':'')+(a.cp/100).toFixed(digits)
}
function player(c,top,pos){
 const g=game(),op=c==='w'?'b':'w'
 let lost='',material=0
 for(let [p,max,val] of [['q',1,9],['r',2,5],['b',2,3],['n',2,3],['p',8,1]]){
  let a=pos.findPiece({type:p,color:c}).length,b=pos.findPiece({type:p,color:op}).length
  lost+=piece(p,op).repeat(Math.max(0,max-b))
  material+=(a-b)*val
 }
 let art=g.sample===0?'<img alt="" class="avatar" src="assets/'+(c==='w'?'paul':'duke')+'.svg">':'<span class="avatar">'+(g.ai===c?icon('bot'):['analysis','explore'].includes(mode)?piece('k',c,'avatar'):esc(g[c].slice(0,1)))+'</span>'
 let cap=mode==='explore'||mode==='analysis'&&g.start!==DEFAULT_POSITION?'':lost+(material>0?'<b>+'+material+'</b>':'')
 return art+'<div class="playerdata"><div class="identity"><span class="name">'+esc(g[c])+'</span>'+color(c)+accuracyBadge(g,c)+'</div>'+(cap?'<div class="caps">'+cap+'</div>':'')+'</div>'+
 (top?'<div class="toolbar">'+btn('sound',options.sound?'volume-2':'volume-x',options.sound?'Mute sound':'Enable sound')+btn('flip','repeat-2','Flip board (F)')+btn('focus',document.body.classList.contains('focus')?'minimize':'maximize','Toggle focus mode')+'</div>':g.result!=='*'?'<span class="result push">'+esc(g.result==='1/2-1/2'?'½ – ½':g.result.replace('-',' – '))+'</span>':'')
}
function paintGauge(a){
 const bar=$('#gauge')
 bar.className=(flipped?'flipped ':'')+(a?.cp<0?'minus':'')
 bar.title=a?'White evaluation '+score(a):'Evaluation unavailable'
 bar.style.visibility=['review','analysis'].includes(mode)?'visible':'hidden'
 bar.innerHTML='<div style="height:'+(a?Math.min(96,Math.max(4,win(a.cp))):50)+'%"></div><span>'+score(a,1).replace(/[+−-]/g,'')+'</span>'
}
function draw(){
 const g=game(),pos=new Chess(fen()),m=g.details[g.at-1],t=mode==='review'?classify(g,g.at,book):null
 $('#top').innerHTML=player(flipped?'w':'b',true,pos);$('#bottom').innerHTML=player(flipped?'b':'w',false,pos)+'<div class="quick">'+btn('prev','chevron-left','Step back','',!g.at)+btn('next','chevron-right','Step forward','',g.at===g.moves.length)+'</div>'
 paintGauge(g.evals[g.at])
 let targets=selected?pos.moves({square:selected,verbose:true}).map(x=>x.to):[]
 let sqs=''
 for(let i=0;i<64;i++){
  let j=flipped?63-i:i,f=j%8,r=8-Math.floor(j/8),s=files[f]+r,p=pos.get(s)
  let cls=['sq',(f+r)%2?'dark':'',m&&(m.from===s||m.to===s)?'lit':'',selected===s?'selected':'',targets.includes(s)?'legal':'',p?.type==='k'&&p.color===pos.turn()&&pos.inCheck()?'checked':''].join(' ')
  sqs+=`<button class="${cls}" data-square="${s}" aria-label="${s}${p?' '+names[p.color]+' '+pieces[p.type]:''}">${options.coords?((i%8===0?'<small class="rank">'+r+'</small>':'')+(i>=56?'<small class="file">'+files[f]+'</small>':'')):''}${p?piece(p.type,p.color,'piece'):''}${m?.to===s?badge(t):''}</button>`
 }
 $('#board').innerHTML=sqs
 if(mode==='analysis')paintArrows()
 if(m&&lastBoard===m.before&&!selected&&matchMedia('(prefers-reduced-motion:no-preference)').matches){
  const v=flipped?-1:1,x=(files.indexOf(m.from[0])-files.indexOf(m.to[0]))*v,y=(m.to[1]-m.from[1])*v
  $('[data-square="'+m.to+'"] .piece')?.animate([{transform:'translate('+x*109+'%,'+y*109+'%)'},{transform:'none'}],{duration:175,easing:'ease-out'})
 }
 lastBoard=fen()
}
function graph(g){
 let y=a=>a?94-88*win(a.cp)/100:50
 let x=i=>i/Math.max(1,g.moves.length)*100
 let pts=g.evals.map((a,i)=>x(i)+','+y(a)).join(' ')
 return `<div class="graph" aria-label="Evaluation chart. Select a position" role="slider" tabindex="0" aria-valuemin="0" aria-valuenow="${g.at}" aria-valuemax="${g.moves.length}"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><polygon fill="#d6c7f5" points="0,100 ${pts} ${x(Math.max(0,g.evals.length-1))},100"/><path d="M0 50H100" stroke="#858297" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/><polyline points="${pts}" stroke="#b494ff" stroke-width="2" stroke-linejoin="round" fill="none" vector-effect="non-scaling-stroke"/></svg><div class="cursor" style="left:clamp(2px,${x(g.at)}%,calc(100% - 3px))"><b style="top:${y(g.evals[g.at])}%"></b></div><output hidden></output></div>`
}
function feedback(g){
 const i=g.at,a=g.evals[i-1],b=g.evals[i],m=g.details[i-1],t=classify(g,i,book)
 if(!m)return ['Starting position','Select a move or press play to walk through the game.']
 if(!t)return [g.error?'Analysis interrupted':'Analyzing '+m.san+'…',g.error?'Open the game menu to retry the analysis.':'Stockfish is evaluating the positions on your device.']
 let best=sanLine(m.before,a.pv)[0],resp=sanLine(m.after,b.pv,3)
 let message=g.sample===0?opera[i-1]:null
 if(!message){
  if(i===g.moves.length&&g.position.isDraw())message='The game ends in a draw.'
  else if(m.san.endsWith('#'))message='Checkmate. The '+pieces[m.piece]+' gives the king no escape.'
  else if(t==='book')message='This move follows a known opening line. '+(book?.lines[book.names[key(m.after)]]?.[1]||'')
  else if(['mistake','blunder','inaccuracy'].includes(t))message='Stockfish prefers '+best+'. The evaluation changed from '+score(a)+' to '+score(b)+'.'
  else if(t==='brilliant')message='A strong sacrifice. '+(resp.length?'The engine sees '+resp.join(' ')+'.':'')
  else if(b.mate!=null)message=names[b.cp>0?'w':'b']+' can force mate in '+Math.abs(b.mate)+'.'
  else if(t==='best')message='The engine’s top choice.'+(resp.length?' The best reply is '+resp[0]+'.':'')
  else message='The engine preferred '+best+'. '+(resp.length?'Watch for '+resp[0]+' in reply.':'')
 }
 let word=grades[t][0].toLowerCase()
 return [badge(t)+'<span>'+esc(m.san)+' is <span style="color:'+grades[t][1]+'">'+(['mistake','blunder','book','inaccuracy'].includes(t)?({mistake:'a mistake',blunder:'a blunder',book:'a book move',inaccuracy:'an inaccuracy'})[t]:word)+(t==='brilliant'?'!':'')+'</span></span>',esc(message)]
}
function coach(title,msg){return '<div class="coach"><img src="assets/coach.svg" alt=""><div><strong>'+title+'</strong><p>'+msg+'</p></div></div>'}
function moves(g){
 let rows='',first=true
 g.details.forEach((m,k)=>{
  const i=k+1
  if(m.color==='w'||first)rows+='<div class="row"><span>'+m.before.split(' ')[5]+'.</span>'+(m.color==='b'?'<button disabled>…</button>':'')
  rows+='<button data-at="'+i+'" class="'+(g.at===i?'current':'')+'">'+m.san+(mode==='review'?badge(classify(g,i,book)):'')+'</button>'
  if(m.color==='b'||i===g.moves.length)rows+=(m.color==='w'?'<button disabled></button>':'')+'</div>'
  first=false
 })
 return rows
}
function keyMoves(g){
 let out=''
 g.details.forEach((m,k)=>{
  const type=classify(g,k+1,book)
  if(!['brilliant','great','blunder','mistake','inaccuracy'].includes(type)&&!m.san.endsWith('#'))return
  out+='<button class="moment '+(k+1===g.at?'current':'')+'" data-at="'+(k+1)+'">'+badge(type)+'<b>'+m.before.split(' ')[5]+(m.color==='w'?'. ':'… ')+m.san+'</b>'+(m.san.endsWith('#')?'Checkmate':grades[type]?.[0]||'Analyzing')+'<span class="push">'+score(g.evals[k+1])+'</span></button>'
 })
 return out||'<div class="note">'+(g.evals.length<g.fens.length?'Analyzing the game…':'No major turning points found.')+'</div>'
}
// Estimate accuracy from each player's loss of winning chances, independent of move labels.
function accuracy(g){
 const total={w:0,b:0},count={w:0,b:0}
 for(let i=0;i<g.details.length&&i+1<g.evals.length;i++){
  const m=g.details[i],a=g.evals[i],b=g.evals[i+1]
  const best=m.lan===a.pv[0]||m.san.endsWith('#')
  const loss=best?0:Math.max(0,(win(a.cp)-win(b.cp))*(m.color==='w'?1:-1))
  total[m.color]+=100*Math.exp(-loss*.055)
  count[m.color]++
 }
 const value=c=>count[c]?(total[c]/count[c]).toFixed(1)+'%':'–'
 return {w:value('w'),b:value('b')}
}
function accuracyBadge(g,c){
 if(mode!=='review')return ''
 const partial=g.evals.length<g.fens.length
 const value=accuracy(g)[c]
 const label=names[c]+(partial?' · Accuracy so far: ':' · Accuracy: ')+value
 return `<button class="accuracy" data-do="summary" title="${label} · View summary" aria-label="${label} · View summary"><span>Accuracy</span> ${partial&&value!=='–'?'~':''}${value}</button>`
}
function summary(g){
 const counts={w:{},b:{}},scores=accuracy(g)
 g.details.forEach((m,k)=>{
  let t=classify(g,k+1,book);if(!t)return
  let side=counts[m.color];side[t]=(side[t]||0)+1
 })
 return '<div class="summaryrow score"><span>'+color('w')+' '+scores.w+'</span>'+(g.evals.length<g.fens.length?'Accuracy so far':'Accuracy')+'<span>'+color('b')+' '+scores.b+'</span></div>'+Object.keys(grades).map(t=>'<div class="summaryrow"><span>'+(counts.w[t]||0)+'</span><b>'+badge(t)+grades[t][0]+'</b><span>'+(counts.b[t]||0)+'</span></div>').join('')+'<div class="note">Estimated from the change in winning chances after each move.</div>'
}
function navrow(g){
 return '<div class="navrow">'+btn('first','chevron-first','First position','',!g.at)+btn('prev','chevron-left','Previous move','',!g.at)+btn('auto',timer?'pause':'play',timer?'Pause':'Autoplay','primary',!g.moves.length)+btn('next','chevron-right','Next move','',g.at===g.moves.length)+btn('last','chevron-last','Last position','',g.at===g.moves.length)+'</div>'
}
const engineStatus=str=>'<button data-do="engineChoice" class="sub engineChoice" title="Choose review engine"><span class="dot"></span>'+str+icon('chevron-down')+'</button>'
function reviewPanel(g){
 let progress=g.error?'Engine error':g.evals.length===0&&g.engine==='full'?'Full · Loading '+(g.percent||0)+'%':g.evals.length<g.fens.length?(g.engine==='full'?'Full':'Lite')+' · Analyzing '+Math.round(g.evals.length*100/g.fens.length)+'%':engines[g.engine]
 let a=g.evals[Math.max(0,g.at-1)]
 let line=hint&&a?'<div class="line"><b>Best line '+score(a)+'</b> &nbsp; '+(sanLine(g.fens[Math.max(0,g.at-1)],a.pv).join(' &nbsp; ')||'Game over')+'</div>':''
 return `<div class="title"><h1>Game Review</h1>${engineStatus(progress)}</div>
 <div class="selector"><button class="game" data-do="${original?'original':'library'}"><span class="name">${original?'Return to game':esc(g.title)}</span>${g.place?'<small>· &nbsp;'+esc(g.place)+'</small>':''}${icon('chevron-down')}</button>${btn('menu','ellipsis','Game options')}</div>
 ${graph(g)}${coach(...feedback(g))}
 <div class="tabs"><button class="${tab==='moves'?'active':''}" data-do="moves">Moves</button><button class="${tab==='summary'?'active':''}" data-do="summary">Summary</button><button class="${tab==='key'?'active':''}" data-do="keyMoves">Key moves</button><button data-do="studyHere" class="analyzeHere">Analyze</button>${btn('hint','lightbulb','Show best line',hint?'active push':'push')}</div>
 ${line}<div class="scroller moves">${tab==='moves'?moves(g):tab==='key'?keyMoves(g):summary(g)}</div>${navrow(g)}`
}
function explorePanel(g){
 const k=key(fen())
 let name
 for(let i=g.at;i>=0;i--){
  let n=book?.names[key(g.fens[i])]
  if(n!=null){name=book.lines[n];break}
 }
 const live=database==='live'&&liveKey===k&&liveData
 let entries=Object.entries(live||book?.stats[k]||{}).sort((a,b)=>sum(b[1])-sum(a[1]))
 const sumGames=entries.reduce((s,[m,v])=>s+sum(v),0)
 let rows=entries.map(([m,v])=>{
  const n=sum(v),p=v.map(x=>Math.round(x*100/n))
  p[p.indexOf(Math.max(...p))]+=100-sum(p)
  return '<button class="bookmove" data-san="'+esc(m)+'"><b>'+esc(m)+'</b><span>'+n.toLocaleString('en-US')+'</span>'+(n?'<div class="wdl" title="White '+v[0]+', Draw '+v[1]+', Black '+v[2]+'">'+p.map(x=>'<span style="width:'+x+'%">'+(x>18?x+'%':'')+'</span>').join('')+'</div>':'<span class="sub">Named line</span>')+'</button>'
 }).join('')
 return `<div class="title"><h1>Opening Explorer</h1><button data-do="studyHere" class="analyzeHere push">Analyze</button>${btn('reset','rotate-ccw','Starting position')}</div>
 <div class="source"><select aria-label="Opening database" id="database"><option value="local">Masters collection</option><option value="live" ${database==='live'?'selected':''}>Lichess Masters</option></select><button data-do="search">${icon('search')} Search</button></div>
 <div class="opening">${name?'<span class="eco">'+name[0]+'</span>'+esc(name[1]):g.at?'Custom position':'Starting position'}</div>
 <div class="trail">${g.moves.map((x,i)=>'<button data-at="'+(i+1)+'" class="'+(g.at===i+1?'current':'')+'">'+(i%2?'':(i/2+1)+'. ')+x+'</button>').join('')||'<span class="helper">Play a move or choose a continuation.</span>'}</div>
 <div class="legend"><span>Move</span><span>Games</span><span>White / Draw / Black</span></div>
 <div class="scroller">${rows||'<p class="padded helper">'+(book?'No recorded continuations. Keep playing on the board or go back one move.':'Loading opening book…')+'</p>'}</div>
 <div class="note">${database==='live'&&!live?(liveWaiting?'Loading Lichess… Showing local results.':'Lichess unavailable. Showing local results.'):sumGames.toLocaleString('en-US')+' games · '+(live?'Lichess Masters':'Masters collection')}</div>
 ${navrow(g)}`
}
function sum(v){return v.reduce((s,n)=>s+n,0)}
async function loadLive(){
 if(mode!=='explore'||database!=='live')return
 let k=key(fen())
 if(liveKey===k)return
 liveKey=k;liveData=null;liveWaiting=true
 liveController?.abort();const ctrl=liveController=new AbortController()
 const timeout=setTimeout(()=>ctrl.abort(),8500)
 try{
  const path=explore.details.slice(0,explore.at).map(m=>m.lan).join(',')
  const url='https://explorer.lichess.ovh/masters'+(explore.start!==DEFAULT_POSITION?'?fen='+encodeURIComponent(fen()):path?'?play='+path:'')
  const res=await fetch(url,{signal:ctrl.signal})
  if(!res.ok)throw Error()
  const data=await res.json()
  if(ctrl===liveController)liveData=Object.fromEntries(data.moves.map(m=>[m.san,[m.white,m.draws,m.black]]))
 }catch{}finally{
  clearTimeout(timeout)
  if(ctrl===liveController){liveWaiting=false;if(mode==='explore')panel()}
 }
}
function playPanel(g){
 let c=g.position,end=g.result!=='*',turn=names[c.turn()]
 let msg=g.at!==g.moves.length?'Reviewing position':end?(c.isCheckmate()?'Checkmate':c.isStalemate()?'Stalemate':c.isDraw()?'Draw':'Resignation'):g.engineError?'Engine unavailable':thinking?(g.percent!=null?'Loading engine '+g.percent+'%':'Stockfish is thinking…'):(g.ai?'Your turn':turn+' to move')
 let desc=g.at!==g.moves.length?'Return to the last position to resume play.':end?(g.result==='1/2-1/2'?'The game is a draw.':(g.result==='1-0'?'White':'Black')+' wins.'):(c.inCheck()?'Check. ':'')+(g.ai?'You are playing '+names[g.ai==='w'?'b':'w']+'.':'Two players on this device.')
 return '<div class="title"><h1>Play Chess</h1><button data-do="studyHere" class="analyzeHere push">Analyze</button>'+btn('setup','settings','Set up a game')+'</div>'+coach(msg,g.engineError?'Retry or select another opponent in New game.':desc)+(g.engineError?'<button class="soft" data-do="retryBot">Retry</button>':'')+
 '<div class="padded"><div class="actions"><button class="soft" data-do="setup">'+icon('plus')+'New game</button><button class="primary" data-do="reviewPlay" '+(!g.moves.length?'disabled':'')+'>Review game</button></div></div>'+
 '<div class="tabs"><button class="active" data-do="last">Moves</button>'+btn('undo','undo-2','Take back','push',!g.moves.length)+btn('resign','flag','Resign','',end)+'</div><div class="scroller moves">'+(moves(g)||'<p class="helper padded">Move a piece to begin. Choose New game to change sides, set the difficulty or play a friend.</p>')+'</div>'+navrow(g)
}
// Independent move history for the analysis board. Paths share their prefix
// until the first different move, and the original game is kept separately.
let study=prepare(),paths=[[]],pathIndex=0,studyTab='moves',studyFlip=false
let pvConfig={engine:options.engine,count:3,depth:18,arrows:true,...read('multiPV',{})}
let pvEngine=null,positionId='',shownFen='',pvLines=[],running=true,phase='',highlight=-1,delayed=null
const studyId=()=>[study.start,...study.details.slice(0,study.at).map(m=>m.lan),pvConfig.engine,pvConfig.count,pvConfig.depth].join(' ')
function stopStudy(){
 pvEngine?.stop();pvEngine=null;positionId='';shownFen='';pvLines=[];delayed=null;highlight=-1
}
function loadStudy(data={},orientation=false){
 const g=prepare({start:data.start||DEFAULT_POSITION,moves:[...(data.moves||[])],at:data.at,w:data.w||'White',b:data.b||'Black'})
 study=g;paths=[g.moves];pathIndex=0;studyTab='moves';studyFlip=!!orientation
 positionId='';running=true;modal.close();changeMode('analysis')
}
function studyMove(sequence){
 const c=new Chess(study.fens[study.at]),line=study.moves.slice(0,study.at)
 for(const m of sequence)line.push(c.move(m).san)
 let found=paths.findIndex(path=>line.every((s,i)=>s===path[i]))
 if(found<0){
  found=study.at===study.moves.length?pathIndex:paths.length
  paths[found]=line
 }
 pathIndex=found;studyTab='moves'
 study=prepare({w:study.w,b:study.b,start:study.start,moves:paths[pathIndex],at:line.length})
 go(study.at)
}
function choosePath(index){
 const other=paths[index]
 let first=0
 while(first<other.length&&other[first]===study.moves[first])first++
 pathIndex=index;studyTab='moves'
 study=prepare({w:study.w,b:study.b,start:study.start,moves:other,at:Math.min(first+1,other.length)})
 go(study.at)
}
function variations(){
 return paths.map((path,i)=>{
  let k=0
  if(i)while(k<path.length&&path[k]===paths[0][k])k++
  const offsets=study.start.split(' '),ply=k+(offsets[1]==='b'?1:0)
  const number=Number(offsets[5])+Math.floor(ply/2)+(ply%2?'… ':'. ')
  return '<button data-path="'+i+'" class="branch '+(i===pathIndex?'current':'')+'"><b>'+(i?'Variation '+i:'Main line')+'</b><span class="name">'+(path.length?number+path.slice(k).join(' '):'Starting position')+'</span></button>'
 }).join('')
}
function paintArrows(){
 $('#board .arrowLayer')?.remove()
 if(mode!=='analysis'||!pvConfig.arrows||!running||selected||shownFen!==fen()||!pvLines.length)return
 $('#board').insertAdjacentHTML('beforeend',arrowLayer(pvLines,flipped,highlight))
}
function paintLines(){
 if(mode!=='analysis')return
 const list=$('#pvList')
 if(!list)return
 $('#pvStatus').textContent=phase
 const old=[...list.querySelectorAll('.pvMoves')].map(x=>x.scrollLeft)
 list.innerHTML=pvLines.length?variationRows(fen(),pvLines,score):
  '<p class="emptyPV">'+(phase==='Engine unavailable'?'<button class="soft" data-do="retryStudy">Retry engine</button>':!running?'Turn on the engine to see suggested moves.':phase)+'</p>'
 list.querySelectorAll('.pvMoves').forEach((x,i)=>x.scrollLeft=old[i]||0)
 paintArrows()
}
function requestStudy(){
 const id=studyId()
 if(positionId===id){paintLines();return}
 pvEngine?.cancel()
 positionId=id;shownFen=fen();pvLines=[];highlight=-1;delayed=null
 const start=study.start,sequence=study.details.slice(0,study.at).map(m=>m.lan)
 const pos=new Chess(start)
 for(const m of sequence)pos.move(m)
 study.evals[study.at]=null
 if(pos.isGameOver()){
  const mate=pos.isCheckmate()
  phase=mate?'Checkmate':pos.isStalemate()?'Stalemate':pos.isThreefoldRepetition()?'Draw by repetition':pos.isInsufficientMaterial()?'Insufficient material':'Draw'
  study.evals[study.at]={mate:mate?0:null,cp:mate?(pos.turn()==='w'?-10000:10000):0}
  paintGauge(study.evals[study.at]);paintLines();return
 }
 paintGauge(null)
 if(!running){phase='Engine off';paintLines();return}
 phase=pvEngine?.initialized?'Evaluating…':'Loading engine…';paintLines()
 const fail=()=>{
  if(mode!=='analysis')return
  pvEngine?.stop();pvEngine=null;phase='Engine unavailable';pvLines=[];paintLines()
 }
 try{
  if(!pvEngine)pvEngine=new MultiPV(pvConfig.engine,percent=>{
   if(mode==='analysis'&&running&&!pvLines.length&&$('#pvStatus'))$('#pvStatus').textContent='Loading '+percent+'%'
  },fail)
  pvEngine.request(start,sequence,shownFen,pvConfig.count,pvConfig.depth,(lines,done)=>{
   if(mode!=='analysis'||positionId!==id)return
   if(!lines.length){if(done)fail();return}
   const update=()=>{
    if(mode!=='analysis'||positionId!==id)return
    pvLines=lines
    phase='Depth '+lines[0].depth+' / '+pvConfig.depth+(done?'':' · Searching')
    study.evals[study.at]=lines[0]
    paintGauge(lines[0]);paintLines()
   }
   if(highlight>=0)delayed=update
   else update()
  })
 }catch{fail()}
}
function studyPanel(g){
 const turn=fen().split(' ')[1]
 const list=studyTab==='moves'?moves(g)||'<div class="studyTip">Move a piece or select a move in an engine line to start exploring.</div>':variations()
 let opening=''
 for(let i=g.at;i>=0;i--){
  const n=book?.names[key(g.fens[i])]
  if(n!=null){opening=book.lines[n];break}
 }
 return `<div class="title studyTitle"><h1>Analysis board</h1>
 <div class="flex"><button data-do="studyLoad" title="Load a position or game">${icon('upload')} Load</button>${btn('studyReset','rotate-ccw','New board')}</div></div>
 <div class="engineControls">
 <div class="engineRow">${icon('cpu')}<select id="pvEngine" aria-label="Analysis engine">${Object.entries(engines).map(([k,name])=>'<option value="'+k+'" '+(pvConfig.engine===k?'selected':'')+'>'+name+'</option>').join('')}</select>
 <button class="switch" role="switch" aria-checked="${running}" data-do="toggleStudy" aria-label="Analysis engine on or off" title="${running?'Turn engine off':'Turn engine on'}"></button></div>
 <div class="pvControls">
 <label title="Number of principal variations">MultiPV ${select('pvCount',{1:'1 line',2:'2 lines',3:'3 lines',4:'4 lines',5:'5 lines'},pvConfig.count)}</label>
 <label>Depth ${select('pvDepth',{12:'12',15:'15',18:'18',21:'21',24:'24'},pvConfig.depth)}</label>
 <label><input type="checkbox" id="pvArrows" ${pvConfig.arrows?'checked':''}> Arrows</label></div>
 <div class="studyStatus"><span>${color(turn)}${names[turn]} to move</span><span id="pvStatus"></span></div>
 </div>
 <div id="pvList" aria-label="Engine lines"></div>
 <div class="opening studyOpening">${opening?'<span class="eco">'+opening[0]+'</span><span class="name" title="'+esc(opening[1])+'">'+esc(opening[1])+'</span>':g.start===DEFAULT_POSITION&&!g.at?'Starting position':'Position'}${btn('studyExplore','book-open','Explore openings from this position','push')}</div>
 <div class="tabs"><button data-do="studyMoves" class="${studyTab==='moves'?'active':''}">Moves</button><button data-do="studyBranches" class="${studyTab==='paths'?'active':''}">Variations (${paths.length-1})</button>${btn('studyMenu','ellipsis','Analysis options','push')}</div>
 <div class="scroller moves">${list}</div>${navrow(g)}`
}
function loadPositionDialog(){
 dialog('Load a position or game',`<div class="stack"><button data-do="studyReview">${icon('chart-no-axes-combined')}<span>Current review<small>${esc(review.title)} · Move ${Math.ceil(review.at/2)}</small></span></button>
 <button data-do="library">${icon('history')}My games and Chess.com</button></div>
 <label class="studyLabel">FEN or PGN<textarea rows="4" id="notation" placeholder="Paste a position or game here"></textarea></label>
 <p class="error" id="notationError"></p><button data-do="studyNotation" class="primary wide">Load on board</button>`)
}
function parsePosition(){
 const input=$('#notation').value.trim()
 try{
  if(input.split(/\s/)[0].split('/').length===8){
   const c=new Chess(input)
   if(c.isAttacked(c.findPiece({type:'k',color:c.turn()==='b'?'w':'b'})[0],c.turn()))throw Error()
   loadStudy({start:c.fen()})
  }else{
   const c=new Chess();c.loadPgn(input)
   if(!c.history().length)throw Error()
   const h=c.getHeaders()
   loadStudy({moves:c.history(),start:h.FEN,w:h.White==='?'?'White':h.White,b:h.Black==='?'?'Black':h.Black})
  }
 }catch{$('#notationError').textContent='Check the position or moves and enter a valid FEN or PGN.'}
}
function studyMenu(){
 dialog('Analysis options','<div class="stack"><button data-do="copy">'+icon('copy')+'Copy position (FEN)</button><button data-do="studyPGN">'+icon('download')+'Download this line (PGN)</button><button data-do="studyToReview" '+(!study.moves.length?'disabled':'')+'>'+icon('chart-no-axes-combined')+'Review this line</button><button data-do="studyLoad">'+icon('upload')+'Load FEN or PGN</button></div><p class="helper">Scores are from White’s perspective. Each arrow shows the first move of its matching line. Select a move to play up to it. Full Stockfish 19 downloads about 80 MB on first use.</p>')
}
function pvHover(e){
 if(mode!=='analysis')return
 const row=e.target.closest('.pvRow')
 const next=row?Number(row.dataset.rank):-1
 if(next===highlight)return
 highlight=next
 if(highlight<0&&delayed){const fn=delayed;delayed=null;fn()}
 else paintArrows()
}
document.addEventListener('pointerover',e=>{if(e.pointerType==='mouse')pvHover(e)})
document.addEventListener('pointerout',e=>{
 if(highlight>=0&&!e.relatedTarget?.closest?.('.pvRow'))pvHover({target:document.body})
})

function panel(keep=false){
 const old=$('.scroller')?.scrollTop
 const g=game()
 $('#panel').innerHTML=mode==='review'?reviewPanel(g):mode==='play'?playPanel(g):mode==='analysis'?studyPanel(g):explorePanel(g)
 if(mode==='analysis')requestStudy()
 const sc=$('.scroller'),current=$('.current')
 if(keep&&old!=null)sc.scrollTop=old
 else if(current&&mode!=='explore')sc.scrollTop=current.getBoundingClientRect().top-sc.getBoundingClientRect().top-sc.clientHeight/2+19
 if(mode==='explore'){
  if(current)$('.trail').scrollLeft=current.offsetLeft-$('.trail').offsetLeft-120
  loadLive()
 }
}
function render(){
 $('#nav').innerHTML=[['play','swords','Play'],['review','chart-no-axes-combined','Game Review'],['analysis','cpu','Analysis'],['explore','book-open','Openings']].map(([id,i,l])=>'<button data-do="'+id+'" class="'+(mode===id?'active':'')+'">'+icon(i)+l+'</button>').join('')
 document.title='Rookwise • '+$('#nav .active').textContent
 draw();panel()
}
function stop(){clearInterval(timer);timer=null}
function go(i,auto=false){
 if(!auto)stop()
 const g=game()
 g.at=Math.min(g.moves.length,Math.max(0,i));selected=''
 if(g.at===g.moves.length)stop()
 if(g.at)sound(g.details[g.at-1].captured)
 draw();panel()
}
function changeMode(m){
 if(mode==='analysis'&&m!=='analysis')stopStudy()
 if(m==='analysis'){
  analysis?.stop();analysis=null
  if(bot&&!thinking)stopBot()
 }
 if(m==='analysis'||window.location.hash==='#analysis'){
  window.history.replaceState(null,'',window.location.pathname+window.location.search+(m==='analysis'?'#analysis':''))
 }
 stop();selected='';mode=m;flipped=mode==='analysis'?studyFlip:mode==='play'?play.ai==='w':mode==='review'&&review.side==='b'
 render()
 if(mode==='play')engineMove()
 if(mode==='review'&&!analysis&&!review.error&&review.evals.length<review.fens.length)analyze()
}
function append(g,m){
 const c=new Chess(g.start)
 g.moves=g.moves.slice(0,g.at)
 g.moves.forEach(a=>c.move(a))
 let detail=c.move(m)
 g.moves.push(detail.san)
 g.details=g.details.slice(0,g.at);g.details.push(detail)
 g.fens=g.fens.slice(0,g.at+1);g.fens.push(c.fen());g.position=c
 g.at++;g.result=c.isCheckmate()?(c.turn()==='w'?'0-1':'1-0'):c.isDraw()?'1/2-1/2':'*'
 sound(detail.captured)
}
function playMove(m){
 stop();selected=''
 if(mode==='analysis'){studyMove([m]);return}
 if(mode==='review'){
  const g=review,detail=g.details[g.at]
  if(detail&&m.from===detail.from&&m.to===detail.to&&detail.promotion===m.promotion){go(g.at+1);return}
  const alt=prepare({title:'Analysis line',start:g.start,moves:g.moves.slice(0,g.at),w:g.w,b:g.b,side:g.side,engine:g.engine,evals:g.evals.slice(0,g.at+1)})
  append(alt,m);original??=g;openReview(alt,true);return
 }
 if(mode==='play'&&play.at!==play.moves.length){toast('Return to the latest move to continue.');draw();return}
 append(game(),m);draw();panel()
 if(mode==='play'){savePlay();engineMove()}
}
function choose(s){
 const c=new Chess(fen())
 if(mode==='play'&&(play.result!=='*'||thinking||play.ai===c.turn()||play.at!==play.moves.length)){
  if(play.at!==play.moves.length)go(play.moves.length)
  else if(play.result!=='*')toast('The game has ended. Start a new game to play again.')
  return
 }
 if(selected&&s!==selected){
  const m=c.moves({square:selected,verbose:true}).find(m=>m.to===s)
  if(m?.promotion){dialog('Promote pawn',['q','r','b','n'].map(p=>'<button class="promote" data-promote="'+p+s+'" title="'+pieces[p]+'">'+piece(p,c.turn())+'</button>').join(''));return}
  if(m){playMove({from:selected,to:s});return}
 }
 selected=c.get(s)?.color===c.turn()&&selected!==s?s:''
 draw()
}
let drag
$('#board').addEventListener('pointerdown',e=>{
 const sq=e.target.closest('[data-square]')
 if(!sq||e.button!==0||!sq.querySelector('img'))return
 if(new Chess(fen()).get(sq.dataset.square)?.color!==new Chess(fen()).turn())return
 drag={s:sq.dataset.square,x:e.clientX,y:e.clientY}
})
document.addEventListener('pointermove',e=>{
 if(!drag)return
 if(!drag.img&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>7){
  if(selected!==drag.s)choose(drag.s)
  if(selected!==drag.s){drag=null;return}
  const img=$('[data-square="'+drag.s+'"] img')
  drag.img=img.cloneNode();drag.img.className='drag';drag.img.width=img.offsetWidth;img.style.opacity=.25;document.body.append(drag.img)
 }
 if(drag?.img){drag.img.style.left=e.clientX+'px';drag.img.style.top=e.clientY+'px'}
})
function drop(e){
 if(drag?.img){
  drag.img.remove()
  const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-square]')
  if(e.type==='pointerup'&&target&&target.dataset.square!==drag.s){lastBoard='';choose(target.dataset.square)}
  else draw()
 }
 drag=null
}
document.addEventListener('pointerup',drop);document.addEventListener('pointercancel',drop)
function savePlay(){const {w,b,moves,ai,result,level,engine}=play;save('play',{w,b,moves,ai,result,level,engine})}
let bot=null
function stopBot(){bot?.stop();thinking=bot=null}
async function engineMove(){
 if(thinking||play.ai!==play.position.turn()||play.result!=='*')return
 const g=play
 g.engineError=false
 if(!bot)bot=new Engine(g.engine,p=>{if(thinking===sf&&mode==='play'){g.percent=p;panel(true)}})
 const sf=thinking=bot
 if(mode==='play')panel()
 try{
  const a=await sf.search(g.position.fen(),g.level===20?15:g.level===0?5:10,g.level)
  await new Promise(r=>setTimeout(r,280))
  if(thinking!==sf||g!==play)return
  g.percent=null;append(g,a.pv[0]);savePlay()
 }catch{if(thinking===sf){g.engineError=true;toast('Engine unavailable. Retry or choose another engine.')}}
 finally{if(thinking===sf){thinking=null;if(g.engineError||g.result!=='*')stopBot();if(mode==='play'){stop();render()}}}
}
function openReview(g,variation=false){
 if(!variation)original=null
 if(g.engine!==options.engine){g.engine=options.engine;g.evals=[];g.error=false;g.percent=0}
 if(bot&&!thinking)stopBot()
 analysis?.stop();analysis=null;review=g;tab='moves';hint=false
 changeMode('review')
}
async function analyze(){
 const g=review
 if(g.evals.length>=g.fens.length)return
 const sf=analysis=new Engine(g.engine,p=>{
  if(analysis===sf){g.percent=p;if(mode==='review')panel(true)}
 })
 let last=0
 try{
  for(let i=g.evals.length;i<g.fens.length;i++){
   let a=await sf.search(g.fens[i],options.depth)
   if(sf!==analysis)return
   if(i===g.moves.length&&g.position.isDraw())a={cp:0,pv:[],mate:null}
   g.evals.push(a)
   if(i===g.fens.length-1)saveAccuracy(g)
   if(mode==='review'&&(performance.now()-last>240||i===g.fens.length-1)){
    last=performance.now();panel(true);if(!drag)draw()
   }
  }
 }catch{if(analysis===sf){g.error=true;if(mode==='review')panel(true)}}
 finally{if(sf===analysis){sf.stop();analysis=null}}
}
function dialog(title,body){
 stopHistory();stop();modal.innerHTML='<div class="title"><h2>'+title+'</h2>'+btn('close','x','Close')+'</div>'+body
 if(!modal.open)modal.showModal()
}
function select(id,items,now){return '<select id="'+id+'">'+Object.entries(items).map(([v,n])=>'<option value="'+v+'" '+(v==now?'selected':'')+'>'+n+'</option>').join('')+'</select>'}
function engineChoice(){
 dialog('Review engine','<p>Choose an engine to reanalyze this game and use for future reviews.</p><div class="stack engineList">'+Object.entries(engines).map(([key,name])=>'<button data-do="'+(key==='lite'?'useLite':'useFull')+'">'+icon('cpu')+'<span>'+name+'<small>'+(key==='full'?'Full neural network · 80 MB download':'Lightweight network · 1.8 MB download')+'</small></span>'+(review.engine===key?icon('check'):'')+'</button>').join('')+'</div>')
}
function switchEngine(version){
 options.engine=version;save('settings',options);modal.close()
 openReview({...review,engine:version,evals:[],percent:0,error:false},!!original)
}
function settings(){
 dialog('Settings',`<label class="control">Board theme ${select('theme',Object.fromEntries(Object.keys(themes).map(k=>[k,k])),options.theme)}</label>
 <label class="control">Coordinates <input type="checkbox" id="coords" ${options.coords?'checked':''}></label>
 <label class="control">Move sounds <input type="checkbox" id="sound" ${options.sound?'checked':''}></label>
 <label class="control">Review engine ${select('engine',engines,options.engine)}</label>
 <p class="helper">Changing engines restarts analysis. Full Stockfish 19 downloads about 80 MB on first use.</p>
 <label class="control">Review depth ${select('depth',{9:'9 · Quick',12:'12 · Standard',15:'15 · Deep'},options.depth)}</label>
 <p class="helper">Depth applies to new reviews. To update an existing game, choose Reanalyze in Game options.</p>
 <button class="wide soft" data-do="about">${icon('info')}About Rookwise</button><button class="primary wide" data-do="close">Done</button>`)
}
function setupDialog(){
 dialog('New game',`<label class="control">Opponent ${select('kind',{...engines,local:'Friend on this device'},setup.kind==='bot'?options.engine:setup.kind)}</label><div id="botSetup" ${setup.kind==='local'?'hidden':''}>
 <p class="helper">Full Stockfish 19 downloads about 80 MB on first use.</p><label class="control">Play as ${select('side',{w:'White',b:'Black',random:'Random'},setup.side)}</label>
 <label class="control">Strength ${select('level',{0:'Beginner',6:'Intermediate',13:'Advanced',20:'Expert'},setup.level)}</label></div>
 <button class="primary wide" data-do="begin">Start game</button>`)
}
function gameDialog(view,body){
 const tabs=[['library','Saved'],['history','Chess.com']]
 dialog('My games','<div class="importTabs">'+tabs.map(([id,title])=>'<button data-do="'+id+'" class="'+(view===id?'chosen':'')+'">'+title+'</button>').join('')+'</div><button class="soft wide importShortcut" data-do="import">'+icon('upload')+'Import game</button><section id="imports">'+body+'</section>')
}
function historyDialog(){
 gameDialog('history','')
 historyPanel($('#imports'),read('username',''),name=>save('username',name),importPGN)
}
modal.addEventListener('close',stopHistory)
function pgnDialog(){
 dialog('Import game',`<button class="wide soft" data-do="history">${icon('history')}Find a Chess.com game</button>
 <p>Paste a single PGN or choose a file to ${mode==='analysis'?'load it on the analysis board':'review it with Stockfish'}.</p>
 <textarea id="pgn" rows="8" placeholder="1. e4 e5 2. Nf3 Nc6 …" aria-label="PGN moves"></textarea><p class="error"></p>
 <input type="file" hidden accept=".pgn,.txt" id="file">
 <div class="actions"><button class="soft wide" data-do="upload">${icon('file-up')}Choose file</button><button class="primary wide" data-do="parse">${mode==='analysis'?'Load on board':'Review game'}</button></div>`)
}
const keyOf=g=>g.sourceId||JSON.stringify([g.w,g.b,g.moves,g.start])
function saveAccuracy(g){
 if(g.sample!=null||original)return
 const id=keyOf(g),saved=library.find(item=>keyOf(item)===id)
 if(!saved)return
 saved.accuracy=accuracy(g)
 save('library',library)
 const row=$('.savedList [data-game="'+library.indexOf(saved)+'"] .savedAccuracy')
 if(row)row.innerHTML=scorePair(saved)
}
function remember(data){
 const id=keyOf(data),previous=library.find(g=>keyOf(g)===id)
 if(previous?.accuracy)data.accuracy=previous.accuracy
 library=library.filter(g=>keyOf(g)!==id)
 library.unshift(data);library=library.slice(0,100);save('library',library)
}
function importPGN(raw,meta={}){
  let c=new Chess()
  c.loadPgn(raw)
  const h=c.getHeaders(),moves=c.history()
  if(!moves.length)throw Error()
  const player=(s,d)=>!s||s==='?'?d:s
  const w=player(h.White,'White'),b=player(h.Black,'Black')
  const data={...meta,w,b,title:w+' vs '+b,moves,start:h.FEN||DEFAULT_POSITION,result:['1-0','0-1','1/2-1/2'].includes(h.Result)?h.Result:c.isCheckmate()?(c.turn()==='w'?'0-1':'1-0'):c.isDraw()?'1/2-1/2':'*',at:meta.side==='b'&&moves.length>1?2:1}
  const game=prepare(data)
  remember(data);modal.close()
  if(mode==='analysis')loadStudy(data,meta.side==='b')
  else openReview(game)
}
function parse(){
 try{importPGN($('#pgn').value.trim())}catch{$('.error').textContent='Could not read this game. Check the PGN and move order, then try again.'}
}
const savedGames=()=>[...library,...sampleGames]
function scorePair(g){
 const scores=g.sample!=null?accuracy(prepare(g)):g.accuracy
 if(!scores)return ''
 return '<small>Accuracy</small>'+['w','b'].map(c=>`<span aria-label="${names[c]} accuracy ${esc(scores[c])}">${color(c)}${esc(scores[c])}</span>`).join('')
}
function libraryDialog(){
 const rows=savedGames().map((g,i)=>`<button data-game="${i}">
  ${icon(g.sample!=null?'book-marked':'history')}
  <span class="name">${esc(g.title)}<small>${esc(g.place||'Saved on this device')} · ${Math.ceil(g.moves.length/2)} moves</small></span>
  <span class="savedAccuracy" title="Accuracy · White / Black">${scorePair(g)}</span>
 </button>`).join('')
 gameDialog('library',`<input type="search" id="savedSearch" placeholder="Search saved games and classics" aria-label="Search saved games">
 <div class="stack savedList">${rows}</div><p class="helper" id="noSaved" hidden>No matching games.</p>`)
 $('#savedSearch').oninput=e=>{
  const q=e.target.value.toLowerCase()
  const games=$$('.savedList button')
  games.forEach(b=>b.hidden=!b.textContent.toLowerCase().includes(q))
  $('#noSaved').hidden=games.some(b=>!b.hidden)
 }
}
function search(q=''){
 q=q.toLowerCase().trim()
 $('.searchresults').innerHTML=book.lines.map(([eco,name,m],i)=>({eco,name,m,i})).filter(x=>(x.name+' '+x.eco+' '+x.m).toLowerCase().includes(q)).sort((a,b)=>a.m.length-b.m.length).slice(0,80).map(x=>'<button data-line="'+x.i+'"><div>'+esc(x.eco+' · '+x.name)+'<small>'+esc(x.m)+'</small></div></button>').join('')||'<p>No lines found. Try a different name or ECO code.</p>'
}
function exportGame(review){
 const c=review.position
 c.setHeader('White',review.w);c.setHeader('Black',review.b);c.setHeader('Event',review.title);c.setHeader('Result',review.result)
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([c.pgn()],{type:'application/x-chess-pgn'}));a.download='rookwise.pgn';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)
}
const actions={
 analysis:()=>changeMode('analysis'),
 studyHere:()=>loadStudy(game(),flipped),
 studyReview:()=>loadStudy(review,review.side==='b'),
 studyReset:()=>loadStudy(),
 studyLoad:loadPositionDialog,studyNotation:parsePosition,studyMenu,
 studyMoves:()=>{studyTab='moves';panel()},studyBranches:()=>{studyTab='paths';panel()},
 toggleStudy:()=>{running=!running;stopStudy();panel(true)},
 retryStudy:()=>{stopStudy();panel(true)},
 studyExplore:()=>{explore=prepare({start:study.start,moves:study.moves.slice(0,study.at)});changeMode('explore')},
 studyPGN:()=>{modal.close();exportGame({...study,title:'Rookwise analysis'})},
 studyToReview:()=>{modal.close();openReview(prepare({title:'Analysis line',start:study.start,w:study.w,b:study.b,moves:[...study.moves],at:study.at,result:study.result}))},
 close:()=>modal.close(),settings,engineChoice,useFull:()=>switchEngine('full'),useLite:()=>switchEngine('lite'),retryBot:engineMove,history:historyDialog,setup:setupDialog,import:pgnDialog,parse,library:libraryDialog,upload:()=>$('#file').click(),
 about:()=>dialog('About Rookwise',`<div class="stack"><p>Both Stockfish 19 engines run locally in one browser thread. The classic games were initially evaluated with Lite at depth 15. Chess.com searches request public games directly from its API. Move labels and accuracy are Rookwise estimates. The Opera Game includes authored notes.</p>
 <p>Opening names come from <a href="https://github.com/lichess-org/chess-openings" target="_blank">Lichess chess-openings</a>. Local statistics cover the first 11 moves of 53,104 games from 15 <a href="https://www.pgnmentor.com/files.html" target="_blank">PGN Mentor</a> player collections. Selecting Lichess Masters sends the opening moves to the Lichess explorer.</p>
 <p>Use the left and right keys to step, space to play or pause, and F to flip the board. Imports and games are saved on this device.</p>
 <p><a href="https://github.com/nmrugg/stockfish.js/tree/v19.0.2" target="_blank">Stockfish.js 19.0.2 source</a> · <a href="assets/GPL.txt">GPL v3</a> · <a href="assets/chess-license.txt">chess.js</a> · <a href="assets/lucide-license.txt">Lucide</a> · <a href="assets/inter-license.txt">Inter</a></p></div>`),
 play:()=>changeMode('play'),review:()=>changeMode('review'),explore:()=>changeMode('explore'),
 sound:()=>{options.sound=!options.sound;save('settings',options);draw();sound()},
 flip:()=>{flipped=!flipped;if(mode==='analysis')studyFlip=flipped;draw()},focus:()=>{document.body.classList.toggle('focus');draw()},
 moves:()=>{tab='moves';panel()},keyMoves:()=>{tab='key';panel()},summary:()=>{tab='summary';panel()},hint:()=>{hint=!hint;panel()},
 first:()=>go(0),last:()=>go(game().moves.length),prev:()=>go(game().at-1),next:()=>go(game().at+1),
 auto:()=>{if(timer)stop();else{if(game().at===game().moves.length)go(0);timer=setInterval(()=>go(game().at+1,true),1350)}panel()},
 menu:()=>dialog('Game options','<div class="stack"><button data-do="library">'+icon('history')+'My games</button><button data-do="import">'+icon('upload')+'Import game</button><button data-do="reanalyze">'+icon('refresh-cw')+'Reanalyze at depth '+options.depth+'</button><button data-do="download">'+icon('download')+'Download PGN</button><button data-do="copy">'+icon('copy')+'Copy position (FEN)</button><button data-do="fromHere">'+icon('book-open')+'Explore this position</button></div>'),
 copy:async()=>{modal.close();try{await navigator.clipboard.writeText(fen());toast('Position copied')}catch{dialog('Copy position','<textarea readonly>'+esc(fen())+'</textarea>')}},
 download:()=>{exportGame(review);modal.close()},
 fromHere:()=>{modal.close();explore=prepare({start:review.start,moves:review.moves.slice(0,review.at)});changeMode('explore')},
 original:()=>openReview(original),
 reanalyze:()=>{modal.close();openReview({...review,evals:[],percent:0,error:false},!!original)},
 reset:()=>{explore=prepare();changeMode('explore')},
 search:()=>{if(!book)return toast('Opening book is loading.');dialog('Find an opening','<input id="query" type="search" placeholder="Name, moves or ECO code" aria-label="Find an opening"><div class="searchresults stack"></div>');search();$('#query').focus()},
 begin:()=>{
  setup={kind:$('#kind').value,side:$('#side').value,level:+$('#level').value}
  const side=setup.side==='random'?(Math.random()<.5?'w':'b'):setup.side,ai=setup.kind==='local'?null:side==='w'?'b':'w'
  stopBot()
  play=prepare(ai?{ai,engine:setup.kind,level:setup.level,[ai]:engines[setup.kind],[side]:'You'}:{})
  savePlay();modal.close();changeMode('play')
 },
 reviewPlay:()=>{
  const data={w:play.w,b:play.b,start:play.start,moves:[...play.moves],at:1,title:play.w+' vs '+play.b,result:play.result}
  remember(data);openReview(prepare(data))
 },
 undo:()=>{
  stopBot();stop()
  const n=play.ai&&play.position.turn()!==play.ai?2:1
  if(play.moves.length<n){toast('No move to take back.');return}
  play=prepare({moves:play.moves.slice(0,-n),ai:play.ai,engine:play.engine,w:play.w,b:play.b,level:play.level})
  savePlay();render();engineMove()
 },
 resign:()=>dialog('Resign game?','<p>The game will end and you can review your moves.</p><button class="wide primary" data-do="confirmResign">Resign</button>'),
 confirmResign:()=>{stopBot();play.result=(play.ai?play.ai==='b':play.position.turn()==='w')?'0-1':'1-0';modal.close();savePlay();go(play.moves.length)}
}
function chartIndex(el,x){return Math.round(Math.min(1,Math.max(0,(x-el.getBoundingClientRect().left)/el.clientWidth))*review.moves.length)}
document.addEventListener('click',e=>{
 const t=e.target.closest('button,.graph')
 if(!t||t.disabled)return
 const d=t.dataset
 if(d.do){actions[d.do]();return}
 if(d.at){go(+d.at);return}
 if(d.square){choose(d.square);return}
 if(d.promote){modal.close();playMove({from:selected,to:d.promote.slice(1),promotion:d.promote[0]});return}
 if(d.game){
  modal.close()
  const data=savedGames()[+d.game]
  if(mode==='analysis')loadStudy(data,data.side==='b')
  else openReview(prepare({...data}))
  return
 }
 if(d.variation!==undefined){
  const line=pvLines[+d.variation]
  if(line&&shownFen===fen()){stop();selected='';studyMove(line.pv.slice(0,+d.plies))}
  return
 }
 if(d.path!==undefined){choosePath(+d.path);return}
 if(d.san){playMove(d.san);return}
 if(d.line){modal.close();explore=prepare({moves:book.lines[d.line][2].split(' ')});changeMode('explore');return}
 if(t.matches('.graph'))go(chartIndex(t,e.clientX))
})
document.addEventListener('mouseover',e=>{
 const el=e.target.closest('.graph')
 if(!el&&$('.graph output'))$('.graph output').hidden=true
})
document.addEventListener('mousemove',e=>{
 const el=e.target.closest('.graph');if(!el)return
 const i=chartIndex(el,e.clientX),o=el.querySelector('output')
 o.textContent=(review.moves[i-1]||'Start')+'  '+score(review.evals[i])
 o.hidden=false;o.style.left='clamp(55px,'+100*i/review.moves.length+'%,calc(100% - 55px))'
})
document.addEventListener('input',e=>{if(e.target.id==='query')search(e.target.value)})
document.addEventListener('change',async e=>{
 const t=e.target
 if(['pvCount','pvDepth','pvEngine','pvArrows'].includes(t.id)){
  if(t.id==='pvArrows'){pvConfig.arrows=t.checked;paintArrows()}
  else{
   if(t.id==='pvEngine'){stopStudy();pvConfig.engine=t.value;running=true}
   else if(t.id==='pvCount')pvConfig.count=Number(t.value)
   else pvConfig.depth=Number(t.value)
   requestStudy()
  }
  save('multiPV',pvConfig);return
 }
 if(t.id==='file'&&t.files[0])$('#pgn').value=await t.files[0].text()
 if(t.id==='database'){database=t.value;liveKey=null;panel()}
 if(t.id==='kind')$('#botSetup').hidden=t.value==='local'
 if(Object.hasOwn(options,t.id)){
  options[t.id]=t.type==='checkbox'?t.checked:t.id==='depth'?+t.value:t.value
  save('settings',options);setTheme()
  if(t.id==='engine'){
   if(mode==='review')openReview({...review,evals:[],error:false},!!original)
   else {analysis?.stop();analysis=null;review.evals=[];review.engine=options.engine;review.error=false;review.percent=0;if(mode!=='analysis')analyze()}
  }
  draw()
 }
})
document.addEventListener('keydown',e=>{
 if(modal.open||e.target.matches('input,textarea,select')||e.ctrlKey||e.metaKey||e.altKey)return
 if(e.key==='Escape'&&document.body.classList.contains('focus'))actions.focus()
 const action={ArrowRight:'next',ArrowLeft:'prev',Home:'first',End:'last',f:'flip',F:'flip',' ':'auto'}[e.key]
 if(action&&!(e.key===' '&&e.target.matches('button'))){e.preventDefault();actions[action]()}
})
modal.addEventListener('click',e=>{
 const r=modal.getBoundingClientRect()
 if(e.target===modal&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))modal.close()
})
setTheme()
$$('i[data-icon]').forEach(i=>i.outerHTML=icon(i.dataset.icon))
sampleGames=await (await fetch('games.json')).json()
review=prepare(sampleGames[0]);explore=prepare();play=prepare({engine:'lite',...read('play',{w:'You',b:engines[options.engine],engine:options.engine,ai:'b',level:6})});if(play.ai)play[play.ai]=engines[play.engine]
if(window.location.hash==='#analysis')changeMode('analysis')
else if(options.engine==='full')openReview(review)
else render()
window.addEventListener('hashchange',()=>{if(window.location.hash==='#analysis')changeMode('analysis')})
try{
 const r=await fetch('book.bin')
 book=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json()
 if(mode!=='play')panel(true)
}catch{toast('Opening book could not load. Reload the page to retry.')}
