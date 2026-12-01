// =============================================================
//  Fermi: anslå et stort tall. Ett forsøk per spørsmål.
//  Bommer du med 50 % for høyt, får du ×1.5. Til slutt: Fermi-snitt
//  (geometrisk snitt av alle ×-ene), så én vill bom ikke ødelegger alt.
//  Data (base64-JSON): { questions: [ { q, answer, answerText, source, fact? } ] }
// =============================================================
window.Games = window.Games || {};

window.Games.fermi = (function () {
  const decode = (s) => JSON.parse(decodeURIComponent(escape(atob(s))));

  // ---------- tall: lese og skrive på norsk ----------
  const WORDS = [
    [1e21, 'trilliard', 'trilliarder'],
    [1e18, 'trillion', 'trillioner'],
    [1e15, 'billiard', 'billiarder'],
    [1e12, 'billion', 'billioner'],
    [1e9, 'milliard', 'milliarder'],
    [1e6, 'million', 'millioner']
  ];
  const SUFFIX = [
    [/^(tusen|k)$/, 1e3],
    [/^(mill(ion(er)?)?|mln)$/, 1e6],
    [/^(mrd|milliard(er)?)$/, 1e9],
    [/^(bill(ion(er)?)?)$/, 1e12],
    [/^(billiard(er)?)$/, 1e15],
    [/^(trill(ion(er)?)?)$/, 1e18],
    [/^(trilliard(er)?)$/, 1e21]
  ];

  // «12 mill», «20 000 000», «1,5 mrd», «3e9» → tall (eller null)
  function parse(raw) {
    let s = String(raw || '').trim().toLowerCase().replace(/[  \s]+/g, ' ');
    if (!s) return null;
    const m = s.match(/^([0-9][0-9 .,]*)(?:\s*e\s*([0-9]+))?\s*([a-zæøå]*)\.?$/);
    if (!m) return null;
    let num = m[1].replace(/ /g, '');
    // Komma er desimaltegn. Punktum: tusenskille hvis mønsteret er 1.000.000, ellers desimal.
    if (/^\d{1,3}(\.\d{3})+$/.test(num)) num = num.replace(/\./g, '');
    num = num.replace(',', '.');
    if ((num.match(/\./g) || []).length > 1) return null;
    let v = parseFloat(num);
    if (!isFinite(v)) return null;
    if (m[2]) v *= Math.pow(10, parseInt(m[2], 10));
    if (m[3]) {
      const hit = SUFFIX.find(([re]) => re.test(m[3]));
      if (!hit) return null;
      v *= hit[1];
    }
    return v > 0 ? v : null;
  }

  const nb = (n, d = 0) => n.toLocaleString('nb-NO', { maximumFractionDigits: d });
  // 20000000000000000 → «20 billiarder»; 7164 → «7 164»
  function words(n) {
    for (const [base, one, many] of WORDS) {
      if (n >= base) {
        const x = n / base;
        const r = x >= 100 ? Math.round(x) : x >= 10 ? Math.round(x * 10) / 10 : Math.round(x * 100) / 100;
        return `${nb(r, 2)} ${r === 1 ? one : many}`;
      }
    }
    return nb(n, n < 10 ? 2 : 0);
  }
  const factorOf = (guess, ans) => Math.max(guess / ans, ans / guess);
  const fmtX = (f) => `×${f < 100 ? f.toLocaleString('nb-NO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : nb(Math.round(f))}`;
  const tier = (f) => (f <= 1.2 ? 'gold' : f <= 1.5 ? 'good' : f <= 2 ? 'ok' : f <= 3 ? 'meh' : 'bad');
  const RATING = [
    [1.2, 'Fermi selv ville vært stolt 🏆'],
    [1.5, 'Imponerende!'],
    [2, 'Godkjent'],
    [3, 'Nja, litt på jordet'],
    [Infinity, 'Nissen ler litt av deg 🎅']
  ];

  function mount(root, puzzle, day, onDone) {
    const qs = decode(puzzle.data).questions;
    const storeKey = `pappa-${day}`;
    let st = { guesses: [], step: 0, revealed: false };
    try {
      const s = JSON.parse(localStorage.getItem(storeKey));
      if (s && Array.isArray(s.guesses)) st = s;
    } catch (e) { /* ignorer */ }
    const save = () => { try { localStorage.setItem(storeKey, JSON.stringify(st)); } catch (e) { /* ignorer */ } };

    root.innerHTML = `
      <div class="fm">
        <div class="cf-top"><span class="fm-step"></span><span class="fm-avg"></span></div>
        <div class="fm-body"></div>
      </div>`;
    const body = root.querySelector('.fm-body');
    const stepEl = root.querySelector('.fm-step');
    const avgEl = root.querySelector('.fm-avg');
    const factors = () => st.guesses.map((g, i) => factorOf(g, qs[i].answer));
    const fermiAvg = (fs) => Math.exp(fs.reduce((s, f) => s + Math.log(f), 0) / fs.length);

    function render() {
      const fs = factors().slice(0, st.revealed ? st.step + 1 : st.step);
      avgEl.textContent = fs.length ? `Snitt: ${fmtX(fermiAvg(fs))}` : '';
      if (st.step >= qs.length) return renderSummary();
      stepEl.textContent = `Spørsmål ${st.step + 1} av ${qs.length}`;
      return st.revealed ? renderReveal() : renderAsk();
    }

    function renderAsk() {
      const Q = qs[st.step];
      body.innerHTML = `
        <div class="cf-card fm-q"><h3 class="cf-title"></h3></div>
        <label class="fm-label" for="fm-in">Ditt anslag</label>
        <input id="fm-in" class="fm-in" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" placeholder="f.eks. 5 000 eller 3 mrd">
        <p class="fm-read" aria-live="polite">&nbsp;</p>
        <button type="button" class="cf-lock" disabled>Lås svaret</button>`;
      body.querySelector('.cf-title').textContent = Q.q;
      const inp = body.querySelector('.fm-in');
      const read = body.querySelector('.fm-read');
      const lock = body.querySelector('.cf-lock');
      const upd = () => {
        const v = parse(inp.value);
        lock.disabled = v == null;
        read.classList.toggle('err', !!inp.value.trim() && v == null);
        read.textContent = !inp.value.trim() ? ' ' : v == null ? 'Skriv et tall, gjerne med «mill» eller «mrd»' : `= ${words(v)}`;
      };
      inp.addEventListener('input', upd);
      const submit = () => {
        const v = parse(inp.value);
        if (v == null) return;
        st.guesses[st.step] = v;
        st.revealed = true;
        save();
        render();
        body.querySelector('.fm-res').classList.add('pop');
      };
      lock.addEventListener('click', submit);
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
      setTimeout(() => inp.focus({ preventScroll: true }), 50);
    }

    function renderReveal() {
      const Q = qs[st.step];
      const g = st.guesses[st.step];
      const f = factorOf(g, Q.answer);
      const exact = f < 1.005;
      body.innerHTML = `
        <div class="cf-card fm-q"><h3 class="cf-title"></h3></div>
        <div class="fm-res ${tier(f)}">
          <span class="fm-x"></span>
          <span class="fm-dir"></span>
        </div>
        <dl class="fm-cmp">
          <div><dt>Ditt anslag</dt><dd class="fm-g"></dd></div>
          <div><dt>Riktig svar</dt><dd class="fm-a"></dd></div>
        </dl>
        <p class="fm-fact"></p>
        <p class="cf-source"></p>
        <button type="button" class="cf-lock cf-next"></button>`;
      body.querySelector('.cf-title').textContent = Q.q;
      body.querySelector('.fm-x').textContent = fmtX(f);
      body.querySelector('.fm-dir').textContent = exact ? 'Helt perfekt!' : g > Q.answer ? 'for høyt' : 'for lavt';
      body.querySelector('.fm-g').textContent = words(g);
      body.querySelector('.fm-a').textContent = Q.answerText || words(Q.answer);
      const fact = body.querySelector('.fm-fact');
      fact.textContent = Q.fact || '';
      fact.hidden = !Q.fact;
      body.querySelector('.cf-source').textContent = Q.source ? `Kilde: ${Q.source}` : '';
      const next = body.querySelector('.cf-next');
      next.textContent = st.step + 1 < qs.length ? 'Neste spørsmål →' : 'Se resultatet';
      next.addEventListener('click', () => {
        st.step += 1;
        st.revealed = false;
        save();
        render();
        root.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }

    function renderSummary() {
      stepEl.textContent = 'Ferdig!';
      const fs = factors();
      const avg = fermiAvg(fs);
      const rating = RATING.find(([lim]) => avg <= lim)[1];
      body.innerHTML = `
        <div class="cf-card cf-final">
          <p class="cf-final-label">I snitt bommet du med</p>
          <p class="cf-final-m fm-big ${tier(avg)}"></p>
          <p class="fm-rating"></p>
        </div>
        <ul class="cf-sum"></ul>
        <p class="cf-hint">&gt; betyr for høyt, &lt; betyr for lavt. Fermi-snitt: hver bom teller like mye, enten den er for høy eller for lav.</p>`;
      body.querySelector('.fm-big').textContent = fmtX(avg);
      body.querySelector('.fm-rating').textContent = rating;
      const ul = body.querySelector('.cf-sum');
      qs.forEach((Q, i) => {
        const li = document.createElement('li');
        li.className = `fm-row ${tier(fs[i])}`;
        li.innerHTML = '<span class="t"></span><span class="m"><span class="d"></span></span>';
        li.querySelector('.t').textContent = Q.short || Q.q;
        const g = st.guesses[i];
        const d = li.querySelector('.d');
        d.textContent = fs[i] < 1.005 ? '=' : g > Q.answer ? '>' : '<';
        d.title = fs[i] < 1.005 ? 'perfekt' : g > Q.answer ? 'for høyt' : 'for lavt';
        li.querySelector('.m').append(fmtX(fs[i]));
        ul.append(li);
      });
      if (!st.done) { st.done = true; save(); }
      onDone(true);
    }

    render();
    return () => {};
  }

  function solvedState(puzzle) {
    const qs = decode(puzzle.data).questions;
    return { guesses: qs.map((q) => q.answer), step: qs.length, revealed: false, done: true };
  }

  // eksponert for testing
  return { mount, solvedState, _parse: parse, _words: words };
})();
