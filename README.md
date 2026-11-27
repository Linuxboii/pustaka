# Pustaka

A markdown notebook that lives in your browser: write on the left, read on the right, keep as many notes as you like.

## The name

*Pustaka* (पुस्तक) is Sanskrit for a book or manuscript. Loose notes, gathered and bound into something you can read.

## Features

- Split view with editor and live preview, or switch to write-only or read-only. The preview follows the editor as you scroll.
- Its own markdown parser (`md.js`, no libraries): ATX and setext headings, paragraphs and hard line breaks, bold, italic, strikethrough, inline code, fenced and indented code blocks, nested blockquotes, nested bullet and ordered lists (with start numbers), task lists, tables with column alignment, links, bare URLs, images and horizontal rules.
- Safe by construction: raw HTML in a note is shown as text, and `javascript:` style links are neutralised.
- Tick task boxes in the preview and the source updates to match.
- Multiple notes stored in `localStorage`, searchable, sorted by last edit. If storage is blocked (private mode, strict settings) the app still works and says plainly that notes won't be kept.
- Export the current note as `.md` or as a standalone, styled `.html` page.
- Word count, character count and reading time (230 words per minute).
- Focus mode hides everything but the text. Esc brings it back.
- Shortcuts: Ctrl+B and Ctrl+I wrap the selection, Ctrl+S saves now, Ctrl+Shift+F toggles focus mode, Alt+N starts a new note. Cmd works in place of Ctrl on macOS.
- Light and dark themes, responsive (the note list becomes a drawer on phones), respects `prefers-reduced-motion`.

## Run locally

Open `index.html` in a browser. Or serve the folder:

```sh
python -m http.server 8000
# visit http://localhost:8000
```

No build step. It's a static site and GitHub Pages ready.

## Usage

Create a note with **New note** and start typing. The first heading (or first line) becomes the note's title in the list.

This source:

```markdown
## Groceries

- [x] tea
- [ ] **oat** milk

| Item | Qty |
|:--|--:|
| tea | 2 |
```

renders to:

```html
<h2 id="groceries">Groceries</h2>
<ul class="tasks">
<li class="task-item"><input type="checkbox" class="task" data-line="2" checked aria-label="Toggle task"> tea</li>
<li class="task-item"><input type="checkbox" class="task" data-line="3" aria-label="Toggle task"> <strong>oat</strong> milk</li>
</ul>
<table>
<thead><tr><th style="text-align:left">Item</th><th style="text-align:right">Qty</th></tr></thead>
<tbody>
<tr><td style="text-align:left">tea</td><td style="text-align:right">2</td></tr>
</tbody>
</table>
```

The status bar for that note reads `9 words  80 characters  under 1 min read`.

The parser also runs in Node:

```sh
$ node -e "console.log(require('./md.js').render('Some *emphasis* and <b>raw html</b>'))"
<p>Some <em>emphasis</em> and &lt;b&gt;raw html&lt;/b&gt;</p>
```

## License

MIT, see [LICENSE](LICENSE).
