// remain-mobile / unicom.ts
// 中国联通账号数据查询
//
// - Cookie 能用就直接查; 查不动时用 token_online 换一套新 Cookie 再查一次
// - 续登会换一个新的 token_online, 必须存回去, 下次用新的
// - 接口不签名不加密, 只认 Cookie

import { fetch } from 'scripting'
import { CmccError, type Account, type FlowPart, type LedgerItem } from './types'

// Keychain: unicom.login.<手机号> = { appId, token, cookie }
const KEYCHAIN_LOGIN = 'unicom.login.'
// BoxJS: 抓取插件存的数组, 每项 { appId, token, cookie }, 手机号取 Cookie 里的 c_mobile
export const BOXJS_UNICOM = 'unicom_login'

const ORIGIN = 'https://m.client.10010.com'
const P_ONLINE = '/mobileService/onLine.htm'
const P_SUMMARY = '/mobileserviceimportant/home/queryUserInfoSeven'
const P_DETAIL = '/servicequerybusiness/operationservice/queryOcsPackageFlowLeftContentRevisedInJune'
// 余额详情 (本月实时话费 + 费用明细) 和套餐名; 在 mxx 主机, 表单字段留空即可
const MXX = 'https://mxx.client.10010.com'
const P_BALANCE = '/servicequerybusiness/balancenew/accountBalancenew.htm'
const P_PACKAGE = '/servicequerybusiness/queryPackage/myPackage'
// 个人信息: numberInfo.opendate 入网日期, 如 "2024年12月08日"
const P_INFO = '/servicequerybusiness/query/myInformationForMine'
// 「我的」页头部: 会员等级 levelTitle
const P_MEMBER = '/clientMyPage/v1/api/getMyUnicomDate'
// 联通省份代码 (Cookie city=013|130 的前段) → 省名
const PROVINCE: Record<string, string> = {
  '011': '北京', '013': '天津', '018': '河北', '019': '山西', '010': '内蒙古', '091': '辽宁', '090': '吉林', '097': '黑龙江',
  '031': '上海', '034': '江苏', '036': '浙江', '030': '安徽', '038': '福建', '075': '江西', '017': '山东', '076': '河南',
  '071': '湖北', '074': '湖南', '051': '广东', '059': '广西', '050': '海南', '083': '重庆', '081': '四川', '085': '贵州',
  '086': '云南', '079': '西藏', '084': '陕西', '087': '甘肃', '070': '青海', '088': '宁夏', '089': '新疆',
}
const VERSION = 'iphone_c@13.0200'
const UA = `ChinaUnicom4.x/13.2 (com.chinaunicom.mobilebusiness; iOS 18.0) Alamofire/4.7.3 unicom{version:${VERSION}}`

type Cred = { appId: string; token: string; cookie: string }

export const isUnicom = (tel: string) => Keychain.contains(KEYCHAIN_LOGIN + tel)

export async function loadUnicom(tel: string, report?: (text: string) => void): Promise<Account> {
  const raw = Keychain.get(KEYCHAIN_LOGIN + tel)
  if (!raw) throw new CmccError('no_cred', '未导入登录凭证')
  const cred = JSON.parse(raw) as Cred
  try {
    return await queryAll(tel, cred.cookie, report)
  } catch (e) {
    if (!(e instanceof CmccError) || e.kind !== 'auth') throw e
    return queryAll(tel, await relogin(tel, cred), report)
  }
}

export async function unicomRaw(tel: string): Promise<string> {
  let result = ''
  await loadUnicom(tel, text => { result = text })
  return result
}

// 余额必需，套餐明细失败时仍可从首页读取流量。
async function queryAll(tel: string, cookie: string, report?: (text: string) => void): Promise<Account> {
  const optional = (p: Promise<any>) => p.catch(e => {
    if (e instanceof CmccError && e.kind === 'auth') throw e
    return null
  })
  const form = 'language=chinese&channel=client'
  const [summary, detail, bal, pkg, mine, info] = await Promise.all([
    call(ORIGIN + `${P_SUMMARY}?version=${VERSION}&desmobiel=${tel}&showType=0`, cookie),
    optional(call(ORIGIN + P_DETAIL, cookie, '')),
    optional(call(MXX + P_BALANCE, cookie, form)),
    optional(call(MXX + P_PACKAGE, cookie, form)),
    optional(call(ORIGIN + P_MEMBER, cookie, JSON.stringify({ version: VERSION }), 'application/json')),
    optional(call(MXX + P_INFO, cookie, form)),
  ])
  if (summary.code !== 'Y') throw new CmccError('auth', `余额查询返回 ${summary.code}`)
  return buildAccount(tel, summary, detail, bal, pkg, mine, info, cookie, report)
}

/** body 为 undefined 时 GET, 否则 POST 表单 */
async function call(url: string, cookie: string, body?: string, type = 'application/x-www-form-urlencoded'): Promise<any> {
  const headers: Record<string, string> = { 'User-Agent': UA, Accept: 'application/json', Cookie: cookie }
  if (body !== undefined) headers['Content-Type'] = type
  let res: Response
  try {
    res = await fetch(url, body === undefined ? { headers } : { method: 'POST', headers, body })
  } catch (e) {
    throw new CmccError('network', `fetch failed: ${(e as Error).message}`)
  }
  if (!res.ok) throw new CmccError('network', `HTTP ${res.status}`)
  const text = await res.text()
  // Cookie 失效时返回纯文本 999999 / 999998
  if (/^\s*99999[89]\s*$/.test(text)) throw new CmccError('auth', `登录失效 [${text.trim()}]`)
  try {
    return JSON.parse(text)
  } catch {
    throw new CmccError('schema', 'response not JSON')
  }
}

/** token_online 换新 Cookie; 新 token 和 Cookie 存回 Keychain */
async function relogin(tel: string, cred: Cred): Promise<string> {
  if (!cred.appId || !cred.token) throw new CmccError('auth', '没有自动续期凭证')
  let res: Response
  try {
    res = await fetch(ORIGIN + P_ONLINE, {
      method: 'POST',
      headers: { 'User-Agent': UA, Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `appId=${encodeURIComponent(cred.appId)}&token_online=${encodeURIComponent(cred.token)}&version=${VERSION}`,
    })
  } catch (e) {
    throw new CmccError('network', `fetch failed: ${(e as Error).message}`)
  }
  if (!res.ok) throw new CmccError('network', `HTTP ${res.status}`)
  let out: any
  try {
    out = JSON.parse(await res.text())
  } catch {
    throw new CmccError('auth', '续登失败')
  }
  console.log('[unicom login]', out.code, out.desc ?? out.dsc ?? '')
  if (String(out.code) !== '0') throw new CmccError('auth', `续登失败 [${out.code}]`)

  const cookie = mergeCookies(cred.cookie, res.headers.get('set-cookie') ?? '')
  if (!/(^|; )ecs_token=/.test(cookie)) throw new CmccError('schema', 'login returned no ecs_token')
  const next: Cred = { appId: cred.appId, token: out.token_online || cred.token, cookie }
  Keychain.set(KEYCHAIN_LOGIN + tel, JSON.stringify(next))
  return cookie
}

/** 旧 Cookie 按名字覆盖上新下发的值; Set-Cookie 可能被合成一行, 按「, 名字=」切开 */
function mergeCookies(old: string, setCookie: string): string {
  const jar = new Map<string, string>()
  for (const part of old.split(';')) {
    const i = part.indexOf('=')
    if (i > 0) jar.set(part.slice(0, i).trim(), part.slice(i + 1).trim())
  }
  for (const line of setCookie.split(/,\s*(?=[^;,\s=]+=)/)) {
    const pair = line.split(';')[0]
    const i = pair.indexOf('=')
    if (i > 0) jar.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim())
  }
  return [...jar].map(([k, v]) => `${k}=${v}`).join('; ')
}

// ────────────────────────────────────────────────────────────
// 解析
// ────────────────────────────────────────────────────────────
function num(v: unknown): number | undefined {
  const n = parseFloat(String(v))
  return Number.isNaN(n) ? undefined : n
}

const list = (value: unknown): any[] => Array.isArray(value) ? value : []

function flowMB(value: unknown, unit: unknown): number | undefined {
  const match = String(value).trim().match(/^(\d+(?:\.\d+)?)\s*([KMGT]B?)?$/i)
  if (!match) return undefined
  const factors: Record<string, number> = { K: 1 / 1024, M: 1, G: 1024, T: 1024 ** 2 }
  const key = (match[2] || String(unit).trim()).toUpperCase().replace(/B$/, '')
  const mb = Number(match[1]) * factors[key]
  return Number.isFinite(mb) ? mb : undefined
}

function flowPart(remain: unknown, used: unknown, unit: unknown): FlowPart | undefined {
  const remainMB = flowMB(remain, unit)
  if (remainMB === undefined) return undefined
  const usedMB = flowMB(used, unit)
  return usedMB === undefined ? { remainMB } : { remainMB, usedMB, totalMB: remainMB + usedMB }
}

// 同组可能有只记用量的包。只累计有额度的包的余量，不能用整组已用量倒扣。
function packageQuota(rows: any[]): FlowPart | undefined {
  let totalMB = 0, remainMB = 0
  for (const row of rows) {
    if (!row || String(row.limited) === '1' || String(row.flowType) === '2'
      || String(row.addupItemCode) === '40008' || /定向|免流|专享免费流量/.test(row.addUpItemName ?? '')) continue
    const unit = row.unit || 'MB'
    const total = flowMB(row.total, unit)
    if (!total) continue
    const used = flowMB(row.use, unit)
    const left = flowMB(row.remain, unit) ?? (used === undefined ? undefined : total - used)
    if (left === undefined || left < 0 || left > total) return undefined
    totalMB += total
    remainMB += left
  }
  return totalMB ? { totalMB, remainMB, usedMB: totalMB - remainMB } : undefined
}

function buildAccount(tel: string, summary: any, detail: any, bal: any, pkg: any, mine: any, info: any, cookie: string, report?: (text: string) => void): Account {
  const items = list(summary?.data?.dataList)
  const item = (type: string) => items.find(x => String(x?.type).toLowerCase() === type)
  const balance = num(item('fee')?.number) ?? num(summary.feeResource?.feePersent)
  if (balance === undefined) throw new CmccError('schema', 'missing balance')

  const valid = detail && (detail.code == null || ['0000', 'Y', '0'].includes(String(detail.code)))
  const sums = list(detail?.flowSumList)
  const resources = list(detail?.resources)
  const resource = (type: string) => resources.find(x => String(x?.type).toLowerCase() === type)
  const part = (type: string) => {
    const f = sums.find(x => String(x?.flowtype) === type)
    return valid ? flowPart(f?.xcanusevalue, f?.xusedvalue, 'MB') : undefined
  }
  const flow = resource('flow')
  const home = item('flow')
  const root = summary.flowResource
  const direct = part('1')
  const rows = list(flow?.details)
  const quota = valid ? packageQuota(rows) : undefined
  // canuseFlowAllUnit 有时是展示单位。用固定为 MB 的通用已用量核对资源数值。
  const sumUsed = valid ? flowMB(sums.find(x => String(x?.flowtype) === '1')?.xusedvalue, 'MB') : undefined
  const rawUsed = flowMB(flow?.userResource, 'MB')
  const matchesMB = sumUsed !== undefined && sumUsed > 0 && rawUsed !== undefined && Math.abs(rawUsed - sumUsed) < 0.005
  const rawTotal = (rawUsed ?? 0) + (flowMB(flow?.remainResource, 'MB') ?? 0)
  const matchesQuota = quota?.totalMB !== undefined && Math.abs(rawTotal - quota.totalMB) < 0.01
  const unit = matchesMB || matchesQuota ? 'MB' : flow?.unit || detail?.canuseFlowAllUnit || 'MB'
  const fallback = valid ? flowPart(flow?.remainResource, flow?.userResource, unit) : undefined
  // 首页有时切换为“已用流量”，不能把已用量当成剩余量。
  const homePart = (title: unknown, value: unknown, unit: unknown) =>
    /已用|已使用|累计使用|总量/.test(String(title)) ? undefined : flowPart(value, undefined, unit)
  const fromHome = homePart(home?.remainTitle || home?.title, home?.number, home?.unit || home?.newUnit)
    ?? homePart(root?.dynamicFlowTitle, root?.flowPersent, root?.newUnit || 'MB')
  const homeIsUsed = sumUsed !== undefined && fromHome && Math.abs(fromHome.remainMB - sumUsed) <= 5.12
  const general = direct ?? quota ?? fallback ?? (homeIsUsed ? undefined : fromHome)
  const monthUsed = sumUsed ?? (quota?.totalMB !== undefined && fallback?.totalMB !== undefined
    && Math.abs(quota.totalMB - fallback.totalMB) < 1 ? fallback.usedMB : undefined)
  if (!direct && !quota && fallback && matchesMB) fallback.estimated = true
  const targeted = part('2')
  // 诊断完整返回各接口原始响应与流量解析摘要。
  if (report) {
    report(JSON.stringify({
      解析: {
        来源: direct ? 'flowSumList' : quota ? 'Flow.details' : fallback ? 'resources.Flow' : general ? '首页' : '无可用余量',
        资源单位: unit,
        通用余量MB: general?.remainMB,
        累计已用MB: monthUsed,
      },
      summary,
      detail,
      bal,
      pkg,
      mine,
      info,
    }, null, 2))
  }
  const v = valid ? resource('voice') : undefined
  const vRemain = num(v?.remainResource), vUsed = num(v?.userResource)
  const sm = valid ? resource('smslist') : undefined
  const sRemain = num(sm?.remainResource) ?? num(detail?.canUseSmsAll)
  const sUsed = num(sm?.userResource) ?? (sm ? 0 : undefined)
  const disk = item('clouddisk')
  const diskTotal = disk ? flowMB(disk.numberTotal, disk.unitTotal) : undefined
  const diskUsed = disk ? flowMB(disk.number, disk.unit) : undefined
  const cloud = diskTotal !== undefined && diskTotal > 0 && diskUsed !== undefined
    ? { totalMB: diskTotal, usedMB: diskUsed, remainMB: Math.max(0, diskTotal - diskUsed) }
    : undefined

  const member = String(mine?.data?.levelTitle ?? '') || undefined
  const credit = num(info?.data?.exclusiveService?.creditvale)
  const code = cookie.match(/(?:^|;\s*)city=(\d{2,3})\|/)?.[1]?.padStart(3, '0')
  const channel = code && PROVINCE[code] ? `${PROVINCE[code]}联通` : undefined
  const open = String(info?.data?.numberInfo?.opendate ?? '').match(/(\d{4})年(\d{1,2})月(\d{1,2})日/)
  const netYears = open ? Math.floor((Date.now() - new Date(+open[1], +open[2] - 1, +open[3]).getTime()) / 3.15576e9) / 10 : undefined
  const planName = String(pkg?.data?.productName ?? '').trim()
  const name = planName.replace(/套餐$/, '')
  return {
    balance,
    planName: planName || undefined,
    monthFee: num(bal?.realfeecust),
    general,
    monthGeneralUsedMB: monthUsed,
    targeted,
    voice: vRemain !== undefined && vUsed !== undefined ? { total: vRemain + vUsed, used: vUsed, remain: vRemain } : undefined,
    sms: sRemain !== undefined ? { total: sUsed !== undefined ? sRemain + sUsed : undefined, used: sUsed, remain: sRemain } : undefined,
    cloud,
    points: num(item('point')?.number),
    user: name || member || channel || netYears !== undefined || credit !== undefined ? { brand: name || undefined, member, channel, netYears, credit } : undefined,
    ledger: parseFees(bal?.realTimeFeeSpecialFlagThree),
    phoneTail: tel.slice(-4),
    stale: false,
    fetchedAt: Date.now(),
  }
}

// 本月费用明细: 嵌套的 bill { integrateitem, realfee }, 只取叶子项避免父子重复
function parseFees(tree: unknown): LedgerItem[] | undefined {
  const d = new Date()
  const time = new Date(d.getFullYear(), d.getMonth(), 1).getTime()
  const items: LedgerItem[] = []
  const walk = (x: any): void => {
    if (Array.isArray(x)) return x.forEach(walk)
    if (!x || typeof x !== 'object') return
    if (Array.isArray(x.subItems) && x.subItems.length) return x.subItems.forEach(walk)
    const amount = num(x.bill?.realfee)
    if (x.bill?.integrateitem && amount) items.push({ name: String(x.bill.integrateitem), amount, time })
  }
  walk(tree)
  return items.length ? items.sort((a, b) => b.amount - a.amount) : undefined
}

// ────────────────────────────────────────────────────────────
// 导入 / 删除 — 供 api.ts 调用
// ────────────────────────────────────────────────────────────
/** BoxJS 里的值 → 手机号和凭证; 手机号取 Cookie 里的 c_mobile */
export function saveUnicom(items: unknown[]): string[] {
  const tels: string[] = []
  for (const it of items) {
    const c = (typeof it === 'string' ? JSON.parse(it) : it) as Cred
    const tel = c?.cookie?.match(/(?:^|;\s*)c_mobile=(1\d{10})/)?.[1]
    if (!tel) throw new CmccError('schema', 'BoxJS 里的联通凭证格式不对')
    // 只抓到余额查询的 Cookie 时没有 appId / token: 能查, 过期后不能自动续期
    Keychain.set(KEYCHAIN_LOGIN + tel, JSON.stringify({ appId: c.appId ?? '', token: c.token ?? '', cookie: c.cookie }))
    tels.push(tel)
  }
  return tels
}

export const removeUnicom = (tel: string) => Keychain.remove(KEYCHAIN_LOGIN + tel)
