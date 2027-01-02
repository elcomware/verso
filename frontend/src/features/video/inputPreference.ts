import {localNamespace} from '../../adapters/platform'
const key=(scope:string)=>scope+'.preferred-microphone'
export function preferredMicrophone(scope=localNamespace()){
  try{
    const id=localStorage.getItem(key(scope))??''
    return id.length<=512?id:''
  }catch{return ''}
}
export function choosePreferredMicrophone(scope:string,id:string,choices:readonly {id:string}[]){
  if(scope!==localNamespace()||id.length>512||(id!==''&&!choices.some(choice=>choice.id===id)))throw Error('Device no longer available')
  if(id)localStorage.setItem(key(scope),id)
  else localStorage.removeItem(key(scope))
}
