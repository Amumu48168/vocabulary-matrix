<template>
  <div class="v1-table-wrap">
    <table class="v1-table">
      <caption class="v1-sr-only">
        个人词库列表，共 {{ rows.length }} 条当前页记录
      </caption>
      <colgroup>
        <col class="v1-col-check" />
        <col class="v1-col-term" />
        <col class="v1-col-pos" />
        <col class="v1-col-def" />
        <col class="v1-col-nb" />
        <col class="v1-col-date" />
        <col class="v1-col-actions" />
      </colgroup>
      <thead>
        <tr>
          <th scope="col" class="v1-check-cell">
            <input
              type="checkbox"
              class="v1-checkbox"
              :checked="allPageSelected"
              :indeterminate="someSelected"
              aria-label="选择当前页全部词汇"
              @change="$emit('toggle-page', ($event.target as HTMLInputElement).checked)"
            />
          </th>
          <th scope="col">词汇</th>
          <th scope="col">词性</th>
          <th scope="col">释义</th>
          <th scope="col">笔记本</th>
          <th scope="col">添加时间</th>
          <th scope="col" class="v1-actions-head">操作</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in rows"
          :key="row.id"
          :class="{ 'is-selected': selectedIds.has(row.id) }"
          tabindex="0"
          :aria-label="`${row.term}，${row.partOfSpeech}，${row.definition || '待补充释义'}`"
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
          <td>
            <div class="v1-term-cell">
              <span class="v1-term" :title="row.term">{{ row.term }}</span>
              <V1ProficiencyMark :level="row.proficiency" :score="row.score" />
            </div>
          </td>
          <td class="v1-pos">{{ row.partOfSpeech || '—' }}</td>
          <td class="v1-definition">
            <span v-if="row.definition" :title="row.definition">{{ row.definition }}</span>
            <span v-else class="v1-empty-def">待补充释义</span>
          </td>
          <td class="v1-notebooks" :title="notebookText(row)">
            {{ notebookText(row) }}
          </td>
          <td class="v1-date">{{ formatDate(row.addedAt) }}</td>
          <td class="v1-actions-cell" @click.stop>
            <button type="button" class="v1-text-button" @click="$emit('open', row)">查看</button>
            <el-dropdown trigger="click" @command="(command: string) => handleCommand(command, row)">
              <button type="button" class="v1-more-button" aria-label="更多操作">···</button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item command="detail">查看详情</el-dropdown-item>
                  <el-dropdown-item command="defer" disabled>更多操作（D2）</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import V1ProficiencyMark from '@/v1/components/common/V1ProficiencyMark.vue'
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

function notebookText(row: V1VocabularyRow): string {
  return row.notebooks.length ? row.notebooks.map((item) => item.name).join('、') : '未关联'
}

function handleCommand(command: string, row: V1VocabularyRow): void {
  if (command === 'detail') emit('open', row)
}

function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}
</script>
