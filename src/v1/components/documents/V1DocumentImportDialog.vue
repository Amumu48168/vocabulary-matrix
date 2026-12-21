<template>
  <el-dialog
    :model-value="modelValue"
    title="导入文档"
    width="780px"
    :close-on-click-modal="false"
    class="v1-dialog v1-import-dialog"
    @update:model-value="(value: boolean) => $emit('update:modelValue', value)"
  >
    <p v-if="server" class="v1-dialog-hint">本机测试支持无密码 PDF（扫描页仅浏览）、UTF-8、带 BOM 的 UTF-16 TXT 和粘贴文本，最多 10 份。请只使用合成内容。</p>
    <p v-else class="v1-dialog-hint">
      支持合成 PDF、TXT 与粘贴文本；PDF 仅做模拟页/样例文本层，不宣称真实任意 PDF 解析。最多 10 份混合文件。
    </p>
    <div class="v1-import-modes">
      <button type="button" :class="{ active: mode === 'file' }" @click="mode = 'file'">文件</button>
      <button type="button" :class="{ active: mode === 'paste' }" @click="mode = 'paste'">粘贴文本</button>
    </div>

    <div v-if="mode === 'file'" class="v1-import-file">
      <input ref="fileInput" type="file" multiple accept=".pdf,.txt,text/plain,application/pdf" hidden @change="onFiles" />
      <button type="button" class="v1-button v1-button--secondary" @click="fileInput?.click()">选择 PDF / TXT</button>
      <span>PDF 最大 50MB · TXT 最大 5MB · 密码 PDF 拒绝</span>
    </div>
    <div v-else class="v1-import-paste">
      <label class="v1-form-row">
        <span>名称</span>
        <input v-model="pasteName" placeholder="例如：课堂摘录" />
      </label>
      <label class="v1-form-row">
        <span>文本</span>
        <textarea v-model="pasteText" rows="6" placeholder="粘贴英语原文；最多 10 万字符，保留段落与空行" />
      </label>
      <div class="v1-import-paste-foot">
        <span>{{ Array.from(pasteText).length }} / 100000 字符</span>
        <button type="button" class="v1-button v1-button--secondary" :disabled="!canAddPaste" @click="addPaste">加入批次</button>
      </div>
    </div>

    <div class="v1-import-target">
      <label>
        <span>目标文件夹</span>
        <select v-model="targetFolderId">
          <option value="">未分类</option>
          <option v-for="folder in store.activeFolders" :key="folder.id" :value="folder.id">{{ folder.name }}</option>
        </select>
      </label>
      <button type="button" class="v1-text-button" @click="createFolder">新建文件夹并选中</button>
      <span class="v1-import-quota">配额剩余 {{ formatBytes(store.availableBytes) }}</span>
    </div>

    <div v-if="pending.length" class="v1-import-list">
      <article v-for="(item, index) in pending" :key="item.key" class="v1-import-row">
        <div class="v1-import-row-main">
          <strong>{{ item.input.name }}</strong>
          <span>{{ item.input.kind.toUpperCase() }} · {{ formatBytes(item.input.sizeBytes) }}</span>
          <span v-if="item.input.textEncoding" class="v1-status-badge">{{ item.input.textEncoding }}</span>
          <span v-if="item.input.passwordProtected" class="v1-status-badge danger">密码 PDF</span>
        </div>
        <div v-if="plan[index]" class="v1-import-row-status">
          <span class="v1-status-badge" :class="planClass(plan[index].status)">{{ planLabel(plan[index].status) }}</span>
          <span v-if="plan[index].reason">{{ plan[index].reason }}</span>
          <select
            v-if="plan[index].status === 'duplicate-content' || plan[index].status === 'duplicate-trash'"
            v-model="resolutions[index]"
          >
            <template v-if="plan[index].status === 'duplicate-content'">
              <option v-if="plan[index].existingDocumentId" value="open-existing">打开已有</option>
              <option value="independent">独立导入</option>
              <option value="skip">跳过</option>
            </template>
            <template v-else>
              <option value="restore-trash">恢复回收站文档</option>
              <option value="independent">独立导入</option>
              <option value="skip">跳过</option>
            </template>
          </select>
        </div>
        <button type="button" class="v1-icon-button" aria-label="从批次移除" @click="removePending(index)">×</button>
      </article>
    </div>
    <p v-else class="v1-import-empty">尚未加入文件或粘贴文本。</p>

    <div v-if="result" class="v1-import-result">
      <strong>导入结果</strong>
      <div v-for="item in result.items" :key="`${item.documentId}-${item.name}`" :class="item.status">
        <span>{{ item.name }}</span>
        <span>{{ item.status === 'success' ? '成功' : item.status === 'failure' ? '失败' : '跳过' }} · {{ item.reason }}</span>
      </div>
    </div>
    <p v-if="error" class="v1-form-error">{{ error }}</p>

    <template #footer>
      <button type="button" class="v1-button v1-button--ghost" @click="close">取消</button>
      <button type="button" class="v1-button v1-button--primary" :disabled="!pending.length || executing" @click="execute">
        {{ executing ? '导入中…' : `导入 ${pending.length} 份` }}
      </button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { useConnection } from '@/v1/api/connection'
const server = useConnection()
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useV1DocumentStore } from '@/v1/stores/documents'
import { bytesToBase64, detectAndDecodeText } from '@/v1/documents/encoding'
import { hashBytes, hashText } from '@/v1/documents/identity'
import { formatBytes } from '@/v1/documents/format'
import type {
  V1ImportInput,
  V1ImportPlanItem,
  V1ImportResult,
  V1ImportResolvedItem,
} from '@/v1/documents/types'

const props = defineProps<{ modelValue: boolean; targetFolderId: string | null }>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  imported: [result: V1ImportResult]
}>()

const store = useV1DocumentStore()
const mode = ref<'file' | 'paste'>('file')
const fileInput = ref<HTMLInputElement | null>(null)
const pasteName = ref('')
const pasteText = ref('')
const targetFolderId = ref(props.targetFolderId ?? '')
const pending = ref<Array<{ key: string; input: V1ImportInput }>>([])
const resolutions = reactive<Record<number, V1ImportResolvedItem['action']>>({})
const executing = ref(false)
const error = ref('')
const result = ref<V1ImportResult | null>(null)

const canAddPaste = computed(() => Boolean(pasteName.value.trim() && pasteText.value.trim()) && Array.from(pasteText.value).length <= 100000)
const plan = computed<V1ImportPlanItem[]>(() => store.planImport(pending.value.map((item) => item.input), targetFolderId.value || null))

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    targetFolderId.value = props.targetFolderId ?? ''
    pending.value = []
    result.value = null
    error.value = ''
    for (const key of Object.keys(resolutions)) delete resolutions[Number(key)]
  },
)

watch(plan, (next) => {
  next.forEach((item, index) => {
    if (resolutions[index]) return
    resolutions[index] =
      item.status === 'ready'
        ? 'import'
        : item.status === 'duplicate-content'
          ? item.existingDocumentId
            ? 'open-existing'
            : 'independent'
          : item.status === 'duplicate-trash'
            ? 'restore-trash'
            : 'skip'
  })
})

function pushInput(input: V1ImportInput): void {
  if (pending.value.length >= 10) {
    error.value = '单次最多导入 10 份文件'
    return
  }
  pending.value.push({
    key: `${input.name}-${pending.value.length}-${Date.now()}`,
    input,
  })
  error.value = ''
  result.value = null
}

async function onFiles(event: Event): Promise<void> {
  const files = Array.from((event.target as HTMLInputElement).files ?? [])
  for (const file of files) {
    if (pending.value.length >= 10) {
      error.value = '单次最多导入 10 份文件'
      break
    }
    const lower = file.name.toLowerCase()
    const kind = lower.endsWith('.pdf') ? 'pdf' : lower.endsWith('.txt') ? 'txt' : null
    if (!kind) {
      error.value = `不支持的文件类型：${file.name}（仅 PDF/TXT）`
      continue
    }
    let text: string | null = null
    let bytesBase64: string | null = null
    let textEncoding: string | null = null
    let encodingNote: string | null = null
    let encodingSimulated = false
    let identity: string | null = null
    try {
      if (server && file.size > (kind==='pdf'?50:5)*1024*1024) {
        error.value = '文件过大，PDF 限 50 MB，TXT 限 5 MB';continue
      }
      const buffer = await file.arrayBuffer()
      identity = await hashBytes(buffer)
      if (server && kind==='pdf') {
        bytesBase64=bytesToBase64(buffer)
        text=await server.previewPdf(bytesBase64)
      }
      if (kind === 'txt') {
        const decoded = detectAndDecodeText(buffer, file.name)
        text = decoded.text
        textEncoding = decoded.encoding
        encodingNote = decoded.note
        encodingSimulated = decoded.simulated
        // 原型只保留可放入隔离存储的小型原始字节；更大文件明确不能手动重解码。
        if (server) {
          const bytes = new Uint8Array(buffer)
          textEncoding = bytes[0]===255 && bytes[1]===254 ? 'utf-16le' : bytes[0]===254 && bytes[1]===255 ? 'utf-16be' : 'utf-8'
          text = new TextDecoder(textEncoding,{fatal:true}).decode(bytes)
          encodingSimulated = false
          encodingNote = null
        }
        if (server || buffer.byteLength <= 700_000) bytesBase64 = bytesToBase64(buffer)
      }
    } catch {
      if (server && kind==='pdf') {
        error.value=file.name+' 无法解析，请检查密码保护、文件内容或解析资源限制'
        continue
      }
      text = kind === 'txt' ? '' : null
    }
    const scenario =
      lower.includes('scanned') ? 'scanned' : lower.includes('partial') ? 'partial' : 'normal'
    pushInput({
      name: file.name,
      kind,
      sizeBytes: file.size,
      text,
      folderId: targetFolderId.value || null,
      passwordProtected: !server && kind === 'pdf' && /password|protected|加密/.test(lower),
      simulateParseFailure: lower.includes('broken'),
      simulateExtractFailure: lower.includes('extract-fail'),
      contentScenario: scenario,
      textEncoding,
      encodingNote,
      encodingSimulated,
      bytesBase64,
      contentIdentity: identity,
    })
  }
  ;(event.target as HTMLInputElement).value = ''
}

async function addPaste(): Promise<void> {
  if (!canAddPaste.value) return
  const text = pasteText.value
  const identity = await hashText(text)
  pushInput({
    name: pasteName.value.trim().endsWith('.txt') ? pasteName.value.trim() : `${pasteName.value.trim()}.txt`,
    kind: 'paste',
    sizeBytes: new Blob([text]).size,
    text,
    folderId: targetFolderId.value || null,
    textEncoding: 'UTF-8',
    encodingNote: '网页粘贴文本按 UTF-8 保存',
    contentIdentity: identity,
  })
  pasteText.value = ''
  pasteName.value = ''
}

function removePending(index: number): void {
  pending.value.splice(index, 1)
  result.value = null
}

async function createFolder(): Promise<void> {
  const answer = await ElMessageBox.prompt('输入文件夹名称', '新建文件夹', {
    confirmButtonText: '创建',
    cancelButtonText: '取消',
    inputPattern: /\S+/,
    inputErrorMessage: '名称不能为空',
  }).catch(() => null)
  if (!answer) return
  const created = store.createFolder(answer.value)
  if (created.result === 'invalid') {
    ElMessage.warning(created.reason ?? '文件夹无效')
    return
  }
  targetFolderId.value = created.folder?.id ?? ''
}

function planLabel(status: V1ImportPlanItem['status']): string {
  return {
    ready: '可导入',
    invalid: '无效',
    'duplicate-content': '内容重复',
    'duplicate-trash': '回收站重复',
    quota: '配额不足',
  }[status]
}

function planClass(status: V1ImportPlanItem['status']): string {
  return { ready: 'success', invalid: 'danger', 'duplicate-content': 'warning', 'duplicate-trash': 'warning', quota: 'danger' }[status]
}

async function execute(): Promise<void> {
  if (!pending.value.length) return
  executing.value = true
  const actions = pending.value.map((_, index) => ({ action: resolutions[index] ?? 'import' }))
  if (server) {
    const {textHits} = await import('@/v1/documents/anchors')
    const batch = [...plan.value]
    const failed: number[] = []
    try {
      for (const [i,item] of batch.entries()) {
        const input = item.input
        if (actions[i].action==='skip') continue
        if (actions[i].action==='open-existing' && item.existingDocumentId) {
          window.location.assign('/v1/documents/'+item.existingDocumentId+'/reader')
          return
        }
        if (input.text==null || (!input.text && input.kind!=='pdf') || !['ready','duplicate-content'].includes(item.status)) {
          failed.push(i);continue
        }
        const saved=await server.command('importText',{
          title:input.name,content:input.kind==='paste'?input.text:'',file:input.bytesBase64||'',
          independent:actions[i].action==='independent',hits:textHits(input.text,store.reading.extraction),
        })
        if (!saved) failed.push(i)
      }
      if (failed.length) {
        pending.value=pending.value.filter((_,i)=>failed.includes(i))
        Object.keys(resolutions).forEach(k=>delete resolutions[Number(k)])
        error.value=failed.length+' 项未导入，成功项已保留。请检查编码、配额或重复内容。'
        return
      }
      ElMessage.success('导入处理完成')
      close()
    } finally { executing.value=false }
    return
  }
  const imported = store.executeImport(plan.value, actions, targetFolderId.value || null)
  result.value = imported
  executing.value = false
  emit('imported', imported)
  const failures = imported.items.filter((item) => item.status === 'failure').length
  if (failures) ElMessage.warning(`导入完成，${failures} 项失败；其余结果已保留`)
  else ElMessage.success('导入已创建，解析任务已进入任务中心')
}

function close(): void {
  emit('update:modelValue', false)
}
</script>
