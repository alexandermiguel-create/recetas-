// APP: buscador, receta abierta, porciones, temporizadores, favoritas y recetas agregadas.
(() => {
  const $ = (i) => document.getElementById(i),
    esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const calma = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const COR =
    '<svg viewBox="0 0 24 24"><path d="M12 20S3.5 14.8 3.5 8.8A4.6 4.6 0 0 1 12 6.4a4.6 4.6 0 0 1 8.5 2.4C20.5 14.8 12 20 12 20z"/></svg>';

  // ---------- Papel picado del encabezado ----------
  {
    const col = ['#ffc02e', '#ffffff', '#4a0a2a', '#ff9cc0'],
      n = 14,
      w = 130;
    let s = '';
    for (let i = 0; i < n; i++) {
      const x = i * w,
        c = col[i % 4],
        y = 8 + 7 * Math.sin((i + 0.5) * 1.57);
      let p = `M${x + 6} ${y}h118v78`;
      for (let k = 5; k >= 0; k--) p += `q-9.8 15 -19.7 0`;
      p += 'z';
      const h = (cx, cy, rx, ry, g = 0) =>
        `<ellipse cx="${x + cx}" cy="${y + cy}" rx="${rx}" ry="${ry}" transform="rotate(${g} ${x + cx} ${y + cy})"/>`;
      let f = h(65, 42, 7, 7);
      for (let k = 0; k < 8; k++) {
        const a = k * 45,
          r = (a * Math.PI) / 180;
        f += h(65 + Math.sin(r) * 19, 42 - Math.cos(r) * 19, 5, 9, a);
      }
      for (const cx of [21, 109]) f += h(cx, 24, 5, 9, 45) + h(cx, 60, 5, 9, -45) + h(cx, 42, 5, 5);
      for (let k = 0; k < 8; k++) f += h(18 + k * 13.4, 10, 3, 3) + h(18 + k * 13.4, 75, 3, 3);
      s += `<path d="${p}" fill="${c}"/><g fill="#e0186c">${f}</g>`;
    }
    $('picado').setAttribute('viewBox', `0 0 ${n * w} 110`);
    $('picado').innerHTML = s + `<path d="M0 8H${n * w}" stroke="#4a0a2a" stroke-width="3"/>`;
  }

  // ---------- Vistas 3D ----------
  let P = null; // motor 3D; si no carga, la página sigue funcionando sin él
  const vistas = new Set(),
    cola = [];
  let calidad = 1;
  function medir(c, k = 1) {
    const d = Math.min(devicePixelRatio || 1, 2) * k,
      w = Math.round(c.clientWidth * d),
      h = Math.round(c.clientHeight * d);
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
      return true;
    }
  }
  function crearVista(c, o = {}) {
    const v = { c, m: null, giro: 0.35, alto: 0.62, zoom: 1, vel: 0.25, visible: false, sucio: true, ...o };
    let px,
      py,
      act = false;
    c.addEventListener('pointerdown', (e) => {
      act = true;
      px = e.clientX;
      py = e.clientY;
      c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointermove', (e) => {
      if (!act) return;
      v.giro += (e.clientX - px) * 0.011;
      v.alto = Math.min(1.45, Math.max(0.12, v.alto + (e.clientY - py) * 0.007));
      px = e.clientX;
      py = e.clientY;
      v.sucio = true;
      v.quieto = performance.now() + 2500;
    });
    for (const x of ['pointerup', 'pointercancel']) c.addEventListener(x, () => (act = false));
    const io = new IntersectionObserver(([e]) => {
      v.visible = e.isIntersecting;
      v.sucio = true;
    });
    io.observe(c);
    v.fin = () => {
      io.disconnect();
      vistas.delete(v);
    };
    vistas.add(v);
    return v;
  }
  let antes = 0,
    lentos = 0;
  function cuadro(t) {
    requestAnimationFrame(cuadro);
    if (!P) return;
    const dt = Math.min(0.06, (t - antes) / 1000);
    antes = t;
    let anim = false;
    for (const v of vistas) {
      if (!v.visible || !v.m) continue;
      const gira = !calma && t > (v.quieto || 0) && v.vel;
      if (gira) {
        v.giro += v.vel * dt;
        anim = true;
      }
      if (medir(v.c, v.tarjeta ? 1 : calidad) || gira || v.sucio) {
        v.sucio = false;
        P.dibuja(v.c, v.m, v);
      }
    }
    // En equipos lentos baja un poco la nitidez para que el giro siga fluido
    if (anim && calidad > 0.5) {
      lentos = dt > 0.045 ? lentos + 1 : Math.max(0, lentos - 1);
      if (lentos > 25) {
        calidad -= 0.25;
        lentos = 0;
      }
    }
    const f = cola.shift();
    if (f?.isConnected) {
      medir(f);
      P.dibuja(f, f.m, { giro: 0.35 });
    }
  }
  const ver = new IntersectionObserver(
    (es) =>
      es.forEach((e) => {
        if (e.isIntersecting) {
          cola.push(e.target);
          ver.unobserve(e.target);
        }
      }),
    { rootMargin: '400px' },
  );

  // ---------- Datos ----------
  let mias = [],
    favs = new Set();
  try {
    favs = new Set(JSON.parse(localStorage.getItem('sazon-favs') || '[]'));
  } catch {}
  const todas = () => [...mias, ...RECETAS],
    busca = (id) => todas().find((r) => r.id === id);
  const plano = (s) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  const dur = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);
  function num(n) {
    if (n >= 20) return String(Math.round(n / 5) * 5);
    const e = Math.floor(n + 0.001),
      r = n - e,
      f = [
        [0, ''],
        [0.25, '¼'],
        [0.33, '⅓'],
        [0.5, '½'],
        [0.67, '⅔'],
        [0.75, '¾'],
        [1, '+'],
      ].reduce((a, b) => (Math.abs(b[0] - r) < Math.abs(a[0] - r) ? b : a))[1];
    return f === '+' ? String(e + 1) : (e || '') + (e && f ? ' ' : '') + f || '¼';
  }
  const PLUR = {
    taza: 'tazas',
    cda: 'cdas',
    cdita: 'cditas',
    diente: 'dientes',
    manojo: 'manojos',
    rama: 'ramas',
    lata: 'latas',
    raja: 'rajas',
    pizca: 'pizcas',
    hoja: 'hojas',
    rebanada: 'rebanadas',
    cabeza: 'cabezas',
    pieza: 'piezas',
  };
  const SING = Object.fromEntries(Object.entries(PLUR).map((a) => a.reverse()));
  const unidad = (n, u) => (n > 1.01 ? PLUR[u] || u : SING[u] || u);
  const texto = ([q, u, n], k) =>
    q
      ? [num(q * k), unidad(q * k, u), /^(g|kg|ml|l|litros?)$/.test(u) && !/^de /.test(n) ? 'de ' + n : n]
          .filter(Boolean)
          .join(' ')
      : n;

  // ---------- Lista de recetas ----------
  let cat = 'Todas',
    activa = null;
  function chips() {
    $('chips').innerHTML = ['Todas', 'Favoritas', ...CATS]
      .map((c) => `<button type="button" aria-pressed="${c === cat}" data-c="${c}">${c}</button>`)
      .join('');
  }
  function lista() {
    const q = plano($('q').value.trim()).split(/\s+/).filter(Boolean),
      tm = +$('tiempo').value;
    const l = todas().filter(
      (r) =>
        (cat === 'Todas' || (cat === 'Favoritas' ? favs.has(r.id) : r.c === cat)) &&
        r.t <= tm &&
        q.every((p) => plano([r.n, r.c, r.x, ...r.ing.map((i) => i[2])].join(' ')).includes(p)),
    );
    $('r-tit').textContent = cat === 'Todas' ? 'Todas las recetas' : cat;
    $('cuenta').textContent = `${l.length} ${l.length === 1 ? 'receta' : 'recetas'}`;
    cola.length = 0;
    ver.disconnect();
    const co = getComputedStyle($('reja')).gridTemplateColumns.split(' ').length;
    $('reja').innerHTML =
      l
        .map(
          (r, i) =>
            `<article class="tar"><a href="#${esc(r.id)}"><div class="foto c${(i + (co % 2 ? 0 : Math.floor(i / co) * (co === 2 ? 0 : 1))) % 4}"><canvas></canvas></div><h3>${esc(r.n)}</h3><p class="dat">${dur(r.t)} · ${esc(r.d)} · ${r.p} porciones</p></a><button class="fav" data-f="${esc(r.id)}" aria-pressed="${favs.has(r.id)}" aria-label="Guardar ${esc(r.n)} en favoritas">${COR}</button></article>`,
        )
        .join('') ||
      `<p class="vacio">${cat === 'Favoritas' && !favs.size ? 'Aún no tienes favoritas. Toca el corazón de una receta para guardarla aquí.' : 'No hay recetas con esa búsqueda. Prueba con otro ingrediente o quita un filtro.'}</p>`;
    document.querySelectorAll('#reja canvas').forEach((c, i) => {
      c.m = l[i].m;
      ver.observe(c);
    });
  }
  // Al pasar el mouse, el platillo de la tarjeta gira
  $('reja').addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse' || calma) return;
    const c = e.target.closest('.tar')?.querySelector('canvas');
    if (activa?.c === c) return;
    if (activa) {
      activa.fin();
      cola.push(activa.c);
      activa = null;
    }
    if (c) activa = crearVista(c, { m: c.m, vel: 1.1, tarjeta: true });
  });
  $('reja').addEventListener('pointerleave', () => {
    if (activa) {
      activa.fin();
      cola.push(activa.c);
      activa = null;
    }
  });
  function favorita(id) {
    favs.has(id) ? favs.delete(id) : favs.add(id);
    try {
      localStorage.setItem('sazon-favs', JSON.stringify([...favs]));
    } catch {}
    document.querySelectorAll('[data-f]').forEach((b) => {
      if (b.dataset.f === id) b.setAttribute('aria-pressed', favs.has(id));
    });
    if (cat === 'Favoritas') lista();
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-f]');
    if (b) favorita(b.dataset.f);
  });
  $('chips').addEventListener('click', (e) => {
    const c = e.target.dataset.c;
    if (c) {
      cat = c;
      chips();
      lista();
    }
  });
  $('q').addEventListener('input', lista);
  $('tiempo').addEventListener('change', lista);

  // ---------- Portada ----------
  const DEST = [
    'tacos-al-pastor',
    'paella',
    'hamburguesa',
    'hotcakes',
    'pozole-rojo',
    'pizza-margarita',
    'flan',
    'agua-de-jamaica',
  ];
  let di = 0;
  const vh = crearVista($('hc'), { conMantel: true, zoom: 1.24 });
  function portada(k) {
    di = (di + k + DEST.length) % DEST.length;
    const r = busca(DEST[di]);
    vh.m = r.m;
    vh.sucio = true;
    $('h-n').textContent = r.n;
    $('h-a').href = '#' + r.id;
  }
  $('h-ant').onclick = () => portada(-1);
  $('h-sig').onclick = () => portada(1);
  portada(0);

  // ---------- Receta abierta ----------
  let vd = null,
    abierta = null;
  function abrir(r) {
    abierta = r;
    let p = r.p;
    vd?.fin();
    const M = $('receta'),
      mia = mias.includes(r);
    M.innerHTML = `<section class="det"><div class="in"><div><canvas class="giro" id="dc" role="img" aria-label="${esc(r.n)} en 3D"></canvas><div class="zoom"><button class="red" id="z-" aria-label="Alejar"><svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg></button><span>Arrastra para girar</span><button class="red" id="z+" aria-label="Acercar"><svg viewBox="0 0 24 24"><path d="M5 12h14M12 5v14"/></svg></button></div></div>
  <div><a class="volver" href="#recetas">Volver a las recetas</a><h1>${esc(r.n)}</h1><p>${esc(r.x)}</p><dl class="cifras"><div><dt>Tiempo</dt><dd>${dur(r.t)}</dd></div><div><dt>Dificultad</dt><dd>${esc(r.d)}</dd></div><div><dt>Tipo</dt><dd>${esc(r.c)}</dd></div></dl><div class="bts"><button class="osc" id="d-f"></button>${mia ? '<button class="osc" id="d-e">Editar</button><button class="osc" id="d-x">Borrar</button>' : ''}</div><span id="d-m" role="status"></span></div></div></section>
  <div class="in cuerpo"><section><h2>Ingredientes</h2><div class="porc"><button class="red" id="p-" aria-label="Menos porciones"><svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg></button><b id="p-c" aria-live="polite"></b><button class="red" id="p+" aria-label="Más porciones"><svg viewBox="0 0 24 24"><path d="M5 12h14M12 5v14"/></svg></button></div><ul class="ing">${r.ing.map(() => '<li><label><input type="checkbox"><span></span></label></li>').join('')}</ul><button class="sec" id="copia">Copiar lista del súper</button></section>
  <section><h2>Preparación</h2><ol class="pas">${r.pasos.map(([t, m], i) => `<li><p>${esc(t)}</p>${m ? `<button class="sec" data-min="${+m}" data-paso="${i + 1}">Temporizador de ${dur(+m)}</button>` : ''}</li>`).join('')}</ol></section></div>`;
    const porc = () => {
      $('p-c').textContent = `${p} ${p === 1 ? 'porción' : 'porciones'}`;
      M.querySelectorAll('.ing span').forEach((s, i) => (s.textContent = texto(r.ing[i], p / r.p)));
    };
    porc();
    $('p-').onclick = () => {
      p = Math.max(1, p - 1);
      porc();
    };
    $('p+').onclick = () => {
      p = Math.min(60, p + 1);
      porc();
    };
    const bf = () => ($('d-f').textContent = favs.has(r.id) ? 'Quitar de favoritas' : 'Guardar en favoritas');
    bf();
    $('d-f').onclick = () => {
      favorita(r.id);
      bf();
    };
    $('copia').onclick = async () => {
      const l = [...M.querySelectorAll('.ing label')]
        .filter((x) => !x.firstChild.checked)
        .map((x) => '- ' + x.lastChild.textContent);
      let ok = true;
      try {
        await navigator.clipboard.writeText(`${r.n} (${p} porciones)\n${l.join('\n')}`);
      } catch {
        ok = false;
      }
      $('copia').textContent = ok ? 'Lista copiada' : 'No se pudo copiar';
      setTimeout(() => {
        if ($('copia')) $('copia').textContent = 'Copiar lista del súper';
      }, 2000);
    };
    M.querySelectorAll('[data-min]').forEach((b) => (b.onclick = () => reloj(`${r.n}, paso ${b.dataset.paso}`, +b.dataset.min)));
    if (mia) {
      $('d-e').onclick = () => editar(r);
      let seguro = false;
      $('d-x').onclick = async () => {
        if (!seguro) {
          seguro = true;
          $('d-x').textContent = 'Sí, borrar para siempre';
          return;
        }
        try {
          guardar(r.id, null);
          location.hash = 'recetas';
        } catch {
          $('d-m').textContent = 'No se pudo borrar.';
        }
      };
    }
    vd = crearVista($('dc'), { m: r.m, conMantel: true, zoom: 1.2 });
    const z = (k) => {
      vd.zoom = Math.min(2.4, Math.max(0.7, vd.zoom * k));
      vd.sucio = true;
    };
    $('z-').onclick = () => z(1 / 1.2);
    $('z+').onclick = () => z(1.2);
  }
  function ruta() {
    const h = decodeURIComponent(location.hash.slice(1)),
      r = busca(h);
    $('casa').hidden = !!r;
    $('receta').hidden = !r;
    if (r) {
      if (abierta !== r) abrir(r);
      scrollTo({ top: 0, behavior: 'instant' });
      return;
    }
    abierta = null;
    vd?.fin();
    vd = null;
    $('receta').innerHTML = '';
    if (h === 'favoritas' || (h === 'recetas' && cat === 'Favoritas')) {
      cat = h === 'favoritas' ? 'Favoritas' : 'Todas';
      chips();
      lista();
    }
    $({ favoritas: 'recetas', recetas: 'recetas', agregar: 'agregar', inicio: 'inicio' }[h] || '')?.scrollIntoView();
  }
  addEventListener('hashchange', ruta);
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (a && a.getAttribute('href') === location.hash) {
      e.preventDefault();
      ruta();
    }
  });

  // ---------- Temporizadores ----------
  let audio;
  const relojes = [];
  function reloj(n, min) {
    try {
      audio ||= new AudioContext();
      audio.resume();
    } catch {}
    const e = document.createElement('div');
    e.className = 'rel';
    e.innerHTML = '<div><span></span><b></b></div><button>Pausar</button><button>Quitar</button>';
    e.querySelector('span').textContent = n;
    const r = { e, fin: Date.now() + min * 6e4, resta: 0 };
    const [a, b] = e.querySelectorAll('button');
    a.onclick = () => {
      if (r.resta) {
        r.fin = Date.now() + r.resta;
        r.resta = 0;
        a.textContent = 'Pausar';
      } else {
        r.resta = Math.max(1, r.fin - Date.now());
        a.textContent = 'Seguir';
      }
    };
    b.onclick = () => {
      e.remove();
      relojes.splice(relojes.indexOf(r), 1);
    };
    r.a = a;
    relojes.push(r);
    $('reloj').append(e);
    tic();
  }
  function tic() {
    for (const r of relojes) {
      if (r.listo) continue;
      const s = Math.max(0, Math.ceil((r.resta || r.fin - Date.now()) / 1000));
      r.e.querySelector('b').textContent = s
        ? `${s >= 3600 ? Math.floor(s / 3600) + ':' : ''}${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
        : '¡Tiempo!';
      if (!s) {
        r.listo = true;
        r.a.remove();
        r.e.classList.add('fin');
        try {
          for (let i = 0; i < 4; i++) {
            const o = audio.createOscillator(),
              g = audio.createGain(),
              t = audio.currentTime + i * 0.45;
            o.frequency.value = 880;
            o.connect(g).connect(audio.destination);
            g.gain.setValueAtTime(0.25, t);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
            o.start(t);
            o.stop(t + 0.36);
          }
        } catch {}
      }
    }
  }
  setInterval(tic, 500);

  // ---------- Agregar y editar recetas ----------
  // Cada opción: [nombre, modelo, opciones, propiedad que cambia con el color, color inicial]
  const FORMAS = [
    ['Caldo o sopa', 'tazon', { tops: ['pollo', 'aguacate', 'cilantro', 'limon'] }, 'liq', '#c2501a'],
    ['Guisado en cazuela', 'tazon', { vaso: 'barro', tops: ['carne', 'cilantro', 'cebolla'] }, 'liq', '#8a2f16'],
    ['Ensalada', 'tazon', { pasta: 1, tops: ['hojas', 'jitomate', 'huevo'] }, 'liq', '#5f8f2c'],
    ['Tacos', 'tacos', { tops: ['cebolla', 'cilantro'] }, 'carne', '#9a3f1c'],
    ['Enchiladas', 'enchiladas', {}, 'salsa', '#b3301a'],
    ['Chilaquiles', 'chilaquiles', {}, 'salsa', '#6f8f28'],
    ['Tamales', 'tamales', {}],
    ['Arroz', 'arroz', { tops: ['verdura'] }, 'col', '#f3e7cc'],
    ['Pasta', 'pasta', {}, 'salsa', '#a22d14'],
    ['Carne', 'filete', { tipo: 'res' }],
    ['Pescado', 'filete', { tipo: 'salmon' }],
    ['Hamburguesa', 'hamburguesa', {}],
    ['Pizza', 'pizza', {}],
    ['Hotcakes', 'hotcakes', {}],
    ['Pastel', 'pastel', { crema: '#fffaf0', capas: 2 }, 'pan', '#6b3418'],
    ['Flan', 'flan', {}],
    ['Pan dulce', 'conchas', {}],
    ['Galletas', 'galletas', {}],
    ['Agua fresca', 'vaso', {}, 'liq', '#f2a024'],
    ['Licuado', 'vaso', { espuma: 1 }, 'liq', '#c9a27a'],
    ['Tostadas', 'tostadas', { base: '#6b3a20', tops: ['lechuga', 'queso', 'crema'] }, 'carne', '#c2461f'],
    ['Quesadillas', 'quesadillas', {}],
    ['Panquecitos', 'panquecitos', {}],
  ];
  $('f-c').innerHTML = CATS.map((c) => `<option>${c}</option>`).join('');
  $('f-m').innerHTML = FORMAS.map((f, i) => `<option value="${i}">${f[0]}</option>`).join('');
  const modelo = (i, k) => {
    const f = FORMAS[i] || FORMAS[0];
    return [f[1], f[3] ? { ...f[2], [f[3]]: /^#[0-9a-f]{6}$/i.test(k) ? k : f[4] } : f[2]];
  };
  const vp = crearVista($('pc'), { zoom: 1.05 });
  let tk;
  const previa = () => {
    const f = FORMAS[$('f-m').value];
    $('f-k').disabled = !f[3];
    $('f-k').parentElement.style.opacity = f[3] ? 1 : 0.5;
    clearTimeout(tk);
    tk = setTimeout(() => {
      vp.m = modelo($('f-m').value, $('f-k').value);
      vp.sucio = true;
    }, 80);
  };
  $('f-m').addEventListener('change', () => {
    $('f-k').value = FORMAS[$('f-m').value][4] || '#a62a12';
    previa();
  });
  $('f-k').addEventListener('input', previa);
  $('f-n').addEventListener('input', () => ($('p-n').textContent = $('f-n').value || 'Tu receta'));
  $('f-k').value = FORMAS[0][4];
  previa();
  const lineas = (s) =>
    s
      .split('\n')
      .map((x) => x.replace(/^\s*(?:[-•*]|\d+[.)](?=\s))\s*/, '').trim())
      .filter(Boolean);
  function leerIng(s) {
    s = s.replace(/^(\d*)\s*([¼½¾])/, (_, a, f) => String((+a || 0) + { '¼': 0.25, '½': 0.5, '¾': 0.75 }[f]));
    const m = s.match(/^(\d+)\s+(\d+)\/(\d+)\s+(.+)|^(\d+)\/(\d+)\s+(.+)|^(\d+(?:[.,]\d+)?)\s*(.+)/);
    if (!m) return [0, '', s];
    const [q, t] = m[4] ? [+m[1] + m[2] / m[3], m[4]] : m[7] ? [m[5] / m[6], m[7]] : [+m[8].replace(',', '.'), m[9]];
    if (!isFinite(q)) return [0, '', s];
    const [u, ...r] = t.split(' '),
      lu = u.toLowerCase();
    return r.length && (PLUR[lu] || SING[lu] || /^(g|kg|ml|l|litros?)$/.test(lu)) ? [q, lu, r.join(' ')] : [q, '', t];
  }
  const leerPaso = (s) => {
    const m = s.match(/(\d+)\s*(min|minutos?|h|horas?)\b/i);
    return m ? [s, m[1] * (/^h/i.test(m[2]) ? 60 : 1)] : [s];
  };
  // Lo que llega guardado se revisa antes de mostrarse
  const armar = (id, d) => ({
    id,
    n: String(d.n || 'Sin nombre'),
    c: CATS.includes(d.c) ? d.c : CATS[0],
    d: String(d.d || 'Fácil'),
    t: +d.t || 30,
    p: Math.max(1, +d.p || 4),
    x: String(d.x || ''),
    ing: lineas(String(d.i || '')).map(leerIng),
    pasos: lineas(String(d.s || '')).map(leerPaso),
    m: modelo(d.m, d.k),
    dato: d,
  });
  function limpia() {
    $('forma').reset();
    $('f-id').value = '';
    $('f-tit').textContent = 'Agrega tu receta';
    $('f-no').hidden = true;
    $('p-n').textContent = 'Tu receta';
    $('f-k').value = FORMAS[0][4];
    previa();
  }
  function editar(r) {
    const d = r.dato;
    for (const k of 'ncdtpxismk') $('f-' + k).value = d[k] ?? '';
    $('f-id').value = r.id;
    $('f-tit').textContent = 'Edita tu receta';
    $('p-n').textContent = r.n;
    $('f-no').hidden = false;
    $('f-msg').textContent = '';
    previa();
    location.hash = 'agregar';
  }
  $('f-no').onclick = limpia;
  $('forma').addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = {};
    for (const k of 'ncdtpxismk') d[k] = $('f-' + k).value.trim();
    const id = $('f-id').value || 'mia-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    $('f-ok').disabled = true;
    $('f-msg').textContent = 'Guardando…';
    try {
      guardar(id, d);
      limpia();
      $('f-msg').textContent = 'Receta guardada.';
      cat = 'Todas';
      $('q').value = '';
      $('tiempo').value = '999';
      chips();
      lista();
      abierta = null;
      location.hash = id;
    } catch {
      $('f-msg').textContent = 'No se pudo guardar. Revisa que tu navegador permita guardar datos. Tu texto sigue aquí.';
    }
    $('f-ok').disabled = false;
  });
  // Las recetas que agregas se guardan en este navegador (localStorage)
  const LLAVE = 'sazon-recetas';
  const leer = () => {
    try {
      return JSON.parse(localStorage.getItem(LLAVE)) || {};
    } catch {
      return {};
    }
  };
  function guardar(id, datos) {
    const t = leer();
    if (datos) t[id] = datos;
    else delete t[id];
    localStorage.setItem(LLAVE, JSON.stringify(t));
    mias = Object.entries(t)
      .map(([i, d]) => armar(i, d))
      .reverse();
    lista();
  }
  mias = Object.entries(leer())
    .map(([i, d]) => armar(i, d))
    .reverse();

  // ---------- Arranque ----------
  chips();
  lista();
  ruta();
  requestAnimationFrame(cuadro);
  try {
    Platillos.iniciar();
    P = Platillos;
  } catch (e) {
    console.error(e);
    $('h-n').textContent = 'Tu navegador no pudo mostrar el 3D';
  }
})();
