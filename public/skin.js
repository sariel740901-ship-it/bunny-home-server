/* bunny 家的两套主题: 暖纸 (paper, 默认) / 银环蝶影 (silver)
   每页 <head> 里同步引入: 先把主题定下来再画页面, 不会先闪一下暖色。
   银环蝶影的背景 = 一块慢慢流动的黑丝绸 (WebGL, 画在很小的画布上再放大, 每秒十来帧,
   滑动时和切到后台时停下) + 几颗四角星 + 偶尔飞过的白蝴蝶 (纯 CSS 动画, 不占主线程)。
   切换: 聊天页 → 装扮小家 → 主题; 或者在网址后面加 ?theme=silver / ?theme=paper */
(function () {
  'use strict';
  var KEY = 'bunny_theme', root = document.documentElement;
  var FONTS = 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&family=Noto+Sans+Symbols+2&display=swap';
  var RM = false; try { RM = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  function read() {
    try {
      var q = /[?&]theme=(silver|paper)\b/.exec(location.search);
      if (q) localStorage.setItem(KEY, q[1]);
      return localStorage.getItem(KEY) === 'silver' ? 'silver' : 'paper';
    } catch (e) { return 'paper'; }
  }

  function metas(t) {
    var ms = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < ms.length; i++) {
      var m = ms[i];
      if (!m.hasAttribute('data-c')) m.setAttribute('data-c', m.getAttribute('content') || '');
      m.setAttribute('content', t === 'silver' ? '#000000' : m.getAttribute('data-c'));
    }
  }

  function fonts() {
    if (document.getElementById('svFonts')) return;
    var l = document.createElement('link'); l.id = 'svFonts'; l.rel = 'stylesheet'; l.href = FONTS;
    (document.head || root).appendChild(l);
  }

  var cur = 'paper';
  function apply(t) {
    cur = t === 'silver' ? 'silver' : 'paper';
    root.setAttribute('data-theme', cur);
    metas(cur);
    if (cur === 'silver') fonts();
  }
  apply(read());

  /* ───────── 丝绸着色器 (照银环蝶影那张页面的, 去掉了 three.js) ───────── */
  var VS = 'attribute vec2 p;varying vec2 vUv;void main(){vUv=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
  var FS = [
    'precision highp float;',
    'uniform float t,pulse,gain;uniform vec2 res;varying vec2 vUv;',
    'float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
    'float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);',
    ' return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}',
    'float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n(p);p=p*2.02+vec2(1.7,9.2);a*=.5;}return v;}',
    'float Hf(vec2 p,float T){',
    ' vec2 q=vec2(fbm(p*1.1+vec2(0.,T)),fbm(p*1.1+vec2(5.2,1.3)-T));',
    ' float g=fbm(p*.8+q*1.9+vec2(T*.8,-T*.5));',
    ' return g*.7+.08*sin(g*11.+q.y*4.+T*2.);}',
    'void main(){',
    ' float asp=res.x/res.y;',
    ' vec2 p=(vUv-.5)*vec2(asp,1.)*1.3;',
    ' float T=t*.035,e=.012;',
    ' float H=Hf(p,T),Hx=Hf(p+vec2(e,0.),T),Hy=Hf(p+vec2(0.,e),T);',
    ' vec3 nr=normalize(vec3(-(Hx-H)/e*.6,-(Hy-H)/e*.6,1.));',
    ' vec3 L=normalize(vec3(-.45,.55,.7));',
    ' float dif=max(dot(nr,L),0.);',
    ' float sp=pow(max(dot(reflect(-L,nr),vec3(0.,0.,1.)),0.),14.);',
    ' float sp2=pow(max(dot(reflect(-normalize(vec3(.6,-.3,.75)),nr),vec3(0.,0.,1.)),0.),36.);',
    ' vec3 col=vec3(.022)+vec3(.09)*dif*dif+vec3(.36)*sp+vec3(.13)*sp2;',
    ' vec2 c=(vUv-.5)*vec2(asp,1.);',
    ' float d=length(c);',
    ' float age=t-pulse;',
    ' if(age>0.&&age<5.){float w=d-age*.32;col+=vec3(.09)*exp(-w*w*260.)*exp(-age*.9);}',
    ' col*=smoothstep(1.15,.15,length(c*vec2(1.,.85)));',
    ' col*=vec3(.96,.98,1.03)*gain;',
    ' gl_FragColor=vec4(col,1.);}'
  ].join('\n');

  function Silk(cv, scale, gain) {
    var gl = null;
    try { gl = cv.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' }); } catch (e) {}
    if (!gl) return null;
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; }
    var v = sh(gl.VERTEX_SHADER, VS), f = sh(gl.FRAGMENT_SHADER, FS);
    if (!v || !f) return null;
    var pr = gl.createProgram(); gl.attachShader(pr, v); gl.attachShader(pr, f); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    gl.useProgram(pr);
    var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    var uT = gl.getUniformLocation(pr, 't'), uP = gl.getUniformLocation(pr, 'pulse'),
        uG = gl.getUniformLocation(pr, 'gain'), uR = gl.getUniformLocation(pr, 'res');
    var me = {
      pulse: -100,
      resize: function () {
        var w = Math.max(32, Math.round(innerWidth * scale)), h = Math.max(32, Math.round(innerHeight * scale));
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
        gl.viewport(0, 0, w, h); gl.uniform2f(uR, w, h);
      },
      draw: function (t) { gl.uniform1f(uT, t); gl.uniform1f(uP, me.pulse); gl.uniform1f(uG, gain); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    };
    me.resize();
    return me;
  }

  /* ───────── 白蝴蝶的翅膀 (一张 SVG, 左右镜像) ───────── */
  function wingSvg(flip) {
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">' + (flip ? '<g transform="translate(256 0) scale(-1 1)">' : '<g>') + '<defs><linearGradient id="g" x2="1">' +
    '<stop offset="0" stop-color="#fff" stop-opacity=".96"/><stop offset=".7" stop-color="#ECF0F6" stop-opacity=".9"/>' +
    '<stop offset="1" stop-color="#C8CED8" stop-opacity=".85"/></linearGradient></defs>' +
    '<g fill="url(#g)" stroke="#fff" stroke-width="2">' +
    '<path d="M4 132C70 132 168 150 176 196C182 236 120 250 76 236C40 222 16 182 4 150Z"/>' +
    '<path d="M4 120C40 40 150 -6 236 18C250 60 210 112 150 132C90 146 40 140 4 136Z"/></g>' +
    '<g fill="none" stroke="#5A606C" stroke-opacity=".45" stroke-width="1.6">' +
    '<path d="M6 128Q103 65 230 22"/><path d="M6 128Q90 84 200 60"/><path d="M6 128Q76 104 170 100"/>' +
    '<path d="M6 128Q58 118 130 128"/><path d="M6 128Q72 142 160 176"/><path d="M6 128Q63 164 140 220"/></g>' +
    '<g fill="#464C58" fill-opacity=".55"><circle cx="150" cy="30" r="3"/><circle cx="165" cy="44" r="5"/>' +
    '<circle cx="180" cy="58" r="3"/><circle cx="195" cy="72" r="5"/><circle cx="150" cy="196" r="7"/></g></g></svg>');
  }
  var WING = wingSvg(false), WING_L = wingSvg(true);

  function fly(cls) {
    return '<div class="sv-fly ' + cls + '"><div class="sv-bf">' +
      '<i class="sv-w l" style="background-image:url(\'' + WING_L + '\')"></i>' +
      '<i class="sv-w r" style="background-image:url(\'' + WING + '\')"></i><b></b></div></div>';
  }

  /* ───────── 背景层: 丝绸 + 星尘 + 四角星 + 蝴蝶 ───────── */
  var sky = null, silk = null, timer = 0, busyUntil = 0, t0 = 0, tOff = 0;

  function dust(cv) {
    var d = Math.min(2, devicePixelRatio || 1), w = innerWidth, h = innerHeight;
    cv.width = w * d; cv.height = h * d;
    var g = cv.getContext('2d'); g.scale(d, d);
    var s = 7;
    function r() { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }
    var n = Math.round(w * h / 2600);
    for (var i = 0; i < n; i++) {
      var x = r() * w, y = r() * h, z = r();
      g.globalAlpha = .12 + z * z * .55;
      g.fillStyle = '#EEF2F8';
      g.beginPath(); g.arc(x, y, .35 + z * .85, 0, 6.2832); g.fill();
    }
  }

  function stars() {
    var out = '', s = 11;
    function r() { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }
    for (var i = 0; i < 16; i++) {
      var size = 7 + Math.round(r() * r() * 16);
      out += '<i class="sv-star" style="left:' + (r() * 100).toFixed(1) + '%;top:' + (r() * 100).toFixed(1) + '%;' +
        '--s:' + size + 'px;--o:' + (.45 + r() * .5).toFixed(2) + ';animation-duration:' + (4 + r() * 6).toFixed(1) + 's;' +
        'animation-delay:-' + (r() * 10).toFixed(1) + 's"></i>';
    }
    return out;
  }

  function tick() {
    timer = 0;
    if (!silk || !sky) return;
    var now = performance.now();
    if (!document.hidden && now >= busyUntil) silk.draw(tOff + (now - t0) / 1000);
    if (!RM) timer = setTimeout(tick, 90);
  }
  function onScroll() { busyUntil = performance.now() + 450; }
  function onVis() { if (!document.hidden && !timer && silk && !RM) tick(); }
  var rzT = 0;
  function onResize() {
    clearTimeout(rzT);
    rzT = setTimeout(function () {
      if (!sky) return;
      if (silk) { silk.resize(); silk.draw(tOff + (performance.now() - t0) / 1000); }
      dust(sky.querySelector('.sv-dust'));
    }, 200);
  }

  function buildSky() {
    if (sky || cur !== 'silver' || root.hasAttribute('data-nosky') || !document.body) return;
    sky = document.createElement('div');
    sky.id = 'silverSky'; sky.setAttribute('aria-hidden', 'true');
    sky.innerHTML = '<canvas class="sv-silk"></canvas><canvas class="sv-dust"></canvas>' + stars() +
      (RM ? '' : fly('f1') + fly('f2'));
    document.body.insertBefore(sky, document.body.firstChild);
    dust(sky.querySelector('.sv-dust'));
    silk = Silk(sky.querySelector('.sv-silk'), .3, .78);
    if (!silk) sky.classList.add('nogl');
    t0 = performance.now(); tOff = 30 + Math.random() * 300;
    if (silk) { silk.draw(tOff); if (!RM) timer = setTimeout(tick, 90); }
    addEventListener('scroll', onScroll, { capture: true, passive: true });
    addEventListener('touchmove', onScroll, { capture: true, passive: true });
    addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVis);
  }

  function dropSky() {
    if (!sky) return;
    clearTimeout(timer); timer = 0;
    removeEventListener('scroll', onScroll, { capture: true });
    removeEventListener('touchmove', onScroll, { capture: true });
    removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', onVis);
    var c = sky.querySelector('.sv-silk'), gl = c && c.getContext('webgl');
    var ext = gl && gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext();
    sky.remove(); sky = null; silk = null;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', buildSky);
  else buildSky();

  /* ───────── 银环蝶影的开屏: 黑丝绸上一圈碎边的银色光环、中间一颗晶体、白蝴蝶飞过 ───────── */
  function silverSplash(sp, onEnd) {
    var cv = sp.querySelector('canvas'), x = cv.getContext('2d');
    var d = Math.min(2, devicePixelRatio || 1), w = innerWidth, h = innerHeight;
    cv.width = w * d; cv.height = h * d; x.setTransform(d, 0, 0, d, 0, 0);
    var bg = document.createElement('canvas'); bg.className = 'sv-splash-silk';
    sp.insertBefore(bg, cv);
    var sk = Silk(bg, .42, 1);
    var z = document.createElement('div'); z.className = 'sv-zodiac';
    var zs = ''; for (var k = 0; k < 4; k++) for (var c = 0x2648; c <= 0x2653; c++) zs += String.fromCharCode(c) + '︎   ';
    z.innerHTML = '<span>' + zs + '</span>'; sp.appendChild(z);
    [].forEach.call(sp.querySelectorAll('.splash-en span'), function (s, i) { s.style.transitionDelay = (.15 + i * .09) + 's'; });

    var TAU = Math.PI * 2, seed = 1214;
    function R() { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
    function ease(t) { return t < 0 ? 0 : t > 1 ? 1 : 1 - Math.pow(1 - t, 3); }
    function sprite(sz, stops) {
      var e = document.createElement('canvas'); e.width = e.height = sz;
      var g = e.getContext('2d'), r = g.createRadialGradient(sz / 2, sz / 2, 0, sz / 2, sz / 2, sz / 2);
      stops.forEach(function (s) { r.addColorStop(s[0], s[1]); }); g.fillStyle = r; g.fillRect(0, 0, sz, sz); return e;
    }
    var DOT = sprite(32, [[0, 'rgba(255,255,255,1)'], [.18, 'rgba(238,243,250,.9)'], [.45, 'rgba(220,228,240,.22)'], [1, 'rgba(220,228,240,0)']]);
    var GLOW = sprite(256, [[0, 'rgba(240,245,255,.55)'], [.25, 'rgba(210,220,236,.18)'], [1, 'rgba(0,0,0,0)']]);
    var STAR = (function () {
      var e = document.createElement('canvas'); e.width = e.height = 64; var g = e.getContext('2d');
      g.translate(32, 32); g.globalCompositeOperation = 'lighter';
      for (var a = 0; a < 2; a++) {
        g.save(); g.rotate(a * Math.PI / 2);
        var lg = g.createLinearGradient(0, -32, 0, 32);
        lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(.5, 'rgba(255,255,255,1)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = lg; g.beginPath(); g.moveTo(0, -32); g.lineTo(2, 0); g.lineTo(0, 32); g.lineTo(-2, 0); g.closePath(); g.fill(); g.restore();
      }
      g.drawImage(DOT, -9, -9, 18, 18); return e;
    })();
    var WIMG = new Image(); WIMG.src = WING;

    var cx = w / 2, cy = h * .42, RR = Math.min(w, h) * .3;
    var ph = [R() * TAU, R() * TAU];
    var P = [];
    for (var i = 0; i < 1500; i++) {
      var kd = i < 650 ? 0 : i < 1150 ? 1 : 2; // 0 光环本体 · 1 碎边往外飘的光尘 · 2 里圈
      P.push({ a: R() * TAU, kd: kd, rad: kd === 2 ? .58 + (R() - .5) * .05 : (R() - .5) * .05, sd: R(),
        sz: kd === 1 ? .6 + R() * 1.1 : .8 + R() * 1.6, sx: (R() - .5) * 2.6, sy: (R() - .5) * 3.2, dl: R() * .5 });
    }
    var ST = []; for (i = 0; i < 46; i++) ST.push({ x: R() * w, y: R() * h, s: 6 + R() * R() * 22, tw: .6 + R() * 1.6, ph: R() * TAU });
    var FL = []; for (i = 0; i < 3; i++) FL.push({ x0: R(), y0: .2 + R() * .65, w1: .25 + R() * .25, w2: .3 + R() * .3, p1: R() * TAU, p2: R() * TAU, s: 16 + R() * 12, fr: 9 + R() * 4 });
    // 晶体: 一个立方体套一个八面体, 只画棱
    var CV = [], CE = [];
    [-1, 1].forEach(function (a) { [-1, 1].forEach(function (b) { [-1, 1].forEach(function (c) { CV.push([a, b, c]); }); }); });
    for (i = 0; i < 8; i++) for (var j = i + 1; j < 8; j++) { var df = 0; for (k = 0; k < 3; k++) if (CV[i][k] !== CV[j][k]) df++; if (df === 1) CE.push([i, j]); }
    var OV = [[1.5, 0, 0], [-1.5, 0, 0], [0, 1.5, 0], [0, -1.5, 0], [0, 0, 1.5], [0, 0, -1.5]], OE = [];
    for (i = 0; i < 6; i++) for (j = i + 1; j < 6; j++) if (Math.floor(i / 2) !== Math.floor(j / 2)) OE.push([i, j]);
    var tilt = .32, ct = Math.cos(tilt), st = Math.sin(tilt);

    var start = null, raf = 0, over = false, pulsed = false;
    function end() {
      if (over) return; over = true; cancelAnimationFrame(raf);
      sp.classList.add('gone');
      setTimeout(function () {
        var gl = bg.getContext('webgl'), ex = gl && gl.getExtension('WEBGL_lose_context'); if (ex) ex.loseContext();
        sp.remove(); if (onEnd) onEnd();
      }, 800);
    }
    function proj(X, Y, Z) { var y = Y * ct - Z * st, z = Y * st + Z * ct, k = 3.2 / (3.2 + z); return [cx + X * RR * k, cy + y * RR * k, k]; }
    function frame(now) {
      if (start === null) start = now;
      var T = (now - start) / 1000;
      if (sk) { if (T > 1.7 && !pulsed) { sk.pulse = 40 + T; pulsed = true; } sk.draw(40 + T); }
      x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h); x.globalCompositeOperation = 'lighter';
      var age = T - 1.7, kick = age > 0 ? Math.exp(-age * 2.2) : 0, flash = age > 0 ? Math.exp(-age * 3) : 0;
      var fadeIn = Math.min(1, T * 1.6);
      // 四角星
      for (var i = 0; i < ST.length; i++) {
        var s = ST[i], tw = .5 + .5 * Math.sin(T * s.tw * 2 + s.ph);
        x.globalAlpha = fadeIn * tw * .85; var q = s.s * (.6 + .4 * tw);
        x.drawImage(STAR, s.x - q / 2, s.y - q / 2, q, q);
      }
      // 光环
      for (i = 0; i < P.length; i++) {
        var p = P[i], g = RM ? 1 : ease((T - .05 - p.dl) / 1.4);
        var spd = p.kd === 0 ? .025 : p.kd === 2 ? -.04 : .012, a = p.a + T * spd * 4, r = 1 + p.rad, zz = 0, al = 1;
        if (p.kd !== 2) r += .044 * Math.sin(3 * p.a + ph[0]) + .025 * Math.sin(7 * p.a + ph[1]) + .019 * Math.sin(5 * p.a + T * .35) + .008 * Math.sin(17 * p.a - T * .6);
        if (p.kd === 1) {
          var life = (T * (.12 + .18 * p.sd) + p.sd * 7.3) % 1;
          r += life * (.14 + .5 * p.sd * p.sd); zz = ((p.sd * 13.7) % 1 - .5) * .5 * life; a += life * .15 * ((p.sd * 5.1) % 1 - .5);
          al = (1 - life) * Math.min(1, life / .08);
        }
        if (p.kd !== 2) r += .22 * kick * (.4 + p.sd); else r *= 1 + .06 * kick;
        al *= 1 + 2.2 * flash;
        var X = Math.cos(a) * r, Y = Math.sin(a) * r, Z = zz;
        X = p.sx + (X - p.sx) * g; Y = p.sy + (Y - p.sy) * g;
        var pp = proj(X, Y, Z), tw2 = .55 + .45 * Math.sin(T * (.8 + p.sd * 3) * 2 + p.sd * 50);
        var q2 = p.sz * pp[2] * (1.8 + (1 - g) * 1.4) * 2;
        x.globalAlpha = Math.min(1, al * tw2 * fadeIn * (p.kd === 2 ? .55 : .95));
        x.drawImage(DOT, pp[0] - q2, pp[1] - q2, q2 * 2, q2 * 2);
      }
      // 晶体 + 中心的光
      var cg = ease((T - .6) / 1.2);
      if (cg > 0) {
        x.globalAlpha = cg * (.55 + .5 * flash); var gq = RR * (1.1 + .3 * flash);
        x.drawImage(GLOW, cx - gq, cy - gq, gq * 2, gq * 2);
        var ry = T * .7, rx = T * .45, cs = .19 * cg;
        var rot = function (v) {
          var X1 = v[0] * Math.cos(ry) + v[2] * Math.sin(ry), Z1 = -v[0] * Math.sin(ry) + v[2] * Math.cos(ry);
          var Y1 = v[1] * Math.cos(rx) - Z1 * Math.sin(rx), Z2 = v[1] * Math.sin(rx) + Z1 * Math.cos(rx);
          return proj(X1 * cs, Y1 * cs, Z2 * cs);
        };
        x.lineWidth = 1; x.strokeStyle = 'rgba(240,245,252,.85)'; x.globalAlpha = cg;
        x.beginPath(); CE.forEach(function (e) { var A = rot(CV[e[0]]), B = rot(CV[e[1]]); x.moveTo(A[0], A[1]); x.lineTo(B[0], B[1]); }); x.stroke();
        x.strokeStyle = 'rgba(220,228,240,.45)';
        x.beginPath(); OE.forEach(function (e) { var A = rot(OV[e[0]]), B = rot(OV[e[1]]); x.moveTo(A[0], A[1]); x.lineTo(B[0], B[1]); }); x.stroke();
      }
      // 白蝴蝶
      if (WIMG.complete && WIMG.naturalWidth) {
        x.globalCompositeOperation = 'source-over';
        for (i = 0; i < FL.length; i++) {
          var f = FL[i], fa = ease((T - .4 - i * .25) / .8);
          if (fa <= 0) continue;
          var fx = w * (((f.x0 + T * .06 * (i % 2 ? -1 : 1)) % 1 + 1) % 1) + Math.sin(T * f.w1 * 3 + f.p1) * w * .08;
          var fy = h * f.y0 + Math.sin(T * f.w2 * 3 + f.p2) * h * .06;
          var hd = Math.atan2(Math.cos(T * f.w2 * 3 + f.p2) * h * .06 * f.w2 * 3, (i % 2 ? -1 : 1) * w * .06 + Math.cos(T * f.w1 * 3 + f.p1) * w * .08 * f.w1 * 3);
          var flap = Math.abs(Math.cos(T * f.fr + i)) * .85 + .15;
          x.save(); x.globalAlpha = fa * .92; x.translate(fx, fy); x.rotate(hd + Math.PI / 2);
          x.save(); x.scale(flap, 1); x.drawImage(WIMG, 0, -f.s / 2, f.s, f.s); x.restore();
          x.save(); x.scale(-flap, 1); x.drawImage(WIMG, 0, -f.s / 2, f.s, f.s); x.restore();
          x.fillStyle = 'rgba(225,230,238,.95)'; x.fillRect(-.8, -f.s * .28, 1.6, f.s * .5);
          x.restore();
        }
      }
      if (T > 1.8) sp.classList.add('on');
      if (T > (RM ? 2.4 : 4.4)) { end(); return; }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    sp.addEventListener('click', end);
    setTimeout(end, 6500);
  }

  window.bunnyTheme = {
    get: function () { return cur; },
    set: function (t) {
      try { localStorage.setItem(KEY, t === 'silver' ? 'silver' : 'paper'); } catch (e) {}
      apply(t);
      if (cur === 'silver') buildSky(); else dropSky();
      try { dispatchEvent(new CustomEvent('bunnytheme', { detail: cur })); } catch (e) {}
    },
    splash: silverSplash
  };
})();
