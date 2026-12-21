<template>
  <div class="pdf-sheet" :style="{aspectRatio:layout.width+'/'+layout.height}">
    <img :src="'/lab/page/'+documentId+'/'+index" loading="lazy" alt="" draggable="false" @error="failed=true" />
    <span v-if="failed">页面加载失败，请重新打开文档。</span>
    <div v-else class="v1-read-text" :data-page-index="index">
      <template v-for="piece in pieces" :key="piece.start"><span v-if="piece.gap" class="gap">{{ piece.gap }}</span><span
        class="v1-read-seg" :style="piece.style" :data-start="piece.start" :data-end="piece.end"
        :data-candidate-id="piece.seg.candidateId" :data-occurrence-id="piece.seg.occurrenceId"
        :class="['candidate-'+piece.seg.status,{'v1-search-hit':piece.seg.search,'is-selected':selected && selected===piece.seg.occurrenceId}]"
        @click="$emit('select',piece.seg.candidateId,piece.seg.occurrenceId)">{{ piece.text }}</span></template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed,ref } from 'vue'
interface Segment {
  start:number; end:number; text:string; candidateId?:string; occurrenceId?:string; status?:string; search:boolean
}
const props=defineProps<{
  layout:{width:number;height:number;boxes:number[][]}
  index:number; documentId:string; segments:Segment[]; selected?:string|null
}>()
defineEmits<{select:[candidate?:string,occurrence?:string]}>()
const failed=ref(false)
const pieces=computed(()=>{
  const {width,height,boxes}=props.layout
  const content=props.segments.map(s=>s.text).join('')
  let cursor=0, i=0
  return boxes.map(([start,end,x,y,w,h,angle])=>{
    while(i+1<props.segments.length && props.segments[i].end<=start)i++
    const gap=content.slice(cursor,start)
    cursor=end
    const vertical=angle===90||angle===270
    const a=vertical?h:w, b=vertical?w:h
    return {start,end,gap,text:content.slice(start,end),seg:props.segments[i],style:{
      left:(x+w/2)*100/width+'%',top:(y+h/2)*100/height+'%',
      width:a*100/width+'%',height:b*100/height+'%',fontSize:b*100/width+'cqw',
      transform:'translate(-50%,-50%) rotate('+angle+'deg)',
    }}
  })
})
</script>

<style scoped>
.pdf-sheet {position:relative;container-type:inline-size;overflow:hidden;background:white}
img,.v1-read-text {position:absolute;inset:0;width:100%;height:100%}
img {pointer-events:none;user-select:none}
.v1-read-text {opacity:.48;user-select:text;white-space:pre}
.v1-read-seg,.gap {position:absolute;color:transparent!important;line-height:1;text-decoration:none!important}
.gap {font-size:0;pointer-events:none}
.v1-read-seg::selection {background:#38bdf8;color:transparent}
</style>
