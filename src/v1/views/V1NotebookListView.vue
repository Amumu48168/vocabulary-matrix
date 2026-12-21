<template>
  <section class="v1-page v1-notebooks-page v1-chrome-page">
    <header class="v1-page-head">
      <div>
        <h1>单词本 <span class="v1-page-count">{{ store.activeNotebooks.length }}</span></h1>
        <p>按主题组织词汇；同一词汇可同时属于多个单词本。</p>
      </div>
      <div class="v1-page-actions">
        <button type="button" class="v1-button v1-button--ghost" @click="router.push('/v1/notebooks/trash')">单词本回收站</button>
        <button type="button" class="v1-button v1-button--primary" @click="openCreate">
          <el-icon><Plus /></el-icon>
          新建单词本
        </button>
      </div>
    </header>

    <div class="v1-book-toolbar">
      <RouterLink to="/v1/notebooks" class="v1-book-tab active">全部单词本</RouterLink>
      <RouterLink to="/v1/notebooks/trash" class="v1-book-tab">回收站 {{ store.trashedNotebooks.length }}</RouterLink>
      <label class="v1-select-control"><span class="v1-sr-only">单词本排序</span><select v-model="bookSort"><option value="recent">最近更新</option><option value="name">按名称</option></select></label>
      <span class="v1-book-toolbar-spacer"></span>
      <span class="v1-count">{{ sortedNotebooks.length }} / {{ store.activeNotebooks.length }} 个单词本</span>
    </div>

    <div class="v1-a514-book-scroll">
      <div v-if="sortedNotebooks.length" class="v1-notebook-grid">
        <article v-for="notebook in sortedNotebooks" :key="notebook.id" class="v1-notebook-card"
          tabindex="0" @click="openNotebook(notebook.id)" @keydown.enter.self.prevent="openNotebook(notebook.id)">
          <button type="button" class="v1-a514-book-open" @click.stop="openNotebook(notebook.id)">
            <span class="v1-a514-book-icon" :style="{ color: '#075985', backgroundColor: notebook.color }">
              <el-icon><component :is="iconOf(notebook.icon)" /></el-icon>
            </span>
            <span class="v1-a514-book-copy">
              <strong class="v1-a514-book-name">{{ notebook.name }}</strong>
              <span class="v1-a514-book-meta">{{ store.notebookWordCount(notebook.id) }} 个词汇</span>
              <span v-if="notebook.description" class="v1-a514-book-description" :title="notebook.description">{{ notebook.description }}</span>
            </span>
          </button>
          <div class="v1-a514-book-card-footer">
            <span>更新于 {{ formatDate(notebook.updatedAt) }}</span>
            <span class="v1-a514-book-actions">
              <button type="button" class="v1-a514-book-action" @click.stop="openEdit(notebook)">编辑</button>
              <button type="button" class="v1-a514-book-action danger" @click.stop="deleteNotebook(notebook)">删除</button>
            </span>
          </div>
        </article>
      </div>
      <V1StatusState v-else :type="store.activeNotebooks.length ? 'no-match' : 'empty'"
        :title="store.activeNotebooks.length ? '没有匹配的单词本' : '还没有单词本'"
        :description="store.activeNotebooks.length ? '尝试调整搜索条件。' : '创建一个单词本，把同一主题的词汇组织在一起。'">
        <button v-if="!store.activeNotebooks.length" type="button" class="v1-button v1-button--primary" @click="openCreate">新建单词本</button>
      </V1StatusState>
    </div>

    <el-dialog v-model="dialogOpen" :title="editingId ? '编辑单词本' : '新建单词本'" width="520px" class="v1-dialog" :close-on-click-modal="false">
      <div class="v1-form">
        <label class="v1-form-row"><span>名称</span><input v-model="form.name" placeholder="例如：雅思阅读核心词" /></label>
        <label class="v1-form-row"><span>描述</span><input v-model="form.description" placeholder="可选：这个单词本用来做什么？" /></label>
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
        <button type="button" class="v1-button v1-button--primary" @click="saveNotebook">{{ server ? '保存' : '保存（模拟）' }}</button>
      </template>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
import { useConnection } from '@/v1/api/connection'
const server = useConnection()
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useV1ChromeStore } from '@/v1/stores/chrome'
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
const chrome = useV1ChromeStore()
const dialogOpen = ref(false)
const editingId = ref('')
const formError = ref('')
const form = reactive({ name: '', description: '', color: '#DBEAFE', icon: 'Collection' })

const COLORS = ['#DBEAFE', '#DCFCE7', '#FEF3C7', '#FCE7F3', '#E0E7FF']
const ICONS = [
  { name: 'Collection', label: '集合', component: Collection },
  { name: 'Notebook', label: '单词本', component: Notebook },
  { name: 'Reading', label: '阅读', component: Reading },
  { name: 'Document', label: '文档', component: Document },
  { name: 'FolderOpened', label: '文件夹', component: FolderOpened },
]

const bookSort = ref<'recent' | 'name'>('recent')
const listQuery = computed(() => chrome.search.trim().toLowerCase())
const sortedNotebooks = computed(() =>
  [...store.activeNotebooks]
    .filter((notebook) => !listQuery.value || `${notebook.name} ${notebook.description}`.toLowerCase().includes(listQuery.value))
    .sort((a, b) => bookSort.value === 'name' ? a.name.localeCompare(b.name, 'zh-CN') || a.id.localeCompare(b.id) : b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id)),
)

onMounted(() => {
  chrome.configure({
    title: '单词本',
    subtitle: `${store.activeNotebooks.length} 个单词本`,
    searchVisible: true,
    searchPlaceholder: '搜索单词本',
    primaryLabel: '新建单词本',
    primaryVisible: true,
    primaryHandler: openCreate,
  })
  chrome.setSearch('')
})
watch(
  () => store.activeNotebooks.length,
  (count) => chrome.setSubtitle(`${count} 个单词本`),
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

async function saveNotebook(): Promise<void> {
  if (!form.name.trim()) {
    formError.value = '单词本名称不能为空'
    return
  }
  if (server) {
    const ok = await server.command(editingId.value ? 'editBook' : 'book', { ...form, book: editingId.value || null })
    if (!ok) { formError.value = '单词本未保存，请检查名称和长度'; return }
    dialogOpen.value = false
    ElMessage.success('单词本已保存')
    return
  }
  if (editingId.value) {
    store.updateNotebook(editingId.value, { ...form })
  } else {
    store.createNotebook({ ...form })
  }
  dialogOpen.value = false
  ElMessage.success(editingId.value ? '单词本已模拟更新' : '单词本已模拟创建')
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
      `“${notebook.name}”将进入回收站。单词本内词汇仍保留在个人词库。`,
      '删除单词本',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  store.softDeleteNotebook(notebook.id)
  ElMessage.success('单词本已移入模拟回收站')
}
</script>
