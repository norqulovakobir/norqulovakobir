// Reads a GitHub GraphQL contributionCalendar response on stdin and writes an
// animated line-chart SVG of weekly contributions to the path given as argv[2].
const fs = require('fs');
const path = require('path');

const outFile = process.argv[2];
const input = JSON.parse(fs.readFileSync(0, 'utf8'));
const cal = input.data.user.contributionsCollection.contributionCalendar;
const weeks = cal.weeks.map(w => ({
  date: w.contributionDays[0].date,
  n: w.contributionDays.reduce((s, d) => s + d.contributionCount, 0),
}));
const total = cal.totalContributions;

const W = 840, H = 280, x0 = 56, x1 = 812, y0 = 78, y1 = 228;
const rawMax = Math.max(1, ...weeks.map(w => w.n));
const mag = Math.pow(10, Math.floor(Math.log10(rawMax)));
const max = [1, 2, 4, 5, 10].map(m => m * mag).find(v => v >= rawMax) || rawMax;
const X = i => x0 + (i / Math.max(1, weeks.length - 1)) * (x1 - x0);
const Y = n => y1 - (n / max) * (y1 - y0);
const pts = weeks.map((w, i) => [X(i), Y(w.n)]);

// Catmull-Rom to cubic bezier, control points clamped inside the plot
const cl = y => Math.min(y1, Math.max(y0, y));
let line = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
for (let i = 0; i < pts.length - 1; i++) {
  const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
  const c1 = [p1[0] + (p2[0] - p0[0]) / 6, cl(p1[1] + (p2[1] - p0[1]) / 6)];
  const c2 = [p2[0] - (p3[0] - p1[0]) / 6, cl(p2[1] - (p3[1] - p1[1]) / 6)];
  line += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
}
const area = `${line} L${x1},${y1} L${x0},${y1} Z`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
let months = '', lastX = -100, prev = null;
weeks.forEach((w, i) => {
  const m = Number(w.date.slice(5, 7)) - 1;
  if (m !== prev && X(i) - lastX > 44 && X(i) < x1 - 16) {
    months += `<text x="${X(i).toFixed(1)}" y="${y1 + 22}" fill="#8B949E" font-size="11">${MONTHS[m]}</text>`;
    lastX = X(i);
  }
  prev = m;
});

let grid = '';
for (const v of [0, max / 2, max]) {
  const y = Y(v).toFixed(1);
  grid += `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" stroke="#21262D" stroke-width="1"${v ? ' stroke-dasharray="3 5"' : ''}/>` +
    `<text x="${x0 - 10}" y="${Number(y) + 4}" text-anchor="end" fill="#8B949E" font-size="11">${v}</text>`;
}

const last = pts[pts.length - 1];
const dur = 10, draw = 0.32;
const sans = `-apple-system,'Segoe UI',Helvetica,Arial,sans-serif`;
const mono = `'Fira Code',Consolas,'Courier New',monospace`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Weekly contributions over the last year: ${total} total">
<defs>
<linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.28"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient>
<clipPath id="reveal"><rect x="${x0 - 4}" y="${y0 - 12}" height="${y1 - y0 + 16}" width="0"><animate attributeName="width" values="0;${x1 - x0 + 8};${x1 - x0 + 8}" keyTimes="0;${draw};1" dur="${dur}s" repeatCount="indefinite"/></rect></clipPath>
</defs>
<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="14" fill="#000000" stroke="#30363D" stroke-width="1.5"/>
<text x="${x0 - 28}" y="38" fill="#FFFFFF" font-family="${sans}" font-size="16" font-weight="600">Contributions</text>
<text x="${x0 - 28}" y="57" fill="#8B949E" font-family="${sans}" font-size="12">Last 12 months, per week</text>
<text x="${x1}" y="42" text-anchor="end" fill="#FFFFFF" font-family="${sans}" font-size="26" font-weight="700">${total.toLocaleString('en-US')}</text>
<text x="${x1}" y="59" text-anchor="end" fill="#8B949E" font-family="${sans}" font-size="12">total</text>
<g font-family="${mono}">${grid}${months}</g>
<g clip-path="url(#reveal)">
<path d="${area}" fill="url(#fill)"/>
<path d="${line}" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
</g>
<g><animate attributeName="opacity" values="0;0;1;1" keyTimes="0;${draw};${draw + 0.03};1" dur="${dur}s" repeatCount="indefinite"/>
<circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="4" fill="#FFFFFF"/>
<circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="4" fill="none" stroke="#FFFFFF" stroke-width="1.5"><animate attributeName="r" values="4;14" dur="1.8s" repeatCount="indefinite"/><animate attributeName="opacity" values="0.8;0" dur="1.8s" repeatCount="indefinite"/></circle>
</g>
</svg>`;

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, svg);
console.log(`wrote ${outFile}: ${weeks.length} weeks, ${total} contributions`);
