import type { Context, Finding } from './reference.ts'
import { adjective, adjectives, beginsVowel, englishNouns, englishVerbs, englishPast, englishPerfect, frenchNouns, frenchVerbs, frenchInfinitives, frenchParticiples, participleStem, type Subject } from './inflection.ts'

type Token = { value:string; key:string; from:number; to:number }
type Offer = (token:Token, suggestion:string|undefined, rule:string, reason:string, category?:Finding['category'])=>void
const enPronouns = new Map<string,Subject['person']>([['i',0],['you',1],['he',2],['she',2],['it',2],['we',3],['they',5]])
const frPronouns = new Map<string,Subject['person']>([['je',0],['tu',1],['il',2],['elle',2],['on',2],['nous',3],['vous',4],['ils',5],['elles',5]])
const enArticles = new Set('the a an each every this that these those our your my his her its their both several many two'.split(' '))
const frArticles = new Set('le la les un une des cette ce cet ces mon ma mes ton ta tes son sa ses notre votre nos vos leur leurs chaque deux'.split(' '))
const normalize = (s:string)=>s.normalize('NFC').replace(/[’ʼ]/g,"'").toLowerCase()
const nameCase = (w:Token)=>w.value!==w.value.toLowerCase()

// An article follows the sound, including silent h and initial /j/. Only
// listed words are reviewed. Acronyms, regional variants and names can vary.
function englishArticle(word:string) {
  if (/^(?:hour|hours|hourly|honest|honour|honor|heir|honourable|honorable)$/.test(word)) return 'an'
  if (/^(?:one|once|use|useful|useless|user|users|usual|university|universal|uniform|union|unique|unit|united|euro|european|ewe|unicorn)$/.test(word)) return 'a'
  if (englishNouns.has(word) || /^(?:interesting|important|old|active|easy|new|early|excellent|urgent|online|original|open|international|annual|additional|unexpected|unusual|updated|effective|essential|everyday|exciting|independent|incomplete|empty|extra|experienced|ordinary|automatic|available|accurate|academic|educational|efficient|accessible|official|local|recent|current|simple|small|large|quick|short|long|successful|modern|public|personal|professional|published|complete|free|helpful)$/.test(word))
    return /^[aeiou]/.test(word)?'an':'a'
}

const enModal=/^(?:will|would|can|could|should|may|might|must|shall|cannot|won't|wouldn't|can't|couldn't|shouldn't|mightn't|mustn't)$/
const enDo=/^(?:do|does|don't|doesn't|did|didn't)$/
const enHave=/^(?:have|has|had|haven't|hasn't|hadn't)$/
const enModifier=/^(?:not|often|always|usually|already|still|also|never|sometimes|currently|regularly|rarely|now|just|recently|ever|yet|really|finally)$/
const enAmbiguous=/^(?:open|close|review|check|work|contact|start|end|change|visit|offer|support|return|report|request|update|design|plan|schedule|order|list|view|register|access|sign|display|help|share|study|use|lead|download|upload|drive|run|show|look|edit|present|reply|pay|invite|save|fix|practice|test|meet|cover|post|form)$/
function english(words:Token[], offer:Offer, question:boolean) {
  const k=(i:number)=>words[i]?.key??''
  let i=1, person=enPronouns.get(k(0))
  const contracted=/^(?:i|you|we|they)'ve$/.test(k(0))
  // Restrict inversion to explicit questions. “Do it now.” is an imperative.
  const inverted=question && enPronouns.has(k(1)) &&
    (enDo.test(k(0))||enHave.test(k(0))||enModal.test(k(0))||englishVerbs.get(k(0))?.base==='be')
  if (inverted) {
    i=0
    person=enPronouns.get(k(1))
  } else if (contracted) {
    person=enPronouns.get(k(0).split("'")[0])
  } else if (k(1)==='of' && /^(?:each|one|both|many|several|some|all)$/.test(k(0)) &&
      /^(?:the|these|those|our|your|my|their)$/.test(k(2)) && englishNouns.get(k(3))?.plural && !nameCase(words[3])) {
    person=/^(?:each|one)$/.test(k(0))?2:5
    i=4
  } else if (person===undefined) {
    const det=k(0), hasDet=enArticles.has(det)
    i=hasDet?1:0
    if (/^(?:new|first|last|next|current|local|other|young|important|second|old|small|large|annual|published|updated|final|recent|short|long|available|original|online)$/.test(k(i))) i++
    const noun=englishNouns.get(k(i))
    if (!noun || (!hasDet&&!noun.plural) || (i>0&&nameCase(words[i]))) return
    if (hasDet && /^(?:these|those|both|many|several|two)$/.test(det)!==noun.plural &&
        /^(?:these|those|both|many|several|two|this|that|each|every|a|an)$/.test(det)) {
      // "These school forms" contains an attributive noun.
      if (englishVerbs.has(k(i+1)) && !englishNouns.has(k(i+1)) &&
          !enAmbiguous.test(englishVerbs.get(k(i+1))!.base)) offer(words[i],noun.plural?noun.one:noun.many,'noun.number',
        'Match the number of the noun to “'+words[0].value+'”.','inflection')
      return
    }
    person=noun.plural?5:2
    i++
    // Only walk one explicitly marked, recognized modifier or coordinated noun.
    if ((k(i)==='of'||k(i)==='and') && /^(?:the|our|your|my|their|a|an)$/.test(k(i+1)) &&
        englishNouns.has(k(i+2)) && !nameCase(words[i+2])) {
      if (k(i)==='and') person=5
      i+=3
    }
  }
  const subjectEnd=i
  const afterModifiers=(start:number)=>{
    let j=start
    while (j<start+3 && enModifier.test(k(j))) j++
    return j
  }
  if (!contracted) i=afterModifiers(i)
  const verb=contracted?undefined:englishVerbs.get(k(i))
  const modal=enModal.test(k(i)), doAux=enDo.test(k(i))
  if (!contracted && (!words[i] || (!inverted && nameCase(words[i])))) return
  if (person===undefined || !(verb||modal||doAux||contracted||enHave.test(k(i)))) return
  // Avoid reinterpreting "The school open day" or "The school review process".
  // Noun compounds can have an immediately following finite verb too.
  if (verb && !enPronouns.has(k(0)) && (enAmbiguous.test(verb.base)||englishNouns.has(k(i)))) {
    if (!/^(?:the|a|an|each|this|that|these|those|our|your|its|their|every|all|today|tomorrow|early|late|it|them|here|there)$/.test(k(i+1))) return
  }
  if (verb) {
    const form=verb.forms[person]
    const expected=inverted&&nameCase(words[i])?form[0].toUpperCase()+form.slice(1):form
    const subject=inverted?words[1].value:words.slice(0,subjectEnd).map(w=>w.value).join(' ')
    offer(words[i],words[i].value.includes('’')?expected.replace("'",'’'):expected,verb.tense+'.subject-verb',
      'Use “'+form+'” with the subject “'+subject+'”.')
  }
  if (modal || doAux) {
    const j=afterModifiers(inverted?2:i+1)
    if (!words[j] || nameCase(words[j])) return
    const next=englishVerbs.get(k(j))
    // "do checks", "did work" and "do reviews" may take a noun as object.
    if (doAux && next && (enAmbiguous.test(next.base)||englishNouns.has(k(j))) &&
        !/^(?:a|an|the|my|our|your|their|this|that|these|those|it|them|here|there)$/.test(k(j+1))) return
    const base=next && !next.base.includes("'") ? next.base : englishPast.get(k(j))
    offer(words[j],base,'auxiliary.base','Use the base verb after “'+words[i].value+'”.','inflection')
    if (modal && base==='have') i=j
    else return
  }
  if (contracted || enHave.test(k(i))) {
    const j=afterModifiers(contracted?i:inverted && i===0?2:i+1)
    if (!words[j] || nameCase(words[j])) return
    // Some infinitives also function as nouns ("have share capital").
    if (/^(?:share|register|take|give|do|go|send|complete|saw)$/.test(k(j)) && !/^(?:a|an|the|our|your|their|this|these|it|them|to|home)$/.test(k(j+1))) return
    offer(words[j],englishPerfect.get(k(j)),'auxiliary.participle',
      'Use the past participle after the auxiliary “have”.','inflection')
  }
}

function french(words:Token[],offer:Offer) {
  // Split the first elision only for the grammar pass. Offsets still address
  // the exact source spelling, including a straight apostrophe or combining marks.
  const first=words[0]
  const contraction=/^[jl]'/.test(first.key)?first.value.slice(0,2):''
  if (contraction) {
    words=[{...first,key:first.key[0]==='j'?'je':"l'",value:contraction,to:first.from+2},
      {...first,key:first.key.slice(2),value:first.value.slice(2),from:first.from+2},...words.slice(1)]
  }
  const k=(i:number)=>words[i]?.key??''
  let i=1
  const p=frPronouns.get(k(0))
  let subject:Subject
  if (p!==undefined) {
    subject={person:p,feminine:/^elles?$/.test(k(0))?true:/^ils?$/.test(k(0))?false:undefined}
  } else {
    const det=k(0), elided=det.startsWith("l'")
    if (!elided&&!frArticles.has(det)) return
    const pre=adjectives.has(k(i))&&frenchNouns.has(k(i+1))?words[i++]:undefined
    const noun=frenchNouns.get(k(i))
    if (!noun || nameCase(words[i]) || (elided && noun.plural)) return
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
    // The plural complement in « La liste des documents » does not
    // govern the verb. Stop at longer or unrecognized noun groups.
    if ((k(i)==='du'||k(i)==='des'||k(i)==='de') && frenchNouns.has(k(i+1)) && !nameCase(words[i+1])) {
      i+=2
    } else if (k(i)==='de' && k(i+1).startsWith("l'") && frenchNouns.has(k(i+1).slice(2))) {
      i+=2
    } else if (k(i)==='de' && k(i+1)==='la' && frenchNouns.has(k(i+2)) && !nameCase(words[i+2])) {
      i+=3
    } else if (k(i)==='et' && /^(?:le|la|les|un|une|des)$/.test(k(i+1)) && frenchNouns.has(k(i+2)) && !nameCase(words[i+2])) {
      const gender=frenchNouns.get(k(i+2))?.feminine
      subject={person:5,feminine:gender===undefined?undefined:subject.feminine&&gender}
      i+=3
    } else if (adjectives.has(k(i)) && frenchVerbs.has(k(i+1)) && !nameCase(words[i])) {
      offer(words[i],adjective(k(i),subject),'adjective',reason,'inflection')
      i++
    }
  }
  if (k(i)==='ne') i++
  // Subject person is unchanged by an intervening object pronoun. A preceding
  // direct object can control a past participle, so skip that repair below.
  const object=/^(?:le|la|les|lui|leur|me|te|se|nous|vous)$/.test(k(i))
  if (object) i++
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
  } else if (p===0 && i===1 && !prefix && (beginsVowel(form)||contraction)) {
    const pronoun=nameCase(words[0])?'J':'j'
    const joined=beginsVowel(form)?(contraction||pronoun+'’')+form:pronoun+'e '+form
    offer({...words[0],to:w.to},joined,'pronoun','Accordez le verbe avec « je » et élidez le pronom devant une voyelle.')
  } else offer(w,prefix+form,verb.tense+'.subject-verb','Avec ce sujet, le verbe « '+verb.base+' » prend la forme « '+form+' ».')
  const afterModifiers=(start:number)=>{
    let j=start
    while (j<start+4 && /^(?:pas|plus|très|déjà|encore|aussi|bien|jamais|toujours|souvent|vraiment|enfin|récemment|trop|assez)$/.test(k(j))) j++
    return j
  }
  let j=afterModifiers(i+1)
  if (!words[j] || nameCase(words[j]) || object) return
  const passive=verb.base==='avoir' && k(j)==='été'
  if (passive) j=afterModifiers(j+1)
  if (!words[j] || nameCase(words[j])) return
  const infinitive=k(j).endsWith('er')?frenchParticiples.get(k(j)):undefined
  const stem=adjectives.get(k(j))?.[0]
  const direct=frArticles.has(k(j+1)) || k(j+1).startsWith("l'")
  if (verb.base==='être' || passive) {
    const result=adjective(infinitive??k(j),subject)
    offer(words[j],result,'predicate','Avec « être », accordez l’adjectif ou le participe avec le sujet.','inflection')
  } else if (verb.base==='avoir') {
    // The local subject has no preposed object. With an explicit following
    // object, « elles ont envoyées les lettres » should use « envoyé ».
    if (/^(?:aller|venir|rester|arriver)$/.test(k(j))) return
    const form=infinitive || (direct && stem && participleStem.has(stem)?stem:undefined)
    offer(words[j],form,'auxiliary.participle',
      'Avec « avoir », le participe passé ne s’accorde pas avec le sujet.','inflection')
  } else if (/^(?:aller|devoir|pouvoir|vouloir)$/.test(verb.base)) {
    offer(words[j],frenchInfinitives.get(direct && stem?stem:k(j)),'modal.infinitive',
      'Après « '+verb.base+' », employez le verbe à l’infinitif.','inflection')
  }
}

// Quotes, inline code, URLs, handles and editor-approved terms form boundaries.
// Replacing by equal-length spaces would accidentally join unrelated phrases.
const formalEN=new Map([["can't","cannot"],["we're","we are"],["don't","do not"],["won't","will not"],["we'll","we will"],["you're","you are"],["they're","they are"]])
const formalFR=new Map([['infos','informations'],['docs','documents'],['dispo','disponible'],['dispos','disponibles']])
const forFamiliesEN=new Map([['utilise','use'],['utilize','use']])
const forFamiliesFR=new Map([['transmettez','envoyez']])
const protectedText = /(?:https?:\/\/|www\.)\S+|(?<![\w.+-])[\w.+-]+@\S+|[#@][\p{L}\p{N}_-]+|«[^»]*(?:»|$)|“[^”]*(?:”|$)|"[^"]*(?:"|$)|‘(?:[^’]|’(?=\p{L}))*(?:’|$)|(?<![\p{L}\p{M}])'(?:[^'\n]|'(?=\p{L}))*(?:'|$)|`[^`]*(?:`|$)/giu
export function reviewSentence(text:string, plan:Context, protectedWords:readonly string[]=[]):Finding[] {
  if (!text || text.length>16000 || plan.form==='fragment'||plan.form==='label') return []
  const fr=plan.language==='fr'
  const keep=new Set(protectedWords.slice(0,500).map(normalize))
  const protectedTerm=(key:string)=>keep.has(key) || (fr && keep.size>0 && /^[jln]'/.test(key) && keep.has(key.slice(2)))
  const results:Finding[]=[]
  const offer:Offer=(token,suggestion,id,explanation,category='grammar')=>{
    if (!suggestion || protectedTerm(token.key)) return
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
    const question=safe[start+body.length]==='?'
    const prefix=fr&&question?/^(?:qu['’])?est-ce (?:que +|qu['’])/i.exec(body)?.[0]:''
    const offset=prefix?.length??0
    let end=offset
    for (const m of body.slice(offset).matchAll(/[\p{L}\p{M}]+(?:[’'ʼ][\p{L}\p{M}]+)*/gu)) {
      const index=offset+m.index
      if (/\S/.test(body.slice(end,index))) break
      const value=m[0],key=normalize(value),from=start+index
      if (protectedTerm(key) || /^[\p{Lu}]{2,}$/u.test(value)) break
      words.push({value,key,from,to:from+value.length})
      end=index+value.length
      if (words.length>=10) break
    }
    if (fr && (words.length>=2 || words[0]?.key.startsWith("j'"))) french(words,offer)
    if (!fr && words.length>=2) english(words,offer,question)
    // Additional local rules may occur after a comma or in an object.
    let previous:Token|undefined, last:Token|undefined
    for (const m of body.matchAll(/[\p{L}\p{M}]+(?:[’'ʼ][\p{L}\p{M}]+)*/gu)) {
      const value=m[0], key=normalize(value), from=start+m.index
      const w={value,key,from,to:from+value.length}
      if (protectedTerm(key)) { previous=last=undefined;continue }
      if (last && /^[ \t]+$/.test(text.slice(last.to,from)) && !nameCase(w)) {
        if (last.key===key && (fr?/^(?:le|la|les|des|une|dans|pour|avec|sur|est|sont)$/:/^(?:the|a|an|of|to|for|with|and|is|are|will|our|your)$/).test(key) &&
          plan.form!=='spoken')
          offer({...last,to:w.to},last.value,'duplicate',fr?'Ce mot apparaît deux fois de suite.':'This word appears twice in succession.')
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
  }
  results.sort((a,b)=>a.from-b.from || b.to-a.to)
  let end=0
  return results.filter(r=>{if(r.from<end)return false;end=r.to;return true})
}
