// remain-mobile / sanitize.ts
// 诊断信息脱敏：隐藏个人身份、号码、地址与凭证，保留余额、流量、语音、套餐和接口状态用于排查。

/** 业务排障必需的字段名（本身不隐藏，若值为对象/数组仍继续递归检查子字段） */
const KEEP_KEY = /^(?:planName|packName|productName|productOFFName|offerName|addUpItemName|resourcesName|flowResName|itemName|pkgName|brand|userBrand|userAge|userChannel|starLevel|starScore|levelTitle|title|subTitle|subTitleHh|barRightSubTitle|retCode|retDesc|resultCode|resultDesc|code|status|msg|message|unit|newUnit|canuseFlowAllUnit|flowtype|flowType|limited|balance|arrear|fee|finBalance|payAmount|realfee|realfeecust|flow|flowAll|flowUserd|flowUsed|voice|voiceAll|voiceUsed|total|used|use|remain|xcanusevalue|xusedvalue|remainResource|userResource|number|flowPersent|integral|pointValue|billingCycle|opendate|phoneBillRegion|phoneBillBars|phoneBill|addupItemCode|expendName|expendNum|expendTime)$/i

/** 叶子值需要直接隐藏的敏感字段名 */
const SENSITIVE_KEY = /(?:phone|mobile|msisdn|cellNum|telNum|telNo|accNbr|accNo|acctId|acctNo|accountId|accountName|acctName|serviceNum|serialNumber|desmobiel|userLoginName|kdAccount|broadband|bindNum|shareNum|memberNum|mainNum|subNum|userName|custName|realName|trueName|ownerName|contactName|nickName|memberName|linkMan|certName|subscriberName|idCard|identity|certNo|certNum|certId|idNumber|address|addr|email|mail|wxId|wechat|birthday|birthDate|token|cookie|session|password|passwd|pwd|secret|auth|ticket|signature|access|bodyData|device|deviceUid|androidId|imei|imsi|iccid|openId|unionId|custId|userId|subsId|prodInstId|contractNo|bankCard|cardNo|clientIp|ipAddr)|^(?:tel|account|sign|xk|mac|ip|qq)$/i

const shiftTel = (s: string) => [...s].map(c => String.fromCharCode(c.charCodeAt(0) + 2)).join('')

export function isSensitiveKey(key: string): boolean {
  const k = key.trim()
  if (!k || KEEP_KEY.test(k)) return false
  return SENSITIVE_KEY.test(k)
}

export function sanitizeText(input: string, tels: string[] = []): string {
  let out = input
  for (const raw of tels) {
    const tel = raw.trim()
    if (!tel) continue
    out = out.split(tel).join('[手机号]')
    const shifted = shiftTel(tel)
    if (shifted && shifted !== tel) out = out.split(shifted).join('[手机号]')
  }
  // URL 查询参数中的敏感字段
  out = out.replace(
    /([?&](?:token|ticket|cookie|session|auth|sign|password|pwd|secret|access_token|phone|mobile|tel|desmobiel|account)=)[^&\s"'`]+/gi,
    '$1[已隐藏]',
  )
  // JWT
  out = out.replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, '[凭证]')
  // 邮箱
  out = out.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[邮箱]')
  // 18 位中国居民身份证号
  out = out.replace(
    /(^|[^\d])[1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx](?=$|[^\d])/g,
    '$1[证件号]',
  )
  // 已半脱敏的手机号，如 138****1234
  out = out.replace(/(^|[^\d])1[3-9]\d\*+\d{2,4}(?=$|[^\d])/g, '$1[手机号]')
  // 大陆 11 位手机号（含可选 +86/0086 及空格/连字符分隔）
  out = out.replace(/(^|[^\d])(?:\+?86[\s-]?|0086[\s-]?)?1[3-9]\d[\s-]?\d{4}[\s-]?\d{4}(?=$|[^\d])/g, '$1[手机号]')
  // 长随机凭证串（至少 32 位且同时含字母与数字）
  out = out.replace(
    /(^|[^A-Za-z0-9_/.-])(?=[A-Za-z0-9_-]*[A-Za-z])(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]{32,}(?=$|[^A-Za-z0-9_/.-])/g,
    '$1[已隐藏]',
  )
  return out
}

export function sanitizeValue(value: unknown, tels: string[] = [], key = ''): unknown {
  if (value === null || value === undefined) return value
  if (Array.isArray(value)) return value.map(item => sanitizeValue(item, tels))
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = sanitizeValue(v, tels, k)
    }
    return out
  }
  if (isSensitiveKey(key)) return '[已隐藏]'
  if (typeof value === 'string') return sanitizeText(value, tels)
  if (typeof value === 'number') {
    const text = String(value)
    if (tels.includes(text) || /^1[3-9]\d{9}$/.test(text)) return '[手机号]'
  }
  return value
}

export function stringifySanitized(value: unknown, tels: string[] = [], space = 2): string {
  return sanitizeText(JSON.stringify(sanitizeValue(value, tels), null, space), tels)
}
