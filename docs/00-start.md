# 0. Before you start

This is a tutorial on programming Windows, and its lesson is one program: a text editor in the
style of Notepad. It has a window, a menu bar, Open and Save dialogs, Find and Replace, Go To, a
font chooser, printing, word wrap and a status line that says "Ln 2, Col 5". It is 1,091 lines in
thirteen files, and by the last lesson you will have read every one of them.

The program is written in [Oroboros](https://github.com/hamzamez/oroboros), a small language
whose compiler proves things about a program before it builds it. That matters more for Windows
than for most places. Windows' programming interface is forty years old and written for C. It
hands you numbers that are secretly addresses, buffers whose length you must remember, and
handles that all look alike. A C compiler takes your word for every one of them. Here each is
written down where the compiler can check it, so the lessons can show you both things at once:
how Windows works, and what can go wrong with it, as a program that is refused.

## Where the editor comes from

Notepad is older than Windows. Richard Brodie wrote it at Microsoft as a small mouse-driven
editor for MS-DOS, shown in May 1983 as Multi-Tool Notepad, and it has shipped with every Windows
since the first, in November 1985. It is the program people mean when they say "the simplest
thing that could be called an application", and for forty years it has been the first thing a
Windows programmer tries to write.

Dave Plummer worked at Microsoft in the 1990s and wrote, among other things, the Windows Task
Manager. Years later he published a complete windowed program in assembly language whose whole
point was its size. Matt Power grew that program into a tiny editor, and
[TinyRetroPad](https://github.com/plummersSoftwareLLC/TinyRetroPad) is a further fork of it: a
working Notepad with all its menus in one file of x86 assembly, 2,686 lines, which a compressing
linker squeezes into an executable of about 2.5 kilobytes.

The program of this tutorial is a translation of TinyRetroPad into Oroboros, routine by routine.
Assembly has no types, no checks and no structure but its author's discipline, so every
assumption the original makes is invisible in its source: that this register holds a window and
not a menu, that this buffer is long enough, that this number is an address that can be read. The
translation wrote each of those down, and lesson 12 says how many turned out to be true.

Here are the two programs side by side:

| | TinyRetroPad | this tutorial's |
|---|---|---|
| written in | x86 assembly, one file | Oroboros, thirteen files |
| lines | 2,686 | 1,091 |
| the executable | about 2,500 bytes, compressed by its linker | about 33,000 bytes, not compressed |
| built as | a 32-bit program | a 32-bit or a 64-bit program, from one source |
| what is checked before it runs | that it assembles | every claim in these lessons |

The original is about thirteen times smaller, and nothing here argues otherwise. Its author
counted bytes. What the translation buys is the last row.

## What you need

- **Go**, 1.26 or newer, to install the compiler.
- **LLVM** (`clang`, `lld-link`), which makes the Windows executable.
- **Windows**, to run the result. The compiler itself runs anywhere Go does.

```
go install github.com/hamzamez/oroboros/cmd/oro@latest
oro build -target=windows -o trpad.exe trp.oro
```

That is the whole build: no project file, no header files, no SDK. `oro build` reads `trp.oro`,
follows its `use` lines to the editor's other files and to the compiler's own descriptions of
Windows' functions, proves what the program claims, and writes `trpad.exe`. What it prints is
worth reading once:

<!-- build windows trp.oro -->
```
note: oro-main: 19 operation(s) or conversion(s) in the unsigned word
note: 22 of 22 integer operations bounded; 8 of 9 loop(s) proven terminating
```

Every piece of arithmetic in the editor, all 22 operations, is proven to stay inside the machine's
integers. Eight of its nine loops are proven to end. The ninth is the subject of lesson 1, and it is
not supposed to.

`oro build -target=windows32 -o trpad32.exe trp.oro` builds the 32-bit program from the same
files. `trpad.exe notes.txt` opens `notes.txt`.

## What you should know already

The lessons explain Windows from nothing. They do not explain the language from nothing: that is
[the Oroboros book](https://hamzamez.github.io/Oroboros/)'s job, and each lesson links to the
chapter that teaches what it leans on. If you have read none of the book, its
[tour](https://hamzamez.github.io/Oroboros/01-tour) is enough to follow along, and the chapter on
[calling C](https://hamzamez.github.io/Oroboros/27-c) is the one this tutorial continues.

Six things from the language come up in every lesson, so here they are in one place:

| you will see | it means |
|---|---|
| `x ∈ 0..65535` | x is an integer from 0 to 65535, and the compiler proves it at every call |
| `'some(h)` and `'none` | a value that is there, or is not; `case` makes you handle both |
| `record { a : 1, b : 2 }` | a C struct, written as a value |
| `var s := …` | a thing that can be written again; everything else never changes |
| `ignore(f(x))` | call f and throw away its answer, on purpose |
| `where φ` after a function's header | what every caller must prove before calling |

## How the lessons are checked

Every block of the editor's code in these pages is copied from the real file, and a small
program, `docs/check.go`, compares each one with the file it names and fails if they differ. It
also checks that no line of code was left out: every line of the thirteen files is quoted in
some lesson.

```
go run docs/check.go -cover docs/*.md
```

The editor opens a window, so the check builds it and does not run it. Two small programs in
`pieces/` do the editor's file and status work without showing a window, and those the check
runs.

## The lessons, and the files they read

| lesson | what it teaches | files |
|---|---|---|
| [1. A program that waits](01-waits.md) | the message loop, a window class, creating a window | `trp.oro` |
| [2. The function Windows calls](02-procedure.md) | the window procedure, messages and their two numbers | `window.oro` |
| [3. What a window remembers](03-remembers.md) | the program's state, child windows, laying them out | `window.oro` |
| [4. Menus and commands](04-commands.md) | a menu as data, a command as a number, shortcuts | `menus.oro`, `window.oro` |
| [5. The document](05-document.md) | a name and a mark; asking before losing work; the title | `window.oro`, `document.oro`, `title.oro` |
| [6. Files, and the dialogs that pick them](06-files.md) | handles, reading and writing, Open and Save As | `dialogs.oro`, `file.oro`, `document.oro`, `pieces/save.oro` |
| [7. The command line](07-commandline.md) | the file named when the program starts | `window.oro`, `document.oro` |
| [8. Find and Replace](08-find.md) | a dialog that stays open; memory Windows keeps | `find.oro` |
| [9. Go To](09-goto.md) | a dialog of your own, built in memory | `goto.oro`, `dialogbytes.oro` |
| [10. Fonts and printing](10-font-print.md) | the font dialog, a printer as a place to draw, pages | `font.oro`, `printing.oro` |
| [11. The status line](11-status.md) | asking a control questions; what comes with a message | `status.oro`, `pieces/status.oro` |
| [12. What the translation found](12-found.md) | the faults it found in the original, and what is not here | |

---

Next: [lesson 1](01-waits.md), a program that waits.
