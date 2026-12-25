// الكاتب: Kamal Sroor (https://github.com/kamalsroor1)
// node --test
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
for (const f of ['track', 'car', 'brain', 'evolution', 'parking/lot', 'parking/pretrained']) require(path.join(__dirname, '..', 'js', f + '.js'));
const { AM } = globalThis, { PARK } = AM;
const run = (heat) => { while (!heat.done) heat.step(); return heat; };

test('كل مستوى ينفع يتركن: المكان فاضي، والبداية مش جوه حاجة', () => {
  const rng = AM.makeRng(7);
  for (const level of PARK.LEVELS) {
    const { x, y, a } = level.target;
    assert.ok(!new PARK.Car(level, { x, y, a }).hits(), `${level.id}: المكان نفسه فيه عائق`);
    for (let i = 0; i < 200; i++) assert.ok(!new PARK.Car(level, level.start(rng)).hits(), `${level.id}: بداية جوه عائق`);
  }
});

test('الحساس بيقيس صح، والتصادم متوافق معاه', () => {
  const wall = { kind: 'wall', x: 5, y: 0, a: 0, l: 1, w: 6, c: 1, s: 0, reach: Math.hypot(1, 6) / 2 }, level = { obstacles: [wall] };
  assert.ok(Math.abs(PARK.ray(level, 0, 0, 0) - 4.5) < 1e-6);
  assert.equal(PARK.ray(level, 0, 0, Math.PI), PARK.RANGE);
  assert.ok(PARK.overlap({ x: 2.5, y: 0, angle: 0 }, wall));
  assert.ok(!PARK.overlap({ x: 2.3, y: 0, angle: 0 }, wall));
  assert.ok(!PARK.overlap({ x: 3.5, y: 0, angle: Math.PI / 2 }, wall)); // بالعرض: محتاجة 90 سم بس
});

test('الركنة متتحسبش غير لما تقف مظبوطة جوه المكان', () => {
  const level = PARK.LEVELS[0], { x, y, a } = level.target, stop = (at) => { const c = new PARK.Car(level, at); for (let i = 0; i < 30 && c.alive; i++) c.step(0, 0); return c.parked; };
  assert.ok(stop({ x, y, a }));
  assert.ok(!stop({ x: x + 0.6, y, a }), 'بعيد بالعرض');
  assert.ok(!stop({ x, y, a: a + 0.3 }), 'مايل');
  assert.ok(!stop({ x, y, a: a + Math.PI }), 'معكوس');
});

test('دقة الركنة: 100% في النص، وبتقل مع البعد والميل، وصفر لو معكوسة', () => {
  const level = PARK.LEVELS[0], { x, y, a } = level.target, fit = (at) => PARK.fit(new PARK.Car(level, at)), near = (v, w) => assert.ok(Math.abs(v - w) < 1e-6, `${v} مش ${w}`);
  near(fit({ x, y, a }), 1);
  near(fit({ x: x + 0.45, y, a }), 0.75); // المكان باصص لفوق، فالـ x هنا بالعرض: 45 سم من 180
  near(fit({ x, y: y + 1.05, a }), 0.75); // 105 سم من 420
  near(fit({ x: x + 3, y, a }), 0);
  near(fit({ x, y, a: a + Math.PI }), 0);
  near(fit({ x, y, a: a + Math.PI / 2 - 1e-9 }), 1.8 / 4.2);
  assert.ok(fit({ x, y, a: a + 0.1 }) < 0.95 && fit({ x, y, a: a + 0.1 }) > 0.85);
});

test('بيتعلم المستويات التمانية بالترتيب من الصفر', () => {
  const evo = new AM.Evolution(80, AM.makeRng(1), AM.genomeSize(PARK.LAYERS)), rng = AM.makeRng(100);
  for (const level of PARK.LEVELS) {
    let ok = false, study = [];
    for (let g = 0; g < 160 && !ok; g++) {
      const scores = run(PARK.round(level, evo.genomes, rng, study)).scores(), best = Math.max(...scores), champion = evo.genomes[scores.indexOf(best)];
      evo.evolve(scores);
      study = [];
      if (best < 1.5) continue;
      const exam = run(PARK.exam(level, champion, rng));
      ok = exam.parked === PARK.EXAM_CARS;
      study = exam.cars.filter((c) => !c.parked).map((c) => c.start);
    }
    assert.ok(ok, `منجحش في ${level.id}`);
  }
});

test('العقول الجاهزة بتركن 9 من كل 10 على الأقل', () => {
  const rng = AM.makeRng(2026);
  for (const level of PARK.LEVELS) {
    const heat = run(new PARK.Heat(level, [Float32Array.from(AM.PARKED[level.id].genome)], Array.from({ length: 100 }, () => level.start(rng))));
    assert.ok(heat.parked >= 90, `${level.id}: ركن ${heat.parked} من 100`);
  }
});
