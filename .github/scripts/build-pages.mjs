import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "_site");

function decodeHtml(str) {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function extractTitle(html, fallback) {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!m) return fallback;
  const cleaned = decodeHtml(m[1].replace(/\s+/g, " ").trim());
  return cleaned || fallback;
}

function extractDescription(html) {
  const m =
    html.match(/<meta\s+[^>]*name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>/i) ||
    html.match(/<meta\s+[^>]*content=["']([^"']*)["'][^>]*name=["']description["'][^>]*>/i);
  return m ? decodeHtml(m[1].replace(/\s+/g, " ").trim()) : "";
}

function getLastUpdated(slug) {
  try {
    return execFileSync("git", ["log", "-1", "--format=%cI", "--", slug], {
      cwd: ROOT,
      encoding: "utf8",
    }).trim();
  } catch {
    return "";
  }
}

function collectDemos() {
  const entries = fs.readdirSync(ROOT, { withFileTypes: true });
  const demos = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (entry.name.startsWith(".") || entry.name === "_site") continue;

    const dirPath = path.join(ROOT, entry.name);
    const indexPath = path.join(dirPath, "index.html");
    if (!fs.existsSync(indexPath)) continue;

    const html = fs.readFileSync(indexPath, "utf8");
    const extras = fs
      .readdirSync(dirPath, { withFileTypes: true })
      .filter((e) => e.isFile() && e.name.endsWith(".html") && e.name !== "index.html")
      .map((e) => e.name)
      .sort();

    const updatedIso = getLastUpdated(entry.name);
    demos.push({
      slug: entry.name,
      title: extractTitle(html, entry.name),
      description: extractDescription(html),
      extras,
      updatedIso,
      updatedDate: updatedIso ? updatedIso.slice(0, 10) : "",
      updatedTs: updatedIso ? Date.parse(updatedIso) : 0,
    });
  }

  demos.sort((a, b) => b.updatedTs - a.updatedTs || a.slug.localeCompare(b.slug));
  return demos;
}

function renderIndex(demos) {
  const builtAt = new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC";

  const itemsHtml = demos
    .map((d) => {
      const searchText = [d.title, d.slug, d.description, ...d.extras].join(" ").toLowerCase();
      const descHtml = d.description
        ? `<p class="desc">${escapeHtml(d.description)}</p>`
        : "";
      const extrasHtml = d.extras.length
        ? `<div class="extras">${d.extras
            .map(
              (file) =>
                `<a class="extra-link" href="./${encodeURIComponent(d.slug)}/${encodeURIComponent(file)}">${escapeHtml(file)}</a>`
            )
            .join("")}</div>`
        : "";
      const dateHtml = d.updatedDate
        ? `<time class="date" datetime="${escapeHtml(d.updatedIso)}" title="${escapeHtml(d.updatedIso)}">${escapeHtml(d.updatedDate)}</time>`
        : "";

      return `      <article class="card" data-search="${escapeHtml(searchText)}">
        <div class="card-main">
          <div class="card-head">
            <a class="card-title" href="./${encodeURIComponent(d.slug)}/">${escapeHtml(d.title)}</a>
            ${dateHtml}
          </div>
          <div class="slug">/${escapeHtml(d.slug)}/</div>
          ${descHtml}
          ${extrasHtml}
        </div>
      </article>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Page Demos</title>
  <style>
    :root {
      --bg: #f6f7f9;
      --surface: #ffffff;
      --surface-subtle: #f1f3f6;
      --border: #dfe3ea;
      --text: #18202c;
      --muted: #5b6678;
      --accent: #0f62fe;
      --accent-soft: #eef4ff;
    }

    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #0f131a;
        --surface: #171c26;
        --surface-subtle: #1f2633;
        --border: #2c3547;
        --text: #e8edf5;
        --muted: #9aa6ba;
        --accent: #5b9bff;
        --accent-soft: #182640;
      }
    }

    * { box-sizing: border-box; }

    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }

    .wrap {
      max-width: 820px;
      margin: 0 auto;
      padding: 40px 20px 64px;
    }

    header {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
      margin-bottom: 20px;
    }

    .title-group {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    h1 {
      margin: 0;
      font-size: 24px;
      font-weight: 650;
      letter-spacing: -0.02em;
    }

    .count {
      font-size: 12px;
      font-weight: 600;
      color: var(--muted);
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      padding: 2px 8px;
      border-radius: 999px;
    }

    .repo-link {
      font-size: 13px;
      color: var(--muted);
      text-decoration: none;
    }

    .repo-link:hover {
      color: var(--accent);
    }

    .search-bar {
      position: relative;
      margin-bottom: 20px;
    }

    .search-bar input {
      width: 100%;
      padding: 10px 40px 10px 14px;
      font-size: 14px;
      color: var(--text);
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      outline: none;
      transition: border-color 0.15s ease;
    }

    .search-bar input:focus {
      border-color: var(--accent);
    }

    .search-hint {
      position: absolute;
      right: 12px;
      top: 50%;
      transform: translateY(-50%);
      font-size: 11px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      color: var(--muted);
      border: 1px solid var(--border);
      border-radius: 4px;
      padding: 1px 6px;
      pointer-events: none;
    }

    .list {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 14px 18px;
      transition: border-color 0.15s ease, transform 0.12s ease;
    }

    .card:hover {
      border-color: var(--accent);
    }

    .card[hidden] {
      display: none;
    }

    .card-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 12px;
    }

    .card-title {
      font-size: 16px;
      font-weight: 600;
      color: var(--text);
      text-decoration: none;
    }

    .card-title:hover {
      color: var(--accent);
    }

    .date {
      flex-shrink: 0;
      font-size: 12px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      color: var(--muted);
    }

    .slug {
      margin-top: 2px;
      font-size: 12px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      color: var(--muted);
    }

    .desc {
      margin: 8px 0 0;
      font-size: 13px;
      color: var(--muted);
    }

    .extras {
      margin-top: 10px;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .extra-link {
      font-size: 12px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      color: var(--accent);
      background: var(--accent-soft);
      padding: 2px 8px;
      border-radius: 6px;
      text-decoration: none;
    }

    .extra-link:hover {
      text-decoration: underline;
    }

    .empty {
      display: none;
      text-align: center;
      padding: 40px 16px;
      color: var(--muted);
      font-size: 14px;
      background: var(--surface);
      border: 1px dashed var(--border);
      border-radius: 12px;
    }

    .empty.visible {
      display: block;
    }

    footer {
      margin-top: 32px;
      font-size: 12px;
      color: var(--muted);
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
    }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div class="title-group">
        <h1>Page Demos</h1>
        <span class="count" id="count">${demos.length}</span>
      </div>
      <a class="repo-link" href="https://github.com/billxc/page-demos" target="_blank" rel="noopener">billxc/page-demos ↗</a>
    </header>

    <div class="search-bar">
      <input id="filter" type="search" placeholder="Filter demos by title or slug..." autocomplete="off" />
      <span class="search-hint">/</span>
    </div>

    <main class="list" id="list">
${itemsHtml}
    </main>

    <div class="empty" id="empty">No matching demos.</div>

    <footer>
      <span>Auto-generated on push</span>
      <span>Built ${escapeHtml(builtAt)}</span>
    </footer>
  </div>

  <script>
    const input = document.getElementById("filter");
    const cards = Array.from(document.querySelectorAll(".card"));
    const countEl = document.getElementById("count");
    const emptyEl = document.getElementById("empty");
    const total = cards.length;

    function applyFilter() {
      const q = input.value.trim().toLowerCase();
      let visible = 0;
      for (const card of cards) {
        const match = !q || card.dataset.search.includes(q);
        card.hidden = !match;
        if (match) visible++;
      }
      countEl.textContent = q ? visible + " / " + total : String(total);
      emptyEl.classList.toggle("visible", visible === 0);
    }

    input.addEventListener("input", applyFilter);

    document.addEventListener("keydown", (e) => {
      if (e.key === "/" && document.activeElement !== input && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        input.focus();
      } else if (e.key === "Escape" && document.activeElement === input) {
        input.value = "";
        applyFilter();
        input.blur();
      }
    });
  </script>
</body>
</html>
`;
}

function main() {
  const demos = collectDemos();

  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  for (const demo of demos) {
    fs.cpSync(path.join(ROOT, demo.slug), path.join(OUT_DIR, demo.slug), {
      recursive: true,
    });
  }

  fs.writeFileSync(path.join(OUT_DIR, ".nojekyll"), "");
  fs.writeFileSync(path.join(OUT_DIR, "index.html"), renderIndex(demos));

  console.log(`Built ${demos.length} demos into ${OUT_DIR}`);
}

main();
