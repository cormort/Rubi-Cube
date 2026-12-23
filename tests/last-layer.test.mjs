// 執行：node --test tests/*.test.mjs
// 直接從 index.html 取出轉動引擎與公式庫，窮舉驗證「頂層公式解」。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const cut = (from, to) => {
  const a = html.indexOf(from), b = html.indexOf(to, a);
  assert.ok(a >= 0 && b > a, `index.html 找不到區段：${from}`);
  return html.slice(a, b);
};
const T = new Function(`
  const FACES = ['U','R','F','D','L','B'];
  ${cut('const I = () =>', '// 2. 狀態管理')}
  ${cut('function inverseMove', '// 7. 畫布渲染')}
  ${cut('const NORMAL_TO_FACE', 'function renderOLLSvg')}
  ${cut('const AUFS =', "$('lastLayerBtn')")}
  return { slotList, slots, inverseMove, expandExtendedAlg, simulateMoves, AUFS,
           OLL_CASES, PLL_CASES, PLL_WITH_SKIP, findLastLayerStep };
`)();

const { slotList, slots, simulateMoves, expandExtendedAlg: expand, AUFS } = T;
// 貼紙以面名表示：復原時每格等於自己的面
const start = Object.fromEntries(slotList.map(id => [id, id[0]]));
const key = st => slotList.map(id => st[id]).join('');
const isSolved = st => key(st) === key(start);
const topDone = st => [0, 1, 2, 3, 4, 5, 6, 7, 8].every(i => st['U' + i] === 'U');
const inverse = alg => expand(alg).reverse().map(T.inverseMove);

const pllStates = new Map();
for (const p of T.PLL_WITH_SKIP) for (const a of AUFS) for (const b of AUFS) {
  const st = simulateMoves([...expand(b), ...inverse(p.algs[0]), ...expand(a)], start);
  pllStates.set(key(st), st);
}

test('公式庫：57 OLL、21 PLL 不重複，且都不破壞底兩層', () => {
  assert.equal(new Set(T.OLL_CASES.map(c => [...c.sigByAUF].sort()[0])).size, 57);
  assert.equal(new Set(T.PLL_CASES.map(c => c.pllCanon)).size, 21);
  for (const c of [...T.OLL_CASES, ...T.PLL_CASES]) for (const alg of c.algs) {
    const st = simulateMoves(expand(alg), start);
    assert.ok(slotList.every(id => slots[id].p[1] < 0 || st[id] === id[0]), `${c.id}: ${alg}`);
  }
});

test('頂層公式解：57 種 OLL × 288 種頂層排列全部解得開', () => {
  assert.equal(pllStates.size, 288);
  const ollCache = new Map(), pllCache = new Map();
  const memo = (cache, k, make) => { if (!cache.has(k)) cache.set(k, make()); return cache.get(k); };
  const failed = {};
  let ok = 0;
  for (const c of T.OLL_CASES) for (const pllSt of pllStates.values()) {
    const st = simulateMoves(inverse(c.algs[0]), pllSt);
    // OLL 的選擇只看 U 色貼紙，所以可依題型快取
    const oll = memo(ollCache, c.id, () => T.findLastLayerStep(st, T.OLL_CASES, topDone));
    const mid = simulateMoves(expand(oll.alg), st);
    const pll = memo(pllCache, key(mid), () => T.findLastLayerStep(mid, T.PLL_WITH_SKIP, isSolved));
    // 與按鈕相同：串成一條公式後再展開
    const full = pll && [`(${oll.alg})`, pll.alg && `(${pll.alg})`].filter(Boolean).join(' ');
    if (full && isSolved(simulateMoves(expand(full), st))) ok++;
    else failed[c.id] = (failed[c.id] || 0) + 1;
  }
  assert.deepEqual(failed, {});
  assert.equal(ok, 57 * 288);
});
