import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { checkWords, ID_WORDS, newId, pick } from "../src/words";

test("newId makes ID_WORDS lowercase words joined by hyphens", () => {
  for (let i = 0; i < 200; i++) {
    const parts = newId().split("-");
    assert.equal(parts.length, ID_WORDS);
    for (const p of parts) assert.match(p, /^[a-z]+$/);
  }
});

test("newId is effectively unique across many draws", () => {
  const seen = new Set(Array.from({ length: 20000 }, newId));
  assert.ok(seen.size >= 19999, `unexpected collisions: ${20000 - seen.size}`); // 44 bits: ~1e-4 chance of even one
});

test("pick stays within range and covers every value", () => {
  for (const n of [2, 3, 7, 1000, 2048, 3001]) {
    for (let i = 0; i < 500; i++) {
      const v = pick(n);
      assert.ok(Number.isInteger(v) && v >= 0 && v < n);
    }
  }
  const seen = new Set(Array.from({ length: 2000 }, () => pick(5)));
  assert.equal(seen.size, 5);
});

test("pick is roughly uniform for a non power-of-two size", () => {
  const n = 3, T = 30000, c = [0, 0, 0];
  for (let i = 0; i < T; i++) c[pick(n)]++;
  for (const x of c) assert.ok(Math.abs(x - T / n) < T / n * 0.1, `skewed: ${c}`);
});

test("pick rejects values in the biased tail instead of wrapping them", () => {
  // n=3: 2**32 % 3 == 1, so 0xFFFFFFFF is the one value that must be redrawn
  const seq = [0xffffffff, 0xffffffff, 7];
  let i = 0;
  const m = mock.method(crypto, "getRandomValues", (a: Uint32Array) => {
    a[0] = seq[i++];
    return a;
  });
  try {
    assert.equal(pick(3), 7 % 3);
    assert.equal(i, 3);
  } finally {
    m.mock.restore();
  }
});

test("checkWords accepts a good list and rejects bad ones", () => {
  checkWords(["alpha", "beta"]);
  assert.throws(() => checkWords(["alpha"]), /wordlist/); // too short to be a list
  assert.throws(() => checkWords(["alpha", "alpha"]), /wordlist/); // duplicate
  assert.throws(() => checkWords(["alpha", "be-ta"]), /wordlist/); // hyphen breaks the id format
  assert.throws(() => checkWords(["alpha", "Beta"]), /wordlist/); // uppercase
  assert.throws(() => checkWords(["alpha", "b3ta"]), /wordlist/); // digit
  assert.throws(() => checkWords(["alpha", ""]), /wordlist/);
});
