(function () {
"use strict";
const P = window.Pustaka;
const $ = (s) => document.querySelector(s);
const editor = $("#editor");
const preview = $("#preview");
const KEY = "pustaka:notes";
const KEY_CUR = "pustaka:current";
const KEY_UI = "pustaka:ui";

const WELCOME = `# A notebook that stays out of the way

Everything you type on the left is set on the right. Notes live in this browser, nowhere else.

## What it understands

Paragraphs with **bold**, *italic*, ~~struck~~ and \`inline code\`. Links like [the CommonMark spec](https://spec.commonmark.org/) and bare ones such as https://example.org.

> A blockquote, for the line you want to remember.
> > Quotes can nest.

- Bulleted lists
  - with nested items
- [x] Task lists you can tick in the preview
- [ ] Try it: tick this one

1. Ordered lists
2. that keep their numbers

| Shortcut | Does |
|:---------|:-----|
| Ctrl+B / Ctrl+I | bold / italic the selection |
| Ctrl+S | save now |
| Ctrl+Shift+F | focus mode (Esc to leave) |
| Alt+N | new note |

\`\`\`js
// Fenced code keeps its spacing
const minutes = words / 230;
\`\`\`

---

Export any note as Markdown or as a standalone HTML page from the toolbar.
`;

/* ---------- storage ---------- */
let storageOk = true;
function readJSON(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { storageOk = false; return fallback; }
}
function writeJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { storageOk = false; return false; }
}

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
let notes = readJSON(KEY, null);
if (!Array.isArray(notes) || !notes.length) notes = [{ id: uid(), body: WELCOME, created: Date.now(), updated: Date.now() }];
let currentId = readJSON(KEY_CUR, null);
if (!notes.some((n) => n.id === currentId)) currentId = notes[0].id;
const current = () => notes.find((n) => n.id === currentId);

function titleOf(body) {
  const lines = body.split("\n");
  let line = lines.find((l) => /^\s*#{1,6}\s+\S/.test(l)) || lines.find((l) => l.trim()) || "";
  line = line.replace(/^\s*#{1,6}\s+/, "").replace(/[*_~`>#\[\]]/g, "").replace(/\(([^)]*)\)/g, "").trim();
  return line.slice(0, 70) || "Untitled";
}

/* ---------- saving ---------- */
let saveTimer;
function persist() {
  const ok = writeJSON(KEY, notes) && writeJSON(KEY_CUR, currentId);
  $("#st-saved").textContent = ok ? "Saved" : "Not saved: storage is blocked";
  $("#storage-warn").hidden = ok;
}
function scheduleSave() {
  $("#st-saved").textContent = "Editing";
  clearTimeout(saveTimer);
  saveTimer = setTimeout(persist, 400);
}

/* ---------- rendering ---------- */
function relTime(t) {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function renderList() {
  const q = $("#search").value.trim().toLowerCase();
  const ul = $("#note-list");
  ul.textContent = "";
  const shown = notes
    .slice()
    .sort((a, b) => b.updated - a.updated)
    .filter((n) => !q || n.body.toLowerCase().includes(q));
  if (!shown.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = q ? `No notes contain "${q}".` : "No notes yet.";
    ul.append(li);
    return;
  }
  for (const n of shown) {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.dataset.id = n.id;
    if (n.id === currentId) b.setAttribute("aria-current", "true");
    const t = document.createElement("span");
    t.className = "t";
    t.textContent = titleOf(n.body);
    const m = document.createElement("span");
    m.className = "m";
    m.textContent = `${relTime(n.updated)}, ${P.stats(n.body).words} words`;
    b.append(t, m);
    li.append(b);
    ul.append(li);
  }
}

function renderPreview() {
  const body = editor.value;
  // The parser escapes all raw HTML and filters link schemes, so its output is safe to insert.
  preview.innerHTML = body.trim() ? P.render(body) : `<p class="placeholder">Nothing here yet. Start typing on the left.</p>`;
  preview.querySelectorAll('a[href^="http"]').forEach((a) => { a.target = "_blank"; a.rel = "noopener noreferrer"; });
  const st = P.stats(body);
  $("#st-words").textContent = `${st.words.toLocaleString()} word${st.words === 1 ? "" : "s"}`;
  $("#st-chars").textContent = `${st.chars.toLocaleString()} characters`;
  $("#st-read").textContent = `${st.reading} read`;
  document.title = `${titleOf(body)} - Pustaka`;
}

function openNote(id) {
  currentId = id;
  editor.value = current().body;
  editor.scrollTop = 0;
  preview.scrollTop = 0;
  renderPreview();
  renderList();
  writeJSON(KEY_CUR, currentId);
  closeSideOnMobile();
}

let renderTimer;
editor.addEventListener("input", () => {
  const n = current();
  n.body = editor.value;
  n.updated = Date.now();
  clearTimeout(renderTimer);
  renderTimer = setTimeout(() => { renderPreview(); renderList(); }, editor.value.length > 50000 ? 250 : 60);
  scheduleSave();
});

// Keep the preview roughly level with the editor in split view.
editor.addEventListener("scroll", () => {
  if (document.body.dataset.view !== "split") return;
  const max = editor.scrollHeight - editor.clientHeight;
  const ratio = max > 0 ? editor.scrollTop / max : 0;
  preview.scrollTop = ratio * (preview.scrollHeight - preview.clientHeight);
});

preview.addEventListener("change", (e) => {
  const box = e.target.closest("input.task");
  if (!box) return;
  const top = preview.scrollTop;
  editor.value = P.toggleTask(editor.value, Number(box.dataset.line));
  const n = current();
  n.body = editor.value;
  n.updated = Date.now();
  renderPreview();
  renderList();
  preview.scrollTop = top;
  scheduleSave();
});

preview.addEventListener("click", (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  const target = preview.querySelector(`[id="${CSS.escape(decodeURIComponent(a.getAttribute("href").slice(1)))}"]`);
  if (target) { e.preventDefault(); target.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }
});

/* ---------- notes ---------- */
function newNote() {
  const n = { id: uid(), body: "", created: Date.now(), updated: Date.now() };
  notes.push(n);
  $("#search").value = "";
  openNote(n.id);
  persist();
  editor.focus();
}

$("#new-note").addEventListener("click", newNote);
$("#note-list").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-id]");
  if (b) { openNote(b.dataset.id); editor.focus(); }
});
$("#search").addEventListener("input", renderList);

$("#delete-note").addEventListener("click", () => {
  const n = current();
  if (n.body.trim() && !confirm(`Delete "${titleOf(n.body)}"? This cannot be undone.`)) return;
  notes = notes.filter((x) => x.id !== n.id);
  if (!notes.length) notes.push({ id: uid(), body: "", created: Date.now(), updated: Date.now() });
  openNote(notes.slice().sort((a, b) => b.updated - a.updated)[0].id);
  persist();
});

/* ---------- export ---------- */
function fileBase() { return P.slug(titleOf(editor.value)).slice(0, 60) || "note"; }
function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$("#export-md").addEventListener("click", () => download(`${fileBase()}.md`, editor.value, "text/markdown"));
$("#export-html").addEventListener("click", () => {
  const title = P.escapeHtml(titleOf(editor.value));
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
body { max-width: 68ch; margin: 3rem auto; padding: 0 1.25rem; font: 1.06rem/1.7 Georgia, "Times New Roman", serif; color: #1e2328; background: #fbfbfc; }
h1, h2, h3, h4 { line-height: 1.2; font-weight: 500; }
a { color: #8c2f39; }
code { font: 0.85em ui-monospace, Menlo, Consolas, monospace; background: #eceef1; padding: 0.1em 0.35em; border-radius: 4px; }
pre { background: #eceef1; padding: 14px 16px; border-radius: 6px; overflow-x: auto; }
pre code { background: none; padding: 0; }
blockquote { margin-left: 0; padding-left: 1.1em; border-left: 3px solid #8c2f39; color: #5f6872; font-style: italic; }
table { border-collapse: collapse; } th, td { border-bottom: 1px solid #d3d8de; padding: 6px 14px 6px 0; text-align: left; }
ul.tasks { list-style: none; padding-left: 0.3em; } img { max-width: 100%; } hr { border: 0; border-top: 1px solid #d3d8de; margin: 2em 0; }
@media (prefers-color-scheme: dark) { body { background: #1e2126; color: #e6e4df; } code, pre { background: #262a30; } a { color: #e48a93; } }
</style>
</head>
<body>
${P.render(editor.value).replace(/<input type="checkbox" class="task" data-line="\d+"/g, '<input type="checkbox" disabled')}
</body>
</html>
`;
  download(`${fileBase()}.html`, html, "text/html");
});

/* ---------- views, focus, sidebar ---------- */
const ui = Object.assign({ view: "split", focus: false, side: true }, readJSON(KEY_UI, {}));
function applyUI() {
  document.body.dataset.view = ui.view;
  document.querySelectorAll(".seg [role=radio]").forEach((b) => {
    const on = b.dataset.view === ui.view;
    b.setAttribute("aria-checked", String(on));
    b.tabIndex = on ? 0 : -1;
  });
  document.body.classList.toggle("focus", ui.focus);
  $("#focus").setAttribute("aria-pressed", String(ui.focus));
  document.body.classList.toggle("side-hidden", !ui.side);
  $("#toggle-side").setAttribute("aria-expanded", String(isMobile() ? document.body.classList.contains("side-open") : ui.side));
  writeJSON(KEY_UI, ui);
}
const isMobile = () => matchMedia("(max-width: 860px)").matches;
function closeSideOnMobile() { if (isMobile()) { document.body.classList.remove("side-open"); applyUI(); } }

document.querySelectorAll(".seg [role=radio]").forEach((b) => b.addEventListener("click", () => { ui.view = b.dataset.view; applyUI(); }));
$(".seg").addEventListener("keydown", (e) => {
  const btns = [...document.querySelectorAll(".seg [role=radio]")];
  const i = btns.indexOf(document.activeElement);
  if (i < 0 || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
  e.preventDefault();
  const nx = btns[(i + (e.key === "ArrowRight" ? 1 : -1) + btns.length) % btns.length];
  nx.focus();
  ui.view = nx.dataset.view;
  applyUI();
});
function setFocus(on) { ui.focus = on; applyUI(); if (on) editor.focus(); }
$("#focus").addEventListener("click", () => setFocus(!ui.focus));
$("#toggle-side").addEventListener("click", () => {
  if (isMobile()) document.body.classList.toggle("side-open");
  else ui.side = !ui.side;
  applyUI();
});

/* ---------- keyboard ---------- */
function wrapSelection(mark) {
  const s = editor.selectionStart, e = editor.selectionEnd;
  const sel = editor.value.slice(s, e);
  const before = editor.value.slice(s - mark.length, s), after = editor.value.slice(e, e + mark.length);
  if (before === mark && after === mark) {
    editor.setRangeText(sel, s - mark.length, e + mark.length, "select");
  } else {
    editor.setRangeText(mark + sel + mark, s, e, "end");
    if (!sel) editor.setSelectionRange(s + mark.length, s + mark.length);
    else editor.setSelectionRange(s + mark.length, e + mark.length);
  }
  editor.dispatchEvent(new Event("input"));
}

document.addEventListener("keydown", (e) => {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && !e.shiftKey && e.key.toLowerCase() === "s") { e.preventDefault(); clearTimeout(saveTimer); persist(); return; }
  if (mod && e.shiftKey && e.key.toLowerCase() === "f") { e.preventDefault(); setFocus(!ui.focus); return; }
  if (e.altKey && !mod && e.code === "KeyN") { e.preventDefault(); newNote(); return; }
  if (e.key === "Escape") {
    if (ui.focus) { setFocus(false); return; }
    if (document.body.classList.contains("side-open")) { document.body.classList.remove("side-open"); applyUI(); }
  }
  if (document.activeElement === editor && mod && !e.shiftKey && !e.altKey) {
    if (e.key.toLowerCase() === "b") { e.preventDefault(); wrapSelection("**"); }
    if (e.key.toLowerCase() === "i") { e.preventDefault(); wrapSelection("*"); }
  }
});

/* ---------- theme ---------- */
const root = document.documentElement;
try { const t = localStorage.getItem("pustaka:theme"); if (t) root.dataset.theme = t; } catch { /* ignore */ }
$("#theme").addEventListener("click", () => {
  const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  root.dataset.theme = dark ? "light" : "dark";
  try { localStorage.setItem("pustaka:theme", root.dataset.theme); } catch { /* ignore */ }
});

/* ---------- boot ---------- */
applyUI();
openNote(currentId);
persist();
setInterval(renderList, 60000);
})();
