//go:build ignore

// check compares a lesson's blocks with the files and the compiler they speak of.
//
//	go run docs/check.go docs/*.md            (from the repository's root)
//	go run docs/check.go -cover docs/*.md     and require that every line of code is quoted somewhere
//	                                          (a blank line, a comment and a line that only closes a brace are not code)
//
// A fenced block is checked when the line before its fence is a directive, an HTML comment that a
// rendered page does not show:
//
//	<!-- file PATH -->          the block is the file, byte for byte
//	<!-- part PATH -->          the block is a run of the file's lines
//	<!-- lib PATH -->           the block is a run of lines of a file of Oroboros's library
//	                            (targets/win32/winuser.oro), found where `oro env` says the library is
//	<!-- build TARGET PATH -->  the block is a run of lines of what `oro build` printed
//	<!-- run TARGET PATH -->    the block is what the built program printed
//
// In a part, lib, build or run block a line holding only … stands for lines left out: the pieces
// around it must appear in that order. Tabs compare as four spaces and trailing blanks are
// dropped; nothing else is forgiven. A block with no directive is not checked, and the last line
// counts both kinds.
//
// The compiler is `oro` on the PATH, or the program ORO names; ORO_ARGS is given to every command
// (a development build wants ORO_ARGS=-root=PATH_TO_OROBOROS). A program with a window is built
// and never run: only `run` runs one, and the lessons use it for the two pieces that show none.
package main

import (
	"bytes"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
)

var directive = regexp.MustCompile(`^<!--\s+(file|part|lib|build|run)\s+(.*?)\s*-->$`)

func norm(s string) []string {
	s = strings.ReplaceAll(s, "\r\n", "\n")
	lines := strings.Split(strings.TrimRight(s, "\n"), "\n")
	for i, l := range lines {
		lines[i] = strings.TrimRight(strings.ReplaceAll(l, "\t", "    "), " ")
	}
	return lines
}

// pieces splits a block at its … lines.
func pieces(block []string) [][]string {
	var out [][]string
	var cur []string
	for _, l := range block {
		if strings.TrimSpace(l) == "…" {
			if len(cur) > 0 {
				out = append(out, cur)
			}
			cur = nil
			continue
		}
		cur = append(cur, l)
	}
	if len(cur) > 0 {
		out = append(out, cur)
	}
	return out
}

// find gives where piece begins in text at or after from, or -1.
func find(text, piece []string, from int) int {
	for i := from; i+len(piece) <= len(text); i++ {
		ok := true
		for j := range piece {
			if text[i+j] != piece[j] {
				ok = false
				break
			}
		}
		if ok {
			return i
		}
	}
	return -1
}

// within reports whether the block's pieces appear in text, in order, and marks the lines they cover.
func within(text, block []string, seen map[int]bool) error {
	at := 0
	for _, p := range pieces(block) {
		i := find(text, p, at)
		if i < 0 {
			return fmt.Errorf("these lines are not there, in this order:\n    %s", strings.Join(p, "\n    "))
		}
		if seen != nil {
			for k := i; k < i+len(p); k++ {
				seen[k] = true
			}
		}
		at = i + len(p)
	}
	return nil
}

func oro(args ...string) (string, error) {
	bin := os.Getenv("ORO")
	if bin == "" {
		bin = "oro"
	}
	all := append([]string{args[0]}, strings.Fields(os.Getenv("ORO_ARGS"))...)
	all = append(all, args[1:]...)
	out, err := exec.Command(bin, all...).CombinedOutput()
	return string(out), err
}

var library string

func libraryDir() string {
	if library == "" {
		out, _ := oro("env")
		for _, l := range strings.Split(out, "\n") {
			if f := strings.Fields(l); len(f) == 2 && f[0] == "library" {
				library = f[1]
			}
		}
		if library == "" {
			library = "?"
		}
	}
	return library
}

func main() {
	cover := false
	var files []string
	for _, a := range os.Args[1:] {
		if a == "-cover" {
			cover = true
		} else {
			files = append(files, a)
		}
	}
	seen := map[string]map[int]bool{}
	checked, failed, plain, skipped := 0, 0, 0, 0
	tmp, _ := os.MkdirTemp("", "trpcheck")
	defer os.RemoveAll(tmp)
	for _, f := range files {
		data, err := os.ReadFile(f)
		if err != nil {
			fmt.Println(err)
			os.Exit(2)
		}
		lines := strings.Split(strings.ReplaceAll(string(data), "\r\n", "\n"), "\n")
		for i := 0; i < len(lines); i++ {
			if !strings.HasPrefix(strings.TrimSpace(lines[i]), "```") {
				continue
			}
			j := i + 1
			for j < len(lines) && strings.TrimSpace(lines[j]) != "```" {
				j++
			}
			block := norm(strings.Join(lines[i+1:j], "\n"))
			var d []string
			if i > 0 {
				d = directive.FindStringSubmatch(strings.TrimSpace(lines[i-1]))
			}
			start := i + 1
			i = j
			if d == nil {
				plain++
				continue
			}
			checked++
			kind, arg := d[1], strings.Fields(d[2])
			var bad error
			switch kind {
			case "file", "part", "lib":
				p := arg[0]
				if kind == "lib" {
					if libraryDir() == "?" {
						checked--
						skipped++
						continue
					}
					p = filepath.Join(libraryDir(), p)
				}
				src, err := os.ReadFile(p)
				if err != nil {
					bad = err
					break
				}
				text := norm(string(src))
				if kind == "file" {
					if strings.Join(text, "\n") != strings.Join(block, "\n") {
						bad = fmt.Errorf("the block is not the file")
					} else if seen[p] == nil {
						seen[p] = map[int]bool{}
						for k := range text {
							seen[p][k] = true
						}
					}
					break
				}
				var m map[int]bool
				if kind == "part" {
					if seen[p] == nil {
						seen[p] = map[int]bool{}
					}
					m = seen[p]
				}
				bad = within(text, block, m)
			case "build", "run":
				exe := filepath.Join(tmp, fmt.Sprintf("p%d.exe", checked))
				out, err := oro("build", "-target="+arg[0], "-o="+exe, arg[1])
				if kind == "build" {
					bad = within(norm(out), block, nil)
					break
				}
				if err != nil {
					bad = fmt.Errorf("it does not build:\n%s", out)
					break
				}
				var so bytes.Buffer
				c := exec.Command(exe)
				c.Stdout = &so
				c.Run()
				if strings.Join(norm(so.String()), "\n") != strings.Join(block, "\n") {
					bad = fmt.Errorf("it printed:\n%s", so.String())
				}
			}
			if bad != nil {
				failed++
				fmt.Printf("%s:%d: %s %s: %v\n", f, start, kind, d[2], bad)
			}
		}
	}
	if cover {
		var srcs []string
		for _, g := range []string{"*.oro", "pieces/*.oro"} {
			m, _ := filepath.Glob(g)
			srcs = append(srcs, m...)
		}
		sort.Strings(srcs)
		for _, p := range srcs {
			src, _ := os.ReadFile(p)
			var missing []string
			for k, l := range norm(string(src)) {
				t := strings.TrimSpace(l)
				if t == "" || strings.HasPrefix(t, "//") || strings.Trim(t, "})] ") == "" || seen[filepath.ToSlash(p)][k] || seen[p][k] {
					continue
				}
				missing = append(missing, fmt.Sprintf("%d", k+1))
			}
			if len(missing) > 0 {
				failed++
				fmt.Printf("%s: %d line(s) of code no lesson quotes: %s\n", p, len(missing), strings.Join(missing, " "))
			}
		}
	}
	note := ""
	if skipped > 0 {
		note = fmt.Sprintf("; %d lib block(s) skipped, no compiler found", skipped)
	}
	fmt.Printf("%d block(s) checked, %d failed; %d block(s) carry no directive and were not checked%s\n", checked, failed, plain, note)
	if failed > 0 {
		os.Exit(1)
	}
}
