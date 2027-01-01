// Match the server's intentionally narrow, network-specific direct HTTPS
// post links. No URL guessing, tracking strings, redirects or fetching.
const patterns:Record<string,RegExp>={
  instagram:/^https:\/\/(?:www\.)?instagram\.com\/(?:p|reel)\/[A-Za-z0-9_-]{1,64}\/?$/,
  linkedin:/^https:\/\/www\.linkedin\.com\/feed\/update\/urn:li:(?:share|ugcPost):[1-9][0-9]{0,39}\/?$/,
  facebook:/^https:\/\/www\.facebook\.com\/[1-9][0-9]{0,29}\/posts\/[1-9][0-9]{0,29}\/?$/,
}
export const supportsManualPostLink=(channel:string)=>Object.hasOwn(patterns,channel)
export function manualPostLink(channel:string,value:string|undefined){
  const link=value?.trim()??''
  return link.length<=256&&supportsManualPostLink(channel)&&patterns[channel].test(link)?link:''
}
export const invalidManualPostLink=(channel:string,value:string)=>!!value.trim()&&!manualPostLink(channel,value)
