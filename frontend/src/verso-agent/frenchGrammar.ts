import { adjective, adjectives, beginsVowel, frenchNouns, frenchVerbs,
  frenchInfinitives, frenchParticiples, participleStem, type Subject } from './inflection.ts'
import { nameCase, type Token, type Offer } from './grammarText.ts'

const frPronouns = new Map<string,Subject['person']>([['je',0],['tu',1],['il',2],['elle',2],['on',2],['nous',3],['vous',4],['ils',5],['elles',5]])
const frArticles = new Set('le la les un une des cette ce cet ces mon ma mes ton ta tes son sa ses notre votre nos vos leur leurs chaque deux'.split(' '))

export function french(words:Token[],offer:Offer,question:boolean) {
  if(question&&(words[0].key.includes('-')||words[0].key==='ne'&&words[1]?.key.includes('-'))){
    inversion(words,offer)
    return
  }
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
  const object=/^(?:le|la|les|lui|leur|me|te|se|nous|vous|en|y)$/.test(k(i))?k(i++):''
  const w=words[i]
  if(!w||nameCase(w))return
  const prefix=/^[nlmst]['’ʼ]/.test(w.value)?w.value.slice(0,2):''
  const verb=frenchVerbs.get(k(i).slice(prefix.length))
  if(!verb)return
  const form=verb.forms[subject.person]
  // The elided object is not necessarily a negative. Never expand « l’ »
  // if the gender of the omitted object is unknown.
  const clitic=prefix&&prefix[0]!=='n'?prefix[0]:object
  if(prefix&&!beginsVowel(form)){
    if(clitic==='l')return
    offer(w,prefix[0]+'e '+form,'elision','Conservez le pronom ou la négation devant le verbe accordé.')
  } else if(!prefix&&/^(?:ne|se|le|la|me|te)$/.test(k(i-1))&&beginsVowel(form)){
    offer({...words[i-1],to:w.to},k(i-1)[0]+'’'+form,'elision','Élidez le mot devant la voyelle du verbe accordé.')
  } else if(p===0&&i===1&&!prefix&&(beginsVowel(form)||contraction)){
    const pronoun=nameCase(words[0])?'J':'j'
    const joined=beginsVowel(form)?(contraction||pronoun+'’')+form:pronoun+'e '+form
    offer({...words[0],to:w.to},joined,'pronoun','Accordez le verbe avec « je » et élidez le pronom devant une voyelle.')
  } else offer(w,prefix+form,verb.tense+'.subject-verb','Avec ce sujet, le verbe « '+verb.base+' » prend la forme « '+form+' ».')
  complement(words,i+1,verb.base,subject,clitic,offer)
}

function complement(words:Token[],start:number,base:string,subject:Subject,object:string,offer:Offer){
  const k=(i:number)=>words[i]?.key??''
  const afterModifiers=(from:number)=>{
    let j=from
    while(j<from+5&&/^(?:pas|plus|très|déjà|encore|aussi|bien|jamais|toujours|souvent|vraiment|enfin|récemment|trop|assez|probablement|désormais|presque|absolument|toutes|tous|généralement|normalement|immédiatement|également|définitivement|directement)$/.test(k(j)))j++
    return j
  }
  let j=afterModifiers(start)
  if(!words[j]||nameCase(words[j]))return
  const modal=/^(?:aller|devoir|pouvoir|vouloir)$/.test(base)
  const afterModal=base==='avoir'&&/^(?:pu|dû|voulu)$/.test(k(j))
  if(afterModal)j=afterModifiers(j+1)
  const passive=(base==='avoir'&&k(j)==='été')||((modal||afterModal)&&k(j)==='être')
  if(passive)j=afterModifiers(j+1)
  if((modal||afterModal)&&!passive&&/^(?:le|la|les|lui|leur|me|te|se|nous|vous|en|y)$/.test(k(j)))j++
  if(!words[j]||nameCase(words[j]))return
  const infinitive=k(j).endsWith('er')?frenchParticiples.get(k(j)):undefined
  const stem=adjectives.get(k(j))?.[0]
  const direct=frArticles.has(k(j+1))||k(j+1).startsWith("l'")
  if(base==='être'||passive) {
    // Reflexive agreement depends on whether the pronoun is a direct
    // object. « Elles se sont écrit » and « donné la main » must stay intact.
    const reflexive=/^(?:s|se)$/.test(object)&&/^(?:inscrit|présenté|préparé|installé|réuni|connecté)$/.test(stem??'')&&(!direct||k(j+1)==='ce'&&/^(?:matin|soir|jour)$/.test(k(j+2)))
    if(object&&!reflexive)return
    // An adjective before a noun can belong to the object, e.g. « elle est
    // membre » or « elles sont premier prix ». Avoid guessing its attachment.
    if(frenchNouns.has(k(j+1))&&!participleStem.has(stem??''))return
    offer(words[j],adjective(infinitive??k(j),subject),'predicate',
      'Avec « être », accordez l’adjectif ou le participe avec le sujet.','inflection')
  } else if(modal||afterModal) {
    offer(words[j],frenchInfinitives.get(direct&&stem?stem:k(j)),'modal.infinitive',
      'Dans cette construction, le second verbe se met à l’infinitif.','inflection')
  } else if(base==='avoir') {
    if(object&&!/^(?:lui|leur|y)$/.test(object))return
    if(/^(?:aller|venir|revenir|rester|arriver|partir|sortir)$/.test(k(j)))return
    const form=infinitive||(direct&&stem&&participleStem.has(stem)?stem:undefined)
    offer(words[j],form,'auxiliary.participle','Avec « avoir », le participe passé ne s’accorde pas avec le sujet.','inflection')
  }
}

// Inversion carries the subject on the verb itself. This branch is limited
// to direct pronoun questions. A preceding noun could disagree with that
// pronoun, so no inference is made about « Les parents ...-elle ? ».
function inversion(words:Token[],offer:Offer) {
  const detached=words[0].key==='ne'
  const i=detached?1:0
  const w=words[i]
  if(!w)return
  const match=/^(n')?(\p{L}+)(?:-t)?-(tu|il|elle|on|nous|vous|ils|elles)$/u.exec(w.key)
  if(!match||detached&&match[1])return
  const [,elided,word,pronoun]=match
  const verb=frenchVerbs.get(word),person=frPronouns.get(pronoun)
  if(!verb||person===undefined)return
  const subject={person,feminine:/^elles?$/.test(pronoun)?true:/^ils?$/.test(pronoun)?false:undefined}
  const form=verb.forms[person]
  const connector=person===2&&/[ae]$/.test(form)?'-t-':'-'
  const neg=detached||elided?(beginsVowel(form)?'n'+(elided?w.value[1]:'’'):'ne '):''
  const phrase=neg+form+connector+pronoun
  const expected=nameCase(words[0])?phrase[0].toUpperCase()+phrase.slice(1):phrase
  offer({...words[0],to:w.to},expected,'question',
    'Accordez « '+verb.base+' » avec « '+pronoun+' » et reliez le verbe au pronom dans la question.')
  complement(words,i+1,verb.base,subject,'',offer)
}
