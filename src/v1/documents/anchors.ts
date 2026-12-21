import { extractCandidateHits } from './extraction'
import type { V1ExtractionConfig } from './types'

export function textHits(text: string, config: V1ExtractionConfig) {
  const page = {index:0,label:'正文',text,parseStatus:'success' as const,simulated:false}
  const cp = new Uint32Array(text.length+1)
  let cursor=0, count=0
  for (const ch of text) {cursor+=ch.length;cp[cursor]=++count}
  return extractCandidateHits([page],config,true).map(hit=>({
    term:hit.term, lemma:hit.lemma,
    spans:hit.occurrences.map(o=>[cp[o.startOffset],cp[o.endOffset]]),
  }))
}
