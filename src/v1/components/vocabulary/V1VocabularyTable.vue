<template>
  <div class="v1-table-wrap">
    <table class="v1-table v1-library-table" aria-label="个人词库">
      <caption class="v1-sr-only">个人词库列表，共 {{ rows.length }} 条已加载记录</caption>
      <colgroup>
        <col class="v1-col-check" />
        <col class="v1-col-term" />
        <col class="v1-col-score" />
        <col class="v1-col-pos" />
        <col class="v1-col-def" />
      </colgroup>
      <thead>
        <tr>
          <th scope="col" class="v1-check-cell">
            <input
              type="checkbox"
              class="v1-checkbox"
              :checked="allPageSelected"
              :indeterminate="someSelected"
              aria-label="选择已加载全部词汇"
              @change="$emit('toggle-page', ($event.target as HTMLInputElement).checked)"
            />
          </th>
          <th scope="col">词汇</th>
          <th scope="col" class="v1-score-head"><span>熟练度</span></th>
          <th scope="col">词性</th>
          <th scope="col">释义</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in rows"
          :key="row.id"
          :class="{ 'is-selected': selectedIds.has(row.id) }"
          tabindex="0"
          :aria-label="`${row.term}，熟练度 ${Math.round(row.score)}%，${row.partOfSpeech || '无词性'}，${row.definition || '待补充释义'}`"
          @click="$emit('open', row)"
          @keydown.enter.prevent="$emit('open', row)"
          @keydown.space.prevent="$emit('open', row)"
        >
          <td class="v1-check-cell" @click.stop>
            <input
              type="checkbox"
              class="v1-checkbox"
              :checked="selectedIds.has(row.id)"
              :aria-label="`选择 ${row.term}`"
              @change="$emit('toggle', row, ($event.target as HTMLInputElement).checked)"
            />
          </td>
          <td class="v1-term-cell"><span class="v1-term" :title="row.term">{{ row.term }}</span></td>
          <td class="v1-score-cell"><span class="v1-a514-percent">{{ Math.round(row.score) }}%</span></td>
          <td class="v1-pos"><span class="v1-a514-single-preview" :title="row.partOfSpeech">{{ row.partOfSpeech || '—' }}</span></td>
          <td class="v1-definition">
            <span v-if="row.definition" class="v1-a514-single-preview" :title="row.definition">{{ row.definition }}</span>
            <span v-else class="v1-empty-def">待补充释义</span>
          </td>
        </tr>
      </tbody>
    </table>
    <slot />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { V1VocabularyRow } from '@/v1/types'

const props = defineProps<{
  rows: V1VocabularyRow[]
  selectedIds: Set<string>
}>()

const emit = defineEmits<{
  open: [row: V1VocabularyRow]
  toggle: [row: V1VocabularyRow, checked: boolean]
  'toggle-page': [checked: boolean]
}>()

const allPageSelected = computed(
  () => props.rows.length > 0 && props.rows.every((row) => props.selectedIds.has(row.id)),
)
const someSelected = computed(
  () => !allPageSelected.value && props.rows.some((row) => props.selectedIds.has(row.id)),
)

void emit
</script>
