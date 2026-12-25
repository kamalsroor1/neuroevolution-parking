// الكاتب: Kamal Sroor (https://github.com/kamalsroor1)
// لعبة الركنة: التدريب، والامتحان، و«اركن إنت»، والحفظ التلقائي.
(function (root) {
  const AM = root.AM, { $, PARK } = AM, DT = PARK.DT;
  const SIZE = 80, SAVE_KEY = 'sawwaq-park-v1', HISTORY = 500, TRIES = SIZE * PARK.TRIES;
  const SPEED = PARK.INPUTS.length - 1, RAYS = PARK.SENSORS.length;

  // المسافة من جسم العربية نفسه، مش من نصها
  const hull = PARK.SENSORS.map(({ angle: a }) => Math.min(PARK.CAR.l / 2 / Math.max(1e-6, Math.abs(Math.cos(a))), PARK.CAR.w / 2 / Math.max(1e-6, Math.abs(Math.sin(a)))));
  const gap = (car, i) => Math.max(0, car.rays[i] - hull[i]);
  const pct = (v) => `${Math.round(v * 100)}%`;
  const mean = (cars) => { const ok = cars.filter((c) => c.parked); return ok.length ? ok.reduce((a, c) => a + c.fit, 0) / ok.length : null; };
  const m1 = (v) => `${Math.abs(v).toFixed(1)} متر`;
  const spec = {
    inputs: PARK.INPUTS,
    outputs: [['الدركسيون', 'يمين', 'شمال'], ['البدال', 'قدام', 'ورا']],
    shade: (i, v) => (i < RAYS ? 1 - v : i === RAYS + 3 ? v : Math.abs(v * 2 - 1)),
    sees(car, i) {
      if (i < RAYS) return car.rays[i] >= PARK.RANGE ? 'فاضي' : m1(gap(car, i));
      if (i === RAYS) return `${car.ahead >= 0 ? 'قدام' : 'ورا'} ${Math.abs(car.ahead).toFixed(1)} م`;
      if (i === RAYS + 1) return `${car.right >= 0 ? 'يمين' : 'شمال'} ${Math.abs(car.right).toFixed(1)} م`;
      if (i === RAYS + 2) return `${Math.round(Math.abs(car.tilt) * 180 / Math.PI)}°`;
      if (i === RAYS + 3) return Math.abs(car.tilt) < Math.PI / 2 ? 'زي المكان' : 'عكسه';
      const v = Math.round(car.speed * 3.6);
      return v ? `${Math.abs(v)} كم/س${v < 0 ? ' ورا' : ''}` : 'واقفة';
    },
  };

  const offset = (car) => `${Math.round(car.far * 100)} سم عن النص ومايل ${Math.round(Math.abs(car.tilt) * 180 / Math.PI)} درجة`;

  function describe(car, effect, [s, p]) {
    const a = Math.abs(s), move = p > 0.08 ? 'هطلع قدام' : p < -0.08 ? 'هرجع لورا' : 'هقف';
    const turn = a < 0.15 ? 'والدركسيون عدل' : `والدركسيون ${s > 0 ? 'يمين' : 'شمال'} ${a < 0.5 ? 'شوية' : 'على الآخر'}`;
    let best = { push: 0.06 };
    const scan = (list, out, steering) => list.forEach((v, i) => { if (v * Math.sign(out) > best.push) best = { push: v * Math.sign(out), i, steering }; });
    if (a >= 0.15) scan(effect.steer, s, true);
    if (Math.abs(p) > 0.08) scan(effect.pedal, p, false);
    let why = 'مفيش حاجة لوحدها هي السبب، كل القرايات قريبة من المعتاد.';
    if (best.i !== undefined) {
      const { i, steering } = best, k = i - RAYS;
      const what = k < 0 ? (car.rays[i] >= PARK.RANGE ? `حساس «${PARK.INPUTS[i]}» شايف الدنيا فاضية` : `حساس «${PARK.INPUTS[i]}» شايف حاجة على بعد ${m1(gap(car, i))}`)
        : k === 0 ? `المكان ${car.ahead >= 0 ? 'قدامي' : 'ورايا'} بـ ${m1(car.ahead)}`
          : k === 1 ? `المكان على ${car.right >= 0 ? 'يميني' : 'شمالي'} بـ ${m1(car.right)}`
            : k === 2 ? `العربية مايلة ${Math.round(Math.abs(car.tilt) * 180 / Math.PI)} درجة عن المكان`
              : k === 3 ? `اتجاهي ${Math.abs(car.tilt) < Math.PI / 2 ? 'زي اتجاه المكان' : 'عكس اتجاه المكان'}` : `سرعتي ${(Math.abs(car.speed) * 3.6).toFixed(0)} كم/س`;
      why = `${steering ? 'لفّيت' : p > 0 ? 'طلعت' : 'رجعت'} عشان ${what}.`;
    }
    return { say: `${move} ${turn}`, why };
  }

  let scene;
  try { scene = new AM.ParkScene($('scene')); } catch {
    $('no3d').hidden = false; // الركنة محتاجة WebGL
    return;
  }
  const net = new AM.NetView($('net'), spec);
  const effects = new AM.EffectsView($('effects'), spec), chart = new AM.Chart($('chart'), { peak: 100, ticks: 50, fmt: (v) => `${Math.round(v)} من 100` });

  const newEvolution = () => new AM.Evolution(SIZE, Math.random, AM.genomeSize(PARK.LAYERS));
  const fresh = () => ({ history: [], log: [], champion: null, championGen: 0, champions: {}, passed: {}, gensHere: 0, best: 0, fastest: Infinity });
  const state = { mode: 'train', levelId: PARK.LEVELS[0].id, speed: 1, paused: false, stay: false, evo: newEvolution(), ...fresh() };

  // phase: جيل ← امتحان ← نجح. study: بدايات سقط فيها ولازم يذاكرها
  let phase = 'round', heat, study = [], passTimer = 0, play = null, solo = null;
  let home = null; // المستوى اللي التدريب واقف عنده، وإحنا بنتفرج أو بنلعب في غيره
  let level, focus = null, picked = null, effect = null, acc = 0, last = 0, spoke = -1e9, dirty = false, savedAt = 0;
  const usual = Float32Array.from(PARK.INPUTS, () => 0.5);

  /* ---------- حفظ ---------- */
  const pack = (g) => Array.from(g, (v) => +v.toFixed(4));
  function save() {
    try {
      const { levelId, history, log, championGen, passed, gensHere, best, fastest, evo } = state;
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        levelId: home || levelId, history, log, championGen, passed, gensHere, best, fastest, generation: evo.generation, genomes: evo.genomes.map(pack),
        champion: state.champion && pack(state.champion), champions: Object.fromEntries(Object.entries(state.champions).map(([k, g]) => [k, pack(g)])),
      }));
    } catch { /* التخزين مقفول أو مليان: اللعبة تشتغل عادي من غير حفظ */ }
  }
  function restore() {
    try {
      const d = JSON.parse(localStorage.getItem(SAVE_KEY)), size = AM.genomeSize(PARK.LAYERS);
      if (!d || d.genomes.length !== SIZE || d.genomes.some((g) => g.length !== size) || !PARK.level(d.levelId)) return false;
      state.evo.genomes = d.genomes.map((g) => Float32Array.from(g));
      state.evo.generation = d.generation;
      for (const k of ['levelId', 'history', 'log', 'championGen', 'passed', 'gensHere', 'best']) state[k] = d[k];
      state.fastest = d.fastest || Infinity;
      state.champion = d.champion && Float32Array.from(d.champion);
      state.champions = Object.fromEntries(Object.entries(d.champions).map(([k, g]) => [k, Float32Array.from(g)]));
      return true;
    } catch {
      return false;
    }
  }

  /* ---------- التدريب ---------- */
  const watch = (car) => { focus = car; spoke = -1e9; picked = null; scene.path = []; };
  const banner = (text) => { $('banner').textContent = text; $('banner').hidden = !text; };
  const count = (n) => (n === 1 ? 'من أول جيل' : n === 2 ? 'بعد جيلين' : `بعد ${n} ${n <= 10 ? 'أجيال' : 'جيل'}`);

  function startRound() {
    phase = 'round';
    $('pass').hidden = true;
    heat = PARK.round(level, state.evo.genomes, Math.random, study);
    banner(study.length ? 'بيذاكر الأماكن اللي سقط فيها في الامتحان' : '');
    study = [];
    watch(heat.cars[0]);
  }

  function startExam() {
    phase = 'exam';
    heat = PARK.exam(level, state.champion, Math.random);
    banner(`نفس العقل من ${PARK.EXAM_CARS} أماكن جديدة، ولازم يركن الخمسة صح`);
    watch(heat.cars[0]);
  }

  function note(text, gen) {
    state.log.unshift({ gen: gen || state.evo.generation, text });
    state.log.length = Math.min(state.log.length, 60);
    renderLog();
  }

  function finishRound() {
    const scores = heat.scores(), best = Math.max(...scores), gen = state.evo.generation, parked = heat.parked;
    const quick = Math.min(...heat.cars.filter((c) => c.parked).map((c) => c.time)), points = (v) => Math.min(100, (v / 1.5) * 100);
    state.champion = state.evo.genomes[scores.indexOf(best)];
    state.championGen = gen;
    state.history.push({ gen, best: +points(best).toFixed(1), mean: +points(scores.reduce((a, b) => a + b, 0) / SIZE).toFixed(1), finishers: parked, fit: mean(heat.cars), track: level.id, name: level.name, no: PARK.LEVELS.indexOf(level) + 1 });
    if (state.history.length > HISTORY) state.history.shift();
    const notes = [];
    if (parked && state.fastest === Infinity) notes.push(`أول ركنة صح في «${level.name}»! ${parked} من ${TRIES} محاولة نجحوا.`);
    else if (quick < state.fastest - 0.4) notes.push(`أسرع ركنة بقت ${quick.toFixed(1)} ث.`);
    else if (!parked && points(best) > state.best + 6) notes.push(`بيقرّب من المكان، أحسن درجة ${Math.round(points(best))} من 100.`);
    state.best = Math.max(state.best, points(best));
    state.fastest = Math.min(state.fastest, quick);
    if (notes.length) note(notes.join(' '), gen);
    state.gensHere++;
    state.evo.evolve(scores);
    scene.fadeMarks(0.45);
    dirty = true;
    // جاهز للامتحان لما يبقى فيه عقل ركن من كل الأماكن اللي جرّبها
    if (!state.passed[level.id] && !state.stay && best >= 1.5) startExam();
    else startRound();
  }

  function finishExam() {
    const gen = state.championGen, ok = heat.parked === PARK.EXAM_CARS;
    if (!ok) {
      note(`سقط في الامتحان، ${heat.parked ? `ركن ${heat.parked} بس من ${PARK.EXAM_CARS}` : 'ومركنش ولا واحدة'}. هيذاكر الأماكن اللي غلط فيها.`, gen);
      study = heat.cars.filter((c) => !c.parked).map((c) => c.start);
      startRound();
      return;
    }
    note(`نجح في امتحان «${level.name}» ${count(state.gensHere)}!`, gen);
    state.passed[level.id] = state.gensHere;
    state.champions[level.id] = state.champion;
    phase = 'passed';
    banner('');
    const next = nextLevel();
    $('pass-title').textContent = next ? `نجح في «${level.name}»` : 'بقى سواق محترف!';
    $('pass-text').textContent = next ? `ركن صح من ${PARK.EXAM_CARS} أماكن عمره ما اتدرب عليها، بدقة ${pct(mean(heat.cars))} في المتوسط، ${count(state.gensHere)}.` : 'نجح في الـ 8 مستويات. جرّب تركن إنت وشوف مين أدق.';
    $('next').hidden = !next;
    passTimer = 5;
    $('pass').hidden = false;
    showNext();
    renderLevels();
    save();
  }

  const nextLevel = () => PARK.LEVELS.find((l) => !state.passed[l.id]);
  function showNext() {
    const l = nextLevel();
    if (l) $('next').textContent = `المستوى ${PARK.LEVELS.indexOf(l) + 1}: ${l.name} (${Math.ceil(passTimer)})`;
  }

  function trainStep() {
    if (phase === 'passed') return;
    heat.step((c) => scene.crash(c));
    if (picked && !picked.alive) picked = null;
    if (picked) focus = picked;
    else if (!focus.alive) focus = heat.cars.filter((c) => c.alive).sort((a, b) => a.miss - b.miss)[0] || focus;
    if (heat.done) (phase === 'exam' ? finishExam : finishRound)();
  }

  /* ---------- اتفرج عليه: عربية واحدة بس ---------- */
  const trained = () => state.champions[level.id] || state.champion;

  function startSolo() {
    solo = { tries: 0, parked: 0, fits: 0, rest: 0 };
    nextTry();
  }

  function nextTry() {
    solo.car = new PARK.Car(level, level.start(Math.random));
    solo.car.brain = new AM.Brain(trained(), PARK.LAYERS);
    solo.tries++;
    solo.rest = 0;
    watch(solo.car);
  }

  function soloStep() {
    const c = solo.car;
    if (c.alive) {
      c.step(...c.brain.think(c.sense()));
      if (!c.parked && c.hits()) { c.alive = false; c.crashed = true; scene.crash(c); }
      if (!c.parked && (c.idle > 1.5 || c.time > level.time)) c.alive = false;
      if (c.parked) { solo.parked++; solo.fits += c.fit; }
    } else if ((solo.rest += DT) > 1.6) nextTry(); // نسيبه راكن شوية وبعدين من مكان جديد
  }

  /* ---------- اركن إنت ---------- */
  const keys = { up: false, down: false, left: false, right: false };
  const KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };

  function startPlay() {
    // خصمك: العقل اللي إنت دربته ونجح هنا، ولو لسه فالعقل الجاهز بتاع المستوى
    const start = level.start(Math.random), mine = state.champions[level.id];
    const player = new PARK.Car(level, start), ai = new PARK.Car(level, start);
    ai.brain = new AM.Brain(mine || Float32Array.from(AM.PARKED[level.id].genome), PARK.LAYERS);
    play = { player, ai, over: false, moving: false };
    focus = ai;
    scene.path = [];
    $('result').hidden = true;
    document.activeElement.blur();
  }

  function playStep() {
    const { player, ai } = play;
    if (!play.moving) { play.moving = keys.up || keys.down; if (!play.moving) { ai.sense(); return; } }
    if (ai.alive) {
      ai.step(...ai.brain.think(ai.sense()));
      if (!ai.parked && ai.hits()) { ai.alive = false; ai.crashed = true; }
      if (play.over && !ai.alive) showResult(); // خلّص بعدك: نحدّث النتيجة
    }
    if (play.over) return;
    player.step((keys.right ? 1 : 0) - (keys.left ? 1 : 0), keys.up ? 1 : keys.down ? -1 : 0);
    if (player.parked || player.hits()) endPlay();
  }

  function endPlay() {
    const { player } = play;
    play.over = true;
    if (!player.parked) { player.alive = false; player.crashed = true; scene.crash(player); }
    showResult();
    $('result').hidden = false;
    $('again').focus({ preventScroll: true });
  }

  function showResult() {
    const { player, ai } = play;
    const rival = ai.parked ? ` والـ AI دقته ${pct(ai.fit)} في ${ai.time.toFixed(1)} ث.` : ai.crashed ? ' والـ AI خبط هو كمان.' : ' والـ AI لسه بيحاول.';
    $('res-title').textContent = player.parked ? `دقة ركنتك ${pct(player.fit)}` : 'خبطت!';
    $('res-text').textContent = player.parked ? `ركنت في ${player.time.toFixed(1)} ث، ${offset(player)}.${rival}` : `حصلت بعد ${player.time.toFixed(1)} ث.${rival}`;
  }

  /* ---------- العرض ---------- */
  const setText = (id, v) => { const el = $(id); if (el.textContent !== String(v)) el.textContent = v; };

  function think(now) {
    const { brain } = focus, out = brain.think(focus.sense()), raw = brain.explain(focus.inputs, usual);
    if (!effect || effect.car !== focus) effect = { car: focus, ...raw };
    else for (const k of ['steer', 'pedal']) raw[k].forEach((v, i) => { effect[k][i] += (v - effect[k][i]) * 0.3; });
    net.draw(brain, focus.inputs, now / 1000);
    effects.draw(focus, effect, out);
    if (now - spoke > 260) {
      spoke = now;
      const d = focus.parked ? { say: 'ركنت!', why: `بدقة ${pct(focus.fit)} في ${focus.time.toFixed(1)} ثانية، ${offset(focus)}.` }
        : focus.crashed ? { say: 'خبطت', why: state.mode === 'train' ? 'العقل ده درجته هتقل، وغالباً مش هيعدّي للجيل اللي بعده.' : 'لسه محتاج تدريب أكتر على المستوى ده.' } : describe(focus, effect, out);
      setText('say', d.say);
      setText('why', d.why);
    }
  }

  // عداد الدقة لايف: للعربية الصفرا، أو ليك إنت لو بتلعب
  function showFit() {
    const car = play ? play.player : focus, fit = car.parked ? car.fit : PARK.fit(car);
    $('fit').hidden = play ? play.over : phase === 'passed' && state.mode === 'train';
    setText('fit-v', pct(fit));
    setText('fit-d', fit ? offset(car) : 'لسه بعيد عن المكان');
    $('fit').dataset.ok = Boolean(car.parked || car.inside);
    $('fit-bar').style.width = pct(fit);
  }

  function hud() {
    showFit();
    if (state.mode === 'train') {
      const exam = phase !== 'round';
      setText('h-title', exam ? 'امتحان' : `الجيل ${state.evo.generation}`);
      setText('h-mid', `ركن ${heat.parked} من ${heat.cars.length}`);
      setText('h-best', heat.parked ? `متوسط دقتهم ${pct(mean(heat.cars))}` : state.fastest < Infinity ? `أسرع ركنة ${state.fastest.toFixed(1)} ث` : 'لسه محدش ركن');
      setText('who', exam ? `أحسن عقل في الجيل ${state.championGen}، والخمس عربيات بيسوقهم نفس العقل.` : `${picked ? 'العربية اللي اخترتها' : 'واحد من أحسن العقول'}، رقم ${focus.owner + 1} من الجيل ${state.evo.generation}. دوس على أي عربية تشوف دماغها.`);
      return;
    }
    if (state.mode === 'watch') {
      setText('h-title', `المحاولة ${solo.tries}`);
      setText('h-mid', `ركن صح ${solo.parked} من ${solo.tries - (solo.car.alive ? 1 : 0)}`);
      setText('h-best', solo.parked ? `متوسط الدقة ${pct(solo.fits / solo.parked)}` : '');
      setText('who', state.champions[level.id] ? 'العقل اللي نجح في المستوى ده، سايق لوحده، وكل مرة من مكان جديد.' : `أحسن عقل في الجيل ${state.championGen}، ولسه منجحش في امتحان المستوى ده.`);
      return;
    }
    const { player } = play;
    setText('r-title', level.name);
    setText('r-time', player.time.toFixed(1));
    setText('r-near', play.moving ? (player.inside ? 'مظبوط! سيب البدال وخليها تقف' : `فاضل ${player.far.toFixed(1)} متر على المكان`) : level.hint);
    setText('who', state.champions[level.id] ? 'العقل اللي إنت دربته ونجح هنا، بيركن معاك من نفس المكان.' : `عقل جاهز متدرب ${AM.PARKED[level.id].generation} جيل، بيركن معاك من نفس المكان. لما اللي بتدربه ينجح هنا هيبقى هو خصمك.`);
  }

  function renderLog() {
    $('log').innerHTML = state.log.map((e) => `<li><b>الجيل ${e.gen}</b><span>${e.text}</span></li>`).join('');
  }
  function renderHistory() {
    $('modes').querySelector('[data-mode="watch"]').disabled = !state.champion; // محتاج جيل واحد على الأقل
    chart.update(state.history);
    $('gens').tBodies[0].innerHTML = state.history.slice(-60).reverse().map((d) => `<tr><td>${d.gen}</td><td>${Math.round(d.best)}</td><td>${Math.round(d.mean)}</td><td>${d.finishers} من ${TRIES}</td><td>${d.fit ? pct(d.fit) : 'مفيش'}</td></tr>`).join('');
  }
  function renderLevels() {
    const rect = (o, cls) => `<rect class="${cls}" x="${-o.l / 2}" y="${-o.w / 2}" width="${o.l}" height="${o.w}" transform="translate(${o.x} ${o.y}) rotate(${o.a * 180 / Math.PI})"/>`;
    $('maps').innerHTML = PARK.LEVELS.map((l, i) => {
      const g = state.passed[l.id], here = l.id === state.levelId;
      const art = `<svg viewBox="-15 -10.5 30 18" aria-hidden="true">${l.obstacles.map((o) => rect(o, '')).join('')}${rect({ ...l.target, l: 4.6, w: 2.2 }, 'goal')}</svg>`;
      const info = g ? `✓ ${g === 1 ? 'من أول جيل' : g === 2 ? 'في جيلين' : `في ${g} ${g <= 10 ? 'أجيال' : 'جيل'}`}` : here ? 'بيتعلمه' : 'لسه';
      return `<button data-level="${l.id}" class="${g ? 'done' : ''}" aria-pressed="${here}">${art}<span>${i + 1}. ${l.name}</span><small>${info}</small></button>`;
    }).join('');
    $('score').textContent = Object.keys(state.passed).length;
    const strip = $('maps').getBoundingClientRect(), on = $('maps').querySelector('[aria-pressed="true"]').getBoundingClientRect();
    $('maps').scrollLeft += on.left + on.width / 2 - strip.left - strip.width / 2;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0), training = state.mode === 'train', watching = state.mode === 'watch';
    last = now;
    const step = training ? trainStep : watching ? soloStep : playStep, began = performance.now(), budget = Math.max(14, Math.min(120, dt * 500));
    if ((training || watching) && state.paused) { /* واقف مكانه */ } else if (training && state.speed === 'max') {
      acc = 0;
      const end = began + budget;
      while (performance.now() < end && phase !== 'passed') step();
    } else {
      acc += dt * (training ? state.speed : watching ? Math.min(16, +state.speed || 1) : 1);
      const end = began + budget;
      while (acc >= DT) {
        acc -= DT;
        step();
        scene.pushTrail(focus);
        if (performance.now() > end) acc = Math.min(acc, DT * 0.99); // جهاز بطيء: نمشي أبطأ بدل ما نهنّج
      }
    }
    if (training && phase === 'passed' && nextLevel() && !state.paused && !$('help').open) {
      passTimer -= dt;
      showNext();
      if (passTimer <= 0) setLevel(nextLevel().id, true);
    }
    for (let i = 0; i < usual.length; i++) usual[i] += (focus.inputs[i] - usual[i]) * 0.01;
    if (dirty) {
      dirty = false;
      renderHistory();
      if (now - savedAt > 2500) { savedAt = now; save(); }
    }
    think(now);
    hud();
    scene.world.busy = performance.now() - began;
    scene.draw({
      crowd: training && ($('t-crowd').checked || phase !== 'round') ? heat.cars : [], focus: training || watching ? focus : null, team: training && phase !== 'round',
      player: play && play.player, shadow: play && play.ai, effect, mix: Math.min(1, acc / DT), time: now / 1000,
      showRays: $('t-rays').checked, showTrail: $('t-trail').checked && state.speed !== 'max',
    });
  }

  /* ---------- التحكم ---------- */
  function setLevel(id, moved) {
    state.levelId = id;
    level = PARK.level(id);
    study = [];
    if (moved) {
      Object.assign(state, { gensHere: 0, best: 0, fastest: Infinity, stay: false });
      note(`اتنقلوا للمستوى ${PARK.LEVELS.indexOf(level) + 1} «${level.name}» بنفس العقول.`);
    }
    scene.setLevel(level);
    renderLevels();
    startRound();
    enter();
  }
  const press = (group, hit) => { for (const b of group.querySelectorAll('button')) b.setAttribute('aria-pressed', String(hit(b))); };
  const on = (id, type, fn) => $(id).addEventListener(type, fn);
  const pick = (fn) => (e) => { const b = e.target.closest('button'); if (b && !b.disabled) fn(b); };
  const view = (name) => { scene.setView(name); press($('views'), (b) => b.dataset.view === name); };

  // يبدأ الوضع الحالي من أول وجديد
  function enter() {
    play = solo = null;
    if (state.mode === 'race') startPlay();
    if (state.mode === 'watch') startSolo();
  }
  function setMode(mode) {
    const back = home;
    home = mode === 'train' ? null : home || level.id;
    state.mode = mode;
    document.body.dataset.mode = mode;
    press($('modes'), (x) => x.dataset.mode === mode);
    effect = null;
    acc = 0;
    scene.fadeMarks(1);
    if (mode === 'watch' && state.speed === 'max') setSpeed(1); // عشان يلحق يتشاف
    enter();
    if (mode !== 'train') { banner(''); return; }
    if (phase === 'passed') { passTimer = 5; watch(heat.cars[0]); } // نكمّل من كارت النجاح
    else if (state.passed[back] && !state.stay && nextLevel()) setLevel(nextLevel().id, true);
    else if (back && back !== level.id) setLevel(back, false);
    else startRound();
  }
  const setSpeed = (v) => { state.speed = v; press($('speeds'), (x) => x.dataset.speed === String(v)); };
  on('modes', 'click', pick((b) => setMode(b.dataset.mode)));
  on('solo', 'click', () => setMode('watch'));
  on('maps', 'click', pick((b) => { if (b.dataset.level !== state.levelId) setLevel(b.dataset.level, state.mode === 'train'); }));
  on('speeds', 'click', pick((b) => setSpeed(b.dataset.speed === 'max' ? 'max' : +b.dataset.speed)));
  on('views', 'click', pick((b) => view(b.dataset.view)));
  on('next', 'click', () => setLevel(nextLevel().id, true));
  on('stay', 'click', () => { state.stay = true; startRound(); });
  on('again', 'click', startPlay);
  on('help-open', 'click', () => $('help').showModal());
  const togglePause = () => { state.paused = !state.paused; $('pause').textContent = state.paused ? 'كمّل' : 'وقّف'; };
  on('pause', 'click', togglePause);
  on('reset', 'click', () => {
    Object.assign(state, fresh(), { evo: newEvolution(), stay: false });
    note(`${SIZE} عقل بأرقام عشوائية، ولا واحد فيهم ركن قبل كده.`);
    setLevel(PARK.LEVELS[0].id, false);
    dirty = true;
    savedAt = -1e9;
  });
  on('scene', 'click', (e) => {
    if (state.mode !== 'train' || scene.world.moved) return;
    const p = scene.world.ground(e.clientX, e.clientY);
    const near = p && heat.cars.filter((c) => c.alive).map((c) => [Math.hypot(c.x - p.x, c.y - p.y), c]).sort((a, b) => a[0] - b[0])[0];
    picked = near && near[0] < 2.6 ? near[1] : null;
    if (picked) focus = picked;
  });
  addEventListener('keydown', (e) => {
    if ($('help').open || e.ctrlKey || e.metaKey || e.altKey) return;
    if (state.mode === 'race') {
      if (KEYMAP[e.code]) { keys[KEYMAP[e.code]] = true; e.preventDefault(); }
      if (e.code === 'KeyR') startPlay();
    } else if (e.code === 'Space' && e.target === document.body) { togglePause(); e.preventDefault(); }
  });
  addEventListener('keyup', (e) => { if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false; });
  addEventListener('blur', () => Object.keys(keys).forEach((k) => (keys[k] = false)));
  for (const b of document.querySelectorAll('.pads button')) {
    b.addEventListener('pointerdown', (e) => { keys[b.dataset.key] = true; e.preventDefault(); });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => { keys[b.dataset.key] = false; });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  addEventListener('pagehide', save);

  /* ---------- البداية ---------- */
  const resumed = restore();
  if (!resumed) note(`${SIZE} عقل بأرقام عشوائية، ولا واحد فيهم ركن قبل كده.`);
  setLevel(state.levelId, false);
  renderLog();
  renderHistory();
  requestAnimationFrame(frame);
  AM.debug = { state, scene, get heat() { return heat; }, get phase() { return phase; }, get focus() { return focus; }, get play() { return play; }, get solo() { return solo; }, keys };
})(globalThis);
