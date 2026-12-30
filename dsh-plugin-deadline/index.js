/**
 * 截止日看板 · DSH Host 工具插件
 *
 * 给学生用的轻量截止日期管理：把作业/任务的截止日期记在本机一份 JSON 里，
 * 按剩余天数排序输出，方便 Agent 在对话里随时提醒。
 *
 * 数据文件：~/.dsh-deadline-board.json（本机、纯文本，可直接查看/备份）
 *
 * 本插件不导入任何 DSH 包：直接按工具注册表要求的定义形状注册，
 * 因此从工作区目录链接安装也能加载。
 */
import { readFile, writeFile, rename } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'

export const name = 'deadline-board'
export const inject = ['tools']

const FILE = path.join(homedir(), '.dsh-deadline-board.json')
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/

/** 今天的本地日期（YYYY-MM-DD）。 */
function today() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** 严格校验 YYYY-MM-DD，返回规范化字符串；非法返回 null。 */
function normalizeDate(input) {
  const s = String(input ?? '').trim()
  const m = DATE_RE.exec(s)
  if (!m) return null
  const [y, mo, da] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const t = new Date(y, mo - 1, da)
  if (t.getFullYear() !== y || t.getMonth() !== mo - 1 || t.getDate() !== da) return null
  return s
}

/** 两个 YYYY-MM-DD 之间的整天差（b - a）。 */
function diffDays(a, b) {
  const [ay, am, ad] = a.split('-').map(Number)
  const [by, bm, bd] = b.split('-').map(Number)
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000)
}

/** 剩余天数的人类可读说法。 */
function describeLeft(days) {
  if (days < 0) return `已过期 ${-days} 天`
  if (days === 0) return '今天截止'
  if (days === 1) return '明天截止'
  return `还有 ${days} 天`
}

async function load() {
  try {
    const raw = await readFile(FILE, 'utf8')
    const data = JSON.parse(raw)
    if (!data || !Array.isArray(data.items)) return { seq: 0, items: [] }
    return { seq: Number(data.seq) || data.items.length, items: data.items }
  } catch (error) {
    if (error.code === 'ENOENT') return { seq: 0, items: [] }
    throw new Error(`读取看板数据失败（${FILE}）：${error.message}`)
  }
}

async function save(data) {
  const tmp = `${FILE}.tmp`
  await writeFile(tmp, JSON.stringify(data, null, 2), 'utf8')
  await rename(tmp, FILE)
}

function findItem(data, id) {
  const key = String(id ?? '').trim().toUpperCase()
  const item = data.items.find((it) => String(it.id).toUpperCase() === key)
  if (!item) {
    const ids = data.items.map((it) => it.id).join('、') || '（空）'
    throw new Error(`没有找到编号 ${id} 的条目。当前编号：${ids}`)
  }
  return item
}

function renderBoard(data, includeDone) {
  const t = today()
  const rows = data.items
    .filter((it) => includeDone || !it.done)
    .map((it) => ({ ...it, left: diffDays(t, it.due) }))
    .sort((a, b) => Number(a.done) - Number(b.done) || a.due.localeCompare(b.due))
  if (rows.length === 0) {
    return includeDone && data.items.length
      ? '看板里的条目都已完成。'
      : '看板还是空的。用 deadline_add 记住第一个截止日期。'
  }
  const lines = rows.map((it) => {
    const flag = it.done ? '已完成' : describeLeft(it.left)
    const course = it.course ? ` · ${it.course}` : ''
    return `| ${it.id} | ${it.title}${course} | ${it.due} | ${flag} |`
  })
  return [
    `# 截止日看板（今天 ${t}，共 ${rows.length} 条）`,
    '| 编号 | 事项 | 截止日 | 状态 |',
    '| --- | --- | --- | --- |',
    ...lines,
  ].join('\n')
}

/** 统一的纯文本输出投影。 */
const textOutput = {
  schema: { type: 'string' },
  render: (_args, value) => [{ type: 'text', text: value }],
}

/**
 * 由带 required 标记的参数说明生成 object 型 JSON Schema：
 * 属性内的 required 是作者标记，要提到对象级的 required 数组里。
 */
function params(specs) {
  const properties = {}
  const required = []
  for (const [key, spec] of Object.entries(specs)) {
    const { required: isRequired, ...rest } = spec
    properties[key] = rest
    if (isRequired === true) required.push(key)
  }
  return { type: 'object', properties, ...(required.length ? { required } : {}) }
}

export function apply(ctx) {
  ctx.tools.register({
    name: 'deadline_add',
    description: '记录一个作业或任务的截止日期，保存到本机看板，并按剩余天数提醒。',
    parameters: params({
      title: { type: 'string', required: true, description: '事项名称，如「DSH 汇报 PPT」' },
      due: { type: 'string', required: true, description: '截止日期，格式 YYYY-MM-DD，如 2026-12-20' },
      course: { type: 'string', description: '所属课程或来源，如「AI 导论」' },
    }),
    output: textOutput,
    async execute(args) {
      if (args.title === undefined || args.title === null) throw new Error('缺少事项名称（title）；用法：{ title, due, course? }。')
      if (args.due === undefined || args.due === null) throw new Error('缺少截止日期（due），格式 YYYY-MM-DD。')
      const due = normalizeDate(args.due)
      if (!due) throw new Error(`日期「${args.due}」不是合法的 YYYY-MM-DD 日期。`)
      const title = String(args.title).trim()
      if (!title) throw new Error('事项名称不能为空。')
      const data = await load()
      const dup = data.items.find((it) => it.title === title && it.due === due && !it.done)
      if (dup) throw new Error(`已经有同样的待办（${dup.id}）：${title} · ${due}。`)
      data.seq += 1
      const item = {
        id: `D${data.seq}`,
        title,
        course: args.course ? String(args.course).trim() : '',
        due,
        done: false,
        createdAt: today(),
      }
      data.items.push(item)
      await save(data)
      return `已记录：${item.id} ${title} · ${due}（${describeLeft(diffDays(today(), due))}，看板共 ${data.items.filter((it) => !it.done).length} 条未完成）。`
    },
  })

  ctx.tools.register({
    name: 'deadline_list',
    description: '按剩余天数列出看板条目；默认只看未完成的。',
    parameters: params({
      includeDone: { type: 'boolean', description: '是否同时列出已完成的条目，默认 false' },
    }),
    output: textOutput,
    async execute(args) {
      const data = await load()
      return renderBoard(data, Boolean(args.includeDone))
    },
  })

  ctx.tools.register({
    name: 'deadline_done',
    description: '把看板里的一项标记为已完成，需要先通过 deadline_list 取得编号。',
    parameters: params({
      id: { type: 'string', required: true, description: '条目编号，如 D1' },
    }),
    output: textOutput,
    async execute(args) {
      const data = await load()
      const item = findItem(data, args.id)
      if (item.done) return `${item.id} ${item.title} 本来就是已完成状态。`
      item.done = true
      item.doneAt = today()
      await save(data)
      return `已完成：${item.id} ${item.title}（剩余 ${data.items.filter((it) => !it.done).length} 条未完成）。`
    },
  })

  ctx.tools.register({
    name: 'deadline_remove',
    description: '从看板中永久删除一项（不保留完成记录）；仅用于录错或不再需要时。',
    parameters: params({
      id: { type: 'string', required: true, description: '条目编号，如 D1' },
    }),
    output: textOutput,
    async execute(args) {
      const data = await load()
      const item = findItem(data, args.id)
      data.items = data.items.filter((it) => it.id !== item.id)
      await save(data)
      return `已删除：${item.id} ${item.title}。看板剩余 ${data.items.length} 条。`
    },
  })
}
