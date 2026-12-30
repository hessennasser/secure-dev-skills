// Writes docs/index.html and docs/ar/index.html from one template.   node site/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import en from './en.mjs';
import ar from './ar.mjs';

const at = (path) => new URL(path, import.meta.url);
const repo = 'https://github.com/hessennasser/secure-dev-skills';
const site = 'https://hessennasser.github.io/secure-dev-skills/';
const rules = readFileSync(at('../skills/secure-build/SECURITY-RULES.md'), 'utf8');
const count = (letter) => [...rules.matchAll(new RegExp(`^\\*\\*${letter}\\d+\\. `, 'gm'))].length;
const total = count('[A-Z]');
const text = (s) => s.replace('{total}', total);

const page = (t) => `<!DOCTYPE html>
<html lang="${t.lang}" dir="${t.dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; img-src data:; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<title>${t.title}</title>
<meta name="description" content="${text(t.description)}">
<meta property="og:title" content="${t.title}">
<meta property="og:description" content="${text(t.description)}">
<meta property="og:url" content="${site}${t.path}">
<link rel="canonical" href="${site}${t.path}">
<link rel="alternate" hreflang="en" href="${site}">
<link rel="alternate" hreflang="ar" href="${site}ar/">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='4' fill='%23eef5ee'/%3E%3Cpath d='M9 0v32' stroke='%23b3202c' stroke-width='2'/%3E%3Cpath d='M14 17l4 5 8-12' fill='none' stroke='%2310261f' stroke-width='3.5'/%3E%3C/svg%3E">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Aref+Ruqaa:wght@700&family=Besley:wght@700&family=IBM+Plex+Mono:wght@400;600&family=IBM+Plex+Sans+Arabic:wght@400;600&display=swap">
<link rel="stylesheet" href="${t.root}style.css">
<script src="${t.root}page.js" defer></script>
</head>
<body>
<div class="book">
<header class="top"><strong>secure-dev-skills</strong><a href="#install">${t.nav.install}</a><a href="${repo}">GitHub</a><a href="${t.other.href}" lang="${t.other.lang}">${t.other.name}</a></header>
<main>
<div class="hero"><h1>${t.h1}</h1><p>${t.lead}</p></div>
<div class="ledger" data-rules="off">
<div class="ledger-head"><p>${t.ledger.title}</p><div class="switch" role="group" aria-label="${t.ledger.title}"><button type="button" value="off" aria-pressed="true">${t.ledger.off}</button><button type="button" value="on" aria-pressed="false">${t.ledger.on}</button></div></div>
<div aria-live="polite">
${t.ledger.rows.map(([id, attack, open, held]) => `<div class="entry"><span class="id">${id}</span><span>${attack}</span><span class="answer"><span class="open">${open}</span><span class="held">${held}</span></span><span class="state"><span class="open">${t.ledger.open}</span><span class="held">${t.ledger.held}</span></span></div>`).join('\n')}
</div>
</div>
<section><h2>${t.stages.title}</h2><p>${t.stages.lead}</p>
<ol class="stages">
${t.stages.rows.map(([when, say, skill, get]) => `<li><b>${when}</b><span><q>${say}</q><br><code>${skill}</code></span><span>${get}</span></li>`).join('\n')}
</ol></section>
<section><h2>${t.stack.title}</h2><p>${t.stack.lead}</p>
<div class="two">${t.stack.columns.map(([h, items]) => `<div><h3>${h}</h3><ul>${items.map((x) => `<li>${x}</li>`).join('')}</ul></div>`).join('')}</div></section>
<section><h2>${text(t.rules.title)}</h2><p>${t.rules.lead}</p>
<ul class="groups">${Object.entries(t.rules.groups).map(([id, name]) => `<li><code>${id}</code>${name}<span>${count(id)}</span></li>`).join('')}</ul>
<p><a href="${repo}/blob/main/skills/secure-build/SECURITY-RULES.md">${t.rules.link}</a></p></section>
<section><h2>${t.tested.title}</h2><p>${t.tested.lead}</p>
<div class="two">${t.tested.columns.map(([h, body]) => `<div><h3>${h}</h3><p>${body}</p></div>`).join('')}</div></section>
<section><h2>${t.limits.title}</h2><p>${t.limits.lead}</p>
<div class="two">${t.limits.columns.map(([h, items]) => `<div><h3>${h}</h3><ul>${items.map((x) => `<li>${x}</li>`).join('')}</ul></div>`).join('')}</div></section>
<section class="install" id="install"><h2>${t.install.title}</h2>
${t.install.ways.map(([h, commands]) => `<h3>${h}</h3>${commands.map((c) => `<div class="command"><pre tabindex="0">${c}</pre><button type="button" data-done="${t.install.done}" data-failed="${t.install.failed}">${t.install.copy}</button></div>`).join('')}`).join('\n')}
<p>${t.install.first}</p></section>
</main>
<footer><a href="${repo}">${t.footer.source}</a><a href="${repo}/security/policy">${t.footer.report}</a><span>${t.footer.license}</span></footer>
</div>
</body>
</html>
`;
writeFileSync(at('../docs/index.html'), page(en));
writeFileSync(at('../docs/ar/index.html'), page(ar));
