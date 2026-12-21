# 2. The function Windows calls

Lesson 1 ended with a loop that hands each message back to Windows. Windows then calls a function
of the program's, once for every message, and that function's answer *is* the window's behaviour.
It is called the **window procedure**. A window does not draw itself in the program's loop, and
does not check the mouse. It sits inside this one function, being asked questions.

This lesson reads the editor's window procedure, `step` in `window.oro`, as a whole. The lessons
after it take its arms one at a time.

---

## 2.1 Four values

Windows calls a window procedure with four values and expects one back. In C:

```c
LRESULT CALLBACK WndProc(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam);
```

- `hwnd` is the window the message is for. One procedure serves every window of its class.
- `msg` is the message's number. There are several hundred, each with a name beginning `WM_`.
- `wParam` and `lParam` are two numbers whose meaning depends entirely on `msg`.
- The result is one more number, whose meaning also depends on `msg`.

The names of the two parameters are fossils. In the first Windows, on 16-bit processors, a
message carried one 16-bit value and one 32-bit value. C called those sizes a *word* and a
*long*, so the parameters were the word parameter and the long parameter. When Windows moved to
32 bits both became 32 bits wide, and on today's 64-bit Windows both are 64. The W and the L
have meant nothing since the early 1990s, and they are in every Windows program ever written.

What matters is the design. Windows did not make a separate function for "the window was
resized" and another for "a key went down". It made *one* function and packed every event into
the same four values. For a resize, `lParam` holds the new width in its low 16 bits and the
height in the next 16. For a menu command, `wParam` holds the command's number. For some
messages `lParam` is not a number at all but the *address* of a struct with more to say. Nothing
in C tells these cases apart: the procedure looks at `msg` and then trusts itself to read the
other two the right way.

## 2.2 The names the file needs

<!-- part window.oro -->
```oro
use windows/winuser
use windows/windef
use windows/minwindef
use windows/commdlg
use windows/libloaderapi
use windows/richedit
use windows/processenv
use windows/winbase
use windows/shellapi
use dialogs
use document
use file
use find
use font
use goto
use menus
use printing
use status
use title
```

Nine parts of Windows and ten of the editor's own files. `window.oro` is the program's hub: every
other module is something a message can lead to.

<!-- part window.oro -->
```oro
// WM_CREATE, WM_DESTROY, WM_SIZE, WM_NOTIFY, WM_COMMAND, WM_SYSCOMMAND and WM_RBUTTONUP (winuser.h)
wm_create = 1
wm_destroy = 2
wm_size = 5
wm_notify = 78
pub wm_command = 273
wm_syscommand = 274
wm_rbuttonup = 517
```

Seven message numbers, as Windows' header `winuser.h` defines them. The program names only the
ones it answers. `pub` on `wm_command` lets other files use it.

## 2.3 The procedure, whole

<!-- part window.oro -->
```oro
pub fn step(s ∈ State inout, fr ∈ commdlg.FINDREPLACEA inout, h ∈ windef.HWND, m ∈ minwindef.UINT, w ∈ minwindef.WPARAM, l ∈ minwindef.LPARAM) (minwindef.LRESULT) where winuser.message(m, w, l) {
    case {
        m == wm_create -> { create(s, h); caret_shown(s); 0 }
        m == s.find_msg && m != 0 -> {
            case s.edit { 'some(e) -> if find.on_message(fr, e) { s.find := 'none }; 'none -> () }
            0
        }
        m == wm_syscommand && w == menus.cmd_save -> {
            case s.edit { 'some(e) -> save(s, h, e); 'none -> () }
            0
        }
        m == wm_command -> {
            if (w >> 16) % 65536 == en_change {
                if !s.dirty { s.dirty := true; ignore(title.apply_title(h, path_of(s.path))) }
            } else {
                case s.edit { 'some(e) -> command(s, fr, h, e, w % 65536); 'none -> () }
            }
            0
        }
        m == wm_notify -> {
            n = winuser.Notify(m, w, l)
            if n.code == en_selchange { caret_shown(s) }
            if n.code == en_msgfilter {
                f = richedit.MsgFilter(m, w, l)
                if f.msg == wm_rbuttonup { ignore(menus.show_context(h)); 1 } else { 0 }
            } else { 0 }
        }
        m == wm_size -> { size(s, l & 65535, (l >> 16) & 65535); 0 }
        m == wm_destroy -> { winuser.PostQuitMessage(0); 0 }
        else -> winuser.DefWindowProcA(h, m, w, l)
    }
}
```

Read the header first. `s` and `fr` are the two things `main` remembers (lesson 1), marked
`inout`: lent to this call, which may change them. Then come Windows' four values, each with the
set Windows gives it: `h` a window, `m` an unsigned 32-bit number, `w` and `l` numbers as wide
as the machine's addresses. The result is an `LRESULT`, also that wide. The line ends with a
`where` that §2.5 explains.

The body is one `case` with eight arms, tried from the top:

| the message | what the editor does | lesson |
|---|---|---|
| `wm_create`: the window has just been made | create its parts: the text area, the menus, the status bar | 3 |
| the Find dialog's own message | do what the dialog asked | 8 |
| `wm_syscommand` with the Save command | save, from the window's corner menu | 4 |
| `wm_command`: a menu item, a shortcut, or news from the text area | do the command, or note that the text changed | 4, 5 |
| `wm_notify`: a control has something to report | update the status line, or show the right-click menu | 11 |
| `wm_size`: the window was resized | lay its parts out again | 3 |
| `wm_destroy`: the window is going away | tell the loop to stop | below |
| anything else | hand it to Windows | below |

Every arm but the last ends in a number, the message's answer. For most messages 0 means "I
dealt with it".

## 2.4 The two arms that every program has

The last two arms are in every Windows program ever written, in almost these words.

**`wm_destroy`.** When the user closes the window, Windows destroys it and tells the procedure.
The program must then *choose* to end, because a program may outlive a window, or have several.
`PostQuitMessage(0)` puts a special message in the queue, and when lesson 1's `GetMessageA`
reaches it, it answers 0 and the loop stops. Forget this arm and you get a classic beginner's
bug: the window vanishes and the program runs on, invisible, until someone finds it in Task
Manager.

**Everything else.** The `else` arm calls `DefWindowProcA`, the *default window procedure*, with
the same four values. This is the most important call in Windows programming. The editor answers
seven kinds of message, and Windows sends a window hundreds: the mouse is over your border, the
user is dragging your title bar, the user pressed Alt and Space, the screen's colours changed.
`DefWindowProcA` is Windows' own answer to all of them, and it is why this window can be moved,
resized, minimised and closed like every other without one line of code here. A window procedure
is a list of exceptions to the default.

## 2.5 What comes with a message

Now the end of `step`'s header:

```
where winuser.message(m, w, l)
```

Recall §2.1: for some messages, `l` is an address, and the procedure reads a struct there. That
is the most dangerous habit in the Windows interface. Read at `l` under the wrong message, and
you are reading memory at whatever number happened to arrive.

A program in this language has no addresses. It cannot turn a number into one. So how does the
`wm_notify` arm read the struct that comes with its message? Through a function of the
compiler's Windows description, `winuser.Notify(m, w, l)`, and that function asks its caller to
prove two things. One is that `m` is 78, the number of `wm_notify`, which the arm's own guard
supplies. The other is this:

<!-- lib targets/win32/winuser.oro -->
```oro
    pub spec message(m ∈ minwindef.UINT, w ∈ minwindef.WPARAM, l ∈ minwindef.LPARAM) (Bool)
    pub set WNDPROC = fn(h ∈ windef.HWND, m ∈ minwindef.UINT, w ∈ minwindef.WPARAM, l ∈ minwindef.LPARAM) (r ∈ minwindef.LRESULT) where message(m, w, l)
```

`message(m, w, l)` is declared with no body. Nothing can compute it, and no program can make it
true. It stands for a sentence in Windows' documentation: *these three values are a message, as
Windows delivers one*. The second line says where it comes from. `WNDPROC` is the set of window
procedures, and its `where` gives the fact to every function Windows calls as one. So `step`
writes it in its own header, and inside `step` it is known.

Now follow what that buys. Inside `step`, with `m == wm_notify`, `winuser.Notify(m, w, l)` is
accepted. Pass it a number of your own, `winuser.Notify(m, w, 1234567)`, and the fact is about a
different triple and does not follow. Call it under another message's arm, and `m == 78` does
not follow. An address is read in exactly one situation: it arrived from Windows, with the
message whose documentation says what is there. Lesson 11 reads that arm closely.

## 2.6 Taking a message apart

One arm shows the packing of §2.1 directly:

<!-- part window.oro -->
```oro
        m == wm_size -> { size(s, l & 65535, (l >> 16) & 65535); 0 }
```

For `wm_size`, `l` holds the client area's new width in its low 16 bits and its height in the
next 16. `l & 65535` keeps the low 16 bits. `(l >> 16) & 65535` moves the next 16 down and keeps
them. ([The book's chapter on bits](https://hamzamez.github.io/Oroboros/08-bits) has both
operations.)

The masks do two jobs. They extract the fields, and they *prove* something: `size`'s header
(lesson 3) says its two arguments are in `0..65535`, and a number masked with 65535 is. Without
the masks the call would be refused, because nothing else says how large `l` is.

The `wm_command` arm does the same with `w`: `w % 65536` is its low half, the command's number,
and `(w >> 16) % 65536` its high half, a code saying what kind of news this is.

---

## What to remember

- **A window is a function.** Windows calls it with a window, a message number and two more
  numbers, and its answer is the window's behaviour.
- **The two numbers mean whatever the message says they mean.** Sometimes two 16-bit halves,
  sometimes a command, sometimes an address.
- **`wm_destroy` must end the loop**, with `PostQuitMessage`.
- **Everything the procedure does not answer goes to `DefWindowProcA`.** That call is what
  makes a window behave like a window.
- **An address is read only through a function that asks for the message's fact**, which only
  Windows gives, and for that message's own number.
- **A mask that extracts a field also proves its range.**

---

Next: [lesson 3](03-remembers.md), what a window remembers.
