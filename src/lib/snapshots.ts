// Only small, account-scoped JSON views. No media, cookies or login responses.
const budgets = {self:250000, feed:500000, discover:500000, people:500000, notes:250000}
type Group = keyof typeof budgets
type Row = {key:string; value:unknown}
const groups = new Map<Group,Row[]>()
const prefix = 'sv:views:v1:'
let owner = ''
let epoch = 0
export function changeViewer(name:string) {
  if (owner===name && name) return
  groups.clear()
  owner=name
  epoch++
  try {
    if (!name || localStorage.getItem(prefix+'viewer')!==name) {
      for(const k of Object.keys(budgets)) localStorage.removeItem(prefix+k)
      if(name) localStorage.setItem(prefix+'viewer',name)
      else localStorage.removeItem(prefix+'viewer')
    }
  } catch { /* storage is optional */ }
}
export const viewerEpoch=()=>epoch
function rows(group:Group) {
  if(!owner)return []
  let result=groups.get(group)
  if(!result) {
    try {
      if(localStorage.getItem(prefix+'viewer')===owner){
        const raw=JSON.parse(localStorage.getItem(prefix+group) || '[]')
        if(Array.isArray(raw))result=raw
      }
    } catch { /* discard unreadable snapshots */ }
    groups.set(group,result??=[])
  }
  return result
}
export function peek<T>(group:Group,key:string):T|null {
  return (rows(group).find(r=>r.key===key)?.value as T)??null
}
export function remember(group:Group,key:string,value:unknown,ticket:number) {
  if(!owner||epoch!==ticket)return
  const previous=rows(group)
  const old=previous.find(r=>r.key===key)
  if(old && JSON.stringify(old.value)===JSON.stringify(value))return
  const next=[{key,value},...previous.filter(r=>r.key!==key)].slice(0,group==='people'?5:12)
  const encoder=new TextEncoder()
  let json=JSON.stringify(next)
  while(next.length && encoder.encode(json).length>budgets[group]){
    next.pop()
    json=JSON.stringify(next)
  }
  groups.set(group,next)
  try{localStorage.setItem(prefix+group,json)}catch{ /* keep only the in-memory copy */ }
}
export const unchanged=(a:unknown,b:unknown)=>a===b||JSON.stringify(a)===JSON.stringify(b)
