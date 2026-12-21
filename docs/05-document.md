# 5. The document

An editor's window shows text. Its *document* is a little more than that: the text, the name of
the file it came from, and whether it has changed since it was last saved. The text lives in the
edit control. The other two are the program's to keep, and nearly every bug a simple editor can
have is a bug in keeping them: work lost because nobody asked, a file saved under the wrong
name, a "changed" star that will not go away.

This lesson reads how the editor names its document, marks it, asks before losing it, and shows
its name in the title bar. It takes functions from `window.oro` and `document.oro`, and all of
`title.oro`.

---

## 5.1 A name is bytes with a zero in them

The document's name is `s.path` in the state, an `Array(0..255)`: a table of bytes. Windows
takes a file's name as a *C string*, which means the bytes up to the first 0 byte. The 0 is not
part of the name. It is how Windows knows where the name ends, since a C function is given only
the address where the bytes start.

That convention is the oldest trap in C. A buffer with no 0 in it is not a string, and a
function handed one keeps reading, past the end of the buffer, into whatever memory comes next,
until it meets a 0 by chance. (The book tells the story of the
[1988 worm](https://hamzamez.github.io/Oroboros/10-text) that used a related mistake.)

So every function in the editor that takes a path says, in its header, what makes it safe to
hand to Windows:

```
where len(p) == dialogs.cap && (∃ i ∈ 0..len(p) - 1 : p[i] == 0)
```

Two claims. The path is exactly as long as the dialogs' buffer, 128 bytes. And **somewhere in it
there is a 0**: `∃ i ∈ … : p[i] == 0` reads "for some position i, the byte at i is 0". The
compiler checks both at every call. A caller that cannot show them is refused.
([The book's chapter on proofs](https://hamzamez.github.io/Oroboros/19-proofs) teaches `∃`.)

Windows' own functions ask the same. Here is a program that hands `CreateFileA` five bytes and
no 0:

<!-- file docs/code/no-zero.oro -->
```oro
use windows/fileapi
use windows/handleapi

export fn main() {
    name = array { 110, 111, 116, 101, 115 }      // n o t e s, and no 0 after them
    case fileapi.CreateFileA(name, 2^31, 1, 'none, 3, 128, 'none) {
        'some(h) -> ignore(handleapi.CloseHandle(h))
        'none -> ()
    }
}
```

<!-- build windows docs/code/no-zero.oro -->
```
oro: main: `windows/fileapi`.`CreateFileA#nul1`'s `where` is false at a call: `windows/fileapi`.`CreateFileA#nul1` requires ∃ i ∈ 0..len(p) - 1 : p(i) == 0, which does not hold
```

In C this compiles, and `CreateFileA` reads on past the fifth byte looking for the end of the
name.

Where does a proof of "there is a 0" come from? From writing one:

<!-- part find.oro -->
```oro
// the buffer, its last byte 0: a C string
pub fn ended(t ∈ Array(0..255)) (r ∈ Array(0..255)) where len(t) == cap ensure len(r) == cap && (∃ i ∈ 0..len(r) - 1 : r[i] == 0) {
    var b := array { t[k] : k ∈ 0..len(t) - 1 }
    b[cap - 1] := 0
    b
}
```

`ended` copies a 128-byte table into a buffer and stores a 0 in its last place. Its header
promises (`ensure`) what its callers need: the result is 128 bytes and holds a 0. The compiler
proves that promise once, here, from the store on the second line. After that, `find.ended(p)`
is a C string wherever it is used, and nobody has to think about it again.

<!-- part find.oro -->
```oro
pub cap = 128
```

The same number is `dialogs.cap`, the length of a path.

Three small functions in `window.oro` deal in paths:

<!-- part window.oro -->
```oro
// a path in the state's length, where it is one
pub fn fits(p ∈ Array(0..255)) (Bool) { len(p) == dialogs.cap }
```

<!-- part window.oro -->
```oro
// the document's path, a C string whatever it holds
fn path_of(p ∈ Array(0..255)) (r ∈ Array(0..255)) ensure len(r) == dialogs.cap && (∃ i ∈ 0..len(r) - 1 : r[i] == 0) {
    if len(p) == dialogs.cap { find.ended(p) } else { document.no_file() }
}
```

`path_of` turns whatever is in the state into a path that is certainly a C string of the right
length: the state's own bytes with a 0 at the end, or, if the state somehow holds a table of
another length, the empty path. The state's `path` field is declared only as "a table of bytes",
so this function is the one place where the program goes from *what the record can hold* to
*what Windows needs*. Everything downstream takes its result.

<!-- part document.oro -->
```oro
// a document that has no file: an empty path
pub fn no_file() (r ∈ Array(0..255)) ensure len(r) == dialogs.cap && (∃ i ∈ 0..len(r) - 1 : r[i] == 0) {
    var b := array { 0 : _ ∈ 0..dialogs.cap - 1 }
    b[dialogs.cap - 1] := 0
    b
}
```

A document with no file has the *empty* path: 128 zeros, so its first byte is 0. That is how the
program asks "has this been saved before?": `p[0] == 0` means no.

## 5.2 Naming the document

<!-- part window.oro -->
```oro
// the document the caption names
fn named(s ∈ State inout, h ∈ windef.HWND, p ∈ Array(0..255)) () where len(p) == dialogs.cap && (∃ i ∈ 0..len(p) - 1 : p[i] == 0) {
    s.path := p
    s.dirty := false
    ignore(title.apply_title(h, p))
}
```

One function changes the document's name, and it does three things together: stores the path,
clears the "changed" mark, and sets the window's title. They always go together, when a file is
opened and when one is saved, so they are one function and cannot drift apart.

## 5.3 Save, and Save As

<!-- part window.oro -->
```oro
// SaveFile at a path, the document then that file's and unmarked; a save that fails leaves it.
fn save_at(s ∈ State inout, h ∈ windef.HWND, e ∈ richedit.RICHEDIT, p ∈ Array(0..255)) ()
    where len(p) == dialogs.cap && (∃ i ∈ 0..len(p) - 1 : p[i] == 0)
{
    if document.save_file(richedit.window(e), p) { named(s, h, p) }
}
```

<!-- part window.oro -->
```oro
fn save_as(s ∈ State inout, h ∈ windef.HWND, e ∈ richedit.RICHEDIT) () {
    case dialogs.pick_save('some(h), path_of(s.path)) {
        'some(p) -> if len(p) == dialogs.cap { save_at(s, h, e, find.ended(p)) }
        'none -> ()
    }
}
```

<!-- part window.oro -->
```oro
fn save(s ∈ State inout, h ∈ windef.HWND, e ∈ richedit.RICHEDIT) () {
    p = path_of(s.path)
    if p[0] == 0 { save_as(s, h, e) } else { save_at(s, h, e, p) }
}
```

Read `save` first. If the document has no name, Save is Save As. Otherwise write it where it
lives.

`save_as` shows the dialog (lesson 6). `dialogs.pick_save` answers `'some(p)` with the path the
user chose, or `'none` if they pressed Cancel. The second arm, `'none -> ()`, is the *entire*
handling of Cancel: nothing happens and the document keeps the name it had.

That sounds too obvious to mention. TinyRetroPad keeps the document's name in one global buffer
that its dialogs write into, and its Open empties that buffer before showing the dialog, so
cancelling an Open leaves an untitled document where a named one was (lesson 6). Writing a
dialog as a function into *a path or nothing* makes that bug hard to write. There is no moment
at which the old name has been thrown away and the new one has not arrived.

`save_at` writes the file, and only **if that succeeded** renames the document and clears the
mark. A save that failed, on a full disk or in a read-only folder, leaves the document marked as
changed, so closing the window will still ask.

<!-- part window.oro -->
```oro
// the file a path names, in the window
pub fn load(s ∈ State inout, h ∈ windef.HWND, e ∈ richedit.RICHEDIT, p ∈ Array(0..255)) ()
    where len(p) == dialogs.cap && (∃ i ∈ 0..len(p) - 1 : p[i] == 0)
{
    ignore(file.load_file(richedit.window(e), p))
    named(s, h, p)
}
```

Opening is the same shape: read the file into the control (lesson 6), then name the document.

## 5.4 Knowing that the text changed

The program does not watch the keyboard to learn that the text changed. The edit control tells
it. Lesson 3 asked the control to report changes, and lesson 4 showed where the report arrives:

<!-- part window.oro -->
```oro
            if (w >> 16) % 65536 == en_change {
                if !s.dirty { s.dirty := true; ignore(title.apply_title(h, path_of(s.path))) }
```

The first change after a save sets the mark and redraws the title. Later changes do nothing,
because the mark is already set.

## 5.5 Asking before losing work

New, Open and Exit would each throw the current text away. Before any of them, the program asks
whether it may:

<!-- part window.oro -->
```oro
// whether the document may be left: saved, or let go
fn left(s ∈ State inout, h ∈ windef.HWND, e ∈ richedit.RICHEDIT) (Bool) {
    case document.maybe_save(h, richedit.window(e), path_of(s.path), s.dirty) { 'some(p) -> len(p) >= 0; 'none -> false }
}
```

`left` answers true if the user saved or chose to discard, false if they cancelled. `command`
(lesson 4) puts every destructive command behind `if left(s, h, e) { … }`.

The question itself is in `document.oro`:

<!-- part document.oro -->
```oro
use windows/fileapi
use windows/handleapi
use windows/winuser
use windows/windef
use windows/sysinfoapi
use windows/datetimeapi
use windows/richedit
use dialogs
use title
```

<!-- part document.oro -->
```oro
// MB_YESNOCANCEL | MB_ICONQUESTION
yes_no_cancel = 35
```

<!-- part document.oro -->
```oro
// MaybeSaveChanges: the question, where there is something to save.
pub fn maybe_save(owner ∈ windef.HWND, edit ∈ windef.HWND, path ∈ Array(0..255), dirty ∈ Bool) (Option(Array(0..255)))
    where len(path) == dialogs.cap && (∃ i ∈ 0..len(path) - 1 : path[i] == 0)
{
    if dirty {
        answered(owner, edit, path, winuser.MessageBoxA('some(owner), "Save changes?", "Notepad", yes_no_cancel))
    } else { 'some(path) }
}
```

If nothing changed, there is nothing to ask: the answer is "go on, with the path you have". If
something did, `MessageBoxA` shows the three-button box every Windows user knows, and answers a
number saying which button was pressed.

<!-- part document.oro -->
```oro
// MaybeSaveChanges after its question: the path the caller goes on with, or 'none to stay. A document of no file is asked for one.
pub fn answered(owner ∈ windef.HWND, edit ∈ windef.HWND, path ∈ Array(0..255), answer ∈ Int) (Option(Array(0..255)))
    where len(path) == dialogs.cap && (∃ i ∈ 0..len(path) - 1 : path[i] == 0)
{
    case answer {
        2 -> 'none       // IDCANCEL (winuser.h)
        7 -> 'some(path) // IDNO
        _ -> {
            case (if path[0] != 0 { 'some(path) } else { dialogs.pick_save('some(owner), path) }) {
                'some(p) -> if save_file(edit, p) { 'some(p) } else { 'none }
                'none -> 'none
            }
        }
    }
}
```

Three answers, three arms. Cancel is `'none`: stay where you are. No is `'some(path)`: go on,
and do not save. Anything else is Yes, and Yes has a decision inside it. A document with a name
is saved there. One without a name needs one, so the Save As dialog is shown, and the user may
cancel *that*, which is `'none` again. Finally the save itself may fail, and that is `'none`
too.

The function is split in two on purpose. `maybe_save` shows a box, which needs a person.
`answered` takes the button's number as an argument, so it can be tested by a program that
passes 2, 6 and 7 and looks at what comes back.

Here is the fault the translation found in this routine. TinyRetroPad's version saves and then
*goes on regardless*: if the save fails, the text is dropped. The shape of this function made
the question unavoidable. Its result is "a path, or nothing", so the failing save had to be one
of them, and "go on" would have had to be written on purpose.

<!-- part document.oro -->
```oro
// NewFile: the control emptied, the caption "Untitled", and the empty document's path.
pub fn new_file(owner ∈ windef.HWND, edit ∈ windef.HWND) (Array(0..255)) {
    ignore(winuser.SetWindowTextA(edit, ""))
    p = no_file()
    ignore(title.apply_title(owner, p))
    p
}
```

File › New, once `left` has agreed: empty the control, title the window "Untitled", and answer
the empty path, which `command` stores.

## 5.6 The title bar

Notepad's title is the file's name without its folders, then " - Notepad", or "Untitled -
Notepad" for a new document. All of `title.oro` is this one job.

<!-- part title.oro -->
```oro
use windows/winuser
use windows/windef
```

<!-- part title.oro -->
```oro
// "\" and the two texts
separator = 92
untitled = array { 85, 110, 116, 105, 116, 108, 101, 100 }
notepad = array { 32, 45, 32, 78, 111, 116, 101, 112, 97, 100 }
```

92 is the backslash. The two tables are the bytes of "Untitled" and " - Notepad": 85 is U, 110
is n, and so on. They are written as numbers because the title is being built as bytes, in a
buffer, for Windows.

<!-- part title.oro -->
```oro
// where the last segment starts, and where the string ends
fn last_segment(path ∈ Array(0..255)) (s ∈ Int, e ∈ Int) ensure 0 <= s && s <= e && e <= len(path) {
    loop i = 0, s = 0 invariant 0 <= s && s <= i && i <= len(path) {
        i >= len(path) -> (s, i)
        path[i] == 0 -> (s, i)
        path[i] == separator -> again(i + 1, i + 1)
        else -> again(i + 1, s)
    }
}
```

One pass over the path. `i` is the byte being read, and `s` is where the last part of the name
starts: it moves to just past every backslash. The loop stops at the 0 that ends the string, or
at the end of the table if there is none. For `C:\notes\todo.txt` it answers the positions of
`todo.txt`.

The line `invariant 0 <= s && s <= i && i <= len(path)` is the loop telling the compiler what
stays true on every round. From it, the function's promise follows: `0 <= s && s <= e && e <=
len(path)`. That promise is what lets the next function copy `path[s]` to `path[e - 1]` without
a single bounds check at run time.
([The book's chapter on claims](https://hamzamez.github.io/Oroboros/18-claims) is about
invariants.)

Notice the second stopping condition, `i >= len(path)`. TinyRetroPad's routine has only the
first: it reads until it finds a 0. Given a buffer with no 0, it reads past the end. This one
cannot.

<!-- part title.oro -->
```oro
// BuildTitle: the last segment's name, then " - Notepad", a C string.
pub fn title(path ∈ Array(0..255)) (r ∈ Array(0..255)) where len(path) <= 65536 ensure ∃ i ∈ 0..len(r) - 1 : r[i] == 0 {
    (s, e) = last_segment(path)
    var b := array { 0 : k ∈ 0..len(path) + 18 }
    var n := 0
    if e == 0 {
        loop i = 0 { i >= 8 -> (); else -> { b[i] := untitled[i]; again(i + 1) } }
        n := 8
    } else {
        loop i = s { i >= e -> (); else -> { b[i - s] := path[i]; again(i + 1) } }
        n := e - s
    }
    loop i = 0 { i >= 10 -> (); else -> { b[n + i] := notepad[i]; again(i + 1) } }
    b[n + 10] := 0
    b
}
```

The buffer is made 19 bytes longer than the path, which is room for the longest name the path
could hold, the ten bytes of " - Notepad" and the closing 0. Then either "Untitled" or the
file's name is copied in, the suffix after it, and a 0 last. The function's promise is that the
result holds a 0, and it is proven by that last store.

TinyRetroPad builds its title in a fixed buffer of 160 bytes. That is enough for its 128-byte
paths, and nothing but arithmetic done in the author's head says so. Here the buffer's length is
computed from the path's, and every store into it is proven to be inside.

<!-- part title.oro -->
```oro
// ApplyTitle: the window's caption.
pub fn apply_title(w ∈ windef.HWND, path ∈ Array(0..255)) (Bool) where len(path) <= 65536 {
    winuser.SetWindowTextA(w, title(path)) != 0
}
```

`SetWindowTextA` sets a window's text. For a top-level window that is its title bar, for a
status bar it is what the bar shows, and for an edit control it is the whole document. One
function, three meanings, which is very Windows.

---

## What to remember

- **A file's name is bytes with a 0 in them.** Every function that takes one says so in its
  header, and every function that makes one proves it.
- **Store the closing 0 yourself**, and the proof is one line long.
- **The name, the mark and the title change together**, in one function.
- **A dialog's Cancel is the arm that does nothing.** A function into "a path or nothing" has
  no moment when the old name is gone and the new one has not come.
- **A save that fails leaves the document marked.**
- **The edit control reports that the text changed.** The program does not watch keys.
- **Ask before New, Open and Exit**, and treat a cancelled or failed save as "stay".
- **A loop's invariant is what lets the copies after it go unchecked.**

---

Next: [lesson 6](06-files.md), files, and the dialogs that pick them.
