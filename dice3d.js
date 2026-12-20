// Echte 3D-Würfel mit runden Kanten (WebGL, ohne Bibliotheken).
// Ein gemeinsamer WebGL-Kontext zeichnet jeden Würfel und kopiert das Bild in dessen eigenes <canvas>.
// Koordinaten wie in CSS: x rechts, y unten, z zum Betrachter. Würfel reicht von -1 bis 1.
(function (root) {
  'use strict';

  const R = 0.34;      // Rundung der Kanten (Anteil der halben Kantenlänge)
  const D = 10;        // Kameraabstand (entspricht CSS-Perspektive 5 × Kantenlänge)
  const FACTOR = 2.2;  // Canvas-Größe relativ zur Kantenlänge (Platz für Drehung)
  const GL_SIZE = 512; // Arbeitsfläche des gemeinsamen WebGL-Kontexts in Pixeln
  const TILE = 256;    // Texturkachel je Seite (Auflösung der Augen)

  // Augen (Koordinaten 0–100)
  const PIPS = {
    1: [[50, 50]],
    2: [[27, 27], [73, 73]],
    3: [[26, 26], [50, 50], [74, 74]],
    4: [[27, 27], [73, 27], [27, 73], [73, 73]],
    5: [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]],
    6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
  };
  // Seiten: [Normale, u-Richtung, v-Richtung] – 1 vorn, 2 rechts, 3 oben, 4 unten, 5 links, 6 hinten
  const SIDES = {
    1: [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
    2: [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
    3: [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
    4: [[0, 1, 0], [1, 0, 0], [0, 0, -1]],
    5: [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
    6: [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
  };

  let gl, glCanvas, prog, count = 0, U = {};
  const textures = new Map();

  const VS = `
    attribute vec3 aPos; attribute vec3 aNor; attribute vec2 aUV;
    uniform mat3 uRot; uniform float uA; uniform float uD;
    varying vec3 vN; varying vec2 vUV;
    void main() {
      vec3 p = uRot * aPos;
      vN = uRot * aNor; vUV = aUV;
      float w = uD - p.z;
      gl_Position = vec4(p.x * uA * uD, -p.y * uA * uD, (w - uD) * 0.5, w);
    }`;
  const FS = `
    precision mediump float;
    uniform sampler2D uTex;
    varying vec3 vN; varying vec2 vUV;
    void main() {
      vec3 n = normalize(vN);
      vec3 L = normalize(vec3(-0.45, -0.8, 0.95));
      vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
      float dif = max(dot(n, L), 0.0);
      float spec = pow(max(dot(n, H), 0.0), 40.0);
      vec3 t = texture2D(uTex, vUV).rgb;
      gl_FragColor = vec4(t * (0.56 + 0.5 * dif) + vec3(0.2 * spec), 1.0);
    }`;

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }

  // Gitter je Seite; Punkte im Randbereich werden auf die Rundung geschoben (abgerundeter Würfel)
  function buildMesh() {
    const K = 6;
    const side = [];
    for (let k = K; k >= 0; k--) side.push(-((1 - R) + R * Math.tan(k / K * Math.PI / 4)));
    const S = [...side, ...side.slice().reverse().map(v => -v)];
    const pos = [], nor = [], uv = [];
    const lim = 1 - R;
    const vert = (n, a, b) => {
      const [N, Uv, Vv] = SIDES[n];
      const v = [0, 1, 2].map(i => N[i] + a * Uv[i] + b * Vv[i]);
      const p = v.map(x => Math.max(-lim, Math.min(lim, x)));
      let d = v.map((x, i) => x - p[i]);
      const len = Math.hypot(...d) || 1;
      d = d.map(x => x / len);
      pos.push(...p.map((x, i) => x + d[i] * R));
      nor.push(...d);
      uv.push((n - 1 + (a + 1) / 2) / 8, (b + 1) / 2);
    };
    for (let n = 1; n <= 6; n++) {
      for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < S.length - 1; j++) {
        const a0 = S[i], a1 = S[i + 1], b0 = S[j], b1 = S[j + 1];
        vert(n, a0, b0); vert(n, a1, b0); vert(n, a1, b1);
        vert(n, a0, b0); vert(n, a1, b1); vert(n, a0, b1);
      }
    }
    count = pos.length / 3;
    const attr = (name, data, size) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    };
    attr('aPos', pos, 3);
    attr('aNor', nor, 3);
    attr('aUV', uv, 2);
  }

  function init() {
    if (gl !== undefined) return !!gl;
    try {
      glCanvas = document.createElement('canvas');
      glCanvas.width = glCanvas.height = GL_SIZE;
      gl = glCanvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true }) || null;
      if (!gl) return false;
      prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
      gl.useProgram(prog);
      for (const u of ['uRot', 'uA', 'uD', 'uTex']) U[u] = gl.getUniformLocation(prog, u);
      buildMesh();
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.clearColor(0, 0, 0, 0);
      return true;
    } catch (e) {
      gl = null;
      return false;
    }
  }

  // Textur: alle sechs Seiten nebeneinander (8 Kacheln = 1024 px, Zweierpotenz für Mipmaps)
  function texture(base, pip) {
    const key = base + '|' + pip;
    if (textures.has(key)) return textures.get(key);
    const c = document.createElement('canvas');
    c.width = TILE * 8; c.height = TILE;
    const x = c.getContext('2d');
    x.fillStyle = base;
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = pip;
    for (let n = 1; n <= 6; n++) {
      for (const [px, py] of PIPS[n]) {
        x.beginPath();
        x.arc((n - 1) * TILE + px / 100 * TILE, py / 100 * TILE, TILE * .095, 0, Math.PI * 2);
        x.fill();
      }
    }
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    textures.set(key, t);
    return t;
  }

  // Drehmatrix wie CSS: rotate(z) rotateX(tx) rotateY(ty) rotateX(rx) rotateY(ry)
  function rotation(z, tx, ty, rx, ry) {
    const r = a => a * Math.PI / 180;
    const RZ = a => { const c = Math.cos(r(a)), s = Math.sin(r(a)); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
    const RX = a => { const c = Math.cos(r(a)), s = Math.sin(r(a)); return [1, 0, 0, 0, c, -s, 0, s, c]; };
    const RY = a => { const c = Math.cos(r(a)), s = Math.sin(r(a)); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
    const mul = (A, B) => {
      const o = [];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        o.push(A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]);
      }
      return o;
    };
    return [RZ(z), RX(tx), RY(ty), RX(rx), RY(ry)].reduce(mul);
  }

  // Canvas für einen Würfel vorbereiten (s = Kantenlänge in CSS-Pixeln)
  function setup(canvas, s) {
    const C = s * FACTOR;
    const dpr = Math.min(window.devicePixelRatio || 1, GL_SIZE / C);
    canvas.width = canvas.height = Math.round(C * dpr);
    canvas.style.width = canvas.style.height = C + 'px';
    canvas.style.left = canvas.style.top = -(C - s) / 2 + 'px';
  }

  function draw(canvas, rot, base, pip) {
    if (!init()) return;
    const w = canvas.width, h = canvas.height;
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // Zeilen-Matrix -> Spalten-Matrix für WebGL
    gl.uniformMatrix3fv(U.uRot, false, new Float32Array([rot[0], rot[3], rot[6], rot[1], rot[4], rot[7], rot[2], rot[5], rot[8]]));
    gl.uniform1f(U.uA, 1 / FACTOR);
    gl.uniform1f(U.uD, D);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture(base, pip));
    gl.uniform1i(U.uTex, 0);
    gl.drawArrays(gl.TRIANGLES, 0, count);
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(glCanvas, 0, GL_SIZE - h, w, h, 0, 0, w, h);
  }

  root.Dice3D = { supported: init, setup, draw, rotation };
})(window);
