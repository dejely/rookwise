import {Engine, sanLine} from './engine.js'
import {Chess} from './assets/chess.mjs'

// Only publish a complete set of principal variations from a single depth.
// Stockfish may send earlier search results until its final bestmove arrives.
export class MultiPV extends Engine {
 constructor(version,progress,error){
  super(version,progress)
  this.active=null
  this.pending=null
  this.onInfo=line=>this.readLine(line)
  this.ready.then(()=>{
   if(this.closed)return
   this.worker.onerror=()=>error()
   this.initialized=true
   this.run()
  }).catch(()=>{if(!this.closed)error()})
 }
 cancel(){
  this.pending=null
  if(this.active&&!this.active.cancelled){
   this.active.cancelled=true
   this.send('stop')
  }
 }
 request(start,moves,fen,count,depth,update){
  this.cancel()
  const c=new Chess(fen)
  this.pending={start,moves,fen,sign:c.turn()==='w'?1:-1,count:Math.min(count,c.moves().length),depth,update,rows:[],level:0}
  this.run()
 }
 run(){
  if(this.closed||this.active||!this.pending||!this.initialized)return
  const job=this.active=this.pending
  this.pending=null
  this.send('setoption name MultiPV value '+job.count)
  this.send('position fen '+job.start+(job.moves.length?' moves '+job.moves.join(' '):''))
  this.send('go depth '+job.depth)
 }
 readLine(s){
  const job=this.active
  if(!job)return
  if(s.startsWith('bestmove')){
   this.active=null
   if(!job.cancelled)job.update(job.complete||[],true)
   this.run()
   return
  }
  if(job.cancelled||!s.startsWith('info depth'))return
  const match=s.match(/^info depth (\d+).*? multipv (\d+) score (cp|mate) (-?\d+).*? pv (.+)/)
  if(!match)return
  const [,d,r,type,raw,sequence]=match
  const rank=Number(r),depth=Number(d),value=Number(raw)*job.sign
  if(rank>job.count||depth<job.level)return
  if(depth!==job.level){job.rows=[];job.level=depth}
  const pv=sequence.trim().split(/\s+/).slice(0,12)
  job.rows[rank-1]={pv,depth,cp:type==='cp'?value:Math.sign(value)*10000,mate:type==='mate'?value:null}
  if(rank!==job.count||job.rows.filter(Boolean).length!==job.count)return
  if(new Set(job.rows.map(x=>x.pv[0])).size!==job.count)return
  job.complete=job.rows.slice()
  const now=performance.now()
  if(job.last&&now-job.last<140)return
  job.last=now
  job.update(job.complete,false)
 }
 stop(){this.closed=true;super.stop()}
}
export const inks=['#19b994','#4c94fa','#f19a38','#ee6389','#9f60f0']
export function arrowLayer(lines,flipped,highlight=-1){
 const xy=s=>{
  const f=s.charCodeAt(0)-97,r=8-Number(s[1])
  return [(flipped?7-f:f)*100+50,(flipped?7-r:r)*100+50]
 }
 const arrows=lines.map(({pv},i)=>{
  const m=pv[0]
  const [x,y]=xy(m),[u,v]=xy(m.slice(2))
  const angle=Math.atan2(v-y,u-x)*180/Math.PI
  const length=Math.hypot(u-x,v-y)-8
  const w=i===0?10:8,h=length-34
  return `<path data-arrow="${m}" transform="translate(${x} ${y}) rotate(${angle})" d="M14 ${-w} H${h} V-23 L${length} 0 L${h} 23 V${w} H14 Q4 0 14 ${-w}Z" fill="${inks[i]}" stroke="#201a3855" stroke-width="2" stroke-linejoin="round" opacity="${highlight<0?(i===0?.92:.78):i===highlight?1:.13}"/>`
 }).reverse()
 return '<svg viewBox="0 0 800 800" class="arrowLayer" aria-hidden="true">'+arrows.join('')+'</svg>'
}
export function variationRows(fen,lines,score){
 const [,turn,,,,number]=fen.split(' ')
 return lines.map((line,i)=>{
  const san=sanLine(fen,line.pv,12)
  const items=san.map((s,n)=>{
   const ply=n+(turn==='b'?1:0)
   const prefix=ply%2===0?Number(number)+ply/2+'.':n===0?number+'…':''
   return `<button data-variation="${i}" data-plies="${n+1}" title="Play through ${s}">${prefix?'<small>'+prefix+'</small>':''}${s}</button>`
  })
  return `<div class="pvRow" style="--ink:${inks[i]}" data-rank="${i}"><button class="pvScore" data-variation="${i}" data-plies="1" title="Play ${san[0]}">${score(line)}</button><div class="pvMoves">${items.join('')}</div></div>`
 }).join('')
}
