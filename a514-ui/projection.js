import {scoreToProficiency} from '@/v1/learning/rules'

const day = value => new Date(Date.parse(value)+8*3600000).toISOString().slice(0,10)
const optional = (value, data) => value ? [{...data,deletedAt:null}] : []

// All business records come from one authenticated transaction. Never seed from the prototype.
export function project(data, library, learning) {
  const links=new Map(), order=new Map()
  for(const {word,book,added} of data.links){
    if(!links.has(word))links.set(word,[])
    if(!order.has(book))order.set(book,[])
    links.get(word).push({notebookId:book,addedAt:added,removedAt:null})
    order.get(book).push(word)
  }
  library.notebooks=data.books.map(b=>({...b,wordOrder:order.get(b.id)||[],createdAt:b.created,
    updatedAt:b.updated,lastVisitedAt:b.visited,deletedAt:null}))
  library.words=data.words.map(w=>{
    const {id,term,score,mastered,details:d}=w
    return {id,term,score,mastered,proficiency:scoreToProficiency(score),addedAt:w.created,deletedAt:null,
      notebookLinks:links.get(id)||[],partOfSpeech:w.pos,
      definitions:(d.definitions||[{text:w.meaning,pos:w.pos}]) .map(({id:definitionId,text,pos},index)=>({
        id:definitionId||id+'-d'+index,text,partOfSpeech:pos||null,order:index,source:'手动添加',sourceSnapshot:'手动添加',
        isSystem:false,copiedFromId:null,deletedAt:null})),
      notes:d.notes||optional(d.note,{id:id+'-n',category:'用法',content:d.note}),
      phrases:d.phrases||optional(d.phrase,{id:id+'-p',phrase:d.phrase,meaning:'',definitionId:null}),
      examples:d.examples||optional(d.example,{id:id+'-e',sentence:d.example,translation:'',definitionId:null}),
      pronunciations:[],sources:[]}
  })
  library.version++
  const studies=new Map(data.studies.map(s=>[s.id,s.state]))
  const results=new Map(),last=new Map(),events=[]
  for(const e of data.feedback){
    const state=studies.get(e.study),snap=e.snapshot
    const item=state.original.find(x=>x.wordId===e.word)
    if(!results.has(e.study))results.set(e.study,{})
    const result={...item,...snap,eventId:e.request,result:e.result,occurredAt:e.created,daySnapshot:snap.day,
      scoreBefore:e.before_score,scoreAfter:e.after_score,proficiencyBefore:scoreToProficiency(e.before_score),
      proficiencyAfter:scoreToProficiency(e.after_score)}
    results.get(e.study)[e.word]=result
    last.set(e.word,e.created)
    events.push({...result,id:e.request,submissionId:e.request,sessionId:e.study,sessionMode:state.mode,
      effectiveDay:snap.day})
  }
  const sessions=data.studies.map(({id,finished,state:s})=>{
    const feedback=results.get(id)||{}
    return {id,mode:s.mode,scopeType:s.book?'notebook':'all',notebookId:s.book,notebookNameSnapshot:s.bookName,
      quantityRequested:s.requested,queue:s.original,currentIndex:s.total-(s.review?0:s.queue.length),
      phase:s.review?'review-skipped':'main',skippedWordIds:s.skippedIds,stillSkippedWordIds:s.still,
      autoSkippedWordIds:[],reviewQueue:s.review?s.skippedIds:[],reviewIndex:s.review?s.skippedIds.length-s.queue.length:0,
      results:feedback,status:finished?(s.early?'ended':'completed'):'active',startedAt:s.started,endedAt:s.ended||null,
      startDaySnapshot:day(s.started),endDaySnapshot:s.ended?day(s.ended):null,timezoneSnapshot:'Asia/Shanghai',
      behaviorDays:[...new Set(Object.values(feedback).map(r=>r.daySnapshot))],autoPlaySnapshot:false,
      activeMs:0,timerStartedAt:null,lastActivityAt:null,ownerDeviceId:!finished&&data.card?.owner?learning.currentDeviceId:'',
      takeoverAt:null,endReason:s.early?'ended-by-user':null,revealedWordId:s.revealed?s.queue[0]:null}
  })
  const wordStates=Object.fromEntries(data.words.map(w=>[w.id,{wordId:w.id,initialized:w.attempts>0,
    score:w.score,streak:w.streak,stageIndex:w.stage,dueAt:w.due,lastFeedbackAt:last.get(w.id)||null,
    mastered:w.mastered,feedbackCount:w.attempts,decayPointsApplied:0,pausedAt:null}]))
  learning.stored={...learning.stored,sessions,events,wordStates,timeSegments:[],clockOverrideMs:null,
    preferences:{...learning.stored.preferences,timezone:'Asia/Shanghai',...data.preferences}}
  learning.refreshDate()
}
