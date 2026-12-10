<template>
  <section class="v1-page v1-notebooks-page">
    <header class="v1-page-head">
      <div>
        <h1>笔记本 <span class="v1-page-count">{{ store.activeNotebooks.length }}</span></h1>
        <p>按主题组织词汇；同一词汇可同时属于多个笔记本。</p>
      </div>
      <div class="v1-page-actions">
        <button type="button" class="v1-button v1-button--ghost" @click="router.push('/v1/notebooks/trash')">笔记本回收站</button>
        <button type="button" class="v1-button v1-button--primary" @click="openCreate">
          <el-icon><Plus /></el-icon>
          新建笔记本
        </button>
      </div>
    </header>

    <div v-if="store.activeNotebooks.length" class="v1-notebook-grid">
      <article
        v-for="notebook in sortedNotebooks"
        :key="notebook.id"
        class="v1-notebook-card"
        tabindex="0"
        @click="openNotebook(notebook.id)"
        @keydown.enter.prevent="openNotebook(notebook.id)"
      >
        <div class="v1-notebook-cover" :style="{ background: notebook.color }">
          <el-icon><component :is="iconOf(notebook.icon)" /></el-icon>
          <el-dropdown trigger="click" @command="(command: string) => handleCardCommand(command, notebook)" @click.stop>
            <button type="button" class="v1-notebook-more" aria-label="更多笔记本操作" @click.stop>···</button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="edit">编辑</el-dropdown-item>
                <el-dropdown-item command="delete">删除到回收站</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
        <div class="v1-notebook-body">
          <h2>{{ notebook.name }}</h2>
          <p>{{ notebook.description || '暂无描述' }}</p>
          <div class="v1-notebook-meta">
            <span>{{ store.notebookWordCount(notebook.id) }} 个词汇</span>
            <span>更新于 {{ formatDate(notebook.updatedAt) }}</span>
          </div>
        </div>
      </article>

      <button type="button" class="v1-notebook-add" @click="openCreate">
        <el-icon><Plus /></el-icon>
        <span>新建笔记本</span>
      </button>
    </div>

    <V1StatusState
      v-else
      type="empty"
      title="还没有笔记本"
      description="创建一个笔记本，把同一主题的词汇组织在一起。"
    >
      <button type="button" class="v1-button v1-button--primary" @click="openCreate">新建笔记本</button>
    </V1StatusState>

    <el-dialog v-model="dialogOpen" :title="editingId ? '编辑笔记本' : '新建笔记本'" width="520px" class="v1-dialog" :close-on-click-modal="false">
      <div class="v1-form">
        <label class="v1-form-row"><span>名称</span><input v-model="form.name" placeholder="例如：雅思阅读核心词" /></label>
        <label class="v1-form-row"><span>描述</span><input v-model="form.description" placeholder="可选：这个笔记本用来做什么？" /></label>
        <div class="v1-form-row">
          <span>颜色</span>
          <div class="v1-swatches">
            <button
              v-for="color in COLORS"
              :key="color"
              type="button"
              class="v1-swatch"
              :class="{ active: form.color === color }"
              :style="{ background: color }"
              :aria-label="`选择封面颜色 ${color}`"
              @click="form.color = color"
            ></button>
          </div>
        </div>
        <div class="v1-form-row">
          <span>图标</span>
          <div class="v1-icon-options">
            <button
              v-for="icon in ICONS"
              :key="icon.name"
              type="button"
              class="v1-icon-option"
              :class="{ active: form.icon === icon.name }"
              :aria-label="`选择图标 ${icon.label}`"
              @click="form.icon = icon.name"
            >
              <el-icon><component :is="icon.component" /></el-icon>
            </button>
          </div>
        </div>
      </div>
      <p v-if="formError" class="v1-form-error">{{ formError }}</p>
      <template #footer>
        <button type="button" class="v1-button v1-button--ghost" @click="dialogOpen = false">取消</button>
        <button type="button" class="v1-button v1-button--primary" @click="saveNotebook">保存（模拟）</button>
      </template>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  Collection,
  Document,
  FolderOpened,
  Notebook,
  Plus,
  Reading,
} from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useV1LibraryStore } from '@/v1/stores/library'
import type { V1Notebook } from '@/v1/types'
import V1StatusState from '@/v1/components/common/V1StatusState.vue'

const router = useRouter()
const store = useV1LibraryStore()
const dialogOpen = ref(false)
const editingId = ref('')
const formError = ref('')
const form = reactive({ name: '', description: '', color: '#DBEAFE', icon: 'Collection' })

const COLORS = ['#DBEAFE', '#DCFCE7', '#FEF3C7', '#FCE7F3', '#E0E7FF']
const ICONS = [
  { name: 'Collection', label: '集合', component: Collection },
  { name: 'Notebook', label: '笔记本', component: Notebook },
  { name: 'Reading', label: '阅读', component: Reading },
  { name: 'Document', label: '文档', component: Document },
  { name: 'FolderOpened', label: '文件夹', component: FolderOpened },
]

const sortedNotebooks = computed(() =>
  [...store.activeNotebooks].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)),
)

const iconMap = new Map(ICONS.map((item) => [item.name, item.component]))

function iconOf(name: string): (typeof ICONS)[number]['component'] {
  return iconMap.get(name) ?? Collection
}

function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function openCreate(): void {
  editingId.value = ''
  form.name = ''
  form.description = ''
  form.color = COLORS[store.activeNotebooks.length % COLORS.length]
  form.icon = ICONS[store.activeNotebooks.length % ICONS.length].name
  formError.value = ''
  dialogOpen.value = true
}

function openEdit(notebook: V1Notebook): void {
  editingId.value = notebook.id
  form.name = notebook.name
  form.description = notebook.description
  form.color = notebook.color
  form.icon = notebook.icon
  formError.value = ''
  dialogOpen.value = true
}

function saveNotebook(): void {
  if (!form.name.trim()) {
    formError.value = '笔记本名称不能为空'
    return
  }
  if (editingId.value) {
    store.updateNotebook(editingId.value, { ...form })
  } else {
    store.createNotebook({ ...form })
  }
  dialogOpen.value = false
  ElMessage.success(editingId.value ? '笔记本已模拟更新' : '笔记本已模拟创建')
}

function openNotebook(id: string): void {
  void router.push(`/v1/notebooks/${id}`)
}

function handleCardCommand(command: string, notebook: V1Notebook): void {
  if (command === 'edit') openEdit(notebook)
  if (command === 'delete') void deleteNotebook(notebook)
}

async function deleteNotebook(notebook: V1Notebook): Promise<void> {
  try {
    await ElMessageBox.confirm(
      `“${notebook.name}”将进入回收站。笔记本内词汇仍保留在个人词库。`,
      '删除笔记本',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  store.softDeleteNotebook(notebook.id)
  ElMessage.success('笔记本已移入模拟回收站')
}
</script>
