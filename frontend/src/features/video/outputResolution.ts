// Familiar broadcast names are only meaningful for their exact dimensions.
// Custom, square and upright formats retain the explicit pixel dimensions.
export function outputResolution(width:number,height:number) {
  if(width===3840&&height===2160)return '2160p · 4K UHD'
  if(width===1920&&height===1080)return '1080p · Full HD'
  if(width===1280&&height===720)return '720p · HD'
  return `${width} × ${height} px`
}
