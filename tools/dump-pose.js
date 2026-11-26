// Dumps an exercise's pose at 21 phases, to confirm a change leaves a locked exercise untouched.
const dir = process.argv[2], key = process.argv[3] || 'jalon-abierto';
require(dir + '/body.js'); require(dir + '/kin.js'); require(dir + '/data.js');
const K = globalThis.KIN, ex = globalThis.ATLAS_DATA.exercises[key], prep = K.prepare(ex.kin), out = [];
const r = (a) => a.map((x) => +x.toFixed(6));
for (let i = 0; i <= 20; i++) {
  const p = K.pose(i / 20, prep), row = { s: i / 20, lean: +p.lean.toFixed(6), bar: r(p.bar) };
  for (const sd of [-1, 1]) { const q = p.sides[sd]; row[sd] = { G: r(q.G), S: r(q.S), E: r(q.E), W: r(q.W), sc: Object.keys(q.sc).map((k) => r(q.sc[k])) }; }
  out.push(row);
}
console.log(JSON.stringify(out));
