# The tutorial

Windows programming in Oroboros, taught by reading this repository's editor whole: thirteen pages,
[Before you start](00-start.md) and twelve lessons. It is published at
**[hamzamez.github.io/tinyretropad](https://hamzamez.github.io/tinyretropad/)**.

| | |
|---|---|
| `00-start.md` … `12-found.md` | the lessons, plain Markdown |
| `code/` | five small programs the lessons show being refused, four of them a classic Windows mistake |
| `check.go` | the checker: every block of code in a lesson against the file it quotes |
| `site/` | the lessons as a website (VitePress), published by `.github/workflows/tutorial.yml` |

## How a lesson is written

- **The code is the lesson.** A block of the editor's code is copied from the real file, under a
  directive the page does not show (`<!-- part window.oro -->`), and the checker compares it with
  the file. Every line of code in the thirteen `.oro` files and the two in `pieces/` is quoted in
  some lesson; the checker's `-cover` fails when one is not.
- **A mistake is shown refused before the working code**, where the compiler can refuse it: the
  programs in `code/` are built by the checker and what the compiler says is compared.
- **A program with a window is built and never run by the check.** The two pieces and
  `dialogbytes.oro` show no window and are run.
- **Windows is explained from nothing; the language is not.** A lesson links to the chapter of
  [the Oroboros book](https://hamzamez.github.io/Oroboros/) that teaches what it leans on.
- **History is told only where it was checked**, and a claim about TinyRetroPad's own behaviour
  only where a file's header here says it, from the translation.

## Checking

From the repository's root, with `oro` on the PATH (see the root README) and LLVM installed:

```
go run docs/check.go -cover docs/*.md
```

`ORO` names another compiler binary, and `ORO_ARGS` is given to every command. Blocks marked
`<!-- lib … -->` quote Oroboros's own description of Windows (`targets/win32/…`) and are checked
against the library `oro env` reports, so they follow the compiler that is installed.

## The site

```
cd docs/site
npm ci
npm run dev
```

The builder and the theme are the Oroboros book's, adapted (`docs/book/site` in
[Oroboros](https://github.com/hamzamez/oroboros), MIT).
