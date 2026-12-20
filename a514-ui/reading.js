// The API stores Unicode code-point ranges. The original reader uses UTF-16 DOM offsets.
function makeOffsets(text) {
  const offsets = new Uint32Array(text.length + 1)
  let i=0, index=0
  for (const ch of text) { index+=ch.length; offsets[++i]=index }
  return offsets
}

export function readingSnapshot(data, store, library, opened) {
  const body=opened?.body ?? ''
  const offsets=makeOffsets(body)
  const words=new Map(library.words.map(w=>[w.id,w]))
  const groups=new Map()
  function occurrence(c,range,i) {
    const [a,b]=range
    const loaded=c.document===opened?.id
    const startOffset=loaded?offsets[a]:a, endOffset=loaded?offsets[b]:b
    const excerpt=loaded?body.slice(Math.max(0,startOffset-50),endOffset+50):c.original
    return {id:c.id+'-'+a+'-'+b,pageIndex:0,pageLabel:'正文',startOffset,endOffset,excerpt,sentence:excerpt}
  }
  store.candidates=data.candidates.map(c=>{
    const occurrences=c.positions.map((r,i)=>occurrence(c,r,i))
    if(!groups.has(c.document))groups.set(c.document,[])
    groups.get(c.document).push(c)
    if(c.word && words.has(c.word)){
      const refs=c.source_positions.map(([startOffset,endOffset,excerpt,a,b])=>({
        occurrenceId:c.id+'-'+a+'-'+b,pageIndex:0,pageLabel:'正文',
        startOffset,endOffset,excerpt,sentence:excerpt
      }))
      words.get(c.word).sources.push({id:c.id,title:c.source_title,documentId:c.document,candidateId:c.id,
        location:'正文 · '+refs.length+' 处',excerpt:refs[0].excerpt,pageIndex:0,startOffset:refs[0].startOffset,
        occurrences:refs,documentDeleted:false})
    }
    return {id:c.id,documentId:c.document,term:c.term,lemma:c.lemma,originalTerm:c.original,originalLemma:c.original,
      partOfSpeech:c.pos,definition:c.meaning,definitionSource:c.meaning?'手动修正':'待补充',lookupState:'unknown',
      occurrences,selectedOccurrenceId:occurrences[0].id,status:c.status,wordId:c.word,linkError:null,
      manuallyAdded:c.manual,corrected:c.version>1,createdAt:c.created,updatedAt:c.updated}
  })
  store.documents=data.documents.map(d=>{
    const entries=groups.get(d.id)||[]
    const loaded=d.id===opened?.id
    const count=entries.filter(c=>c.status==='pending').length
    return {id:d.id,displayName:d.name,originalName:d.original_name,kind:d.kind,sizeBytes:d.size,
      folderId:null,folderNameSnapshot:null,favorite:d.favorite,contentIdentity:d.identity,
      originalStored:true,sourceText:loaded?body:null,pages:loaded?[{index:0,label:'正文',text:body,parseStatus:'success',simulated:false}]:[],
      outline:[],parseStatus:'success',parseFailedPages:[],parseFailureReason:null,extractStatus:'success',
      extractFailureReason:null,reviewStatus:count===entries.length?'not-started':count?'reviewing':'completed',
      candidateIds:entries.map(c=>c.id),extractionConfigSnapshot:{...store.reading.extraction},
      importedAt:d.created,lastReadAt:d.last_read,readingPosition:{pageIndex:0,textOffset:0,scrollTop:d.scroll_top},
      bookmarks:[],note:loaded?opened.note:'',noteStatus:d.noted?'saved':'idle',noteSavedAt:d.noted,
      textEncoding:d.encoding,encodingNote:null,encodingSimulated:false,sourceBytesBase64:null,
      parseSimulatedFailure:false,extractSimulatedFailure:false,deletedAt:null,deletedFromFolderId:null,contentScenario:'normal'}
  })
}
