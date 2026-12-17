// Keep the original Stockfish.js binary intact. Stream the gzip parts in order
// so each asset fits the host's file size limit without holding extra copies.
const getPart = self.fetch.bind(self)
self.fetch = async (url, init) => {
 if(!String(url).endsWith('/full-engine.wasm')) return getPart(url,init)
 let index=0, reader, bytes=0, last=-1
 const parts = new ReadableStream({
  async pull(controller) {
   while(true){
    if(!reader){
     if(index===5){controller.close();return}
     const r=await getPart('sf19-v1902-part-0'+index++,{cache:'force-cache'})
     if(!r.ok)throw Error('Could not download Stockfish 19')
     reader=r.body.getReader()
    }
    const {done,value}=await reader.read()
    if(done){reader=null;continue}
    bytes+=value.length
    const percent=Math.min(100,Math.floor(bytes*100/80373051))
    if(last!==percent){last=percent;self.postMessage({percent})}
    controller.enqueue(value)
    return
   }
  }
 })
 return new Response(parts.pipeThrough(new DecompressionStream('gzip')),{headers:{'Content-Type':'application/wasm'}})
}
self.addEventListener('unhandledrejection',()=>self.postMessage({failed:true}))
importScripts('stockfish-19-single.js')
