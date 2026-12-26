# 4. Menus and commands

An editor can be told to save in four ways: File › Save, Ctrl+S, the Save item this program adds
to the window's corner menu, and the question "Save changes?" answered Yes. A program that wrote
the saving code four times would be wrong in one of them within a year.

Windows' answer is the **command**. A command is a number. A menu item has one; a keyboard
shortcut produces one; any code can send one. They all arrive at the window procedure as the
same message, `WM_COMMAND`, carrying the same number, and the program has one place that says
what each number does.

This lesson reads `menus.oro`, the menus as data, and then the two functions of `window.oro`
that turn keys into commands and commands into actions.

---

## 4.1 The commands

<!-- part menus.oro -->
```oro
use windows/winuser
use windows/windef
```

<!-- part menus.oro -->
```oro
// the commands, as TinyRetroPad numbers them
pub cmd_save = 57600
pub cmd_new = 57856
pub cmd_exit = 57857
pub cmd_open = 57858
pub cmd_save_as = 57859
pub cmd_print = 57860
pub cmd_page_setup = 57861
pub cmd_undo = 57872
pub cmd_cut = 57873
pub cmd_copy = 57874
pub cmd_paste = 57875
pub cmd_delete = 57876
pub cmd_select_all = 57877
pub cmd_time = 57878
pub cmd_find = 57879
pub cmd_find_next = 57880
pub cmd_replace = 57881
pub cmd_goto = 57882
pub cmd_wrap = 57888
pub cmd_font = 57889
pub cmd_status = 57904
pub cmd_about = 57920
pub cmd_help = 57921
```

Twenty-three commands. The numbers are the program's to choose, anything from 1 to 65535 that
does not collide with a control's own. These are TinyRetroPad's, which chose 0xE100 and up.

## 4.2 A menu is a table

<!-- part menus.oro -->
```oro
file_menu = array { (57856, "&New"), (57858, "&Open..."), (57600, "&Save"), (57859, "Save &As..."), (0, ""), (57861, "Page Set&up..."),
    (57860, "&Print..."), (0, ""), (57857, "E&xit") }
edit_menu = array { (57872, "&Undo"), (0, ""), (57873, "Cu&t"), (57874, "&Copy"), (57875, "&Paste"), (57876, "De&lete"), (0, ""),
    (57879, "&Find..."), (57880, "Find &Next"), (57881, "&Replace..."), (57882, "&Go To..."), (0, ""), (57877, "Select &All"),
    (57878, "Time/&Date") }
format_menu = array { (57888, "&Word Wrap"), (57889, "&Font...") }
view_menu = array { (57904, "&Status Bar") }
help_menu = array { (57921, "&View Help"), (57920, "&About TinyRetroPad") }
context_menu = array { (57872, "&Undo"), (0, ""), (57873, "Cu&t"), (57874, "&Copy"), (57875, "&Paste"), (57876, "De&lete"), (0, ""),
    (57877, "Select &All") }
```

Six menus, and each is a table of pairs: a command's number and the text to show. A pair whose
number is 0 is a separator, the thin line between groups of items.

The `&` in each text marks the item's *mnemonic*, the letter Windows underlines and the key that
picks the item while the menu is open. `"Save &As..."` is chosen with A. The three dots are an
old convention of graphical programs: they mean "this command will ask you something before it
acts".

In TinyRetroPad the menus are 190 lines of assembly, one call to Windows for each item. Here the
items are data, and one small loop turns any table into a menu:

<!-- part menus.oro -->
```oro
// MF_STRING, MF_SEPARATOR (winuser.h)
mf_string = 0
mf_separator = 2048
```

<!-- part menus.oro -->
```oro
// a menu's entries appended to it
fn fill(m ∈ windef.HMENU, items ∈ Array((Int, String))) (Bool) {
    loop i = 0 {
        i >= len(items) -> true
        else -> {
            (id, text) = items[i]
            ignore(winuser.AppendMenuA(m, if id == 0 { mf_separator } else { mf_string }, id, text))
            again(i + 1)
        }
    }
}
```

`AppendMenuA` adds one item to the end of a menu. Its second argument says what kind: a string,
or a separator. `(id, text) = items[i]` takes the pair apart. The loop is proven to end, and
`items[i]` is proven to be inside the table, both from the loop's own first line.

<!-- part menus.oro -->
```oro
// CreateNotepadMenus: the window's menu bar.
pub fn create(w ∈ windef.HWND) (Bool) {
    expect 'some(bar) = winuser.CreateMenu() else "no menu"
    expect 'some(file) = winuser.CreatePopupMenu() else "no menu"
    ignore(fill(file, file_menu))
    ignore(winuser.AppendPopupA(bar, file, "&File"))
    expect 'some(edit) = winuser.CreatePopupMenu() else "no menu"
    ignore(fill(edit, edit_menu))
    ignore(winuser.AppendPopupA(bar, edit, "&Edit"))
    expect 'some(format) = winuser.CreatePopupMenu() else "no menu"
    ignore(fill(format, format_menu))
    ignore(winuser.AppendPopupA(bar, format, "F&ormat"))
    expect 'some(view) = winuser.CreatePopupMenu() else "no menu"
    ignore(fill(view, view_menu))
    ignore(winuser.AppendPopupA(bar, view, "&View"))
    expect 'some(help) = winuser.CreatePopupMenu() else "no menu"
    ignore(fill(help, help_menu))
    ignore(winuser.AppendPopupA(bar, help, "&Help"))
    winuser.SetMenu(w, 'some(bar)) != 0
}
```

A menu bar is a menu whose items are menus. `CreateMenu` makes the bar and `CreatePopupMenu`
makes each drop-down. `AppendPopupA` hangs a drop-down on the bar under a title, and `SetMenu`
gives the finished bar to the window. Lesson 3's `create` called this function.

Windows can fail to make a menu, when it has no room left for one, and says so with an empty
handle. So each call answers an `Option`, and a menu is had only by saying what happens when there
is none. `expect` says it in one line: take what is inside `'some`, or else end the program with
these words.

## 4.3 The right-click menu

<!-- part menus.oro -->
```oro
// ShowContextMenu: the editing commands at the cursor, the chosen one sent to w as a command.
pub fn show_context(w ∈ windef.HWND) (Bool) {
    expect 'some(m) = winuser.CreatePopupMenu() else "no menu"
    ignore(fill(m, context_menu))
    at = winuser.GetMessagePos()
    r = winuser.TrackPopupMenu(m, 0, at & 65535, at >> 16, 0, w, 'none)
    ignore(winuser.DestroyMenu(m))
    r != 0
}
```

The menu that appears under the mouse is the same kind of object, built by the same `fill`,
shown a different way. `GetMessagePos` answers where the mouse was when the current message was
sent, x in the low 16 bits and y in the next, the packing of lesson 2 once more.
`TrackPopupMenu` shows the menu there and does not return until the user has chosen or clicked
away. Whatever was chosen arrives at window `w` as an ordinary command, so a right-click Paste
and an Edit › Paste are the same thing to the program. Then the menu is destroyed, because
unlike a window's menu bar, nothing else will do it.

## 4.4 A key that means a command

Lesson 1's loop asked, for every key going down, whether it is a shortcut:

<!-- part window.oro -->
```oro
// the command a key asks for, 0 none: F3, F5, and the letters under Control, S under Shift too
pub fn accelerator(key ∈ 0..2^64-1, control ∈ Bool, shift ∈ Bool) (0..65535) {
    case {
        key == 114 -> menus.cmd_find_next
        key == 116 -> menus.cmd_time
        !control -> 0
        key == 78 -> menus.cmd_new
        key == 79 -> menus.cmd_open
        key == 83 -> if shift { menus.cmd_save_as } else { menus.cmd_save }
        key == 80 -> menus.cmd_print
        key == 70 -> menus.cmd_find
        key == 72 -> menus.cmd_replace
        key == 71 -> menus.cmd_goto
        else -> 0
    }
}
```

A table again, read from the top. 114 and 116 are the keys F3 and F5, which need no Control.
Below the third arm, Control is known to be held, and the numbers are letters: 78 is N, 79 is O,
83 is S, 80 is P, 70 is F, 72 is H, 71 is G. (Windows numbers a letter's key by the capital
letter's character code.) The answer is the command's number, or 0 for a key that is only a key.

Windows calls such a key an *accelerator* and has a file format for tables of them, loaded from
a program's resources. TinyRetroPad has no resources, to stay small, and writes the table as a
chain of compare-and-jump. This is the same chain, and the compiler checks one thing about it
that an assembler cannot: the result is declared `0..65535`, and every arm's answer is in it.

F5 for Time/Date is Notepad's own shortcut.

## 4.5 One command

When a command arrives, `step` calls this, with the edit control and the number:

<!-- part window.oro -->
```oro
// a command, whoever sent it: a menu, a key, the system menu
pub fn command(s ∈ State inout, fr ∈ commdlg.FINDREPLACEA inout, h ∈ windef.HWND, e ∈ richedit.RICHEDIT, id ∈ 0..65535) () {
    case {
        id == menus.cmd_new -> if left(s, h, e) { s.path := document.new_file(h, richedit.window(e)); s.dirty := false }
        id == menus.cmd_open -> {
            if left(s, h, e) {
                case dialogs.pick_open('some(h)) {
                    'some(p) -> if len(p) == dialogs.cap { load(s, h, e, find.ended(p)) }
                    'none -> ()
                }
            }
        }
        id == menus.cmd_save -> save(s, h, e)
        id == menus.cmd_save_as -> save_as(s, h, e)
        id == menus.cmd_print -> {
            n = winuser.GetTextLength(richedit.window(e))
            ignore(printing.print_doc(h, e, if n < 0 || n > 2^30 { 0 } else { n }))
        }
        id == menus.cmd_page_setup -> ignore(page_setup(h))
        id == menus.cmd_exit -> if left(s, h, e) { ignore(winuser.DestroyWindow(h)) }
        id == menus.cmd_undo -> ignore(winuser.Undo(richedit.window(e)))
        id == menus.cmd_cut -> ignore(winuser.Cut(richedit.window(e)))
        id == menus.cmd_copy -> ignore(winuser.Copy(richedit.window(e)))
        id == menus.cmd_paste -> ignore(winuser.Paste(richedit.window(e)))
        id == menus.cmd_delete -> ignore(winuser.Clear(richedit.window(e)))
        id == menus.cmd_select_all -> {
            ignore(winuser.SetFocus('some(richedit.window(e))))
            ignore(richedit.SetSel(e, 0, -1))
        }
        id == menus.cmd_time -> {
            ignore(winuser.SetFocus('some(richedit.window(e))))
            ignore(document.insert_time_date(e))
        }
        id == menus.cmd_find -> {
            fr.hwndOwner := 'some(h)
            fr.Flags := fr_down
            s.find := commdlg.FindTextA(fr)
        }
        id == menus.cmd_find_next -> {
            w = fr.lpstrFindWhat
            if len(w) == find.cap { ignore(find.find_next(e, fr.Flags, w)) }
        }
        id == menus.cmd_replace -> {
            fr.hwndOwner := 'some(h)
            fr.Flags := fr_down
            s.find := commdlg.ReplaceTextA(fr)
        }
        id == menus.cmd_goto -> ignore(goto.ask(h, e))
        id == menus.cmd_wrap -> { s.wraps := document.toggle_wrap(e, s.wraps) }
        id == menus.cmd_font -> ignore(font.choose_font(h, e))
        id == menus.cmd_status -> {
            s.shown := !s.shown
            case s.bar { 'some(b) -> ignore(winuser.ShowWindow(b, if s.shown { 5 } else { 0 })); 'none -> () }
            relayout(h)
            caret_shown(s)
        }
        id == menus.cmd_about -> ignore(winuser.MessageBoxA('some(h), "TinyRetroPad - tiny notepad-style editor", "TinyRetroPad", 64))
        id == menus.cmd_help -> ignore(shellapi.ShellExecuteA('none, "open", "https://hamzamez.github.io/tinyretropad/", "", "", 1))
        else -> ()
    }
}
```

Twenty-three arms and an `else`. Read down them and notice how little most contain.

**The edit control does the editing.** Undo, Cut, Copy, Paste and Delete are each one line: send
the edit control the message that means that. The control keeps the text, the selection, the
clipboard traffic and the undo history. This is the great bargain of Windows programming, and
the reason a Notepad is a beginner's program and not a year's work: you do not write an editor,
you put a window around one.

**Select All and Time/Date** first give the edit control the *focus*, so that the keyboard goes
to it afterwards, and then act. `richedit.SetSel(e, 0, -1)` selects from the first character to
"the end", which the control spells −1.

**The commands that need a decision** call a function that a later lesson reads: New, Open,
Save, Save As and Exit (lesson 5), Print (lesson 10), Find and Replace (lesson 8), Go To
(lesson 9), Font (lesson 10).

**Exit** does not end the program. It asks whether the document may be left, and if so destroys
the window. Destroying the window sends `wm_destroy`, which posts the quit message, which stops
the loop (lesson 2). Closing the window with its X button takes the same path from the second
step on.

**The status bar** is switched by flipping `s.shown`, showing or hiding the bar's window (5 and
0 are Windows' numbers for *show* and *hide*), and then redoing the layout, since the edit
control must grow or shrink by 20 pixels (lesson 3).

**About** shows a message box, the smallest dialog Windows has: a text, a title, and an icon
chosen by the number 64, the blue *i*.

**View Help** asks the Windows shell to open a web address, as if the user had clicked a link.
The address is this tutorial's. (TinyRetroPad's own opens its author's page.)

Three commands are worth reading in full.

### Page Setup

<!-- part window.oro -->
```oro
// PageSetup: the common dialog.
fn page_setup(h ∈ windef.HWND) (Bool) {
    zero = record { left : 0, top : 0, right : 0, bottom : 0 }
    var ps := record { hwndOwner : 'some(h), hDevMode : 'none, hDevNames : 'none, Flags : 0, ptPaperSize : record { x : 0, y : 0 },
        rtMinMargin : zero, rtMargin : zero }
    commdlg.PageSetupDlgA(ps) != 0
}
```

Windows has a ready-made dialog for paper size and margins. The program fills a struct with
zeros, says which window owns the dialog, and calls it. The record is a `var` because the dialog
writes the user's choices back into it. This editor does not use them afterwards: TinyRetroPad
shows the dialog and discards the answer, and the translation does the same.

### Time/Date

<!-- part document.oro -->
```oro
// LOCALE_USER_DEFAULT and DATE_SHORTDATE (winnls.h)
user_locale = 1024
short_date = 1
```

<!-- part document.oro -->
```oro
// InsertTimeDate: the date and the time, as the user writes them, in the selection's place. Each is 32 bytes, its last a 0 whatever
// Windows wrote.
pub fn insert_time_date(edit ∈ richedit.RICHEDIT) (Bool) {
    (now, g) = sysinfoapi.GetLocalTime()
    ignore(g)
    date = {
        var b := array { 0 : _ ∈ 0..31 }
        ignore(datetimeapi.GetDateDefaultA(user_locale, short_date, now, b))
        b[31] := 0
        b
    }
    time = {
        var b := array { 0 : _ ∈ 0..31 }
        ignore(datetimeapi.GetTimeDefaultA(user_locale, 0, now, b))
        b[31] := 0
        b
    }
    ignore(richedit.ReplaceSel(edit, 1, date))
    ignore(richedit.ReplaceSel(edit, 1, " "))
    ignore(richedit.ReplaceSel(edit, 1, time))
    true
}
```

`GetLocalTime` answers the clock as a struct. `GetDateDefaultA` and `GetTimeDefaultA` turn it
into text *the way this user writes dates and times*, which is the point of asking Windows:
"12/21/2026" in one country is "21.12.2026" in another. Each writes into a 32-byte buffer. Then
three calls to `ReplaceSel` put the date, a space and the time where the selection was.

Look at `b[31] := 0` in both blocks. Windows promises to end the text with a 0 byte when it
fits. The program does not rely on the promise: it writes the 0 itself, in the last place, so
that the buffer is a C string *whatever* Windows wrote. That one store is what lets the compiler
accept the buffer where a C string is required. You will see this move again.

### Word wrap

<!-- part document.oro -->
```oro
// ToggleWrap: whether lines wrap at the window's width now.
pub fn toggle_wrap(edit ∈ richedit.RICHEDIT, wraps ∈ Bool) (Bool) {
    ignore(richedit.SetTargetWidth(edit, if wraps { 1 } else { 0 }))
    !wraps
}
```

A Rich Edit control wraps its lines to a *target width*. Told 0, it wraps at the window's edge;
told 1, it does not wrap at all. (The odd pair of numbers is how this message has always been
used for the purpose.) The function sets the other mode and answers the new state, and the
caller stores it:
`s.wraps := document.toggle_wrap(e, s.wraps)`.

## 4.6 Where commands come in

Three arms of lesson 2's `step` lead here.

<!-- part window.oro -->
```oro
        m == wm_command -> {
            if (w >> 16) % 65536 == en_change {
                if !s.dirty { s.dirty := true; ignore(title.apply_title(h, path_of(s.path))) }
            } else {
                case s.edit { 'some(e) -> command(s, fr, h, e, w % 65536); 'none -> () }
            }
            0
        }
```

`WM_COMMAND` is used for two things, which is a wart of the interface. A menu or shortcut sends
it with the command's number in the low half of `w` and 0 in the high half. A *control* sends it
too, to tell its parent something, with a notification code in the high half. So the arm looks
at the high half first. `en_change` is the edit control saying "my text changed", which is how
the program learns that the document is dirty (lesson 5). Anything else is a command.

`command` needs the edit control, and the `case` is where the program says what a command does
when there is none yet: nothing.

The corner menu's Save arrives as a different message, `wm_syscommand`, because it came from the
system menu. `step` catches that one number and saves; every other system command (Move, Size,
Close) falls through to `DefWindowProcA`.

And lesson 1's loop sends a shortcut's command with `winuser.Command(h, id)`, which is
`WM_COMMAND` with `id` in `w`.

---

## What to remember

- **A command is a number**, and a menu item, a shortcut and a right-click all send the same
  one.
- **A menu is a table of numbers and texts**, and one loop builds any menu from its table.
- **`&` marks a menu item's letter; `...` says it will ask first.**
- **A shortcut is a function from a key and two modifiers to a command.**
- **The edit control does the editing.** Most commands are one message to it.
- **`WM_COMMAND` carries commands and a control's news**, told apart by the high half of `w`.
- **Write the closing 0 yourself**, and a buffer Windows filled is a C string whatever it wrote.

---

Next: [lesson 5](05-document.md), the document.
