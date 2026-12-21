# 9. Go To

Every dialog so far came from Windows' library. Go To does not. Windows has no ready-made "type
a line number" box, so the editor must make one: a small window with a title, a field that
takes digits and an OK button.

This is where a C programmer meets the **resource file**. A Windows program normally describes
its dialogs in a separate text file, a resource compiler turns that into a binary block, and the
linker attaches the block to the executable. TinyRetroPad has no resource file. It is trying to
be small, so it writes the binary block by hand, as 48 numbers in its source. This lesson reads
how the translation makes the same block from a description, and proves it is the same.

It reads all of `goto.oro` and `dialogbytes.oro`.

---

## 9.1 A dialog is a description

<!-- part goto.oro -->
```oro
use windows/winuser
use windows/windef
use windows/richedit
use windows/dialog
```

`windows/dialog` is the part of the compiler's Windows description for building dialogs in
memory.

<!-- part goto.oro -->
```oro
// WM_INITDIALOG, WM_COMMAND, IDOK, IDCANCEL (winuser.h), and the edit field's number
wm_initdialog = 272
wm_command = 273
id_ok = 1
id_cancel = 2
pub id_line = 1000
```

Two messages and three identifiers. Every control in a dialog has an identifier, a small number
the program chooses, and two are fixed by Windows: 1 is the OK button and 2 is Cancel. The
number field is 1000.

<!-- part goto.oro -->
```oro
// the dialog, TinyRetroPad's: a modal one titled "Go To", a field of digits and the button Enter presses (windows/dialog)
pub fn form() (dialog.DIALOG) {
    dialog.modal("Go To", 150, 46, array { dialog.number(id_line, 7, 7, 136, 12), dialog.default(id_ok, "OK", 50, 26, 50, 14) })
}
```

The whole dialog in one expression: a modal dialog titled "Go To", 150 units wide and 46 tall,
holding two controls. One is a field that accepts only digits, identifier 1000, at position (7,
7), 136 wide and 12 tall. The other is the *default* button, the one Enter presses, identifier
1, labelled "OK", at (50, 26), 50 wide and 14 tall.

Those sizes are not pixels. They are **dialog units**: a horizontal unit is a quarter of the
average width of a character in the dialog's font, and a vertical unit is an eighth of its
height. Windows invented them so that a dialog laid out once would still fit its text on a
screen with larger fonts. It is one of the interface's better ideas, and the reason dialog
layouts are written in odd-looking small numbers.

## 9.2 The bytes underneath

`form()` is a value. What Windows wants is a block of memory in a format called `DLGTEMPLATE`:
a header, the title as 16-bit characters, and then one record per control, each starting at an
address that is a multiple of four. `dialog.template` writes that block from the description.
TinyRetroPad wrote it by hand. Are they the same?

<!-- part dialogbytes.oro -->
```oro
use win/print
use windows/dialog
use goto
```

<!-- part dialogbytes.oro -->
```oro
words = array {
    128, 33992, 0, 0, 2, 0, 0, 150, 46, 0, 0, 71, 111, 32, 84, 111, 0, 0,
    8192, 20609, 0, 0, 7, 7, 136, 12, 1000, 65535, 129, 0, 0, 0,
    1, 20481, 0, 0, 50, 26, 50, 14, 1, 65535, 128, 79, 75, 0, 0, 0
}
```

These are TinyRetroPad's 48 numbers, each a 16-bit word. You can read some of them. The fifth
is 2, the number of controls. 150 and 46 are the dialog's size. 71, 111, 32, 84, 111 are the
letters G, o, space, T, o. On the second row, 7, 7, 136, 12 and 1000 are the field's place and
identifier, and `65535, 129` is the format's way of saying "an edit control". On the third, 50,
26, 50, 14 and 1 are the button's, `65535, 128` means "a button", and 79, 75 are O and K.

The zeros between the rows are padding, to bring each record to a multiple of four bytes. Get
one of them wrong and Windows reads every later field from the wrong place. A hand-written
dialog template is 96 bytes in which almost any mistake produces a dialog that silently fails to
appear.

<!-- part dialogbytes.oro -->
```oro
export fn main() {
    a = dialog.template(goto.form())
    same = loop k = 0 {
        k >= len(a) || k >= 2 * len(words) -> len(a) == 2 * len(words)
        a[k] != (if k % 2 == 0 { words[k / 2] % 256 } else { words[k / 2] / 256 }) -> false
        else -> again(k + 1)
    }
    ignore(print.print_int(len(a)))
    ignore(print.print_int(if same { 1 } else { 0 }))
}
```

The program builds the template from `goto.form()` and compares it with the 48 words, byte by
byte: an even byte against the low half of a word, an odd byte against the high half. It prints
the template's length and 1 if every byte agreed.

<!-- run windows dialogbytes.oro -->
```
96
1
```

Ninety-six bytes, all the same. The description in §9.1 and TinyRetroPad's hand-written block
are one dialog. From here on, nobody has to count padding.

## 9.3 The dialog's own procedure

A dialog is a window, and like every window it has a procedure that Windows calls with messages.
A dialog's procedure is simpler than a window's in one way: its answer is just "I handled that"
(1) or "I did not" (0), and whatever it does not handle, Windows does.

<!-- part goto.oro -->
```oro
// GoToProc: whether the dialog took the message. OK ends it with the number, anything else it can end with ends it with 0.
pub fn answer(h ∈ windef.HWND, m ∈ 0..2^32-1, w ∈ 0..2^32-1) (0..1) {
    case {
        m == wm_initdialog -> 1
        m == wm_command && w % 65536 == id_ok -> {
            (ok, n) = winuser.GetDlgItemInt(h, id_line, 0)
            ignore(winuser.EndDialog(h, if ok != 0 && n < 2^31 { n } else { 0 }))
            1
        }
        m == wm_command && w % 65536 == id_cancel -> { ignore(winuser.EndDialog(h, 0)); 1 }
        else -> 0
    }
}
```

Three messages matter.

`wm_initdialog` arrives once, before the dialog is shown. Answering 1 tells Windows to put the
keyboard in the first control, the number field, so the user can type at once.

`wm_command` with identifier 1 is the OK button, or the Enter key, which presses the default
button. `GetDlgItemInt` reads the number field as an integer. It answers two things, whether the
field held a number and the number, and the program uses the number only if both are sensible.
Then `EndDialog` closes the dialog, and its second argument becomes the dialog's *result*, the
value the function that opened the dialog will return. A good line number is passed through, and
anything else becomes 0.

`wm_command` with identifier 2 is Cancel, the Escape key, or the X in the corner. The dialog
ends with 0.

The pattern is worth noticing: a dialog is a function. It takes nothing, it runs for as long as
the user likes, and it returns one number. Here that number is "the line asked for, or 0 for
none".

## 9.4 Going there

<!-- part goto.oro -->
```oro
// the caret at a line's beginning, the first line 1; false where there is no such line
pub fn go_to(edit ∈ richedit.RICHEDIT, line ∈ Int) (Bool) {
    if line < 1 || line > 2^31 - 1 { false } else {
        k = richedit.LineIndex(edit, line - 1)
        if k < 0 || k > 2^31 - 1 { false } else {
            ignore(richedit.ExSetSel(edit, record { cpMin : k, cpMax : k }))
            ignore(richedit.ScrollCaret(edit))
            ignore(winuser.SetFocus('some(richedit.window(edit))))
            true
        }
    }
}
```

What to do with the answer is kept apart from the dialog. `LineIndex` asks the edit control
where a line starts, counting lines from 0, which is why the function passes `line - 1`. The
control answers a negative number for a line that does not exist. If the line is there, the
caret is put at its start (a selection from `k` to `k` is an empty one: just a caret), the
control scrolls to show it, and the keyboard is given back to the text.

Each number is tested before it is used. A line below 1 or absurdly large is no line. An answer
from the control outside `0..2³¹−1` is no position. As in lesson 8, the program treats what a
control says as a number from outside.

Because this function takes the line as an argument, it can be tried without a person: call it
with 3 and look at where the caret went.

<!-- part goto.oro -->
```oro
// GoToDlg: the line the user asks for, and the caret there.
pub fn ask(owner ∈ windef.HWND, edit ∈ richedit.RICHEDIT) (Bool) {
    r = dialog.box(form(), 'some(owner), fn(h, m, w, l) { answer(h, m, w & (2^32 - 1)) })
    go_to(edit, r)
}
```

`dialog.box` shows a modal dialog from a description, owned by the editor's window, with the
procedure given, and returns when the dialog ends, with the value `EndDialog` was given. The
procedure is written on the spot as a small function that passes the message on to `answer`.
`w & (2^32 - 1)` keeps the low 32 bits of `w`, which is both all that matters for a command and
the proof `answer`'s header needs.

So Edit › Go To is two lines: ask, then go.

---

## What to remember

- **A dialog of your own is a description**: a title, a size and a list of controls, each with
  an identifier.
- **Dialog sizes are in dialog units**, fractions of a character, so a layout survives a change
  of font.
- **Underneath is a block of bytes with strict padding.** Build it from the description, and
  check the builder once against a block known to be right.
- **A dialog's procedure answers 1 for "handled" and 0 for "not".**
- **Identifier 1 is OK and 2 is Cancel**, whatever the buttons say.
- **`EndDialog`'s value is the dialog's result.** A modal dialog is a function that returns a
  number.
- **Keep "what did the user ask" apart from "do it"**, and the second can be tested alone.

---

Next: [lesson 10](10-font-print.md), fonts and printing.
