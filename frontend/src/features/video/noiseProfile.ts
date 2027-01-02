// Offline, selected-noise spectral subtraction at the existing 48 kHz clock.
// No learned model, automatic noise guessing or live bus approximation.
// A linked gain per frequency preserves the stereo relationship; source PCM
// is never mutated. Analysis/synthesis windows overlap with bounded memory.
const size=1024,hop=size/2,minimumGain=10**(-18/20)
const window=Float64Array.from({length:size},(_,i)=>Math.sin(Math.PI*(i+.5)/size))
const bitReverse=Uint16Array.from({length:size},(_,i)=>{
 let r=0;for(let n=size;n>1;n>>=1){r=r*2+(i&1);i>>=1}return r
})
const cosine=Float64Array.from({length:hop},(_,i)=>Math.cos(2*Math.PI*i/size))
const sine=Float64Array.from({length:hop},(_,i)=>Math.sin(2*Math.PI*i/size))
function fft(re:Float64Array,im:Float64Array,inverse=false){
 for(let i=0;i<size;i++){const j=bitReverse[i];if(j>i){const x=re[i],y=im[i];re[i]=re[j];im[i]=im[j];re[j]=x;im[j]=y}}
 for(let stride=2;stride<=size;stride*=2){
  const half=stride/2,step=size/stride
  for(let i=0;i<size;i+=stride)for(let k=0;k<half;k++){
   const a=i+k,b=a+half,c=cosine[k*step],s=sine[k*step]*(inverse?1:-1)
   const x=re[b]*c-im[b]*s,y=re[b]*s+im[b]*c
   re[b]=re[a]-x;im[b]=im[a]-y;re[a]+=x;im[a]+=y
  }
 }
 if(inverse)for(let i=0;i<size;i++){re[i]/=size;im[i]/=size}
}

export async function subtractNoiseProfile(data:readonly Float32Array[],from:number,to:number,alive:()=>boolean){
 const count=data[0].length,channels=data.length
 if(!alive())return
 const re=data.map(()=>new Float64Array(size)),im=data.map(()=>new Float64Array(size))
 const load=(at:number)=>{
  for(let ch=0;ch<channels;ch++){
   im[ch].fill(0)
   for(let i=0;i<size;i++){const value=data[ch][at+i]??0;if(!Number.isFinite(value))throw Error('Invalid audio sample');re[ch][i]=value*window[i]}
   fft(re[ch],im[ch])
  }
 }
 const noise=new Float64Array(hop+1)
 const power=(k:number)=>{let p=0;for(let c=0;c<channels;c++)p+=re[c][k]**2+im[c][k]**2;return p}
 let frames=0
 for(let at=from;at+size<=to;at+=hop){
  if(!alive())return
  load(at)
  for(let k=0;k<=hop;k++)noise[k]+=power(k)
  if(++frames%16===0)await new Promise<void>(done=>setTimeout(done,0))
 }
 if(!frames||!noise.some(value=>value>1e-8))return
 for(let k=0;k<=hop;k++)noise[k]/=frames
 const overlap=data.map(()=>new Float64Array(size)),chunks:ArrayBuffer[]=[]
 const blockFrames=32*hop
 let chunk=new DataView(new ArrayBuffer(blockFrames*channels*2)),used=0,steps=0
 function append(frame:number){
  for(let ch=0;ch<channels;ch++){
   const value=Math.max(-32768,Math.min(32767,Math.round(overlap[ch][frame]*32768)))
   chunk.setInt16((used*channels+ch)*2,value,true)
  }
  if(++used===blockFrames){chunks.push(chunk.buffer as ArrayBuffer);chunk=new DataView(new ArrayBuffer(blockFrames*channels*2));used=0}
 }
 for(let at=-hop;at<count;at+=hop){
  if(!alive())return
  load(at)
  for(let k=0;k<=hop;k++){
   const gain=Math.sqrt(Math.max(minimumGain*minimumGain,1-1.35*noise[k]/Math.max(power(k),1e-12)))
   for(let c=0;c<channels;c++){
    re[c][k]*=gain;im[c][k]*=gain
    if(k>0&&k<hop){re[c][size-k]*=gain;im[c][size-k]*=gain}
   }
  }
  for(let c=0;c<channels;c++){
   fft(re[c],im[c],true)
   for(let i=0;i<size;i++)overlap[c][i]+=re[c][i]*window[i]
  }
  if(at>=0)for(let i=0;i<Math.min(hop,count-at);i++)append(i)
  for(const channel of overlap){channel.copyWithin(0,hop);channel.fill(0,hop)}
  if(++steps%16===0)await new Promise<void>(done=>setTimeout(done,0))
 }
 if(!alive())return
 if(used)chunks.push(chunk.buffer.slice(0,used*channels*2) as ArrayBuffer)
 return chunks
}
