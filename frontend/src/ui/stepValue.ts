// Shared arithmetic for numeric arrows, keyboard nudges and continuous hold.
export function stepValue(value:number,direction:number,step:number,min:number,max:number,fast=false){
  return Math.max(min,Math.min(max,Number((value+direction*step*(fast?10:1)).toFixed(4))))
}
