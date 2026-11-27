// A compact Markdown parser: headings, paragraphs, emphasis, code spans and fences, lists
// (nested, ordered, task lists), blockquotes, tables, links, images, rules.
// All raw HTML is escaped. Browser: window.Pustaka. Node: require("./md.js").
(function (root) {
"use strict";

const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function safeUrl(url, image) {
  const u = url.trim();
  if (/^(https?:|mailto:|#|\/|\.\/|\.\.\/)/i.test(u)) return u;
  if (image && /^data:image\/(png|jpe?g|gif|webp|svg\+xml);/i.test(u)) return u;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) return u; // relative path
  return "#";
}

function slug(text) {
  return text.toLowerCase().replace(/<[^>]+>/g, "").replace(/&[a-z#0-9]+;/g, "").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-") || "section";
}

/* ---------- inline ---------- */

function inline(src) {
  const store = [];
  const hold = (html) => `\u0000${store.push(html) - 1}\u0000`;
  let s = src;

  // Backslash escapes and code spans first, so nothing inside them is touched.
  s = s.replace(/\\([\\`*_{}\[\]()#+\-.!|~<>])/g, (_, c) => hold(esc(c)));
  s = s.replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (_, __, code) => hold(`<code>${esc(code.replace(/^ (.*) $/, "$1"))}</code>`));

  // Images and links, with optional "title".
  s = s.replace(/!\[([^\]]*)\]\(\s*<?([^\s)>]+)>?(?:\s+"([^"]*)")?\s*\)/g, (_, alt, url, title) =>
    hold(`<img src="${esc(safeUrl(url, true))}" alt="${esc(alt)}"${title ? ` title="${esc(title)}"` : ""} loading="lazy">`));
  s = s.replace(/\[((?:[^\[\]]|\[[^\]]*\])*)\]\(\s*<?([^\s)>]+)>?(?:\s+"([^"]*)")?\s*\)/g, (_, text, url, title) =>
    hold(`<a href="${esc(safeUrl(url, false))}"${title ? ` title="${esc(title)}"` : ""}>${inline(text)}</a>`));
  s = s.replace(/<((?:https?:\/\/|mailto:)[^\s<>]+)>/g, (_, url) => hold(`<a href="${esc(url)}">${esc(url.replace(/^mailto:/, ""))}</a>`));
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g, (_, pre, url) => pre + hold(`<a href="${esc(url)}">${esc(url)}</a>`));

  s = esc(s);

  // Emphasis, strongest first.
  s = s.replace(/(\*\*\*|___)(?=\S)([\s\S]*?\S)\1/g, "<strong><em>$2</em></strong>");
  s = s.replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^\w])__(?=\S)([\s\S]*?\S)__(?!\w)/g, "$1<strong>$2</strong>");
  s = s.replace(/\*(?=[^\s*])([\s\S]*?[^\s*])\*/g, "<em>$1</em>");
  s = s.replace(/\*(?=[^\s*])([^*])\*/g, "<em>$1</em>");
  s = s.replace(/(^|[^\w])_(?=\S)([\s\S]*?\S)_(?!\w)/g, "$1<em>$2</em>");
  s = s.replace(/~~(?=\S)([\s\S]*?\S)~~/g, "<del>$1</del>");

  // Hard line breaks: two trailing spaces or a backslash before a newline.
  s = s.replace(/( {2,}|\\)\n/g, "<br>\n");

  return s.replace(/\u0000(\d+)\u0000/g, (_, k) => store[Number(k)]);
}

/* ---------- blocks ---------- */

const RE = {
  blank: /^\s*$/,
  atx: /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/,
  fence: /^ {0,3}(`{3,}|~{3,})\s*([^`\s]*)[^`]*$/,
  hr: /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/,
  quote: /^ {0,3}> ?/,
  bullet: /^( {0,3})([-*+])([ \t]+|$)(.*)$/,
  ordered: /^( {0,3})(\d{1,9})([.)])([ \t]+|$)(.*)$/,
  tableSep: /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/,
  setext1: /^ {0,3}=+\s*$/,
  setext2: /^ {0,3}-+\s*$/,
  indented: /^( {4}|\t)/,
};

function splitRow(line) {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  const cells = [];
  let cur = "";
  for (let k = 0; k < s.length; k++) {
    if (s[k] === "\\" && s[k + 1] === "|") { cur += "\\|"; k++; continue; }
    if (s[k] === "|") { cells.push(cur.trim()); cur = ""; continue; }
    cur += s[k];
  }
  cells.push(cur.trim());
  return cells;
}

function startsBlock(lines, i) {
  const t = lines[i].t;
  return RE.atx.test(t) || RE.fence.test(t) || RE.hr.test(t) || RE.quote.test(t) ||
    RE.bullet.test(t) || /^ {0,3}1[.)][ \t]/.test(t) ||
    (t.includes("|") && i + 1 < lines.length && RE.tableSep.test(lines[i + 1].t) && lines[i + 1].t.includes("-"));
}

function listMarker(t) {
  let m = RE.bullet.exec(t);
  if (m) return { ordered: false, indent: m[1].length, marker: m[2], width: m[1].length + 1 + Math.min(m[3].length || 1, 4), rest: m[4] };
  m = RE.ordered.exec(t);
  if (m) return { ordered: true, indent: m[1].length, marker: m[3], start: Number(m[2]), width: m[1].length + m[2].length + 1 + Math.min(m[4].length || 1, 4), rest: m[5] };
  return null;
}

function stripIndent(t, n) {
  let k = 0, col = 0;
  while (k < t.length && col < n) {
    if (t[k] === " ") col++;
    else if (t[k] === "\t") col += 4;
    else break;
    k++;
  }
  return t.slice(k);
}

function parseBlocks(lines) {
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const t = line.t;
    let m;

    if (RE.blank.test(t)) { i++; continue; }

    if ((m = RE.fence.exec(t))) {
      const fence = m[1];
      const lang = m[2];
      const indent = /^ */.exec(t)[0].length;
      const body = [];
      i++;
      while (i < lines.length && !new RegExp(`^ {0,3}${fence[0] === "`" ? "`" : "~"}{${fence.length},}\\s*$`).test(lines[i].t)) {
        body.push(stripIndent(lines[i].t, indent));
        i++;
      }
      i++;
      const cls = lang ? ` class="language-${esc(lang)}"` : "";
      out.push(`<pre><code${cls}>${esc(body.join("\n"))}${body.length ? "\n" : ""}</code></pre>`);
      continue;
    }

    if ((m = RE.atx.exec(t))) {
      const level = m[1].length;
      const html = inline(m[2] || "");
      out.push(`<h${level} id="${slug(html)}">${html}</h${level}>`);
      i++;
      continue;
    }

    if (RE.hr.test(t)) { out.push("<hr>"); i++; continue; }

    if (RE.quote.test(t)) {
      const inner = [];
      while (i < lines.length && !RE.blank.test(lines[i].t)) {
        if (RE.quote.test(lines[i].t)) inner.push({ t: lines[i].t.replace(RE.quote, ""), n: lines[i].n });
        else if (inner.length && !startsBlock(lines, i)) inner.push(lines[i]); // lazy continuation
        else break;
        i++;
      }
      out.push(`<blockquote>\n${parseBlocks(inner)}\n</blockquote>`);
      continue;
    }

    const lm = listMarker(t);
    if (lm) {
      const r = parseList(lines, i, lm);
      out.push(r.html);
      i = r.next;
      continue;
    }

    if (t.includes("|") && i + 1 < lines.length && RE.tableSep.test(lines[i + 1].t) && lines[i + 1].t.includes("-")) {
      const head = splitRow(t);
      const aligns = splitRow(lines[i + 1].t).map((c) => (/^:-+:$/.test(c) ? "center" : /-+:$/.test(c) ? "right" : /^:-+/.test(c) ? "left" : ""));
      i += 2;
      const rows = [];
      while (i < lines.length && !RE.blank.test(lines[i].t) && lines[i].t.includes("|")) { rows.push(splitRow(lines[i].t)); i++; }
      const al = (k) => (aligns[k] ? ` style="text-align:${aligns[k]}"` : "");
      const cells = (row, tag) => head.map((_, k) => `<${tag}${al(k)}>${inline(row[k] || "")}</${tag}>`).join("");
      out.push(`<table>\n<thead><tr>${cells(head, "th")}</tr></thead>\n<tbody>\n${rows.map((r) => `<tr>${cells(r, "td")}</tr>`).join("\n")}\n</tbody>\n</table>`);
      continue;
    }

    if (RE.indented.test(t)) {
      const body = [];
      while (i < lines.length && (RE.indented.test(lines[i].t) || (RE.blank.test(lines[i].t) && i + 1 < lines.length && RE.indented.test(lines[i + 1].t)))) {
        body.push(stripIndent(lines[i].t, 4));
        i++;
      }
      out.push(`<pre><code>${esc(body.join("\n"))}\n</code></pre>`);
      continue;
    }

    // Paragraph, possibly a setext heading.
    const para = [t];
    i++;
    let setext = 0;
    while (i < lines.length && !RE.blank.test(lines[i].t)) {
      if (RE.setext1.test(lines[i].t)) { setext = 1; i++; break; }
      if (RE.setext2.test(lines[i].t)) { setext = 2; i++; break; }
      if (startsBlock(lines, i)) break;
      para.push(lines[i].t);
      i++;
    }
    const html = inline(para.map((p) => p.replace(/^\s+/, "")).join("\n").replace(/[ \t]+$/, ""));
    out.push(setext ? `<h${setext} id="${slug(html)}">${html}</h${setext}>` : `<p>${html}</p>`);
  }
  return out.join("\n");
}

function parseList(lines, i, first) {
  const items = [];
  let loose = false;
  while (i < lines.length) {
    const lm = listMarker(lines[i].t);
    if (!lm || lm.ordered !== first.ordered || lm.marker !== first.marker || lm.indent > first.indent + 3) break;
    const content = [{ t: lm.rest, n: lines[i].n }];
    const lineNo = lines[i].n;
    i++;
    let sawBlank = false;
    while (i < lines.length) {
      const t = lines[i].t;
      if (RE.blank.test(t)) { sawBlank = true; content.push({ t: "", n: lines[i].n }); i++; continue; }
      const ind = /^[ \t]*/.exec(t)[0].replace(/\t/g, "    ").length;
      if (ind >= lm.width) { if (sawBlank) loose = loose || !listMarker(stripIndent(t, lm.width)); content.push({ t: stripIndent(t, lm.width), n: lines[i].n }); sawBlank = false; i++; continue; }
      if (sawBlank) break;
      if (listMarker(t) || startsBlock(lines, i)) break;
      content.push({ t: t.trim(), n: lines[i].n }); // lazy continuation of the paragraph
      i++;
    }
    while (content.length && RE.blank.test(content[content.length - 1].t)) content.pop();
    if (sawBlank && i < lines.length) {
      const nx = listMarker(lines[i].t);
      if (nx && nx.ordered === first.ordered && nx.marker === first.marker && nx.indent <= first.indent + 3) loose = true;
    }
    items.push({ content, lineNo });
  }

  const tag = first.ordered ? "ol" : "ul";
  const startAttr = first.ordered && first.start !== 1 ? ` start="${first.start}"` : "";
  let hasTask = false;
  const lis = items.map(({ content, lineNo }) => {
    let task = "";
    const tm = /^\[([ xX])\][ \t]+/.exec(content[0].t);
    if (tm) {
      hasTask = true;
      const checked = tm[1] !== " ";
      content[0] = { t: content[0].t.slice(tm[0].length), n: content[0].n };
      task = `<input type="checkbox" class="task" data-line="${lineNo}"${checked ? " checked" : ""} aria-label="Toggle task"> `;
    }
    let body = parseBlocks(content);
    if (!loose) body = body.replace(/^<p>([\s\S]*?)<\/p>/, "$1").replace(/\n<p>([\s\S]*?)<\/p>/g, "\n$1");
    return `<li${task ? ' class="task-item"' : ""}>${task}${body}</li>`;
  });
  const cls = hasTask ? ' class="tasks"' : "";
  return { html: `<${tag}${startAttr}${cls}>\n${lis.join("\n")}\n</${tag}>`, next: i };
}

function render(markdown) {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n").map((t, n) => ({ t, n }));
  return parseBlocks(lines);
}

/** Toggle the task checkbox on a given source line. */
function toggleTask(markdown, lineNo) {
  const lines = markdown.split("\n");
  const l = lines[lineNo];
  if (l === undefined) return markdown;
  lines[lineNo] = l.replace(/^(\s*(?:[-*+]|\d+[.)])[ \t]+)\[([ xX])\]/, (_, pre, c) => `${pre}[${c === " " ? "x" : " "}]`);
  return lines.join("\n");
}

function stats(markdown) {
  const text = markdown
    .replace(/```[\s\S]*?```/g, (m) => m.replace(/```\w*/g, ""))
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_~`|\-]+/g, " ");
  const words = (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length;
  const chars = markdown.length;
  const minutes = words / 230;
  return { words, chars, minutes, reading: words === 0 ? "0 min" : minutes < 1 ? "under 1 min" : `${Math.round(minutes)} min` };
}

const api = { render, inline, toggleTask, stats, slug, escapeHtml: esc };
if (typeof module !== "undefined" && module.exports) module.exports = api;
root.Pustaka = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
