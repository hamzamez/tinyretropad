# 6. Files, and the dialogs that pick them

Opening a file in a Windows program is two separate jobs that feel like one. First the user must
say *which* file, and Windows supplies the dialog for that, the same one in every program.
Second the program must read the file's bytes, and Windows supplies functions for that too, the
same ones a program with no window would use.

This lesson reads both: all of `dialogs.oro` and `file.oro`, the saving function from
`document.oro`, and a small program in `pieces/` that does the reading and writing by itself.

---

## 6.1 The common dialogs

In the early versions of Windows, every program drew its own "Open" box, and no two were alike.
With Windows 3.1 Microsoft shipped a library of ready-made ones, `COMMDLG.DLL`: Open, Save As,
Find, Replace, Font, Print. A program fills in a struct, calls one function, and gets back the
user's answer. Users got dialogs that looked the same everywhere, and programmers got rid of the
most tedious code they had. The library is still there, as `comdlg32.dll`, and this editor uses
seven of its dialogs. (Since Windows Vista there is a newer, more elaborate interface for Open and
Save. The old one still works, and is far simpler to call.)

<!-- part dialogs.oro -->
```oro
use windows/commdlg
use windows/windef
```

<!-- part dialogs.oro -->
```oro
// MAX_CMD_PATH, the buffer's length
pub cap = 128
```

A path is 128 bytes in this program, TinyRetroPad's choice. Windows allows 260.

<!-- part dialogs.oro -->
```oro
// OFN_FILEMUSTEXIST | OFN_PATHMUSTEXIST | OFN_HIDEREADONLY, and
// OFN_PATHMUSTEXIST | OFN_HIDEREADONLY | OFN_OVERWRITEPROMPT (commdlg.h)
pub open_flags = 6148
pub save_flags = 2054
```

Each dialog takes flags, bits added together as in lesson 3. For Open: the file must exist, its
folder must exist, and the "open as read-only" checkbox is hidden. For Save As: the folder must
exist, the checkbox is hidden, and if the file is already there the dialog asks "replace it?"
before answering. That last flag means the dialog does the asking, and the program need not.

<!-- part dialogs.oro -->
```oro
// TinyRetroPad's FileFilter, "All Files",0,"*.*",0,0: one pair (ADR 0163)
fn ofn(owner ∈ Option(windef.HWND), flags ∈ 0..2^32-1, file ∈ Array(0..255)) where len(file) == cap {
    record { hwndOwner : owner, lpstrFilter : array { ("All Files", "*.*") }, nFilterIndex : 0,
        lpstrFile : file, lpstrInitialDir : 'none, lpstrTitle : 'none, Flags : flags,
        nFileOffset : 0, nFileExtension : 0, lpstrDefExt : 'none, FlagsEx : 0 }
}
```

This builds the struct both dialogs take, `OPENFILENAMEA`, as a record. Three fields matter.

- `hwndOwner` is the window the dialog belongs to. While the dialog is open, its owner cannot be
  clicked. That is what makes a dialog *modal*.
- `lpstrFilter` is the list in the dialog's "Files of type" box: pairs of a description and a
  pattern. Here, one pair. In C this field is a single string with 0 bytes *inside* it,
  `"All Files\0*.*\0\0"`, a format so awkward that getting it wrong is a rite of passage. Here it
  is a table of pairs, and the compiler's Windows description lays the bytes out.
- `lpstrFile` is the buffer the chosen path is written into. It also holds the name the dialog
  starts with.

The function's `where` says the buffer is exactly 128 bytes. In C the struct has a separate
field for the buffer's length, which the programmer must fill in to match. Here the length is
the table's own, so the two cannot disagree.

<!-- part dialogs.oro -->
```oro
// The open dialog with the flags given, on a buffer of cap bytes: the path
// chosen, or 'none for a cancel or a failure (CommDlgExtendedError says which).
pub fn open_with(owner ∈ Option(windef.HWND), flags ∈ 0..2^32-1, file ∈ Array(0..255)) (Option(Array(0..255)))
    where len(file) == cap
{
    var o := ofn(owner, flags, file)
    r = commdlg.GetOpenFileNameA(o)
    if r != 0 { 'some(o.lpstrFile) } else { 'none }
}
```

<!-- part dialogs.oro -->
```oro
// The save dialog likewise, the buffer its initial name.
pub fn save_with(owner ∈ Option(windef.HWND), flags ∈ 0..2^32-1, file ∈ Array(0..255)) (Option(Array(0..255)))
    where len(file) == cap
{
    var o := ofn(owner, flags, file)
    r = commdlg.GetSaveFileNameA(o)
    if r != 0 { 'some(o.lpstrFile) } else { 'none }
}
```

The same three lines twice. The struct is a `var`, because the dialog writes into it. The call
returns when the user has answered: nonzero for OK, zero for Cancel or an error. On OK the
buffer holds the chosen path, and the function answers `'some` of it. Otherwise `'none`.

That turns Windows' pair of answers (a yes-or-no, and a buffer that means something only on yes)
into a single value that cannot be misread. A caller cannot look at the path after a Cancel,
because after a Cancel there is no path to look at.

<!-- part dialogs.oro -->
```oro
// PickOpenFile: an empty name, CmdFile[0] = 0, and TinyRetroPad's flags.
pub fn pick_open(owner ∈ Option(windef.HWND)) (Option(Array(0..255))) {
    open_with(owner, open_flags, alloc(array { 0 : k ∈ 0..cap - 1 }))
}
```

<!-- part dialogs.oro -->
```oro
// PickSaveFile: the current name as the dialog's initial one.
pub fn pick_save(owner ∈ Option(windef.HWND), current ∈ Array(0..255)) (Option(Array(0..255)))
    where len(current) == cap
{
    save_with(owner, save_flags, current)
}
```

Open starts from an empty name, a fresh buffer of zeros. Save As starts from the document's
current name, so the user can edit it.

Here is the first of the faults the translation found. TinyRetroPad keeps the document's name in
one global buffer, and its Open clears that buffer *before* showing the dialog. Press Cancel,
and the document you had has lost its name. Here Open writes into a buffer of its own, and the
document's name is replaced only by lesson 5's `named`, after a file has actually been read.

## 6.2 Handles

Before reading a file, a word about the thing Windows gives you to read it with.

When a program asks Windows for something that lasts, a window, an open file, a menu, a printer,
Windows keeps the real object to itself and gives the program a **handle**: a number that means
"that one". The program hands the number back whenever it wants something done.

In C all handles are nearly the same type, and many are exactly the same type. Nothing stops you
passing a menu's handle where a file's is wanted, and the usual result is a quiet failure
somewhere far from the mistake.

In this program each kind of handle is a set of its own: a window is a `windef.HWND`, a menu a
`windef.HMENU`, an open file a `winnt.HANDLE`, a printer's drawing surface a `windef.HDC`. A
function that wants one is refused another. And a call that can fail to produce a handle answers
an `Option`: C's `CreateFileA` returns the number −1 when it cannot open the file, a value the
programmer must remember to compare against, and here that answer is `'none`.
([The book's chapter on calling C](https://hamzamez.github.io/Oroboros/27-c) derives this from
the C declarations.)

## 6.3 Reading a file

<!-- part file.oro -->
```oro
use windows/fileapi
use windows/handleapi
use windows/winuser
use windows/windef
use llvm/os as los
```

<!-- part file.oro -->
```oro
// GENERIC_READ, FILE_SHARE_READ, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL (winnt.h, fileapi.h)
generic_read = 2^31
share_read = 1
open_existing = 3
attribute_normal = 128

// INVALID_FILE_SIZE, GetFileSize's failure
invalid_size = 4294967295
```

<!-- part file.oro -->
```oro
// LoadStartupFile: the file `path` names into the edit control's text; true
// where it was opened, read and set.
pub fn load_file(edit ∈ windef.HWND, path ∈ Array(0..255)) (Bool)
    where ∃ i ∈ 0..len(path) - 1 : path[i] == 0
{
    case fileapi.CreateFileA(path, generic_read, share_read, 'none, open_existing, attribute_normal, 'none) {
        'some(h) -> {
            (hi, size) = fileapi.GetFileSize(h)
            done = case {
                hi == 0 && size != invalid_size && size < los.max_len() -> {
                    text = {
                        var t := array { 0 : _ ∈ 0..size }
                        (got, ok) = fileapi.ReadFile(h, t[0:size])
                        ignore(ok)
                        t[got] := 0
                        t
                    }
                    winuser.SetWindowTextA(edit, text) != 0
                }
                else -> false
            }
            ignore(handleapi.CloseHandle(h))
            done
        }
        'none -> false
    }
}
```

Five calls to Windows, and the whole life of a file handle.

**Open.** `CreateFileA` is badly named: it opens files as well as creating them, and the fifth
argument says which. `open_existing` means "fail if it is not there". The second argument says
the program wants to read, the third that others may read it meanwhile. The call answers a
handle or nothing.

**Ask its size.** A file can be larger than 4 gigabytes, and `GetFileSize` dates from when
numbers were 32 bits, so it answers the size in two halves. This program loads a file only if
the high half is 0 (it is under 4 GB), the low half is not the special value that means "I could
not tell", and the size is below `los.max_len()`, the longest table this machine's memory can
hold. That last limit is different for the 32-bit and the 64-bit build, and the compiler's
description of each machine supplies it.

**Read.** The buffer is one byte longer than the file. `ReadFile` is lent the first `size` bytes
of it, `t[0:size]`, and answers how many it actually read. Then `t[got] := 0` puts a 0 right
after the bytes read. The buffer is now a C string.

Look at how much the compiler checked in those three lines. `t[0:size]` must be inside `t`: it
is, since `t` has `size + 1` bytes. `t[got] := 0` must be inside `t`: it is, because
`ReadFile`'s description promises it never reads more than the buffer it was lent, so `got` is
at most `size`. A C programmer writes the same three lines and holds the same argument in their
head. If the buffer were allocated with `size` bytes and not `size + 1`, the C program would
compile and write one byte past the end. This one would be refused.

**Show.** `SetWindowTextA` on the edit control replaces its whole text.

**Close.** `CloseHandle` gives the handle back, on every path through the function, whether or
not the read worked. A handle that is never closed is a leak: the file stays locked until the
program ends.

Two differences from TinyRetroPad are in the size test. The original ignores the high half of
the size, so a 5 GB file would be treated as a 1 GB one. And a file too large for the machine's
memory is refused here before any memory is asked for, where the original asks and lets the
request fail. Neither matters for a Notepad on an ordinary day, and both are the
kind of thing that is found only by a compiler that asks "how big can this number be?".

## 6.4 Writing a file

<!-- part document.oro -->
```oro
// GENERIC_WRITE, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL (winnt.h, fileapi.h), WM_GETTEXTLENGTH (winuser.h)
generic_write = 2^30
create_always = 2
attribute_normal = 128
wm_gettextlength = 14
```

<!-- part document.oro -->
```oro
// SaveFile: the edit control's text into the file `path` names; true where all of it was written.
pub fn save_file(edit ∈ windef.HWND, path ∈ Array(0..255)) (Bool) where ∃ i ∈ 0..len(path) - 1 : path[i] == 0 {
    n = winuser.GetTextLength(edit)
    if n < 0 || n > 2^30 { false } else {
        (text, r) = {
            var b := array { 0 : _ ∈ 0..n }
            r = winuser.GetWindowTextA(edit, b)
            (b, r)
        }
        case fileapi.CreateFileA(path, generic_write, 0, 'none, create_always, attribute_normal, 'none) {
            'some(h) -> {
                (put, ok) = fileapi.WriteFile(h, text[0:r])
                ignore(handleapi.CloseHandle(h))
                ok != 0 && put == r
            }
            'none -> false
        }
    }
}
```

Saving is the same handle's life with the data going the other way.

First the text must be fetched from the control. `GetTextLength` asks how long it is, and the
answer is tested: negative or over a gigabyte is refused, since a number from a control is a
number from code the program did not write. Then a buffer one byte longer is made, and
`GetWindowTextA` copies the text into it, answering the count it copied.

The buffer and the count are made together inside a small block, `{ var b := …; r = …; (b, r) }`.
When the block ends, `b` stops being writable and becomes an ordinary table. That is the
language's way of saying "this buffer is finished": after the block, nothing can change the text
that is about to be written.

`create_always` means "make the file, replacing any that is there". `WriteFile` is given
`text[0:r]`, exactly the bytes copied, and answers how many it wrote and whether it succeeded.
The handle is closed. The function's answer is true only if the write succeeded *and* every byte
went out: `ok != 0 && put == r`. A disk can fill up halfway through a write, and a save that
wrote half a file must not be reported as a save.

That answer is the one lesson 5's `save_at` waits for before it clears the "changed" mark.

## 6.5 The same thing, alone

Reading and writing files needs no window. `pieces/save.oro` is this lesson's code as a program
of its own, small enough to run and check: it puts a text in a hidden window, saves the window's
text to a file, reads the file back, prints what it read, and deletes the file.

<!-- part pieces/save.oro -->
```oro
use windows/winuser
use windows/windef
use windows/fileapi
use windows/handleapi
use windows/processenv
use win/print
```

<!-- part pieces/save.oro -->
```oro
fn bit(c ∈ Bool) { if c { 1 } else { 0 } }
```

<!-- part pieces/save.oro -->
```oro
// SAVE: the text into the file, CREATE_ALWAYS; the bytes written, or −1 where
// the file could not be created
fn save(path ∈ String, w ∈ windef.HWND) (Int) where nulfree(path) {
    (b, r) = {
        var t := array { 0 : _ ∈ 0..63 }
        n = winuser.GetWindowTextA(w, t)
        (t, n)
    }
    case fileapi.CreateFileA(path, 2^30, 0, 'none, 2, 128, 'none) { // GENERIC_WRITE, CREATE_ALWAYS
        'some(h) -> {
            (put, ok) = fileapi.WriteFile(h, b[0:r])
            ignore(ok)
            ignore(handleapi.CloseHandle(h))
            put
        }
        'none -> 0 - 1
    }
}
```

<!-- part pieces/save.oro -->
```oro
// LOAD: the file's first 64 bytes, OPEN_EXISTING; the count read, its bytes
// printed, or −1 where the file could not be opened
fn load(path ∈ String) (Int) where nulfree(path) {
    case fileapi.CreateFileA(path, 2^31, 1, 'none, 3, 128, 'none) { // GENERIC_READ, FILE_SHARE_READ, OPEN_EXISTING
        'some(h) -> {
            (b, got) = {
                var t := array { 0 : _ ∈ 0..63 }
                (g, ok) = fileapi.ReadFile(h, t)
                ignore(ok)
                (t, g)
            }
            ignore(handleapi.CloseHandle(h))
            ignore(print.print_int(got))
            expect 'some(out) = processenv.GetStdHandle(4294967285) else "no standard output"
            (put, ok) = fileapi.WriteFile(out, b[0:got])
            ignore(put)
            ignore(ok)
            got
        }
        'none -> 0 - 1
    }
}
```

<!-- part pieces/save.oro -->
```oro
export fn main() {
    case winuser.CreateWindowExA(0, "STATIC", "TinyRetroPad", 2^31, 0, 0, 10, 10, 'none, 'none, 'none, 'none) {
        'some(w) -> {
            ignore(print.print_int(save("trp-save.txt", w)))
            ignore(winuser.DestroyWindow(w))
            ignore(load("trp-save.txt"))
            ignore(print.print_str(""))
            ignore(print.print_int(bit(fileapi.DeleteFileA("trp-save.txt") != 0)))
        }
        'none -> ignore(print.print_str("no window"))
    }
}
```

The window is of class `"STATIC"` with style 2³¹, which is a pop-up window that is *not* visible:
it exists, it holds its text, and it never appears on the screen. `GetStdHandle(4294967285)` is
the console's output handle (the number is −11 written as an unsigned 32-bit value, which is how
Windows names it), and writing the file's bytes to it prints them. A program with a window and
no console may have no such handle, so the answer is an `Option`, and `expect` ends the program
with those words where there is none.

Run, it prints the bytes written, the bytes read, the text read back, and 1 for "the file was
deleted":

<!-- run windows pieces/save.oro -->
```
12
12
TinyRetroPad
1
```

"TinyRetroPad" is twelve letters. Twelve bytes went out and twelve came back.

---

## What to remember

- **Windows has ready-made dialogs for Open and Save As.** Fill in a record, call one function.
- **A dialog is a function into an answer or nothing.** After Cancel there is no path to misuse.
- **A handle is Windows' name for something it keeps.** Each kind is a set of its own, and a
  failed call answers `'none`.
- **A file's life is open, use, close**, and it is closed on every path.
- **Make the buffer one byte longer and store the 0 after what was read.** The compiler checks
  both the read and the store against the buffer's length.
- **Test a size before trusting it**, and report a save only when every byte was written.

---

Next: [lesson 7](07-commandline.md), the command line.
