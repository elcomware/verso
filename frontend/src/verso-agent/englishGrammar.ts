import { englishNouns, englishVerbs, englishPast, englishPerfect, type Subject } from './inflection.ts'
import { nameCase, type Token, type Offer } from './grammarText.ts'

const enPronouns = new Map<string,Subject['person']>([['i',0],['you',1],['he',2],['she',2],['it',2],['we',3],['they',5]])
const enArticles = new Set('the a an each every this that these those our your my his her its their both several many two'.split(' '))

// An article follows the sound, including silent h and initial /j/. Only
// listed words are reviewed. Acronyms, regional variants and names can vary.
export function englishArticle(word:string) {
  if (/^(?:hour|hours|hourly|honest|honour|honor|heir|honourable|honorable)$/.test(word)) return 'an'
  if (/^(?:one|once|use|useful|useless|user|users|usual|university|universal|uniform|union|unique|unit|united|euro|european|ewe|unicorn)$/.test(word)) return 'a'
  if (englishNouns.has(word) || /^(?:interesting|important|old|active|easy|new|early|excellent|urgent|online|original|open|international|annual|additional|unexpected|unusual|updated|effective|essential|everyday|exciting|independent|incomplete|empty|extra|experienced|ordinary|automatic|available|accurate|academic|educational|efficient|accessible|official|local|recent|current|simple|small|large|quick|short|long|successful|modern|public|personal|professional|published|complete|free|helpful)$/.test(word))
    return /^[aeiou]/.test(word)?'an':'a'
}

const enModal=/^(?:will|would|can|could|should|may|might|must|shall|cannot|won't|wouldn't|can't|couldn't|shouldn't|mightn't|mustn't)$/
const enDo=/^(?:do|does|don't|doesn't|did|didn't)$/
const enHave=/^(?:have|has|had|haven't|hasn't|hadn't)$/
const enModifier=/^(?:not|often|always|usually|already|still|also|never|sometimes|currently|regularly|rarely|now|just|recently|ever|yet|really|finally|occasionally|generally|normally|probably|certainly|only|soon|even|almost)$/
const enAmbiguous=/^(?:open|close|review|check|work|contact|start|end|change|visit|offer|support|return|report|request|update|design|plan|schedule|order|list|view|register|access|sign|display|help|share|study|use|lead|download|upload|drive|run|show|look|edit|present|reply|pay|invite|save|fix|practice|test|meet|cover|post|form)$/
const enAdjective=/^(?:new|first|last|next|nearest|current|local|other|young|important|second|old|small|large|annual|published|updated|final|recent|short|long|available|original|online|latest|previous|main|free|public|additional|remaining|revised|proposed|pending|full|single|successful|international|digital|monthly|weekly|daily|urgent|complete)$/
const pluralOnly=/^(?:these|those|both|many|several|two|three|four|five|few)$/
const singularOnly=/^(?:this|that|each|every|a|an|one|another)$/
const wh=/^(?:where|when|why|how|what|who)$/
const auxiliary=(word:string)=>enDo.test(word)||enHave.test(word)||enModal.test(word)||
  /^(?:be|aren't|weren't)$/.test(englishVerbs.get(word)?.base??'')
const nounModifiers=/^(?:school|application|project|workshop|course|event|class|customer|client|book|website|payment|order|service|product|account|registration|admission|design|video|support|meeting|office|staff|training|travel|contact|summer|news|team|brand|library|programme|program|newsletter|article|campaign|delivery|community)$/
type Reading={person:Subject['person']|undefined;end:number;nominal?:boolean}

// Read a bounded noun phrase. Stop at a relative clause, a name or an
// uncertain compound, rather than searching ahead for a plausible verb.
function nominal(words:Token[],start:number,offer:Offer):Reading|undefined {
  const k=(i:number)=>words[i]?.key??''
  const det=k(start)
  const hasDet=enArticles.has(det)||pluralOnly.test(det)||singularOnly.test(det)||det==='some'||det==='any'
  let i=hasDet?start+1:start
  for(let n=0;n<2&&enAdjective.test(k(i));n++)i++
  // In "the school forms are" the final noun governs agreement. Avoid
  // consuming a homograph in "the school requests the documents".
  // “The support team is/are” can refer to a unit or to its members.
  // Keep the auxiliary as written, but still check what follows it.
  let group=i
  while(group<i+2&&nounModifiers.test(k(group))&&k(group)!=='team'&&k(group)!=='staff')group++
  if(hasDet&&/^(?:team|staff)$/.test(k(group))&&!nameCase(words[group]))
    return {person:undefined,end:group+1,nominal:true}
  if(nounModifiers.test(k(i))&&englishNouns.has(k(i+1))&&
      (!englishVerbs.has(k(i+1))||auxiliary(k(i+2))||englishVerbs.has(k(i+2))||!k(i+2)))i++
  const noun=englishNouns.get(k(i))
  if(!noun||(!hasDet&&!noun.plural)||(i>0&&nameCase(words[i])))return
  if((pluralOnly.test(det)&&!noun.plural)||(singularOnly.test(det)&&noun.plural)){
    const next=englishVerbs.get(k(i+1))
    if(next&&!englishNouns.has(k(i+1))&&!enAmbiguous.test(next.base)){
      offer(words[i],noun.plural?noun.one:noun.many,'noun.number',
        'Match the number of the noun to “'+words[start].value+'”.','inflection')
    }
    return
  }
  return {person:noun.plural?5:2,end:i+1,nominal:true}
}

function subjectAt(words:Token[],start:number,offer:Offer):Reading|undefined {
  const k=(i:number)=>words[i]?.key??''
  const head=k(start),pronoun=enPronouns.get(head)
  if(pronoun!==undefined)return {person:pronoun,end:start+1}
  if(/^(?:everyone|everybody|everything|someone|somebody|something|anyone|anybody|anything|nobody|nothing)$/.test(head))
    return {person:2,end:start+1}
  if(head==='no'&&k(start+1)==='one')return {person:2,end:start+2}
  const of=k(start+1)==='of'&&/^(?:each|one|both|many|several|some|all|most)$/.test(head)
  const number=(head==='the'||head==='a')&&k(start+1)==='number'&&k(start+2)==='of'
  if(of||number){
    const i=start+(number?3:2)
    if(/^(?:us|them|you)$/.test(k(i))&&of)
      return {person:head==='each'||head==='one'?2:5,end:i+1}
    const group=nominal(words,i,offer)
    if(group?.person!==5)return
    return {person:head==='each'||head==='one'||head==='the'?2:5,end:group.end,nominal:true}
  }
  const first=nominal(words,start,offer)
  if(!first||first.person===undefined)return first
  const link=k(first.end)
  if(link!=='of'&&link!=='and')return first
  const secondAt=first.end+1
  // "the author and illustrator" may describe a single person.
  if(link==='and'&&/^(?:i|you|we|they)$/.test(k(secondAt)))return {person:5,end:secondAt+1,nominal:true}
  if(link==='and'&&!enArticles.has(k(secondAt))&&first.person===2)return
  const second=nominal(words,secondAt,offer)
  if(!second)return
  return {person:link==='and'?5:first.person,end:second.end,nominal:true}
}

export function english(words:Token[], offer:Offer, question:boolean) {
  const k=(i:number)=>words[i]?.key??''
  const afterModifiers=(start:number)=>{
    let j=start
    while(j<start+4&&enModifier.test(k(j)))j++
    return j
  }
  let start=0
  if(question&&wh.test(k(0))){
    const longer=(k(0)==='how'&&/^(?:often|soon|long|much)$/.test(k(1)))||(k(0)==='what'&&k(1)==='time')
    start=longer?2:1
    if(!auxiliary(k(start)))return
  }
  const inverted=question&&auxiliary(k(start))
  const contracted=/^(?:i|you|we|they)'ve$/.test(k(start))
  const first=inverted?start+1:start
  const existential=k(first)==='there'&&/^(?:am|are|is|was|were)$/.test(k(inverted?start:start+1))
  const subjectStart=existential?afterModifiers(start+2):first
  const subject=contracted?{person:enPronouns.get(k(start).split("'")[0]),end:start+1,nominal:false}:
    subjectAt(words,subjectStart,offer)
  if(!subject||(existential&&!subject.nominal))return
  const {person,end}=subject
  const i=inverted||contracted?start:existential?start+1:afterModifiers(end)
  if(!words[i]||(!inverted&&!contracted&&nameCase(words[i])))return
  const verb=contracted?undefined:englishVerbs.get(k(i))
  const modal=enModal.test(k(i)), doAux=enDo.test(k(i))
  if(!(verb||modal||doAux||contracted||enHave.test(k(i))))return

  // A coordinating noun or unresolved compound can change the reading.
  // "There is a desk and two chairs", "Is the guide book available?"
  if((inverted||existential)&&subject.nominal&&
      (k(end)==='and'||k(end)==='or'||(englishNouns.has(k(end))&&!englishVerbs.has(k(end)))))return
  if(verb&&subject.nominal&&(enAmbiguous.test(verb.base)||englishNouns.has(k(i)))&&
      !/^(?:the|a|an|each|this|that|these|those|our|your|its|their|every|all|today|tomorrow|early|late|it|them|here|there)$/.test(k(i+1)))return
  if(verb&&person!==undefined){
    if(inverted&&k(i)==='were'&&k(end)==='to')return
    // "Aren't I?" is the conventional first-person negative question.
    const form=inverted&&person===0&&verb.base==="aren't"?"aren't":verb.forms[person]
    const expected=inverted&&nameCase(words[i])?form[0].toUpperCase()+form.slice(1):form
    const label=words.slice(subjectStart,end).map(w=>w.value).join(' ')
    offer(words[i],words[i].value.includes('’')?expected.replace("'",'’'):expected,verb.tense+'.subject-verb',
      'Use “'+form+'” with the subject “'+label+'”.')
  }
  if(existential)return
  let j=afterModifiers(contracted||inverted?end:i+1)
  if(!words[j]||nameCase(words[j]))return
  if(modal||doAux){
    const next=englishVerbs.get(k(j))
    // "do checks" and "do reviews" can have plural nouns as objects,
    // including adverbial tails such as "do checks here every day".
    if(doAux&&next&&(enAmbiguous.test(next.base)||englishNouns.has(k(j)))&&
        !/^(?:a|an|the|my|our|your|their|this|that|these|those|it|them)$/.test(k(j+1))&&
        !(inverted&&/^(?:meet|work|visit|start|end|open|close)$/.test(next.base))&&
        !(k(j)==='works'&&/^(?:here|there)$/.test(k(j+1))))return
    const base=next&&!next.base.includes("'")?next.base:englishPast.get(k(j))
    offer(words[j],base,'auxiliary.base','Use the base verb after “'+words[i].value+'”.','inflection')
    if(!modal||base!=='have')return
    j=afterModifiers(j+1)
    if(!words[j]||nameCase(words[j]))return
  } else if(!contracted&&!enHave.test(k(i)))return
  if(/^(?:share|register|take|give|do|go|send|complete|saw)$/.test(k(j))&&
      !/^(?:a|an|the|our|your|their|this|these|it|them|to|home)$/.test(k(j+1)))return
  offer(words[j],englishPerfect.get(k(j)),'auxiliary.participle',
    'Use the past participle after the auxiliary “have”.','inflection')
}
