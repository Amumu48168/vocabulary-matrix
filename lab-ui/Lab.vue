<script setup>
import {ref, computed, onMounted, onUnmounted} from 'vue'

const channel=new BroadcastChannel('vm-lab-session')
channel.onmessage=()=>location.reload()
function checkInvite(){if(location.hash)location.reload()}
const pos=ref(''), detail=ref(null), entry=ref(null)
function inspect(word){entry.value=word;detail.value.showModal()}
const [account,ticket]=location.hash.slice(1).split('.')
history.replaceState(null,'','/')
const alias=ref(account==='B'?'B':'A'), invite=ref(ticket||''), password=ref('')
const data=ref(null), term=ref(''), meaning=ref(''), name=ref(''), selected=ref(''), query=ref('')
const busy=ref(false), error=ref(''), pending=ref(null), note=ref(''), mode=ref('new')
const limit=ref(50), target=ref(''), qty=ref(20)
const card=computed(()=>data.value?.card)
const current=computed(()=>data.value?.words.find(w=>w.id===card.value?.word))
const bookName=computed(()=>data.value?.books.find(b=>b.id===selected.value)?.name||'全部词汇')
const filtered=computed(()=>data.value?.words.filter(w=>(!selected.value||w.books.includes(selected.value))&&
 (w.term+' '+w.meaning).toLowerCase().includes(query.value.trim().toLowerCase()))||[])
function clear(){
  detail.value?.close();entry.value=null;pos.value='';data.value=null; pending.value=null; term.value=meaning.value=selected.value=query.value=name.value=target.value=note.value=''
  limit.value=50
}
async function api(path,body){
  const headers={'Content-Type':'application/json'}
  if(data.value){
    headers['X-CSRF-Token']=data.value.csrf
    headers['X-VM-Context']=data.value.context
  }
  const res=await fetch('/lab/'+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,
    signal:AbortSignal.timeout(9000),cache:'no-store'})
  if(!res.ok){
    if(res.status===401)clear()
    if(res.status<500)pending.value=null
    throw Error(({401:'请检查账户、邀请或密码并重新登录',403:'会话或操作权已改变，请刷新',404:'找不到此资源',409:'内容重复、队列为空或状态已改变，请刷新核对',422:'请检查必填内容及长度',429:'操作过于频繁，请稍后再试'})[res.status]||'服务未就绪')
  }
  return res.json()
}
async function refresh(){
  const next=await api('state')
  if(data.value&&data.value.context!==next.context)clear()
  data.value=next
}
async function guard(fn){
  if(busy.value)return
  busy.value=true;error.value=''
  try{await fn()}catch(e){error.value=pending.value?'响应待确认，请用原请求重试':e.message}
  finally{busy.value=false}
}
function login(){guard(async()=>{
  try{await api('access',{alias:alias.value,password:password.value,invite:invite.value})}
  finally{password.value=''}
  channel.postMessage('changed');invite.value='';await refresh()
})}
function logout(){guard(async()=>{await api('logout',{});channel.postMessage('changed');clear()})}
function send(action,extra={}){
  if(busy.value||pending.value&&action)return
  guard(async()=>{
    const cmd=pending.value||{request:crypto.randomUUID(),action,...extra}
    pending.value=cmd
    const result=await api('command',cmd)
    await refresh()
    pending.value=null;note.value=''
    if(cmd.action==='word'){term.value=meaning.value=query.value=pos.value='';note.value='已加入词库'}
    if(cmd.action==='book'){name.value='';choose(result.id)}
    if(cmd.action==='link'||cmd.action==='unlink')detail.value?.close()
    if(card.value)document.activeElement?.blur()
    if(result.finished)note.value='本轮完成 · 已反馈 '+result.done+' 词 · 跳过 '+result.skipped+' 词'
  })
}
function choose(id){selected.value=id;query.value='';limit.value=50}
function study(action){
  if(['end','takeover'].includes(action)&&!confirm(action==='end'?'确认提前结束本轮学习？':'接管后原窗口将只读，继续？'))return
  send(action,{study:card.value.id,word:card.value.word,version:card.value.version})
}
function key(e){
  if(!card.value?.owner||busy.value||pending.value||e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.target.closest('input,select,button'))return
  const a=({Space:'reveal',KeyS:'skip',Digit1:'know',Digit2:'unknown'})[e.code]
  if(!a||(a==='reveal'&&card.value.revealed)||(!card.value.revealed&&['know','unknown'].includes(a)))return
  e.preventDefault();study(a)
}
onMounted(()=>{window.addEventListener('hashchange',checkInvite);window.addEventListener('keydown',key);if(!ticket)guard(async()=>{try{await refresh()}catch(e){if(!e.message.startsWith('请检查账户'))throw e}})})
onUnmounted(()=>{channel.close();window.removeEventListener('hashchange',checkInvite);window.removeEventListener('keydown',key)})
</script>
<template>
<header><strong><i>V</i>Vocabulary Matrix</strong><span>本机联调 · 仅限合成数据</span>
<button v-if="data" @click="logout" :disabled="busy">账户 {{data.alias}} · 退出</button></header>
<div v-if="error" role="alert">{{error}} <button v-if="pending" @click="send()">重试确认</button>
<button v-else-if="data" @click="guard(refresh)">刷新</button></div>
<form v-if="!data" class="login" @submit.prevent="login">
<small>VOCABULARY MATRIX　/　LOCAL</small>
<h1>{{invite?'启用测试账户':'登录工作台'}}</h1>
<p>独立 PostgreSQL 测试库，环境停止后清空。请勿使用真实密码或私人内容。</p>
<label>测试账户<select v-model="alias" :disabled="!!invite"><option>A</option><option>B</option></select></label>
<label>{{invite?'设置临时密码':'临时密码'}}<input required autocomplete="off" type="password" v-model="password" placeholder="15–128 个字符"></label>
<button class="primary" :disabled="busy">{{invite?'启用并进入':'进入工作台'}}</button>
</form>
<main v-else>
<aside><small>个人空间</small><button :class="{active:!selected}" @click="choose('')">全部词汇 <b>{{data.words.length}}</b></button>
<small>单词本</small><button v-for="b in data.books" :key="b.id" :class="{active:selected===b.id}" @click="choose(b.id)">{{b.name}}</button>
<form @submit.prevent="send('book',{name})"><input aria-label="新建单词本" v-model="name" required maxlength="80" placeholder="新建单词本"><button title="新建">＋</button></form>
<p>已反馈 {{data.events}} 次</p></aside>
<section>
<div v-if="note" role="status">{{note}}</div>
<article v-if="card&&current">
<div class="bar"><small>{{card.review?'复习跳过项':'正在学习'}}　{{card.done}} / {{card.total}}</small>
<button v-if="card.owner" @click="study('end')">提前结束</button><button v-else @click="study('takeover')">接管学习</button></div>
<progress :value="card.done" :max="card.total"></progress>
<h2>{{current.term}}</h2><p>{{card.revealed?current.meaning:'先回想词义，再翻面'}}</p>
<div v-if="card.owner" class="actions">
<button v-if="!card.revealed" class="primary" @click="study('reveal')">显示释义　Space</button>
<template v-else><button @click="study('unknown')">不认识　2</button><button class="primary" @click="study('know')">认识　1</button></template>
<button @click="study('skip')">跳过　S</button></div><p v-else>此会话由另一设备控制，当前只读</p>
</article>
<template v-else>
<div class="bar"><h1>{{bookName}}</h1>
<form @submit.prevent="send('start',{mode,quantity:qty,book:selected||null})">
<select aria-label="学习模式" v-model="mode"><option value="new">新词学习</option><option value="due">到期复习</option><option value="free">自由学习</option></select>
<input type="number" aria-label="学习数量" min="1" max="50000" v-model.number="qty" required>
<button class="primary" :disabled="busy||!data.words.length">开始学习 →</button></form></div>
<form class="add" @submit.prevent="send('word',{term,meaning,pos,book:selected||null})">
<input required v-model="term" maxlength="255" placeholder="英文词汇" aria-label="英文词汇">
<input required v-model="meaning" maxlength="4096" placeholder="中文释义" aria-label="中文释义">
<input v-model="pos" maxlength="80" placeholder="词性（可选）" aria-label="词性">
<button class="primary" :disabled="busy">＋ 添加词汇</button></form>
<div class="bar filter"><input type="search" v-model="query" placeholder="搜索词汇或释义" aria-label="搜索" @input="limit=50">
<small>点击词汇查看详情及管理单词本</small></div>
<div class="row labels"><span>词汇 · {{filtered.length}}</span><span>熟练度</span><span>词性</span><span>释义</span></div>
<div v-for="w in filtered.slice(0,limit)" :key="w.id" class="row"><button class="term" @click="inspect(w)">{{w.term}}</button><span>{{w.score}}% {{w.mastered?'已掌握':''}}</span><span>{{w.pos||'—'}}</span><span>{{w.meaning}}</span></div>
<dialog ref="detail" aria-label="词汇详情">
<template v-if="entry">
<div class="bar"><h1>{{entry.term}}</h1><button @click="detail.close()">关闭</button></div>
<p>{{entry.pos}}　{{entry.meaning}}</p>
<p>单词本 · {{data.books.filter(b=>entry.books.includes(b.id)).map(b=>b.name).join('、')||'未加入'}}</p>
<select aria-label="目标单词本" v-model="target"><option value="">选择加入的单词本</option><option v-for="b in data.books" :value="b.id" :key="b.id">{{b.name}}</option></select>
<button :disabled="busy||!target||entry.books.includes(target)" @click="send('link',{word:entry.id,book:target})">加入</button>
<button v-if="selected" :disabled="busy" @click="send('unlink',{word:entry.id,book:selected})">移出当前单词本</button>
<p v-if="error">{{error}}</p>
</template></dialog>
<p v-if="!filtered.length">{{query?'没有匹配项':'在上方输入词汇与释义，开始积累。'}}</p>
<button v-if="filtered.length>limit" @click="limit+=50">加载更多</button>
</template>
</section></main>
</template>
