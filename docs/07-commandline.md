# 7. The command line

`trpad.exe notes.txt` should open `notes.txt`. So should double-clicking a text file whose type
is tied to the editor, because that is all a double-click does: Windows starts the program with
the file's name after it. Everything a program is told when it starts arrives as one line of
text, the **command line**, and reading it is the oldest parsing job there is.

It is also where this editor has its only real loops, and so its only loops with proofs worth
reading. This lesson is the most "language" of the twelve. If you came for Windows and the
proofs are heavy going, read the prose and skip to lesson 8.

---

## 7.1 One line, and no help

A C program on Unix gets its arguments already split into words. A Windows program does not.
Windows hands every program the whole line as the user typed it, quotes and all, and each
program splits it for itself. (C's runtime library does the splitting before `main` runs, which
is why most C programmers never notice.)

The line begins with the program's own name. If the name has spaces in it, as in
`"C:\Program Files\Tiny\trpad.exe"`, it is in quotes. Then come the arguments, separated by
spaces or tabs, and an argument with spaces in it is in quotes too:

```
"C:\Program Files\Tiny\trpad.exe"   "my notes.txt"
```

The editor wants the first argument, without its quotes, as a path.

## 7.2 Fetching the line

<!-- part window.oro -->
```oro
// the command line's bytes, a 0 last
pub fn command_line() (r ∈ Array(0..255)) {
    p = processenv.GetCommandLineA()
    n0 = winbase.lstrlenA(p)
    n = if n0 < 0 { 0 } else if n0 > 32767 { 32767 } else { n0 }
    var c := array { 0 : _ ∈ 0..n }
    ignore(winbase.lstrcpynA(c, p, n + 1))
    c
}
```

`GetCommandLineA` answers the line, as a C string that lives in Windows' memory for the whole
run. The program copies it into a table of its own before doing anything else.

`lstrlenA` measures it: the number of bytes before the 0. The next line is defensive in a way
this program often is. A length from Windows is a number from outside, so it is squeezed into
`0..32767` before it is used as a size. (The longest command line Windows allows is in fact just
under 32,768 characters.) Then a buffer of `n + 1` bytes is made and `lstrcpynA` copies at most
that many bytes into it, the last one always a 0. The result is the line, with a 0 at its end,
in a table whose length the program knows.

## 7.3 Past the program's name

<!-- part document.oro -->
```oro
quote = 34
space = 32
tab = 9
```

Three characters by their numbers: the double quote, the space and the tab.

<!-- part document.oro -->
```oro
// where the program's name ends on the command line: after its closing quote, or at the first space or tab
fn after_program(line ∈ Array(0..255)) (r ∈ Int) ensure 0 <= r && r <= len(line) {
    if len(line) > 0 && line[0] == quote {
        loop i = 1 invariant 1 <= i && i <= len(line) {
            i >= len(line) -> len(line)
            line[i] == quote -> i + 1
            line[i] == 0 -> len(line)
            else -> again(i + 1)
        }
    } else {
        loop i = 0 invariant 0 <= i && i <= len(line) {
            i >= len(line) -> len(line)
            line[i] == 0 || line[i] == space || line[i] == tab -> i
            else -> again(i + 1)
        }
    }
}
```

The first job is to find where the program's own name stops. There are two cases, and they are
the two halves of the `if`.

If the line starts with a quote, the name runs to the *next* quote, and the answer is the
position just after it. The loop starts at 1, past the opening quote, and walks until it finds
the closing one. If it meets a 0 or runs off the end first, the line was malformed, and the
answer is the end of the line: no arguments.

If the line does not start with a quote, the name runs to the first space, tab or 0.

Now the proofs. Each loop carries one line:

```
invariant 1 <= i && i <= len(line)
```

An **invariant** is a claim that is true every time the loop comes round. The compiler checks
two things about it: it is true at the start (`i` is 1, and the `if` above established that the
line is not empty), and if it is true before a round, it is true after (`i + 1` is at most
`len(line)`, because the first arm already left the loop when `i >= len(line)`). From that, two
things follow that the compiler needs. Every read `line[i]` is inside the table. And the
function's promise, `ensure 0 <= r && r <= len(line)`, holds whichever arm the loop leaves by.

Why does the promise matter? Because the next function takes this result as its starting
position, and *its* header demands exactly that.

<!-- part document.oro -->
```oro
fn skip_white(line ∈ Array(0..255), from ∈ Int) (r ∈ Int) where 0 <= from && from <= len(line) ensure from <= r && r <= len(line) {
    loop i = from invariant from <= i && i <= len(line) {
        i >= len(line) -> len(line)
        line[i] == space || line[i] == tab -> again(i + 1)
        else -> i
    }
}
```

Between the name and the first argument there may be any number of spaces and tabs. This walks
past them. Its header is a small contract: give me a position inside the line (`where 0 <= from
&& from <= len(line)`), and I will give you one that is no earlier and still inside (`ensure
from <= r && r <= len(line)`). `after_program`'s promise is precisely what this function's
`where` asks for, so the call in §7.4 is accepted with no test in between.

That is how proofs travel through a program: each function's promise is the next one's
requirement, and the compiler checks every join.

<!-- part document.oro -->
```oro
// the byte that ends an argument
fn ends(c ∈ 0..255, quoted ∈ Bool) (Bool) { c == 0 || (if quoted { c == quote } else { c == space || c == tab }) }
```

An argument ends at a 0. A quoted one also ends at a quote; an unquoted one at a space or tab.

## 7.4 The first argument, as a path

<!-- part document.oro -->
```oro
// ParseStartupFile: the command line's first argument, a C string of at most cap − 1 bytes, quoted or not; empty where there is none.
pub fn startup_file(line ∈ Array(0..255)) (r ∈ Array(0..255)) ensure len(r) == dialogs.cap && (∃ i ∈ 0..len(r) - 1 : r[i] == 0) {
    e = after_program(line)
    s = skip_white(line, e)
    quoted = s < len(line) && line[s] == quote
    first = if quoted { s + 1 } else { s }
    var b := array { 0 : _ ∈ 0..dialogs.cap - 1 }
    loop k = 0 invariant 0 <= k && k <= dialogs.cap - 1 {
        k >= dialogs.cap - 1 || first + k >= len(line) -> ()
        ends(line[first + k], quoted) -> ()
        else -> {
            b[k] := line[first + k]
            again(k + 1)
        }
    }
    b[dialogs.cap - 1] := 0
    b
}
```

Follow it through for the line in §7.1. `e` is the position after the program's closing quote.
`s` is where the argument starts, after the spaces. The byte there is a quote, so `quoted` is
true and `first` is one further on, at the `m` of `my notes.txt`.

Then a buffer of 128 zeros is made, the length of a path, and the loop copies bytes into it
until one of three things happens: 127 bytes have been copied, the line has run out, or the
byte is one that ends the argument (here, the closing quote). After the loop, the last byte of
the buffer is set to 0.

The function's promise is the one lesson 5 built everything on: the result is 128 bytes long and
has a 0 in it. It holds for *every* command line, including ones a hostile caller might make:
a line with no arguments gives the empty path; an argument of 500 characters gives its first 127
and a 0; an unclosed quote gives everything to the end of the line, cut at 127. There is no
input for which this function writes outside its buffer or returns something that is not a C
string. A fixed buffer filled from the command line is among the most common ways C programs
have been broken into, and here the claim that it cannot happen is checked by the compiler and
not by a reviewer.

The invariant, `0 <= k && k <= dialogs.cap - 1`, is what proves the store `b[k] := …` is inside
the buffer. The read `line[first + k]` is inside the line because the loop's first arm left when
`first + k >= len(line)`.

## 7.5 Where it is used

Back in lesson 1, in `main`, right after the window is created:

<!-- part trp.oro -->
```oro
            case s.edit { 'some(e) -> window.load(s, h, e, document.startup_file(window.command_line())); 'none -> () }
```

Fetch the line, find the first argument, and load that file into the edit control. If there was
no argument, the path is empty. `window.load` then asks `file.load_file` to open a file with an
empty name, which fails, and names the document with the empty path, which titles the window
"Untitled - Notepad". The program starts with an empty document, and no special case was written
for it.

---

## What to remember

- **Windows gives a program its whole command line as one string.** The program splits it.
- **The program's own name comes first**, in quotes if it has spaces.
- **Copy what Windows owns into a table of your own**, with a length you know.
- **An invariant is what stays true on every round of a loop.** It is what proves the reads and
  stores inside the loop.
- **One function's promise is the next one's requirement.** The compiler checks each join, and
  no test is written between them.
- **The parser's promise holds for every input**: 128 bytes, with a 0 in them.

---

Next: [lesson 8](08-find.md), Find and Replace.
