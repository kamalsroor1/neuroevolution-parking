// الكاتب: Kamal Sroor (https://github.com/kamalsroor1)
// بيدرّب عقل جاهز لكل مستوى ركنة ويكتبهم في js/parking/pretrained.js
// التشغيل: node tools/train-park.js [seed]
const fs = require('fs'), path = require('path');
for (const f of ['track', 'car', 'brain', 'evolution', 'parking/lot']) require(path.join(__dirname, '../js', f));
const AM = globalThis.AM, { PARK } = AM, SIZE = 80, CHECKS = 200, NEED = 0.97;
const seed = +process.argv[2] || 1, rng = AM.makeRng(seed + 99), evo = new AM.Evolution(SIZE, AM.makeRng(seed), AM.genomeSize(PARK.LAYERS));

// بيتجرّب بالأرقام المتقرّبة اللي هتتكتب في الملف، من أماكن كتير
const packed = (g) => Array.from(g, (v) => +v.toFixed(3));
function rate(level, genome) {
  const heat = new PARK.Heat(level, [Float32Array.from(genome)], Array.from({ length: CHECKS }, () => level.start(rng)));
  while (!heat.done) heat.step();
  return heat.parked / CHECKS;
}

const out = {};
for (const level of PARK.LEVELS) {
  let best = { rate: 0 }, study = [];
  for (let n = 1; n <= 400 && best.rate < NEED; n++) {
    const heat = PARK.round(level, evo.genomes, rng, study);
    while (!heat.done) heat.step();
    const scores = heat.scores(), top = Math.max(...scores), champion = evo.genomes[scores.indexOf(top)];
    evo.evolve(scores);
    study = [];
    if (top < 1.5) continue;
    const exam = PARK.exam(level, champion, rng);
    while (!exam.done) exam.step();
    study = exam.cars.filter((c) => !c.parked).map((c) => c.start);
    if (study.length) continue;
    const genome = packed(champion), r = rate(level, genome);
    if (r > best.rate) best = { rate: r, generation: evo.generation - 1, gens: n, genome };
  }
  console.log(level.id, 'generations here', best.gens, 'success', best.rate);
  if (!best.genome) process.exit(1);
  out[level.id] = { generation: best.generation, rate: best.rate, genome: best.genome };
}
fs.writeFileSync(path.join(__dirname, '../js/parking/pretrained.js'), `// الكاتب: Kamal Sroor (https://github.com/kamalsroor1)\n// متولّد من tools/train-park.js، متعدلوش بإيدك\n(globalThis.AM = globalThis.AM || {}).PARKED = ${JSON.stringify(out)};\n`);
