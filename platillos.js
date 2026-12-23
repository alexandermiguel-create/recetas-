// PLATILLOS 3D: cada función de MODELOS construye un platillo con geometría y texturas hechas por código.
const Platillos = (() => {
  const T = THREE;

  // ---------- Utilidades ----------
  let azar = Math.random;
  const semilla = (s) => () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const R = (a, b) => a + azar() * (b - a),
    TAU = Math.PI * 2;
  const ruido = (x, y, z) =>
    (Math.sin(x * 1.7 + y * 2.3) +
      Math.sin(y * 1.9 - z * 2.1 + 1.3) +
      Math.sin(z * 2.7 + x * 1.1 + 4.1) +
      0.5 * Math.sin(x * 5.1 + z * 4.3) +
      0.5 * Math.sin(y * 4.7 - x * 3.9 + 2)) /
    4;

  function lienzo(w, h, f, color = true, rep) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    f(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c);
    if (color) t.colorSpace = T.SRGBColorSpace;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    if (rep) t.repeat.set(rep, rep);
    t.anisotropy = 4;
    return t;
  }
  // Textura de manchas: da variación natural a panes, carnes y salsas
  const manchas = (base, puntos, n = 300, rmax = 16, a = 0.3) =>
    lienzo(256, 256, (g, w, h) => {
      g.fillStyle = base;
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < n; i++) {
        const x = R(0, w),
          y = R(0, h),
          r = R(1, rmax),
          c = puntos[i % puntos.length];
        for (const dx of [-w, 0, w]) {
          const q = g.createRadialGradient(x + dx, y, 0, x + dx, y, r);
          q.addColorStop(0, c);
          q.addColorStop(1, c + '00');
          g.globalAlpha = a;
          g.fillStyle = q;
          g.fillRect(x + dx - r, y - r, 2 * r, 2 * r);
        }
      }
    });
  let _grano;
  const grano = () =>
    (_grano ||= lienzo(
      256,
      256,
      (g, w, h) => {
        const d = g.createImageData(w, h);
        for (let i = 0; i < d.data.length; i += 4) {
          const x = (i / 4) % w,
            y = (i / 4 / w) | 0,
            v = 128 + 45 * ruido(x / 7, y / 7, 1) + R(-45, 45);
          d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
          d.data[i + 3] = 255;
        }
        g.putImageData(d, 0, 0);
      },
      false,
      2,
    ));

  const mat = (color, o = {}) => new T.MeshPhysicalMaterial({ color, roughness: 0.55, ...o });
  const comida = (c, o = {}) => mat(c, { bumpMap: grano(), bumpScale: 1.5, roughness: 0.6, ...o });
  const jugoso = (c, o = {}) => comida(c, { roughness: 0.35, clearcoat: 0.7, clearcoatRoughness: 0.25, ...o });
  const conMapa = (map, o = {}) => comida('#fff', { map, ...o });

  const pon = (g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const o = new T.Mesh(geo, m);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    o.castShadow = o.receiveShadow = true;
    g.add(o);
    return o;
  };
  const D = new T.Object3D(),
    C = new T.Color();
  // Muchas copias de una misma pieza (granos, cubitos, hojas)
  function muchos(g, geo, m, n, f, vari = 0.12) {
    const o = new T.InstancedMesh(geo, m, n);
    o.castShadow = o.receiveShadow = true;
    for (let i = 0; i < n; i++) {
      D.position.set(0, 0, 0);
      D.rotation.set(R(0, TAU), R(0, TAU), R(0, TAU));
      D.scale.setScalar(1);
      f(D, i);
      D.updateMatrix();
      o.setMatrixAt(i, D.matrix);
      const k = 1 - R(0, vari * 2);
      o.setColorAt(i, C.setRGB(k, k, k));
    }
    g.add(o);
    return o;
  }
  function deforma(geo, f) {
    const p = geo.attributes.position,
      v = new T.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      f(v);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    return geo;
  }
  const bola = (r, amp = 0.12, fr = 3, seg = 28) => {
    const s = R(0, 50);
    return deforma(new T.SphereGeometry(r, seg, (seg * 0.7) | 0), (v) =>
      v.multiplyScalar(1 + amp * ruido((v.x / r) * fr + s, (v.y / r) * fr, (v.z / r) * fr)),
    );
  };
  const trozo = (a, b, c) => {
    const s = R(0, 50);
    return deforma(new T.SphereGeometry(1, 14, 10), (v) => {
      const q = (e) => Math.sign(e) * Math.pow(Math.abs(e), 0.55);
      v.set(q(v.x) * a, q(v.y) * b, q(v.z) * c).multiplyScalar(1 + 0.14 * ruido((v.x * 3) / a + s, (v.y * 3) / b, (v.z * 3) / c));
    });
  };
  const torno = (pts, n = 96, seg = 60) =>
    new T.LatheGeometry(
      new T.CatmullRomCurve3(
        pts.map((p) => new T.Vector3(p[0], p[1], 0)),
        false,
        'catmullrom',
        0.25,
      )
        .getPoints(seg)
        .map((p) => new T.Vector2(Math.max(p.x, 0.0001), p.y)),
      n,
    );
  // Disco sólido (tortilla, hotcake, galleta)
  const disco = (r, h, amp = 0.03, seg = 56) => {
    const s = R(0, 50);
    const g = deforma(new T.SphereGeometry(1, seg, 24), (v) => {
      const l = Math.hypot(v.x, v.z),
        k = l ? Math.pow(l, 0.6) / l : 0,
        w = 1 + amp * ruido(v.x * 2 + s, 0, v.z * 2);
      v.set(v.x * k * r * w, Math.sign(v.y) * Math.pow(Math.abs(v.y), 0.7) * h, v.z * k * r * w);
    });
    return plana(g, r);
  };
  const plana = (g, r) => {
    const p = g.attributes.position,
      u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) u.setXY(i, 0.5 + p.getX(i) / r / 2, 0.5 + p.getZ(i) / r / 2);
    return g;
  };
  const charco = (g, r, h, m, y, sx = 1, sz = 1) => {
    const s = R(0, 50),
      geo = deforma(new T.SphereGeometry(1, 72, 20), (v) => {
        const a = Math.atan2(v.z, v.x),
          w = r * (1 + 0.1 * Math.sin(a * 3 + s) + 0.06 * Math.sin(a * 5 + s * 2));
        v.set(v.x * w * sx, Math.max(v.y, -0.2) * h * (1 + 0.15 * ruido(v.x * 5 + s, 0, v.z * 5)), v.z * w * sz);
      });
    return pon(g, plana(geo, r), m, 0, y, 0);
  };
  const tubo = (pts, r, seg = 80, cerrado) => new T.TubeGeometry(new T.CatmullRomCurve3(pts, cerrado), seg, r, 8, cerrado);
  const enDisco = (r, y) => {
    const a = R(0, TAU),
      q = r * Math.sqrt(azar());
    return [Math.cos(a) * q, y, Math.sin(a) * q];
  };

  // ---------- Vajilla ----------
  function talavera(borde = '#1746b5') {
    return lienzo(2048, 512, (g, w, h) => {
      g.fillStyle = '#fdfdfb';
      g.fillRect(0, 0, w, h);
      g.fillStyle = g.strokeStyle = borde;
      const n = 24,
        y0 = h * 0.385,
        y1 = h * 0.57; // franja del borde del plato
      g.fillRect(0, y0 - 14, w, 8);
      g.fillRect(0, y1 + 8, w, 5);
      g.fillStyle = '#ffb81c';
      g.fillRect(0, y0 - 24, w, 7);
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) * w) / n,
          y = (y0 + y1) / 2;
        if (i % 2) {
          for (let k = 0; k < 6; k++) {
            g.save();
            g.translate(x, y);
            g.rotate((k * TAU) / 6);
            g.fillStyle = borde;
            g.beginPath();
            g.ellipse(0, -21, 11, 19, 0, 0, TAU);
            g.fill();
            g.restore();
          }
          g.fillStyle = '#ffb81c';
          g.beginPath();
          g.arc(x, y, 11, 0, TAU);
          g.fill();
        } else {
          g.lineWidth = 9;
          g.beginPath();
          g.moveTo(x - 34, y + 30);
          g.quadraticCurveTo(x, y - 70, x + 34, y + 30);
          g.stroke();
          g.fillStyle = borde;
          g.beginPath();
          g.arc(x, y + 16, 12, 0, TAU);
          g.fill();
        }
      }
    });
  }
  let _tal;
  const vidriado = () => mat('#fff', { map: (_tal ||= talavera()), roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.06 });
  const PLATO = [
    [0, 0],
    [0.7, 0],
    [1.1, 0.02],
    [1.6, 0.14],
    [2.12, 0.33],
    [2.18, 0.37],
    [2.13, 0.4],
    [1.95, 0.345],
    [1.72, 0.26],
    [1.5, 0.17],
    [1.3, 0.13],
    [0.7, 0.12],
    [0, 0.12],
  ];
  const plato = (g) => (pon(g, torno(PLATO), vidriado()), 0.12);
  const loza = (g, tipo) => {
    // tazón de talavera, cazuela de barro o molcajete de piedra
    const p = [
      [0, 0],
      [0.75, 0],
      [0.85, 0.1],
      [1.3, 0.35],
      [1.68, 0.82],
      [1.8, 1.25],
      [1.77, 1.31],
      [1.7, 1.25],
      [1.56, 0.85],
      [1.2, 0.45],
      [0.6, 0.3],
      [0, 0.28],
    ];
    if (tipo === 'piedra') {
      pon(
        g,
        deforma(torno(p, 120, 70), (v) => v.multiplyScalar(1 + 0.012 * ruido(v.x * 9, v.y * 9, v.z * 9))),
        conMapa(manchas('#5a5654', ['#2c2a29', '#8a8582'], 900, 6, 0.7), { roughness: 0.95, bumpScale: 6 }),
        0,
        0.18,
      );
      for (let i = 0; i < 3; i++)
        pon(
          g,
          bola(0.32, 0.08),
          comida('#4d4947', { roughness: 0.95 }),
          Math.cos((i * TAU) / 3) * 0.95,
          0.22,
          Math.sin((i * TAU) / 3) * 0.95,
        );
      return [1.6, 1.24];
    }
    if (tipo === 'barro') {
      pon(
        g,
        torno(p),
        conMapa(manchas('#a4491f', ['#7a2f10', '#c4652f'], 200, 30, 0.4), { roughness: 0.3, clearcoat: 0.9, bumpScale: 0.3 }),
      );
      for (const s of [-1, 1])
        pon(
          g,
          new T.TorusGeometry(0.25, 0.09, 12, 24),
          mat('#9a4019', { roughness: 0.3, clearcoat: 0.9 }),
          s * 1.75,
          1.05,
          0,
          Math.PI / 2,
        );
      return [1.6, 1.06];
    }
    pon(g, torno(p), vidriado());
    return [1.6, 1.06];
  };
  // Mantel individual tejido
  function mantel() {
    const g = new T.Group();
    const tx = lienzo(1024, 1024, (c, w) => {
      c.fillStyle = '#ffbf1f';
      c.fillRect(0, 0, w, w);
      c.translate(w / 2, w / 2);
      for (let r = 8; r < 512; r += 9) {
        const col = r > 440 && r < 475 ? '#7b1046' : r > 395 && r < 412 ? '#fff' : '#ffbf1f';
        for (let i = 0, n = (r * 0.7) | 0; i < n; i++) {
          const a = ((i + ((r / 9) % 2) * 0.5) / n) * TAU;
          c.fillStyle = col;
          c.globalAlpha = 0.75 + azar() * 0.25;
          c.save();
          c.rotate(a);
          c.beginPath();
          c.ellipse(r, 0, 4.6, 5.2, 0, 0, TAU);
          c.fill();
          c.restore();
        }
        c.globalAlpha = 0.28;
        c.strokeStyle = '#8a4b00';
        c.lineWidth = 1.6;
        c.beginPath();
        c.arc(0, 0, r + 4.5, 0, TAU);
        c.stroke();
      }
    });
    const geo = plana(new T.CylinderGeometry(2.85, 2.85, 0.07, 120), 2.85);
    const m = pon(g, geo, mat('#fff', { map: tx, bumpMap: tx, bumpScale: 4, roughness: 0.9 }), 0, -0.036);
    m.castShadow = true;
    return g;
  }

  // ---------- Ingredientes ----------
  const hojaGeo = (a = 1, b = 0.5, onda = 0) => {
    const g = new T.PlaneGeometry(1, 1, 10, 8);
    return deforma(g, (v) => {
      const t = v.y + 0.5,
        w = Math.sin(Math.PI * Math.pow(t, 0.75)) * b * (1 + onda * Math.sin(t * 22));
      v.set(
        v.x * w * 1.1,
        Math.abs(v.x) * w * 0.5 - 0.5 * (t - 0.4) * (t - 0.4) * a + onda * 0.3 * Math.sin(t * 14 + v.x * 6),
        (t - 0.5) * a,
      );
    });
  };
  const verde = (c = '#3f8a2a', o) => mat(c, { side: T.DoubleSide, roughness: 0.5, clearcoat: 0.25, ...o });
  const cara = (r, h, dib, canto) => {
    const t = lienzo(256, 256, (g, w) => {
      g.translate(w / 2, w / 2);
      dib(g, w / 2);
    });
    const m = mat('#fff', { map: t, roughness: 0.3, clearcoat: 0.8 }),
      l = mat(canto, { roughness: 0.35, clearcoat: 0.6 });
    return [new T.CylinderGeometry(r, r, h, 40), [l, m, m]];
  };
  const citrico = (piel, pulpa) => (g, w) => {
    g.fillStyle = piel;
    g.fillRect(-w, -w, 2 * w, 2 * w);
    g.fillStyle = '#fbfbe6';
    g.beginPath();
    g.arc(0, 0, w * 0.92, 0, TAU);
    g.fill();
    for (let i = 0; i < 9; i++) {
      g.save();
      g.rotate((i * TAU) / 9);
      const q = g.createLinearGradient(0, 0, w * 0.8, 0);
      q.addColorStop(0, '#fbfbd0');
      q.addColorStop(0.4, pulpa);
      g.fillStyle = q;
      g.beginPath();
      g.moveTo(w * 0.08, 0);
      g.lineTo(w * 0.78, -w * 0.23);
      g.quadraticCurveTo(w * 0.92, 0, w * 0.78, w * 0.23);
      g.fill();
      g.restore();
    }
  };
  const RODAJA = {
    jitomate: (r) =>
      cara(
        r,
        0.07,
        (g, w) => {
          g.fillStyle = '#d32a1c';
          g.fillRect(-w, -w, 2 * w, 2 * w);
          for (let i = 0; i < 5; i++) {
            g.save();
            g.rotate((i * TAU) / 5);
            g.fillStyle = '#f0764a';
            g.beginPath();
            g.ellipse(w * 0.52, 0, w * 0.27, w * 0.2, 0, 0, TAU);
            g.fill();
            g.fillStyle = '#f7d98a';
            for (let k = 0; k < 7; k++) {
              g.beginPath();
              g.ellipse(w * R(0.35, 0.7), w * R(-0.13, 0.13), 6, 3.5, 0, 0, TAU);
              g.fill();
            }
            g.restore();
          }
        },
        '#c4200f',
      ),
    limon: (r) => cara(r, 0.08, citrico('#4f9a22', '#a8cf4a'), '#4a9320'),
    amarillo: (r) => cara(r, 0.08, citrico('#f6c915', '#f9dc55'), '#f2c40f'),
    rabano: (r) =>
      cara(
        r,
        0.025,
        (g, w) => {
          g.fillStyle = '#d81b52';
          g.fillRect(-w, -w, 2 * w, 2 * w);
          g.fillStyle = '#fffafa';
          g.beginPath();
          g.arc(0, 0, w * 0.88, 0, TAU);
          g.fill();
          g.strokeStyle = '#eadfe2';
          g.lineWidth = 2;
          for (let i = 0; i < 16; i++) {
            g.rotate(TAU / 16);
            g.beginPath();
            g.moveTo(w * 0.2, 0);
            g.lineTo(w * 0.8, 0);
            g.stroke();
          }
        },
        '#d3144c',
      ),
  };
  const gajo = (g, x, y, z, ry = 0, s = 1, tipo = 'limon') => {
    const [, ms] = RODAJA[tipo](1),
      k = new T.Group();
    pon(k, new T.SphereGeometry(0.36, 32, 20, 0, Math.PI), ms[0], 0, 0, 0, 0, 0, 0);
    const c = pon(k, new T.CircleGeometry(0.355, 36), ms[1], 0, 0, 0, 0, Math.PI);
    k.scale.set(1.15 * s, 0.85 * s, 0.8 * s);
    k.rotation.set(1.05, ry, 0, 'YXZ');
    k.position.set(x, y + 0.22 * s, z);
    g.add(k);
  };
  const camaron = (() => () => {
    const g = new T.TubeGeometry(
        new T.CatmullRomCurve3(
          Array.from({ length: 9 }, (_, i) => {
            const a = (i / 8) * 4.3;
            return new T.Vector3(Math.cos(a) * 0.24, 0, Math.sin(a) * 0.24);
          }),
        ),
        36,
        1,
        12,
      ),
      p = g.attributes.position,
      n = g.attributes.normal,
      col = [];
    for (let i = 0; i < p.count; i++) {
      const t = ((i / 13) | 0) / 36,
        r = 0.115 * (1 - 0.72 * t) * (0.35 + 0.65 * Math.min(1, t * 9)) * (1 + 0.07 * Math.sin(t * 44));
      const nx = n.getX(i),
        ny = n.getY(i),
        nz = n.getZ(i);
      p.setXYZ(i, p.getX(i) + nx * (r - 1), p.getY(i) + ny * (r - 1), p.getZ(i) + nz * (r - 1));
      C.set(Math.sin(t * 44) > 0.35 || t > 0.86 ? '#ee5a2c' : '#ffb594');
      col.push(C.r, C.g, C.b);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  })();
  const camarones = (g, n, f) => muchos(g, camaron(), jugoso('#fff', { vertexColors: true, bumpScale: 0.4 }), n, f, 0.05);
  const mediaLunaHuevo = (g, x, y, z, ry) => {
    const k = new T.Group();
    pon(
      k,
      new T.SphereGeometry(0.34, 32, 16, 0, TAU, Math.PI / 2, Math.PI / 2),
      mat('#fffdf6', { roughness: 0.3, clearcoat: 0.5 }),
    );
    pon(k, new T.CircleGeometry(0.34, 40), mat('#fffdf6', { roughness: 0.3, clearcoat: 0.5 }), 0, 0, 0, -Math.PI / 2);
    const q = pon(k, new T.SphereGeometry(0.19, 28, 14), jugoso('#f7a51c'), 0, 0, 0);
    q.scale.y = 0.25;
    k.scale.z = 1.25;
    k.position.set(x, y + 0.26, z);
    k.rotation.set(0.25, ry, 0.15);
    g.add(k);
  };
  const fresa = (g, x, y, z, s = 1, rz = 0) => {
    const k = new T.Group();
    const geo = deforma(new T.SphereGeometry(0.3, 40, 30), (v) => {
      const t = v.y / 0.3;
      v.x *= 1 + t * 0.28;
      v.z *= 1 + t * 0.28;
      v.y *= 1.2;
    });
    pon(k, geo, jugoso('#d4142a', { map: manchas('#ffffff', ['#ffd9d0'], 60, 20, 0.4) }));
    muchos(k, new T.SphereGeometry(0.014, 6, 5), mat('#f8d46a'), 90, (d, i) => {
      const a = i * 2.4,
        t = 1 - (2 * (i + 0.5)) / 90,
        r = Math.sqrt(1 - t * t);
      d.position.set(Math.cos(a) * r * 0.302 * (1 + t * 0.28), t * 0.362, Math.sin(a) * r * 0.302 * (1 + t * 0.28));
      d.scale.set(1, 1.7, 1);
      d.rotation.set(0, 0, 0);
    });
    muchos(k, hojaGeo(0.26, 0.11), verde('#4b9a2e'), 7, (d, i) => {
      const a = (i * TAU) / 7;
      d.position.set(Math.cos(a) * 0.12, 0.35, Math.sin(a) * 0.12);
      d.rotation.set(0, -a + Math.PI / 2, 0);
    });
    k.position.set(x, y, z);
    k.rotation.z = rz;
    k.scale.setScalar(s);
    g.add(k);
  };
  const cilantro = (g, n, f, s = 1) =>
    muchos(
      g,
      hojaGeo(0.2, 0.2, 0.13),
      verde('#3c8f28'),
      n,
      (d, i) => {
        d.rotation.set(R(-0.5, 0.5), R(0, TAU), R(-0.5, 0.5));
        d.scale.setScalar(R(0.6, 1.1) * s);
        f(d, i);
      },
      0.2,
    );
  const queso = (g, n, f) =>
    muchos(
      g,
      trozo(0.05, 0.04, 0.045),
      comida('#fffaf0', { roughness: 0.8 }),
      n,
      (d, i) => {
        d.scale.setScalar(R(0.5, 1.5));
        f(d, i);
      },
      0.03,
    );
  const crema = (g, pts, r = 0.045) => pon(g, tubo(pts, r, 160), mat('#fffdf7', { roughness: 0.22, clearcoat: 0.8 }));

  // Ingredientes que van encima de tazones: (grupo, radio, altura)
  const ENCIMA = {
    verduras: (g, r, y) => {
      const a = cara(
          0.17,
          0.12,
          (c, w) => {
            c.fillStyle = '#f2801c';
            c.fillRect(-w, -w, 2 * w, 2 * w);
            c.fillStyle = '#ffa84a';
            c.beginPath();
            c.arc(0, 0, w * 0.45, 0, TAU);
            c.fill();
          },
          '#ee7a18',
        ),
        b = cara(
          0.2,
          0.11,
          (c, w) => {
            c.fillStyle = '#4f8f2a';
            c.fillRect(-w, -w, 2 * w, 2 * w);
            c.fillStyle = '#e9f0b8';
            c.beginPath();
            c.arc(0, 0, w * 0.88, 0, TAU);
            c.fill();
          },
          '#4a8a28',
        );
      for (const [m, n] of [
        [a, 11],
        [b, 8],
      ])
        for (let i = 0; i < n; i++) pon(g, m[0], m[1], ...enDisco(r * 0.85, y + 0.05), R(-0.3, 0.3), 0, R(-0.3, 0.3));
      muchos(g, trozo(0.15, 0.12, 0.14), jugoso('#f3dc98', { bumpScale: 0.5 }), 9, (d) =>
        d.position.set(...enDisco(r * 0.8, y + 0.04)),
      );
    },
    fideo: (g, r, y) => {
      const m = jugoso('#f2bd58', { bumpScale: 0.2 });
      for (let i = 0; i < 46; i++) {
        const c = enDisco(r * 0.5, y + R(0.01, 0.07)),
          a = R(0, TAU),
          q = R(0.25, 0.62);
        pon(
          g,
          tubo(
            Array.from(
              { length: 7 },
              (_, k) =>
                new T.Vector3(
                  c[0] + Math.cos(a + k * 0.6) * q * R(0.8, 1.2),
                  c[1] + R(-0.03, 0.04),
                  c[2] + Math.sin(a + k * 0.6) * q * R(0.8, 1.2),
                ),
            ),
            0.024,
            36,
          ),
          m,
        );
      }
    },
    elote: (g, r, y) =>
      muchos(g, trozo(0.085, 0.07, 0.1), jugoso('#ffc92c', { bumpScale: 0.3 }), 60, (d) =>
        d.position.set(...enDisco(r * 0.5, y + R(0, 0.08))),
      ),
    albondigas: (g, r, y) => {
      const m = jugoso('#fff', { map: manchas('#7a3018', ['#4c1a0a', '#b8552c'], 320, 14, 0.5), bumpScale: 6 });
      for (let i = 0; i < 9; i++) {
        const a = (i * TAU) / 6 + 0.3,
          q = i < 6 ? 1.02 : 0.4,
          b = i < 6 ? a : (i * TAU) / 3;
        pon(g, bola(0.35, 0.05, 4), m, Math.cos(b) * q, y + 0.13, Math.sin(b) * q);
      }
    },
    fruta: (g, r, y) => {
      for (let i = 0; i < 4; i++) fresa(g, -0.85 + i * 0.36, y + 0.2, 0.6 + 0.12 * Math.sin(i * 2), 0.75, i % 2 ? 1.2 : -1.2);
      muchos(g, bola(0.12, 0.03, 2, 20), mat('#2b3f86', { roughness: 0.55, clearcoat: 0.2 }), 14, (d, i) =>
        d.position.set(-0.75 + (i % 7) * 0.17, y + 0.13, -0.15 - ((i / 7) | 0) * 0.24 - 0.1 * Math.sin(i)),
      );
    },
    maiz: (g, r, y) =>
      muchos(g, trozo(0.12, 0.09, 0.12), jugoso('#f8ecd0', { roughness: 0.5 }), 70, (d) =>
        d.position.set(...enDisco(r * 0.92, y + R(-0.03, 0.05))),
      ),
    grano: (g, r, y) =>
      muchos(
        g,
        new T.CapsuleGeometry(0.03, 0.12, 4, 8),
        jugoso('#fffaf0'),
        420,
        (d) => {
          d.position.set(...enDisco(r * 0.95, y + R(-0.01, 0.06)));
          d.rotation.set(Math.PI / 2 + R(-0.3, 0.3), 0, R(0, TAU));
        },
        0.05,
      ),
    frijol: (g, r, y) =>
      muchos(
        g,
        deforma(new T.CapsuleGeometry(0.075, 0.1, 8, 14), (v) => {
          v.x += v.y * v.y * 2;
        }),
        jugoso('#8c4a2c', { map: manchas('#f3c8a8', ['#5e2413'], 160, 9, 0.7) }),
        120,
        (d) => {
          d.position.set(...enDisco(r * 0.93, y + R(-0.03, 0.06)));
          d.rotation.set(Math.PI / 2 + R(-0.4, 0.4), R(-0.4, 0.4), R(0, TAU));
        },
      ),
    pollo: (g, r, y) =>
      muchos(
        g,
        deforma(new T.CapsuleGeometry(0.09, 0.5, 6, 12), (v) => {
          v.x += 0.12 * ruido(v.y * 5, 1, v.z * 9);
          v.z *= 0.7;
        }),
        comida('#e3b57e', { map: manchas('#fff', ['#b8682f'], 200, 12, 0.5) }),
        13,
        (d, i) => {
          d.position.set(-0.35 + R(-0.4, 0.4), y + 0.06 + (i % 4) * 0.06, R(-0.45, 0.35));
          d.rotation.set(Math.PI / 2 + R(-0.2, 0.2), 0, R(-0.7, 0.7));
        },
      ),
    carne: (g, r, y) =>
      muchos(
        g,
        trozo(0.15, 0.09, 0.13),
        jugoso('#8e2f1a', { map: manchas('#fff', ['#5b1a0b', '#e08a5a'], 200, 12, 0.6) }),
        22,
        (d) => d.position.set(...enDisco(r * 0.85, y + 0.05)),
      ),
    lechuga: (g, r, y) =>
      muchos(
        g,
        deforma(new T.BoxGeometry(0.05, 0.012, 0.62, 1, 1, 12), (v) => {
          v.y += 0.05 * Math.sin(v.z * 14);
          v.x += 0.05 * Math.sin(v.z * 7);
        }),
        verde('#a5cc58'),
        60,
        (d, i) => {
          const a = R(0, TAU),
            q = R(0, 0.42);
          d.position.set(0.62 + Math.cos(a) * q, y + 0.05 + R(0, 0.3) * (1 - q), 0.15 + Math.sin(a) * q * 1.3);
          d.rotation.set(R(-0.4, 0.4), R(0, TAU), R(-0.4, 0.4));
        },
        0.2,
      ),
    hojas: (g, r, y) => {
      for (const [c, n] of [
        ['#4f9a2c', 34],
        ['#9bc84a', 30],
      ])
        muchos(
          g,
          hojaGeo(1, 0.6, 0.16),
          verde(c),
          n,
          (d, i) => {
            const a = i * 2.4,
              q = r * Math.sqrt((i + 1) / n) * 0.95;
            d.position.set(Math.cos(a) * q, y + 0.05 + 0.3 * (1 - q / r) + R(0, 0.1), Math.sin(a) * q);
            d.rotation.set(R(-0.5, 0.2), Math.PI / 2 - a + R(-0.5, 0.5), R(-0.4, 0.4));
            d.scale.setScalar(R(0.7, 1.1));
          },
          0.2,
        );
    },
    rabano: (g, r, y) => {
      const [a, b] = RODAJA.rabano(0.24);
      for (let i = 0; i < 6; i++)
        pon(g, a, b, -0.35 + i * 0.13, y + 0.1 + i * 0.012, 0.95 - Math.abs(i - 2) * 0.05, 0.35, 0, -0.25);
    },
    limon: (g, r, y) => {
      gajo(g, -0.95, y + 0.02, 0.55, 0.6, 0.9);
    },
    aguacate: (g, r, y) => {
      const s = new T.Shape();
      s.absellipse(0, 0, 0.52, 0.36, 0, Math.PI, false);
      s.absellipse(0, 0, 0.26, 0.13, Math.PI, 0, true);
      const ge = new T.ExtrudeGeometry(s, {
        depth: 0.07,
        bevelEnabled: true,
        bevelSize: 0.025,
        bevelThickness: 0.025,
        bevelSegments: 3,
        curveSegments: 24,
      });
      const m = [mat('#d9e07a', { roughness: 0.35, clearcoat: 0.5 }), mat('#86a83a', { roughness: 0.4 })];
      for (let i = 0; i < 5; i++) pon(g, ge, m, 0.55 + i * 0.1, y + 0.05, -0.75 + i * 0.13, -0.95, -0.5, 0.1);
    },
    tiras: (g, r, y) =>
      muchos(
        g,
        deforma(new T.BoxGeometry(0.1, 0.02, 0.85, 1, 1, 12), (v) => {
          v.y += 0.1 * Math.sin(v.z * 5);
        }),
        conMapa(manchas('#e2a04a', ['#b5641c', '#f4cc7e'], 200, 14, 0.5)),
        34,
        (d, i) => {
          d.position.set(-0.35 + R(-0.4, 0.4), y + 0.04 + i * 0.012, R(-0.35, 0.4));
          d.rotation.set(R(-0.35, 0.35), R(0, TAU), R(-0.3, 0.3));
        },
      ),
    totopos: (g, r, y) => {
      const m = conMapa(manchas('#e9b04e', ['#c4782a', '#f8d68c'], 260, 12, 0.5));
      for (let i = 0; i < 6; i++)
        pon(
          g,
          totopo(0.62),
          m,
          -0.9 + i * 0.34,
          y + 0.32,
          -0.95 - 0.12 * Math.sin(i * 0.63),
          1.15 + R(-0.1, 0.15),
          R(-0.25, 0.25),
          R(-0.2, 0.2),
        );
    },
    queso: (g, r, y) =>
      muchos(
        g,
        trozo(0.12, 0.11, 0.12),
        comida('#fffbf2', { roughness: 0.7 }),
        16,
        (d) => {
          const p = enDisco(0.45, y + 0.06);
          d.position.set(p[0] - 0.1, p[1], p[2] + 0.85);
        },
        0.03,
      ),
    crema: (g, r, y) =>
      crema(
        g,
        Array.from({ length: 40 }, (_, i) => {
          const a = i * 0.5,
            q = 0.1 + i * 0.016;
          return new T.Vector3(0.75 + Math.cos(a) * q * 0.65, y + 0.05, 0.45 + Math.sin(a) * q * 0.65);
        }),
        0.04,
      ),
    jitomate: (g, r, y) => {
      if (r) muchos(g, trozo(0.09, 0.08, 0.09), jugoso('#d62c1a'), 34, (d) => d.position.set(...enDisco(r * 0.85, y + 0.06)));
    },
    cebolla: (g, r, y) =>
      muchos(
        g,
        trozo(0.06, 0.045, 0.06),
        jugoso('#fbf4fa', { roughness: 0.3 }),
        44,
        (d) => d.position.set(...enDisco(r * 0.85, y + 0.07)),
        0.05,
      ),
    cilantro: (g, r, y) => cilantro(g, 34, (d) => d.position.set(...enDisco(r * 0.7, y + 0.1))),
    camaron: (g, r, y) =>
      camarones(g, 13, (d, i) => {
        const a = i * 2.4,
          q = r * 0.8 * Math.sqrt((i + 0.5) / 13);
        d.position.set(Math.cos(a) * q, y + 0.13, Math.sin(a) * q);
        d.rotation.set(R(-0.35, 0.35), R(0, TAU), R(-0.35, 0.35));
        d.scale.setScalar(1.15);
      }),
    huevo: (g, r, y) => {
      mediaLunaHuevo(g, 0.2, y + 0.1, 0.95, 0.3);
      mediaLunaHuevo(g, -0.6, y + 0.1, 0.85, -0.5);
    },
    canela: (g, r, y) => {
      muchos(
        g,
        new T.SphereGeometry(0.02, 5, 4),
        mat('#8a4a1e', { roughness: 1 }),
        420,
        (d) => {
          const p = enDisco(0.75, y + 0.085);
          d.position.set(...p);
          d.scale.set(R(0.5, 1.3), 0.4, R(0.5, 1.3));
        },
        0.3,
      );
      muchos(g, bola(0.1, 0.25, 5, 14), jugoso('#3c1a14'), 12, (d) => d.position.set(...enDisco(1.25, y + 0.07)));
      for (const [x, z, r2] of [
        [0.55, -0.5, 0.5],
        [0.75, -0.4, 0.7],
      ])
        pon(
          g,
          deforma(new T.CylinderGeometry(0.085, 0.085, 1.5, 20, 1, true), (v) => v),
          conMapa(manchas('#a05a28', ['#6e3512', '#c98448'], 200, 14, 0.6), { side: T.DoubleSide }),
          x,
          y + 0.15,
          z,
          Math.PI / 2,
          0,
          r2,
        );
    },
  };
  const totopo = (r) => {
    const s = new T.Shape();
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3 + Math.PI / 2;
      s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
    }
    const f = R(0.15, 0.35);
    return deforma(
      new T.ExtrudeGeometry(s, {
        depth: 0.02,
        bevelEnabled: true,
        bevelSize: 0.04,
        bevelThickness: 0.015,
        bevelSegments: 2,
        steps: 1,
      }),
      (v) => {
        v.z += f * v.x * v.x - 0.1 * v.y * v.y;
      },
    );
  };

  // ---------- Modelos ----------
  const MODELOS = {
    // Tostadas, sopes y huevos rancheros
    tostadas(g, o) {
      const y = plato(g),
        t = conMapa(manchas(o.sope ? '#f0d8a0' : '#e0a24a', ['#b8712a', '#f8dfa4', '#8d5520'], 260, 14, 0.5)),
        fr = jugoso(o.base, { bumpScale: 4, roughness: 0.3 });
      const lugares = o.huevo
        ? [
            [-0.68, 0.1],
            [0.68, -0.1],
          ]
        : [
            [-0.72, -0.38],
            [0.74, -0.3],
            [0, 0.72],
          ];
      lugares.forEach(([x, z], k) => {
        const q = new T.Group(),
          r = o.huevo ? 0.82 : 0.72;
        pon(q, disco(r, o.sope ? 0.11 : 0.035, 0.03), t, 0, 0.08);
        if (o.sope)
          pon(
            q,
            deforma(new T.TorusGeometry(r * 0.93, 0.09, 12, 90), (v) => {
              const a = Math.atan2(v.y, v.x);
              v.z += 0.035 * Math.sin(a * 11);
            }),
            t,
            0,
            0.2,
            0,
            Math.PI / 2,
          );
        const h = o.sope ? 0.2 : 0.13;
        charco(q, r * 0.8, 0.07, fr, h);
        if (o.huevo) {
          pon(
            q,
            deforma(new T.SphereGeometry(1, 60, 20), (v) => {
              const a = Math.atan2(v.z, v.x),
                w = 0.54 * (1 + 0.1 * Math.sin(a * 4 + k) + 0.06 * Math.sin(a * 7));
              v.set(v.x * w, v.y * 0.05 + 0.015 * ruido(v.x * 7, k, v.z * 7), v.z * w);
            }),
            mat('#fffdf8', { roughness: 0.25, clearcoat: 0.7 }),
            0,
            h + 0.08,
          );
          const e = pon(q, new T.SphereGeometry(0.21, 32, 18), mat('#ffa30f', { roughness: 0.12, clearcoat: 1 }), 0.03, h + 0.11);
          e.scale.y = 0.6;
        }
        if (o.carne)
          muchos(
            q,
            deforma(new T.CapsuleGeometry(0.045, 0.28, 5, 10), (v) => {
              v.x += 0.06 * Math.sin(v.y * 9);
            }),
            jugoso(o.carne, { map: manchas('#fff', ['#7a2a10', '#ffb887'], 200, 12, 0.4) }),
            46,
            (d) => {
              const p = enDisco(r * 0.68, 0);
              d.position.set(p[0], h + 0.08 + R(0, 0.2) * (1 - Math.hypot(p[0], p[2])), p[2]);
              d.rotation.set(Math.PI / 2 + R(-0.3, 0.3), 0, R(0, TAU));
            },
          );
        const en = (d, a, m = 0.6) => {
          const p = enDisco(r * m, 0);
          d.position.set(p[0], h + a, p[2]);
        };
        if (o.tops.includes('lechuga'))
          muchos(
            q,
            deforma(new T.BoxGeometry(0.04, 0.012, 0.42, 1, 1, 10), (v) => {
              v.y += 0.04 * Math.sin(v.z * 16);
            }),
            verde('#93c247'),
            34,
            (d) => {
              en(d, 0.3 + R(0, 0.1), 0.55);
              d.rotation.set(R(-0.3, 0.3), R(0, TAU), R(-0.3, 0.3));
            },
            0.2,
          );
        if (o.tops.includes('jitomate')) muchos(q, trozo(0.065, 0.055, 0.065), jugoso('#d62c1a'), 12, (d) => en(d, 0.42));
        if (o.tops.includes('crema'))
          crema(
            q,
            Array.from({ length: 11 }, (_, i) => new T.Vector3(-0.4 + i * 0.08, h + 0.43, i % 2 ? 0.2 : -0.2)),
            0.03,
          );
        queso(q, 34, (d) =>
          o.huevo ? ((a) => d.position.set(Math.cos(a) * 0.6, h + 0.1, Math.sin(a) * 0.6))(R(0, TAU)) : en(d, 0.45),
        );
        cilantro(q, 7, (d) =>
          o.huevo ? ((a) => d.position.set(Math.cos(a) * 0.5, h + 0.15, Math.sin(a) * 0.5))(R(0, TAU)) : en(d, 0.47, 0.4),
        );
        q.position.set(x, y, z);
        q.rotation.y = k;
        g.add(q);
      });
    },

    quesadillas(g) {
      const y = plato(g),
        t = conMapa(manchas('#ecc985', ['#a8662a', '#fae6b4', '#7a4418'], 220, 16, 0.55)),
        que = mat('#ffeeb0', { roughness: 0.25, clearcoat: 0.7 });
      for (let k = 0; k < 3; k++) {
        const q = new T.Group(),
          media = (yy, inc) =>
            pon(
              q,
              deforma(disco(1.02, 0.035, 0.02, 72), (v) => {
                if (v.z < 0) v.z *= 0.04;
                v.y += v.z * inc + 0.03 * Math.sin(v.x * 4) * v.z;
              }),
              t,
              0,
              yy,
            );
        media(0.06, 0);
        media(0.13, 0.17);
        const borde = (i, n) => {
          const a = 0.12 + (i / n) * (Math.PI - 0.24);
          return [Math.cos(a), Math.sin(a)];
        };
        pon(
          q,
          tubo(
            Array.from({ length: 26 }, (_, i) => {
              const [a, b] = borde(i, 25),
                w = 0.97 + 0.05 * Math.sin(i * 2.1);
              return new T.Vector3(a * w, 0.1 + 0.07 * b, b * w);
            }),
            0.062,
            120,
          ),
          que,
        );
        for (let i = 0; i < 4; i++) {
          const [a, b] = borde(3 + i * 5 + k, 24);
          pon(
            q,
            tubo(
              [
                new T.Vector3(a * 0.95, 0.15, b * 0.95),
                new T.Vector3(a * 1.06, 0.1, b * 1.06),
                new T.Vector3(a * R(1.1, 1.2), 0.02, b * R(1.1, 1.2)),
              ],
              0.055,
              16,
            ),
            que,
          );
        }
        const ho = jugoso('#b98a5e', { map: manchas('#fff', ['#7a4c2a', '#ffe9cc'], 160, 14, 0.5) });
        muchos(q, trozo(0.12, 0.05, 0.1), ho, 14, (d, i) => {
          const [a, b] = borde(i + 0.5, 14);
          d.position.set(a * R(0.94, 1.04), 0.15 + 0.06 * b, b * R(0.94, 1.04));
          d.rotation.set(R(-0.3, 0.3), R(0, TAU), R(-0.3, 0.3));
        });
        q.position.set(-0.3 + k * 0.06, y + 0.03 + k * 0.06, -1.25 + k * 0.72);
        q.rotation.set(-0.16, 0.12 - k * 0.12, 0);
        q.scale.setScalar(0.95);
        g.add(q);
      }
      const s = new T.Group();
      pon(
        s,
        torno(
          [
            [0, 0],
            [0.3, 0],
            [0.46, 0.2],
            [0.48, 0.32],
            [0.44, 0.32],
            [0.38, 0.2],
            [0, 0.16],
          ],
          60,
        ),
        mat('#fdfdfb', { roughness: 0.15, clearcoat: 1 }),
      );
      pon(s, new T.CylinderGeometry(0.42, 0.42, 0.02, 40), jugoso('#7f9a2c', { roughness: 0.15 }), 0, 0.26);
      cilantro(s, 4, (d) => {
        d.position.set(R(-0.2, 0.2), 0.3, R(-0.2, 0.2));
      });
      s.position.set(1.22, y + 0.03, 0.98);
      g.add(s);
    },

    panquecitos(g) {
      const y = plato(g),
        pan = conMapa(manchas('#c98842', ['#96561c', '#eec283'], 360, 16, 0.45), { bumpScale: 5 }),
        papel = ['#e4156f', '#ffc02e', '#fff6ee', '#1746b5'],
        ch = mat('#35180c', { roughness: 0.25, clearcoat: 0.5 }),
        nuez = comida('#b0763e');
      [
        [-0.72, 0, 0.35],
        [0.72, 0, 0.42],
        [0, 0, -0.75],
        [0.02, 0.82, 0.02],
      ].forEach(([x, h, z], k) => {
        const q = new T.Group();
        pon(
          q,
          deforma(new T.CylinderGeometry(0.56, 0.4, 0.56, 144, 6, true), (v) => {
            const a = Math.atan2(v.z, v.x),
              w = 1 + 0.035 * Math.sign(Math.sin(a * 24)) * Math.abs(Math.sin(a * 24)) ** 0.5;
            v.x *= w;
            v.z *= w;
          }),
          mat(papel[k], { roughness: 0.75, side: T.DoubleSide }),
          0,
          0.28,
        );
        pon(q, new T.CircleGeometry(0.4, 40), mat(papel[k]), 0, 0.01, 0, Math.PI / 2);
        const c = pon(q, bola(0.63, 0.06, 2.4, 56), pan, 0, 0.56);
        c.scale.y = 0.62;
        const enc = (geo, m, n) =>
          muchos(q, geo, m, n, (d) => {
            const a = R(0, TAU),
              f = R(0.05, 1.1);
            d.position.set(Math.cos(a) * Math.sin(f) * 0.62, 0.56 + Math.cos(f) * 0.395, Math.sin(a) * Math.sin(f) * 0.62);
          });
        enc(trozo(0.065, 0.05, 0.06), ch, 13);
        enc(trozo(0.075, 0.04, 0.05), nuez, 9);
        q.position.set(x, y + h, z);
        q.rotation.y = k;
        g.add(q);
      });
    },

    tacos(g, o) {
      const y = plato(g),
        t = manchas('#f0cf8c', ['#c98a3c', '#8d5520', '#fbe6b4'], 170, 15, 0.5);
      for (let k = 0; k < 3; k++) {
        const q = new T.Group(),
          rr = 0.3,
          geo = disco(0.86, 0.028, 0.02, 72);
        deforma(geo, (v) => {
          const L = rr * 1.35,
            a = Math.min(Math.abs(v.x), L) / rr,
            s = Math.sign(v.x) || 1,
            e = Math.max(0, Math.abs(v.x) - L),
            h = v.y;
          v.set(
            s * (Math.sin(a) * rr + Math.cos(a) * e - Math.sin(a) * h),
            rr * (1 - Math.cos(a)) + Math.sin(a) * e + Math.cos(a) * h,
            v.z + 0.02 * Math.sin(v.x * 9),
          );
        });
        pon(q, geo, conMapa(t, { roughness: 0.75 }));
        const cresta = (z) => 0.62 * Math.sqrt(Math.max(0, 1 - (z / 0.84) ** 2));
        muchos(
          q,
          trozo(0.13, 0.08, 0.12),
          jugoso(o.carne, { map: manchas('#fff', ['#5a1d0a', '#ffb070'], 220, 14, 0.45) }),
          75,
          (d) => {
            const z = R(-0.72, 0.72),
              m = cresta(z);
            d.position.set(R(-0.26, 0.26), Math.max(0.12, R(0.15, m + 0.1)), z);
          },
          0.2,
        );
        const arriba = (geo, ma, n) =>
          muchos(q, geo, ma, n, (d) => {
            const z = R(-0.62, 0.62);
            d.position.set(R(-0.24, 0.24), cresta(z) + R(0.12, 0.2), z);
          });
        if (o.tops.includes('pina')) arriba(trozo(0.1, 0.07, 0.09), jugoso('#ffc72e'), 11);
        if (o.tops.includes('cebolla')) arriba(trozo(0.05, 0.04, 0.05), jugoso('#fdf8fb'), 26);
        if (o.tops.includes('col'))
          muchos(
            q,
            deforma(new T.BoxGeometry(0.04, 0.012, 0.5, 1, 1, 10), (v) => {
              v.y += 0.05 * Math.sin(v.z * 12);
            }),
            verde('#dfe9b0'),
            40,
            (d) => {
              const z = R(-0.5, 0.5);
              d.position.set(R(-0.2, 0.2), cresta(z) + R(0.1, 0.22), z);
              d.rotation.set(R(-0.3, 0.3), R(0, TAU), R(-0.3, 0.3));
            },
          );
        if (o.tops.includes('crema'))
          crema(
            q,
            Array.from(
              { length: 14 },
              (_, i) => new T.Vector3(i % 2 ? 0.17 : -0.17, cresta(-0.55 + i * 0.085) + 0.24, -0.55 + i * 0.085),
            ),
            0.032,
          ).material.color.set('#ffb27a');
        cilantro(q, 12, (d) => {
          const z = R(-0.6, 0.6);
          d.position.set(R(-0.22, 0.22), cresta(z) + R(0.17, 0.25), z);
        });
        q.position.set((k - 1) * 0.86, y + 0.02, -0.08);
        q.rotation.y = (k - 1) * -0.08;
        g.add(q);
      }
      gajo(g, -0.45, y + 0.05, 1.22, 0.3, 0.8);
      gajo(g, 0.35, y + 0.05, 1.25, -0.4, 0.8);
    },

    tazon(g, o) {
      const [r, y] = loza(g, o.vaso);
      if (o.pasta)
        pon(
          g,
          plana(
            deforma(new T.SphereGeometry(r, 90, 24, 0, TAU, 0, Math.PI / 2), (v) => {
              v.y = v.y * 0.1 + 0.06 * ruido(v.x * 3, 0, v.z * 3) * (1 - Math.hypot(v.x, v.z) / r);
            }),
            r,
          ),
          jugoso(o.liq, { map: manchas('#ffffff', ['#fffbd0', '#c8c890'], 260, 18, 0.35), bumpScale: 3 }),
          0,
          y - 0.06,
        );
      else {
        pon(
          g,
          plana(new T.CylinderGeometry(r, r, 0.02, 80), r),
          jugoso(o.liq, {
            map: manchas('#ffffff', ['#ffcf90', '#d8a080'], 90, 26, 0.3),
            roughness: 0.12,
            bumpScale: 0.6,
            clearcoat: 1,
            clearcoatRoughness: 0.05,
          }),
          0,
          y - 0.01,
        );
        muchos(
          g,
          new T.CylinderGeometry(0.05, 0.05, 0.006, 20),
          mat('#ffb347', { transparent: true, opacity: 0.4, roughness: 0.05, clearcoat: 1 }),
          50,
          (d) => {
            d.position.set(...enDisco(r * 0.95, y + 0.004));
            d.rotation.set(0, 0, 0);
            const s = R(0.3, 1.6);
            d.scale.set(s, 1, s);
          },
        );
      }
      for (const t of o.tops || []) ENCIMA[t]?.(g, r, y);
    },

    enchiladas(g, o) {
      const y = plato(g),
        s = jugoso(o.salsa, { map: manchas('#ffffff', ['#ffffc0', '#909070'], 200, 14, 0.35), roughness: 0.25 });
      charco(g, 1.42, 0.1, s, y);
      for (let i = 0; i < 4; i++) {
        const x = -0.87 + i * 0.58;
        const geo = deforma(new T.CapsuleGeometry(0.25, 1.35, 12, 36), (v) => {
          v.x *= 1 + 0.06 * ruido(v.y * 3 + i, 0, 1);
          v.z *= 0.92;
        });
        pon(
          g,
          geo,
          conMapa(manchas('#ecca86', ['#c08a40', '#fae6b4'], 200, 14, 0.5)),
          x,
          y + 0.27,
          0,
          Math.PI / 2,
          0,
          R(-0.05, 0.05),
        );
        const capa = deforma(new T.CapsuleGeometry(0.285, 1, 14, 40), (v) => {
          const w = 1 + 0.1 * ruido(v.x * 7 + i * 4, v.y * 5, 2);
          v.x *= w;
          v.z *= w;
        });
        pon(g, capa, s, x, y + 0.285, 0, Math.PI / 2);
      }
      crema(
        g,
        Array.from(
          { length: 22 },
          (_, i) =>
            new T.Vector3(
              -1.15 + i * 0.11,
              y + 0.5 + 0.1 * Math.abs(Math.cos(((-1.15 + i * 0.11 + 0.87) / 0.58) * Math.PI)),
              i % 2 ? 0.48 : -0.48,
            ),
        ),
        0.04,
      );
      queso(g, 120, (d) => {
        const x = R(-1.1, 1.1);
        d.position.set(x, y + 0.5 + 0.1 * Math.abs(Math.cos(((x + 0.87) / 0.58) * Math.PI)), R(-0.45, 0.45));
      });
      for (let i = 0; i < 6; i++)
        pon(
          g,
          new T.TorusGeometry(R(0.13, 0.25), 0.022, 8, 36),
          mat(o.ajonjoli ? '#fbf6f2' : '#e9b6d6', { roughness: 0.25, clearcoat: 0.7 }),
          R(-0.7, 0.7),
          y + 0.66,
          R(-0.35, 0.35),
          Math.PI / 2 + R(-0.25, 0.25),
          R(-0.25, 0.25),
        );
      if (o.ajonjoli)
        muchos(g, new T.SphereGeometry(0.03, 8, 6), mat('#f3ddad'), 160, (d) => {
          d.position.set(R(-1.1, 1.1), y + 0.6, R(-0.75, 0.75));
          d.scale.set(0.6, 0.5, 1.1);
          d.rotation.set(0, R(0, TAU), 0);
        });
      cilantro(g, 14, (d) => d.position.set(R(-0.9, 0.9), y + 0.64, R(-0.5, 0.5)), 1.1);
    },

    chilaquiles(g, o) {
      const y = plato(g);
      charco(g, 1.4, 0.16, jugoso(o.salsa, { roughness: 0.2 }), y);
      const mm = [
        jugoso(o.salsa, { map: manchas('#ffd9b0', ['#ffffff', '#ff9a70'], 200, 18, 0.5) }),
        conMapa(manchas('#e2a24a', ['#b03a1c', '#f6cf86'], 200, 16, 0.6), { clearcoat: 0.4 }),
      ];
      for (let i = 0; i < 62; i++) {
        const q = 1.25 * Math.sqrt(((i % 31) + 0.5) / 31),
          a = i * 2.4;
        pon(
          g,
          totopo(0.4),
          mm[i % 3 ? 0 : 1],
          Math.cos(a) * q,
          y + 0.1 + (1 - q / 1.4) * 0.5 * (i > 30 ? 1 : 0.5) + R(0, 0.08),
          Math.sin(a) * q,
          -Math.PI / 2 + R(-0.5, 0.5),
          R(-0.5, 0.5),
          R(0, TAU),
        );
      }
      const h = deforma(new T.SphereGeometry(1, 60, 20), (v) => {
        const a = Math.atan2(v.z, v.x),
          w = 0.68 * (1 + 0.1 * Math.sin(a * 4) + 0.06 * Math.sin(a * 7));
        v.set(v.x * w, v.y * 0.06 + 0.02 * ruido(v.x * 7, 1, v.z * 7), v.z * w);
      });
      pon(g, h, mat('#fffdf8', { roughness: 0.25, clearcoat: 0.7 }), 0.1, y + 0.83, -0.1, 0.08);
      const ye = pon(
        g,
        new T.SphereGeometry(0.26, 36, 20),
        mat('#ffa30f', { roughness: 0.12, clearcoat: 1 }),
        0.14,
        y + 0.86,
        -0.08,
      );
      ye.scale.y = 0.6;
      crema(
        g,
        Array.from(
          { length: 16 },
          (_, i) => new T.Vector3(-1 + i * 0.13, y + 0.55 + 0.1 * Math.sin(i * 0.2), 0.78 + (i % 2 ? 0.22 : -0.14)),
        ),
        0.04,
      );
      queso(g, 130, (d) => {
        const p = enDisco(1.2, 0),
          q = Math.hypot(p[0], p[2]);
        d.position.set(p[0], y + 0.78 - q * 0.3, p[2]);
      });
      cilantro(g, 20, (d) => {
        const a = R(0, TAU),
          q = R(0.75, 1.15);
        d.position.set(Math.cos(a) * q, y + 0.58, Math.sin(a) * q);
      });
    },

    tamales(g, o = {}) {
      const y = plato(g),
        hoja = lienzo(256, 256, (c, w) => {
          c.fillStyle = '#e9d59a';
          c.fillRect(0, 0, w, w);
          for (let i = 0; i < 150; i++) {
            c.strokeStyle = ['#c9a95e', '#f7ebc4', '#b8934a'][i % 3];
            c.globalAlpha = 0.5;
            c.lineWidth = R(0.5, 2.5);
            const x = R(0, w);
            c.beginPath();
            c.moveTo(x, 0);
            c.lineTo(x + R(-6, 6), w);
            c.stroke();
          }
        });
      const mh = mat('#fff', { map: hoja, bumpMap: hoja, bumpScale: 4, side: T.DoubleSide, roughness: 0.8 }),
        masa = conMapa(manchas('#f4e3b4', ['#dcbf7c', '#fff6da'], 260, 12, 0.5), { bumpScale: 3 });
      const lam = (ab, an, l, pico) => {
        const p = new T.PlaneGeometry(1, 1, 28, 20);
        return deforma(p, (v) => {
          const u = v.x * an + ab,
            t = v.y + 0.5,
            r = 0.34 + 0.05 * Math.sin(v.x * 9) * t,
            k = 1 - pico * t * t * t;
          v.set(Math.sin(u) * r * k * 1.1, -Math.cos(u) * r * k + 0.34 + (1 - k) * -0.05, (t - 0.5) * l);
        });
      };
      const uno = (x, yy, z, ry, abierto) => {
        const q = new T.Group();
        pon(
          q,
          deforma(new T.CapsuleGeometry(0.29, 1.05, 14, 36), (v) =>
            v.multiplyScalar(1 + 0.035 * ruido(v.x * 6, v.y * 6, v.z * 6)),
          ),
          masa,
          0,
          0.33,
          0,
          Math.PI / 2,
        );
        pon(q, lam(0, abierto ? 3.5 : 5.6, 2, 0.5), mh);
        if (abierto) {
          const s = jugoso(o.salsa || '#7d9a2a', { roughness: 0.25 }),
            c = pon(q, bola(0.24, 0.2, 3), s, 0, 0.6, 0.05);
          c.scale.set(1, 0.32, 1.7);
          queso(q, 24, (d) => d.position.set(R(-0.15, 0.15), 0.69, R(-0.3, 0.35)));
          cilantro(q, 5, (d) => d.position.set(R(-0.12, 0.12), 0.71, R(-0.25, 0.3)));
        } else for (const zz of [-0.35, 0.4]) pon(q, new T.TorusGeometry(0.375, 0.022, 8, 40), mh, 0, 0.34, zz);
        q.position.set(x, yy, z);
        q.rotation.y = ry;
        g.add(q);
      };
      uno(-0.72, y, -0.1, 0.12);
      uno(0.02, y, -0.15, -0.05);
      uno(0.78, y, 0.02, -0.18, 1);
      uno(-0.36, y + 0.6, -0.1, 0.1, 1);
    },

    arroz(g, o) {
      let y;
      if (o.sarten) {
        pon(
          g,
          torno([
            [0, 0],
            [1.7, 0],
            [1.95, 0.08],
            [2.15, 0.42],
            [2.2, 0.45],
            [2.14, 0.47],
            [1.95, 0.2],
            [1.7, 0.1],
            [0, 0.08],
          ]),
          mat('#2b2b2e', { metalness: 0.7, roughness: 0.38 }),
        );
        for (const s of [-1, 1])
          pon(
            g,
            new T.TorusGeometry(0.3, 0.055, 12, 28),
            mat('#c9252b', { roughness: 0.3, clearcoat: 0.8 }),
            s * 2.3,
            0.42,
            0,
            Math.PI / 2,
          );
        y = 0.14;
      } else y = plato(g);
      const r = o.sarten ? 1.88 : 1.3,
        h = o.sarten ? 0.16 : 0.62,
        alt = (q) => h * Math.pow(Math.max(0, 1 - (q / r) ** 2), 0.55);
      const b = pon(g, new T.SphereGeometry(1, 48, 24, 0, TAU, 0, Math.PI / 2), comida(o.col), 0, y);
      b.scale.set(r * 0.97, h * 0.9, r * 0.97);
      muchos(
        g,
        new T.CapsuleGeometry(0.032, 0.11, 4, 8),
        jugoso(o.col, { clearcoat: 0.35, bumpScale: 0.3 }),
        2600,
        (d) => {
          const p = enDisco(r, 0),
            q = Math.hypot(p[0], p[2]);
          d.position.set(p[0], y + alt(q) + R(-0.03, 0.025), p[2]);
          d.rotation.set(Math.PI / 2 + R(-0.6, 0.6), 0, R(0, TAU));
        },
        0.14,
      );
      const sobre = (d, m = 0.92, e = 0.05) => {
        const p = enDisco(r * m, 0);
        d.position.set(p[0], y + alt(Math.hypot(p[0], p[2])) + e, p[2]);
      };
      if (o.tops.includes('verdura')) {
        muchos(g, new T.SphereGeometry(0.075, 16, 12), jugoso('#5ea52c', { bumpScale: 0.3 }), 42, (d) => sobre(d));
        muchos(g, trozo(0.075, 0.07, 0.075), jugoso(o.sarten ? '#d3281a' : '#f2801c'), 36, (d) => sobre(d));
      }
      if (o.tops.includes('camaron'))
        camarones(g, 11, (d, i) => {
          const a = (i * TAU) / 8,
            q = i > 7 ? 0.42 : 1.18,
            aa = i > 7 ? (i * TAU) / 3 : a;
          d.position.set(Math.cos(aa) * q, y + alt(q) + 0.14, Math.sin(aa) * q);
          d.rotation.set(R(-0.2, 0.2), -aa + 2, R(-0.2, 0.2));
          d.scale.setScalar(1.45);
        });
      if (o.tops.includes('pollo')) {
        const mp = jugoso('#fff', { map: manchas('#c8802f', ['#7c3a10', '#f0b660'], 300, 18, 0.5), bumpScale: 4 });
        for (let i = 0; i < 5; i++) {
          const a = (i * TAU) / 5 + 0.4,
            q = new T.Group();
          pon(
            q,
            deforma(new T.SphereGeometry(0.4, 40, 28), (v) => {
              const t = v.x / 0.4;
              v.x *= 1.35;
              v.y *= 0.72 - 0.28 * t;
              v.z *= 0.85 - 0.35 * t;
            }),
            mp,
          );
          pon(q, new T.CapsuleGeometry(0.06, 0.3, 6, 12), mat('#f6ead2'), 0.62, 0.02, 0, 0, 0, Math.PI / 2);
          pon(q, new T.SphereGeometry(0.09, 14, 10), mat('#f6ead2'), 0.8, 0.02, 0);
          q.position.set(Math.cos(a) * 0.92, y + 0.32, Math.sin(a) * 0.92);
          q.rotation.y = -a + 2.2;
          g.add(q);
        }
      }
      if (o.tops.includes('limon'))
        for (let i = 0; i < 4; i++)
          gajo(
            g,
            Math.cos((i * TAU) / 4 + 0.4) * 1.62,
            y + 0.12,
            Math.sin((i * TAU) / 4 + 0.4) * 1.62,
            (-i * TAU) / 4 + 1,
            0.72,
            'amarillo',
          );
      cilantro(g, 22, (d) => sobre(d, 0.7, 0.13));
    },

    filete(g, o) {
      const y = plato(g),
        sal = o.tipo === 'salmon',
        t = lienzo(512, 512, (c, w) => {
          c.fillStyle = sal ? '#f58a5c' : '#6d3320';
          c.fillRect(0, 0, w, w);
          for (let i = 0; i < 500; i++) {
            c.globalAlpha = 0.18;
            c.fillStyle = sal ? ['#ffb48c', '#d9602e'][i % 2] : ['#a45a34', '#32130a'][i % 2];
            c.beginPath();
            c.ellipse(R(0, w), R(0, w), R(3, 22), R(2, 8), R(0, 3), 0, TAU);
            c.fill();
          }
          c.globalAlpha = sal ? 0.75 : 0.85;
          c.strokeStyle = sal ? '#ffd9c0' : '#1c0a05';
          c.lineWidth = sal ? 5 : 17;
          for (let i = -10; i < 22; i++) {
            c.beginPath();
            if (sal) {
              c.moveTo(i * 34, 0);
              c.quadraticCurveTo(i * 34 + 95, w / 2, i * 34, w);
            } else {
              c.moveTo(i * 70, 0);
              c.lineTo(i * 70 + 300, w);
            }
            c.stroke();
          }
        });
      const geo = plana(
        deforma(new T.SphereGeometry(1, 80, 40), (v) => {
          const q = (e) => Math.sign(e) * Math.pow(Math.abs(e), 0.5),
            a = q(v.x),
            b = q(v.z);
          v.set(
            a * (sal ? 1.12 : 1.02) * (1 + 0.07 * Math.sin(b * 2)),
            q(v.y) * (sal ? 0.23 : 0.17) * (1 - (sal ? 0.22 * b * b : 0)) + 0.025 * ruido(a * 4, 0, b * 4),
            b * (sal ? 0.52 : 0.72) * (1 + 0.13 * Math.sin(a * 1.7 + 1)),
          );
        }),
        1.15,
      );
      pon(g, geo, jugoso('#fff', { map: t, bumpScale: 2 }), -0.1, y + 0.25, 0.42, 0, 0.22);
      muchos(
        g,
        deforma(new T.CapsuleGeometry(0.05, 1.15, 6, 12), (v) => {
          v.x += 0.09 * Math.sin(v.y * 1.9);
        }),
        jugoso('#4f9428', { bumpScale: 0.5 }),
        16,
        (d, i) => {
          d.position.set(-0.55 + R(-0.35, 0.35), y + 0.06 + (i % 4) * 0.085, -0.72 + (i % 5) * 0.085);
          d.rotation.set(0, R(-0.18, 0.18), Math.PI / 2 + R(-0.05, 0.05));
        },
        0.2,
      );
      if (sal) {
        const [a, b] = RODAJA.amarillo(0.29);
        for (let i = 0; i < 3; i++) pon(g, a, b, -0.6 + i * 0.42, y + 0.53, 0.5 - i * 0.1, 0.08, i, -0.06);
        cilantro(g, 14, (d) => d.position.set(R(-0.9, 0.7), y + 0.55, R(0.15, 0.7)));
        gajo(g, 0.95, y + 0.05, -0.6, -0.5, 0.95, 'amarillo');
      } else {
        muchos(
          g,
          bola(0.25, 0.06, 2, 24),
          comida('#e8b95c', { map: manchas('#fff', ['#a8611c', '#ffe9ae'], 220, 18, 0.5), clearcoat: 0.4 }),
          8,
          (d, i) => {
            d.position.set(
              0.72 + (i % 3) * 0.3 - (i > 5 ? 0.1 : 0),
              y + 0.2 + (i > 5 ? 0.33 : 0),
              -0.85 + (((i / 3) | 0) % 2) * 0.4,
            );
            d.scale.set(1, 0.85, 1.15);
          },
        );
        const b = pon(g, trozo(0.17, 0.1, 0.15), jugoso('#ffe27a', { bumpScale: 0.2 }), -0.15, y + 0.5, 0.4, 0, 0.5);
        muchos(g, trozo(0.02, 0.02, 0.02), mat('#fff', { roughness: 0.1 }), 60, (d) =>
          d.position.set(R(-0.9, 0.7), y + 0.44, R(0, 0.85)),
        );
        cilantro(g, 16, (d) => d.position.set(R(-0.8, 1.1), y + 0.5, R(-0.5, 0.7)), 0.7);
      }
    },

    hamburguesa(g) {
      const y = plato(g),
        pan = manchas('#c9752a', ['#e79b48', '#9a4d14'], 260, 30, 0.35),
        px = -0.35;
      const m = conMapa(pan, { roughness: 0.32, clearcoat: 0.5, bumpScale: 0.4 }),
        miga = conMapa(manchas('#f6dca0', ['#fff2ca', '#e2b768'], 300, 8, 0.5));
      const q = new T.Group();
      pon(
        q,
        torno([
          [0, 0],
          [0.85, 0],
          [1, 0.1],
          [1.02, 0.22],
          [0.98, 0.28],
          [0, 0.28],
        ]),
        m,
      );
      pon(q, new T.CylinderGeometry(0.97, 0.97, 0.02, 60), miga, 0, 0.285);
      pon(
        q,
        deforma(new T.RingGeometry(0.5, 1.25, 120, 8), (v) => {
          const r = Math.hypot(v.x, v.y),
            a = Math.atan2(v.y, v.x);
          v.z = (r - 0.75) * 0.35 * Math.sin(a * 13) * 1.1 + (r - 0.8) * 0.15;
        }),
        verde('#7fbf3a'),
        0,
        0.37,
        0,
        -Math.PI / 2,
      );
      pon(
        q,
        disco(1.03, 0.15, 0.05, 80),
        jugoso('#fff', { map: manchas('#54240f', ['#2e1006', '#8a4522'], 500, 12, 0.5), bumpScale: 8 }),
        0,
        0.56,
      );
      const ch = new T.PlaneGeometry(1.72, 1.72, 40, 40);
      pon(
        q,
        deforma(ch, (v) => {
          const r = Math.hypot(v.x, v.y);
          v.z = -Math.pow(Math.max(0, r - 0.92), 1) * 1.15;
          const k = r > 0.98 ? 0.98 / r + 0.06 : 1;
          v.x *= k;
          v.y *= k;
        }),
        mat('#ffb21c', { side: T.DoubleSide, roughness: 0.28, clearcoat: 0.6 }),
        0,
        0.735,
        0,
        -Math.PI / 2,
        0,
        0.5,
      );
      const [a, b] = RODAJA.jitomate(0.5);
      for (let i = 0; i < 3; i++) pon(q, a, b, Math.cos(i * 2.1) * 0.46, 0.8 + i * 0.012, Math.sin(i * 2.1) * 0.46, 0.02, i);
      for (let i = 0; i < 4; i++)
        pon(
          q,
          new T.TorusGeometry(0.42 - (i % 2) * 0.1, 0.03, 8, 50),
          mat('#a2316e', { roughness: 0.25, clearcoat: 0.8 }),
          Math.cos(i * 1.6 + 1) * 0.42,
          0.9,
          Math.sin(i * 1.6 + 1) * 0.42,
          Math.PI / 2,
        );
      pon(
        q,
        torno([
          [0, 0],
          [0.95, 0],
          [1.04, 0.08],
          [1.05, 0.22],
          [0.92, 0.47],
          [0.6, 0.68],
          [0.3, 0.75],
          [0, 0.77],
        ]),
        m,
        0,
        0.94,
      );
      muchos(q, new T.SphereGeometry(0.042, 10, 8), mat('#fbeabf', { roughness: 0.4 }), 95, (d) => {
        const r = 0.85 * Math.sqrt(azar()),
          a = R(0, TAU),
          h = r < 0.3 ? 0.77 - r * 0.07 : 0.75 - (r - 0.3) ** 1.6 * 0.62;
        d.position.set(Math.cos(a) * r, 0.94 + h, Math.sin(a) * r);
        d.rotation.set(0, R(0, TAU), 0);
        d.scale.set(0.65, 0.45, 1.15);
      });
      q.position.set(px, y, 0);
      g.add(q);
      muchos(
        g,
        new T.BoxGeometry(0.13, 0.13, 1, 2, 2, 6),
        comida('#f0b840', { map: manchas('#fff', ['#d58a2c', '#fff0b0'], 200, 16, 0.5) }),
        30,
        (d, i) => {
          d.position.set(1.2 + R(-0.2, 0.3), y + 0.08 + ((i / 7) | 0) * 0.13, R(-0.6, 0.7));
          d.rotation.set(R(-0.12, 0.12), R(-0.6, 0.6), R(-0.2, 0.2));
          d.scale.z = R(0.6, 1.05);
        },
      );
    },

    pizza(g) {
      const w1 = lienzo(512, 512, (c, w) => {
        c.fillStyle = '#b97a42';
        c.fillRect(0, 0, w, w);
        for (let i = 0; i < 240; i++) {
          c.strokeStyle = ['#8c5426', '#d29a5e'][i % 2];
          c.globalAlpha = 0.35;
          c.lineWidth = R(1, 3);
          const y = R(0, w);
          c.beginPath();
          c.moveTo(0, y);
          c.bezierCurveTo(150, y + R(-12, 12), 350, y + R(-12, 12), w, y);
          c.stroke();
        }
      });
      const wm = mat('#fff', { map: w1, roughness: 0.5 });
      pon(g, plana(new T.CylinderGeometry(2.3, 2.25, 0.13, 100), 2.3), wm, 0, 0.065);
      pon(g, new T.BoxGeometry(0.5, 0.13, 1.1), wm, 0, 0.065, 2.65);
      const y = 0.14,
        s = 7;
      pon(
        g,
        plana(
          deforma(
            torno(
              [
                [0, 0],
                [1.8, 0],
                [2.02, 0.07],
                [2.08, 0.2],
                [1.98, 0.32],
                [1.82, 0.27],
                [1.7, 0.13],
                [0, 0.1],
              ],
              140,
              50,
            ),
            (v) => {
              const a = Math.atan2(v.z, v.x),
                r = Math.hypot(v.x, v.z);
              if (r > 1.6) {
                v.y *= 1 + 0.22 * ruido(a * 4, s, 1);
                const k = 1 + 0.02 * Math.sin(a * 7 + 1) + 0.012 * Math.sin(a * 13);
                v.x *= k;
                v.z *= k;
              }
            },
          ),
          2.1,
        ),
        conMapa(manchas('#e6b068', ['#a45c1e', '#f7d9a0', '#5c2c0c'], 420, 14, 0.45)),
        0,
        y,
      );
      const sal = pon(
        g,
        plana(new T.CylinderGeometry(1.76, 1.76, 0.03, 100), 1.76),
        jugoso('#fff', { map: manchas('#cc3213', ['#ee6a2c', '#a01c08', '#ffb060'], 420, 22, 0.45), bumpScale: 5 }),
        0,
        y + 0.13,
      );
      const mz = mat('#fffaea', {
        map: manchas('#ffffff', ['#f5cf8a', '#e8a850'], 40, 14, 0.55),
        roughness: 0.22,
        clearcoat: 0.8,
      });
      [
        [0, 0],
        ...Array.from({ length: 5 }, (_, i) => [Math.cos((i * TAU) / 5 + 0.3) * 1.02, Math.sin((i * TAU) / 5 + 0.3) * 1.02]),
        ...Array.from({ length: 5 }, (_, i) => [Math.cos((i * TAU) / 5 + 0.9) * 1.45, Math.sin((i * TAU) / 5 + 0.9) * 1.45]),
      ].forEach(([x, z], i) => {
        const c = charco(g, i > 5 ? 0.22 : 0.42, 0.07, mz, y + 0.15);
        c.position.x = x;
        c.position.z = z;
      });
      muchos(g, hojaGeo(0.62, 0.34), verde('#2f7d22', { clearcoat: 0.5 }), 9, (d, i) => {
        const a = i * 2.4 + 0.5,
          q = 1.35 * Math.sqrt((i + 0.5) / 9);
        d.position.set(Math.cos(a) * q, y + 0.3, Math.sin(a) * q);
        d.rotation.set(R(-0.12, 0.12), R(0, TAU), 0);
        d.scale.setScalar(R(0.85, 1.15));
      });
      muchos(
        g,
        new T.CylinderGeometry(0.05, 0.05, 0.006, 14),
        mat('#ffcf50', { transparent: true, opacity: 0.5, roughness: 0.05, clearcoat: 1 }),
        40,
        (d) => {
          d.position.set(...enDisco(1.6, y + 0.15));
          d.rotation.set(0, 0, 0);
        },
      );
    },

    pasta(g, o) {
      const y = plato(g),
        al = !o.salsa,
        m = jugoso(al ? o.col || '#f8e6b4' : '#f3c766', { bumpScale: 0.2, roughness: 0.32 });
      for (let i = 0; i < 66; i++) {
        const pts = [],
          a0 = R(0, TAU),
          rr = R(0.45, 1.12),
          cx = R(-0.3, 0.3),
          cz = R(-0.3, 0.3),
          h = y + 0.06 + (1 - rr / 1.3) * R(0.1, 0.85) + R(0, 0.16);
        for (let k = 0; k < 9; k++) {
          const a = a0 + (k * TAU) / 9;
          pts.push(
            new T.Vector3(cx + Math.cos(a) * rr * R(0.85, 1.12), h + R(-0.05, 0.07), cz + Math.sin(a) * rr * R(0.85, 1.12)),
          );
        }
        const q = pon(g, tubo(pts, al ? 0.055 : 0.036, 72, true), m);
        if (al) q.scale.y = 0.93;
      }
      if (al) {
        queso(g, 90, (d) => {
          const p = enDisco(1, 0);
          d.position.set(p[0], y + 0.85 - Math.hypot(p[0], p[2]) * 0.4, p[2]);
        });
        muchos(g, trozo(0.018, 0.012, 0.018), mat('#241a12'), 70, (d) => {
          const p = enDisco(1.2, 0);
          d.position.set(p[0], y + 0.8 - Math.hypot(p[0], p[2]) * 0.38, p[2]);
        });
      } else {
        const c = pon(
          g,
          bola(0.86, 0.2, 3, 64),
          jugoso('#fff', { map: manchas('#b23214', ['#7a1c08', '#dd6a30'], 400, 16, 0.45), bumpScale: 7, roughness: 0.28 }),
          0,
          y + 0.68,
        );
        c.scale.y = 0.36;
        muchos(
          g,
          trozo(0.1, 0.08, 0.1),
          jugoso('#6e2a14', { bumpScale: 5 }),
          75,
          (d) => {
            const p = enDisco(0.95, 0);
            d.position.set(p[0], y + 0.97 - Math.hypot(p[0], p[2]) ** 2 * 0.42, p[2]);
          },
          0.25,
        );
        queso(g, 100, (d) => {
          const p = enDisco(0.7, 0);
          d.position.set(p[0], y + 1.05 - Math.hypot(p[0], p[2]) ** 2 * 0.3, p[2]);
        });
      }
      muchos(g, hojaGeo(0.55, 0.32), verde('#2f8024', { clearcoat: 0.5 }), 4, (d, i) => {
        d.position.set(Math.cos(i * 1.7) * 0.16, y + (al ? 0.95 : 1.16), Math.sin(i * 1.7) * 0.16);
        d.rotation.set(-0.25, Math.PI / 2 - i * 1.7, 0);
      });
    },

    hotcakes(g) {
      const y = plato(g),
        t = lienzo(512, 512, (c, w) => {
          const q = c.createRadialGradient(w / 2, w / 2, 30, w / 2, w / 2, w / 2);
          q.addColorStop(0, '#c67a2e');
          q.addColorStop(0.8, '#b96a22');
          q.addColorStop(0.9, '#e7b363');
          q.addColorStop(1, '#f8dfa0');
          c.fillStyle = q;
          c.fillRect(0, 0, w, w);
          for (let i = 0; i < 260; i++) {
            c.globalAlpha = 0.16;
            c.fillStyle = ['#8a4712', '#eebd74'][i % 2];
            c.beginPath();
            c.arc(R(0, w), R(0, w), R(2, 15), 0, TAU);
            c.fill();
          }
        });
      const m = conMapa(t, { roughness: 0.7 });
      let h = y + 0.13;
      for (let i = 0; i < 5; i++) {
        pon(g, disco(1.22 - i * 0.02, 0.135, 0.03, 80), m, R(-0.06, 0.06), h, R(-0.06, 0.06), 0, i);
        h += 0.25;
      }
      h -= 0.13;
      const miel = mat('#9c4305', { roughness: 0.06, clearcoat: 1, transparent: true, opacity: 0.86 });
      const c = charco(g, 0.88, 0.045, miel, h);
      for (const [a, l] of [
        [0.6, 0.75],
        [1.5, 1],
        [2.3, 0.5],
        [3.6, 0.85],
        [5, 0.65],
      ]) {
        const x = Math.cos(a),
          z = Math.sin(a);
        pon(
          g,
          tubo(
            [
              new T.Vector3(x * 0.7, h + 0.015, z * 0.7),
              new T.Vector3(x * 1.05, h + 0.005, z * 1.05),
              new T.Vector3(x * 1.215, h - 0.12, z * 1.215),
              new T.Vector3(x * 1.25, h - l, z * 1.25),
            ],
            0.06,
            40,
          ),
          miel,
        );
        pon(g, new T.SphereGeometry(0.085, 16, 12), miel, x * 1.25, h - l, z * 1.25);
      }
      charco(g, 1.5, 0.035, miel, y + 0.01);
      pon(g, trozo(0.22, 0.11, 0.2), jugoso('#ffe37d', { bumpScale: 0.2 }), -0.1, h + 0.13, 0.05, 0, 0.5);
      fresa(g, 0.5, h + 0.22, -0.3, 0.9, -1.1);
      fresa(g, 1.4, y + 0.27, 0.75, 0.85, 1.3);
      muchos(g, bola(0.12, 0.03, 2, 20), mat('#2b3f86', { roughness: 0.55, clearcoat: 0.2 }), 13, (d, i) => {
        if (i < 5) d.position.set(0.45 * Math.cos(i * 0.5 + 2.6), h + 0.12, 0.5 * Math.sin(i * 0.5 + 2.6) - 0.25);
        else {
          const a = 0.75 + i * 0.2;
          d.position.set(Math.cos(a) * 1.62, y + 0.19, Math.sin(a) * 1.62);
        }
      });
      muchos(g, hojaGeo(0.32, 0.18), verde('#49a03a'), 3, (d, i) => {
        d.position.set(-0.35 + i * 0.1, h + 0.25, -0.35);
        d.rotation.set(-0.3, i * 2, 0);
      });
    },

    conchas(g) {
      const y = plato(g);
      const una = (x, yy, z, col, ry) => {
        const s = 0.72,
          geo = new T.SphereGeometry(s, 150, 80),
          p = geo.attributes.position,
          cs = [];
        const c1 = new T.Color('#c8803a'),
          c2 = new T.Color('#a55c20'),
          c3 = new T.Color(col);
        for (let i = 0; i < p.count; i++) {
          let a = p.getX(i) / s,
            b = p.getY(i) / s,
            c = p.getZ(i) / s;
          const dx = a,
            dz = c + 1.25,
            an = Math.atan2(dx, dz),
            rd = Math.hypot(dx, dz);
          const surco = Math.min(1, Math.abs(Math.sin(an * 11)) * 3),
            borde = b > 0.22 + 0.04 * Math.sin(Math.atan2(c, a) * 9),
            pasta = borde && surco > 0.75 && rd > 0.4;
          const alt = b < 0 ? b * 0.32 : b * 0.78;
          const k = pasta ? 1.035 : 1;
          p.setXYZ(i, a * s * k, alt * s * k, c * s * k);
          const w = pasta ? c3 : b < 0 ? c2 : c1;
          cs.push(w.r, w.g, w.b);
        }
        geo.setAttribute('color', new T.Float32BufferAttribute(cs, 3));
        geo.computeVertexNormals();
        pon(g, geo, comida('#fff', { vertexColors: true, roughness: 0.7, bumpScale: 2 }), x, yy + 0.2, z, 0, ry);
      };
      una(-0.72, y, 0.38, '#fff0c4', 0.3);
      una(0.76, y, 0.32, '#f59ab4', -0.4);
      una(0.02, y, -0.86, '#7a4526', 0);
      una(0.02, y + 0.56, -0.05, '#ffe08a', 0.6);
    },

    flan(g) {
      const y = plato(g),
        cam = mat('#8f3a06', { roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.88 });
      charco(g, 1.45, 0.06, cam, y + 0.01);
      pon(
        g,
        torno([
          [0, 0],
          [1.12, 0],
          [1.17, 0.08],
          [1.02, 0.78],
          [0.93, 0.87],
          [0, 0.88],
        ]),
        jugoso('#f6cf74', {
          map: manchas('#ffffff', ['#ffe9b0', '#f0b860'], 100, 40, 0.3),
          roughness: 0.25,
          bumpScale: 0.3,
          clearcoat: 1,
        }),
        0,
        y,
      );
      pon(
        g,
        torno([
          [0, 0.02],
          [0.95, 0.02],
          [1.0, -0.05],
          [0.995, -0.1],
          [1.01, 0],
          [0.93, 0.07],
          [0, 0.07],
        ]),
        cam,
        0,
        y + 0.85,
      );
      for (let i = 0; i < 11; i++) {
        const a = (i * TAU) / 11 + R(-0.1, 0.1),
          l = R(0.15, 0.6),
          x = Math.cos(a),
          z = Math.sin(a);
        pon(
          g,
          tubo(
            [
              new T.Vector3(x * 0.9, y + 0.88, z * 0.9),
              new T.Vector3(x * 1.005, y + 0.84, z * 1.005),
              new T.Vector3(x * (1.03 + l * 0.16), y + 0.8 - l, z * (1.03 + l * 0.16)),
            ],
            0.055,
            24,
          ),
          cam,
        );
        pon(g, new T.SphereGeometry(0.07, 14, 10), cam, x * (1.03 + l * 0.16), y + 0.8 - l, z * (1.03 + l * 0.16));
      }
      fresa(g, 0.05, y + 1.2, 0, 0.95, 0.25);
      muchos(g, hojaGeo(0.42, 0.22, 0.1), verde('#4aa336'), 3, (d, i) => {
        d.position.set(-0.3 + Math.cos(i * 2) * 0.1, y + 0.99, 0.15 + Math.sin(i * 2) * 0.15);
        d.rotation.set(-0.2, i * 2, 0);
      });
    },

    pastel(g, o) {
      const y = plato(g),
        q = new T.Group(),
        f = new T.Shape(),
        A = 0.36,
        L = 2.5;
      f.moveTo(0, 0);
      f.lineTo(L * Math.cos(-A), L * Math.sin(-A));
      f.absarc(0, 0, L, -A, A, false);
      f.lineTo(0, 0);
      const capa = (h, m, y0, b = 0.02) =>
        pon(
          q,
          new T.ExtrudeGeometry(f, {
            depth: h - 2 * b,
            bevelEnabled: true,
            bevelSize: b,
            bevelThickness: b,
            bevelSegments: 4,
            curveSegments: 30,
          }),
          m,
          0,
          y0 + b,
          0,
          -Math.PI / 2,
        );
      const mg = manchas('#ffffff', o.base ? ['#fff3cf', '#ffffff'] : ['#e0bc80', '#fff8e0', '#c99a5c'], 700, 5, 0.45);
      mg.repeat.set(0.6, 0.6);
      const pan = comida(o.pan, { map: mg, bumpScale: o.base ? 0.8 : 4, roughness: o.base ? 0.45 : 0.85 }),
        cr = mat(o.crema, { roughness: 0.25, clearcoat: o.base ? 1 : 0.4 });
      let h = 0;
      if (o.base) {
        capa(0.2, comida(o.base, { bumpScale: 9, roughness: 0.95 }), 0);
        h = 0.2;
        capa(0.82, pan, h, 0.03);
        h += 0.82;
        capa(0.12, cr, h, 0.05);
        h += 0.12;
      } else {
        capa(0.48, pan, 0);
        capa(0.14, cr, 0.47, 0.05);
        capa(0.48, pan, 0.6);
        capa(0.2, cr, 1.07, 0.07);
        h = 1.27;
      }
      const roseta = (x, z, s = 1) => {
        const n = 70,
          p = [];
        for (let i = 0; i < n; i++) {
          const t = i / n,
            a = t * TAU * 3;
          p.push(new T.Vector3(Math.cos(a) * 0.2 * (1 - t) * s, t * 0.34 * s, Math.sin(a) * 0.2 * (1 - t) * s));
        }
        pon(q, tubo(p, 0.085 * s, 140), mat('#fffaf2', { roughness: 0.35, clearcoat: 0.3 }), x, h + 0.05, z);
      };
      for (let i = -1; i < 2; i++) roseta(2.22 * Math.cos(i * 0.26), 2.22 * Math.sin(i * 0.26));
      fresa(q, 1.5, h + 0.22, 0.02, 0.95, 1.2);
      if (o.base) fresa(q, 1.02, h + 0.18, 0.05, 0.7, -1);
      q.position.set(-1.05, y, 0.75);
      q.rotation.y = 0.62;
      g.add(q);
      fresa(g, 1.05, y + 0.22, 0.95, 0.8, 1.4);
      if (!o.base) charco(g, 1.3, 0.03, mat('#fff8e8', { roughness: 0.1, clearcoat: 1 }), y);
    },

    galletas(g, o = {}) {
      const y = plato(g),
        m = conMapa(manchas(o.masa || '#cf9147', ['#a5641f', '#ecc07a'], 380, 20, 0.4), { bumpScale: 6 }),
        ch = mat(o.chispa || '#35180c', { roughness: 0.22, clearcoat: 0.6 });
      const una = (x, yy, z, rx = 0, rz = 0) => {
        const q = new T.Group(),
          n = 5;
        pon(
          q,
          deforma(disco(0.68, 0.1, 0.05, 70), (v) => {
            v.y += 0.025 * ruido(v.x * 9, 1, v.z * 9);
          }),
          m,
        );
        muchos(q, trozo(0.085, 0.06, 0.08), ch, 17, (d, i) => {
          const a = i * 2.4 + x * 5,
            r = 0.54 * Math.sqrt((i + 0.5) / 17);
          d.position.set(Math.cos(a) * r, 0.1, Math.sin(a) * r);
          d.rotation.set(R(-0.3, 0.3), R(0, TAU), R(-0.3, 0.3));
          d.scale.setScalar(R(0.7, 1.3));
        });
        q.position.set(x, yy, z);
        q.rotation.set(rx, R(0, 6), rz, 'XZY');
        g.add(q);
      };
      for (let i = 0; i < 5; i++) una(-0.55 + R(-0.06, 0.06), y + 0.1 + i * 0.2, -0.4 + R(-0.06, 0.06));
      una(0.85, y + 0.1, -0.35);
      una(0.88, y + 0.3, -0.3);
      una(0.1, y + 0.1, 0.85);
      una(0.78, y + 0.4, 0.52, 0.5, 0.25);
    },

    vaso(g, o) {
      const vid = mat('#ffffff', {
        transparent: true,
        opacity: 0.1,
        roughness: 0.03,
        clearcoat: 1,
        side: T.DoubleSide,
        depthWrite: false,
        envMapIntensity: 1.6,
      });
      const m = manchas('#f6dca6', ['#c79a55', '#fff0ca'], 300, 6, 0.6);
      pon(g, new T.CylinderGeometry(1.25, 1.25, 0.1, 80), conMapa(m, { bumpScale: 6, roughness: 0.95 }), 0, 0.05);
      const li = pon(
        g,
        torno([
          [0, 0.22],
          [0.72, 0.22],
          [0.78, 0.3],
          [0.97, 2.45],
          [0.95, 2.5],
          [0, 2.5],
        ]),
        mat(o.liq, { roughness: 0.12, clearcoat: 1, transparent: !o.espuma, opacity: o.espuma ? 1 : 0.93 }),
      );
      const gl = pon(
        g,
        torno([
          [0, 0.1],
          [0.8, 0.1],
          [0.84, 0.18],
          [1.08, 2.95],
          [1.05, 2.99],
          [1.02, 2.95],
          [0.8, 0.26],
          [0, 0.22],
        ]),
        vid,
      );
      gl.castShadow = false;
      gl.renderOrder = 5;
      pon(
        g,
        new T.TorusGeometry(1.05, 0.03, 12, 80),
        mat('#fff', { transparent: true, opacity: 0.55, roughness: 0.03, clearcoat: 1 }),
        0,
        2.97,
        0,
        Math.PI / 2,
      );
      if (o.adorno === 'canela') {
        muchos(g, new T.SphereGeometry(0.02, 5, 4), mat('#8a4a1e', { roughness: 1 }), 130, (d) =>
          d.position.set(...enDisco(0.75, 2.51)),
        );
        const mc = conMapa(manchas('#a05a28', ['#6e3512', '#c98448'], 200, 14, 0.6), { side: T.DoubleSide }),
          rc = new T.CylinderGeometry(0.08, 0.08, 1.5, 20, 1, true);
        pon(g, rc, mc, 0.35, 2.75, 0.1, 0.15, 0, -0.35);
        pon(g, rc, mc, 1.45, 0.09, 0.75, Math.PI / 2, 0, 0.7);
        pon(g, rc, mc, 1.65, 0.09, 0.7, Math.PI / 2, 0, 0.9);
      } else if (o.espuma) {
        pon(g, disco(0.95, 0.12, 0.02), mat('#ffd5dd', { roughness: 0.5, bumpMap: grano(), bumpScale: 6 }), 0, 2.52);
        fresa(g, 0.98, 2.98, 0.35, 1.15, -0.35);
        fresa(g, 1.55, 0.3, 0.75, 1, 1.3);
        fresa(g, -1.45, 0.3, 0.9, 0.9, -1.2);
      } else {
        const hi = mat('#fff4f6', { transparent: true, opacity: 0.55, roughness: 0.08, clearcoat: 1 });
        for (let i = 0; i < 5; i++)
          pon(
            g,
            new T.BoxGeometry(0.46, 0.46, 0.46, 2, 2, 2),
            hi,
            Math.cos(i * 1.4) * 0.5,
            2.48 + R(-0.06, 0.1),
            Math.sin(i * 1.4) * 0.5,
            R(-0.5, 0.5),
            R(0, 3),
            R(-0.5, 0.5),
          );
        const [a, b] = RODAJA.limon(0.46);
        pon(g, a, b, 0.98, 2.98, 0.4, Math.PI / 2, 0.1, 0.35);
        gajo(g, 1.6, 0.02, 0.65, 0.5, 1.1);
        if (o.adorno === 'jamaica')
          muchos(g, hojaGeo(0.5, 0.35, 0.12), mat('#7d0a28', { side: T.DoubleSide, roughness: 0.5 }), 11, (d, i) => {
            d.position.set(-1.45 + R(-0.25, 0.25), 0.1 + R(0, 0.15), 0.7 + R(-0.25, 0.3));
            d.rotation.set(R(-0.8, 0.5), i * 0.9, R(-0.4, 0.4));
          });
      }
      muchos(g, hojaGeo(0.55, 0.32, 0.1), verde('#45a035'), 6, (d, i) => {
        d.position.set(-0.25 + Math.cos(i) * 0.16, 2.75 + i * 0.04, -0.1 + Math.sin(i) * 0.16);
        d.rotation.set(-0.6, i * 1.1, 0);
      });
      const pp = lienzo(64, 64, (c) => {
        c.fillStyle = '#fff';
        c.fillRect(0, 0, 64, 64);
        c.fillStyle = '#e4156f';
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(32, 0);
        c.lineTo(64, 32);
        c.lineTo(64, 64);
        c.lineTo(0, 0);
        c.fill();
        c.beginPath();
        c.moveTo(0, 32);
        c.lineTo(32, 64);
        c.lineTo(0, 64);
        c.fill();
      });
      pp.repeat.set(1, 12);
      pon(
        g,
        new T.CylinderGeometry(0.075, 0.075, 3.3, 20),
        mat('#fff', { map: pp, roughness: 0.5 }),
        -0.42,
        2.35,
        -0.32,
        -0.12,
        0,
        0.22,
      );
      g.scale.setScalar(0.9);
    },
  };

  // ---------- Cámara, luces y dibujo ----------
  // Un solo motor 3D dibuja todas las vistas y copia cada imagen a su lienzo.
  let motor, escena, camara, sombra;
  const guardados = new Map();
  let mant;
  function iniciar() {
    motor = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    motor.setPixelRatio(1);
    motor.setClearColor(0, 0);
    motor.shadowMap.enabled = true;
    motor.shadowMap.type = T.PCFSoftShadowMap;
    motor.toneMapping = T.ACESFilmicToneMapping;
    motor.toneMappingExposure = 0.86;
    escena = new T.Scene();
    camara = new T.PerspectiveCamera(28, 1, 0.1, 60);
    // Estudio fotográfico: paneles de luz que se reflejan en la comida
    const est = new T.Scene();
    est.add(new T.Mesh(new T.SphereGeometry(20, 24, 16), new T.MeshBasicMaterial({ color: '#5f5450', side: T.BackSide })));
    for (const [x, y, z, w, h, k] of [
      [-7, 7, 4, 6, 6, 7],
      [8, 5, -3, 3, 8, 4],
      [0, 11, -5, 9, 4, 3],
      [2, 3, 11, 8, 2, 1],
    ]) {
      const p = new T.Mesh(
        new T.PlaneGeometry(w, h),
        new T.MeshBasicMaterial({ color: new T.Color(k, k * 0.97, k * 0.92), side: T.DoubleSide }),
      );
      p.position.set(x, y, z);
      p.lookAt(0, 0, 0);
      est.add(p);
    }
    const pm = new T.PMREMGenerator(motor);
    escena.environment = pm.fromScene(est, 0.03).texture;
    const sol = new T.DirectionalLight('#fff0dc', 3.1);
    sol.position.set(-4.5, 8, 3.5);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    Object.assign(sol.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 });
    sol.shadow.bias = -0.0004;
    sol.shadow.normalBias = 0.02;
    sol.shadow.radius = 5;
    escena.add(sol);
    const contra = new T.DirectionalLight('#ffd0e0', 0.8);
    contra.position.set(5, 4, -6);
    escena.add(contra);
    sombra = new T.Mesh(new T.PlaneGeometry(30, 30), new T.ShadowMaterial({ opacity: 0.34, color: '#2a0418' }));
    sombra.rotation.x = -Math.PI / 2;
    sombra.receiveShadow = true;
    escena.add(sombra);
  }
  function platillo(m) {
    const k = JSON.stringify(m);
    if (guardados.has(k)) return guardados.get(k);
    let s = 7;
    for (const c of k) s = (s * 31 + c.charCodeAt(0)) | 0;
    azar = semilla(s);
    const g = new T.Group();
    (MODELOS[m[0]] || MODELOS.tazon)(g, m[1] || {});
    guardados.set(k, g);
    if (guardados.size > 45) {
      const [k0, g0] = guardados.entries().next().value;
      guardados.delete(k0);
      g0.traverse((o) => o.geometry?.dispose());
    }
    return g;
  }
  const VISTA = { vaso: [1.42, 1.1], tazon: [0.55, 1], hamburguesa: [0.8, 1.0], hotcakes: [0.75, 1.0], pizza: [0.1, 1.12] };
  function dibuja(lz, m, { giro = 0, alto = 0.62, zoom = 1, conMantel = false } = {}) {
    const w = lz.width,
      h = lz.height;
    if (!w || !h) return;
    const g = platillo(m);
    g.rotation.y = giro;
    escena.add(g);
    if (conMantel) {
      mant ||= mantel();
      mant.rotation.y = giro;
      escena.add(mant);
    }
    sombra.position.y = conMantel ? -0.075 : -0.002;
    const [cy, k] = VISTA[m[0]] || [0.35, 1];
    camara.aspect = w / h;
    const ancho = Math.min(1, w / h),
      d = ((conMantel ? 12.8 : 9.9) * k) / Math.pow(ancho, 0.95) / zoom;
    camara.position.set(0, cy + Math.sin(alto) * d, Math.cos(alto) * d);
    camara.lookAt(0, cy, 0);
    camara.updateProjectionMatrix();
    const a = motor.domElement;
    if (a.width !== w || a.height !== h) motor.setSize(w, h, false);
    motor.render(escena, camara);
    escena.remove(g);
    if (conMantel) escena.remove(mant);
    const c = lz.getContext('2d');
    c.clearRect(0, 0, w, h);
    c.drawImage(a, 0, 0);
  }

  return { iniciar, dibuja };
})();
