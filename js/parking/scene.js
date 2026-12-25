// الكاتب: Kamal Sroor (https://github.com/kamalsroor1)
// رسم ساحة الركن 3D.
(function (root) {
  const AM = root.AM, T = root.THREE, { PARK, G3 } = AM;
  const { box } = G3, PX = 56, LW = 46, LH = 34; // مساحة الأرض المرسومة بالمتر
  const PAINT = ['#d8dde3', '#2d5f9e', '#8b1e24', '#3b4048', '#f1f3f5', '#5f7f6b', '#b9642a', '#20242b', '#a9b3bd', '#6a4a7a'];

  function floor(level) {
    const c = document.createElement('canvas');
    c.width = LW * PX;
    c.height = LH * PX;
    const g = c.getContext('2d'), rng = AM.makeRng(5), th = level.theme, inside = th === 'garage';
    g.scale(PX, PX);
    g.translate(LW / 2, LH / 2);
    g.fillStyle = inside ? '#2b2f36' : th === 'street' ? '#b9b4aa' : '#6f9d55';
    g.fillRect(-LW / 2, -LH / 2, LW, LH);
    if (!inside && th !== 'street') {
      for (let i = 0; i < 500; i++) { g.fillStyle = i % 2 ? 'rgba(60,110,40,.16)' : 'rgba(190,215,140,.16)'; g.beginPath(); g.ellipse((rng() - 0.5) * LW, (rng() - 0.5) * LH, 0.3 + rng(), 0.2 + rng() * 0.6, rng() * 3, 0, 7); g.fill(); }
      g.fillStyle = '#c9c5bb';
      g.fillRect(-19.4, -13.4, 38.8, 26.8);
    }
    // بلاط الرصيف
    if (th === 'street') {
      g.strokeStyle = 'rgba(80,70,55,.2)';
      g.lineWidth = 0.03;
      for (let x = -LW / 2; x < LW / 2; x += 0.8) { g.beginPath(); g.moveTo(x, -LH / 2); g.lineTo(x, LH / 2); g.stroke(); }
      for (let y = -LH / 2; y < LH / 2; y += 0.8) { g.beginPath(); g.moveTo(-LW / 2, y); g.lineTo(LW / 2, y); g.stroke(); }
    }
    const road = th === 'street' ? [-LW / 2, -6.2, LW, 13] : [-18, -12, 36, 24];
    g.fillStyle = inside ? '#8b8f94' : '#4e4f53';
    g.fillRect(...road);
    g.save();
    g.beginPath(); g.rect(...road); g.clip();
    for (let i = 0; i < 9000; i++) { g.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.09)'; const s = 0.03 + rng() * 0.07; g.fillRect((rng() - 0.5) * LW, (rng() - 0.5) * LH, s, s); }
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(20,20,24,${0.04 + rng() * 0.07})`; g.beginPath(); g.ellipse((rng() - 0.5) * 34, (rng() - 0.5) * 20, 0.3 + rng() * 1.4, 0.2 + rng() * 0.7, rng() * 3, 0, 7); g.fill(); }
    g.restore();

    g.strokeStyle = inside ? '#f4c430' : '#f4f6f8';
    g.lineWidth = 0.11;
    g.lineCap = 'butt';
    const seg = (x1, y1, x2, y2) => { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
    const { slots: s } = level;
    if (s.kind === 'perp') {
      for (let i = s.from; i <= s.to + 1; i++) seg((i - 0.5) * 2.7 + (s.shift || 0), s.y - 2.6, (i - 0.5) * 2.7 + (s.shift || 0), s.y + 2.6);
    } else if (s.kind === 'angled') {
      for (let i = s.from; i <= s.to + 1; i++) { const x = (i - 0.5) * s.gap + s.shift, a = level.target.a; seg(x - Math.cos(a) * 2.7, s.y - Math.sin(a) * 2.7, x + Math.cos(a) * 2.7, s.y + Math.sin(a) * 2.7); }
    } else if (s.kind === 'para') {
      const w = s.gap / 2;
      for (const x of [-w - 5.4, -w, w, w + 5.4]) seg(x, s.y - 1.15, x, s.y + 1.15);
      seg(-LW / 2, s.y + 1.2, LW / 2, s.y + 1.2);
      g.setLineDash([1.4, 1.2]);
      seg(-LW / 2, 0.4, LW / 2, 0.4);
      g.setLineDash([]);
      seg(-LW / 2, 6.4, LW / 2, 6.4);
    } else {
      for (let i = -3; i <= 4; i++) seg(-8.5 + i * 2.9 + 8.7, -9.9, -8.5 + i * 2.9 + 8.7, -5);
    }
    if (level.obstacles.some((o) => o.kind === 'car' && o.y > 7)) for (let i = -6; i <= 7; i++) seg((i - 0.5) * 2.7, 5, (i - 0.5) * 2.7, 10.2);
    // أسهم الممر
    if (s.kind !== 'para') {
      g.fillStyle = 'rgba(244,246,248,.75)';
      for (const x of inside ? [-11, 5] : [-12, 12]) {
        g.save(); g.translate(x, inside ? 4 : 1.2);
        g.beginPath(); g.moveTo(-1.3, -0.12); g.lineTo(0.3, -0.12); g.lineTo(0.3, -0.42); g.lineTo(1.2, 0); g.lineTo(0.3, 0.42); g.lineTo(0.3, 0.12); g.lineTo(-1.3, 0.12); g.fill();
        g.restore();
      }
    }
    return c;
  }

  // المكان المطلوب: إطار منوّر وسهم باتجاه وش العربية
  function marker() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(255,255,255,.28)';
    g.fillRect(10, 10, 492, 236);
    g.strokeStyle = '#fff'; g.lineWidth = 14; g.setLineDash([46, 26]);
    g.strokeRect(14, 14, 484, 228);
    g.setLineDash([]);
    g.fillStyle = '#fff';
    g.beginPath(); g.moveTo(150, 108); g.lineTo(290, 108); g.lineTo(290, 72); g.lineTo(376, 128); g.lineTo(290, 184); g.lineTo(290, 148); g.lineTo(150, 148); g.fill();
    const tex = new T.CanvasTexture(c);
    tex.anisotropy = 8;
    const m = new T.Mesh(new T.PlaneGeometry(4.9, 2.4).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: tex, color: '#ffc21a', transparent: true, depthWrite: false, toneMapped: false }));
    m.position.y = 0.025;
    m.renderOrder = 1;
    return m;
  }

  function scenery(level, stage) {
    const b = new G3.Batch(), glow = new G3.Batch(), rng = AM.makeRng(21), th = level.theme;
    const lamp = (x, z, dir) => {
      b.add(G3.cyl(0.07, 0.11, 6, 8, 3), '#4b525c', x, 0, z);
      b.add(box(1.7, 0.1, 0.14, 0.75, 6, 0), '#4b525c', x, 0, z, dir);
      glow.add(box(0.7, 0.07, 0.24, 1.3, 5.92, 0), '#fff0c4', x, 0, z, dir);
    };
    if (th === 'day' || th === 'sunset') {
      for (const [l, w, x, z] of [[37, 0.4, 0, -12.2], [37, 0.4, 0, 12.2], [0.4, 24, -18.2, 0], [0.4, 24, 18.2, 0]]) b.add(box(l, 0.24, w, 0, 0.12, 0), '#dfe2e4', x, 0, z);
      // سوبر ماركت في الخلفية
      b.add(box(30, 6.5, 9, 0, 3.25, 0), '#e9e3d6', 0, 0, -20.5);
      b.add(box(30.6, 0.7, 9.6, 0, 6.7, 0), '#b4342c', 0, 0, -20.5);
      b.add(box(12, 1.5, 0.3, 0, 5, 0), '#b4342c', 0, 0, -15.9);
      for (let i = -4; i <= 4; i++) glow.add(box(2.6, 2.7, 0.12, 0, 1.75, 0), i % 3 ? '#9fc6d8' : '#bfe0ea', i * 3.1, 0, -15.96);
      for (let i = -5; i <= 5; i++) b.add(box(1.5, 0.12, 1.6, 0, 3.5, 0), i % 2 ? '#f4efe4' : '#b4342c', i * 1.5, 0, -15.2);
      for (const x of [-20.8, 20.8]) for (let i = 0; i < 5; i++) G3.tree(b, x + (rng() - 0.5), -11 + i * 5.6, 1.4 + rng() * 0.5, rng);
      for (let i = 0; i < 9; i++) if (Math.abs(i - 4) > 0) G3.tree(b, -20 + i * 5, 15 + rng(), 1.3 + rng() * 0.5, rng);
      lamp(-18.6, -3, 0); lamp(18.6, -3, Math.PI); lamp(-18.6, 7, 0); lamp(18.6, 7, Math.PI);
    } else if (th === 'street') {
      b.add(box(LW, 0.22, 0.35, 0, 0.11, 0), '#e8e6e0', 0, 0, -6.35);
      for (let i = 0; i < 23; i++) if (i % 2) b.add(box(2, 0.225, 0.36, 0, 0.115, 0), '#2a2d33', -22 + i * 2, 0, -6.35);
      b.add(box(LW, 0.22, 0.35, 0, 0.11, 0), '#e8e6e0', 0, 0, 6.95);
      const walls = ['#e4cda6', '#d9b48a', '#ece0c8', '#c99b77', '#dfd3bd'], tops = ['#1f7a6d', '#b4342c', '#2d5f9e', '#d99a26', '#6b4a86'];
      for (let i = 0; i < 6; i++) {
        const x = -19 + i * 7.6, h = 8 + rng() * 5;
        b.add(box(7.4, h, 7, 0, h / 2, 0), walls[i % 5], x, 0, -14.6);
        b.add(box(7.6, 0.4, 7.2, 0, h, 0), '#f3ece0', x, 0, -14.6);
        glow.add(box(4.6, 2.2, 0.1, 0, 1.4, 0), '#a9d2de', x, 0, -11.06);
        for (let k = 0; k < 6; k++) b.add(box(0.95, 0.1, 1.5, 0, 2.9, 0), k % 2 ? '#fbf6ea' : tops[i % 5], x - 2.4 + k * 0.95, 0, -10.4);
        for (let fl = 1; fl < Math.floor(h / 2.7); fl++) for (const dx of [-2.2, 0, 2.2]) {
          b.add(box(1.25, 1.5, 0.12, 0, 0, 0), '#4d6675', x + dx, 2.9 + fl * 2.5, -11.06);
          b.add(box(1.6, 0.12, 0.5, 0, 0, 0), '#f3ece0', x + dx, 2.05 + fl * 2.5, -10.9);
        }
      }
      for (let i = 0; i < 5; i++) G3.palm(b, -17 + i * 8.4, -8.4, 5 + rng(), rng);
      for (let i = 0; i < 6; i++) G3.tree(b, -19 + i * 7.6, 9.4, 1.3 + rng() * 0.4, rng);
      lamp(-8, 7.6, Math.PI / 2); lamp(9, 7.6, Math.PI / 2);
    } else {
      for (const o of level.obstacles) {
        if (o.kind === 'wall') { b.add(box(o.l, 2.6, o.w, 0, 1.3, 0), '#c3c7cc', o.x, 0, o.y); b.add(box(o.l + 0.02, 0.5, o.w + 0.02, 0, 0.75, 0), '#d99a26', o.x, 0, o.y); }
        if (o.kind === 'column') for (let i = 0; i < 6; i++) b.add(box(o.l, 0.5, o.w, 0, 0.25 + i * 0.5, 0), i < 3 ? (i % 2 ? '#f4c430' : '#202329') : '#c3c7cc', o.x, 0, o.y);
      }
      for (const x of [-11, -4.1, 2.9]) glow.add(box(3.2, 0.12, 0.1, 0, 2.15, 0), '#fffbe6', x, 0, -9.9);
    }
    stage.add(b.mesh());
    const lit = new T.Mesh(glow.geometry(), new T.MeshBasicMaterial({ vertexColors: true }));
    stage.add(lit);
    // العربيات الراكنة
    const cars = level.obstacles.filter((o) => o.kind === 'car');
    const mesh = new T.InstancedMesh(G3.carGeometry(), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.2, envMapIntensity: 0.9 }), cars.length);
    const m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0);
    cars.forEach((o, i) => {
      m.compose(new T.Vector3(o.x, 0, o.y), q.setFromAxisAngle(up, -o.a), new T.Vector3(1, 1, 1));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, new T.Color(PAINT[(i * 7 + level.id.length) % PAINT.length]));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    stage.add(mesh);
  }

  const VIEWS = {
    angle: { azimuth: -0.42, polar: 0.86, distance: 31 },
    top: { azimuth: 0, polar: 0.05, distance: 39 },
    chase: { polar: 1.12, distance: 11.5 },
  };

  class ParkScene {
    constructor(canvas) {
      this.world = new G3.World(canvas);
      const { scene } = this.world;
      this.ai = G3.heroCar(AM.COLORS.ai);
      this.player = G3.heroCar(AM.COLORS.player);
      this.shadow = G3.heroCar(AM.COLORS.ai, 0.45);
      this.marker = marker();
      this.rays = new G3.Ribbons(24, 0.55);
      this.trail = new G3.Ribbons(600, 0.04);
      this.alive = G3.ghosts(scene, 400, 0.4);
      this.done = G3.ghosts(scene, 400, 0.45, '#62d893');
      this.dead = G3.ghosts(scene, 400, 0.16, '#ff8b80');
      this.team = G3.ghosts(scene, 8, 0.9, AM.COLORS.ai); // الامتحان: الخمسة نفس العقل فكلهم صفر
      const c = (this.marks = document.createElement('canvas'));
      c.width = 1152; c.height = 768;
      this.markMesh = G3.groundFrom(c, 36, 24, 0.03);
      Object.assign(this.markMesh.material, { transparent: true, depthWrite: false });
      this.dots = new T.InstancedMesh(new T.SphereGeometry(0.11, 10, 8), new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), 8);
      this.dots.frustumCulled = false;
      scene.add(this.ai, this.player, this.shadow, this.marker, this.rays.mesh, this.trail.mesh, this.markMesh, this.dots);
      this.path = [];
      this.tint = { plus: new T.Color(AM.COLORS.plusLit), minus: new T.Color(AM.COLORS.minusLit), white: new T.Color('#ffffff') };
      this.setView('angle');
    }

    setLevel(level) {
      this.level = level;
      const { world } = this;
      world.clearStage();
      world.setMood(level.theme, 25);
      world.lightAt(0, -1);
      const far = new T.Mesh(new T.CircleGeometry(400, 40).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: { garage: '#2b2f36', street: '#b3aea4' }[level.theme] || '#6e9b54', roughness: 1, envMapIntensity: 0.35 }));
      far.position.y = -0.06;
      far.receiveShadow = true;
      world.stage.add(far, G3.groundFrom(floor(level), LW, LH));
      scenery(level, world.stage);
      this.marker.position.set(level.target.x, 0.025, level.target.y);
      this.marker.rotation.y = -level.target.a;
      this.path = [];
      this.fadeMarks(1);
    }

    setView(name) {
      this.viewName = name;
      Object.assign(this.world.goal, VIEWS[name]);
    }

    crash(car) {
      const g = this.marks.getContext('2d'), x = (car.x + 18) * 32, y = (car.y + 12) * 32;
      g.strokeStyle = 'rgba(255,84,72,.85)';
      g.lineWidth = 4;
      g.beginPath(); g.moveTo(x - 8, y - 8); g.lineTo(x + 8, y + 8); g.moveTo(x + 8, y - 8); g.lineTo(x - 8, y + 8); g.stroke();
      this.markMesh.material.map.needsUpdate = true;
    }

    fadeMarks(k) {
      const g = this.marks.getContext('2d');
      g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = `rgba(0,0,0,${k})`; g.fillRect(0, 0, 1152, 768); g.restore();
      this.markMesh.material.map.needsUpdate = true;
    }

    pushTrail(car) {
      const last = this.path[this.path.length - 1];
      if (last && last.car !== car) this.path = [];
      if (last && last.car === car && Math.hypot(last.x - car.x, last.y - car.y) < 0.12) return;
      this.path.push({ car, x: car.x, y: car.y, back: car.speed < 0 });
      if (this.path.length > 600) this.path.shift();
    }

    // view: { crowd, focus, player, shadow, effect, mix, showRays, showTrail, time }
    draw(view) {
      const { world, level } = this;
      const pose = (c) => {
        const m = c.alive ? view.mix : 1;
        c.dx = c.ox + (c.x - c.ox) * m; c.dy = c.oy + (c.y - c.oy) * m; c.da = c.oa + (c.angle - c.oa) * m;
        return { x: c.dx, z: c.dy, angle: c.da, wheel: c.wheel, spin: c.spin, braking: c.speed * c.pedal <= 0 };
      };
      const m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), one = new T.Vector3(1, 1, 1), at = new T.Vector3();
      const n = { alive: 0, done: 0, dead: 0, team: 0 };
      for (const c of view.crowd) {
        if (c === view.focus) continue;
        const p = pose(c);
        // اللي فوق العربية الصفرا بالظبط بنخفيه عشان متضيعش وسطهم
        if (!view.team && view.focus && Math.hypot(c.x - view.focus.x, c.y - view.focus.y) < 1.5) continue;
        const kind = c.parked ? 'done' : !c.alive ? 'dead' : view.team ? 'team' : 'alive';
        this[kind].setMatrixAt(n[kind]++, m.compose(at.set(p.x, 0, p.z), q.setFromAxisAngle(up, -p.angle), one));
      }
      for (const kind of Object.keys(n)) { this[kind].count = n[kind]; this[kind].instanceMatrix.needsUpdate = true; }
      for (const [group, c] of [[this.ai, view.focus], [this.player, view.player], [this.shadow, view.shadow]]) {
        group.visible = Boolean(c);
        if (c) G3.poseCar(group, pose(c));
      }

      this.rays.clear();
      let dots = 0;
      const f = view.focus;
      if (f && view.showRays) {
        let top = 0.12;
        if (view.effect) for (let i = 0; i < f.rays.length; i++) top = Math.max(top, Math.abs(view.effect.steer[i]));
        for (let i = 0; i < f.rays.length; i++) {
          const a = f.da + PARK.SENSORS[i].angle, d = f.rays[i], x = f.dx + Math.cos(a) * d, z = f.dy + Math.sin(a) * d;
          const v = view.effect ? view.effect.steer[i] / top : 0, k = Math.abs(v);
          this.rays.line(f.dx, f.dy, x, z, 0.045 + k * 0.15, k < 0.12 ? this.tint.white : v > 0 ? this.tint.plus : this.tint.minus, 0.5 + k * 0.45);
          if (d < PARK.RANGE) this.dots.setMatrixAt(dots++, m.makeTranslation(x, 0.55, z));
        }
      }
      this.dots.count = dots;
      this.dots.instanceMatrix.needsUpdate = true;
      this.rays.flush();
      this.trail.clear();
      if (view.showTrail) for (let i = 1; i < this.path.length; i++) {
        const a = this.path[i - 1], b = this.path[i];
        this.trail.line(a.x, a.y, b.x, b.y, 0.16, b.back ? this.tint.minus : this.tint.plus, 0.85);
      }
      this.trail.flush();

      const star = view.player || f;
      this.marker.material.color.set(star && star.inside ? '#3fdc84' : '#ffc21a');
      this.marker.material.opacity = 0.75 + 0.25 * Math.sin(view.time * 4);
      const { goal } = world;
      if (this.viewName === 'chase' && star) {
        goal.target.set(star.dx + Math.cos(star.da) * 1.5, 0.6, star.dy + Math.sin(star.da) * 1.5);
        if (!world.moved) goal.azimuth = -star.da - Math.PI / 2;
      } else goal.target.set(0, 0, -0.8);
      world.aim();
      world.render();
    }
  }
  AM.ParkScene = ParkScene;
})(globalThis);
