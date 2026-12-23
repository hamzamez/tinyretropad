# 11. The status line

At the bottom of the window is a strip that says where you are: "Ln 2, Col 5". It is the
smallest feature in the editor, and it gathers three things this tutorial has been building
toward. The program must *ask* a control questions and decide how far to trust the answers. It
must be *told* when the caret moves, which means reading something that arrives with a message.
And the text it shows must be made from numbers.

This lesson reads all of `status.oro`, the `wm_notify` arm of the window procedure, and the
second standalone piece, `pieces/status.oro`.

---

## 11.1 Three questions

<!-- part status.oro -->
```oro
use windows/winuser
use windows/windef
use windows/richedit
```

<!-- part status.oro -->
```oro
// the caret's line and column, from 1
pub fn caret(edit ∈ richedit.RICHEDIT) (line ∈ 1..2^31-1, column ∈ 1..2^31) {
    (cr, g) = richedit.ExGetSel(edit)
    ignore(g)
    l = richedit.ExLineFromChar(edit, cr.cpMax)
    if l < 0 || l > 2^31 - 2 { (1, 1) } else {
        first = richedit.LineIndex(edit, l)
        (l + 1, if first < 0 || first > cr.cpMax { 1 } else { cr.cpMax - first + 1 })
    }
}
```

A Rich Edit control numbers its characters from 0, straight through the text, line ends
included. It numbers its lines from 0 too. To turn "the caret is at character 15" into "line 2,
column 5", the program asks three things, each one message to the control:

1. `ExGetSel`: where is the selection? The answer is a pair, where it starts and where it ends.
   The caret is at the end, `cr.cpMax`.
2. `ExLineFromChar`: which line is that character on?
3. `LineIndex`: at which character does that line start?

The column is the difference between the caret and the start of its line. Both numbers are then
one more than the control's, because people count lines and columns from 1.

Now read the two `if`s as what they are: the program declining to believe a control. A line
number that is negative or absurdly large becomes line 1, column 1. A line start that is
negative, or *after* the caret, becomes column 1. Neither should ever happen. But the function's
header promises `line ∈ 1..2^31-1` and `column ∈ 1..2^31`, and the compiler will not accept a
promise that rests on "should". With the two tests, the promise is proven: on every path, each
number is at least 1 and fits in 32 bits.

That promise is not decoration. The next function turns these numbers into text, and a caller
further along might do arithmetic on them. Everything downstream may now rely on the range
without testing again.

## 11.2 The text

<!-- part status.oro -->
```oro
// UpdateStatus: the caret's line and column in the status window, where it is shown.
pub fn update_status(edit ∈ richedit.RICHEDIT, bar ∈ windef.HWND, shown ∈ Bool) (Bool) {
    if shown {
        (l, c) = caret(edit)
        winuser.SetWindowTextA(bar, "Ln " ++ decimal(l) ++ ", Col " ++ decimal(c)) != 0
    } else { true }
}
```

If the status bar is showing, compute the two numbers and set the bar's text.

`"Ln " ++ decimal(l) ++ ", Col " ++ decimal(c)` joins four pieces: `++` puts texts end to end,
and `decimal` writes a number in digits.

TinyRetroPad does this with `wsprintfA`, C's formatted print: a pattern, `"Ln %d, Col %d"`, a
buffer of 64 bytes, and two numbers. Nothing checks that the pattern has two `%d`s for the two
numbers, or that the result fits in 64 bytes. Both are true. The difference is not that the
original is wrong. It is that nothing but its author knows it is right, and formatted printing
into a fixed buffer is among the most common ways C programs have gone wrong. Here there is no
pattern to mismatch and no buffer to overflow.

## 11.3 Being told

The status line must change whenever the caret moves: on every arrow key, every click, every
character typed. The program does not watch for those. The caret is the *control's*, and the
control tells its parent when the selection changes, because lesson 3 asked it to.

A control reports to its parent with the message `WM_NOTIFY`, and this is the message lesson 2
warned about: its second number, `l`, is the **address** of a struct. The struct says which
control is speaking and what happened. For some kinds of news it is the first part of a larger
struct with more detail.

<!-- part window.oro -->
```oro
        m == wm_notify -> {
            n = winuser.Notify(m, w, l)
            if n.code == en_selchange { caret_shown(s) }
            if n.code == en_msgfilter {
                f = richedit.MsgFilter(m, w, l)
                if f.msg == wm_rbuttonup { ignore(menus.show_context(h)); 1 } else { 0 }
            } else { 0 }
        }
```

`winuser.Notify(m, w, l)` reads the struct. Its `code` field is what happened. If the selection
changed, update the status line (`caret_shown` is lesson 3's helper, which does nothing unless
both the control and the bar exist).

The second `if` handles a different piece of news from the same control: a mouse event passing
through it. For that one the struct is larger, and `richedit.MsgFilter(m, w, l)` reads the
larger one, which contains the original mouse message. If that message is "the right button was
released", the program shows the right-click menu (lesson 4) and answers 1, which tells the
control "I have dealt with this click, do nothing more with it". Otherwise it answers 0, and the
control carries on as usual.

### What lets it read an address

Here is the function that reads the struct, from the compiler's description of Windows:

<!-- lib targets/win32/winuser.oro -->
```oro
    pub fn Notify(m ∈ minwindef.UINT, w ∈ minwindef.WPARAM, l ∈ minwindef.LPARAM) (n ∈ NMHDR)
            where message(m, w, l) && m == 78 ensure n.code == code(m, w, l) {
        host stmt call RtlMoveMemory(&n, l, size(n)) stdcall lib "kernel32"
    }
```

Its last line is the dangerous act itself: copy `size(n)` bytes from address `l`. Its `where` is
what makes the act safe, and it has two parts, as lesson 2 said. `message(m, w, l)` is the fact
that these three values came from Windows as a message. `m == 78` says the message is
`WM_NOTIFY`, the one for which Windows documents that `l` is the address of this struct.

A window procedure that gets the second part wrong does not compile:

<!-- file docs/code/no-notify.oro -->
```oro
use windows/winuser
use windows/windef
use windows/minwindef

fn step(h ∈ windef.HWND, m ∈ minwindef.UINT, w ∈ minwindef.WPARAM, l ∈ minwindef.LPARAM) (minwindef.LRESULT) where winuser.message(m, w, l) {
    case {
        m == 5 -> { n = winuser.Notify(m, w, l); n.code }
        else -> winuser.DefWindowProcA(h, m, w, l)
    }
}

export fn main() {
    wc = record { style : 0, lpfnWndProc : fn(h, m, w, l) { step(h, m, w, l) }, cbClsExtra : 0, cbWndExtra : 0,
        hInstance : 'none, hIcon : 'none, hCursor : 'none, hbrBackground : 'none, lpszClassName : "Lesson" }
    ignore(winuser.RegisterClassA(wc))
}
```

<!-- build windows docs/code/no-notify.oro -->
```
oro: main, line 15: the `windows/winuser`.WNDPROC at its field: oro-main~1~cb, line 7: `windows/winuser`.Notify's `where` is false at a call: `windows/winuser`.Notify requires m == 78, which does not hold
```

Message 5 is `WM_SIZE`, whose `l` is a width and a height packed together (lesson 2). Reading a
struct at that "address" is the commonest way this kind of code goes wrong in C, and the result
there is a crash on a good day. Here the procedure is refused where the class is registered,
with the reason: `Notify` requires `m == 78`.

## 11.4 Switching it on and off

<!-- part window.oro -->
```oro
        id == menus.cmd_status -> {
            s.shown := !s.shown
            case s.bar { 'some(b) -> ignore(winuser.ShowWindow(b, if s.shown { 5 } else { 0 })); 'none -> () }
            relayout(h)
            caret_shown(s)
        }
```

View › Status Bar, from lesson 4, complete. Flip the flag, show or hide the bar's window, redo
the layout so the text area gives up or takes back the bottom 20 pixels, and bring the line up
to date, since the caret may have moved while the bar was hidden.

## 11.5 The same thing, alone

Like lesson 6's file code, the status computation can be run without the editor.
`pieces/status.oro` makes a Rich Edit control that is never shown, puts two lines of text in it,
places the caret, and prints what the status line would say.

<!-- part pieces/status.oro -->
```oro
use win/print
use windows/winuser
use windows/windef
use windows/libloaderapi
use windows/richedit
```

<!-- part pieces/status.oro -->
```oro
// n's decimal digits, most significant first, at least one.
fn digits(n ∈ 0..2^31-1) (String) {
    loop i = 0, v = n, s = "" {
        i < 10 && (i < 1 || v > 0) -> again(i + 1, v / 10, string_of(48 + v % 10) ++ s)
        else -> s
    }
}
```

This piece writes its own digits, to show there is no magic in `decimal`. The loop peels off the
last digit with `v % 10`, turns it into a character (48 is the character `0`), puts it in front
of what it has, and goes on with `v / 10`. It runs at least once, so 0 prints as "0", and at most
ten times, which is enough for any number below 2³¹ and is what proves the loop ends.

<!-- part pieces/status.oro -->
```oro
// A control's lines and characters are counted in LONGs, CHARRANGE's own
// fields: a line or an index outside 0..2^31-1 is no answer of a Rich Edit
// control, and the status says so.
fn status(h ∈ richedit.RICHEDIT) (Bool) {
    (cr, r) = richedit.ExGetSel(h)
    ignore(r)
    line = richedit.ExLineFromChar(h, cr.cpMax)
    case {
        line >= 0 && line < 2^31 - 1 -> {
            start = richedit.LineIndex(h, line)
            case {
                start >= 0 && start < 2^31 && cr.cpMax >= start && cr.cpMax - start < 2^31 - 1 ->
                    print.print_str("Ln " ++ digits(line + 1) ++ ", Col " ++ digits(cr.cpMax - start + 1))
                else -> print.print_str("no column")
            }
        }
        else -> print.print_str("no line")
    }
}
```

The same three questions as §11.1, with the distrust written as a `case` that names each way
the control could disappoint: "no line", "no column".

<!-- part pieces/status.oro -->
```oro
export fn main() {
    ignore(libloaderapi.LoadLibraryA("Msftedit.dll"))
    case richedit.Create(0, "", 4, 0, 0, 200, 100, 'none) {
        'some(h) -> {
            ignore(winuser.SetWindowTextA(richedit.window(h), "first line\nsecond line"))
            ignore(richedit.ExSetSel(h, record { cpMin : 15, cpMax : 15 }))
            ignore(status(h))
            ignore(print.print_int(richedit.GetLineCount(h)))
            ignore(richedit.ReplaceSel(h, 1, "X"))
            status(h)
        }
        'none -> print.print_str("no control")
    }
}
```

The control is created with no parent and style 4, which is "many lines" and nothing else: not
visible. A control created by the program answers its messages at once, with no message loop
running, because sending a message to your own window is just a call to its procedure.

The text is `first line` and `second line`. The caret is put at character 15. Rich Edit counts
a line end as one character, so the second line starts at character 11, and the caret is four
characters into it: column 5. Then an `X` is typed at the caret, by `ReplaceSel`, and the status
is asked again.

<!-- run windows pieces/status.oro -->
```
Ln 2, Col 5
2
Ln 2, Col 6
```

Line 2, column 5. Two lines in the control. And after the `X`, column 6.

---

## What to remember

- **A control answers questions sent as messages.** Three of them turn a caret into a line and
  a column.
- **Test what a control answers**, and the function can promise a range that everything after it
  relies on.
- **A control tells its parent what happened with `WM_NOTIFY`**, whose second number is the
  address of a struct.
- **That address is read through a function that demands the message's fact and its number.**
  Under any other message the program is refused.
- **Text made with `++` and `decimal` has no pattern to mismatch and no buffer to overflow.**
- **Sending a message to your own window is a call**, so a control can be tested with no loop
  and nothing on the screen.

---

Next: [lesson 12](12-found.md), what the translation found.
