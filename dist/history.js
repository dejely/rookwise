const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const label=s=>s.charAt(0).toUpperCase()+s.slice(1)
const monthName=m=>new Date(m.replace('/','-')+'-01T12:00:00Z').toLocaleString('en',{year:'numeric',month:'long',timeZone:'UTC'})
const stamp=t=>new Date(t*1000).toISOString().slice(0,10)
const norm=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
const choices=(items,current)=>items.map(([v,name])=>'<option value="'+esc(v)+'" '+(current===v?'selected':'')+'>'+esc(name)+'</option>').join('')
const filters={q:'',speed:'',color:'',result:''}
let user='',months=[],period='',cache=new Map(),controller
function entry(g,user){
 if(g.rules!=='chess'||!g.pgn||!g.white||!g.black||!Number.isFinite(g.end_time))return
 const white=g.white.username.toLowerCase()===user,other=white?g.black:g.white
 const outcome=g.white.result==='win'?(white?'Win':'Loss'):g.black.result==='win'?(white?'Loss':'Win'):'Draw'
 const eco=(g.pgn.match(/\[ECO "([^"]+)"/)||[])[1]||''
 const url=g.eco||g.pgn.match(/\[ECOUrl "([^"]+)"/)?.[1]||''
 const opening=url.split('/').pop().split('...')[0].replace(/-/g,' ')
 const date=stamp(g.end_time),speed=g.time_class||'',id=g.url?.split('/').pop()||''
 const text=norm([other.username,eco,opening,id,date,g.uuid,g.time_control].join(' '))
 return {date,speed,white,other:other.username,rating:other.rating,opening,eco,outcome,id,text,time:g.end_time,control:g.time_control,
  raw:g.pgn.replace(/\{\s*\[%clk [^}]*\}/g,'').replace(/\d+\.\.\.\s*/g,'')}
}
function clock(value){
 const m=/^(\d+)(\+\d+)?$/.exec(value)
 if(!m)return value
 const mins=Number(m[1])/60
 return (Number.isInteger(mins)?mins:Math.round(mins*10)/10)+(m[2]||' min')
}
async function get(path,signal){
 const r=await fetch('https://api.chess.com/pub/player/'+encodeURIComponent(user)+'/games/'+path,
  {credentials:'omit',signal:AbortSignal.any&&AbortSignal.timeout?AbortSignal.any([signal,AbortSignal.timeout(25000)]):signal})
 if(r.status===404)throw Error('No public archive found. Check your username or choose another month.')
 if(r.status===429)throw Error('Chess.com is limiting requests. Try again later or import a PGN.')
 if(!r.ok)throw Error()
 return r.json()
}
export function stopHistory(){controller?.abort();controller=null}
export function historyPanel(root,username,remember,review){
 stopHistory()
 const el=id=>root.querySelector('#'+id)
 let busy=false,limit=30,shown=[],message=''
 root.innerHTML=`<form id="account">
 <input id="handle" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="50" required aria-label="Chess.com username" placeholder="Chess.com username" value="${esc(user||username)}">
 <button class="primary" id="fetchGames">Find games</button></form>
 <p class="historyHelp">Search your public standard games by username. No password needed.</p>
 <div id="archives" hidden>
 <div class="scope"><select id="period" aria-label="Game month"></select><button id="refresh" class="soft">Refresh</button></div>
 <input id="lookup" type="search" aria-label="Search Chess.com games" placeholder="Opponent, opening, ECO, date or game ID" value="${esc(filters.q)}">
 <div class="filterRow">
 <select id="speed" aria-label="Time class">${choices([['','All speeds'],...['bullet','blitz','rapid','daily'].map(x=>[x,label(x)])],filters.speed)}</select>
 <select id="color" aria-label="Your color">${choices([['','Both colors'],['w','White'],['b','Black']],filters.color)}</select>
 <select id="result" aria-label="Result">${choices([['','All results'],['Win','Wins'],['Loss','Losses'],['Draw','Draws']],filters.result)}</select>
 </div></div>
 <div id="historyStatus" role="status"></div>
 <div id="archiveFallback" hidden><label>Look up a month directly<input type="month" aria-label="Archive month" id="fallbackMonth" value="${new Date().toISOString().slice(0,7)}"></label><button class="soft" id="direct">Look up</button></div>
 <div id="matches"></div>`
 function status(text,error=false){
  el('historyStatus').className=error?'error':''
  el('historyStatus').textContent=text
 }
 function setBusy(value){
  busy=value
  el('fetchGames').textContent=busy?'Stop':user&&user===el('handle').value.toLowerCase().trim()?'Reload':'Find games'
  el('refresh').disabled=busy
  el('handle').readOnly=busy
 }
 function scope(){
  el('archives').hidden=false
  el('period').innerHTML=choices([...(months.length>1?[['all','All months ('+months.length+')']]:[]),...months.map(m=>[m,monthName(m)])],period)
 }
 function show(){
  let rows=period==='all'?months.flatMap(m=>cache.get(m)||[]):cache.get(period)||[]
  let q=norm(filters.q).split(' ')
  shown=rows.filter(g=>(!filters.speed||g.speed===filters.speed)&&(!filters.color||filters.color===(g.white?'w':'b'))&&(!filters.result||filters.result===g.outcome)&&q.every(t=>g.text.includes(t)))
  let count=shown.length.toLocaleString()+' game'+(shown.length===1?'':'s')
  const more=period==='all'&&months.some(m=>!cache.has(m))
  if(!message)status(count+(more?' · '+months.filter(m=>cache.has(m)).length+' of '+months.length+' months loaded':'')+(busy?' · Loading…':''))
  const list=el('matches')
  list.innerHTML=shown.slice(0,limit).map((g,i)=>`<button class="historyGame" data-pick="${i}" title="Review game against ${esc(g.other)}">
   <span class="color ${g.white?'w':'b'}" title="You played ${g.white?'White':'Black'}"></span>
   <span class="gameInfo"><b>${esc(g.other)} <small>${esc(g.rating)}</small></b>
   <small>${esc([g.eco,g.opening].filter(Boolean).join(' · ')||'Standard chess')}</small></span>
   <span class="gameDate">${esc(g.date)}<small>${esc(label(g.speed)+' · '+clock(g.control))}</small></span>
   <span class="outcome ${g.outcome}">${g.outcome}</span></button>`).join('')+
   (shown.length>limit?'<button class="wide soft" id="moreGames">Show more games</button>':'')+
   (more&&!busy?'<button class="primary wide" id="continueSearch">Load remaining months</button>':'')+
   (!shown.length&&!busy&&!message?'<p class="note">No games match these filters. Try another month or clear your search.</p>':'')
 }
 function fail(e){
  message=e.message?.startsWith('No public')||e.message?.startsWith('Chess.com is')?e.message:'Could not reach Chess.com. Try a specific month, retry later or import a PGN.'
  status(message,true);el('archiveFallback').hidden=false
 }
 async function load({index=false,direct='',refresh=false}={}){
  const handle=index||direct?el('handle').value.trim().toLowerCase():user
  if(!/^[a-z0-9_-]{1,50}$/.test(handle)){status('Enter a Chess.com username using letters, numbers, dashes or underscores.',true);return}
  stopHistory()
  el('handle').value=handle
  const token=controller=new AbortController(),signal=token.signal
  el('archiveFallback').hidden=true
  if(user!==handle||index){
   cache=new Map()
   if(user!==handle){
    for(const k in filters){filters[k]='';el(k==='q'?'lookup':k).value=''}
   }
   user=handle;months=[];period='';el('archives').hidden=true;el('matches').innerHTML=''
  }
  message='';limit=30;el('matches').scrollTop=0;setBusy(true);status('Fetching Chess.com games…')
  try{
   if(direct){
    if(!months.includes(direct))months=[...months,direct].sort().reverse()
    period=direct
   }else if(!months.length){
    const data=await get('archives',signal)
    if(signal.aborted)return
    months=Array.from(new Set(data.archives.map(s=>s.slice(-7)).filter(s=>/^\d{4}\/(0[1-9]|1[0-2])$/.test(s)))).sort().reverse()
    if(!months.length)throw Error('No public games are available for this account.')
    period=months[0]
   }
   scope()
   if(refresh)period==='all'?cache.clear():cache.delete(period)
   show()
   for(const m of period==='all'?months:[period]){
    if(signal.aborted)return
    if(cache.has(m))continue
    let data
    try{data=await get(m,signal)}
    catch(e){
     if(period==='all'&&!signal.aborted&&e.message.startsWith('No public archive')){
      cache.set(m,[])
      continue
     }
     throw e
    }
    if(signal.aborted)return
    const entries=data.games.map(g=>entry(g,user)).filter(Boolean).sort((a,b)=>b.time-a.time)
    cache.set(m,entries);remember(user)
    show()
    if(period==='all')await new Promise(resolve=>setTimeout(resolve,220))
   }
  }catch(e){if(!signal.aborted)fail(e)}
  finally{
   if(token===controller){controller=null;setBusy(false);if(period)show()}
  }
 }
 el('account').onsubmit=e=>{
  e.preventDefault()
  if(busy){stopHistory();setBusy(false);if(period)show();else status('Lookup stopped.');return}
  load({index:true,refresh:true})
 }
 el('handle').oninput=()=>{if(!busy)setBusy(false)}
 el('direct').onclick=()=>{const m=el('fallbackMonth').value;if(m)load({direct:m.replace('-','/'),refresh:true})}
 el('refresh').onclick=()=>load({refresh:true})
 el('period').onchange=e=>{period=e.target.value;el('matches').scrollTop=0;load()}
 for(const k in filters)el(k==='q'?'lookup':k).oninput=e=>{
  filters[k]=e.target.value;limit=30;el('matches').scrollTop=0;show()
 }
 el('matches').onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.id==='moreGames'){limit+=30;show();return}
  if(b.id==='continueSearch'){load();return}
  const g=shown[+b.dataset.pick]
  if(g){
   stopHistory();setBusy(false)
   try{review(g.raw,{place:g.date,sourceId:g.id,side:g.white?'w':'b'})}
   catch{status('This game could not be read. Try another game or import its PGN.',true)}
  }
 }
 if(months.length){scope();setBusy(false);show();if(period!=='all'&&!cache.has(period))load()}
 else if(username&&(!user||user===username))load({index:true})
 else el('handle').focus()
}
