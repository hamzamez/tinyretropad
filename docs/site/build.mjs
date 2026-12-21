// Prepares the tutorial's lessons for the site. The lessons in docs/ stay as they are (plain
// Markdown the checker reads); this writes transformed copies into ./src:
//   - a fenced block gets its label and, where the lesson left it untagged, its language;
//   - a link that leaves the tutorial points at the repository;
//   - text that the site's template engine would read as its own is escaped.
// The builder and the theme are the Oroboros book's (docs/book/site there), adapted.
// Usage: node build.mjs [LESSONS_DIR] [REPO_URL]
import fs from 'node:fs'
import path from 'node:path'

const BOOK = path.resolve(process.argv[2] ?? process.env.BOOK_DIR ?? '..')
const REPO = (process.argv[3] ?? process.env.REPO_URL ?? 'https://github.com/hamzamez/tinyretropad').replace(/\/$/, '')
const OUT = path.resolve('src')

fs.rmSync(OUT, { recursive: true, force: true })
fs.mkdirSync(OUT, { recursive: true })

const chapters = fs.readdirSync(BOOK).filter(f => /^\d\d-.*\.md$/.test(f)).sort()

// Which language a fenced block is in, from the checker's directive just above it.
function langFor(directive, lang, body) {
  if (directive) {
    const [kind, ...rest] = directive.split(/\s+/)
    const arg = rest.join(' ')
    if (kind === 'file' || kind === 'part' || kind === 'lib') {
      if (/\.oro(\.txt)?\b/.test(arg)) return 'oro'
      return lang
    }
    // What `oro` printed is the language again, unless it is a refusal.
    if (kind === 'oro') return /^\s*oro:/.test(body) ? 'text' : lang === 'go' || /^\s*[\w.?-]+ =/m.test(body) ? 'oro' : lang || 'text'
    return lang || 'text'
  }
  // A block the checker does not read. Oroboros is tagged `oro` in the chapters; these two rules
  // catch a block written with the old tag or with none.
  if (lang === 'go' && !/^\s*(func |package |import |type |var )/m.test(body) &&
      /(∈|∪|\bfn\b|^\s*use |\bset |\bloop\b|:= )/m.test(body)) return 'oro'
  if (!lang && /^\s*(pub |export )?(fn \w+\(|set \w+.* = |use \w+\s*$)/.test(body.trimStart().split('\n')[0]) && !/⟶/.test(body)) return 'oro'
  return lang
}

// The label above a checked block: what it is, for which target, and of which file. The checker's
// directive says all three, and the page does not show the directive.
const TARGETS = { go: 'Go', browser: 'Browser', node: 'Node', js: 'JavaScript', java: 'Java',
  windows: 'Windows', windows32: 'Windows, 32-bit' }
const EMITTED = { go: 'Go', js: 'JavaScript', javascript: 'JavaScript', java: 'Java', llvm: 'LLVM IR' }
function caption(directive, lang, body) {
  if (!directive) return null
  const words = directive.split(/\s+/)
  const kind = words[0]
  const checked = words.includes('-checked')
  const rest = words.slice(1).filter(w => w !== '-checked')
  const hasTarget = !['file', 'part', 'lib', 'portable'].includes(kind)
  const target = hasTarget ? rest[0] : null
  const file = (hasTarget ? rest[1] : rest[0]) ?? ''
  const name = file.split('/').pop().replace(/\.oro\.txt$/, '.oro')
  let what, tone = 'plain'
  switch (kind) {
    case 'file': what = 'File'; break
    case 'part': what = 'Part of'; break
    case 'lib': what = 'From Oroboros, in'; break
    case 'run': what = 'Output'; tone = 'out'; break
    case 'build':
      if (/^\s*oro:/.test(body)) { what = 'The compiler refuses it'; tone = 'no' } else { what = 'The build says'; tone = 'say' }
      break
    case 'gen': what = EMITTED[lang] ? `Compiled to ${EMITTED[lang]}` : 'The compiler says'; tone = EMITTED[lang] ? 'gen' : 'say'; break
    case 'oro':
      if (/^\s*oro:/.test(body)) { what = 'The compiler says'; tone = 'say' } else { what = 'After staging'; tone = 'gen' }
      break
    case 'core': what = 'After staging, as core terms'; tone = 'gen'; break
    case 'ir': what = 'The IR'; tone = 'gen'; break
    case 'intervals': what = 'What the compiler proved'; tone = 'say'; break
    case 'portable': what = 'Which targets accept it'; tone = 'say'; break
    default: return null
  }
  const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  const chips = []
  if (target) chips.push(`<span class="cap-target">${esc(TARGETS[target] ?? 'target ' + target)}</span>`)
  if (checked) chips.push('<span class="cap-target">-checked</span>')
  const quoted = kind === 'file' || kind === 'part' || kind === 'lib'
  const where = quoted ? '' : `<span class="cap-file">${esc(name)}</span>`
  const head = quoted
    ? `<span class="cap-what">${what}</span><span class="cap-name">${esc(name)}</span>`
    : `<span class="cap-what">${what}</span>${chips.join('')}`
  return `<div class="cap cap-${tone}">${head}${where}</div>`
}

function rewriteLink(target, file) {
  if (/^(https?:|#|mailto:)/.test(target)) return target
  const [p, hash] = target.split('#')
  if (/^\d\d-[\w-]+\.md$/.test(p)) return target                 // another lesson
  if (p === 'README.md') return './' + (hash ? '#' + hash : '')
  const abs = path.posix.normalize(path.posix.join('docs', p))
  const kind = /\.[A-Za-z0-9]+$/.test(abs) ? 'blob' : 'tree'
  return `${REPO}/${kind}/main/${abs}${hash ? '#' + hash : ''}`
}

function transform(text, file) {
  const lines = text.split('\n')
  const out = []
  let directive = null
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const d = line.match(/^<!--\s*(.*?)\s*-->\s*$/)
    if (d) { directive = d[1]; continue }                         // the checker's directive: not shown
    const fence = line.match(/^(\s*)```(\w*)\s*$/)
    if (fence) {
      let j = i + 1
      while (j < lines.length && !/^\s*```\s*$/.test(lines[j])) j++
      const body = lines.slice(i + 1, j).join('\n')
      const cap = caption(directive, fence[2], body)
      if (cap) out.push(fence[1] + cap, '')
      out.push(`${fence[1]}\`\`\`${langFor(directive, fence[2], body) || 'text'}`)
      out.push(...lines.slice(i + 1, j + 1))
      i = j
      directive = null
      continue
    }
    if (line.trim() !== '') directive = null
    out.push(escapeProse(line.replace(/\]\(([^)\s]+)\)/g, (_, t) => `](${rewriteLink(t, file)})`)))
  }
  return out.join('\n')
}

// Outside code, `{{` and a bare `<word` would be read by the template engine.
function escapeProse(line) {
  return line.split(/(`[^`]*`)/).map((part, k) => {
    if (k % 2 === 1) return part
    return part.replace(/\{\{/g, '&#123;&#123;').replace(/<(?=[A-Za-z][^>]*(?:$|[^>]*$))/g, '&lt;')
  }).join('')
}

const sidebar = []
for (const f of chapters) {
  const text = fs.readFileSync(path.join(BOOK, f), 'utf8')
  const title = (text.match(/^#\s+(.*)$/m)?.[1] ?? f).replace(/`/g, '')
  fs.writeFileSync(path.join(OUT, f), transform(text, f))
  sidebar.push({ text: title, link: '/' + f.replace(/\.md$/, '') })
}

// The parts of the tutorial.
const parts = [
  ['Start here', 0, 0], ['A window', 1, 3], ['A document', 4, 7], ['Dialogs and devices', 8, 10], ['The last parts', 11, 12],
]
const grouped = parts.map(([text, a, b]) => ({ text, collapsed: false, items: sidebar.slice(a, b + 1) }))
fs.writeFileSync(path.join(OUT, 'sidebar.json'), JSON.stringify(grouped, null, 2))

fs.writeFileSync(path.join(OUT, 'index.md'), `---
layout: home
hero:
  name: TinyRetroPad
  text: Windows programming in Oroboros
  tagline: A Notepad in 1,091 lines, read whole. Twelve lessons on windows, messages, menus, dialogs, files and printing, with every line of the editor quoted from the real files and checked.
  actions:
    - theme: brand
      text: Before you start
      link: /00-start
    - theme: alt
      text: Lesson 1
      link: /01-waits
    - theme: alt
      text: The Oroboros book
      link: https://hamzamez.github.io/Oroboros/
    - theme: alt
      text: The code
      link: ${REPO}
---
`)
console.log(`prepared ${chapters.length} lessons from ${BOOK}`)
