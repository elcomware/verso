// The local receipt is an opaque identifier. Only construct a public link for
// a published post when its provider has an unambiguous public URL format.
export function receiptLink(status:string,channel:string,receipt?:string){
  if(!receipt || status!=='published')return ''
  if(channel==='linkedin' && /^urn:li:(?:share|ugcPost):[1-9][0-9]{0,39}$/.test(receipt))
    return 'https://www.linkedin.com/feed/update/'+receipt+'/'
  if(channel==='facebook'){
    const post=/^([1-9][0-9]{0,29})_([1-9][0-9]{0,29})$/.exec(receipt)
    if(post)return 'https://www.facebook.com/'+post[1]+'/posts/'+post[2]
  }
  if(channel==='bluesky'){
    const post=/^at:\/\/(did:plc:[a-z2-7]{24})\/app\.bsky\.feed\.post\/([a-z2-7]{13})$/.exec(receipt)
    if(post)return 'https://bsky.app/profile/'+post[1]+'/post/'+post[2]
  }
  return ''
}
