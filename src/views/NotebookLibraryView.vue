<template>
  <div class="page">
    <PageHeader
      title="单词本"
      :count="`${store.totalNotebooks} 个`"
      subtitle="按主题整理词汇。打开单词本即可管理词汇，或直接开始学习。"
    >
      <template #actions>
        <el-button type="primary" @click="openCreateDialog">
          <el-icon><Plus /></el-icon>新建单词本
        </el-button>
      </template>
    </PageHeader>

    <section v-if="notebooks.length" class="nb-grid">
      <article
        v-for="notebook in notebooks"
        :key="notebook.id"
        class="nb-card"
        @click="openNotebook(notebook.id)"
      >
        <div class="nb-card-top">
          <el-dropdown trigger="click" @click.stop>
            <button type="button" class="icon-btn sm" aria-label="更多操作" @click.stop>
              <el-icon><MoreFilled /></el-icon>
            </button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item @click="openNotebook(notebook.id)">管理词汇</el-dropdown-item>
                <el-dropdown-item @click="openRenameDialog(notebook)">重命名</el-dropdown-item>
                <el-dropdown-item divided @click="deleteNotebook(notebook)">删除单词本</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>

        <h2 class="nb-name">{{ notebook.name }}</h2>
        <p class="nb-meta">
          {{ notebook.wordIds.length }} 个词汇
          <span class="sep">·</span>
          {{ notebook.lastStudiedAt ? `上次学习 ${timeAgo(notebook.lastStudiedAt)}` : '尚未开始学习' }}
        </p>

        <div class="nb-progress" :title="`平均熟练度 ${avgProgressOf(notebook.id)}%`">
          <span class="nb-progress-label">平均熟练度</span>
          <div class="vm-progress"><span :style="{ width: `${avgProgressOf(notebook.id)}%` }"></span></div>
          <span class="nb-percent">{{ avgProgressOf(notebook.id) }}%</span>
        </div>

        <div class="nb-foot">
          <span class="nb-mastered">高熟练 L4+ {{ highLevelOf(notebook.id) }} / {{ notebook.wordIds.length }}</span>
          <el-button size="small" @click.stop="startLearning(notebook.id)">
            学习
            <el-icon class="el-icon--right"><ArrowRight /></el-icon>
          </el-button>
        </div>
      </article>

      <button type="button" class="nb-create" @click="openCreateDialog">
        <span class="nb-create-icon"><el-icon><Plus /></el-icon></span>
        <span>新建单词本</span>
      </button>
    </section>

    <EmptyState
      v-else
      :icon="Notebook"
      title="还没有单词本"
      description="创建一个单词本，把同一主题的词汇放进来；创建后即可添加词汇并开始学习。"
    >
      <el-button type="primary" @click="openCreateDialog">新建单词本</el-button>
    </EmptyState>

    <p class="demo-note"><span class="demo-dot"></span>演示数据 · 删除单词本不会删除其中的词汇</p>

    <!-- 新建 -->
    <el-dialog v-model="createVisible" title="新建单词本" width="460px" :close-on-click-modal="false">
      <div class="field">
        <label>名称</label>
        <el-input v-model="createForm.name" maxlength="24" show-word-limit placeholder="例如：雅思核心词 · Unit 4" />
      </div>
      <div class="field mt-16">
        <label>描述（可选）</label>
        <el-input v-model="createForm.description" type="textarea" :rows="2" placeholder="这个单词本用来做什么？" />
      </div>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" @click="submitCreate">创建</el-button>
      </template>
    </el-dialog>

    <!-- 重命名 -->
    <el-dialog v-model="renameVisible" title="重命名单词本" width="420px">
      <div class="field">
        <label>名称</label>
        <el-input v-model="renameForm.name" maxlength="24" show-word-limit @keyup.enter="submitRename" />
      </div>
      <template #footer>
        <el-button @click="renameVisible = false">取消</el-button>
        <el-button type="primary" @click="submitRename">保存</el-button>
      </template>
    </el-dialog>

    <NotebookDrawer
      :notebook-id="activeNotebookId"
      :open="drawerOpen"
      @update:open="handleDrawerOpen"
      @deleted="handleNotebookDeleted"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowRight, MoreFilled, Notebook, Plus } from '@element-plus/icons-vue'
import type { Notebook as NotebookType } from '@/types'
import { useAppStore } from '@/stores/app'
import { timeAgo } from '@/utils'
import { progressOf, scoreToLevel } from '@/utils/progress'
import PageHeader from '@/components/common/PageHeader.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import NotebookDrawer from '@/components/notebook/NotebookDrawer.vue'

const store = useAppStore()
const route = useRoute()
const router = useRouter()

const createVisible = ref(false)
const renameVisible = ref(false)
const renameTargetId = ref('')
const drawerOpen = ref(false)
const activeNotebookId = ref('')
const createForm = reactive({ name: '', description: '' })
const renameForm = reactive({ name: '' })

const notebooks = computed(() =>
  [...store.notebooks].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)),
)

function avgProgressOf(notebookId: string): number {
  return store.notebookProgress(notebookId)
}
function highLevelOf(notebookId: string): number {
  return store.wordsOfNotebook(notebookId).filter((word) => scoreToLevel(progressOf(word).score) >= 4).length
}

watch(
  () => route.query.notebook,
  (value) => {
    if (typeof value === 'string' && store.getNotebook(value)) {
      activeNotebookId.value = value
      drawerOpen.value = true
    } else {
      drawerOpen.value = false
    }
  },
  { immediate: true },
)

function clearNotebookQuery() {
  if (typeof route.query.notebook !== 'string') return
  const query = { ...route.query }
  delete query.notebook
  router.replace({ path: '/notebooks', query })
}

function openNotebook(notebookId: string) {
  router.push({ path: '/notebooks', query: { notebook: notebookId } })
}

function handleDrawerOpen(open: boolean) {
  drawerOpen.value = open
  if (!open) {
    clearNotebookQuery()
    activeNotebookId.value = ''
  }
}

function startLearning(notebookId: string) {
  router.push({ path: '/learning', query: { notebook: notebookId } })
}

function openCreateDialog() {
  createForm.name = ''
  createForm.description = ''
  createVisible.value = true
}

function submitCreate() {
  const name = createForm.name.trim()
  if (!name) {
    ElMessage.warning('请填写单词本名称')
    return
  }
  if (store.notebookNameTaken(name)) {
    ElMessage.warning('已存在同名单词本')
    return
  }
  const notebook = store.createNotebook({ name, description: createForm.description })
  if (!notebook) {
    ElMessage.error('创建失败，请重试')
    return
  }
  createVisible.value = false
  openNotebook(notebook.id)
  ElMessage.success('单词本已创建，可添加词汇或直接开始学习')
}

function openRenameDialog(notebook: NotebookType) {
  renameTargetId.value = notebook.id
  renameForm.name = notebook.name
  renameVisible.value = true
}

function submitRename() {
  const name = renameForm.name.trim()
  if (!name) {
    ElMessage.warning('名称不能为空')
    return
  }
  if (store.notebookNameTaken(name, renameTargetId.value)) {
    ElMessage.warning('已存在同名单词本')
    return
  }
  store.renameNotebook(renameTargetId.value, name)
  renameVisible.value = false
  ElMessage.success('已重命名')
}

async function deleteNotebook(notebook: NotebookType) {
  try {
    await ElMessageBox.confirm(
      `「${notebook.name}」将被删除，其中的 ${notebook.wordIds.length} 个词汇仍保留在词库中，并可在最近删除中恢复。`,
      '删除单词本',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' },
    )
  } catch {
    return
  }
  store.deleteNotebook(notebook.id)
  if (activeNotebookId.value === notebook.id) {
    drawerOpen.value = false
    clearNotebookQuery()
  }
  ElMessage.success('已删除单词本，词汇仍保留在词库')
}

function handleNotebookDeleted() {
  drawerOpen.value = false
  clearNotebookQuery()
  activeNotebookId.value = ''
}
</script>

<style scoped>
.nb-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
.nb-card {
  display: flex;
  flex-direction: column;
  padding: 24px;
  background: var(--vm-surface);
  border: 1px solid var(--vm-line);
  border-radius: var(--vm-radius-lg);
  cursor: pointer;
  transition: border-color 0.16s ease, transform 0.16s ease;
}
.nb-card:hover {
  border-color: var(--vm-line-strong);
  transform: translateY(-2px);
}
.nb-card-top {
  display: flex;
  align-items: flex-start;
  justify-content: flex-end;
  margin-bottom: 14px;
}
.nb-name {
  font-size: 17px;
  font-weight: 600;
  letter-spacing: -0.02em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.nb-meta {
  margin-top: 6px;
  font-size: 11.5px;
  color: var(--vm-ink-3);
}
.nb-meta .sep {
  margin: 0 5px;
  color: var(--vm-ink-4);
}
.nb-progress {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 22px;
}
.nb-progress .vm-progress {
  flex: 1;
}
.nb-progress-label {
  flex: 0 0 auto;
  font-size: 10px;
  color: var(--vm-ink-4);
  white-space: nowrap;
}
.nb-percent {
  font-size: 10.5px;
  color: var(--vm-ink-3);
  font-variant-numeric: tabular-nums;
}
.nb-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 18px;
  padding-top: 16px;
  border-top: 1px solid var(--vm-line);
}
.nb-mastered {
  font-size: 10.5px;
  color: var(--vm-ink-4);
}
.nb-create {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 218px;
  border: 1.5px dashed var(--vm-line-strong);
  border-radius: var(--vm-radius-lg);
  background: transparent;
  color: var(--vm-ink-3);
  font-size: 12.5px;
  cursor: pointer;
  transition: border-color 0.16s ease, color 0.16s ease;
}
.nb-create:hover {
  border-color: var(--vm-ink-4);
  color: var(--vm-ink);
}
.nb-create-icon {
  width: 34px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--vm-surface-2);
}
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.field label {
  font-size: 11px;
  color: var(--vm-ink-2);
}
@media (max-width: 1180px) {
  .nb-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 760px) {
  .nb-grid {
    grid-template-columns: 1fr;
  }
}

/* ===== V0.3 暖色精修 ===== */
.nb-grid {
  gap: 18px;
}
.nb-card {
  padding: 26px;
  border-radius: 16px;
  background: var(--vm-surface);
  border-color: var(--vm-line);
  box-shadow: var(--vm-shadow-soft);
}
.nb-card:hover {
  border-color: var(--vm-line-strong);
  transform: translateY(-3px);
  box-shadow: 0 24px 50px -34px rgba(16, 24, 40, 0.2);
}
.nb-icon {
  width: 44px;
  height: 44px;
  border-radius: 13px;
  font-size: 20px;
}
.nb-card:nth-child(3n + 1) .nb-icon {
  background: var(--vm-primary-soft);
}
.nb-card:nth-child(3n + 2) .nb-icon {
  background: var(--vm-success-soft);
}
.nb-card:nth-child(3n) .nb-icon {
  background: var(--vm-accent-soft);
}
.nb-name {
  font-size: 19px;
  font-weight: 600;
  letter-spacing: -0.02em;
}
.nb-meta {
  margin-top: 7px;
  font-size: 13px;
  color: var(--vm-ink-3);
}
.nb-progress {
  margin-top: 22px;
}
.nb-progress .vm-progress {
  height: 6px;
}
.nb-percent {
  font-size: 12px;
  color: var(--vm-ink-3);
}
.nb-foot {
  margin-top: 18px;
  padding-top: 16px;
}
.nb-mastered {
  font-size: 12px;
  color: var(--vm-ink-3);
}
.nb-foot :deep(.el-button) {
  height: 36px;
  padding: 0 14px;
  border-radius: 10px;
  background: var(--vm-primary-soft);
  color: var(--vm-primary);
  font-size: 13px;
}
.nb-foot :deep(.el-button:hover) {
  background: var(--vm-primary-soft);
  color: var(--vm-primary-hover);
}
.nb-card-top :deep(.icon-btn) {
  width: 34px;
  height: 34px;
}
.nb-create {
  min-height: 238px;
  border: 1.5px dashed var(--vm-line-strong);
  border-radius: 16px;
  background: rgba(255, 252, 247, 0.45);
  color: var(--vm-ink-3);
  font-size: 13.5px;
}
.nb-create:hover {
  border-color: var(--vm-primary);
  background: var(--vm-primary-soft);
  color: var(--vm-primary);
}
.nb-create-icon {
  width: 40px;
  height: 40px;
  background: var(--vm-surface);
  color: var(--vm-ink-2);
  border: 1px solid var(--vm-line);
}
.field label {
  font-size: 12.5px;
}
@media (max-width: 640px) {
  .nb-grid {
    grid-template-columns: 1fr;
  }
  .nb-card {
    padding: 22px;
  }
  .nb-name {
    font-size: 18px;
  }
  .nb-foot :deep(.el-button) {
    height: 38px;
  }
}



/* ===== V0.4 neutral light / dark ===== */
.nb-card { border-radius: var(--vm-radius-lg); box-shadow: none; }
.nb-card:hover { transform: translateY(-2px); box-shadow: var(--vm-shadow-soft); }
.nb-icon { border-radius: 10px; }
.nb-card:nth-child(3n) .nb-icon { background: var(--vm-warning-soft); color: var(--vm-warning); }
.nb-create { background: transparent; border-color: var(--vm-line-strong); }
.nb-foot :deep(.el-button) { background: var(--vm-primary-soft); color: var(--vm-primary); }



/* ===== V0.5 Apple ===== */
.nb-card {
  border: 1px solid var(--vm-line);
  border-radius: 24px;
  box-shadow: var(--vm-shadow-soft);
}
.nb-card:hover { transform: translateY(-2px); box-shadow: var(--vm-shadow-pop); }
.nb-icon { width: 46px; height: 46px; border-radius: 14px; font-size: 21px; }
.nb-name { font-size: 20px; font-weight: 650; letter-spacing: -0.03em; }
.nb-create { border: 1px dashed var(--vm-line-strong); border-radius: 24px; }
.nb-foot :deep(.el-button) {
  border-radius: 980px;
  background: var(--vm-primary-soft);
  color: var(--vm-primary);
}
.nb-grid { gap: 20px; }

</style>
