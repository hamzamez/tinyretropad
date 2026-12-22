# 12. What the translation found

You have now read every line of the editor. This last lesson steps back and asks what was
learned by writing it this way: about the original program, about Windows, and about the
language.

None of what follows is a criticism of TinyRetroPad. Its purpose was to be small, it is
remarkably small, and it works. Its faults are the ordinary faults of any program written where
nothing checks the author's assumptions, which until recently meant every Windows program.

---

## 12.1 Where the original's answer was not the one its author would choose

Translating a program into a language that asks questions means answering them. Most of the
answers were "yes, that is fine". These were not.

| in TinyRetroPad | here | lesson |
|---|---|---|
| Cancelling Open clears the document's name, because the dialog writes into the one global buffer and it is emptied first | the dialog writes into a buffer of its own, and the document is renamed only after a file is read | 6 |
| A save does not clear the "changed" mark | a save that succeeds clears it, and one that fails does not | 5 |
| "Save changes?" answered Yes goes on even if the save fails, and the text is dropped | a failed or cancelled save means "stay" | 5 |
| A file name exactly as long as the path buffer is taken as it is | such a name is not opened | 5 |
| The title is built by reading the path until a 0 is found, wherever that is | the read stops at the end of the buffer | 5 |
| A file of 4 GB or more is read as if it were its size's low 32 bits | it is not opened | 6 |
| Replace All does not end when the replacement contains the text sought, for some texts | it stops at 10,000 replacements | 8 |
| Printing repeats a page forever if the control reports no progress | no progress means the document is finished | 10 |
| The text area is created without `ES_NOHIDESEL`, so by Windows' default a match found from the Find dialog is selected and not highlighted | the control is created with it | 8 |
| A search always goes down, whichever of *Up* and *Down* the Find dialog has chosen | the search follows the dialog | 8 |
| A search that has reached the last match stays there | the search goes round to the other end of the text | 8 |

Eleven places, in 2,686 lines written by a careful programmer. Look at what kind of thing they
are. Not one is a wrong calculation. Each is a case the author did not think of: the user
pressed Cancel, the disk was full, the buffer was exactly full, the other program answered
something odd.

That is what a compiler that proves things is for. It does not know what an editor should do.
It only refuses to continue until you have said what happens in every case, and most bugs live
in the cases nobody said anything about.

## 12.2 Where the language was not ready

The traffic went both ways. Twice, the program needed to say something the language could not
yet say, and the language was changed.

**An address that comes with a message.** The original learns of a right click and of a moved
caret by reading the struct that arrives with a notification (lesson 11). For a while this
translation could not. A program here has no addresses, and there was no way to say "this number
is an address, because Windows says so, for this message only". The first version learned the
same things from the messages' numbers alone, and was a little less exact about where a right
click counts. The missing sentence became part of the language: the fact that a window
procedure's header states, which only Windows can give. The program was then changed back to
read what the original reads.

**A control's own kind.** The same work found that a message meant for one kind of window could
be sent to any window. That is where `RICHEDIT` came from (lesson 3): a set of its own for
handles of that class, so that its messages can reach nothing else.

## 12.3 What Windows programming is, in one page

If you remember nothing else of the twelve lessons:

1. **A program asks for messages in a loop**, and hands each back to Windows (lesson 1).
2. **A window is a function** that Windows calls with a message number and two more numbers,
   whose meaning the number decides (lesson 2).
3. **Whatever the function does not answer goes to the default**, which is what makes a window
   behave like one (lesson 2).
4. **What the program remembers lives outside that function**, in one place (lesson 3).
5. **A window's parts are windows too**, made on creation and laid out on every resize
   (lesson 3).
6. **A command is a number** that menus, keys and code all send (lesson 4).
7. **Ready-made controls and dialogs do the hard work**: the text area edits, searches and
   prints its own text; the common dialogs pick files, fonts and printers (lessons 4, 6, 8, 10).
8. **A handle names something Windows keeps**, and must be given back (lesson 6).
9. **Text for Windows is bytes ending in a 0**, and a buffer's length is yours to keep track of
   (lessons 5 and 7).
10. **What a control or a device tells you is a number from outside** (lessons 9, 10, 11).

And of what this language adds to each: the two numbers are read only as their message allows;
the state is not global; a missing window is a case that must be written; a handle has a kind; a
buffer's length and its closing 0 are proven; and a number from outside is tested before
anything is promised about it.

## 12.4 What is not here

The editor is honest about being small, and so should its tutorial be.

**Left out of the translation.** TinyRetroPad has two optional features, line numbers in the
margin and a dark mode, that this program does not have. And where the original uses Windows'
16-bit-character functions in a few places, this uses the byte ones throughout, so a file's name
or a font's name outside the system's code page will not come through.

**Not built in the language yet**, and visible in this program:

- **A kind for every class of window.** The Rich Edit control has one. A status bar, a button
  and a list are still plain window handles.
- **Windows' text as a `String`.** The document passes from the control to a file and back as
  bytes, and is never text to this program.
- **A resource file**: an icon, a version, a table of shortcuts. The shortcuts are a function
  for that reason (lesson 4), and the window has the default icon.
- **Drawing.** The editor never paints anything itself. Every pixel is drawn by a control or by
  Windows' default, so this tutorial has taught no `WM_PAINT`, no pens and no brushes.
- **Any other windowing system.** The program is Windows' from its first line.

**Never run by the check.** The lessons' code is compared with the files and the editor is
built, for both kinds of Windows. A program that opens a window is not run automatically. The
two pieces that show no window are.

## 12.5 Where to go next

- **Change it.** Add a command: a number in `menus.oro`, an entry in a menu's table, an arm in
  `command`. The compiler will tell you everything else you forgot.
- **Build the 32-bit one**, `oro build -target=windows32 -o trpad32.exe trp.oro`, and notice
  that nothing in the source changed. The sizes that differ between the two machines are in the
  compiler's description of each, not in the program.
- **Read the language properly.** [The Oroboros book](https://hamzamez.github.io/Oroboros/)
  teaches it from the first line. The chapters this tutorial leaned on most are
  [State](https://hamzamez.github.io/Oroboros/15-state),
  [Claims](https://hamzamez.github.io/Oroboros/18-claims),
  [Proofs](https://hamzamez.github.io/Oroboros/19-proofs),
  [Memory](https://hamzamez.github.io/Oroboros/24-memory) and
  [Calling C](https://hamzamez.github.io/Oroboros/25-c). The book's chapter on
  [state machines](https://hamzamez.github.io/Oroboros/22-machines) is about exactly this
  program's shape, a state and a step, and what can be proven of every message it will ever
  receive.
- **Read the original.** [TinyRetroPad](https://github.com/plummersSoftwareLLC/TinyRetroPad) is
  one file of assembly, and each file here names the routines and line numbers it translates.
  Reading the two side by side is the best way to see what each line of a header is standing in
  for.

---

Notepad has been what a Windows programmer writes first for forty years. Now you have read
one whole.
