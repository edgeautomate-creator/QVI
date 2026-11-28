// Rebuild the /teach home page that lists every published page, grouped by kid.
// Usage: node update-index.mjs [teachDir]   (default /home/user/edgeautomate/teach)
// Reads each teach/<slug>/index.html, keeps first-seen dates in teach/pages.json,
// and writes teach/index.html. Run it after every publish.
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve(process.argv[2] || '/home/user/edgeautomate/teach');
const regFile = path.join(dir, 'pages.json');
let reg = {};
try { reg = JSON.parse(fs.readFileSync(regFile, 'utf8')); } catch {}
const today = new Date().toISOString().slice(0, 10);
const MODES = { practice: 'Practice test', test: 'Test', climb: 'Climb to 100', games: 'Games', study: 'Study guide' };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const pages = [];
for (const slug of fs.readdirSync(dir).sort()) {
  const f = path.join(dir, slug, 'index.html');
  if (!fs.existsSync(f)) continue;
  const m = fs.readFileSync(f, 'utf8').match(/const T = (\{.*?\});\n/s);
  if (!m) continue;
  const T = JSON.parse(m[1]);
  reg[slug] = reg[slug] || { added: today };
  const n = (T.questions || []).length, x = (T.extra || []).length, t = (T.terms || []).length;
  const size = T.mode === 'games' ? `${t} words, 5 games` : T.mode === 'study' ? 'Reading, flashcards and a quick check' : T.mode === 'climb' ? `${n} questions, then climb` : `${n} questions`;
  pages.push({ slug, title: T.title, kid: T.student || 'Everyone', grade: T.grade, subject: T.subject || '', mode: T.mode, size, added: reg[slug].added });
}
for (const k of Object.keys(reg)) if (!pages.some(p => p.slug === k)) delete reg[k];
fs.writeFileSync(regFile, JSON.stringify(reg, null, 2) + '\n');

const kids = [...new Set(pages.map(p => p.kid))].sort((a, b) => (a === 'Everyone') - (b === 'Everyone') || a.localeCompare(b));
const fmt = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const card = p => `<a class="pg m-${esc(p.mode)}" href="./${esc(p.slug)}/"><span class="kind">${esc(MODES[p.mode] || p.mode)}</span><b>${esc(p.title)}</b><span class="meta">Grade ${esc(p.grade)}${p.subject ? ' ' + esc(p.subject.toLowerCase()) : ''}. ${esc(p.size)}.</span><span class="date">${esc(fmt(p.added))}</span></a>`;
const sections = kids.map(k => {
  const list = pages.filter(p => p.kid === k).sort((a, b) => b.added.localeCompare(a.added) || a.title.localeCompare(b.title));
  return `<section class="kid"><h2>${esc(k)}</h2><div class="grid">${list.map(card).join('')}</div></section>`;
}).join('');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<title>Practice Corner</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Nunito:wght@400;600;800&display=swap" rel="stylesheet">
<style>
:root{color-scheme:light dark;--bg:light-dark(#ffffff,#0e1530);--ink:light-dark(#17203d,#eef1ff);--muted:light-dark(#4a5578,#b3bce0);--blue:light-dark(#2f5bff,#7d97ff);--band:light-dark(#2f5bff,#1d2f8f);--sun:#ffcf33;--card:light-dark(#f2f5ff,#17214a);--line:light-dark(#cdd6f5,#2e3a72);--green:light-dark(#12924f,#3fd68a);--coral:light-dark(#e8413f,#ff7a78)}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.5 Nunito,system-ui,sans-serif;overflow-x:clip}
.band{padding-block:clamp(24px,4vw,48px);padding-left:max(5vw,16px,env(safe-area-inset-left,0px));padding-right:max(5vw,16px,env(safe-area-inset-right,0px))}
.wrap{max-width:960px;margin:0 auto}
.top{background:var(--band);color:#fff;padding-top:calc(env(safe-area-inset-top,0px) + 32px)}
h1,h2,b{font-family:Fredoka,Nunito,sans-serif;letter-spacing:-.01em}
h1{font-size:clamp(36px,8vw,56px);line-height:1.05;margin:0 0 8px}
.top p{margin:0;color:#e6ebff;font-weight:600;max-width:40ch}
.kid h2{font-size:30px;margin:8px 0 14px}
.kid+.kid{margin-top:28px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr));gap:12px}
.pg{display:grid;gap:4px;padding:16px 18px;border-radius:20px;background:var(--card);border:2px solid var(--line);color:var(--ink);text-decoration:none;border-left:8px solid var(--blue)}
.pg:hover,.pg:focus-visible{border-color:var(--blue);outline:none}
.pg b{font-size:22px;font-weight:600;line-height:1.15}
.kind{font-weight:800;font-size:14px;color:var(--blue)}
.meta{color:var(--muted);font-size:15px}
.date{color:var(--muted);font-size:13px}
.m-climb{border-left-color:var(--sun)}
.m-games{border-left-color:var(--green)}
.m-study{border-left-color:var(--coral)}
.empty{color:var(--muted)}
</style>
</head>
<body>
<header class="band top"><div class="wrap"><h1>Practice Corner</h1><p>Pick your name, then tap a test, game or study guide.</p></div></header>
<main class="band"><div class="wrap">${sections || '<p class="empty">Nothing here yet.</p>'}</div></main>
</body>
</html>
`;
fs.writeFileSync(path.join(dir, 'index.html'), html);
console.log(`Wrote ${path.join(dir, 'index.html')}: ${pages.length} page(s) for ${kids.join(', ') || 'nobody yet'}.`);
