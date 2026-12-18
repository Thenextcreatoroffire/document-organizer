/**
 * Обучение своей нейросети. Нужен только Node.js, видеокарта не нужна:
 *   npm run train
 * Результат: src/brain.data.ts (веса для приложения) и ml/REPORT.md (проверка).
 */
import { writeFileSync } from 'node:fs';
import { BUCKETS, docFeatures, lineFeatures } from '../src/features.ts';
import { classify, pickTitle, readDoc } from '../src/brain.ts';
import { DATE_ROLES, dateSample, FOLDER_IDS, rnd, sample, setSeed, SUBJECTS } from './data.mjs';
import { FRESH, HARD, TEST } from './test.mjs';

const DIM = 32, DOCS = 160000, LR = 0.25, DROP = 0.35;
const table = new Float32Array(BUCKETS * DIM), sq = new Float32Array(BUCKETS * DIM).fill(1e-3);
setSeed(1);
for (let i = 0; i < table.length; i++) table[i] = (rnd() - 0.5) * 0.1;
const head = (n) => ({ n, w: Float32Array.from({ length: n * DIM }, () => (rnd() - 0.5) * 0.1), b: new Float32Array(n), sw: new Float32Array(n * DIM).fill(1e-2), sb: new Float32Array(n).fill(1e-2) });
const H = { folder: head(FOLDER_IDS.length), subject: head(SUBJECTS.length), title: head(2), date: head(DATE_ROLES.length) };

const v = new Float32Array(DIM), g = new Float32Array(DIM);
/** Один шаг: посчитать ответ, сравнить с верным и чуть подвинуть веса */
function step(all, tasks, lr) {
  const f = all.length > 6 ? all.filter(() => rnd() > DROP) : all;
  if (!f.length) return 0;
  const k = 1 / Math.sqrt(f.length);
  v.fill(0); g.fill(0);
  for (const b of f) for (let i = 0; i < DIM; i++) v[i] += table[b * DIM + i];
  for (let i = 0; i < DIM; i++) v[i] *= k;
  let loss = 0;
  for (const [h, y, weight] of tasks) {
    const z = new Float64Array(h.n);
    let top = -1e9, sum = 0;
    for (let c = 0; c < h.n; c++) { let s = h.b[c]; for (let i = 0; i < DIM; i++) s += h.w[c * DIM + i] * v[i]; z[c] = s; if (s > top) top = s; }
    for (let c = 0; c < h.n; c++) { z[c] = Math.exp(z[c] - top); sum += z[c]; }
    loss -= Math.log(z[y] / sum + 1e-9) * weight;
    for (let c = 0; c < h.n; c++) {
      // Сглаживание: модель не должна быть уверена на 100%
      const d = (z[c] / sum - (c === y ? 0.95 : 0.05 / (h.n - 1))) * weight;
      for (let i = 0; i < DIM; i++) {
        const j = c * DIM + i, gr = d * v[i] + 1e-5 * h.w[j];
        g[i] += d * h.w[j];
        h.sw[j] += gr * gr; h.w[j] -= (lr * gr) / Math.sqrt(h.sw[j]);
      }
      h.sb[c] += d * d; h.b[c] -= (lr * d) / Math.sqrt(h.sb[c]);
    }
  }
  for (const b of f) for (let i = 0; i < DIM; i++) { const j = b * DIM + i, gr = g[i] * k; sq[j] += gr * gr; table[j] -= (lr * gr) / Math.sqrt(sq[j]); }
  return loss;
}

const t0 = Date.now();
let sum = 0;
for (let n = 1; n <= DOCS; n++) {
  const lr = LR * (1 - n / DOCS) + 0.01, d = sample();
  const tasks = [[H.folder, d.folder, 1]];
  if (d.sub >= 0) tasks.push([H.subject, d.sub, 0.5]);
  sum += step(docFeatures(d.name, d.lines.map((l) => l[0]).join('\n')), tasks, lr);
  if (d.lines.length) { const [t, k] = d.lines[Math.floor(rnd() * d.lines.length)]; step(lineFeatures(t, 'line'), [[H.title, k, 1]], lr); const good = d.lines.find((l) => l[1]); if (good) step(lineFeatures(good[0], 'line'), [[H.title, 1, 1]], lr); }
  const [ctx, role] = dateSample();
  step(lineFeatures(ctx, 'date'), [[H.date, role, 1]], lr);
  if (n % 40000 === 0) { console.log(`${n} документов, ошибка ${(sum / 10000).toFixed(3)}, ${((Date.now() - t0) / 1000).toFixed(0)} с`); sum = 0; }
}

/* ---------- сжатие: каждое число в 1 байт ---------- */
let max = 0;
const sorted = Float32Array.from(table, Math.abs).sort();
max = sorted[Math.floor(sorted.length * 0.9995)];
const scale = max / 127;
const out = (h, classes) => ({ classes, w: [...h.w].map((x) => +x.toFixed(3)), b: [...h.b].map((x) => +x.toFixed(3)) });
const model = {
  dim: DIM, scale, table: Int8Array.from(table, (x) => Math.max(-127, Math.min(127, Math.round(x / scale)))),
  heads: { folder: out(H.folder, FOLDER_IDS), subject: out(H.subject, SUBJECTS), title: out(H.title, ['other', 'title']), date: out(H.date, DATE_ROLES) },
};

/* ---------- проверка ---------- */
let own = 0; const N = 2000; setSeed(99991);
for (let i = 0; i < N; i++) { const d = sample(); own += classify(model, 'folder', readDoc(model, d.name, d.lines.map((l) => l[0]).join('\n')))[0].name === FOLDER_IDS[d.folder]; }
let ok = 0, sub = 0, subAll = 0, title = 0, titleAll = 0; const bad = [];
for (const [folder, name, text, subject, want] of TEST) {
  const vec = readDoc(model, name, text), [best, next] = classify(model, 'folder', vec);
  if (best.name === folder) ok++; else bad.push(`- ${name}: ждали **${folder}**, ответ ${best.name} (${best.p.toFixed(2)}), затем ${next.name} (${next.p.toFixed(2)})`);
  if (subject) { subAll++; const s = classify(model, 'subject', vec)[0].name; if (s === subject) sub++; else bad.push(`- ${name}: предмет **${subject}**, ответ ${s || 'нет'}`); }
  if (want) { titleAll++; const t = pickTitle(model, text).line; if (t.toLowerCase().includes(want.toLowerCase())) title++; else bad.push(`- ${name}: заголовок «${t}», ждали «…${want}…»`); }
}
let hard = 0, sure = 0, sureOk = 0;
for (const [folder, name, text] of HARD) {
  const [best, next] = classify(model, 'folder', readDoc(model, name, text));
  if (best.p >= 0.5) { sure++; if (best.name === folder) sureOk++; }
  if (best.name === folder) hard++; else bad.push(`- трудный ${name}: ждали **${folder}**, ответ ${best.name} (${best.p.toFixed(2)}), затем ${next.name} (${next.p.toFixed(2)})`);
}
let fresh = 0, fs = 0, fsOk = 0;
for (const [folder, name, text] of FRESH) {
  const [best, next] = classify(model, 'folder', readDoc(model, name, text));
  if (best.p >= 0.5) { fs++; if (best.name === folder) fsOk++; }
  if (best.name === folder) fresh++; else bad.push(`- новый ${name}: ждали **${folder}**, ответ ${best.name} (${best.p.toFixed(2)}), затем ${next.name} (${next.p.toFixed(2)})`);
}
const pc = (a, b) => `${a} из ${b} (${Math.round((100 * a) / b)}%)`;
const report = `# Проверка модели

Документы для проверки придуманы вручную и в обучении не участвуют (\`ml/test.mjs\`). Это не настоящие сканы, поэтому на твоих файлах точность может быть другой.

| | |
| --- | --- |
| Папка | ${pc(ok, TEST.length)} |
| Папка, новый набор (не просматривался при доработке) | ${pc(fresh, FRESH.length)} |
| Новый набор, где модель уверена | ${pc(fsOk, fs)} |
| Папка, трудный набор (по нему дорабатывался генератор) | ${pc(hard, HARD.length)} |
| Трудный набор, где модель уверена | ${pc(sureOk, sure)} |
| Предмет | ${pc(sub, subAll)} |
| Строка с названием | ${pc(title, titleAll)} |
| Папка на новых документах из генератора | ${pc(own, N)} |
| Размер весов | ${Math.round(model.table.length / 1024)} КБ |
| Обучение | ${DOCS} документов, ${((Date.now() - t0) / 1000).toFixed(0)} с |

## Ошибки

${bad.join('\n') || 'Нет'}
`;
console.log(report);
if (!process.argv.includes('--dry')) {
  writeFileSync(new URL('./REPORT.md', import.meta.url), report);
  writeFileSync(new URL('../src/brain.data.ts', import.meta.url), `// Создано командой npm run train. Руками не менять.\nexport const dim = ${DIM};\nexport const scale = ${scale};\nexport const heads = ${JSON.stringify(model.heads)};\nexport const table = '${Buffer.from(model.table.buffer).toString('base64')}';\n`);
}
