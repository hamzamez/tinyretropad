# 3. What a window remembers

A program that waits must remember things from one message to the next. Is there a document? Has
it been changed? Is the status line showing? The window procedure is called afresh for every
message, so whatever it knows must live somewhere outside it.

In C that somewhere is global variables, and the reason is the fixed parameter list of lesson 2:
Windows calls your procedure with four values, and there is no fifth for your data. Generations
of Windows programmers learned tricks to smuggle a pointer through (extra bytes on the window,
"properties", a parameter on the creation message), and most small programs, TinyRetroPad among
them, just use globals.

This lesson reads the editor's memory, and the two arms of the procedure that build and arrange
what it holds: `wm_create` and `wm_size`.

---

## 3.1 The state

<!-- part window.oro -->
```oro
set State = record {
    edit ∈ Option(richedit.RICHEDIT), bar ∈ Option(windef.HWND), find ∈ Option(windef.HWND), find_msg ∈ 0..2^32-1,
    path ∈ Array(0..255), dirty ∈ Bool, wraps ∈ Bool, shown ∈ Bool
}
```

`State` is a **set**: the set of all records with these eight fields. Read the fields as a
description of the program.

- `edit`, `bar` and `find` are three windows that *may or may not exist yet*: the text area, the
  status bar and the Find dialog. `Option(X)` is "an X, or nothing".
- `find_msg` is a message number Windows assigns when the program starts (lesson 8).
- `path` is the document's file name, as bytes.
- `dirty`, `wraps` and `shown` are three yes-or-no facts: the text changed since it was saved,
  lines wrap at the window's edge, the status bar is showing.

`main` makes one, with everything empty:

<!-- part trp.oro -->
```oro
    var s := record { edit : 'none, bar : 'none, find : 'none, find_msg : 0, path : array { 0 : _ ∈ 0..127 }, dirty : false,
        wraps : true, shown : false }
```

and passes it to `step` on every message, through the small function in the window class
(lesson 1). In `step`'s header it is `s ∈ State inout`, a thing lent for the call that the call
may write. When `step` runs `s.dirty := true`, it is `main`'s record that changes.

So the whole memory of the program is one named thing, and the only code that can change it is
code that was handed it. To find every place the "changed" mark is set, search for `dirty :=`.
There are three, and there cannot be a fourth that the search misses.
([The book's chapter on state](https://hamzamez.github.io/Oroboros/15-state) is where `var` and
`inout` are taught.)

## 3.2 Why three windows are optional

The three `Option`s are not caution for its own sake. They are an old Windows trap, written down.

`CreateWindowExA` does not simply return a window. *While it is running*, before it has returned
anything, Windows calls the new window's procedure several times, and some of those calls come
before the one that says "you are being created". So the procedure can be running when there is
no edit control yet. The control's own creation can also fail. A C program that touches its edit
control on a message must remember to test for both, and the test is a comparison with zero that
nothing forces anybody to write.

Here `s.edit` is `'none` until the `wm_create` arm stores a `'some`. Every use of it is a `case`
that must say what happens in both situations, and a use that forgets the `'none` arm does not
compile.

Here is the mistake in six lines. `CreateWindowExA` answers a window or nothing, and the program
uses the answer as if it were a window:

<!-- file docs/code/no-option.oro -->
```oro
use windows/winuser

export fn main() {
    w = winuser.CreateWindowExA(0, "STATIC", "", 2^31, 0, 0, 10, 10, 'none, 'none, 'none, 'none)
    ignore(winuser.SetWindowTextA(w, "hello"))
}
```

<!-- build windows docs/code/no-option.oro -->
```
oro: main, line 5: in argument 1 of `windows/winuser`.SetWindowTextA: the argument is a value of Option, a variant, but `windows/windef`.HWND is required here: take it apart with `case … { 'some(x) -> …; 'none -> … }`
```

In C the same line compiles. If the window was not created, `w` is zero, and the call fails
quietly or does something to the wrong window. Here the answer has to be opened with `case`
before the window inside it can be used, and opening it means writing the `'none` arm.

## 3.3 Creating the parts

When the window is made, Windows sends `wm_create`, and `step` calls this:

<!-- part window.oro -->
```oro
// WM_CREATE: the edit control, the system menu's Save, the menus, the status bar.
fn create(s ∈ State inout, h ∈ windef.HWND) () {
    s.edit := richedit.Create(0, "", edit_style, 0, 0, 0, 0, 'some(h))
    case s.edit {
        'some(e) -> {
            ignore(richedit.SetEventMask(e, change_mouse_and_selection))
            ignore(richedit.ExLimitText(e, 2147483646))
        }
        'none -> ()
    }
    ignore(winuser.AppendMenuA(winuser.GetSystemMenu(h, 0), 0, menus.cmd_save, "&Save"))
    ignore(menus.create(h))
    s.bar := winuser.CreateWindowExA(static_edge, "STATIC", "", child_visible, 0, 0, 0, 0, 'some(h), 'none, 'none, 'none)
}
```

Five things happen, in order.

**The text area.** `richedit.Create` makes a Rich Edit control as a *child* of the main window:
`'some(h)` is its parent. A child window lives inside its parent, moves with it and is destroyed
with it. Its position and size are given as four zeros, because `wm_size` is about to set them.

**What the control should report.** A control is a window with a procedure of its own, written
by Microsoft. It tells its parent what happens inside it only if asked. `SetEventMask` asks for
three kinds of news: the text changed, the mouse was used, the selection moved.

**How much text it may hold.** A Rich Edit control stops accepting text at about 32,000
characters unless told otherwise. `ExLimitText` raises that to nearly two billion.

**A Save item in the corner menu.** Every window has a *system menu*, the one that opens from its
top-left corner or with Alt and Space. `GetSystemMenu` fetches it and `AppendMenuA` adds "&Save"
to its end. This is a TinyRetroPad touch, kept in the translation.

**The menu bar and the status bar.** `menus.create` builds the menus (lesson 4). The status bar is
the plainest window there is: class `"STATIC"`, a rectangle that shows text, with a sunken edge.

Here are the numbers those calls used:

<!-- part window.oro -->
```oro
// ENM_CHANGE | ENM_MOUSEEVENTS | ENM_SELCHANGE, EN_CHANGE, EN_MSGFILTER and EN_SELCHANGE (richedit.h)
change_mouse_and_selection = 655361
en_msgfilter = 1792
en_selchange = 1794
en_change = 768
```

<!-- part window.oro -->
```oro
// WS_CHILD | WS_VISIBLE | WS_BORDER | WS_VSCROLL | ES_MULTILINE | ES_AUTOVSCROLL | ES_NOHIDESEL, WS_CHILD | WS_VISIBLE, WS_EX_STATICEDGE,
// WS_OVERLAPPEDWINDOW | WS_VISIBLE, CW_USEDEFAULT and SWP_NOZORDER
edit_style = 1352663364
child_visible = 1342177280
static_edge = 131072
pub overlapped_visible = 282001408
pub use_default = -2147483648
no_zorder = 4
```

Windows' styles are bits, and a style is several of them added together. `edit_style`,
1352663364, is seven: the window is a child, it is visible, it has a border, it has a vertical
scroll bar, it holds many lines, it scrolls down as you type past the bottom, and it goes on
showing its selection when the keyboard is elsewhere. In C you would write
`WS_CHILD | WS_VISIBLE | WS_BORDER | WS_VSCROLL | ES_MULTILINE | ES_AUTOVSCROLL | ES_NOHIDESEL`
and the compiler would add them up. Here the sum is written out, with the names in the comment
above it. The last of the seven is there for the Find dialog, and lesson 8 says why.

`use_default` deserves a second look: −2147483648. Windows' "you choose" value for a position is
`CW_USEDEFAULT`, defined as the bit pattern 0x80000000, and read as a signed 32-bit integer that
is the most negative number there is. Lesson 1 passed it for x and y.

<!-- part window.oro -->
```oro
pub bar_height = 20
pub fr_down = 1
```

The status bar is 20 pixels tall. (`fr_down` belongs to lesson 8.)

### A kind for the control

Look again at the state: `edit` is an `Option(richedit.RICHEDIT)`, while `bar` and `find` are
`Option(windef.HWND)`. To Windows all three are window handles, the same type. So why two sets?

Because a control answers messages of its own. Message 1078 asks a Rich Edit control which line
a character is on. Sent to a tooltip, the same number means something else, and the tooltip
takes the number that came with it for an address to read at. In C, nothing stops you sending
any message to any window.

<!-- lib targets/win32/richedit.oro -->
```oro
    pub set RICHEDIT = host "RICHEDIT__*"
    pub fn window(w ∈ RICHEDIT) (windef.HWND) pure { host expr "getelementptr i8, ${w}, i64 0" }
    pub fn Create(xs ∈ minwindef.DWORD, t ∈ String, s ∈ minwindef.DWORD, x ∈ minwindef.INT, y ∈ minwindef.INT, cx ∈ minwindef.INT, cy ∈ minwindef.INT, p ∈ Option(windef.HWND)) (r ∈ Option(RICHEDIT)) where nulfree(t) {
        host expr call CreateWindowExA(xs, "RICHEDIT50W", t, s, x, y, cx, cy, p, NULL, NULL, NULL) stdcall lib "user32" niche NULL
    }
```

`RICHEDIT` is a set of its own. The only way to get a member is `richedit.Create`, which creates
a window of the Rich Edit class (`"RICHEDIT50W"`, the name `Msftedit.dll` registered when lesson
1 loaded it). Every function that sends a Rich Edit message takes a `RICHEDIT`, so that message
can only reach a control that understands it. And `richedit.window(e)` gives back the plain
handle, for the things any window can do, such as being moved or having its text set. `create`
and `size` both use it.

Try to send a Rich Edit message to an ordinary window:

<!-- file docs/code/no-kind.oro -->
```oro
use windows/winuser
use windows/richedit

export fn main() {
    case winuser.CreateWindowExA(0, "STATIC", "", 2^31, 0, 0, 10, 10, 'none, 'none, 'none, 'none) {
        'some(w) -> ignore(richedit.SetSel(w, 0, -1))
        'none -> ()
    }
}
```

<!-- build windows docs/code/no-kind.oro -->
```
oro: main, line 4: in argument 1 of `windows/richedit`.SetSel: a value is `windows/windef`.HWND, but `windows/richedit`.RICHEDIT is required here
```

The window is a `"STATIC"`, a label. It is a perfectly good window, and it is not a Rich Edit
control, so the message that selects text may not be sent to it.

## 3.4 Laying the parts out

A window's contents do not resize themselves. When the user drags the border, Windows sends
`wm_size` with the new width and height of the *client area*, the part inside the borders and
below the menu, and the program moves its children to fit.

<!-- part window.oro -->
```oro
// WM_SIZE: the edit control over the client area, the status bar below it where it is shown.
fn size(s ∈ State inout, w ∈ 0..65535, height ∈ 0..65535) () {
    below = if s.shown && height > bar_height { bar_height } else { 0 }
    if below > 0 {
        case s.bar { 'some(b) -> ignore(winuser.SetWindowPos(b, 'none, 0, height - below, w, below, no_zorder)); 'none -> () }
    }
    case s.edit { 'some(e) -> ignore(winuser.SetWindowPos(richedit.window(e), 'none, 0, 0, w, height - below, no_zorder)); 'none -> () }
}
```

The layout is two lines of arithmetic. The status bar takes 20 pixels at the bottom, if it is
shown and the window is taller than that. The edit control takes the rest. `SetWindowPos` moves
and sizes a window in one call; `no_zorder` says "leave which window is in front alone".

Look at `height - below`. Could it be negative? No, and the compiler knows why: `below` is 0,
or it is 20 under a test that `height > 20`. So the subtraction never goes below zero, and
nobody had to check it at run time.

`size`'s header is where lesson 2's masks were needed: `w ∈ 0..65535, height ∈ 0..65535`.

<!-- part window.oro -->
```oro
// RelayoutClient: the window's own size, sent to it.
fn relayout(h ∈ windef.HWND) () {
    (rc, r) = winuser.GetClientRect(h)
    ignore(r)
    ignore(winuser.Size(h, 0, (rc.bottom & 32767) * 65536 + (rc.right & 65535)))
}
```

When the status bar is switched on or off (lesson 4), the layout must be done again though the
window's size has not changed. `relayout` asks the window for its client rectangle and *sends
itself* a `wm_size` with those numbers packed the way Windows packs them: height times 65536,
plus width. The masks, `& 32767` and `& 65535`, are again both the packing and the proof that
the product fits.

`winuser.Size` is a function of the compiler's Windows description that sends exactly that one
message. C has a single function, `SendMessage`, that sends any number with any two parameters
to any window. Here each message a program may send is a function of its own, with the right
parameters.

<!-- part window.oro -->
```oro
// what a command works on, where the window has made it
fn caret_shown(s ∈ State inout) () {
    case s.edit { 'some(e) -> { case s.bar { 'some(b) -> ignore(status.update_status(e, b, s.shown)); 'none -> () } }; 'none -> () }
}
```

One more helper, used wherever the status line may be out of date: if both the edit control and
the status bar exist, update the line (lesson 11). It is the pattern of §3.2 twice over. Two
windows that might not be there, two `case`s, and nothing happens unless both are.

---

## What to remember

- **What a window remembers is one record**, made in `main` and lent to the procedure on every
  message.
- **A window that may not exist yet is an `Option`.** Windows sends messages *during* creation,
  and each use says what happens when the part is not there.
- **`wm_create` is where a window makes its children**: controls, menus, a status bar.
- **A style is a sum of bits**, and the names are in the comment.
- **A control has a kind of its own**, so a message meant for it cannot be sent to another
  window.
- **`wm_size` is where a window lays its children out**, and the compiler checks the
  arithmetic.

---

Next: [lesson 4](04-commands.md), menus and commands.
