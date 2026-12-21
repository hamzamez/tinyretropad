# TinyRetroPad in Oroboros

A Notepad-style text editor for Windows, written in [Oroboros](https://github.com/hamzamez/oroboros): a window, a menu bar, Open and
Save dialogs, Find and Replace, Go To, a font chooser, printing, word wrap and a status line. It is a translation of
[TinyRetroPad](https://github.com/plummersSoftwareLLC/TinyRetroPad), an editor written in x86 assembly (see [NOTICE.md](NOTICE.md)).

## The tutorial

**[Windows programming in Oroboros](https://hamzamez.github.io/tinyretropad/)** teaches Windows programming by reading this program whole: twelve lessons on the
message loop, the window procedure, menus and commands, files, dialogs and printing, with every line of the thirteen files quoted
and checked against the file. Read it there; its sources are in [docs/](docs/00-start.md), checked by
`go run docs/check.go -cover docs/*.md`.

The language itself is taught by [the Oroboros book](https://hamzamez.github.io/Oroboros/), which each lesson links to where it
leans on a chapter.

## Build

You need Go 1.26 or newer for the compiler, and LLVM (`clang`, `lld-link`) for a Windows build:

```
go install github.com/hamzamez/oroboros/cmd/oro@latest
oro build -target=windows -o trpad.exe trp.oro
```

`-target=windows32` builds the i686 one. `trpad.exe FILE` opens FILE.

## The files

| file | what it is |
|---|---|
| `trp.oro` | the entry point: the command line, the window class, the message loop |
| `window.oro` | the window procedure: each message and command |
| `document.oro`, `file.oro` | the document: its file, load and save, whether it changed |
| `dialogs.oro`, `dialogbytes.oro` | the common dialogs, and a dialog template written in memory |
| `find.oro`, `goto.oro` | Find and Replace, Go To |
| `font.oro`, `printing.oro` | the font chooser, and printing in pages |
| `menus.oro`, `status.oro`, `title.oro` | the menu's states, the status line, the window's title |

Two pieces stand alone, each a program of its own in `pieces/`: `save.oro`, SaveFile and LoadStartupFile on a hidden window, and
`status.oro`, UpdateStatus's "Ln L, Col C" from a Rich Edit control.

## License

Apache License 2.0, as TinyRetroPad: [LICENSE.TXT](LICENSE.TXT), [NOTICE.md](NOTICE.md).
