import {ElMessage,ElMessageBox} from 'element-plus'
import {project} from './projection'

export const channel=new BroadcastChannel('vm-a514-session')
channel.onmessage=()=>location.replace('/v1/vocabulary')
window.addEventListener('pageshow',event=>{if(event.persisted) location.reload()})
export async function api(path,body,session){
  const headers={'Content-Type':'application/json'}
  if(session){
    headers['X-VM-Context']=session.context
    headers['X-CSRF-Token']=session.csrf
  }
  const res=await fetch('/lab/'+path,{method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,
    headers,cache:'no-store',signal:AbortSignal.timeout(10000)})
  if(!res.ok){
    const message=({401:'请检查账户、邀请或密码',403:'会话或操作权限已变化',404:'记录不存在',
      409:'内容重复、无可用词汇或状态已变化',422:'请检查必填内容及长度',429:'操作频繁，请稍后重试'})[res.status]
    throw Object.assign(new Error(message||'服务暂不可用'),{status:res.status})
  }
  return res.json()
}

export function connect(initial,library,learning){
  let snapshot=initial, busy=false
  function apply(data){
    if(data.context!==initial.context){location.replace('/v1/vocabulary');return false}
    project(data,library,learning)
    snapshot=data
    return true
  }
  apply(initial)
  async function command(action,fields={}){
    if(busy){ElMessage.info('正在确认上一次操作');return false}
    busy=true
    const body={...fields,action,request:crypto.randomUUID()}
    try{
      for(;;){
        try{
          await api('command',body,initial)
          return apply(await api('state'))
        }catch(e){
          if(e.status===401){location.replace('/v1/login');return false}
          if(e.status<500){
            ElMessage.error(e.message)
            if([403,404,409].includes(e.status))apply(await api('state'))
            return false
          }
          try{
            await ElMessageBox.confirm('尚未确认服务端结果。使用原请求重新确认？','响应待确认',
              {confirmButtonText:'重试确认',cancelButtonText:'重新加载',closeOnClickModal:false})
          }catch{location.reload();return false}
        }
      }
    }finally{busy=false}
  }
  return {
    alias:initial.alias, command,
    async study(action,id){
      const c=snapshot.card
      if(!c||id!==c.id)return false
      return command(action,{word:c.word,study:id,version:c.version})
    },
    async logout(){
      if(busy)return
      try{await ElMessageBox.confirm('退出当前测试账户？','个人账户',{confirmButtonText:'退出',cancelButtonText:'取消'})}
      catch{return}
      await api('logout',{},initial)
      channel.postMessage('changed')
      location.replace('/v1/login')
    }
  }
}
