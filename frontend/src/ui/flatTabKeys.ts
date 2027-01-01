// Automatic activation uses the focused button, not a stale selected value.
// Search/override views may intentionally leave every button unselected.
export function nextFlatTab(count:number,index:number,key:string) {
  if(count<1)return -1
  if(key==='Home')return 0
  if(key==='End')return count-1
  if(key==='ArrowRight')return index<0?0:(index+1)%count
  if(key==='ArrowLeft')return index<0?count-1:(index-1+count)%count
  return -1
}
