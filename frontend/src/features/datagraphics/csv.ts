import {palette,validRows,type Entry} from './model.ts'

export function parseCSV(text:string):Entry[]|undefined {
  const lines=text.replace(/^\uFEFF/,'').trim().split(/\r\n?|\n/)
  if(lines.length>13)return
  const entries:Entry[]=[]
  for(const [index,line] of lines.entries()){
    const fields=/^\s*(?:"((?:[^"]|"")*)"|([^",]*?))\s*,\s*(?:"([^"]*)"|([^",]*?))\s*$/.exec(line)
    if(!fields)return
    const label=(fields[1]??fields[2]).replace(/""/g,'"').trim()
    const value=(fields[3]??fields[4]).trim()
    if(index===0 && /^(label|category|location|libellé|catégorie|lieu)$/i.test(label)&&
      /^(value|valeur|count|nombre|trees planted|arbres plantés)$/i.test(value))continue
    if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value))return
    entries.push({label,value:Number(value),colour:palette[entries.length%palette.length]})
  }
  return validRows(entries)?entries:undefined
}
