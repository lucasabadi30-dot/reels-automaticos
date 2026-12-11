// Corre dentro de Chromium. window.__DATA trae la línea de tiempo; window.__frame(t) deja la
// página exactamente como debe verse en el segundo t (sin animaciones de reloj real), así cada
// cuadro es una función pura del tiempo.
(() => {
  const D = window.__DATA;
  const P = D.paleta;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const ease = (x) => 1 - Math.pow(1 - clamp(x), 3);
  const back = (x) => { x = clamp(x); const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
  const bounce = (x) => {
    x = clamp(x); const n = 7.5625, d = 2.75;
    if (x < 1 / d) return n * x * x;
    if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
    if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
    return n * (x -= 2.625 / d) * x + 0.984375;
  };
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const emo = (e, px) => { const x = el('div', 'emo', esc(e)); x.style.fontSize = px + 'px'; return x; };
  // Pseudoaleatorio determinístico (mulberry32) a partir de la semilla del guion.
  let s = D.semilla >>> 0;
  const rnd = () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  // ---------- Fondo ----------
  const fondo = document.getElementById('fondo');
  fondo.style.background = `linear-gradient(165deg, ${P.bg1}, ${P.bg2})`;
  const blobs = [P.acento, P.acento2, P.bg1].map((c, i) => {
    const b = el('div', 'blob'); b.style.background = c; b.style.opacity = i === 2 ? '.8' : '.32'; fondo.appendChild(b);
    return { b, x: rnd() * 700 - 200, y: rnd() * 1500, f: 0.15 + rnd() * 0.2, ph: rnd() * 6 };
  });
  const parts = Array.from({ length: 26 }, () => {
    const p = el('div', 'part'); const sz = 4 + rnd() * 10; p.style.width = p.style.height = sz + 'px';
    p.style.opacity = String(0.08 + rnd() * 0.25); fondo.appendChild(p);
    return { p, x: rnd() * 1080, y: rnd() * 1920, v: 20 + rnd() * 60, w: rnd() * 6 };
  });
  fondo.appendChild(el('div', '', '')).id = 'vineta';

  // ---------- Escenas ----------
  const camara = document.getElementById('camara');
  const fmtNum = (txt) => {
    const m = /^([^\d-]*)(-?[\d.,]+)(.*)$/.exec(txt);
    if (!m) return null;
    const crudo = m[2].replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
    const valor = Number(crudo);
    if (!Number.isFinite(valor)) return null;
    const dec = (crudo.split('.')[1] || '').length;
    const agrupar = /\d\.\d{3}/.test(m[2]) || Math.abs(valor) >= 10000; // los años (1096) van sin punto
    return { pre: m[1], post: m[3], valor, f: (v) => v.toLocaleString('es-AR', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: agrupar }) };
  };
  const arrowSvg = (w) => `<svg width="${w}" height="90" viewBox="0 0 ${w} 90"><path d="M8 45 H${w - 50}" stroke="${P.acento}" stroke-width="22" stroke-linecap="round"/><path d="M${w - 70} 12 L${w - 10} 45 L${w - 70} 78" fill="none" stroke="${P.acento}" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

  const TIPOS = {
    emoji([e, anim = 'pop']) {
      const x = emo(e, 560);
      return { el: x, up(lt, d) {
        let tx = 0, ty = 0, r = 0, sc = back(lt / 0.45);
        if (anim === 'shake') tx = Math.sin(lt * 42) * 16 * Math.exp(-lt * 1.2);
        if (anim === 'float') { ty = Math.sin(lt * 2.2) * 34; r = Math.sin(lt * 1.6) * 6; }
        if (anim === 'spin') r = lt * 110;
        if (anim === 'zoom') sc *= 0.7 + clamp(lt / d) * 0.55;
        if (anim === 'fall') { ty = -1100 * (1 - bounce(lt / 0.9)); sc = 1; }
        if (anim === 'latido') sc *= 1 + 0.1 * Math.pow(Math.abs(Math.sin(lt * Math.PI * 1.25)), 10);
        if (anim === 'rebote') ty = -Math.abs(Math.sin(lt * 4.2)) * 140;
        if (anim === 'temblor') { tx = Math.sin(lt * 71) * 7 + Math.sin(lt * 53) * 5; ty = Math.cos(lt * 67) * 6; }
        x.style.transform = `translate(${tx}px,${ty}px) rotate(${r}deg) scale(${sc})`;
      } };
    },
    par([a, b, modo = 'vs']) {
      const f = el('div', 'fila'); const A = emo(a, 360), B = emo(b, 360);
      let M;
      if (modo === 'flecha') { M = el('div', '', arrowSvg(220)); }
      else { M = el('div', 'chapa', modo === 'vs' ? 'VS' : modo === 'igual' ? '=' : '+'); M.style.background = P.acento; }
      f.append(A, M, B);
      return { el: f, up(lt) {
        const ia = ease(lt / 0.4), ib = ease((lt - 0.3) / 0.4), im = back((lt - 0.55) / 0.35);
        A.style.transform = `translateX(${(1 - ia) * -700}px) rotate(${(1 - ia) * -20}deg)`;
        B.style.transform = `translateX(${(1 - ib) * 700}px) rotate(${(1 - ib) * 20}deg)`;
        B.style.opacity = String(clamp((lt - 0.3) / 0.2));
        M.style.transform = modo === 'flecha' ? `scaleX(${clamp(im)})` : `scale(${im})`; M.style.transformOrigin = 'left center';
        M.style.opacity = String(clamp((lt - 0.55) / 0.15));
      } };
    },
    numero([valor, unidad = '', e]) {
      const c = el('div', 'col'); let E;
      if (e) { E = emo(e, 230); c.appendChild(E); }
      const n = el('div', 'num sombra'); n.style.color = '#fff'; c.appendChild(n);
      const u = el('div', 'unidad', esc(unidad)); u.style.color = P.acento; c.appendChild(u);
      const nf = fmtNum(valor);
      return { el: c, up(lt, d) {
        const k = ease(lt / Math.min(1.3, d * 0.55));
        n.textContent = nf ? nf.pre + nf.f(nf.valor * k) + nf.post : valor;
        n.style.transform = `scale(${back(lt / 0.4) * (1 + 0.04 * Math.sin(lt * 3))})`;
        u.style.opacity = String(clamp((lt - 0.35) / 0.3));
        if (E) E.style.transform = `translateY(${Math.sin(lt * 2.4) * 14}px) scale(${back((lt - 0.1) / 0.4)})`;
      } };
    },
    barra([pct, etiqueta = '', e]) {
      const c = el('div', 'col'); let E;
      if (e) { E = emo(e, 220); c.appendChild(E); }
      if (etiqueta) { const l = el('div', 'etiqueta', esc(etiqueta)); c.appendChild(l); }
      const caja = el('div'); caja.style.cssText = 'width:860px;height:120px;border-radius:60px;background:rgba(255,255,255,.16);border:8px solid rgba(255,255,255,.85);overflow:hidden;position:relative';
      const fill = el('div'); fill.style.cssText = `height:100%;width:0;border-radius:60px;background:linear-gradient(90deg,${P.acento2},${P.acento})`;
      caja.appendChild(fill); c.appendChild(caja);
      const n = el('div', 'num sombra'); n.style.fontSize = '170px'; c.appendChild(n);
      const p = Number(pct);
      return { el: c, up(lt, d) {
        const k = ease((lt - 0.25) / Math.min(1.4, d * 0.6));
        fill.style.width = p * k + '%';
        n.textContent = Math.round(p * k) + '%';
        c.style.transform = `scale(${back(lt / 0.4)})`;
      } };
    },
    grupo([e, cant]) {
      const n = Number(cant);
      const px = n <= 1 ? 480 : n <= 4 ? 280 : n <= 9 ? 210 : n <= 16 ? 165 : n <= 25 ? 135 : 108;
      const g = el('div'); g.style.cssText = `display:flex;flex-wrap:wrap;justify-content:center;align-content:center;gap:12px;width:${n <= 4 ? 700 : 960}px`;
      const items = Array.from({ length: n }, () => { const x = emo(e, px); g.appendChild(x); return x; });
      return { el: g, up(lt, d) {
        const paso = Math.min(0.09, (d * 0.6) / n);
        items.forEach((x, i) => { const k = back((lt - i * paso) / 0.3); x.style.transform = `scale(${k}) translateY(${Math.sin(lt * 3 + i) * 6}px)`; x.style.opacity = String(clamp((lt - i * paso) / 0.1)); });
      } };
    },
    orbita([centro, ...sats]) {
      const w = el('div'); w.style.cssText = 'position:relative;width:1000px;height:1000px';
      const C = emo(centro, 380); C.style.cssText += ';position:absolute;left:310px;top:310px';
      w.appendChild(C);
      const S = sats.map((e) => { const x = emo(e, 150); x.style.cssText += ';position:absolute;left:425px;top:425px'; w.appendChild(x); return x; });
      return { el: w, up(lt) {
        C.style.transform = `scale(${back(lt / 0.45) * (1 + 0.03 * Math.sin(lt * 2))})`;
        S.forEach((x, i) => {
          const a = lt * 1.3 + (i * 2 * Math.PI) / S.length, z = Math.sin(a);
          x.style.transform = `translate(${Math.cos(a) * 400 * ease(lt / 0.6)}px,${z * 150}px) scale(${(0.75 + 0.35 * (z + 1) / 2) * clamp(lt / 0.3)})`;
          x.style.zIndex = z > 0 ? '2' : '0';
        });
        C.style.zIndex = '1';
      } };
    },
    alerta([e, texto]) {
      const c = el('div', 'col');
      const w = el('div'); w.style.cssText = 'position:relative;width:560px;height:560px;display:flex;align-items:center;justify-content:center';
      const anillo = el('div'); anillo.style.cssText = 'position:absolute;inset:0;border-radius:50%;border:22px solid #ff2d2d';
      const E = emo(e, 380); w.append(anillo, E);
      const b = el('div', 'chapa', esc(texto)); b.style.cssText += ';background:#ff2d2d;color:#fff;font-size:78px;text-transform:uppercase;text-align:center;max-width:960px';
      c.append(w, b);
      return { el: c, up(lt) {
        const pulso = (lt * 1.6) % 1;
        anillo.style.transform = `scale(${1 + pulso * 0.35})`; anillo.style.opacity = String((1 - pulso) * clamp(lt / 0.2));
        E.style.transform = `scale(${back(lt / 0.4)}) rotate(${Math.sin(lt * 30) * 6 * Math.exp(-lt * 2)}deg)`;
        b.style.transform = `scale(${back((lt - 0.35) / 0.35)})`;
        b.style.opacity = String(clamp((lt - 0.35) / 0.1) * (0.85 + 0.15 * Math.sign(Math.sin(lt * 9))));
      } };
    },
    reloj([cant, unidad]) {
      const c = el('div', 'col');
      const ticks = Array.from({ length: 12 }, (_, i) => `<line x1="250" y1="40" x2="250" y2="${i % 3 ? 70 : 90}" stroke="#222" stroke-width="${i % 3 ? 8 : 14}" stroke-linecap="round" transform="rotate(${i * 30} 250 250)"/>`).join('');
      const svg = el('div', '', `<svg width="500" height="500" viewBox="0 0 500 500"><circle cx="250" cy="250" r="232" fill="#fff" stroke="${P.acento}" stroke-width="22"/>${ticks}<line id="hh" x1="250" y1="250" x2="250" y2="135" stroke="#111" stroke-width="20" stroke-linecap="round"/><line id="mm" x1="250" y1="250" x2="250" y2="70" stroke="${P.acento2}" stroke-width="13" stroke-linecap="round"/><circle cx="250" cy="250" r="18" fill="#111"/></svg>`);
      const n = el('div', 'num sombra', esc(cant)); n.style.fontSize = '170px';
      const u = el('div', 'unidad', esc(unidad)); u.style.color = P.acento;
      c.append(svg, n, u);
      const hh = svg.querySelector('#hh'), mm = svg.querySelector('#mm');
      return { el: c, up(lt) {
        hh.setAttribute('transform', `rotate(${lt * 60} 250 250)`); mm.setAttribute('transform', `rotate(${lt * 720} 250 250)`);
        svg.style.transform = `scale(${back(lt / 0.45)})`;
        n.style.transform = `scale(${back((lt - 0.3) / 0.35)})`; u.style.opacity = String(clamp((lt - 0.45) / 0.3));
      } };
    },
    lupa([e, detalle]) {
      const w = el('div'); w.style.cssText = 'position:relative;width:1000px;height:1000px';
      const E = emo(e, 560); E.style.cssText += ';position:absolute;left:150px;top:140px';
      const lupa = el('div'); lupa.style.cssText = 'position:absolute;left:340px;top:400px;width:430px;height:430px';
      const vidrio = el('div'); vidrio.style.cssText = `position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle at 35% 30%,#ffffff,#dfe9f2);border:26px solid ${P.acento};display:flex;align-items:center;justify-content:center;box-shadow:0 30px 60px rgba(0,0,0,.45);overflow:hidden`;
      const det = emo(detalle, 230); vidrio.appendChild(det);
      const mango = el('div'); mango.style.cssText = `position:absolute;width:70px;height:230px;border-radius:35px;background:${P.acento};left:360px;top:340px;transform:rotate(-45deg)`;
      lupa.append(mango, vidrio); w.append(E, lupa);
      return { el: w, up(lt) {
        E.style.transform = `scale(${back(lt / 0.45)})`;
        const k = ease((lt - 0.35) / 0.6);
        lupa.style.transform = `translate(${(1 - k) * 600 + Math.sin(lt * 1.8) * 22}px,${(1 - k) * 700 + Math.cos(lt * 1.5) * 18}px)`;
        det.style.transform = `scale(${0.6 + 0.4 * k})`;
      } };
    },
    texto([frase]) {
      const w = el('div'); w.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:center;gap:4px 34px;width:960px';
      const pals = frase.split(/\s+/).map((p, i) => {
        const x = el('div', 'sombra', esc(p.toUpperCase()));
        const L = frase.replace(/\s+/g, '').length;
        x.style.cssText += `;font-weight:900;font-size:${L > 28 ? 110 : L > 16 ? 140 : 175}px;line-height:1.05;color:${i % 2 ? P.acento : '#fff'}`;
        w.appendChild(x); return x;
      });
      return { el: w, up(lt) {
        pals.forEach((x, i) => { const k = clamp((lt - i * 0.17) / 0.22); x.style.opacity = String(k); x.style.transform = `scale(${2.2 - 1.2 * ease(k)}) rotate(${(1 - k) * (i % 2 ? 8 : -8)}deg)`; });
      } };
    },
    check([e, si]) {
      const w = el('div'); w.style.cssText = 'position:relative;width:700px;height:700px';
      const E = emo(e, 500); E.style.cssText += ';position:absolute;left:100px;top:100px';
      const sello = emo(si === 'si' ? '✅' : '❌', 280); sello.style.cssText += ';position:absolute;left:430px;top:420px';
      w.append(E, sello);
      return { el: w, up(lt) {
        E.style.transform = `scale(${back(lt / 0.45)})`;
        const k = clamp((lt - 0.5) / 0.22);
        sello.style.opacity = String(k); sello.style.transform = `scale(${2.6 - 1.6 * ease(k)}) rotate(${-14 * ease(k)}deg)`;
        E.style.filter = si === 'no' && k >= 1 ? 'grayscale(.6) drop-shadow(0 28px 36px rgba(0,0,0,.45))' : '';
      } };
    },
    escala(items) {
      const f = el('div', 'fila'); f.style.alignItems = 'flex-end'; f.style.gap = '24px';
      const n = items.length, base = n > 3 ? 110 : 150, tope = n > 3 ? 330 : 420;
      const E = items.map((e, i) => { const x = emo(e, Math.round(base * Math.pow(tope / base, i / (n - 1)))); f.appendChild(x); return x; });
      return { el: f, up(lt) { E.forEach((x, i) => { const k = back((lt - i * 0.35) / 0.4); x.style.transform = `scale(${k})`; x.style.opacity = String(clamp((lt - i * 0.35) / 0.1)); }); } };
    },
    termometro([valor, unidad]) {
      const f = el('div', 'fila'); f.style.gap = '70px';
      const t = el('div'); t.style.cssText = 'position:relative;width:200px;height:820px';
      const tubo = el('div'); tubo.style.cssText = 'position:absolute;left:55px;top:0;width:90px;height:700px;border-radius:45px;background:rgba(255,255,255,.2);border:10px solid #fff;overflow:hidden';
      const liq = el('div'); liq.style.cssText = 'position:absolute;left:0;right:0;bottom:0;height:0';
      tubo.appendChild(liq);
      const bulbo = el('div'); bulbo.style.cssText = 'position:absolute;left:0;bottom:0;width:200px;height:200px;border-radius:50%;border:10px solid #fff;box-sizing:border-box';
      t.append(tubo, bulbo);
      const c = el('div', 'col'); const n = el('div', 'num sombra'); n.style.fontSize = '210px';
      const u = el('div', 'unidad', esc(unidad)); u.style.color = P.acento; c.append(n, u);
      f.append(t, c);
      const nf = fmtNum(valor); const v = nf ? nf.valor : 0;
      const nivel = clamp((v + 50) / 150, 0.05, 1);
      const col = v < 5 ? '#3fa9ff' : v < 30 ? '#ffb020' : '#ff3b2f';
      liq.style.background = col; bulbo.style.background = col;
      return { el: f, up(lt, d) {
        const k = ease((lt - 0.2) / Math.min(1.3, d * 0.6));
        liq.style.height = nivel * k * 100 + '%';
        n.textContent = nf ? nf.pre + nf.f(v * k) + nf.post : valor;
        f.style.transform = `scale(${back(lt / 0.4)})`;
      } };
    },
    camino(items) {
      const f = el('div', 'fila'); f.style.gap = '10px'; f.style.flexWrap = 'wrap'; f.style.width = '1000px';
      const px = items.length <= 3 ? 220 : 160;
      const partes = [];
      items.forEach((e, i) => {
        if (i) { const a = el('div', '', arrowSvg(items.length <= 3 ? 110 : 80)); f.appendChild(a); partes.push(a); }
        const x = emo(e, px); f.appendChild(x); partes.push(x);
      });
      return { el: f, up(lt, d) {
        const paso = Math.min(0.45, (d * 0.7) / partes.length);
        partes.forEach((x, i) => { const k = back((lt - i * paso) / 0.35); x.style.transform = `scale(${k})`; x.style.opacity = String(clamp((lt - i * paso) / 0.1)); });
      } };
    },
  };

  const escenas = D.escenas.map((e) => {
    const cont = el('div', 'escena');
    const r = TIPOS[e.tipo](e.args);
    cont.appendChild(r.el); camara.appendChild(cont);
    return { ...e, cont, up: r.up };
  });

  // ---------- Título (primeros segundos) y subtítulos ----------
  const titulo = document.getElementById('titulo');
  titulo.textContent = D.titulo; titulo.style.background = P.acento;
  const subs = document.getElementById('subs');
  const marca = document.getElementById('marca'); marca.textContent = D.marca || '';
  const mayus = D.estiloSubs === 'mayus';
  let chunkActual = -1, spans = [];

  window.__frame = (t) => {
    for (const b of blobs) b.b.style.transform = `translate(${b.x + Math.sin(t * b.f + b.ph) * 160}px,${b.y + Math.cos(t * b.f * 0.8 + b.ph) * 200}px)`;
    for (const p of parts) p.p.style.transform = `translate(${p.x + Math.sin(t + p.w) * 20}px,${((p.y - t * p.v) % 1920 + 1920) % 1920}px)`;

    let golpe = 0;
    for (const e of escenas) if (t >= e.ini) golpe = Math.max(golpe, Math.exp(-(t - e.ini) * 7));
    camara.style.transform = `scale(${1 + 0.055 * golpe + 0.012 * Math.sin(t * 0.7)}) rotate(${golpe * 0.8}deg)`;

    for (const e of escenas) {
      const lt = t - e.ini, dur = e.fin - e.ini;
      const activa = lt >= -0.02 && t < e.fin;
      e.cont.style.display = activa ? 'flex' : 'none';
      if (!activa) continue;
      const salida = clamp((t - (e.fin - 0.16)) / 0.16);
      e.cont.style.opacity = String(clamp(lt / 0.12) * (1 - salida));
      e.up(Math.max(0, lt), dur);
    }

    const finTitulo = D.escenas[0].fin;
    titulo.style.opacity = String(clamp(t / 0.15) * (1 - clamp((t - finTitulo + 0.25) / 0.25)));
    titulo.style.transform = `scale(${back(t / 0.4)})`;

    let c = -1;
    for (let i = 0; i < D.chunks.length; i++) if (t >= D.chunks[i].ini && t < D.chunks[i].fin) c = i;
    if (c !== chunkActual) {
      chunkActual = c; subs.innerHTML = '';
      spans = c < 0 ? [] : D.chunks[c].palabras.map((p) => { const s = el('span', 'pal', esc(mayus ? p.txt.toUpperCase() : p.txt)); subs.appendChild(s); return { s, p }; });
    }
    if (c >= 0) {
      const k = clamp((t - D.chunks[c].ini) / 0.12);
      subs.style.transform = `scale(${0.82 + 0.18 * back(k)})`;
      let activa = -1; spans.forEach((x, i) => { if (t >= x.p.ini) activa = i; });
      spans.forEach((x, i) => { x.s.style.color = i === activa ? P.acento : '#fff'; x.s.style.transform = i === activa ? 'scale(1.05)' : 'none'; });
    }
  };
  window.__frame(0);
})();
