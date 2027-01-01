// Deterministic editorial planning from author-supplied evidence, not inference
// about the outside world. A role describes what the text mentions; it never
// asserts a price, date, result, causal relationship or entitlement.
import {context} from './reference.ts'
import type {Brief,Kind} from './types.ts'
export type EvidenceRole='cost'|'time'|'requirement'|'contact'|'place'|'action'|'problem'|'evidence'
const intent:Record<Kind,string>={post:'single-message',carousel:'progressive-reading',infographic:'scannable-evidence',diagram:'labelled-relationship',video:'spoken-scenes',article:'developed-argument',book:'chapter-guide'}
const normal=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
export function evidenceRole(text:string):EvidenceRole{
  const s=normal(text)
  if(/\b(?:price|costs?|fees?|free|tarifs?|prix|couts?|gratuit(?:e|es|s)?|xof|fcfa|eur|usd|gbp)\b|[€$£]/u.test(s))return 'cost'
  if(/\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|deadline|date|schedule|horaire|echeance|noon|midnight|minuit|midi)\b|\b\d{1,2}\s*(?:am|pm|h)\b|\b\d{1,2}:\d{2}\b/u.test(s))return 'time'
  if(/\b(?:email|e-mail|phone|telephone|contact|courriel|renseignements?|information line)\b/u.test(s))return 'contact'
  if(/\b(?:bring|required|requirement|must|eligibility|eligible|apportez|obligatoire|exige|conditions? d'admission|doit|doivent)\b/u.test(s))return 'requirement'
  if(/\b(?:venue|location|address|library|lieu|adresse|bibliotheque|salle)\b/u.test(s))return 'place'
  if(/^(?:send|check|ask|choose|reserve|register|apply|envoyez|verifiez|demandez|choisissez|reservez|inscrivez|deposez)\b/u.test(s))return 'action'
  if(/\b(?:delay|problem|difficulty|blocked|retard|probleme|difficulte|blocage)\b/u.test(s))return 'problem'
  return 'evidence'
}
export function editorialPlan(brief:Brief,kind:Kind,count:number){
  const facts=[...new Set(brief.facts.map(text=>text.trim()).filter(Boolean))]
  const content=kind==='post'?1:count-1
  const form=context(brief,kind,'paragraph')
  return {intent:intent[kind],form:form.form,reader:form.reader,goal:brief.goal,
    evidence:facts.map((text,index)=>({text,role:evidenceRole(text),section:content>0?Math.min(index,content-1):0})),
    // An authored point stays in the same order and is never rewritten. The
    // solver may include optional overflow points only as complete passages.
    // All supplied evidence survives independently in the channel caption.
    rationale:brief.lang==='fr'?'Structure adaptée au format et au destinataire ; les faits restent inchangés.':'Structure follows the format and reader; evidence remains unchanged.'} as const
}
const labels:Record<EvidenceRole,[string,string]>={cost:['Cost','Tarif'],time:['Timing','Date et heure'],requirement:['Requirements','Conditions'],contact:['Contact','Renseignements'],place:['Location','Lieu'],action:['Action','Action'],problem:['Issue','Difficulté'],evidence:['Key point','Point clé']}
export function evidenceHeading(kind:Kind,role:EvidenceRole,section:number,fr:boolean,subject:string){
  const label=labels[role][fr?1:0],n=section+1
  if(kind==='post')return fr?'L’essentiel · '+label:'The takeaway · '+label
  if(kind==='carousel')return role==='evidence'&&section===0&&subject.length<=56?subject:label+(fr?' en bref':' at a glance')
  if(kind==='infographic')return label
  if(kind==='diagram')return label+(fr?' · Repère ':' · Node ')+n
  if(kind==='video')return (fr?'Scène ':'Scene ')+n+' · '+label
  if(kind==='article')return (fr?'À propos de ':'On ')+label.toLowerCase()
  return (fr?'Chapitre ':'Chapter ')+n+' · '+label
}
export function guidanceHeading(kind:Kind,heading:string,section:number,fr:boolean,grounded:boolean,known:boolean){
  // Catalogue guidance is advice, never sourced evidence. When alongside
  // supplied facts, label this distinction rather than making a claim.
  const base=grounded?(known?(fr?'Conseil · ':'Suggestion · '):(fr?'À vérifier · ':'To verify · '))+heading:heading
  if(kind==='diagram')return String(section+1)+'. '+base
  if(kind==='video')return (fr?'Scène ':'Scene ')+(section+1)+' · '+base
  if(kind==='book')return (fr?'Chapitre ':'Chapter ')+(section+1)+' · '+base
  return base
}

// Unknown subjects are not a reason to borrow a catalogue voice. Ask useful
// questions that expose missing information for this reader and goal. These are
// editorial prompts, not facts about an unknown event, product or process.
export function evidenceGaps(brief:Brief,kind:Kind,count:number):[string,string,string][]{
  const plan=editorialPlan(brief,kind,count),fr=brief.lang==='fr'
  const has=new Set(plan.evidence.map(e=>e.role))
  const gap=(en:[string,string,string],french:[string,string,string])=>fr?french:en
  const rows:Record<'reader'|'action'|'requirements'|'timing'|'cost'|'source'|'check',[string,string,string]>={
    reader:plan.reader==='family'?gap(['Family needs','What should families know to decide?','Which practical question would a family ask first?'],['Besoins des familles','Que doivent savoir les familles pour décider ?','Quelle question pratique une famille poserait-elle en premier ?']):
      plan.reader==='staff'?gap(['Team needs','What should the team agree before acting?','Who needs to confirm the next step?'],['Besoins de l’équipe','Sur quoi l’équipe doit-elle s’accorder avant d’agir ?','Qui doit confirmer la prochaine étape ?']):
      plan.reader==='customer'?gap(['Customer needs','What should a customer check before deciding?','Which detail would help a customer make an informed choice?'],['Besoins des clients','Que doit vérifier un client avant de décider ?','Quelle précision aiderait un client à choisir en connaissance de cause ?']):
      gap(['Reader needs','What does the reader need to know before deciding?','Which unanswered question matters most?'],['Besoins du lecteur','Que doit savoir le lecteur avant de décider ?','Quelle question non résolue importe le plus ?']),
    action:gap(['Next action','What is the next step, if one is needed?','Where can a reader ask for the next step?'],['Action suivante','Quelle est la prochaine étape, si elle est nécessaire ?','Où le lecteur peut-il demander la prochaine étape ?']),
    requirements:gap(['Requirements to confirm','Are there any requirements, documents or materials to confirm?','What should someone prepare, if preparation is needed?'],['Conditions à confirmer','Faut-il confirmer des conditions, des documents ou du matériel ?','Que faudrait-il préparer, si une préparation est nécessaire ?']),
    timing:gap(['Timing to confirm','Is there a date or deadline that needs confirming?','What timing information would be useful?'],['Calendrier à confirmer','Y a-t-il une date ou une échéance à confirmer ?','Quelle précision de calendrier serait utile ?']),
    cost:gap(['Resources to confirm','Are any costs or resources relevant to this decision?','What needs checking about the resources involved?'],['Ressources à confirmer','Des coûts ou des ressources sont-ils pertinents pour cette décision ?','Que reste-t-il à vérifier sur les ressources nécessaires ?']),
    source:gap(['Source to verify','Where can the reader verify the supplied information?','Which source should be checked before repeating these details?'],['Source à vérifier','Où le lecteur peut-il vérifier les informations fournies ?','Quelle source faut-il consulter avant de reprendre ces précisions ?']),
    check:gap(['Check understanding','Which detail remains unclear?','What would help clarify the information already given?'],['Compréhension','Quelle précision reste incertaine ?','Qu’est-ce qui aiderait à clarifier les informations déjà données ?']),
  }
  const order: (keyof typeof rows)[]=brief.goal==='invite'?['action','requirements','timing','cost','reader','source','check']:
    brief.goal==='guide'?['reader','requirements','action','timing','source','cost','check']:['source','reader','check','timing','requirements','cost','action']
  const answered=(key:keyof typeof rows)=>key==='action'?!!brief.action.trim()||has.has('action')||has.has('contact'):
    key==='requirements'?has.has('requirement'):key==='timing'?has.has('time'):key==='cost'?has.has('cost'):false
  return [...order.filter(k=>!answered(k)),...order.filter(answered)].map(k=>rows[k])
}
