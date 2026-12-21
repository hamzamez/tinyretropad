import fs from 'node:fs'
import { defineConfig } from 'vitepress'

const oro = JSON.parse(fs.readFileSync(new URL('../oro.tmLanguage.json', import.meta.url), 'utf8'))
const llvm = JSON.parse(fs.readFileSync(new URL('../llvm.tmLanguage.json', import.meta.url), 'utf8'))
const sidebar = JSON.parse(fs.readFileSync(new URL('../src/sidebar.json', import.meta.url), 'utf8'))

export default defineConfig({
  title: 'TinyRetroPad',
  description: 'Windows programming in Oroboros: a tutorial',
  srcDir: 'src',
  base: process.env.SITE_BASE ?? '/',
  cleanUrls: true,
  lastUpdated: false,
  // The reader's text size is set before the first paint (theme/TextSize.vue keeps it).
  head: [['script', {}, "try{var s=localStorage.getItem('book-scale');if(s)document.documentElement.style.setProperty('--book-scale',s)}catch(e){}"]],
  markdown: {
    languages: [{ ...oro, name: 'oro', aliases: ['oroboros'] }, { ...llvm, name: 'llvm' }],
    theme: { light: 'github-light', dark: 'github-dark' },
  },
  themeConfig: {
    sidebar,
    nav: [
      { text: 'The Oroboros book', link: 'https://hamzamez.github.io/Oroboros/' },
      { text: 'The code', link: process.env.REPO_URL ?? 'https://github.com/hamzamez/tinyretropad' },
    ],
    outline: { level: [2, 3], label: 'In this lesson' },
    search: { provider: 'local' },
    docFooter: { prev: 'Previous lesson', next: 'Next lesson' },
  },
})
