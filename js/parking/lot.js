// الكاتب: Kamal Sroor (https://github.com/kamalsroor1)
// ساحة الركن: المستويات، فيزيا العربية على السرعات البطيئة، الحساسات والتصادم.
// كل المقاسات بالمتر، والزاوية 0 = يمين الشاشة وبتزيد مع عقارب الساعة (زي السباق).
(function (root) {
  const AM = (root.AM = root.AM || {});
  const PARK = (AM.PARK = {});
  const R = Math.PI / 180, EAST = 0, SOUTH = 90 * R, NORTH = -90 * R;

  PARK.DT = 1 / 30;
  PARK.CAR = { l: 4.2, w: 1.8, axle: 1.3 };
  PARK.LIMIT = { x: 18, y: 12 };
  PARK.RANGE = 8;
  // الركنة سليمة لما: السنتر قريب، والعربية معدولة، وواقفة شوية
  PARK.OK = { along: 0.5, side: 0.35, angle: 8 * R, speed: 0.25, hold: 0.4 };

  PARK.SENSORS = [
    { angle: 0, name: 'قدام' }, { angle: 40 * R, name: 'قدام يمين' }, { angle: 90 * R, name: 'يمين' }, { angle: 140 * R, name: 'ورا يمين' },
    { angle: 180 * R, name: 'ورا' }, { angle: -140 * R, name: 'ورا شمال' }, { angle: -90 * R, name: 'شمال' }, { angle: -40 * R, name: 'قدام شمال' },
  ];
  PARK.INPUTS = PARK.SENSORS.map((s) => s.name).concat(['المكان بالطول', 'المكان بالعرض', 'الميل', 'الاتجاه', 'السرعة']);
  PARK.LAYERS = [PARK.INPUTS.length, 9, 2];

  /* ---------- المستويات ---------- */

  const car = (x, y, a) => ({ kind: 'car', x, y, a, l: PARK.CAR.l, w: PARK.CAR.w });
  const block = (kind, x, y, l, w) => ({ kind, x, y, a: 0, l, w });
  // صف أماكن عمودي: بيملى كل الأماكن إلا الفاضي
  const row = (y, a, empty, from = -6, to = 6) => {
    const out = [];
    for (let i = from; i <= to; i++) if (!empty.includes(i)) out.push(car(i * 2.7, y, a));
    return out;
  };
  const jitter = (x, y, a, dx, dy, da) => (rng) => ({ x: x + (rng() * 2 - 1) * dx, y: y + (rng() * 2 - 1) * dy, a: a + (rng() * 2 - 1) * da });

  PARK.LEVELS = [
    {
      id: 'straight', name: 'ادخل عدل', hint: 'المكان قدامك وفاضي من الجنبين', theme: 'day',
      target: { x: 0, y: -6, a: NORTH }, time: 10, slots: { kind: 'perp', y: -6, from: -6, to: 6 },
      obstacles: row(-6, NORTH, [-2, -1, 0, 1, 2]), start: jitter(0, 5, NORTH, 1.6, 1, 12 * R),
    },
    {
      id: 'between', name: 'بين عربيتين', hint: 'عربية على اليمين وعربية على الشمال', theme: 'day',
      target: { x: 0, y: -6, a: NORTH }, time: 11, slots: { kind: 'perp', y: -6, from: -6, to: 6 },
      obstacles: row(-6, NORTH, [0]), start: jitter(0, 5, NORTH, 3, 1, 22 * R),
    },
    {
      id: 'turn', name: 'لف وادخل', hint: 'جاي من الممر ولازم تلف 90 درجة', theme: 'day',
      target: { x: 2.7, y: -6.2, a: NORTH }, time: 12, slots: { kind: 'perp', y: -6.2, from: -6, to: 6 },
      obstacles: row(-6.2, NORTH, [1]).concat(row(7.6, SOUTH, [])), start: jitter(-7, 1.2, EAST, 1.6, 0.7, 8 * R),
    },
    {
      id: 'angled', name: 'ركنة مايلة', hint: 'الأماكن مايلة 50 درجة', theme: 'sunset',
      target: { x: 1.6, y: -5.6, a: -50 * R }, time: 12, slots: { kind: 'angled', y: -5.6, gap: 3.5, from: -4, to: 4, shift: 1.6 },
      obstacles: [-4, -3, -2, -1, 1, 2, 3, 4].map((i) => car(1.6 + i * 3.5, -5.6, -50 * R)).concat(row(7.6, SOUTH, [])),
      start: jitter(-9, 1.2, EAST, 1.6, 0.8, 8 * R),
    },
    {
      id: 'garage', name: 'الجراج', hint: 'لف حوالين العمود واركن بين حيطتين', theme: 'garage',
      target: { x: 9.4, y: -6.4, a: NORTH }, time: 16, slots: { kind: 'garage', y: -6.4, x: 9.4 },
      obstacles: [
        block('wall', 0, -10.2, 36, 0.5), block('wall', 0, 10.2, 36, 0.5), block('wall', -14.8, 0, 0.5, 21), block('wall', 14.8, 0, 0.5, 21),
        block('wall', 7.6, -7.4, 0.35, 5.2), block('wall', 11.2, -7.4, 0.35, 5.2), block('column', 1.6, -1.8, 0.9, 0.9), block('column', 1.6, 7.4, 0.9, 0.9), block('column', -6.4, 0.4, 0.9, 0.9),
        car(4.6, -7.4, NORTH), car(1.7, -7.4, SOUTH), car(-1.2, -7.4, NORTH), car(-7, -7.4, NORTH), car(8.4, 7.6, SOUTH), car(11.4, 7.6, NORTH),
      ],
      start: jitter(-5, 4.2, EAST, 1, 0.7, 7 * R),
    },
    {
      id: 'reverse', name: 'ادخل بضهرك', hint: 'المارشدير: الضهر يدخل الأول', theme: 'day',
      target: { x: -1.35, y: -6.2, a: SOUTH }, time: 14, slots: { kind: 'perp', y: -6.2, from: -6, to: 6, shift: -1.35 },
      obstacles: [-6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6].map((i) => car(-1.35 + i * 2.7, -6.2, i % 2 ? SOUTH : NORTH)).concat(row(7.6, SOUTH, [])),
      start: jitter(4.6, 0.2, EAST, 0.9, 0.6, 7 * R),
    },
    {
      id: 'parallel', name: 'ركنة الصف', hint: 'جنب الرصيف بين عربيتين، والمكان واسع', theme: 'street',
      target: { x: 0, y: -5, a: EAST }, time: 14, slots: { kind: 'para', y: -5, gap: 7.4 },
      obstacles: [car(-11.3, -5, EAST), car(-5.9, -5, EAST), car(5.9, -5, EAST), car(11.3, -5, EAST), block('curb', 0, -6.45, 36, 0.5)],
      start: jitter(6, -2.2, EAST, 0.8, 0.25, 4 * R),
    },
    {
      id: 'tight', name: 'صف ضيق', hint: 'نفس ركنة الصف بس المكان أطول من العربية بمتر ونص', theme: 'street',
      target: { x: 0, y: -5, a: EAST }, time: 16, slots: { kind: 'para', y: -5, gap: 5.9 },
      obstacles: [car(-10.3, -5, EAST), car(-5.05, -5, EAST), car(5.05, -5, EAST), car(10.3, -5, EAST), block('curb', 0, -6.45, 36, 0.5)],
      start: jitter(5.4, -2.3, EAST, 0.6, 0.2, 3 * R),
    },
  ];
  PARK.level = (id) => PARK.LEVELS.find((l) => l.id === id);

  // قلب وحسابات كل عائق مرة واحدة
  for (const level of PARK.LEVELS) for (const o of level.obstacles) { o.c = Math.cos(o.a); o.s = Math.sin(o.a); o.reach = Math.hypot(o.l, o.w) / 2; }

  /* ---------- العربية ---------- */

  const MAX_STEER = 36 * R, STEER_RATE = 2.4, FWD = 3.2, BACK = 2.4, ACCEL = 4.5;
  const squash = (v, k) => (v / (Math.abs(v) + k) + 1) / 2; // حساس جداً جنب الصفر، وبيهدى بعيد

  class ParkCar {
    constructor(level, start) {
      this.level = level;
      this.start = start;
      this.inputs = new Float32Array(PARK.INPUTS.length);
      this.rays = new Float32Array(PARK.SENSORS.length);
      this.reset();
    }

    reset() {
      const { x, y, a } = this.start;
      Object.assign(this, { x, y, angle: a, speed: 0, wheel: 0, steer: 0, pedal: 0, time: 0, hold: 0, idle: 0, fit: 0, alive: true, parked: false, crashed: false, spin: 0, ox: x, oy: y, oa: a });
      this.error();
      this.first = this.miss;
      this.best = this.miss;
    }

    // مكان الهدف بالنسبة للعربية
    error() {
      const { target } = this.level, c = Math.cos(this.angle), s = Math.sin(this.angle);
      const dx = target.x - this.x, dy = target.y - this.y;
      this.ahead = dx * c + dy * s;
      this.right = -dx * s + dy * c;
      this.tilt = Math.atan2(Math.sin(target.a - this.angle), Math.cos(target.a - this.angle));
      this.far = Math.hypot(dx, dy);
      this.miss = this.far + 2.2 * Math.abs(this.tilt) * Math.min(1, 3 / (this.far + 1));
    }

    sense() {
      const { rays, inputs } = this, n = rays.length;
      for (let i = 0; i < n; i++) {
        rays[i] = PARK.ray(this.level, this.x, this.y, this.angle + PARK.SENSORS[i].angle);
        inputs[i] = rays[i] / PARK.RANGE;
      }
      this.error();
      inputs[n] = squash(this.ahead, 2.5);
      inputs[n + 1] = squash(this.right, 2.5);
      inputs[n + 2] = (Math.sin(this.tilt) + 1) / 2;
      inputs[n + 3] = (Math.cos(this.tilt) + 1) / 2;
      inputs[n + 4] = (this.speed / FWD + 1) / 2;
      return inputs;
    }

    step(steer, pedal) {
      const dt = PARK.DT, h = PARK.CAR.axle;
      this.ox = this.x; this.oy = this.y; this.oa = this.angle;
      this.time += dt;
      this.steer = steer;
      this.pedal = Math.abs(pedal) < 0.08 ? 0 : pedal;
      const want = steer * MAX_STEER, turn = STEER_RATE * dt;
      this.wheel += Math.max(-turn, Math.min(turn, want - this.wheel));
      const v = this.pedal * (this.pedal > 0 ? FWD : BACK), push = ACCEL * dt;
      this.speed += Math.max(-push, Math.min(push, v - this.speed));
      // العربية بتلف حوالين العجل اللي ورا
      let rx = this.x - Math.cos(this.angle) * h, ry = this.y - Math.sin(this.angle) * h;
      rx += Math.cos(this.angle) * this.speed * dt;
      ry += Math.sin(this.angle) * this.speed * dt;
      this.angle += (this.speed / (h * 2)) * Math.tan(this.wheel) * dt;
      this.x = rx + Math.cos(this.angle) * h;
      this.y = ry + Math.sin(this.angle) * h;
      this.spin += (this.speed * dt) / 0.33;
      this.error();
      this.best = Math.min(this.best, this.miss);
      const ok = PARK.OK, inside = Math.abs(this.ahead) < ok.along && Math.abs(this.right) < ok.side && Math.abs(this.tilt) < ok.angle;
      this.inside = inside;
      this.idle = Math.abs(this.speed) < 0.12 && !inside ? this.idle + dt : 0;
      this.hold = inside && Math.abs(this.speed) < ok.speed ? this.hold + dt : 0;
      if (this.hold >= ok.hold) { this.parked = true; this.alive = false; this.fit = PARK.fit(this); }
    }

    hits() {
      return Math.abs(this.x) > PARK.LIMIT.x || Math.abs(this.y) > PARK.LIMIT.y || this.level.obstacles.some((o) => PARK.overlap(this, o));
    }

    // من 0 لـ 1 على حسب القرب والميل، وفوق الـ 1.5 لو ركن (الأدق أحسن، وبعده الأسرع)
    score() {
      if (this.parked) return 1.5 + 0.35 * this.fit + 0.15 * (1 - this.time / this.level.time);
      const grade = (m) => 0.6 * (1 - Math.min(1, m / this.first)) + 0.4 / (1 + m * 1.5);
      return (grade(this.miss) * 0.7 + grade(this.best) * 0.3) * (this.crashed ? 0.75 : 1);
    }
  }

  // دقة الركنة من 0 لـ 1: قد إيه من جسم العربية فوق المكان المظبوط بالظبط (في النص ومعدولة)
  PARK.fit = function (car) {
    if (Math.abs(car.tilt) > Math.PI / 2) return 0; // معكوسة
    const hl = PARK.CAR.l / 2, hw = PARK.CAR.w / 2, c = Math.cos(car.tilt), s = Math.sin(car.tilt);
    let shape = [[hl, hw], [-hl, hw], [-hl, -hw], [hl, -hw]].map(([x, y]) => [car.ahead + x * c - y * s, car.right + x * s + y * c]);
    for (const [axis, side, edge] of [[0, 1, hl], [0, -1, hl], [1, 1, hw], [1, -1, hw]]) {
      const next = [], out = (p) => p[axis] * side - edge;
      shape.forEach((p, i) => {
        const q = shape[(i + 1) % shape.length], a = out(p), b = out(q);
        if (a <= 0) next.push(p);
        if (a * b < 0) next.push([p[0] + ((q[0] - p[0]) * a) / (a - b), p[1] + ((q[1] - p[1]) * a) / (a - b)]);
      });
      shape = next;
    }
    const area = shape.reduce((sum, p, i) => { const q = shape[(i + 1) % shape.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
    return Math.min(1, Math.abs(area) / (4 * hl * hw));
  };

  // تقاطع مستطيلين مايلين (فصل المحاور)
  PARK.overlap = function (car, o) {
    const dx = o.x - car.x, dy = o.y - car.y;
    if (dx * dx + dy * dy > (o.reach + 2.3) ** 2) return false;
    const c = Math.cos(car.angle), s = Math.sin(car.angle), hl = PARK.CAR.l / 2, hw = PARK.CAR.w / 2, ol = o.l / 2, ow = o.w / 2;
    const cc = Math.abs(c * o.c + s * o.s), cs = Math.abs(c * o.s - s * o.c);
    if (Math.abs(dx * c + dy * s) > hl + ol * cc + ow * cs) return false;
    if (Math.abs(-dx * s + dy * c) > hw + ol * cs + ow * cc) return false;
    if (Math.abs(dx * o.c + dy * o.s) > ol + hl * cc + hw * cs) return false;
    return Math.abs(-dx * o.s + dy * o.c) <= ow + hl * cs + hw * cc;
  };

  PARK.ray = function (level, x, y, a) {
    const c = Math.cos(a), s = Math.sin(a);
    let best = PARK.RANGE;
    for (const o of level.obstacles) {
      const dx = x - o.x, dy = y - o.y, reach = best + o.reach;
      if (dx * dx + dy * dy > reach * reach) continue;
      const px = dx * o.c + dy * o.s, py = -dx * o.s + dy * o.c, vx = c * o.c + s * o.s, vy = -c * o.s + s * o.c;
      const ax = (-o.l / 2 - px) / vx, bx = (o.l / 2 - px) / vx, ay = (-o.w / 2 - py) / vy, by = (o.w / 2 - py) / vy;
      const near = Math.max(Math.min(ax, bx), Math.min(ay, by)), far = Math.min(Math.max(ax, bx), Math.max(ay, by));
      if (near <= far && near > 0 && near < best) best = near;
    }
    return best;
  };

  /* ---------- الجيل والامتحان ---------- */

  PARK.TRIES = 3; // كل عقل بيجرّب من 3 أماكن في نفس الجيل، ودرجته متوسطهم
  PARK.EXAM_CARS = 5;

  class Heat {
    constructor(level, genomes, starts) {
      this.level = level;
      this.starts = starts;
      this.time = 0;
      this.done = false;
      this.cars = genomes.flatMap((g, owner) => starts.map((start) => {
        const c = new ParkCar(level, start);
        c.brain = new AM.Brain(g, PARK.LAYERS);
        c.owner = owner;
        return c;
      }));
      this.count = genomes.length;
    }

    step(onCrash) {
      if (this.done) return;
      this.time += PARK.DT;
      let alive = 0;
      for (const c of this.cars) {
        if (!c.alive) continue;
        c.step(...c.brain.think(c.sense()));
        if (!c.parked && c.hits()) {
          c.alive = false;
          c.crashed = true;
          if (onCrash) onCrash(c);
        } else if (c.idle > 1.5) c.alive = false; // وقفت بعيد عن المكان ومش ناوية تتحرك
        if (c.alive) alive++;
      }
      this.alive = alive;
      if (!alive || this.time >= this.level.time) this.done = true;
    }

    scores() {
      const out = new Array(this.count).fill(0);
      for (const c of this.cars) out[c.owner] += c.score() / this.starts.length;
      return out;
    }

    get parked() {
      return this.cars.filter((c) => c.parked).length;
    }
  }

  const starts = (level, rng, n) => Array.from({ length: n }, () => level.start(rng));
  PARK.Car = ParkCar;
  PARK.Heat = Heat;
  PARK.round = (level, genomes, rng, study = []) => new Heat(level, genomes, study.slice(0, PARK.TRIES - 1).concat(starts(level, rng, PARK.TRIES)).slice(0, PARK.TRIES));
  // الامتحان: 5 بدايات عمره ما اتدرب عليها، ولازم الخمسة يركنوا
  PARK.exam = (level, genome, rng) => new Heat(level, [genome], starts(level, rng, PARK.EXAM_CARS));
})(globalThis);
