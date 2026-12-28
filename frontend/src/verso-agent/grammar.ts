import type { Context, Finding } from './reference.ts'
import { adjective, adjectives, beginsVowel, englishNouns, englishVerbs, frenchNouns, frenchVerbs, type Subject } from './inflection.ts'

type Token = { value:string; key:string; from:number; to:number }
type Offer = (token:Token, suggestion:string|undefined, rule:string, reason:string, category?:Finding['category'])=>void
const enPronouns = new Map<string,Subject['person']>([['i',0],['you',1],['he',2],['she',2],['it',2],['we',3],['they',5]])
const frPronouns = new Map<string,Subject['person']>([['je',0],['tu',1],['il',2],['elle',2],['on',2],['nous',3],['vous',4],['ils',5],['elles',5]])
const enArticles = new Set('the a an each every this that these those our your my his her its their both several many two'.split(' '))
const frArticles = new Set('le la les un une des cette ce cet ces mon ma mes ton ta tes son sa ses notre votre nos vos leur leurs chaque deux'.split(' '))
const normalize = (s:string)=>s.normalize('NFC').replace(/[’ʼ]/g,"'").toLowerCase()
const nameCase = (w:Token)=>w.value!==w.value.toLowerCase()

function english(words:Token[], offer:Offer) {
  const k=(i:number)=>words[i]?.key??''
  let i=1, person=enPronouns.get(k(0))
  if (person===undefined) {
    const det=k(0), hasDet=enArticles.has(det)
    i=hasDet?1:0
    if (/^(?:new|first|last|next|current|local|other|young|important|second|old|small|large)$/.test(k(i))) i++
    const noun=englishNouns.get(k(i))
    if (!noun || (!hasDet&&!noun.plural) || (i>0&&nameCase(words[i]))) return
    if (hasDet && /^(?:these|those|both|many|several|two)$/.test(det)!==noun.plural &&
        /^(?:these|those|both|many|several|two|this|that|each|every|a|an)$/.test(det)) {
      // "These school forms" contains an attributive noun.
      if (englishVerbs.has(k(i+1))) offer(words[i],noun.plural?noun.one:noun.many,'noun.number',
        'Match the number of the noun to “'+words[0].value+'”.','inflection')
      return
    }
    person=noun.plural?5:2
    i++
  }
  const subjectEnd=i
  if (/^(?:often|always|usually|already|still|also|never|sometimes|currently|regularly|rarely|now)$/.test(k(i))) i++
  const verb=englishVerbs.get(k(i))
  const usingModal=/^(?:will|would|can|could|should|may|might|must|shall|cannot|did)$/.test(k(i))
  if (!verb&&!usingModal) return
  if (nameCase(words[i])) return
  // Avoid reinterpreting "The school open day" or "The school review process".
  if (verb && !(person===2 && k(0)==='it' || enPronouns.has(k(0))) &&
      /^(?:open|review|check|work|contact|start|end|change|visit|offer|support|return)$/.test(verb.base) &&
      k(i+1) && !/^(?:the|a|an|each|this|these|our|your|its|their|for|to|from|at|on|in|with|every|all|today|tomorrow|early|late|it|them)$/.test(k(i+1))) return
  if (verb) {
    const form=verb.forms[person]
    offer(words[i],words[i].value.includes('’')?form.replace("'",'’'):form,verb.tense+'.subject-verb',
      'Use “'+form+'” with the subject “'+words.slice(0,subjectEnd).map(w=>w.value).join(' ')+'”.')
  }
  if (usingModal || verb?.base==='do' || verb?.base==="don't") {
    const j=k(i+1)==='not'?i+2:i+1
    const next=englishVerbs.get(k(j))
    // “do checks”, “does work” can have a plural or mass noun as object.
    if (!usingModal && !/^(?:not)$/.test(k(i+1)) && /^(?:checks|reviews|visits|changes|work|reports)$/.test(k(j))) return
    if (next && !nameCase(words[j]) && next.tense==='present' && !next.base.includes("'"))
      offer(words[j],next.base,'auxiliary.base','Use the base verb after “'+words[i].value+'”.','inflection')
  }
}

function french(words:Token[],offer:Offer) {
  const k=(i:number)=>words[i]?.key??''
  let i=1
  const p=frPronouns.get(k(0))
  let subject:Subject
  if (p!==undefined) {
    subject={person:p,feminine:/^elles?$/.test(k(0))?true:/^ils?$/.test(k(0))?false:undefined}
  } else {
    const det=k(0), elided=det.startsWith("l'")
    if (!elided&&!frArticles.has(det)) return
    i=elided?0:1
    const pre=adjectives.has(k(i))&&frenchNouns.has(k(i+1))?words[i++]:undefined
    const noun=frenchNouns.get(elided?det.slice(2):k(i))
    if (!noun || (i>0&&nameCase(words[i]))) return
    if (!elided && /^(?:les|des|ces|mes|tes|ses|nos|vos|leurs|deux)$/.test(det)!==noun.plural) {
      if (frenchVerbs.has(k(i+1))||k(i+1)==='ne') offer(words[i], noun.plural?noun.one:noun.many,
        'noun.number','Accordez le nom en nombre avec « '+words[0].value+' ».','inflection')
      return
    }
    subject={person:noun.plural?5:2,feminine:noun.feminine}
    if (!elided && !noun.plural && noun.feminine!==undefined) {
      const vowel=beginsVowel(k(1))
      const possessive=/^(?:ma|mon|ta|ton|sa|son)$/.test(det)
      const expected=possessive?det[0]+(noun.feminine&&!vowel?'a':'on'):
        /^(?:le|la)$/.test(det)?vowel?'l’':noun.feminine?'la':'le':
        /^(?:un|une)$/.test(det)?noun.feminine?'une':'un':
        /^(?:ce|cet|cette)$/.test(det)?noun.feminine?'cette':vowel?'cet':'ce':undefined
      if (expected) {
        const form=nameCase(words[0])?expected[0].toUpperCase()+expected.slice(1):expected
        offer(vowel&&expected==='l’'?{...words[0],to:words[1].from}:words[0],form,'determiner',
          expected==='l’'?'Élidez l’article devant une voyelle.':'Accordez le déterminant avec « '+words[i].value+' ».')
      }
    }
    const reason='Accordez l’adjectif avec « '+words[i].value+' ».'
    if (pre&&!nameCase(pre)) offer(pre,adjective(pre.key,subject,k(i)),'adjective',reason,'inflection')
    i++
    if (adjectives.has(k(i)) && frenchVerbs.has(k(i+1)) && !nameCase(words[i])) {
      offer(words[i],adjective(k(i),subject),'adjective',reason,'inflection')
      i++
    }
  }
  if (k(i)==='ne') i++
  const w=words[i]
  if (!w||nameCase(w)) return
  const prefix=/^n['’ʼ]/.test(w.value)?w.value.slice(0,2):''
  const verb=frenchVerbs.get(k(i).slice(prefix.length))
  if (!verb) return
  const form=verb.forms[subject.person]
  // Preserve the negation while changing its elision with the new verb.
  if (prefix && !beginsVowel(form)) {
    offer(w,'ne '+form,'negative','Accordez le verbe et conservez « ne » devant une consonne.')
  } else if (!prefix && k(i-1)==='ne' && beginsVowel(form)) {
    offer({...words[i-1],to:w.to},'n’'+form,'negative','Élidez « ne » et accordez le verbe avec le sujet.')
  } else if (p===0 && beginsVowel(form) && i===1) {
    offer({...words[0],to:w.to},(nameCase(words[0])?'J’':'j’')+form,'pronoun','Élidez « je » devant une voyelle.')
  } else offer(w,prefix+form,verb.tense+'.subject-verb','Avec ce sujet, le verbe « '+verb.base+' » prend la forme « '+form+' ».')
  if (verb.base==='être') {
    const j=/^(?:pas|plus|très|déjà|encore|aussi|bien)$/.test(k(i+1))?i+2:i+1
    if (words[j]&&!nameCase(words[j]) && k(i+1)!=='bien')
      offer(words[j],adjective(k(j),subject),'predicate','Avec « être », accordez cet adjectif en genre et en nombre avec le sujet.','inflection')
  }
}

// Quotes, inline code, URLs, handles and editor-approved terms form boundaries.
// Replacing by equal-length spaces would accidentally join unrelated phrases.
const formalEN=new Map([["can't","cannot"],["we're","we are"],["don't","do not"],["won't","will not"],["we'll","we will"],["you're","you are"],["they're","they are"]])
const formalFR=new Map([['infos','informations'],['docs','documents'],['dispo','disponible'],['dispos','disponibles']])
const forFamiliesEN=new Map([['utilise','use'],['utilize','use']])
const forFamiliesFR=new Map([['transmettez','envoyez']])
const protectedText = /(?:https?:\/\/|www\.)\S+|(?<![\w.+-])[\w.+-]+@\S+|[#@][\p{L}\p{N}_-]+|«[^»]*(?:»|$)|“[^”]*(?:”|$)|"[^"]*(?:"|$)|‘[^’]*(?:’|$)|(?<![\p{L}\p{M}])'[^'\n]*'|`[^`]*(?:`|$)/giu
export function reviewSentence(text:string, plan:Context, protectedWords:readonly string[]=[]):Finding[] {
  if (!text || text.length>16000 || plan.form==='fragment'||plan.form==='label') return []
  const fr=plan.language==='fr'
  const keep=new Set(protectedWords.slice(0,500).map(normalize))
  const results:Finding[]=[]
  const offer:Offer=(token,suggestion,id,explanation,category='grammar')=>{
    if (!suggestion || keep.has(token.key)) return
    const {from,to}=token
    const original=text.slice(from,to)
    if (original.normalize('NFC')===suggestion || /[-–’'":]/.test(text[to]??'')) return
    results.push({rule:plan.language+'.'+id,from,to,original,suggestion,explanation,category})
  }
  const safe=text.replace(protectedText,t=>'_'.repeat(t.length))
  for (const match of safe.matchAll(/(?:^|[.!?]\s+|\n)[ \t]*([^.!?\n]+)/gu)) {
    const body=match[1], start=match.index+match[0].length-body.length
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
    const words:Token[]=[]
    let end=0
    for (const m of body.matchAll(/[\p{L}\p{M}]+(?:[’'ʼ][\p{L}\p{M}]+)*/gu)) {
      if (/\S/.test(body.slice(end,m.index))) break
      const value=m[0],key=normalize(value),from=start+m.index
      if (keep.has(key) || /^[\p{Lu}]{2,}$/u.test(value)) break
      words.push({value,key,from,to:from+value.length})
      end=m.index+value.length
      if (words.length>=10) break
    }
    if (words.length>=2) (fr?french:english)(words,offer)
    // Additional local rules may occur after a comma or in an object.
    let last:Token|undefined
    for (const m of body.matchAll(/[\p{L}\p{M}]+(?:[’'ʼ][\p{L}\p{M}]+)*/gu)) {
      const value=m[0], key=normalize(value), from=start+m.index
      const w={value,key,from,to:from+value.length}
      if (keep.has(key)) { last=undefined;continue }
      if (last && /^[ \t]+$/.test(text.slice(last.to,from)) && !nameCase(w)) {
        if (last.key===key && (fr?/^(?:le|la|les|des|une|dans|pour|avec|sur|est|sont)$/:/^(?:the|a|an|of|to|for|with|and|is|are|will|our|your)$/).test(key) &&
          plan.form!=='spoken')
          offer({...last,to:w.to},last.value,'duplicate',fr?'Ce mot apparaît deux fois de suite.':'This word appears twice in succession.')
        if (!fr&&/^(?:a|an)$/.test(last.key)&&/^(?:[a-z]+)$/.test(value)&&!/^[-]/.test(text[w.to]??'') &&
            !/^(?:herb|historic|one|once|use|uni|euro|hour|hon|ufo)/.test(value)) {
          const expected=/^[aeiou]/.test(key)?'an':'a'
          if (expected!==last.key && (englishNouns.has(key)||/^(?:interesting|important|old|active|easy|new|early|excellent|example)$/.test(key)))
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
      last=w
    }
  }
  results.sort((a,b)=>a.from-b.from || b.to-a.to)
  let end=0
  return results.filter(r=>{if(r.from<end)return false;end=r.to;return true})
}
