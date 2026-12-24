// remain-mobile / index.tsx
// App 页面 — 在 Scripting 里运行, 不是 widget. 写法同 loon-panel
//
// 底栏三页: 小组件 (预览、样式库、外观) / 账号 (导入、每个号的数据) / 设置 (刷新计划、BoxJS)

import * as Scripting from 'scripting'
import {
  Image,
  Label,
  Capsule,
  useRef,
  Button,
  ForEach,
  List,
  Section,
  Tab,
  TabView,
  useObservable,
  ColorPicker,
  HStack,
  Navigation,
  NavigationLink,
  NavigationStack,
  Picker,
  Circle,
  ScrollView,
  Script,
  Slider,
  Spacer,
  Text,
  TextField,
  Toggle,
  VStack,
  ZStack,
  Widget,
  Path,
  useEffect,
  useState,
} from 'scripting'
import type { Color } from 'scripting'

import { readBroadnetLogin, importBroadnet, importFromBoxJS, diagnoseAccount, removeAccount, clearCache, listAccounts, setAccountOrder, formatFlow, CmccError } from './api'
import { Page, Card, Stage, Grid, Block, Panel, NavTile, Group, ActionRow, InfoRow, Chip, SmallButton } from './kit'
import { DEFAULT_CRON, nextCron } from './cron'
import { getData, setData, boxjsHost, DEFAULT_HOST, getLook, setLook, getDefaults, setDefault, getNames, setName, RECOMMENDED_BG, type Look, type Family, type DataPrefs, type TitleMode } from './settings'
import { metersOf, amount, starText, Logo, CARRIER_NAME, pointsText, netText, errorText, hhmm, chunk, type Slot, type Meter } from './ui'
import { STYLES, MULTI, NEEDS_HIST, stylesFor, styleById, paramOf, renderStyle, type StyleDef } from './styles/index'
import { loadSlots, sampleSlots, cachedSlots } from './slots'
import { TelecomAuthPage } from './telecom_auth'

const BG_PATH = () => Path.join(FileManager.appGroupDocumentsDirectory, 'cmcc', 'background.jpg')

async function main() {
  await Navigation.present({ element: <Home />, modalPresentationStyle: 'fullScreen', swipeBackBehavior: 'dismiss' })
  Script.exit()
}

// ─────────────────────────────────────────────────────────────
// 共用
// ─────────────────────────────────────────────────────────────
type Shared = { slots: Slot[]; setSlots: (s: Slot[]) => void; reload: (force?: boolean) => Promise<void> }

const BOX: Record<Family, { width: number; height: number }> = {
  systemSmall: { width: 158, height: 158 },
  systemMedium: { width: 338, height: 158 },
  systemLarge: { width: 338, height: 354 },
  accessoryCircular: { width: 76, height: 76 },
  accessoryRectangular: { width: 172, height: 76 },
  accessoryInline: { width: 172, height: 34 },
}

const FAMILY_NAME: Record<Family, string> = {
  systemSmall: '小号', systemMedium: '中号', systemLarge: '大号', accessoryCircular: '锁屏圆形', accessoryRectangular: '锁屏长条', accessoryInline: '锁屏单行',
}

type SizeTab = 'systemSmall' | 'systemMedium' | 'systemLarge' | 'lock'

/** 预览用的号: 单号样式只给第一个, 多号样式给全部 */
const slotsFor = (style: StyleDef, all: Slot[]) => (MULTI.includes(style.id) ? all : all.slice(0, 1))

/** 有真实数据用真实的, 没有用示例 */
const previewSlots = (p: Shared) => (p.slots.some(s => s.account) ? p.slots : sampleSlots())

/** 按真实尺寸渲染一个小组件; scale < 1 时整体缩小 */
function Preview(props: { style: StyleDef; family: Family; slots: Slot[]; look?: Look; scale?: number }) {
  const box = BOX[props.family]
  const k = props.scale ?? 1
  const view = renderStyle(props.style, props.family, { inApp: true, slots: slotsFor(props.style, props.slots), look: props.look ?? getLook(), page: 0 })
  const room = props.family.startsWith('system') ? 12 : 0
  return (
    <ZStack frame={{ width: box.width * k, height: (box.height + room) * k }}>
      <VStack frame={{ width: box.width, height: box.height + room }} scaleEffect={k}>{view}</VStack>
    </ZStack>
  )
}

const tailsOf = (slots: Slot[]) => slots.filter(s => s.account).map(s => s.account!.phoneTail)

/** 某个样式的桌面参数: 同屏多号的样式带上尾号, 最多 4 个, 小号 2 个 */
const paramFor = (s: StyleDef, f: Family, slots: Slot[]) => paramOf(s, ['S', 'X', 'Y', 'Z'].includes(s.id) ? tailsOf(slots).slice(0, f === 'systemSmall' ? 2 : 4) : [])

const notes = (s: StyleDef, real: boolean) => [!real ? '示例数据' : '', NEEDS_HIST.includes(s.id) ? '需要几天历史' : ''].filter(Boolean).join(' · ')

// ─────────────────────────────────────────────────────────────
// 底栏
// ─────────────────────────────────────────────────────────────
function Home() {
  const dismiss = Navigation.useDismiss()
  const [slots, setSlots] = useState<Slot[]>(cachedSlots())
  const [tick, setTick] = useState(0)
  const tab = useObservable<number>(0)

  useEffect(() => { reload() }, [])

  async function reload(force = false) {
    if (force) clearCache()
    // 没有账号时 (首次使用, 或脚本被重新导入后 Keychain 清空) 先试着从 BoxJS 取; Loon 没开就走正常的导入引导
    if (!listAccounts().length) await importFromBoxJS(boxjsHost(getData().host)).catch(() => {})
    setSlots(listAccounts().length ? await loadSlots(styleById('W')!, []) : [])
    setTick(tick + 1)
    Widget.reloadAll()
  }

  const shared: Shared = { slots, setSlots, reload }
  const close = (
    <Button action={dismiss}>
      <Image systemName="chevron.left" accessibilityLabel="返回" />
    </Button>
  )
  const onChanged = () => setTick(tick + 1)

  return (
    <TabView selection={tab}>
      <Tab title="小组件" systemImage="square.grid.2x2.fill" value={0}>
        <NavigationStack><WidgetTab shared={shared} close={close} onChanged={onChanged} toAccounts={() => tab.setValue(1)} /></NavigationStack>
      </Tab>
      <Tab title="账号" systemImage="person.crop.circle.fill" value={1}>
        <NavigationStack><AccountsTab {...shared} close={close} /></NavigationStack>
      </Tab>
      <Tab title="设置" systemImage="gearshape.fill" value={2}>
        <NavigationStack><SettingsTab slots={slots} reload={reload} close={close} onChanged={onChanged} /></NavigationStack>
      </Tab>
    </TabView>
  )
}

const GALLERY: Partial<Record<Family, number>> = { systemSmall: 0.8, systemMedium: 0.62, systemLarge: 0.5 }

// ─────────────────────────────────────────────────────────────
// 小组件页: 当前默认样式的预览 + 同尺寸其他样式 + 样式库 / 外观
// ─────────────────────────────────────────────────────────────
function WidgetTab(props: { shared: Shared; close: any; onChanged: () => void; toAccounts: () => void }) {
  const { shared } = props
  const [family, setFamily] = useState<Family>('systemMedium')
  const real = shared.slots.some(s => s.account)
  const data = previewSlots(shared)
  const look = getLook()
  const style = styleById(getDefaults()[family]) ?? stylesFor(family)[0]
  const more = stylesFor(family).filter(x => x.id !== style.id)

  return (
    <Page title="小组件" bar={{ cancellationAction: props.close }}>
      {!listAccounts().length ? (
        <Card inner={14}>
          <HStack spacing={12}>
            <Chip icon="person.crop.circle.badge.plus" />
            <VStack alignment="leading" spacing={2}>
              <Text font={15} foregroundStyle="label">还没有导入账号</Text>
              <Text font={12} foregroundStyle="secondaryLabel">下面是示例数据; 到「账号」点右上角的「＋」添加号码</Text>
            </VStack>
            <Spacer />
            <SmallButton title="去导入" action={props.toAccounts} />
          </HStack>
        </Card>
      ) : null}
      <VStack spacing={14} frame={{ maxWidth: 'infinity' }}>
        <Picker title="尺寸" value={family} onChanged={(v: any) => setFamily(v as Family)} pickerStyle="segmented">
          <Text tag="systemSmall">小</Text>
          <Text tag="systemMedium">中</Text>
          <Text tag="systemLarge">大</Text>
          <Text tag="accessoryRectangular">锁屏</Text>
        </Picker>
        <Stage>
          <Preview style={style} family={family} slots={data} />
          <Text font={12} foregroundStyle="secondaryLabel">{[`${style.name} · ${FAMILY_NAME[family]}`, notes(style, real)].filter(Boolean).join(' · ')}</Text>
        </Stage>
      </VStack>
      {more.length ? (
        <Block title="这个尺寸还有">
          <ScrollView axes="horizontal" scrollIndicator="hidden">
            <HStack spacing={12} alignment="top">
              {more.map(x => (
                <NavigationLink destination={<StyleDetail style={x} family={family} slots={data} real={real} onChanged={props.onChanged} />} buttonStyle="plain">
                  <VStack spacing={6}>
                    <Preview style={x} family={family} slots={data} scale={GALLERY[family] ?? 1} />
                    <Text font={12} foregroundStyle="secondaryLabel" lineLimit={1}>{x.name}</Text>
                  </VStack>
                </NavigationLink>
              ))}
            </HStack>
          </ScrollView>
        </Block>
      ) : null}
      <VStack alignment="leading" spacing={8}>
        <Grid>
          <NavTile icon="square.grid.2x2" title="换个样式" value={`共 ${STYLES.length} 种`} destination={<StyleLibrary {...shared} start={family.startsWith('accessory') ? 'lock' : family as SizeTab} onChanged={props.onChanged} />} />
          <NavTile icon="paintpalette" title="外观" value={look.mode === 'plain' ? '素净' : look.bgType === 'image' ? '自定义图片' : '自定义纯色'} destination={<AppearancePage {...shared} onChanged={props.onChanged} />} />
        </Grid>
        <Text font={12} foregroundStyle="secondaryLabel" padding={{ horizontal: 20 }}>加到桌面: 长按桌面空白处 → + → 搜 Scripting → 选「知余」; 长按小组件 → 编辑小组件 → 参数里填「样式名 尾号」。</Text>
      </VStack>
    </Page>
  )
}

function StyleLibrary(props: Shared & { start: SizeTab; onChanged: () => void }) {
  const [tab, setTab] = useState<SizeTab>(props.start)
  const real = props.slots.some(s => s.account)
  const [sample, setSample] = useState(!real)
  const [tick, setTick] = useState(0)
  const data = sample ? sampleSlots() : previewSlots(props)
  const defaults = getDefaults()
  const changed = () => { setTick(tick + 1); props.onChanged() }

  const card = (s: StyleDef, f: Family, scale: number) => (
    <NavigationLink destination={<StyleDetail style={s} family={f} slots={data} real={real && !sample} onChanged={changed} />}>
      <VStack spacing={6}>
        <Preview style={s} family={f} slots={data} scale={scale} />
        <HStack spacing={4}>
          <Text font={13} fontWeight="medium" foregroundStyle="label">{s.name}</Text>
          {defaults[f] === s.id ? <Text font={10} foregroundStyle="secondaryLabel">默认</Text> : null}
        </HStack>
        <Text font={11} foregroundStyle="secondaryLabel" lineLimit={2} multilineTextAlignment="center">{s.desc}</Text>
      </VStack>
    </NavigationLink>
  )

  const grid = (f: Family) => {
    const cols = f === 'systemSmall' || f.startsWith('accessory') ? 2 : 1
    const scale = f === 'systemLarge' ? 0.92 : 1
    return (
      <VStack spacing={16}>
        {chunk(stylesFor(f), cols).map(row => (
          <HStack spacing={12} alignment="top">
            {row.map(s => <VStack frame={{ maxWidth: 'infinity' }}>{card(s, f, scale)}</VStack>)}
            {row.length < cols ? <VStack frame={{ maxWidth: 'infinity' }} /> : null}
          </HStack>
        ))}
      </VStack>
    )
  }

  return (
    <Page title="样式库">
      <VStack alignment="leading" spacing={18}>
        <Picker title="尺寸" value={tab} onChanged={(v: any) => setTab(v as SizeTab)} pickerStyle="segmented">
          <Text tag="systemSmall">小</Text>
          <Text tag="systemMedium">中</Text>
          <Text tag="systemLarge">大</Text>
          <Text tag="lock">锁屏</Text>
        </Picker>
        <Toggle title="示例预览" value={sample} onChanged={setSample} />
        {tab === 'lock' ? (
          <VStack alignment="leading" spacing={24}>
            <VStack alignment="leading" spacing={12}><Text font={17} fontWeight="semibold" padding={{ horizontal: 4 }}>圆形</Text>{grid('accessoryCircular')}</VStack>
            <VStack alignment="leading" spacing={12}><Text font={17} fontWeight="semibold" padding={{ horizontal: 4 }}>长条</Text>{grid('accessoryRectangular')}</VStack>
            <VStack alignment="leading" spacing={12}><Text font={17} fontWeight="semibold" padding={{ horizontal: 4 }}>单行</Text>{grid('accessoryInline')}</VStack>
          </VStack>
        ) : grid(tab)}
      </VStack>
    </Page>
  )
}

function StyleDetail(props: { style: StyleDef; family: Family; slots: Slot[]; real: boolean; onChanged: () => void }) {
  const { style, family } = props
  const [note, setNote] = useState('')
  const param = paramFor(style, family, props.slots)
  const sizes = (Object.keys(style.views) as Family[]).map(f => FAMILY_NAME[f]).join('、')
  const lock = family.startsWith('accessory')

  async function use() {
    setDefault(family, style.id)
    await Pasteboard.setString(param)
    Widget.reloadAll()
    props.onChanged()
    setNote(`已设为${FAMILY_NAME[family]}默认样式, 参数「${param}」已复制`)
  }

  return (
    <Page title={style.name}>
      <Stage>
        <Preview style={style} family={family} slots={props.slots} scale={family === 'systemLarge' ? 0.92 : 1} />
        {notes(style, props.real) ? <Text font={12} foregroundStyle="secondaryLabel">{notes(style, props.real)}</Text> : null}
      </Stage>
      <Block note={`${style.desc}。支持: ${sizes}`}>
        <Button action={use} buttonStyle="borderedProminent" controlSize="large" frame={{ maxWidth: 'infinity' }}>
          <Text font={16} fontWeight="semibold" frame={{ maxWidth: 'infinity' }}>用这个样式</Text>
        </Button>
      </Block>
      <Block note={note || (lock
        ? `锁屏: 长按锁屏 → 自定 → 添加小组件 → Scripting → 知余, 参数填「${param}」。不填用默认样式。`
        : `桌面: 长按小组件 → 编辑小组件 → 参数里粘贴「${param}」, 后面可加尾号选号 (如「${style.name} 1234」)。不填用这个尺寸的默认样式。`)} />
    </Page>
  )
}

// ─────────────────────────────────────────────────────────────
// 外观: 素净 / 自定义 (纯色或图片), 顶部实时预览
// ─────────────────────────────────────────────────────────────
function Swatches(props: { colors: Color[]; value: Color; onPick: (c: Color) => void }) {
  return (
    <HStack spacing={10}>
      {props.colors.map(c => (
        <Button action={() => props.onPick(c)} buttonStyle="plain">
          <Circle fill={c} frame={{ width: 28, height: 28 }}
            overlay={<Circle stroke={{ shapeStyle: c === props.value ? 'systemBlue' : 'separator', strokeStyle: { lineWidth: c === props.value ? 3 : 1 } }} />} />
        </Button>
      ))}
    </HStack>
  )
}

function AppearancePage(props: Shared & { onChanged: () => void }) {
  const [look, setLookState] = useState<Look>(getLook())
  const [fam, setFam] = useState<Family>('systemMedium')
  const [note, setNote] = useState('')
  const data = previewSlots(props)
  const style = styleById(getDefaults()[fam]) ?? stylesFor(fam)[0]

  function update(patch: Partial<Look>) {
    const next = { ...look, ...patch }
    setLookState(next)
    setLook(next)
    Widget.reloadAll()
    props.onChanged()
  }

  async function pickImage() {
    const [img] = await Photos.pickPhotos(1)
    if (!img) return
    // 缩到长边 1200 再存, 小组件内存只有 30MB 左右
    const k = Math.min(1, 1200 / Math.max(img.width, img.height))
    const small = img.preparingThumbnail({ width: Math.round(img.width * k), height: Math.round(img.height * k) }) ?? img
    const jpg = small.toJPEGData(0.85)
    if (!jpg) return setNote('图片转换失败')
    await FileManager.createDirectory(Path.join(FileManager.appGroupDocumentsDirectory, 'cmcc'), true)
    await FileManager.writeAsData(BG_PATH(), jpg)
    update({ bgType: 'image', image: BG_PATH() })
    setNote('')
  }

  return (
    <Page title="外观">
      <Stage>
        <Preview style={style} family={fam} slots={data} look={look} scale={fam === 'systemLarge' ? 0.8 : 1} />
        <Text font={12} foregroundStyle="secondaryLabel">{`${style.name} · ${FAMILY_NAME[fam]}`}</Text>
      </Stage>
      <Picker title="尺寸" value={fam} onChanged={(v: any) => setFam(v as Family)} pickerStyle="segmented">
        <Text tag="systemSmall">小</Text>
        <Text tag="systemMedium">中</Text>
        <Text tag="systemLarge">大</Text>
      </Picker>

      <Panel title="外观" note={look.mode === 'plain' ? '浅色白底、深色深灰底, 跟随系统; 只有进度条和状态带颜色。' : '背景可选纯色或相册图片, 文字颜色可自动或手动选; 用图片时可调暗化保证文字清楚。'}>
        <Picker title="外观" value={look.mode} onChanged={(v: any) => update({ mode: v })} pickerStyle="segmented">
          <Text tag="plain">素净</Text>
          <Text tag="custom">自定义</Text>
        </Picker>
      </Panel>

      {look.mode === 'custom' ? (
        <Panel title="背景" note={note || undefined}>
          <Picker title="背景" value={look.bgType} onChanged={(v: any) => update({ bgType: v })} pickerStyle="segmented">
            <Text tag="color">纯色</Text>
            <Text tag="image">图片</Text>
          </Picker>
          {look.bgType === 'color' ? (
            <VStack alignment="leading" spacing={10}>
              <Swatches colors={RECOMMENDED_BG} value={look.color} onPick={c => update({ color: c })} />
              <ColorPicker title="自选颜色" value={look.color} onChanged={(c: Color) => update({ color: c })} supportsOpacity={false} />
            </VStack>
          ) : (
            <VStack alignment="leading" spacing={10}>
              <Button title={look.image ? '换一张图片' : '从相册选择'} action={pickImage} />
              {look.image ? (
                <VStack alignment="leading" spacing={4}>
                  <Text font={13} foregroundStyle="secondaryLabel">{`模糊 ${Math.round(look.blur)}`}</Text>
                  <Slider min={0} max={20} value={look.blur} onChanged={(v: number) => update({ blur: v })} />
                  <Text font={13} foregroundStyle="secondaryLabel">{`暗化 ${Math.round(look.dim * 100)}%`}</Text>
                  <Slider min={0} max={0.7} value={look.dim} onChanged={(v: number) => update({ dim: v })} />
                </VStack>
              ) : null}
            </VStack>
          )}
        </Panel>
      ) : null}

      {look.mode === 'custom' ? (
        <Panel title="文字颜色" note="自动: 纯色背景按亮度在黑白之间选, 图片背景用白色。灰字由文字色调淡得到, 红绿橙状态色不变。">
          <Picker title="文字颜色" value={look.text} onChanged={(v: any) => update({ text: v })} pickerStyle="segmented">
            <Text tag="auto">自动</Text>
            <Text tag="white">白色</Text>
            <Text tag="black">黑色</Text>
            <Text tag="custom">自选</Text>
          </Picker>
          {look.text === 'custom' ? (
            <ColorPicker title="自选文字颜色" value={look.textColor} onChanged={(c: Color) => update({ textColor: c })} supportsOpacity={false} />
          ) : null}
        </Panel>
      ) : null}
    </Page>
  )
}

// ─────────────────────────────────────────────────────────────
// 账号页: 每个号一张卡, 导入和刷新
// ─────────────────────────────────────────────────────────────
function errorWords(e: unknown): string {
  if (e instanceof CmccError && e.message.startsWith('广电')) return e.message
  if (e instanceof CmccError && e.kind === 'auth' && !e.message.startsWith('电信')) return '登录凭证已失效, 划掉对应运营商 App 重开以重新抓取, 再导入'
  if (e instanceof CmccError && e.kind === 'risk') return '中国移动要求安全验证: 打开中国移动 App 按提示完成验证, 再刷新'
  return (e as Error).message
}

function AccountCard(props: { slot: Slot }) {
  const { slot } = props
  const a = slot.account
  const plan = a ? (a.planName || (slot.carrier === 'cmcc' ? undefined : a.user?.brand)) : undefined
  const title = (
    <HStack spacing={10} frame={{ maxWidth: 'infinity', alignment: 'leading' }}>
      <Logo carrier={slot.carrier} size={32} />
      <VStack alignment="leading" spacing={2} frame={{ maxWidth: 'infinity', alignment: 'leading' }}>
        <Text font={16} fontWeight="semibold" foregroundStyle="label" lineLimit={1}>{slot.name}</Text>
        {plan ? <Text font={12} foregroundStyle="secondaryLabel" lineLimit={2}>{plan}</Text> : null}
      </VStack>
    </HStack>
  )
  if (!a) {
    const msg = errorText(slot.error, slot.carrier)
    return (
      <VStack alignment="leading" spacing={4} padding={{ vertical: 4 }}>
        {title}
        <Text font={13} foregroundStyle="systemOrange">{msg.title}</Text>
        <Text font={12} foregroundStyle="secondaryLabel">{msg.hint}</Text>
      </VStack>
    )
  }
  const meters = metersOf(a)
  const fields = [
    { label: '余额', value: a.balance.toFixed(2), low: a.balance < 10 },
    ...(['gen', 'voice'] as const).map(key => {
      const m = meters.find(item => item.key === key)
      return {
        label: key === 'gen' ? '流量' : '语音',
        value: m ? amount(key, m.remain) : '—',
        low: m?.percent !== undefined && m.percent < 20,
      }
    }),
  ]
  return (
    <VStack alignment="leading" spacing={10} padding={{ vertical: 4 }}>
      {title}
      <HStack spacing={8}>
        {fields.map(field => (
          <VStack key={field.label} alignment="leading" spacing={2} frame={{ maxWidth: 'infinity', alignment: 'leading' }}>
            <Text font={11} foregroundStyle="secondaryLabel">{field.label}</Text>
            <Text font={14} fontWeight="semibold" fontDesign="rounded" monospacedDigit lineLimit={1} minScaleFactor={0.7} foregroundStyle={field.low ? 'systemRed' : 'label'}>{field.value}</Text>
          </VStack>
        ))}
      </HStack>
    </VStack>
  )
}

const LOON_PLUGINS = {
  cmcc: 'https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/loon/cmcc/cmcc.lpx',
  unicom: 'https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/loon/unicom/unicom.lpx',
  broadnet: 'https://raw.githubusercontent.com/ByteValley/NetTool/main/Loon/Plugin/Component/ChinaBroadnet.lpx',
}
type PluginCarrier = keyof typeof LOON_PLUGINS

export function AddAccountPage(props: Pick<Shared, 'reload'>) {
  const host = boxjsHost(getData().host)
  const [note, setNote] = useState<{ carrier: PluginCarrier; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const locked = useRef(false)
  const visible = useRef(false)
  const report = (carrier: PluginCarrier, text: string) => setNote({ carrier, text })

  async function runImport(carrier: PluginCarrier, login?: Awaited<ReturnType<typeof readBroadnetLogin>>) {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    report(carrier, '正在导入…')
    try {
      if (carrier === 'broadnet') {
        const tel = await importBroadnet(login ?? await readBroadnetLogin(host), tail => Dialog.prompt({
          title: '确认广电号码', keyboardType: 'numberPad', placeholder: '11 位手机号',
          message: tail ? '请补全尾号 ' + tail + ' 的手机号。' : '未识别到唯一的完整号码，请输入刚查询的广电手机号。',
        }))
        if (!tel) return report(carrier, '已取消导入')
        report(carrier, '已导入广电号码 ' + tel.slice(-4))
      } else {
        const tels = await importFromBoxJS(host, carrier)
        report(carrier, '已导入 ' + tels.length + ' 个号码')
      }
      await props.reload()
    } catch (e) {
      report(carrier, errorWords(e))
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  // 只处理从后台返回本页时新写入的凭证，避免切换 App 时导入旧账号。
  useEffect(() => {
    const phases = ((globalThis as any).AppEvents ?? (Scripting as any).AppEvents)?.scenePhase
    if (!phases) return
    let stopped = false, left = false
    // 区分凭证为空和读取失败，避免网络恢复后误把已有凭证当作新增。
    const snapshot = () => readBroadnetLogin(host).catch(e =>
      e instanceof CmccError && e.kind === 'no_cred' ? null : undefined)
    let previous = snapshot()
    const changed = async (phase: string) => {
      if (phase === 'background') left = visible.current
      if (phase !== 'active' || !left) return
      left = false
      if (!visible.current || locked.current) return
      const before = previous
      const current = snapshot()
      previous = current
      const [old, next] = await Promise.all([before, current])
      if (stopped || !visible.current || current !== previous || old === undefined || !next) return
      if (old?.access === next.access && old?.data === next.data) return
      await runImport('broadnet', next)
    }
    phases.addListener(changed)
    return () => { stopped = true; phases.removeListener(changed) }
  }, [host])

  function pluginSection(carrier: PluginCarrier) {
    const name = CARRIER_NAME[carrier]
    const instructions = [
      '1. 安装 Loon 插件，保持 Loon 开启；',
      ...(carrier === 'broadnet' ? [
        '2. 打开 10099 微信小程序登录并查询余量，会自动导入；',
      ] : [
        '2. 关闭' + name + ' App 后重新启动，此时应弹出获取成功的通知，然后再点击「从 BoxJS 导入」；',
        '3. 若需要添加多个手机号，使用 App 内的「切换账号」重登即可；',
      ]),
    ]
    if (note?.carrier === carrier) instructions.push(note.text)
    return (
      <Section header={<Text>{name}</Text>} footer={<Text>{instructions.join('\n')}</Text>}>
        <Button title="从 BoxJS 导入" systemImage="square.and.arrow.down" disabled={busy} action={() => runImport(carrier)} />
        <Button title="复制 Loon 插件地址" systemImage="doc.on.doc" disabled={busy} action={async () => {
          try {
            await Pasteboard.setString(LOON_PLUGINS[carrier])
            report(carrier, '已复制 Loon 插件地址')
          } catch {
            report(carrier, '复制失败，请重试')
          }
        }} />
      </Section>
    )
  }

  return (
    <List navigationTitle="新增账号" navigationBarTitleDisplayMode="inline"
      onAppear={() => { visible.current = true }} onDisappear={() => { visible.current = false }}>
      {pluginSection('cmcc')}
      {pluginSection('unicom')}
      <Section header={<Text>中国电信</Text>}>
        <NavigationLink destination={<TelecomAuthPage onAdded={props.reload} />}>
          <Label title="验证登录" systemImage="checkmark.shield" foregroundStyle="systemBlue" />
        </NavigationLink>
      </Section>
      {pluginSection('broadnet')}
    </List>
  )
}

function AccountsTab(props: Shared & { close: any }) {
  function onMove(indices: number[], newOffset: number) {
    const moving = indices.map(i => props.slots[i])
    const next = props.slots.filter((_, i) => !indices.includes(i))
    next.splice(newOffset, 0, ...moving)
    props.setSlots(next)
    setAccountOrder(next.map(s => s.tel))
    Widget.reloadAll()
  }

  async function onDelete(indices: number[]) {
    const gone = indices.map(i => props.slots[i].tel)
    props.setSlots(props.slots.filter((_, i) => !indices.includes(i)))
    for (const tel of gone) await removeAccount(tel)
    Widget.reloadAll()
  }

  return (
    <List
      navigationTitle="账号"
      navigationBarTitleDisplayMode="inline"
      toolbar={{
        cancellationAction: props.close,
        topBarTrailing: (
          <NavigationLink destination={<AddAccountPage reload={props.reload} />}>
            <Image systemName="plus" accessibilityLabel="新增账号" />
          </NavigationLink>
        ),
      }}
    >
      {props.slots.length ? (
        <Section>
          <ForEach
            count={props.slots.length}
            itemBuilder={(i: number) => {
              const s = props.slots[i]
              return <NavigationLink key={s.tel} destination={<AccountDetail slot={s} reload={props.reload} />}><AccountCard slot={s} /></NavigationLink>
            }}
            onMove={onMove}
            onDelete={onDelete}
          />
        </Section>
      ) : null}
    </List>
  )
}

function ratioDisplay(used: number | undefined, total: number | undefined, remain: number, fmt: (v: number) => string, percentMode: boolean): { text: string; toggleable: boolean } {
  const u = used ?? (total !== undefined ? Math.max(0, total - remain) : undefined)
  if (total !== undefined && total > 0 && u !== undefined) {
    return {
      toggleable: true,
      text: percentMode ? `${Math.round((u / total) * 100)}%` : `${fmt(u)} / ${fmt(total)}`,
    }
  }
  if (u !== undefined) return { toggleable: false, text: fmt(u) }
  return { toggleable: false, text: fmt(remain) }
}

function AccountDetail(props: { slot: Slot; reload: (force?: boolean) => Promise<void> }) {
  const dismiss = Navigation.useDismiss()
  const { slot } = props
  const a = slot.account
  const [percentMode, setPercentMode] = useState(false)
  const togglePercent = () => setPercentMode(v => !v)

  async function rename() {
    const name = await Dialog.prompt({ title: '备注', message: '小组件和账号页显示这个名字; 留空恢复默认名称', defaultValue: getNames()[slot.tel] ?? '', placeholder: '主号' })
    if (name === null) return
    setName(slot.tel, name.trim())
    await props.reload()
    dismiss()
  }

  const ratioRow = (key: string, icon: string, title: string, item: { text: string; toggleable: boolean }) =>
    item.toggleable
      ? <ActionRow key={key} icon={icon} title={title} value={item.text} action={togglePercent} />
      : <InfoRow key={key} icon={icon} title={title} value={item.text} />

  const meters = a ? metersOf(a) : []
  const gen = meters.find(m => m.key === 'gen')
  const tgt = meters.find(m => m.key === 'tgt')
  const voice = meters.find(m => m.key === 'voice')

  const accountRows: any[] = []
  const billingRows: any[] = []
  if (a) {
    // 账户块
    if (a.user?.starLevel) accountRows.push(<InfoRow key="star" icon="rosette" title="星级" value={a.user.starScore !== undefined ? `${starText(a)} · ${a.user.starScore}分` : starText(a)} />)
    if (a.user?.member) accountRows.push(<InfoRow key="member" icon="rosette" title="会员" value={a.user.member} />)
    if (a.points !== undefined) accountRows.push(<InfoRow key="points" icon="star" title="积分" value={pointsText(a)} />)
    if (a.shareCount !== undefined) accountRows.push(<InfoRow key="share" icon="person.2" title="共享套餐" value={`${a.shareCount}个号码`} />)
    if (a.user?.netYears !== undefined) accountRows.push(<InfoRow key="netYears" icon="calendar" title="网龄" value={netText(a)} />)
    if (a.user?.channel) accountRows.push(<InfoRow key="channel" icon="mappin.and.ellipse" title="归属" value={a.user.channel} />)

    // 消费块
    if (a.monthFee !== undefined) billingRows.push(<InfoRow key="monthFee" icon="creditcard" title="本月消费" value={`¥${a.monthFee.toFixed(2)}`} />)
    if (a.user?.credit !== undefined) billingRows.push(<InfoRow key="credit" icon="dollarsign.circle" title="信用额度" value={`¥${a.user.credit.toFixed(2)}`} />)
    if (a.ledger?.length) {
      for (const item of a.ledger) {
        billingRows.push(<InfoRow key={`fee-${item.name}`} icon="doc.text" title={item.name} value={`¥${item.amount.toFixed(2)}`} />)
      }
    }
  }

  return (
    <Page
      title={slot.name}
      bar={{
        topBarTrailing: (
          <Button action={rename}>
            <Image systemName="pencil" accessibilityLabel="编辑备注" />
          </Button>
        ),
      }}
    >
      {a ? (
        <Group title="余量" right={`更新于 ${hhmm(a.fetchedAt)}${a.stale ? ' · 缓存' : ''}`}>
          <InfoRow icon="yensign.circle" title={a.balance < 0 ? '已欠费' : '话费余额'} value={`¥${a.balance.toFixed(2)}`} color={a.balance < 10 ? 'systemRed' : undefined} />
          {gen ? ratioRow('gen', 'antenna.radiowaves.left.and.right', `${gen.label}流量`, ratioDisplay(gen.used, gen.total, gen.remain, v => amount('gen', v), percentMode)) : null}
          {tgt ? ratioRow('tgt', 'square.stack.3d.up', `${tgt.label}流量`, ratioDisplay(tgt.used, tgt.total, tgt.remain, v => amount('tgt', v), percentMode)) : null}
          {a.monthGeneralUsedMB !== undefined && (a.general?.estimated || a.general?.usedMB === undefined || Math.abs(a.monthGeneralUsedMB - a.general.usedMB) > 1)
            ? <InfoRow key="monthUsed" icon="chart.bar" title="通用累计已用" value={amount('gen', a.monthGeneralUsedMB)} />
            : null}
          {voice ? ratioRow('voice', 'phone', '语音', ratioDisplay(voice.used, voice.total, voice.remain, v => amount('voice', v), percentMode)) : null}
          {a.sms ? ratioRow('sms', 'message', '短信', ratioDisplay(a.sms.used, a.sms.total, a.sms.remain, v => `${Math.round(v)}条`, percentMode)) : null}
          {a.cloud ? ratioRow('cloud', 'icloud', '云盘', ratioDisplay(a.cloud.usedMB, a.cloud.totalMB, a.cloud.remainMB, formatFlow, percentMode)) : null}
        </Group>
      ) : (
        <Group title="状态" note={errorText(slot.error, slot.carrier).hint}>
          <InfoRow icon="exclamationmark.triangle" color="systemOrange" title={errorText(slot.error, slot.carrier).title} />
        </Group>
      )}
      {accountRows.length ? <Group title="账户">{accountRows}</Group> : null}
      {billingRows.length ? <Group title="消费">{billingRows}</Group> : null}
      {a ? (
        <Text font={12} foregroundStyle="secondaryLabel" frame={{ maxWidth: 'infinity' }} multilineTextAlignment="center">
          {`已记录 ${slot.hist?.days ?? 0} 天`}
        </Text>
      ) : null}
    </Page>
  )
}

// ─────────────────────────────────────────────────────────────
// 设置: 刷新计划、BoxJS
// ─────────────────────────────────────────────────────────────
function SettingRow(props: { icon: string; title: string; children: any }) {
  return (
    <HStack>
      <Label title={props.title} systemImage={props.icon} lineLimit={1} layoutPriority={1} />
      <Spacer minLength={8} />
      {props.children}
    </HStack>
  )
}

const EVERY_OTHER_DAY = '0 0 */2 * *'
const REFRESH_PRESETS = [
  ['2小时', DEFAULT_CRON],
  ['6小时', '0 */6 * * *'],
  ['12小时', '0 */12 * * *'],
  ['1天', '0 0 * * *'],
  ['2天', EVERY_OTHER_DAY],
] as const

function cachedDiagnostic(slot: Slot): string {
  const a = slot.account
  if (!a) {
    const msg = errorText(slot.error, slot.carrier)
    return JSON.stringify({ 状态: '异常', 标题: msg.title, 提示: msg.hint }, null, 2)
  }
  const meters = metersOf(a)
  const part = (key: 'gen' | 'tgt' | 'voice') => {
    const m = meters.find(item => item.key === key)
    if (!m) return undefined
    return m.total === undefined
      ? { 剩余: amount(key, m.remain) }
      : { 剩余: amount(key, m.remain), 总量: amount(key, m.total) }
  }
  return JSON.stringify({
    状态: a.stale ? '缓存降级' : '正常',
    套餐: a.planName || a.user?.brand || undefined,
    余额: Number(a.balance.toFixed(2)),
    本月消费: a.monthFee !== undefined ? Number(a.monthFee.toFixed(2)) : undefined,
    通用流量: part('gen'),
    定向流量: part('tgt'),
    语音: part('voice'),
    历史天数: slot.hist?.days ?? 0,
  }, null, 2)
}

export function DiagnosticsPage(props: { slots: Slot[] }) {
  const version = Script.metadata.version ?? '-'
  const [items, setItems] = useState<Record<string, { loading: boolean; text?: string }>>({})
  const [busyAll, setBusyAll] = useState(false)
  const [copied, setCopied] = useState('')

  async function runOne(slot: Slot) {
    setCopied('')
    setItems(prev => ({ ...prev, [slot.tel]: { loading: true, text: prev[slot.tel]?.text } }))
    let text: string
    try {
      text = typeof diagnoseAccount === 'function'
        ? await diagnoseAccount(slot.tel)
        : cachedDiagnostic(slot)
    } catch (e) {
      text = JSON.stringify({ 状态: '查询失败', 原因: errorWords(e) }, null, 2)
    }
    setItems(prev => ({ ...prev, [slot.tel]: { loading: false, text } }))
  }

  async function runAll() {
    if (!props.slots.length || busyAll) return
    setBusyAll(true)
    setCopied('')
    setItems(prev => Object.fromEntries(props.slots.map(s => [s.tel, { loading: true, text: prev[s.tel]?.text }])))
    await Promise.all(props.slots.map(async s => {
      let text: string
      try {
        text = typeof diagnoseAccount === 'function'
          ? await diagnoseAccount(s.tel)
          : cachedDiagnostic(s)
      } catch (e) {
        text = JSON.stringify({ 状态: '查询失败', 原因: errorWords(e) }, null, 2)
      }
      setItems(prev => ({ ...prev, [s.tel]: { loading: false, text } }))
    }))
    setBusyAll(false)
  }

  const header = `知余 v${version} 诊断信息`
  const blockOf = (slot: Slot, text: string) =>
    `=== ${slot.name}${slot.tel && !slot.name.includes(slot.tel.slice(-4)) ? ` (${slot.tel})` : ''} · ${CARRIER_NAME[slot.carrier]} ===\n${text}`

  async function copy(key: string, text: string) {
    await Pasteboard.setString(text)
    setCopied(key)
  }

  const ready = props.slots
    .map(slot => ({ slot, text: items[slot.tel]?.text }))
    .filter((x): x is { slot: Slot; text: string } => Boolean(x.text))

  return (
    <List
      navigationTitle="诊断信息"
      navigationBarTitleDisplayMode="inline"
      toolbar={{
        topBarTrailing: props.slots.length
          ? <Button title={busyAll ? '诊断中…' : '全部诊断'} disabled={busyAll} action={runAll} />
          : undefined,
      }}
    >
      {!props.slots.length ? (
        <Section>
          <Text foregroundStyle="secondaryLabel">暂无账号</Text>
        </Section>
      ) : null}
      {ready.length >= 2 ? (
        <Section>
          <Button
            title={copied === 'all' ? '已复制全部' : '复制全部已诊断'}
            systemImage="doc.on.doc"
            action={() => copy('all', [header, ...ready.map(x => blockOf(x.slot, x.text))].join('\n\n'))}
          />
        </Section>
      ) : null}
      {props.slots.map(slot => {
        const entry = items[slot.tel]
        const tail = slot.tel.slice(-4)
        return (
          <Section key={slot.tel}>
            <HStack spacing={8}>
              <Logo carrier={slot.carrier} size={18} />
              <Text font={16} fontWeight="semibold" foregroundStyle="label" lineLimit={1}>{slot.name}</Text>
              {tail && !slot.name.includes(tail) ? <Text font={13} foregroundStyle="secondaryLabel" monospacedDigit>{tail}</Text> : null}
              <Spacer minLength={8} />
              <Button buttonStyle="plain" disabled={entry?.loading} action={() => runOne(slot)}>
                <Text font={15} foregroundStyle={entry?.loading ? 'secondaryLabel' : 'systemBlue'}>
                  {entry?.loading ? '诊断中…' : entry?.text ? '重新诊断' : '诊断'}
                </Text>
              </Button>
            </HStack>
            {entry?.text ? (
              <Text font={12} fontDesign="monospaced" foregroundStyle="secondaryLabel">{entry.text}</Text>
            ) : null}
            {entry?.text ? (
              <Button
                title={copied === slot.tel ? '已复制' : '复制'}
                systemImage="doc.on.doc"
                action={() => copy(slot.tel, `${header}\n\n${blockOf(slot, entry.text!)}`)}
              />
            ) : null}
          </Section>
        )
      })}
    </List>
  )
}

function SettingsTab(props: { slots: Slot[]; reload: (force?: boolean) => Promise<void>; close: any; onChanged?: () => void }) {
  const [prefs, setPrefsState] = useState<DataPrefs>(getData())
  const [look, setLookState] = useState<Look>(getLook())
  const [refreshText, setRefreshText] = useState('')
  const version = Script.metadata.version ?? '-'

  async function refreshNow() {
    setRefreshText('刷新中…')
    await props.reload(true)
    setRefreshText(`已刷新 ${hhmm(Date.now())}`)
  }

  function update(patch: Partial<DataPrefs>) {
    const next = { ...prefs, ...patch }
    setPrefsState(next)
    setData(next)
    Widget.reloadAll()
  }

  function updateLook(patch: Partial<Look>) {
    const next = { ...look, ...patch }
    setLookState(next)
    setLook(next)
    Widget.reloadAll()
    props.onChanged?.()
  }

  const cron = typeof prefs.refresh === 'string' ? prefs.refresh : undefined
  async function editCron() {
    let draft = cron ?? DEFAULT_CRON
    while (true) {
      const input = await Dialog.prompt({
        title: '刷新计划（Cron）',
        message: '分 时 日 月 星期（0 或 7 为周日）\n0 */2 * * *  每两小时整点\n0 8,18 * * 1-5  工作日 8 点和 18 点',
        defaultValue: draft,
      })
      if (input == null) return
      draft = input.trim().replace(/\s+/g, ' ')
      try {
        nextCron(draft)
      } catch (e) {
        await Dialog.alert({ title: 'Cron 表达式无效', message: (e as Error).message })
        continue
      }
      if (draft !== cron) update({ refresh: draft })
      return
    }
  }

  return (
    <List navigationTitle="设置" navigationBarTitleDisplayMode="inline" toolbar={{ cancellationAction: props.close }}>
      <Section
        header={
          <HStack>
            <Text>数据</Text>
            <Spacer />
            {listAccounts().length ? (
              <Button buttonStyle="plain" disabled={refreshText === '刷新中…'} action={refreshNow}>
                <HStack spacing={4}>
                  <Image systemName="arrow.clockwise" font={11} foregroundStyle={refreshText === '刷新中…' ? 'secondaryLabel' : 'systemBlue'} />
                  <Text font={12} fontWeight="medium" foregroundStyle={refreshText === '刷新中…' ? 'secondaryLabel' : 'systemBlue'}>{refreshText || '立即刷新'}</Text>
                </HStack>
              </Button>
            ) : null}
          </HStack>
        }
        footer={<Text>小组件刷新以系统调度为准。手动更新可点击上方「立即刷新」，或点击组件右上角时间。</Text>}
      >
        <VStack alignment="leading" spacing={10}>
          <Button buttonStyle="plain" action={editCron} frame={{ maxWidth: 'infinity' }}>
            <SettingRow icon="clock" title="刷新计划">
              <Text foregroundStyle="systemBlue" lineLimit={1} minScaleFactor={0.75} monospacedDigit>{cron ?? prefs.refresh + ' 分钟'}</Text>
            </SettingRow>
          </Button>
          <HStack spacing={6}>
            {REFRESH_PRESETS.map(([label, expression]) => {
              const active = cron === expression
              return (
                <Button key={expression} buttonStyle="plain" frame={{ maxWidth: 'infinity' }}
                  action={() => { if (!active) update({ refresh: expression }) }}>
                  <Text font={13} fontWeight="medium" lineLimit={1} minScaleFactor={0.75}
                    foregroundStyle={active ? 'white' : 'systemBlue'}
                    frame={{ maxWidth: 'infinity', minHeight: 32 }} multilineTextAlignment="center"
                    background={<Capsule fill={active ? 'systemBlue' : 'systemGroupedBackground'} />}>{label}</Text>
                </Button>
              )
            })}
          </HStack>
          {cron === EVERY_OTHER_DAY ? <Text font={12} foregroundStyle="secondaryLabel">每月从 1 日开始，逢单日零点刷新。</Text> : null}
        </VStack>
        <SettingRow icon="shippingbox" title="BoxJS 域名">
          <TextField title={DEFAULT_HOST} prompt={DEFAULT_HOST} value={prefs.host} onChanged={(v: string) => update({ host: v })} multilineTextAlignment="trailing" />
        </SettingRow>
      </Section>
      <Section header={<Text>样式</Text>}>
        <SettingRow icon="tag" title="卡片标题">
          <Picker title="卡片标题" labelsHidden pickerStyle="menu" value={look.titleMode} onChanged={(v: any) => updateLook({ titleMode: v as TitleMode })}>
            <Text tag="carrier">运营商</Text>
            <Text tag="account">账户名</Text>
            <Text tag="icon">隐藏</Text>
          </Picker>
        </SettingRow>
      </Section>
      <Section header={<Text>关于</Text>}>
        <SettingRow icon="info.circle" title="版本">
          <Text foregroundStyle="secondaryLabel">{version}</Text>
        </SettingRow>
        <NavigationLink destination={<DiagnosticsPage slots={props.slots} />}>
          <SettingRow icon="ladybug" title="诊断信息">
            {null}
          </SettingRow>
        </NavigationLink>
      </Section>
    </List>
  )
}

main()
