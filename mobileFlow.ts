import type { FlowPart } from './types'

const rows = (value: any): any[] => Array.isArray(value) ? value : value ? [value] : []

function mb(value: unknown, unit: unknown): number | undefined {
  if (value == null || !String(value).trim()) return undefined
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0) return undefined
  switch (String(unit ?? '03').toUpperCase()) {
    case '04': case '4': case 'G': case 'GB': return n * 1024
    case '03': case '3': case 'M': case 'MB': return n
    default: return undefined
  }
}

function part(total: unknown, used: unknown, left: unknown, unit: unknown): FlowPart | undefined {
  const t = mb(total, unit), u = mb(used, unit)
  const r = mb(left, unit) ?? (t !== undefined && u !== undefined && t >= u ? t - u : undefined)
  if (r === undefined || (t === 0 && !r && !u)) return undefined
  return {
    remainMB: r,
    totalMB: t ?? (u !== undefined ? u + r : undefined),
    usedMB: u ?? (t !== undefined && t >= r ? t - r : undefined),
  }
}

// 移动返回北京时间。只给日期时按当天结束失效，长期有效由 expireFlag 判定。
function expired(value: unknown, now: number): boolean {
  const m = String(value).match(/^(\d{4})-?(\d\d)-?(\d\d)(?:[ T](\d\d):(\d\d):(\d\d))?$/)
  if (!m) return false
  return Date.UTC(+m[1], +m[2] - 1, +m[3], Number(m[4] ?? 24) - 8, Number(m[5] ?? 0), Number(m[6] ?? 0)) <= now
}

function merge(parts: FlowPart[]): FlowPart | undefined {
  if (!parts.length) return undefined
  const sum = (key: 'usedMB' | 'totalMB') => parts.every(p => p[key] !== undefined)
    ? parts.reduce((n, p) => n + p[key]!, 0) : undefined
  return { remainMB: parts.reduce((n, p) => n + p.remainMB, 0), totalMB: sum('totalMB'), usedMB: sum('usedMB') }
}

// 分组内明细和汇总二选一，避免重复计算。N 不当成 0，也不影响其他有限额度包。
export function mobileFlows(groups: unknown, now = Date.now()) {
  const plansForTitle = new Set<string>()
  const general: FlowPart[] = [], targeted: FlowPart[] = []
  for (const g of rows(groups)) {
    if (g?.flowtype == null) continue
    const bucket = String(g.flowtype) === '1' ? targeted : general
    const plans = rows(g.planRemianFlowInfoRes)
    const active: FlowPart[] = []
    let skipped = false
    for (const plan of plans) {
      if (String(plan?.expireFlag) === '1' || expired(plan?.expireDate ?? plan?.endDate, now)) {
        skipped = true
        continue
      }
      // 通用组也可能包含多个加购包，仅使用唯一符合主套餐特征的名称。
      const name = String(plan?.planName ?? '').trim()
      if (String(g.flowtype) === '0' && /卡|套餐/.test(name) && !/加油|叠加|流量包|日包|月包|直充|赠送|权益包/.test(name)) {
        plansForTitle.add(name)
      }
      for (const f of rows(plan?.flowInfoRes)) {
        if (expired(f?.flowExpireDate, now)) { skipped = true; continue }
        const p = part(f?.totalRes, f?.usedRes, f?.remainRes, f?.unit || g.unit)
        if (p) active.push(p)
      }
    }
    if (active.length) bucket.push(...active)
    else if (!skipped) {
      const p = part(g.flowSumNum, g.flowUsdNum, g.flowRemainNum, g.unit)
      if (p) bucket.push(p)
    }
  }
  const planName = plansForTitle.size === 1 ? [...plansForTitle][0] : undefined
  return { planName, general: merge(general), targeted: merge(targeted) }
}
