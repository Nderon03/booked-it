// Minimal, dependency-free reader for Wikipedia "wikitable" HTML (handles rowspan/colspan).
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—' };
export function decode(s) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
}
export function cellText(h) {
  return decode(
    h
      .replace(/<style[\s\S]*?<\/style>/g, '')
      .replace(/<sup[\s\S]*?<\/sup>/g, '')
      .replace(/<span[^>]*sortkey[^>]*>[\s\S]*?<\/span>/g, '')
      .replace(/<span[^>]*display:\s*none[^>]*>[\s\S]*?<\/span>/g, '')
      .replace(/<br\s*\/?>/g, '\n')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/[ \t\u00a0\u200a\u200b]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}
export function cellLinks(h) {
  return [...h.replace(/<sup[\s\S]*?<\/sup>/g, '').matchAll(/<a [^>]*href="(?:https:\/\/en\.wikipedia\.org)?\/wiki\/([^"#?]+)"[^>]*>([\s\S]*?)<\/a>/g)]
    .map((m) => ({ page: decodeURIComponent(m[1]).replace(/_/g, ' '), text: cellText(m[2]) }))
    .filter((l) => !/^(File|Help|Category|Template|Wikipedia|Special):/.test(l.page));
}

/** All wikitables in the page, each with the nearest heading before it and a grid of cells. */
export function tables(html) {
  const out = [];
  const re = /<table class="[^"]*wikitable[^"]*"[\s\S]*?<\/table>/g;
  let m;
  while ((m = re.exec(html))) {
    const before = html.slice(0, m.index);
    const heads = [...before.matchAll(/<h([234])[^>]*id="([^"]+)"/g)];
    const heading = heads.length ? decodeURIComponent(heads[heads.length - 1][2]).replace(/_/g, ' ') : '';
    out.push({ heading, rows: grid(m[0]) });
  }
  return out;
}

function grid(t) {
  const rows = [];
  const pending = []; // pending[col] = { cell, left }
  for (const tr of t.match(/<tr[\s\S]*?<\/tr>/g) ?? []) {
    const cells = [...tr.matchAll(/<(t[hd])([^>]*)>([\s\S]*?)(?=<t[hd][\s>]|<\/tr>)/g)];
    const row = [];
    let col = 0;
    const take = () => {
      while (pending[col] && pending[col].left > 0) {
        row[col] = pending[col].cell;
        pending[col].left--;
        col++;
      }
    };
    for (const [, tag, attrs, inner] of cells) {
      take();
      const span = +(attrs.match(/colspan="?(\d+)/)?.[1] ?? 1);
      const rspan = +(attrs.match(/rowspan="?(\d+)/)?.[1] ?? 1);
      const body = inner.replace(/<\/t[hd]>\s*$/, '');
      const cell = { th: tag === 'th', text: cellText(body), links: cellLinks(body), html: body };
      for (let i = 0; i < span; i++) {
        row[col] = cell;
        if (rspan > 1) pending[col] = { cell, left: rspan - 1 };
        col++;
      }
    }
    take();
    // trailing rowspans
    for (let c = col; c < pending.length; c++) if (pending[c] && pending[c].left > 0) { row[c] = pending[c].cell; pending[c].left--; }
    rows.push(row);
  }
  return rows;
}

/** Index of the first column whose header text matches. */
export function col(rows, re) {
  for (const r of rows.slice(0, 3)) {
    const i = r.findIndex((c) => c && c.th && re.test(c.text));
    if (i >= 0) return i;
  }
  return -1;
}
export const isHeader = (r) => r.every((c) => !c || c.th);
