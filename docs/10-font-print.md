# 10. Fonts and printing

Two commands remain that look large and are small: Format › Font and File › Print. Each is one
of Windows' common dialogs followed by a conversation with the edit control. And each turns on a
question of *units*, because a font's size and a page's size are measured in three different
ways by three different parts of Windows.

This lesson reads all of `font.oro` and `printing.oro`.

---

## 10.1 Points, tenths and twentieths

A font's size is measured in **points**, a printer's unit from long before computers. Windows
settled on 72 points to the inch.

- The Font dialog answers the size the user chose in *tenths of a point*: 120 for 12 point.
- The Rich Edit control wants a size in *twentieths of a point*, a unit called the **twip**.
  There are 1,440 twips to the inch.
- A printer measures in its own dots, and says how many it has to the inch.

Nothing in C's types tells these apart. They are all integers, and a program that passes tenths
where twentieths are wanted gets text exactly half the size it asked for, which at least is easy
to see. This lesson's code converts twice, and both conversions are a line you can point at.

## 10.2 Choosing a font

<!-- part font.oro -->
```oro
use windows/commdlg
use windows/richedit
use windows/wingdi
use windows/windef
```

<!-- part font.oro -->
```oro
// CF_SCREENFONTS | CF_EFFECTS (commdlg.h)
screen_effects = 257

// CFM_FACE | CFM_SIZE | CFM_BOLD | CFM_ITALIC, CFE_BOLD, CFE_ITALIC and SCF_ALL (richedit.h)
face_size_bold_italic = 2684354563
bold = 1
italic = 2
all_text = 4

// FW_BOLD (wingdi.h)
bold_weight = 700
```

The dialog is asked for fonts that can be shown on the screen, with the checkboxes for effects.
The second group of numbers is for the edit control: which fields of its format record the
program is setting (the face, the size, bold and italic), the two effect bits, and "apply to all
the text". 700 is the weight Windows calls bold, on a scale where ordinary text is 400.

<!-- part font.oro -->
```oro
// a LOGFONTA of nothing, what the dialog begins at
fn no_font() {
    record { lfHeight : 0, lfWidth : 0, lfEscapement : 0, lfOrientation : 0, lfWeight : 0, lfItalic : 0, lfUnderline : 0, lfStrikeOut : 0,
        lfCharSet : 0, lfOutPrecision : 0, lfClipPrecision : 0, lfQuality : 0, lfPitchAndFamily : 0,
        lfFaceName : alloc(array { 0 : _ ∈ 0..31 }) }
}
```

The dialog reads and writes a `LOGFONTA`, Windows' description of a font: thirteen numbers and
a face name of up to 32 bytes. This is an empty one, all zeros, for the dialog to start from.

<!-- part font.oro -->
```oro
// ChooseFontDlg: the font the user chose, given to the whole text; false where none was.
pub fn choose_font(owner ∈ windef.HWND, edit ∈ richedit.RICHEDIT) (Bool) {
    var cf := record { hwndOwner : 'some(owner), lpLogFont : no_font(), iPointSize : 0, Flags : screen_effects, rgbColors : 0, nFontType : 0 }
    r = commdlg.ChooseFontA(cf)
    if r != 0 { set_font(edit, cf.lpLogFont, cf.iPointSize) } else { false }
}
```

The familiar shape of lesson 6. A record that is a `var`, because the dialog writes into it. One
call that returns when the user has answered. On OK, the chosen font is in `cf.lpLogFont` and
its size in `cf.iPointSize`.

<!-- part font.oro -->
```oro
// the whole text in a font
pub fn set_font(edit ∈ richedit.RICHEDIT, lf ∈ wingdi.LOGFONTA, points ∈ Int) (Bool) where len(lf.lfFaceName) == 32 {
    if points < 0 || points > 2^30 - 1 { false } else {
        richedit.SetCharFormat(edit, all_text, format_of(lf, points)) != 0
    }
}
```

The size is tested before it is used, since it came from a dialog: negative or enormous means
"no font", and the text is left alone. Then one message to the control, `SetCharFormat`, with
the format record that the next function builds.

<!-- part font.oro -->
```oro
pub fn format_of(lf ∈ wingdi.LOGFONTA, points ∈ 0..2^30-1) where len(lf.lfFaceName) == 32 {
    heavy = if lf.lfWeight >= bold_weight { bold } else { 0 }
    slant = if lf.lfItalic != 0 { italic } else { 0 }
    record { dwMask : face_size_bold_italic, dwEffects : heavy + slant, yHeight : points * 2, yOffset : 0, crTextColor : 0,
        bCharSet : 0, bPitchAndFamily : 0, szFaceName : lf.lfFaceName }
}
```

Here is the first conversion. The dialog described the font one way, and the control wants it
another:

- **Weight becomes an effect.** A `LOGFONTA` says how heavy the font is as a number. The control
  has a single bit for bold. 700 or more is bold.
- **Italic becomes an effect.** Nonzero is italic.
- **Tenths become twentieths.** `yHeight : points * 2`.
- **The face name is passed across unchanged**, the same 32 bytes.

The function is pure arithmetic on records: no window, no dialog, no message. That is
deliberate. The dialog needs a person and the control needs a window, but the *conversion*
between them needs neither, so it can be tested by calling it with a made-up font and looking
at the record that comes back.

Its header has one `where`: the face name is exactly 32 bytes. The control's record has a field
of exactly that size, and the compiler will not let a table of another length be put there.

## 10.3 A printer is a place to draw

Windows draws on a screen and on paper with the same functions. What makes that possible is the
**device context**: a handle that stands for "a surface something can be drawn on", together
with the current pen, font and colours. A window has one. A printer has one. A program that
draws through a device context does not know, and need not care, which it has. This idea is as
old as Windows itself, and it is why any program that can show a document can print it.

<!-- part printing.oro -->
```oro
use windows/commdlg
use windows/richedit
use windows/wingdi
use windows/windef
```

<!-- part printing.oro -->
```oro
// HORZRES, VERTRES, LOGPIXELSX, LOGPIXELSY (wingdi.h)
horz_res = 8
vert_res = 10
log_pixels_x = 88
log_pixels_y = 90

// PD_RETURNDC | PD_NOPAGENUMS | PD_NOSELECTION (commdlg.h), and the window message that asks a text's length (winuser.h)
return_dc = 268
```

Four questions that can be asked of a device: its width and height in dots, and how many dots
it has to the inch each way. And the Print dialog's flags: give me a device context for the
printer chosen, and hide the page-range and "selection only" options, which this program does
not offer.

<!-- part printing.oro -->
```oro
// a length of the device's in twips, 1,440 to the inch; 0 where the device says nothing
fn twips(pixels ∈ Int, per_inch ∈ Int) (0..2^30-1) {
    if pixels <= 0 || per_inch <= 0 || pixels > 2^20 { 0 } else {
        t = pixels * 1440 / per_inch
        if t > 2^30 - 1 { 2^30 - 1 } else { t }
    }
}
```

The second conversion: the device's dots into twips. A page 4,800 dots wide on a printer with
600 dots to the inch is 8 inches, which is 11,520 twips: `pixels * 1440 / per_inch`.

Every line of this small function is a guard. Zero or negative inputs give 0, "the device said
nothing useful". A width over about a million dots is refused, so that the multiplication by
1,440 cannot overflow. The result is capped at 2³⁰ − 1. The function's header promises
`0..2^30-1`, and the compiler proves it from those guards, and proves that the multiplication
stays inside the machine's integers. A printer driver is somebody else's code, and this is the
program not trusting it.

<!-- part printing.oro -->
```oro
// the page of a device, in twips
pub fn page(dc ∈ windef.HDC) (w ∈ 0..2^30-1, h ∈ 0..2^30-1) {
    w = twips(wingdi.GetDeviceCaps('some(dc), horz_res), wingdi.GetDeviceCaps('some(dc), log_pixels_x))
    h = twips(wingdi.GetDeviceCaps('some(dc), vert_res), wingdi.GetDeviceCaps('some(dc), log_pixels_y))
    (w, h)
}
```

The printable area of the page, width and height.

## 10.4 One page

<!-- part printing.oro -->
```oro
// the index after the last character of the page from k, drawn or measured
pub fn page_from(edit ∈ richedit.RICHEDIT, dc ∈ windef.HDC, w ∈ 0..2^30-1, h ∈ 0..2^30-1, k ∈ 0..2^30, n ∈ 0..2^30, draw ∈ Bool) (0..2^30) {
    rc = record { left : 0, top : 0, right : w, bottom : h }
    r = richedit.FormatRange(edit, if draw { 1 } else { 0 },
        record { hdc : dc, hdcTarget : dc, rc : rc, rcPage : rc, chrg : record { cpMin : k, cpMax : n } })
    if r <= k { n } else if r > n { n } else { r }
}
```

The edit control knows how to draw its own text, with its fonts and line breaks, onto any device
context. `FormatRange` asks it to: "here is a device and a rectangle; lay out the text starting
at character `k`, draw it if I say so, and tell me the position of the first character that did
*not* fit." That answer is where the next page begins.

The last line is the important one. The control's answer `r` should be greater than `k`, since
at least one character should fit on a page. If it is not, something is wrong (a page too small
for a single line, say), and the function answers `n`, the end of the text. Likewise an answer
past the end is pulled back to the end. So this function's result is always in `0..2^30`, and
whenever the control fails to make progress, the result is "finished".

## 10.5 All the pages

<!-- part printing.oro -->
```oro
// the pages of the text's n characters, each drawn where draw is true; how many
pub fn pages(edit ∈ richedit.RICHEDIT, dc ∈ windef.HDC, w ∈ 0..2^30-1, h ∈ 0..2^30-1, n ∈ 0..2^30, draw ∈ Bool) (Nat) {
    c = loop k = 0, c = 0 {
        w == 0 || h == 0 || k >= n || c >= 100000 -> c
        else -> {
            if draw { ignore(wingdi.StartPage(dc)) } else { () }
            next = page_from(edit, dc, w, h, k, n, draw)
            if draw { ignore(wingdi.EndPage(dc)) } else { () }
            again(next, c + 1)
        }
    }
    ignore(richedit.FormatRangeDone(edit))
    c
}
```

Start at character 0. Print a page, which answers where the next one starts. Go round again from
there, until the position reaches the end of the text.

Does this loop end? It ends if each page moves forward, and §10.4 made sure that a page which
does not move forward jumps to the end. But the compiler cannot see through the control's
answer to know that the position always grows, so the loop also carries a count and stops at
100,000 pages. As in lesson 8, the bound is what is actually proven.

TinyRetroPad's loop trusts the control. If `FormatRange` ever answered a position no greater
than the one it was given, the original would print the same page until the paper ran out.
Whether that can happen is the control's business. The loop is written so that it does not
matter.

`StartPage` and `EndPage` bracket each sheet of paper. `FormatRangeDone` at the end tells the
control to throw away what it cached while laying out.

The function takes `draw` as an argument. With `draw` false it lays the text out and counts the
pages without printing anything, which is how the page count can be tested without a printer.

## 10.6 The whole job

<!-- part printing.oro -->
```oro
// PrintDoc: the print dialog, and the document on the printer it answers; how many pages, 0 where none was printed.
pub fn print_doc(owner ∈ windef.HWND, edit ∈ richedit.RICHEDIT, n ∈ 0..2^30) (Nat) {
    var pd := record { hwndOwner : 'some(owner), hDevMode : 'none, hDevNames : 'none, hDC : 'none, Flags : return_dc, nFromPage : 0, nToPage : 0,
        nMinPage : 0, nMaxPage : 0, nCopies : 1 }
    r = commdlg.PrintDlgA(pd)
    if r == 0 { 0 } else {
        case pd.hDC {
            'some(dc) -> {
                job = wingdi.StartDocA(dc, record { lpszDocName : "Notepad", lpszOutput : 'none })
                c = if job <= 0 { 0 } else {
                    (w, h) = page(dc)
                    c = pages(edit, dc, w, h, n, true)
                    ignore(wingdi.EndDoc(dc))
                    c
                }
                ignore(wingdi.DeleteDC(dc))
                c
            }
            'none -> 0
        }
    }
}
```

The Print dialog, then the life of a print job.

1. `PrintDlgA` shows the dialog. On OK, `pd.hDC` holds a device context for the chosen printer,
   an `Option`, since the dialog may give none.
2. `StartDocA` begins a job, named "Notepad" in the printer's queue. It answers a job number, or
   zero or less if the job could not start, and then nothing is drawn.
3. The page's size is asked of the device, and `pages` prints.
4. `EndDoc` ends the job, and the printer starts.
5. `DeleteDC` gives the device context back. It is done whether or not the job started: the
   dialog created the context, and the program owns it from then on.

The command in `window.oro` supplies the one thing this needs from outside, the length of the
text:

<!-- part window.oro -->
```oro
        id == menus.cmd_print -> {
            n = winuser.GetTextLength(richedit.window(e))
            ignore(printing.print_doc(h, e, if n < 0 || n > 2^30 { 0 } else { n }))
        }
```

A length that is negative or over 2³⁰ is treated as 0, and a document of no characters prints no
pages.

---

## What to remember

- **Sizes come in tenths of a point, twentieths of a point and device dots.** Convert in one
  place, where it can be seen.
- **A device context is a surface to draw on**, the screen's or a printer's, and the drawing
  functions are the same for both.
- **The edit control draws its own text onto a device**, a page at a time, and says where the
  next page starts.
- **A print job is start document, pages, end document**, and the device context is given back
  afterwards.
- **Guard what a device says**, and prove the arithmetic on it.
- **Keep the conversion apart from the dialog and the control**, and it can be tested alone.
- **Bound the page loop.** A control that makes no progress must mean "finished", not "again".

---

Next: [lesson 11](11-status.md), the status line.
