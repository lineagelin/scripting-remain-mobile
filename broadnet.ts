// 中国广电 10099 微信小程序，兼容 ByteValley/NetTool 的 ComponentService。
import { fetch } from 'scripting'
import { CmccError, type Account } from './types'

const URL = 'https://wx.10099.com.cn/contact-web/api/busi/qryUserInfo'
const key = (tel: string) => 'broadnet.login.' + tel
type Login = { access: string; data: string }
export const isBroadnet = (tel: string) => Keychain.contains(key(tel))
export const removeBroadnet = (tel: string) => Keychain.remove(key(tel))

export function broadnetLogin(raw: string): Login {
  let settings
  try { settings = JSON.parse(raw)?.ChinaBroadnet?.Settings } catch {}
  const access = String(settings?.Access ?? '').trim()
  const data = String(settings?.BodyData ?? '').trim()
  if (!access || !data) throw new CmccError('no_cred', '未找到广电凭证，请用 Loon 插件打开 10099 微信小程序查询余量')
  return { access, data }
}

function saved(tel: string): Login {
  const raw = Keychain.get(key(tel))
  if (!raw) throw new CmccError('no_cred', '请先导入广电账号')
  return JSON.parse(raw)
}

async function query(login: Login) {
  let res: Response
  try {
    res = await fetch(URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json', access: login.access,
        Referer: 'https://servicewechat.com/wxfa72ff5488bbd1d9/120/page-frame.html',
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 MicroMessenger/8.0.62 NetType/WIFI Language/zh_CN',
      },
      body: JSON.stringify({ data: login.data }),
    })
  } catch { throw new CmccError('network', '无法连接广电 10099') }
  const auth = new CmccError('auth', '广电凭证失效，请重新打开 10099 微信小程序查询余量并导入')
  if (res.status === 401 || res.status === 403) throw auth
  if (!res.ok) throw new CmccError('network', '广电 HTTP ' + res.status)
  let json: any
  try { json = await res.json() } catch { throw new CmccError('schema', '广电未返回有效的查询结果') }
  if (json?.status != null && !['000000', '0'].includes(String(json.status))) {
    if (/登录|认证|失效|过期|token/i.test(String(json.message || json.msg))) throw auth
    throw new CmccError('schema', '广电查询未成功，请确认小程序已登录并重新导入')
  }
  if (!json?.data?.userData || typeof json.data.userData !== 'object') throw new CmccError('schema', '广电未返回账户信息，请重新导入')
  return json.data
}

function numberOf(v: unknown) {
  const text = String(v ?? '').trim()
  return /^-?\d+(?:\.\d+)?$/.test(text) && Number.isFinite(Number(text)) ? Number(text) : undefined
}

function quota(left: unknown, sum: unknown, spent: unknown, keepZero = false) {
  const value = (x: unknown) => {
    const n = numberOf(x)
    return n !== undefined && n >= 0 ? n : undefined
  }
  const total = value(sum), used = value(spent)
  const remain = value(left) ?? (total !== undefined && used !== undefined && total >= used ? total - used : undefined)
  if (remain === undefined || (!keepZero && total === 0 && remain === 0)) return undefined
  if (total === undefined || total < remain) return { remain }
  return { remain, total, used: used ?? total - remain }
}

function parseNetYears(raw: unknown): number | undefined {
  const m = String(raw ?? '').match(/(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/)
  if (!m) return undefined
  const t = new Date(+m[1], +m[2] - 1, +m[3]).getTime()
  if (!Number.isFinite(t) || t > Date.now()) return undefined
  return Math.floor((Date.now() - t) / 3.15576e9) / 10
}

function account(tel: string, u: any): Account {
  const fen = numberOf(u.fee)
  const balance = numberOf(u.finBalance) ?? (fen === undefined ? undefined : fen / 100)
  if (balance === undefined) throw new CmccError('schema', '广电未返回有效余额')
  const flow = quota(u.flow, u.flowAll, u.flowUserd ?? u.flowUsed)
  const brand = u.packName ? String(u.packName).trim() || undefined : undefined
  const level = numberOf(u.userLevel?.userLevel)
  const starLevel = level !== undefined && level > 0 ? level : undefined
  const netYears = parseNetYears(u.openDate)
  const user = brand || starLevel !== undefined || netYears !== undefined
    ? { brand, starLevel, netYears }
    : undefined
  const smsRemain = numberOf(u.sms)
  return {
    balance, phoneTail: tel.slice(-4), fetchedAt: Date.now(), stale: false,
    general: flow && {
      remainMB: flow.remain / 1024,
      totalMB: flow.total === undefined ? undefined : flow.total / 1024,
      usedMB: flow.used === undefined ? undefined : flow.used / 1024,
    },
    voice: quota(u.voice, u.voiceAll, u.voiceUsed, true),
    sms: smsRemain !== undefined && smsRemain >= 0 ? { remain: smsRemain } : undefined,
    planName: brand,
    user,
  }
}

// 仅检查当前用户的号码字段，不从共享成员、联系人或任意数字串中猜号码。
function phones(data: any) {
  const full = new Set<string>(), tails = new Set<string>()
  for (const obj of [data.userData, data, data.userInfo, data.userData?.userInfo]) {
    for (const [key, value] of Object.entries(obj ?? {})) {
      if (!/^(?:mobile|phone|tel|msisdn|serial|service|acc)(?:no|num|number|nbr)?$/i.test(key.replace(/_/g, ''))) continue
      if (typeof value !== 'string' && typeof value !== 'number') continue
      const n = String(value).replace(/[\s()-]/g, '').replace(/^(?:\+?86|0086)(?=1)/, '')
      if (/^1[3-9]\d{9}$/.test(n)) full.add(n)
      if (/^1\d{2}\*{4}\d{4}$/.test(n)) tails.add(n.slice(-4))
    }
  }
  return { full: [...full], tails: [...tails] }
}

export async function prepareBroadnet(login: Login, tels: string[], ask: (tail?: string) => Promise<string | null>) {
  const data = await query(login)
  const result = account('', data.userData)
  const { full, tails } = phones(data)
  const encoded = JSON.stringify(login)
  const existing = tels.find(t => Keychain.get(key(t)) === encoded)
  const tail = tails.length === 1 ? tails[0] : undefined
  const matches = (n: string) => (!full.length || full.includes(n)) && (!tail || n.endsWith(tail))
  if (existing && !matches(existing)) throw new CmccError('schema', '广电返回的号码与已绑定号码不一致，请核对小程序账号')
  const detected = full.length === 1 && matches(full[0]) ? full[0] : existing
  const tel = detected ?? (await ask(tail))?.trim()
  if (!tel) return null
  if (!/^1[3-9]\d{9}$/.test(tel)) throw new CmccError('schema', '请输入 11 位广电手机号')
  if (!matches(tel)) throw new CmccError('schema', '号码与广电返回的信息不一致，请核对小程序账号')
  return { tel, result: { ...result, phoneTail: tel.slice(-4) }, save: () => Keychain.set(key(tel), encoded) }
}

export async function loadBroadnet(tel: string) {
  const data = await query(saved(tel))
  const { full, tails } = phones(data)
  if ((full.length && !full.includes(tel)) || (tails.length === 1 && !tel.endsWith(tails[0])))
    throw new CmccError('auth', '广电号码与绑定信息不一致，请重新导入')
  return account(tel, data.userData)
}

export async function broadnetRaw(tel: string) {
  const data = await query(saved(tel))
  const { full, tails } = phones(data)
  return JSON.stringify({
    号码识别: full.length === 1 ? '完整' : full.length > 1 ? '多个候选' : tails.length ? '已脱敏' : '未识别',
    data,
  }, null, 2)
}
