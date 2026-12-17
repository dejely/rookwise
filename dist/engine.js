import {Chess} from './assets/chess.mjs'
export class Engine {
 constructor(version='lite',progress=()=>{}){
  this.version=version
  this.worker=new Worker(version==='full'?'assets/full-engine.js':'assets/stockfish-19-lite-single.js')

  this.ready=new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Engine startup timed out')),180000)
   this.end=()=>clearTimeout(timer)
   this.worker.onerror=()=>{this.end();reject(Error('Stockfish failed to load'))}
   this.worker.onmessage=({data:s})=>{
    if(typeof s!=='string'){
     if(s?.failed)this.worker.onerror(Error('Engine unavailable'))
     else if(Number.isFinite(s?.percent))progress(s.percent)
     return
    }
    if(s==='uciok'){this.send('setoption name Hash value 24');this.send('isready')}
    if(s==='readyok'){this.end();resolve()}
    if(this.onInfo){this.onInfo(s);return}
    let m=s.match(/score (cp|mate) (-?\d+).* pv (.*)/)
    if(m)this.info={cp:(m[1]==='cp'?+m[2]:Math.sign(+m[2])*10000)*this.sign,mate:m[1]==='mate'?+m[2]*this.sign:null,pv:m[3].split(' ').slice(0,9)}
    if(s.startsWith('bestmove')&&this.done)this.done(this.info)
   }
   this.send('uci')
  })
 }
 send(line){this.worker.postMessage(line)}
 async search(fen,depth=12,skill=20){
  const board=new Chess(fen)
  if(board.isCheckmate())return {cp:board.turn()==='w'?-10000:10000,mate:0,pv:[]}
  if(board.isDraw())return {cp:0,mate:null,pv:[]}
  await this.ready
  this.sign=board.turn()==='w'?1:-1
  this.info=null
  this.send('setoption name Skill Level value '+skill)
  this.send('position fen '+fen)
  return new Promise((resolve,reject)=>{
   this.done=a=>a?resolve(a):reject(Error('No move'))
   this.worker.onerror=reject
   this.send('go depth '+depth)
  })
 }
 stop(){this.end();this.worker.terminate()}
}
export function sanLine(fen,pv,n=6){
 const c=new Chess(fen),line=[]
 for(const uci of pv.slice(0,n)){
  try{line.push(c.move(uci).san)}catch{break}
 }
 return line
}
export const win=cp=>100/(1+Math.exp(-.00368208*cp))
export const grades={
 brilliant:['Brilliant','#21bbae','!!'],great:['Great','#589bee','!'],best:['Best','#78b85b','star'],excellent:['Excellent','#71a98c','check'],good:['Good','#8498b0','check'],book:['Book','#9283b4','book-open'],inaccuracy:['Inaccuracy','#e5ad40','?!'],mistake:['Mistake','#ed8841','?'],blunder:['Blunder','#e55a64','??']
}
export const opera=[
'The king’s pawn takes the center and opens lines for the queen and bishop.',
'Black meets the pawn in the center and frees the bishop on f8.',
'The knight develops with a threat against e5.',
'The Philidor Defense protects e5 but leaves the bishop on f8 less room.',
'White challenges e5 and opens the diagonal for the bishop on c1.',
'Pinning the knight leaves Black with a difficult choice after dxe5.',
'By taking on e5, Morphy forces Black to resolve the pin.',
'Black gives up the bishop pair and brings White’s queen into the attack.',
'The queen recaptures and eyes the vulnerable f7 square.',
'Black restores material equality, but both knights are still at home.',
'The bishop joins the queen in targeting f7.',
'The knight blocks the queen’s file but allows a double attack with Qb3.',
'The queen now attacks both b7 and f7.',
'Black protects f7, but the queen blocks the bishop on f8.',
'Morphy develops another piece. Taking on b7 was also possible.',
'The pawn guards b5 and blocks the knight’s natural square on c6.',
'The bishop pins the knight on f6 to the queen.',
'Attacking the bishop leaves the king in the center and invites a sacrifice.',
'You sacrifice a knight to open lines and expose the black king.',
'The pawn accepts the sacrifice, opening the diagonal to the king.',
'The bishop delivers check, forcing a piece to block on d7.',
'This knight blocks the check but cannot move without exposing the king.',
'Castling brings the rook to the open d-file, adding pressure on d7.',
'Black tries to hold d7 with a rook, but White can break through.',
'The rook removes a defender and clears the d-file for its partner.',
'This recapture keeps the king covered for just a moment.',
'The second rook takes over the open file, pinning the rook on d7.',
'Black escapes the pin on the queen, but the king remains trapped.',
'The bishop removes the rook with check and pulls the last knight away.',
'Black blocks the check, allowing a forced mate in two.',
'The queen sacrifice draws the knight off d7, clearing the way for the rook.',
'The knight takes the queen. The d-file is now completely open.',
'Checkmate! The bishop covers d8 and e7 while the rook seals the back rank.'
]
export function classify(g,i,book){
 let m=g.details[i-1],a=g.evals[i-1],b=g.evals[i]
 if(!a||!b||!m)return null
 const sign=m.color==='w'?1:-1,loss=sign*(win(a.cp)-win(b.cp))
 if(m.san.endsWith('#'))return 'best'
 const best=m.lan===a.pv[0]
 if(g.sample===0){
  if([19,25,31].includes(i))return 'brilliant'
  if(i<=5)return 'book'
  if(i===18)return 'mistake'
  if(i===13)return 'great'
 }
 if(g.sample===1&&i===43||g.sample===2&&[39,41].includes(i))return 'brilliant'
 if(i<=16&&book?.names[key(m.after)]!=null&&loss<5)return 'book'
 if(best){
  if(!m.san.includes('#')&&m.piece!=='p'&&m.piece!=='k'&&b.cp*sign>-60){
   const value={p:1,n:3,b:3,r:5,q:9},pos=new Chess(m.after)
   if((value[m.piece]-(value[m.captured]||0))>=2&&pos.moves({verbose:true}).some(r=>r.to===m.to&&value[r.piece]<value[m.piece]))return 'brilliant'
  }
  return 'best'
 }
 return loss>=20?'blunder':loss>=10?'mistake':loss>=5?'inaccuracy':loss>=2.2?'good':'excellent'
}
export const key=fen=>fen.split(' ').slice(0,4).join(' ')
