// remain-mobile / slots.ts
// 按样式和参数决定查哪几个号; 小组件和 App 内预览共用

import { loadAccount, listAccounts, readCache, carrierOf, CmccError, type Carrier } from './api'
import { histOf } from './history'
import { getNames } from './settings'
import { MULTI, type AccountRef, type StyleDef } from './styles/index'
import type { Slot } from './ui'

const CARRIER_SHORT: Record<Carrier, string> = { cmcc: '移动', unicom: '联通', telecom: '电信', broadnet: '广电' }
const defaultName = (carrier: Carrier, tel: string) => `${CARRIER_SHORT[carrier]} ${tel.slice(-4)}`

/** 未指定尾号时单号样式也保留账号槽位顺序(仅联网查当前页账号), 方便点击图标切换账户 */
export async function loadSlots(style: StyleDef, refs: AccountRef[], limit?: number, page = 0): Promise<Slot[]> {
  const tels = listAccounts()
  const names = getNames()
  if (!tels.length) return [{ name: '知余', tel: '', carrier: 'cmcc', error: new CmccError('no_cred', '未导入登录凭证') }]
  const multi = MULTI.includes(style.id)
  if (!multi && !refs.length && tels.length > 1) {
    const active = ((page % tels.length) + tels.length) % tels.length
    return Promise.all(tels.map(async (tel, i): Promise<Slot> => {
      const carrier = carrierOf(tel)
      const name = names[tel] ?? defaultName(carrier, tel)
      if (i !== active) return { name, tel, carrier, account: readCache(tel) ?? undefined, hist: histOf(tel) }
      try {
        return { name, tel, carrier, account: await loadAccount(tel, limit), hist: histOf(tel) }
      } catch (e) {
        return { name, tel, carrier, error: e as Error }
      }
    }))
  }
  const want: AccountRef[] = multi
    ? (refs.length ? refs : tels.map(t => ({ tail: t })))
    : [refs[0] ?? { tail: tels[0] }]
  return Promise.all(want.map(async (r): Promise<Slot> => {
    const tel = tels.find(t => t.endsWith(r.tail)) ?? ''
    const carrier = carrierOf(tel)
    // 参数里写的备注优先, 其次设置页的备注, 默认「运营商 尾号」
    const name = r.name ?? names[tel] ?? defaultName(carrier, tel || r.tail)
    try {
      return { name, tel, carrier, account: await loadAccount(r.tail, limit), hist: tel ? histOf(tel) : undefined }
    } catch (e) {
      return { name, tel, carrier, error: e as Error }
    }
  }))
}

/** 打开 App 时先显示上次的查询结果, 联网回来再刷新, 免得账号页先空几秒 */
export function cachedSlots(): Slot[] {
  const names = getNames()
  return listAccounts().map(tel => {
    const carrier = carrierOf(tel)
    return { name: names[tel] ?? defaultName(carrier, tel), tel, carrier, account: readCache(tel) ?? undefined, hist: histOf(tel) }
  })
}

/** 示例: 样式库预览用; 三家运营商各有, 主号通用、定向、语音都有, 副号欠费 */
export function sampleSlots(): Slot[] {
  const now = Date.now()
  const hist = {
    days: 7,
    daily: (key: string, n: number) => Array.from({ length: n }, (_, i) => (key === 'voice' ? 2 : [3100, 2400, 4800, 1900, 2200, 5600, 1800][i % 7])),
    today: (key: string) => (key === 'voice' ? 1 : 1800),
    avg: (key: string) => (key === 'voice' ? 1 : key === 'tgt' ? 1100 : 3200),
    lastMonthFee: 52,
  } as any
  return [
    {
      name: '主号', tel: '13800000001', carrier: 'cmcc', hist,
      account: {
        planName: '全球通畅享套餐', balance: 128.5, monthFee: 46, phoneTail: '0001', stale: false, fetchedAt: now, points: 2680,
        general: { totalMB: 102400, usedMB: 36000, remainMB: 66400 },
        targeted: { totalMB: 20480, usedMB: 16000, remainMB: 4480 },
        voice: { total: 300, used: 120, remain: 180 },
        user: { brand: '全球通', starLevel: 4, starScore: 1860, channel: '上海移动', netYears: 8.5 },
        ledger: [
          { name: '本月实时话费', amount: 46, time: now - 3600_000 },
          { name: '上月账单扣费', amount: 52, time: now - 7 * 86_400_000 },
        ],
      },
    },
    {
      name: '流量卡', tel: '13000000003', carrier: 'unicom', hist,
      account: {
        planName: '畅越全国冰激凌套餐-48元档', balance: 52.3, monthFee: 29, phoneTail: '0003', stale: false, fetchedAt: now, points: 830,
        general: { totalMB: 133120, usedMB: 46080, remainMB: 87040 },
        voice: { total: 200, used: 112, remain: 88 },
        sms: { total: 300, used: 0, remain: 300 },
        cloud: { totalMB: 61440, usedMB: 0, remainMB: 61440 },
        user: { brand: '冰激凌', member: '铂金会员', channel: '上海联通', netYears: 5.6, credit: 95 },
        ledger: [
          { name: '流量随意享套餐费', amount: 48, time: now - 3600_000 },
          { name: '流量叠加包月套餐费', amount: 15, time: now - 3600_000 },
        ],
      },
    },
    {
      name: '电信 0004', tel: '13300000004', carrier: 'telecom', hist,
      account: {
        planName: '5G全家福天翼标准套餐（329元）', balance: 86, monthFee: 39.1, phoneTail: '0004', stale: false, fetchedAt: now, points: 2958,
        general: { totalMB: 81920, usedMB: 6144, remainMB: 75776 },
        voice: { total: 300, used: 20, remain: 280 },
        cloud: { totalMB: 61440, usedMB: 3297, remainMB: 58143 },
        shareCount: 6,
        user: { brand: '星卡' },
        ledger: [
          { name: '5G全家福229元融合套餐', amount: 172.96, time: now - 3600_000 },
          { name: '天翼助理功能费', amount: 3.68, time: now - 3600_000 },
        ],
      },
    },
    {
      name: '广电 0002', tel: '19200000002', carrier: 'broadnet', hist,
      account: {
        planName: '福兔卡', balance: 12.6, phoneTail: '0002', stale: false, fetchedAt: now,
        general: { totalMB: 5120, usedMB: 1100, remainMB: 4020 },
        voice: { total: 0, used: 0, remain: 0 },
        sms: { remain: 0 },
        user: { brand: '广电套餐', starLevel: 1, netYears: 3.6 },
      },
    },
  ]
}
