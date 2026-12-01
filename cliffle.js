// =============================================================
//  Cliffle: topp 10-lister. Velg ett svar per liste.
//  Plass 1 gir 1 meter, plass 10 gir 10 meter. Utenfor topp 10 = nissen faller i vannet.
//  Data (base64-JSON): { lists: [ { title, measure, source,
//     top: [{ name, rank, value }],          // topp 10 (delte plasser tillatt)
//     extra: [{ name, rank?, value? }] } ] }  // feller: utenfor topp 10
// =============================================================
window.Games = window.Games || {};

window.Games.cliffle = (function () {
  const decode = (s) => JSON.parse(decodeURIComponent(escape(atob(s))));
  const MAX_PER_LIST = 10;

  function mount(root, puzzle, day, onDone) {
    const data = decode(puzzle.data);
    const lists = data.lists;
    const storeKey = `pappa-${day}`;
    let st = { picks: [], step: 0, revealed: false };
    try {
      const s = JSON.parse(localStorage.getItem(storeKey));
      if (s && Array.isArray(s.picks)) st = s;
    } catch (e) { /* ignorer */ }
    const save = () => { try { localStorage.setItem(storeKey, JSON.stringify(st)); } catch (e) { /* ignorer */ } };

    let choice = null;

    const entryOf = (L, name) => L.top.find((t) => t.name === name) || L.extra.find((t) => t.name === name);
    const metersOf = (L, name) => {
      const t = L.top.find((x) => x.name === name);
      return t ? t.rank : 0;
    };
    const total = () => st.picks.reduce((sum, p, i) => sum + metersOf(lists[i], p), 0);
    const maxTotal = lists.length * MAX_PER_LIST;

    root.innerHTML = `
      <div class="cf">
        <div class="cf-top">
          <span class="cf-step"></span>
          <span class="cf-depth"></span>
        </div>
        <div class="cf-body"></div>
      </div>`;
    const body = root.querySelector('.cf-body');
    const stepEl = root.querySelector('.cf-step');
    const depthEl = root.querySelector('.cf-depth');

    function updateDepth(d = total()) {
      depthEl.textContent = `Totalt: ${d} m`;
    }

    function render(animate = false) {
      const L0 = lists[st.step];
      updateDepth(animate && L0 ? total() - metersOf(L0, st.picks[st.step]) : total());
      if (st.step >= lists.length) return renderSummary();
      const L = lists[st.step];
      stepEl.textContent = `Liste ${st.step + 1} av ${lists.length}`;
      if (st.revealed) return renderReveal(L, animate);

      const options = [...L.top, ...L.extra].map((x) => x.name)
        .sort((a, b) => a.localeCompare(b, 'nb'));
      body.innerHTML = `
        <div class="cf-card">
          <h3 class="cf-title"></h3>
          <p class="cf-measure"></p>
        </div>
        <p class="cf-hint">Velg ett svar. Jo lenger ned på topp 10, jo lenger ut på brygga går nissen – men bommer du på lista, faller han i vannet.</p>
        <div class="cf-options" role="listbox"></div>
        <button type="button" class="cf-lock" disabled>Lås svaret</button>`;
      body.querySelector('.cf-title').textContent = L.title;
      body.querySelector('.cf-measure').textContent = L.measure || '';
      const opts = body.querySelector('.cf-options');
      const lock = body.querySelector('.cf-lock');
      choice = null;
      options.forEach((name) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'cf-opt';
        b.textContent = name.replace(/\//g, '/\u200B'); // lov linjeskift etter skråstrek
        b.setAttribute('role', 'option');
        b.addEventListener('click', () => {
          choice = name;
          opts.querySelectorAll('.cf-opt').forEach((x) => x.classList.toggle('on', x === b));
          lock.disabled = false;
        });
        opts.append(b);
      });
      lock.addEventListener('click', () => {
        if (!choice) return;
        st.picks[st.step] = choice;
        st.revealed = true;
        save();
        render(true);
      });
    }

    // Bryggen i pikselgrafikk: ti planker ut over vannet. Nissen går én planke per meter.
    const SCENE = `
      <div class="cf-scene" aria-hidden="true">
        <canvas class="cf-px" width="120" height="50"></canvas>
        <div class="cf-count">0 m</div>
      </div>`;
    function renderReveal(L, animate) {
      const pick = st.picks[st.step];
      const m = metersOf(L, pick);
      const e = entryOf(L, pick) || {};
      body.innerHTML = `
        <div class="cf-card">
          <h3 class="cf-title"></h3>
          <p class="cf-measure"></p>
        </div>
        ${SCENE}
        <div class="cf-after">
          <div class="cf-result ${m ? 'ok' : 'miss'}">
            <span class="cf-meters"></span>
            <span class="cf-verdict"></span>
          </div>
          <ol class="cf-list"></ol>
          <p class="cf-source"></p>
          <button type="button" class="cf-lock cf-next"></button>
        </div>`;
      body.querySelector('.cf-title').textContent = L.title;
      body.querySelector('.cf-measure').textContent = L.measure || '';
      body.querySelector('.cf-meters').textContent = m ? `+${m} m` : '0 m';
      body.querySelector('.cf-verdict').textContent = m
        ? `${pick} er nummer ${m}${m === 10 ? ' – helt på kanten!' : ''}`
        : `${pick} er ikke på topp 10${e.rank ? ` (nr. ${e.rank})` : ''} – plask!`;
      const ol = body.querySelector('.cf-list');
      L.top.slice().sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name, 'nb')).forEach((t) => {
        const li = document.createElement('li');
        if (t.name === pick) li.className = 'me';
        li.innerHTML = '<span class="r"></span><span class="n"></span><span class="v"></span>';
        li.querySelector('.r').textContent = t.rank;
        li.querySelector('.n').textContent = t.name;
        li.querySelector('.v').textContent = t.value || '';
        ol.append(li);
      });
      body.querySelector('.cf-source').textContent = L.source ? `Kilde: ${L.source}` : '';
      const next = body.querySelector('.cf-next');
      next.textContent = st.step + 1 < lists.length ? 'Neste liste →' : 'Se resultatet';
      next.addEventListener('click', () => {
        st.step += 1;
        st.revealed = false;
        save();
        render();
        root.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      walk(m, animate);
    }

    let timers = [];
    let scene = null;
    function walk(m, animate) {
      timers.forEach(clearTimeout); timers = [];
      if (scene) scene.stop();
      const wrap = body.querySelector('.cf-scene');
      scene = pixelScene(wrap.querySelector('canvas'));
      const count = wrap.querySelector('.cf-count');
      const after = body.querySelector('.cf-after');
      const target = m || 10;
      const setStep = (i) => { scene.go(i); scene.lit(Math.min(i, 10)); count.textContent = `${Math.min(i, 10)} m`; };
      const finish = () => {
        if (m) { count.classList.add('good'); scene.stopAt(m); }
        else { count.textContent = 'PLASK!'; count.classList.add('bad'); scene.lit(0); }
        after.classList.add('show');
        if (animate) setTimeout(() => after.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 150);
      };
      if (!animate) {
        if (m) { scene.place(m); scene.lit(m); count.textContent = `${m} m`; }
        else scene.place(11, true);
        finish(); after.classList.add('now');
        return;
      }
      const STEP = 340;
      const at = (ms, fn) => timers.push(setTimeout(fn, ms));
      for (let i = 1; i <= target; i += 1) at(250 + (i - 1) * STEP, () => setStep(i));
      const t = 250 + target * STEP;
      if (m) {
        at(t + 150, () => { updateDepth(); finish(); });
      } else {
        at(t + 200, () => { count.textContent = 'FOR LANGT!'; count.classList.add('bad'); });
        at(t + 1000, () => scene.go(11));
        at(t + 1350, () => scene.fall());
        at(t + 2300, finish);
      }
    }

    function renderSummary() {
      stepEl.textContent = 'Ferdig';
      const d = total();
      body.innerHTML = `
        <div class="cf-card cf-final">
          <p class="cf-final-label">Du kom</p>
          <p class="cf-final-m"></p>
          <p class="cf-final-of"></p>
        </div>
        <ol class="cf-sum"></ol>`;
      body.querySelector('.cf-final-m').textContent = `${d} m`;
      body.querySelector('.cf-final-of').textContent = `ut på brygga (maks ${maxTotal} m)`;
      const ol = body.querySelector('.cf-sum');
      lists.forEach((L, i) => {
        const p = st.picks[i];
        const m = metersOf(L, p);
        const li = document.createElement('li');
        li.className = m ? 'ok' : 'miss';
        li.innerHTML = '<span class="t"></span><span class="p"></span><span class="m"></span>';
        li.querySelector('.t').textContent = L.title;
        li.querySelector('.p').textContent = p;
        li.querySelector('.m').textContent = m ? `${m} m` : 'falt';
        ol.append(li);
      });
      if (!st.done) { st.done = true; save(); }
      onDone(true);
    }

    render();
    return () => { timers.forEach(clearTimeout); if (scene) scene.stop(); };
  }


  // ---------- Pikselscene (120 × 50 piksler, skaleres opp) ----------
  const PAL = {
    R: '#C8283A', D: '#8E1624', W: '#F3E6D3', S: '#F2C29B', K: '#2A1A14', G: '#D6AE68', B: '#5A3A22', P: '#E88A8A'
  };
  const NISSE = {
    stand: ['.....W.', '....RR.', '...RRR.', '..RRRR.', '.WWWWW.', '.SKSKS.', '.WSPSW.', '.WWWWW.', 'RRWWWRR', 'RRRWRRR', 'SKKGKKS', '.DD.DD.', '.BB.BB.'],
    walk1: ['.....W.', '....RR.', '...RRR.', '..RRRR.', '.WWWWW.', '.SKSKS.', '.WSPSW.', '.WWWWW.', 'RRWWWRR', 'RRRWRRR', 'SKKGKKS', '.DD..DD', 'BB....B'],
    walk2: ['.....W.', '....RR.', '...RRR.', '..RRRR.', '.WWWWW.', '.SKSKS.', '.WSPSW.', '.WWWWW.', 'RRWWWRR', 'RRRWRRR', 'SKKGKKS', '..DDD..', '..BBB..'],
    fall: ['S.....S', 'R..W..R', 'R..RR.R', 'R.RRR.R', 'RWWWWWR', '.SKSKS.', '.WSKSW.', '.WWWWW.', '..WWW..', '.RRWRR.', '.KKGKK.', '.DD.DD.', '.BB.BB.']
  };
  const DIG = {
    0: ['111', '101', '101', '101', '111'], 1: ['010', '110', '010', '010', '111'], 2: ['111', '001', '111', '100', '111'],
    3: ['111', '001', '011', '001', '111'], 4: ['101', '101', '111', '001', '001'], 5: ['111', '100', '111', '001', '111'],
    6: ['111', '100', '111', '101', '111'], 7: ['111', '001', '010', '010', '010'], 8: ['111', '101', '111', '101', '111'], 9: ['111', '101', '111', '001', '111']
  };
  const PIER_X = 12, PLANK = 9, PIER_Y = 31, WATER_Y = 41;
  const centerOf = (i) => (i <= 0 ? 6 : PIER_X + (i - 1) * PLANK + 4);

  function pixelScene(cv) {
    const g = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    const stars = Array.from({ length: 14 }, (_, k) => [(k * 37 + 11) % W, (k * 13 + 3) % 22, k % 3]);
    let x = centerOf(0), tx = x, lit = 0, stop = 0, y = 0, vy = 0, falling = false, gone = false, splashT = -1;
    let last = performance.now(), walkT = 0, raf = 0, t0 = last;
    const px = (c, X, Y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(X, Y, w, h); };
    const sprite = (rows, X, Y) => rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.') px(PAL[ch], X + i, Y + j); }));
    function draw(now) {
      const dt = Math.min(50, now - last); last = now;
      const t = (now - t0) / 1000;
      // himmel i bånd
      ['#1C071C', '#240A24', '#2C0D2C', '#341034', '#3D133D'].forEach((c, k) => px(c, 0, k * 9, W, 9));
      stars.forEach(([sx, sy, k]) => { if (Math.sin(t * 2 + k * 2 + sx) > -0.3) px(k ? '#D6AE68' : '#F3E6D3', sx, sy); });
      // land med snø
      px('#3B2E25', 0, PIER_Y, PIER_X, H - PIER_Y); px('#5E4A3C', 0, PIER_Y + 1, PIER_X - 2, 3);
      px('#F3E6D3', 0, PIER_Y - 1, PIER_X, 1); px('#F3E6D3', 0, PIER_Y, 4, 1); px('#F3E6D3', 7, PIER_Y, 3, 1);
      // juletre på land
      px('#2F6B3A', 2, PIER_Y - 6, 1, 1); px('#2F6B3A', 1, PIER_Y - 5, 3, 2); px('#2F6B3A', 0, PIER_Y - 3, 5, 2); px('#5A3A22', 2, PIER_Y - 1, 1, 1); px('#D6AE68', 2, PIER_Y - 7);
      // vann
      px('#1C3A4D', 0, WATER_Y, W, H - WATER_Y); px('#2E5E77', 0, WATER_Y, W, 2);
      for (let wx = 0; wx < W; wx += 1) {
        const ph = Math.floor(t * 6);
        if ((wx + ph) % 12 < 3) px('#6FA3BD', wx, WATER_Y);
        if ((wx - ph + 5) % 17 < 2) px('#3F7A96', wx, WATER_Y + 4);
        if ((wx + ph * 2 + 3) % 23 < 2) px('#3F7A96', wx, WATER_Y + 7);
      }
      // stolper og planker
      for (let i = 1; i <= 10; i += 1) {
        const X = PIER_X + (i - 1) * PLANK;
        if (i % 2 === 0) px('#4A3423', X + 6, PIER_Y + 2, 2, H - PIER_Y - 2);
        const on = i <= lit, st = i === stop;
        px(st ? '#FFE39A' : on ? '#E6C687' : '#A07850', X, PIER_Y, PLANK - 1, 1);
        px(st ? '#D6AE68' : on ? '#B98E4E' : '#6E4E33', X, PIER_Y + 1, PLANK - 1, 1);
        // tall under planken
        const s = String(i), dx = X + Math.floor((PLANK - 1 - (s.length * 4 - 1)) / 2);
        [...s].forEach((d, k) => DIG[d].forEach((r, j) => [...r].forEach((b, q) => { if (b === '1') px(st ? '#FFE39A' : 'rgba(243,230,211,.55)', dx + k * 4 + q, PIER_Y + 3 + j); })));
      }
      // nissen
      if (!falling) {
        const dir = Math.sign(tx - x);
        if (dir) { x += dir * Math.min(Math.abs(tx - x), (PLANK / 340) * dt); walkT += dt; } else walkT = 0;
        const fr = dir ? (Math.floor(walkT / 110) % 2 ? NISSE.walk1 : NISSE.walk2) : NISSE.stand;
        const bob = dir && Math.floor(walkT / 110) % 2 ? -1 : 0;
        sprite(fr, Math.round(x) - 3, PIER_Y - 13 + bob);
      } else if (!gone) {
        vy += dt * 0.00035; y += vy * dt;
        const Y = Math.round(PIER_Y - 13 + y);
        if (Y > WATER_Y - 4) { gone = true; splashT = now; }
        else sprite(NISSE.fall, Math.round(x) - 3, Y);
      }
      // plask
      if (splashT >= 0) {
        const s = (now - splashT) / 1000, cx = Math.round(x);
        if (s < 0.9) {
          [[-1, -1.0], [1, -1.0], [-2, -0.7], [2, -0.7], [0, -1.3]].forEach(([vx, v]) => {
            const dX = Math.round(cx + vx * s * 9), dY = Math.round(WATER_Y - 1 + v * s * 22 + 30 * s * s);
            if (dY < WATER_Y) px('#F3E6D3', dX, dY);
          });
        }
        const rr = Math.min(9, Math.floor(s * 8));
        if (s < 2.5) { px('#B9DCEC', cx - rr - 1, WATER_Y, 2, 1); px('#B9DCEC', cx + rr, WATER_Y, 2, 1); }
        if (s > 0.6) { const bub = Math.floor(s * 3) % 2; px('#B9DCEC', cx + bub, WATER_Y + 2); }
        px('#C8283A', cx - 1, WATER_Y + 1, 2, 1); px('#F3E6D3', cx + 1, WATER_Y + 1); // lua flyter
      }
      raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);
    return {
      go(i) { tx = centerOf(i); },
      lit(n) { lit = n; },
      stopAt(n) { stop = n; lit = n; },
      fall() { falling = true; vy = -0.035; },
      place(i, fallen) { x = tx = centerOf(i); if (fallen) { falling = true; gone = true; splashT = performance.now() - 5000; } },
      stop() { cancelAnimationFrame(raf); }
    };
  }

  // Kun for testing: velg det dypeste svaret på hver liste
  const solvedState = (puzzle) => {
    const { lists } = decode(puzzle.data);
    return {
      picks: lists.map((L) => L.top.slice().sort((a, b) => b.rank - a.rank)[0].name),
      step: lists.length, revealed: false, done: true
    };
  };

  return { mount, solvedState };
})();
