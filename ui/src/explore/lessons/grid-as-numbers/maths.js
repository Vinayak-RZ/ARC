/** The admittance matrix of `n` towns. lines: [from, to, strength]. Strength is the size of the admittance, per unit. */
export function ybus(n, lines) {
  const y = Array.from({ length: n }, () => Array(n).fill(0));
  for (const [a, b, s] of lines) {
    y[a][a] += s;
    y[b][b] += s;
    y[a][b] -= s;
    y[b][a] -= s;
  }
  return y;
}

/** Step 1: three towns. Only the line between A and B changes. */
export const three = (ab) => ybus(3, [[0, 1, ab], [1, 2, 3], [0, 2, 2]]);

/** Step 2: n towns (even), each joined to its two neighbours and to the one opposite. */
export const ringLines = (n) => [...Array.from({ length: n }, (_, i) => [i, (i + 1) % n, 1]), ...Array.from({ length: n / 2 }, (_, i) => [i, i + n / 2, 1])];
export const filled = (n) => ybus(n, ringLines(n)).flat().filter((v) => v !== 0).length;
export const empty = (n) => 1 - filled(n) / (n * n);

/** Step 3: A, B and C meet at a junction where nobody lives. Remove a town, keep what the others feel (Kron). */
export function forget(y, k) {
  const keep = y.map((_, i) => i).filter((i) => i !== k);
  return keep.map((i) => keep.map((j) => y[i][j] - (y[i][k] * y[k][j]) / y[k][k]));
}
export const STAR = [6, 3, 3];
export const MESH = forget(ybus(4, STAR.map((s, i) => [i, 3, s])), 3);
export const DIRECT = -MESH[0][1];
