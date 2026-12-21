# 1. A program that waits

Most programs you have written start, do their work and stop. A program with a window is a
different shape. It starts, puts a window on the screen, and then *waits*. Nothing happens until
the user presses a key or picks a menu. Then a little happens, and it waits again, for hours.

Windows has worked this way since version 1.0 in 1985, and the reason is worth knowing. The first
Windows ran on machines with one processor, and it did not interrupt a running program to give
another its turn. Many programs shared one screen, one keyboard and one mouse. So Windows made a
rule: a program does
not *read* the keyboard. It asks Windows "is there anything for me?", and Windows answers with a
**message**: a key went down, the mouse moved, your window needs redrawing. Between messages the
program is asleep and other programs run. Forty years and many processors later the rule is
unchanged, and every Windows program still has, somewhere, the loop this lesson ends with.

This lesson reads one file, `trp.oro`, the program's `main`. It is 54 lines and does four
things: it says what *kind* of window it wants, creates one, opens the file named on the command
line, and waits for messages.

---

## 1.1 The modules it uses

<!-- part trp.oro -->
```oro
use windows/winuser
use windows/minwindef
use windows/commdlg
use windows/libloaderapi
use document
use dialogs
use find
use window
```

The first four are parts of Windows. C programmers know them as header files: `winuser.h` has
the functions for windows and messages, `minwindef.h` the basic types, `commdlg.h` the common
dialogs, and `libloaderapi.h` the function that loads a DLL. The compiler carries a description
of each, written by someone who read Microsoft's documentation for every function in it, and
`use windows/winuser` brings that description in under the name `winuser`.

The last four are the editor's own files, each a module named by its file: `document.oro`,
`dialogs.oro`, `find.oro` and `window.oro`. The lessons after this one read them.

## 1.2 A library to load

<!-- part trp.oro -->
```oro
export fn main() {
    ignore(case libloaderapi.LoadLibraryA("Msftedit.dll") { 'some(m) -> 1; 'none -> 0 })
```

`main` is where the program starts, and `export` is what makes it the entry point.

The editor's text area is not something this program draws. It is a ready-made **control** that
Windows supplies, called Rich Edit, and its code lives in a DLL named `Msftedit.dll` that is not
loaded until somebody asks. `LoadLibraryA` asks. It answers the library's handle, or nothing if
the library is missing, which is what `'some(m)` and `'none` are. The program does not need the
handle, only the loading, so both arms give a number that `ignore` throws away.

(Rich Edit first shipped with Windows 95, in a file called `riched32.dll`. The one loaded here
is its fourth generation, which arrived with Windows XP. Lesson 3 creates the control.)

### Why `ignore` is everywhere

That was the first `ignore`, and the editor has about eighty. The reason is Windows, not the
language. Nearly every Windows function answers something: a yes-or-no for "did it work", a
count, the setting that was there before. C lets a program drop an answer without a word, and
most C programs drop most of them. Nobody checks whether moving a window succeeded.

Here an answer is a value, and a value does not vanish where it matters. The two sides of a
choice, for one, must give the same kind of thing:

<!-- file docs/code/no-ignore.oro -->
```oro
use windows/winuser
use windows/windef

fn show(b ∈ windef.HWND, on ∈ Bool) () {
    if on { winuser.ShowWindow(b, 5) } else { () }
}

export fn main() {
    case winuser.CreateWindowExA(0, "STATIC", "", 2^31, 0, 0, 10, 10, 'none, 'none, 'none, 'none) {
        'some(w) -> show(w, winuser.GetKeyState(17) < 0)
        'none -> ()
    }
}
```

<!-- build windows docs/code/no-ignore.oro -->
```
oro: main, line 5: one arm of a choice gives the unit () and another a value: 1 = {()} is disjoint from every other set
```

`ShowWindow` answers a number, and the other side answers nothing, which is written `()`.
`ignore(e)` runs `e` and gives nothing, so `if on { ignore(winuser.ShowWindow(b, 5)) }` is
accepted. Where a call stands alone as a statement the compiler does not insist, and this
program writes `ignore` there too, as its habit.

So `ignore` says in the source what C leaves unsaid: *this call answered, and I chose not to
look*. It also makes those choices easy to find. Search the editor for `ignore(` and you have
the list of every place it does not check whether Windows did what it was asked.

## 1.3 What the program remembers

<!-- part trp.oro -->
```oro
    var s := record { edit : 'none, bar : 'none, find : 'none, find_msg : 0, path : array { 0 : _ ∈ 0..127 }, dirty : false,
        wraps : true, shown : false }
    var fr := record { hwndOwner : 'none, Flags : 1, lpstrFindWhat : alloc(array { 0 : _ ∈ 0..127 }),
        lpstrReplaceWith : alloc(array { 0 : _ ∈ 0..127 }) }
```

Two things that can be written again, both in `main`, both alive for as long as the program
runs. `s` is everything the editor remembers between one message and the next: its windows, the
file's name, whether the text has changed. Lesson 3 reads it field by field. `fr` belongs to the
Find dialog, and lesson 8 explains why it must live here and nowhere else.

For now, notice what is *not* in the file: a global variable. In C, a Windows program's state is
global, because the function Windows calls (§1.5) has a fixed list of parameters and no room for
yours. Here the state is two names in `main`, and only code that is handed one can change it.

<!-- part trp.oro -->
```oro
    s.find_msg := winuser.RegisterWindowMessageA("commdlg_FindReplace")
```

One field is filled in at once. The Find dialog talks to its owner by sending a message, and that
message has no fixed number: a program asks Windows for the number by name when it starts. Lesson
8 uses it.

## 1.4 A class, and a window of it

Windows does not let you create a window directly. First you describe a **class** of windows,
and then you create windows of that class. The class says what all its windows share, and the
most important thing they share is the function that answers their messages.

<!-- part trp.oro -->
```oro
    wc = record { style : 0, lpfnWndProc : fn(h, m, w, l) { window.step(s, fr, h, m, w, l) }, cbClsExtra : 0, cbWndExtra : 0,
        hInstance : 'none, hIcon : 'none, hCursor : 'none, hbrBackground : 'none, lpszClassName : "TinyRetroPad" }
    a = winuser.RegisterClassA(wc)
```

`wc` is a C struct, `WNDCLASSA`, written as a record. Most of its fields are left at nothing: no
special style, no icon, no cursor, no background brush. Two fields matter.

`lpszClassName` is the class's name, `"TinyRetroPad"`. The odd prefix is *Hungarian notation*, a
habit of Microsoft's programmers named for Charles Simonyi, who was born in Hungary: `lpsz` says
"long pointer to a string that ends in a zero". You will see these prefixes on every field
Windows defines. They were meant to help in a language that could not check such things.

`lpfnWndProc` is "long pointer to the window procedure function", and its value here is a
function written on the spot: `fn(h, m, w, l) { window.step(s, fr, h, m, w, l) }`. Windows will
call it with four values for every message, and it passes them on to `window.step` together
with the two things the program remembers. That small function is how the state gets from `main`
to the code that handles messages without a global variable.

`RegisterClassA` gives the class to Windows. (The `A` at the end of a function's name means its
strings are bytes, the older of Windows' two kinds of text. The editor uses the `A` functions
throughout.)

<!-- part trp.oro -->
```oro
    case winuser.CreateWindowExA(0, "TinyRetroPad", "", window.overlapped_visible, window.use_default, window.use_default, 800, 640, 'none, 'none,
        'none, 'none) {
        'some(h) -> {
            case s.edit { 'some(e) -> window.load(s, h, e, document.startup_file(window.command_line())); 'none -> () }
```

`CreateWindowExA` takes twelve arguments, and here they are in order:

| argument | here | meaning |
|---|---|---|
| extended style | `0` | none |
| class | `"TinyRetroPad"` | the class just registered |
| title | `""` | set later, from the file's name |
| style | `window.overlapped_visible` | an ordinary window with a title bar, borders and buttons, shown at once |
| x, y | `window.use_default` twice | let Windows choose where |
| width, height | `800, 640` | in pixels |
| parent | `'none` | this is a top-level window |
| menu | `'none` | added later |
| instance | `'none` | the program itself |
| parameter | `'none` | nothing extra |

Four arguments are `'none`. In C each would be `NULL`, a zero that the function's documentation
says is allowed there. The difference is that here the description of `CreateWindowExA` says
which arguments may be absent, and a `'none` anywhere else is refused.

The call answers `'some(h)`, a window, or `'none` if Windows could not make one. This is the
first of many places where a C program would test a result against zero, and could forget to. A
`case` cannot forget: it has an arm for each answer, and the last lines of the file are the other
one.

Inside the `'some(h)` arm the window exists. By now Windows has already called the window
procedure several times, and one of those calls created the edit control and stored it in
`s.edit` (lesson 3). So the first thing to do is put the startup file's text in it:
`document.startup_file` finds the file's name on the command line (lesson 7), and `window.load`
reads the file into the control (lessons 5 and 6).

## 1.5 The loop

<!-- part trp.oro -->
```oro
            loop running = true {
                !running -> ()
                else -> {
                    (msg, r) = winuser.GetMessageA('none, 0, 0)
                    if r > 0 {
                        theirs = case s.find { 'some(d) -> winuser.IsDialogMessageA(d, msg) != 0; 'none -> false }
                        if !theirs {
                            id = if msg.message == wm_keydown { window.accelerator(msg.wParam, down(17), down(16)) } else { 0 }
                            if id != 0 {
                                ignore(winuser.Command(h, id))
                            } else {
                                ignore(winuser.TranslateMessage(msg))
                                ignore(winuser.DispatchMessageA(msg))
                            }
                        }
                    }
                    again(r > 0)
                }
            }
```

This is the program's heart. Read it from the top.

`GetMessageA` is where the program waits. It does not return until Windows has a message, and it
answers two things: the message, a small struct, and a number `r` that is 0 only when the program
has been told to quit. While `r > 0` the loop goes round again.

`DispatchMessageA`, at the bottom, hands the message back to Windows, and Windows calls the
window procedure of the window it was meant for. That sounds roundabout: why does the program
not call its own function? Because the program has one loop and may have many windows, some of
them (dialogs, the edit control) with procedures it never wrote. Windows knows which is which.

Three things are done to a message before it is dispatched, all about the keyboard:

1. **The Find dialog gets first refusal.** If it is open (`s.find` is `'some(d)`),
   `IsDialogMessageA` asks whether this message is the dialog's own business: Tab moving between
   its fields, Enter pressing its button. If so, the dialog has dealt with it.
2. **A key going down may be a shortcut.** `wm_keydown` is the number of the message "a key
   went down". `window.accelerator` looks the key up, with `down(17)` and `down(16)` saying
   whether Control and Shift are held, and answers a command's number or 0. Lesson 4 reads it.
   A shortcut becomes a command sent straight to the window.
3. **Otherwise the key is turned into a character.** `TranslateMessage` notices a key-down
   that makes a letter and queues a second message carrying the letter, which is what the edit
   control wants.

Here are the two small things the loop uses:

<!-- part trp.oro -->
```oro
wm_keydown = 256

// GetKeyState's top bit: the key is down
fn down(k ∈ 0..255) (Bool) { winuser.GetKeyState(k) < 0 }
```

256 is `WM_KEYDOWN` in Windows' header files. Every message has a number, and C programs use
the names; this program defines the few it needs, each beside a comment naming it.
`GetKeyState` answers a 16-bit number whose top bit is set while the key is down, which makes
the number negative, and `down` says that in one line.

### The loop that is not proven

Lesson 0's build said *9 of 10 loop(s) proven terminating*. This is the tenth. The compiler
proves that a loop ends wherever it can, and for the other nine it can: each counts through a
buffer or a menu. This one ends when Windows says the user has closed the window, and no
compiler can prove a user will. It is the one loop in the program that is unproven because it is
not supposed to stop.

## 1.6 The end

<!-- part trp.oro -->
```oro
        'none -> ()
    }
}
```

This is the other answer of `CreateWindowExA`: no window, so there is nothing to do, and `main`
returns. Returning from `main` ends the program.

That is all of `trp.oro`. It never mentions a menu, a file or a key's meaning. Everything the
editor *does* happens inside `window.step`, the function Windows calls.

---

## What to remember

- **A Windows program asks for messages and answers them.** `GetMessageA` waits,
  `DispatchMessageA` sends the message on to the window's own function.
- **A window belongs to a class**, and the class names the function that answers its messages.
- **The program's memory is two `var`s in `main`**, passed to that function by a small function
  written in the class's record. There are no globals.
- **A call that can fail answers `'some` or `'none`**, and `case` has an arm for each.
- **An argument that may be absent is `'none`**, and only where the function's description
  allows it.
- **The message loop is the one loop that should not be proven to end.**

---

Next: [lesson 2](02-procedure.md), the function Windows calls.
