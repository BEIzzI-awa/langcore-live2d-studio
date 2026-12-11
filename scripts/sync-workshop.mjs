import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PIECES_PATH = path.join(REPO_ROOT, 'src', 'workshop', 'pieces.json');

const TARGETS = [
  { file: 'README.md', locale: 'en', imgPrefix: './docs/workshop/' },
  { file: 'docs/README.zh-CN.md', locale: 'zh-CN', imgPrefix: './workshop/' },
  { file: 'docs/README.ja.md', locale: 'ja', imgPrefix: './workshop/' },
  { file: 'docs/README.ko.md', locale: 'ko', imgPrefix: './workshop/' },
];

const START_MARKER = '<!-- WORKSHOP_GRID_START -->';
const END_MARKER = '<!-- WORKSHOP_GRID_END -->';

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderTable(pieces, locale, imgPrefix) {
  const rows = [];
  for (let i = 0; i < pieces.length; i += 5) {
    const chunk = pieces.slice(i, i + 5);
    const cells = chunk
      .map((p) => {
        const title = p.title[locale] || p.title.en || p.id;
        const alt = escapeHtml(`${title} by ${p.author}`);
        const href = escapeHtml(p.href);
        const author = escapeHtml(p.author);
        const src = escapeHtml(`${imgPrefix}${p.cover}`);
        return [
          '    <td width="20%" align="center">',
          `      <a href="${href}"><img src="${src}" alt="${alt}" width="100%" /></a><br/>`,
          `      <sub><a href="${href}">${author}</a></sub>`,
          '    </td>',
        ].join('\n');
      })
      .join('\n');
    rows.push(`  <tr>\n${cells}\n  </tr>`);
  }
  return `${START_MARKER}\n<table>\n${rows.join('\n')}\n</table>\n${END_MARKER}`;
}

const pieces = JSON.parse(fs.readFileSync(PIECES_PATH, 'utf8'));

for (const target of TARGETS) {
  const absPath = path.join(REPO_ROOT, target.file);
  if (!fs.existsSync(absPath)) continue;
  const content = fs.readFileSync(absPath, 'utf8');
  const rendered = renderTable(pieces, target.locale, target.imgPrefix);

  let updated;
  if (content.includes(START_MARKER) && content.includes(END_MARKER)) {
    const pattern = new RegExp(`${START_MARKER}[\\s\\S]*?${END_MARKER}`);
    updated = content.replace(pattern, rendered);
  } else {
    // Replace the first <table>...</table> containing workshop/ images
    const tableRe = /<table>[\s\S]*?workshop\/[\s\S]*?<\/table>/;
    if (!tableRe.test(content)) {
      console.warn(`SKIP: No workshop table found in ${target.file}`);
      continue;
    }
    updated = content.replace(tableRe, rendered);
  }

  fs.writeFileSync(absPath, updated, 'utf8');
  console.log(`SYNCED: ${target.file} (${pieces.length} pieces)`);
}
