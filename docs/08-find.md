# 8. Find and Replace

The dialogs of lesson 6 take over. While Open is showing, the editor's window cannot be clicked,
and the call that showed it does not return until the user has answered. That kind of dialog is
called **modal**.

Find cannot work that way. You want to press *Find Next*, look at the match in the document,
fix something by hand, and press *Find Next* again, with the dialog open beside your text the
whole time. So Find is **modeless**: the call that shows it returns at once, the dialog stays,
and for as long as it is open it must have some way to tell the editor "the user pressed the
button".

That way is the most delicate arrangement in this program. It involves memory that Windows goes
on writing to after the call has returned, and a message whose number is not known until the
program runs. This lesson reads all of `find.oro` and the four places in `window.oro` and
`trp.oro` that connect it.

---

## 8.1 Memory that Windows keeps

To show the Find dialog, a program fills in a struct, `FINDREPLACEA`, and passes its address to
`FindTextA`. The struct holds, among other things, the address of a buffer for the text to
search for.

`FindTextA` returns immediately. But Windows has *kept the address of the struct*. From then
until the dialog is closed, every time the user presses a button, Windows writes what they typed
into the buffer, sets some bits in the struct's `Flags` field to say which button it was, and
sends the owner window a message that means "look at the struct".

Now think about where that struct must live. If it were an ordinary local variable of the
function that opened the dialog, it would be gone the moment that function returned, and Windows
would be writing into memory the program had already given up and reused for something else.
That bug is easy to write in C and miserable to find: the program works until the stack happens
to be laid out differently.

The compiler's description of `FindTextA` says what the function does with its argument:

<!-- lib targets/win32/commdlg.oro -->
```oro
    pub fn FindTextA(fr ∈ FINDREPLACEA inout) (r ∈ Option(windef.HWND)) where fr ↦ _ { host expr call FindTextA stdcall lib "comdlg32" niche NULL }
```

`inout`: the function writes the struct. `where fr ↦ _`: the call *takes* the struct. `fr ↦ _`
reads "`fr` holds something", and written after `where` it is what the caller hands over. Nothing
in the header hands it back, so Windows still holds the struct's address after the function
returns. And a program that passes a struct which will not live long enough is refused:

<!-- file docs/code/no-kept.oro -->
```oro
use windows/commdlg

fn ask() {
    var fr := record { hwndOwner : 'none, Flags : 1, lpstrFindWhat : alloc(array { 0 : k ∈ 0..127 }),
        lpstrReplaceWith : alloc(array { 0 : k ∈ 0..127 }) }
    ignore(commdlg.FindTextA(fr))
}

export fn main() { ask() }
```

<!-- build windows docs/code/no-kept.oro -->
```
oro: main, line 6: a host keeps the address of the struct it is given here, and the `var` is of a scope that runs more than once, or is not the entry point's: it takes a `var` of the entry point's own block, one for the whole run (ADR 0191)
```

The struct was a `var` of `ask`, which ends. It must be a `var` of `main` itself, which lasts as
long as the program. That is where the editor's is:

<!-- part trp.oro -->
```oro
    var fr := record { hwndOwner : 'none, Flags : 1, lpstrFindWhat : alloc(array { 0 : _ ∈ 0..127 }),
        lpstrReplaceWith : alloc(array { 0 : _ ∈ 0..127 }) }
```

Two buffers of 128 bytes inside it: one for the text to find, one for the text to replace it
with. `main` lends `fr` to `step` on every message, beside the state, which is why `step` and
`command` both have it as a parameter.

## 8.2 A message with no fixed number

How does the dialog say "look at the struct"? A library like this one cannot simply pick a
message number, since the program using it might already use that number for something else.
So Windows has a registry: ask for a message *by
name*, and every program that asks for the same name during one session gets the same number.

Lesson 1 did the asking, when the program started:

<!-- part trp.oro -->
```oro
    s.find_msg := winuser.RegisterWindowMessageA("commdlg_FindReplace")
```

The name `"commdlg_FindReplace"` is the one the dialog library uses. The number that comes back
is kept in the state, and `step` compares every message with it:

<!-- part window.oro -->
```oro
        m == s.find_msg && m != 0 -> {
            case s.edit { 'some(e) -> if find.on_message(fr, e) { s.find := 'none }; 'none -> () }
            0
        }
```

This arm is the second in `step`, before the ordinary messages, because its number is not a
constant the `case` could match on. (`m != 0` guards against the registration having failed,
which would leave `find_msg` at 0.)

## 8.3 Opening the dialogs

<!-- part window.oro -->
```oro
        id == menus.cmd_find -> {
            fr.hwndOwner := 'some(h)
            fr.Flags := fr_down
            s.find := commdlg.FindTextA(fr)
        }
```

<!-- part window.oro -->
```oro
        id == menus.cmd_replace -> {
            fr.hwndOwner := 'some(h)
            fr.Flags := fr_down
            s.find := commdlg.ReplaceTextA(fr)
        }
```

Set the dialog's owner, set its flags to "search downwards", and call. `FindTextA` answers the
dialog's own window, or nothing, and that goes into the state as `s.find`.

That stored window is what lesson 1's loop looks at. A modeless dialog's keyboard handling (Tab
between fields, Enter for the default button, Escape to close) is not automatic. The program's
message loop must offer every message to the dialog first, with `IsDialogMessageA`, and it does
so only while `s.find` is `'some`.

## 8.4 What the dialog asked

<!-- part find.oro -->
```oro
use windows/commdlg
use windows/richedit
use windows/windef
use windows/winuser
```

<!-- part find.oro -->
```oro
// FR_DOWN, FR_MATCHCASE, FR_REPLACE, FR_REPLACEALL, FR_DIALOGTERM (commdlg.h)
fr_down = 1
fr_matchcase = 4
fr_replace = 16
fr_replaceall = 32
fr_dialogterm = 64
```

Five bits of the `Flags` field. Two are the user's settings, direction and "match case", and
three say what just happened: *Replace* was pressed, *Replace All* was pressed, or the dialog is
closing.

<!-- part find.oro -->
```oro
// OnFindReplaceMsg: what the dialog asked, done; true where it closed.
pub fn on_message(fr ∈ commdlg.FINDREPLACEA inout, edit ∈ richedit.RICHEDIT) (Bool) {
    flags = fr.Flags
    if flags & fr_dialogterm != 0 { true } else {
        w = fr.lpstrFindWhat
        p = fr.lpstrReplaceWith
        case {
            len(w) != cap || len(p) != cap -> ()
            flags & fr_replaceall != 0 -> { n = replace_all(edit, flags, w, p); () }
            flags & fr_replace != 0 -> { f = replace_one(edit, flags, w, p); () }
            else -> { f = find_next(edit, flags, w); () }
        }
        false
    }
}
```

This is what the special message leads to. It reads the flags and does one of four things.

If the dialog is closing, it answers true, and `step` sets `s.find := 'none`. From that moment
the loop stops offering messages to a window that no longer exists. A handle kept after its
window is gone is one of the classic Windows bugs, and the `Option` is how this program says, in
one place, that it is gone.

Otherwise it fetches the two buffers and checks that each is 128 bytes long. That test looks
odd, since `main` made them 128 bytes. But `fr`'s type says only that the fields are tables of
bytes, and the search functions below demand exactly 128, so the function proves it with a test
and does nothing if it fails. It never fails. The compiler does not know that, and the program
does not ask it to take it on trust.

Then *Replace All*, *Replace* or plain *Find Next*, by which bit is set.

## 8.5 Finding

The edit control does the searching. The program's part is to say where to look, and what to do
when nothing is there. It is three small functions.

<!-- part find.oro -->
```oro
// one search of the control in the flags' direction, from one position toward another: the match's range, or 'none
fn seek(edit ∈ richedit.RICHEDIT, how ∈ 0..2^32-1, from ∈ -2^31..2^31-1, to ∈ -1..0, what ∈ Array(0..255)) (Option(richedit.CHARRANGE))
    where len(what) == cap
{
    // the text in UTF-16, its zero pair at its end, is the target's to make (richedit.find)
    (at, found) = richedit.find(edit, how, record { cpMin : from, cpMax : to }, ended(what))
    if at < 0 { 'none } else { 'some(found) }
}
```

One question to the control: *is this text between these two positions?* `richedit.find` answers
the position of the match, or a negative number for "not found", and the range the match covers.
`seek` turns that pair into one value, a range or nothing, which is the shape lesson 6 gave the
file dialogs and for the same reason: after "not found" there is no range to misuse.

`ended(what)` is lesson 5's function: the buffer with a 0 stored in its last byte. Windows
promises that the text it wrote into the buffer ends in a 0. The program does not pass the
buffer on until it has made that true itself.

<!-- part find.oro -->
```oro
// the next match in the flags' direction, selected and scrolled to; false where there is none. Down, it is sought from the selection's
// end to the text's end; up, from the selection's start back to the text's start (EM_FINDTEXTEX searches backward where FR_DOWN is not
// set, its range's start then at or after its end). Where `wraps` and nothing was found, it is sought once more from the far end of the
// text, the whole of it: the text's length is at or past its last position, which the control takes for its end.
fn search(edit ∈ richedit.RICHEDIT, flags ∈ 0..2^32-1, what ∈ Array(0..255), wraps ∈ Bool) (Bool) where len(what) == cap {
    (sel, g) = richedit.ExGetSel(edit)
    ignore(g)
    down = flags & fr_down != 0
    how = flags & (fr_matchcase + fr_down)
    to = if down { 0 - 1 } else { 0 }
    n = winuser.GetTextLength(richedit.window(edit))
    far = if down { 0 } else if n < 0 || n > 2^31 - 1 { 2^31 - 1 } else { n }
    first = seek(edit, how, if down { sel.cpMax } else { sel.cpMin }, to, what)
    match = case first {
        'some(m) -> 'some(m)
        'none -> if wraps { seek(edit, how, far, to, what) } else { 'none }
    }
    case match {
        'some(m) -> {
            ignore(richedit.ExSetSel(edit, m))
            ignore(richedit.ScrollCaret(edit))
            true
        }
        'none -> false
    }
}
```

Read it in four steps.

**Where is the selection?** `ExGetSel` answers a pair of positions, its start and its end.

**Which way?** The Find dialog has two buttons, *Up* and *Down*, and reports the choice as one
bit of the flags, `fr_down`. `how` keeps the two bits the control understands, "match case" and
"down", and drops the rest. Without the "down" bit a Rich Edit control searches backward, from
the range's first position toward its second, so an upward range is written with the larger
position first.

**From where?** Searching down, from the *end* of the selection to the end of the text, which
the control spells −1. Searching up, from the *start* of the selection back to position 0.
Starting at the far edge of the selection is what makes a second press move on: the current
match is the selection, and the search begins just past it, in the direction of travel.

**And if nothing is there?** Then, where `wraps` is true, the search is made once more from the
far end of the text: from position 0 when going down, from the text's end when going up. That is
*wrapping around*. The first search covered everything ahead of the selection, and the second
covers the whole text, so together they miss nothing, and if the text holds the word at all, it
is found. For the text's end the program asks the control how long its text is. That count can
be a little more than the last position, since it counts a line's end as two characters where
the control's positions count one, and the control takes any position past its end for its end.
The count is tested before it is used, as every number from a control is.

If there is a match, the function selects it and scrolls so that it is visible. Selecting is how
an editor *shows* a match: the highlighted text is the answer.

<!-- part find.oro -->
```oro
// DoFindNext: the next match in the dialog's direction, round the text's end to its other end where there is none before it.
pub fn find_next(edit ∈ richedit.RICHEDIT, flags ∈ 0..2^32-1, what ∈ Array(0..255)) (Bool) where len(what) == cap {
    search(edit, flags, what, true)
}
```

What the Find dialog, the menu and F3 all call: a search that wraps.

TinyRetroPad's routine does neither thing. It sets "down" itself, whatever the dialog says, and
searches once, from the selection's end to the end of the text. So in the original the *Up*
button does nothing, and a search that has reached the last match stays there. These are the
tenth and eleventh places the translation answers differently (lesson 12).

There is a catch, and it is easy to miss because the code above is right. An edit control hides
its selection whenever it does not have the keyboard. That is Windows' default, and a sensible
one: in a form with ten fields, only the one you are typing in should show a highlight. But
while you press *Find Next*, the keyboard belongs to the Find dialog. So the match is selected,
the text scrolls to it, and nothing is highlighted. The control is told otherwise by one bit of
its style, `ES_NOHIDESEL`, "do not hide the selection", which is the seventh style in lesson 3's
`edit_style`. TinyRetroPad's control is created without it.

Find Next on the menu, and F3, go to the same function without the dialog:

<!-- part window.oro -->
```oro
        id == menus.cmd_find_next -> {
            w = fr.lpstrFindWhat
            if len(w) == find.cap { ignore(find.find_next(e, fr.Flags, w)) }
        }
```

They search again for whatever is still in the buffer from the last time the dialog was used.
That is why the buffer lives in `main`: it outlasts the dialog.

## 8.6 Replacing

<!-- part find.oro -->
```oro
// DoReplaceOne: the selection replaced, undoable, and the next match found.
pub fn replace_one(edit ∈ richedit.RICHEDIT, flags ∈ 0..2^32-1, what ∈ Array(0..255), put ∈ Array(0..255)) (Bool)
    where len(what) == cap && len(put) == cap
{
    text = ended(put)
    ignore(richedit.ReplaceSel(edit, 1, text))
    find_next(edit, flags, what)
}
```

*Replace* acts on the current selection, which, if the user has just pressed *Find Next*, is the
match. `ReplaceSel` swaps the selected text for the new one. Its second argument, 1, says the
change can be undone with Ctrl+Z. Then it finds the next match, so the user can keep pressing
the same button.

<!-- part find.oro -->
```oro
// DoReplaceAll: every match from the top; how many.
pub fn replace_all(edit ∈ richedit.RICHEDIT, flags ∈ 0..2^32-1, what ∈ Array(0..255), put ∈ Array(0..255)) (0..10000)
    where len(what) == cap && len(put) == cap
{
    text = ended(put)
    down = (flags & fr_matchcase) + fr_down
    ignore(richedit.ExSetSel(edit, record { cpMin : 0, cpMax : 0 }))
    loop n = 0 {
        n >= 10000 -> n
        search(edit, down, what, false) -> {
            ignore(richedit.ReplaceSel(edit, 1, text))
            again(n + 1)
        }
        else -> n
    }
}
```

*Replace All* moves the caret to the very start, then finds and replaces until nothing is found,
counting as it goes. It searches downward whatever the dialog last said, which is what `down`
on its second line is for: the match-case bit kept, and the direction set. And it calls `search`
with `wraps` false. A Replace All that wrapped would come round to the top and meet its own
replacements: change `cat` to `cats`, and the second time round every `cats` holds a `cat`.

Look at the first arm: `n >= 10000 -> n`. The loop stops after ten thousand replacements, and
this is not a limit of convenience. Think about replacing `a` with `aa`. The search finds an
`a`, the replacement writes `aa`, and the caret is left... where? If the next search starts
anywhere before the second `a`, it finds an `a` again, forever. Whether that happens depends on
exactly where the control leaves the caret after a replacement, which is the control's business
and not written in this program.

TinyRetroPad's loop has no bound, and for some pairs of texts it does not end. The translation
could not prove that its own loop ends, because it does not know either. So it says what it
does know: it will stop at 10,000. The function's result is declared `0..10000`, and the
compiler proves the loop ends, by the count.

This is worth carrying away from the lesson. When a loop's ending depends on code you did not
write, give it a bound of your own. You lose nothing in the cases that would have ended anyway,
and you turn "hangs" into "stopped early".

---

## What to remember

- **A modeless dialog returns at once and stays open.** It tells its owner what the user did by
  sending a message.
- **Windows keeps the address of the struct you gave it.** The struct must live as long as the
  dialog can, which here means in `main`, and a shorter-lived one is refused.
- **A message shared between programs has no fixed number.** Register its name, keep the number,
  compare for it first.
- **Offer messages to an open modeless dialog** before dispatching them, and stop when it
  closes.
- **Forget a window's handle when the window is gone**, by making the handle optional.
- **The edit control searches; a match is shown by selecting it.**
- **Bound a loop whose ending depends on someone else's code.**

---

Next: [lesson 9](09-goto.md), Go To.
