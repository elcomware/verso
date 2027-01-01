import type { Context, Finding } from './reference.ts'
import { beginsVowel, frenchNouns, frenchParticiples } from './inflection.ts'
import { english, englishArticle } from './englishGrammar.ts'
import { french } from './frenchGrammar.ts'
import { nameCase, normalize, protectPhrases, type Token, type Offer } from './grammarText.ts'

// Quotes, inline code, URLs, handles and editor-approved terms form boundaries.
// Replacing by equal-length spaces would accidentally join unrelated phrases.
const formalEN=new Map([["can't","cannot"],["we're","we are"],["don't","do not"],["won't","will not"],["we'll","we will"],["you're","you are"],["they're","they are"]])
const formalFR=new Map([['infos','informations'],['docs','documents'],['dispo','disponible'],['dispos','disponibles']])
const forFamiliesEN=new Map([['utilise','use'],['utilize','use']])
const forFamiliesFR=new Map([['transmettez','envoyez']])
const protectedText = /(?:https?:\/\/|www\.)\S+|(?<![\w.+-])[\w.+-]+@\S+|[#@][\p{L}\p{N}_-]+|«[^»]*(?:»|$)|“[^”]*(?:”|$)|"[^"]*(?:"|$)|‘(?:[^’]|’(?=\p{L}))*(?:’|$)|(?<![\p{L}\p{M}])'(?:[^'\n]|'(?=\p{L}))*(?:'|$)|`[^`]*(?:`|$)/giu
const openerEN=/^(?:today|yesterday|tomorrow|this week|next week|last week|this year|for example|for instance|in fact|in practice|in addition|however|meanwhile|finally|first|second|then|as a result|in the meantime|in other words|of course|unfortunately|fortunately|after all|at present|in short|yes|no),\s+/i
const openerFR=/^(?:aujourd['’]hui|hier|demain|ce matin|cette semaine|cette année|en pratique|par exemple|en effet|en outre|de plus|en revanche|cependant|pourtant|ainsi|désormais|d['’]abord|ensuite|enfin|en attendant|autrement dit|bien entendu|malheureusement|heureusement|pour le moment|en bref|oui|non),\s+/iu
const frQuestion=/^(?:(?:quand|où|ou\u0300|pourquoi|comment|à qui|à quelle heure)\s+)?(?:(?:qu['’])?est-ce\s+(?:que\s+|qu['’]))?/iu

export function reviewSentence(text:string, plan:Context, protectedWords:readonly string[]=[]):Finding[] {
  if (!text || text.length>16000 || plan.form==='fragment'||plan.form==='label') return []
  const fr=plan.language==='fr'
  const keep=new Set(protectedWords.slice(0,500).map(normalize))
  const protectedTerm=(key:string)=>{
    if(!keep.size)return false
    if(keep.has(key))return true
    if(!fr)return false
    const bare=/^[jlnstm]'/.test(key)?key.slice(2):key
    return keep.has(bare)||bare.includes('-')&&bare.split('-').some(word=>keep.has(word))
  }
  const results:Finding[]=[]
  const offer:Offer=(token,suggestion,id,explanation,category='grammar')=>{
    if (!suggestion || protectedTerm(token.key)) return
    const {from,to}=token
    const original=text.slice(from,to)
    if (original.normalize('NFC')===suggestion || /[-–’'":]/.test(text[to]??'')) return
    results.push({rule:plan.language+'.'+id,from,to,original,suggestion,explanation,category})
  }
  const masked=text.replace(protectedText,t=>'_'.repeat(t.length))
  const safe=keep.size?protectPhrases(masked,keep):masked
  let lineLanguage=''
  for (const match of safe.matchAll(/(?:^|[.!?;]\s+|\n)[ \t]*([^.!?;\n]+)/gu)) {
    let body=match[1], start=match.index+match[0].length-body.length
    // In dual-language announcements respect an explicit author-supplied
    // label. Do not guess a language from names or a single shared noun.
    if(match[0].slice(0,match[0].length-body.length).includes('\n'))lineLanguage=''
    const tag=/^(EN|FR)\s*(?:[:—–]| - )\s*/i.exec(body)
    if(tag){
      lineLanguage=tag[1].toLowerCase()
      start+=tag[0].length
      body=body.slice(tag[0].length)
    }
    if(lineLanguage&&lineLanguage!==plan.language)continue
    // A caption may be read on a mouse, keyboard or touch screen. Offer a
    // device-independent direction only for a known multipage destination.
    if (plan.scope==='caption' && plan.format==='carousel' && plan.destination==='LinkedIn') {
      const direction=(fr?/^Faites glisser vers la gauche\b/i:/^Swipe left\b/i).exec(body)?.[0]
      if (direction && !direction.split(/\s+/).some(word=>keep.has(normalize(word)))) {
        offer({value:direction,key:normalize(direction),from:start,to:start+direction.length},
          fr?'Passez à la page suivante':'Go to the next page','carousel-direction',
          fr?'Sur LinkedIn, indiquez la page à ouvrir sans imposer un geste tactile.':
            'For LinkedIn readers using a mouse or keyboard, name the page instead of the gesture.','style')
      }
    }
    // In article prose a purpose phrase can usually be shorter without
    // changing its intent. This is a dismissible clarity suggestion, not a
    // grammatical error or automatic edit. The masked text keeps quotations,
    // approved vocabulary and URLs outside its authority.
    if(!fr&&plan.format==='article'&&plan.scope==='paragraph'&&plan.form==='prose'){
      for(const phrase of body.matchAll(/(?<![\p{L}\p{M}\p{N}_])in[ \t]+order[ \t]+to(?=[ \t]+[\p{L}])/giu)){
        const value=phrase[0], from=start+phrase.index
        if(value.split(/\s+/).some(word=>keep.has(normalize(word))))continue
        offer({value,key:normalize(value),from,to:from+value.length},
          /^[A-Z]/.test(value)?'To':'to','concise-purpose',
          'Consider the shorter purpose phrase if it preserves your intended emphasis.','style')
      }
    }
    const words:Token[]=[]
    const question=safe[start+body.length]==='?'
    const opener=(fr?openerFR:openerEN).exec(body)?.[0]??''
    const intro=fr&&question?frQuestion.exec(body.slice(opener.length))?.[0]??'':''
    const offset=opener.length+intro.length
    let end=offset,collect=true
    // Collect the bounded, punctuation-free initial clause and check local
    // words in one pass. Only explicit questions admit inverted pronouns.
    const pattern=fr&&question?
      /[\p{L}\p{M}]+(?:[’'ʼ][\p{L}\p{M}]+)*(?:-(?:t-)?(?:tu|il|elle|on|nous|vous|ils|elles)(?![\p{L}\p{M}]))?/giu:
      /[\p{L}\p{M}]+(?:[’'ʼ][\p{L}\p{M}]+)*/gu
    let previous:Token|undefined, last:Token|undefined
    for (const m of body.slice(offset).matchAll(pattern)) {
      const index=offset+m.index
      const value=m[0], key=normalize(value), from=start+index
      const w={value,key,from,to:from+value.length}
      if(protectedTerm(key)){previous=last=undefined;collect=false;continue}
      if(collect){
        if(/\S/.test(body.slice(end,index))||/^[\p{Lu}]{2,}$/u.test(value))collect=false
        else{
          words.push(w)
          end=index+value.length
          if(words.length>=14)collect=false
        }
      }
      if (last && /^[ \t]+$/.test(text.slice(last.to,from)) && !nameCase(w)) {
        if (last.key===key && (fr?/^(?:le|la|les|des|une|dans|pour|avec|sur|est|sont)$/:/^(?:the|a|an|of|to|for|with|and|is|are|will|our|your)$/).test(key) &&
          plan.form!=='spoken')
          offer({...last,to:w.to},last.value,'duplicate',fr?'Ce mot apparaît deux fois de suite.':'This word appears twice in succession.')
        if(fr&&/^(?:le|la)$/.test(last.key)&&beginsVowel(key)&&frenchNouns.get(key)?.plural===false){
          offer({...last,to:w.from},nameCase(last)?'L’':'l’','determiner',
            'Élidez l’article devant « '+value+' ».')
        }
        // « de le faire » has an object pronoun, while « de le livre »
        // needs a contracted article. Require an unambiguous nominal head.
        if (fr && previous && /^(?:à|de)$/.test(previous.key) && /^(?:les|le)$/.test(last.key) &&
            /^[ \t]+$/.test(text.slice(previous.to,last.from)) && !frenchParticiples.has(key)) {
          const noun=frenchNouns.get(key)
          const plural=last.key==='les'
          if (noun && noun.plural===plural && (plural||noun.feminine===false&&!beginsVowel(key))) {
            const article=previous.key==='à'?(plural?'aux':'au'):(plural?'des':'du')
            offer({...previous,to:last.to},nameCase(previous)?article[0].toUpperCase()+article.slice(1):article,
              'contraction','Contractez la préposition et l’article devant « '+value+' ».')
          }
        }
        if (!fr&&/^(?:a|an)$/.test(last.key)&&/^[a-z]+$/.test(value)&&(text[w.to]!=='-'||/^(?:one|hour|user|university|honest)$/.test(key))) {
          const expected=englishArticle(key)
          if (expected && expected!==last.key)
            offer(last,nameCase(last)?'A'+expected.slice(1):expected,'article','Choose “a” or “an” by the sound that follows.')
        }
        if (plan.form==='spoken' && key==='etc' && text[w.to]==='.')
          offer(w,fr?'et ainsi de suite':'and so on','speech',fr?'Pour une lecture à voix haute, développez l’abréviation.':'Spell out this abbreviation for narration.','style')
      }
      const formal=plan.register==='formal'&&plan.form==='prose'
      const word=fr?formal?formalFR.get(key):undefined:formal?formalEN.get(key):undefined
      if (word && !/^[\p{Lu}]{2,}$/u.test(value))
        offer(w,nameCase(w)?word[0].toUpperCase()+word.slice(1):word,'formal',
          fr?'Dans un texte formel, préférez la forme développée.':'For a formal audience, consider the expanded form.','style')
      if (plan.reader==='family' && plan.role==='instruction') {
        const plain=(fr?forFamiliesFR:forFamiliesEN).get(key)
        if(plain)offer(w,nameCase(w)?plain[0].toUpperCase()+plain.slice(1):plain,'reader',fr?'Pour les familles, proposez une consigne en langage courant.':'For families, consider a more familiar instruction.','style')
      }
      previous=last
      last=w
    }
    if(fr && (words.length>=2||words[0]?.key.startsWith("j'")||words[0]?.key.includes('-')))french(words,offer,question)
    if(!fr && words.length>=2)english(words,offer,question)
  }
  results.sort((a,b)=>a.from-b.from || b.to-a.to || Number(a.category==='style')-Number(b.category==='style'))
  let end=0
  return results.filter(r=>{if(r.from<end)return false;end=r.to;return true})
}
