import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {writeFileSync} from 'node:fs'

// Regenerate only when replacing footage. The editable copy can then open
// without decoding and seeking through fifteen minutes of full-HD originals.
const dir=fileURLToPath(new URL('../src/features/video/films/firstline/',import.meta.url))
const shots=[]
for(let i=0;i<15;i++){
  const file=dir+String(i+1).padStart(2,'0')+'.mp4'
  const total=Number.parseFloat(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=duration','-of','csv=p=0',file]))
  const seconds=Math.floor(total*1000)/1000
  if(!Number.isFinite(seconds)||seconds<55)throw Error('Check source '+file)
  const pictures=[]
  for(let j=0;j<5;j++){
    const jpg=execFileSync('ffmpeg',['-v','error','-threads','1','-ss',String(j*(i===14?53:seconds)/5+.4),'-i',file,
      '-frames:v','1','-vf','scale=288:162','-q:v','5','-f','image2pipe','-vcodec','mjpeg','-'])
    if(!jpg.length)throw Error('Missing shot '+file)
    pictures.push('data:image/jpeg;base64,'+jpg.toString('base64'))
  }
  shots.push({seconds,pictures})
}
writeFileSync(dir+'thumbnails.json',JSON.stringify(shots)+'\n')
