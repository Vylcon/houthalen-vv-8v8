import * as THREE from 'three';

/* ================= INSTELLINGEN ================= */
const FIELD = { hw: 22.5, hl: 35, goalHW: 2.5, goalH: 2, goalDepth: 1.6 };
const BALL_R = 0.22;
const HALF_SECONDS = 240;
const G = 18;
const PLAYER_SCALE = 1.35;

const TEAMS = [
  { name: 'Houthalen VV',  shirt: 0x1e8a3c, shorts: 0x186e30, socks: 0x1e8a3c, gkShirt: 0xf5c518, hud: '#5ad46a' },
  { name: 'FC Blauw-Wit',  shirt: 0x2a5fd0, shorts: 0xffffff, socks: 0x2a5fd0, gkShirt: 0xf59e0b, hud: '#5a9bff' },
  { name: 'Scheidsrechter', shirt: 0x141414, shorts: 0x0d0d0d, socks: 0x141414, gkShirt: 0x141414, hud: '#cccccc' },
];

const FORMATION = [
  { x: 0,   z: -33.5, gk: true  },
  { x: -9,  z: -25,   gk: false },
  { x: 0,   z: -27,   gk: false },
  { x: 9,   z: -25,   gk: false },
  { x: -13, z: -12,   gk: false },
  { x: 0,   z: -16,   gk: false },
  { x: 13,  z: -12,   gk: false },
  { x: 0,   z: -5,    gk: false },
];
const NUMBERS = [1, 2, 3, 4, 6, 8, 10, 9];
const SQUAD = ['Elijah', 'Shpend', 'Yunus', 'Bajram', 'Yahya', 'Ilyas', 'Robin', 'Bram', 'Zineddine', 'Hanane', 'Wissal', 'Bartu', 'Solayman', 'Mehdi'];
const KEEPER = 'Robin';
const AWAYNAMES = ['MAXIM', 'ARNE', 'LUIS', 'MATS', 'VICTOR', 'SIMON', 'EMIEL', 'JARNE'];
const _shuf = SQUAD.filter(n => n !== KEEPER);
for (let i = _shuf.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [_shuf[i], _shuf[j]] = [_shuf[j], _shuf[i]]; }
const HOMELINEUP = [KEEPER, ..._shuf.slice(0, 7)];
let CAPTAIN = _shuf[0];
let GK_NAME = KEEPER;
const PLAYERNAMES = [HOMELINEUP, AWAYNAMES];

/* ================= BASIS ================= */
const URL_LOW_Q = new URLSearchParams((typeof location !== 'undefined' && location.search) || '').get('quality') === 'low';
const IS_COARSE = window.matchMedia && matchMedia('(pointer: coarse)').matches;
const IS_LOW = URL_LOW_Q || (IS_COARSE && Math.min(window.innerWidth, window.innerHeight) < 500);
const container = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ antialias: !IS_LOW });
renderer.setPixelRatio(Math.min(devicePixelRatio, IS_LOW ? 1.25 : IS_COARSE ? 1.5 : 2));
renderer.shadowMap.enabled = !IS_LOW;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#04080f');
scene.fog = new THREE.Fog(0x060d18, 78, 350);

let composer = null, bloomPass = null, gradePass = null, smaaPass = null;
let RenderPassC = null, FullScreenQuadC = null, postfxSync = null, postfxResizeFn = null;

/* ---------- broadcast post-fx: SceneDepthPass + bloom + lens (DOF/haze/grade) + SMAA + Output ---------- */
const CopyShaderLens = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tDiffuse, vUv); }',
};
let SceneDepthPass = null;
function makeLensShader(taps) {
  return {
    name: 'BroadcastLensShader',
    defines: { DOF_TAPS: taps },
    uniforms: {
      tDiffuse: { value: null },
      tDepth: { value: null },
      uTexel: { value: new THREE.Vector2(1 / 1920, 1 / 1080) },
      uPixelScale: { value: 1.0 },
      uNear: { value: 0.3 },
      uFar: { value: 1600.0 },
      uTanHalf: { value: new THREE.Vector2(0.4, 0.3) },
      uCamY: { value: 20.0 },
      uCamRowY: { value: new THREE.Vector3(0, 1, 0) },
      uDof: { value: 1.0 },
      uFocusFallback: { value: 37.0 },
      uFarRange: { value: 0.70 },
      uNearRange: { value: 2.40 },
      uFarMax: { value: 1.0 },
      uNearMax: { value: 0.45 },
      uMaxRadius: { value: 3.2 },
      uHaze: { value: 0.45 },
      uHazeStart: { value: 25.0 },
      uHazeDensity: { value: 0.0042 },
      uHazeY: { value: new THREE.Vector2(7.0, 20.0) },
      uHazeColor: { value: new THREE.Vector3(0.062, 0.070, 0.086) },
      uExposure: { value: 1.14 },
      uPivot: { value: 0.16 },
      uContrast: { value: 1.15 },
      uToe: { value: 0.40 },
      uToeRange: { value: 0.14 },
      uHiGain: { value: 0.28 },
      uHiKnee: { value: new THREE.Vector2(0.38, 1.10) },
      uSaturation: { value: 1.10 },
      uShadowTint: { value: new THREE.Vector3(0.935, 0.968, 1.036) },
      uVignette: { value: 0.26 },
      uGrain: { value: 0.006 },
      uGrainSeed: { value: 0.0 },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform sampler2D tDepth;
      uniform vec2 uTexel;
      uniform float uPixelScale;
      uniform float uNear;
      uniform float uFar;
      uniform vec2 uTanHalf;
      uniform float uCamY;
      uniform vec3 uCamRowY;
      uniform float uDof;
      uniform float uFocusFallback;
      uniform float uFarRange;
      uniform float uNearRange;
      uniform float uFarMax;
      uniform float uNearMax;
      uniform float uMaxRadius;
      uniform float uHaze;
      uniform float uHazeStart;
      uniform float uHazeDensity;
      uniform vec2 uHazeY;
      uniform vec3 uHazeColor;
      uniform float uExposure;
      uniform float uPivot;
      uniform float uContrast;
      uniform float uToe;
      uniform float uToeRange;
      uniform float uHiGain;
      uniform vec2 uHiKnee;
      uniform float uSaturation;
      uniform vec3 uShadowTint;
      uniform float uVignette;
      uniform float uGrain;
      uniform float uGrainSeed;
      varying vec2 vUv;
      float luma( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
      float hash12( vec2 p ) {
        vec3 p3 = fract( vec3( p.xyx ) * 0.1031 );
        p3 += dot( p3, p3.yzx + 33.33 );
        return fract( ( p3.x + p3.y ) * p3.z );
      }
      float viewDist( vec2 uv ) {
        float d = texture2D( tDepth, uv ).x;
        float vz = ( uNear * uFar ) / ( ( uFar - uNear ) * d - uFar );
        return -vz;
      }
      float coc( float z, float focus ) {
        float c = ( z - focus ) / max( z, 0.5 );
        float far  = clamp(  c / uFarRange,  0.0, 1.0 ) * uFarMax;
        float near = clamp( -c / uNearRange, 0.0, 1.0 ) * uNearMax;
        return max( far, near ) * uMaxRadius * uPixelScale * uDof;
      }
      void main() {
        float skyZ = uFar * 0.55;
        const float BIG = 1.0e6;
        vec2 c0 = vec2( 0.5, 0.5 );
        float a0 = viewDist( c0 + vec2( -0.035, 0.0 ) );
        float a1 = viewDist( c0 + vec2(  0.035, 0.0 ) );
        float a2 = viewDist( c0 );
        float a3 = viewDist( c0 + vec2( 0.0, -0.045 ) );
        float a4 = viewDist( c0 + vec2( 0.0,  0.045 ) );
        a0 = a0 < skyZ ? a0 : BIG;  a1 = a1 < skyZ ? a1 : BIG;
        a2 = a2 < skyZ ? a2 : BIG;  a3 = a3 < skyZ ? a3 : BIG;
        a4 = a4 < skyZ ? a4 : BIG;
        float lo, hi;
        lo = min( a0, a1 ); hi = max( a0, a1 ); a0 = lo; a1 = hi;
        lo = min( a3, a4 ); hi = max( a3, a4 ); a3 = lo; a4 = hi;
        lo = min( a0, a3 ); hi = max( a0, a3 ); a0 = lo; a3 = hi;
        lo = min( a1, a4 ); hi = max( a1, a4 ); a1 = lo; a4 = hi;
        lo = min( a1, a2 ); hi = max( a1, a2 ); a1 = lo; a2 = hi;
        lo = min( a2, a3 ); hi = max( a2, a3 ); a2 = lo; a3 = hi;
        lo = min( a1, a2 ); hi = max( a1, a2 ); a1 = lo; a2 = hi;
        float focus = ( a2 > BIG * 0.5 ) ? uFocusFallback : clamp( a2, 3.0, 150.0 );
        float zC = viewDist( vUv );
        float rC = coc( zC, focus );
        vec4 texel = texture2D( tDiffuse, vUv );
        vec3 col = max( texel.rgb, vec3( 0.0 ) );
        if ( rC > 0.65 ) {
          float ang = hash12( gl_FragCoord.xy ) * 6.2831853;
          vec2 dir = vec2( cos( ang ), sin( ang ) );
          const float GA = 2.39996323;
          vec2 rot = vec2( cos( GA ), sin( GA ) );
          vec3 sum = col;
          float wsum = 1.0;
          for ( int i = 0; i < DOF_TAPS; i++ ) {
            dir = vec2( dir.x * rot.x - dir.y * rot.y, dir.x * rot.y + dir.y * rot.x );
            float rr = sqrt( ( float( i ) + 0.5 ) / float( DOF_TAPS ) );
            vec2 offPx = dir * rr * rC;
            vec2 uv = clamp( vUv + offPx * uTexel, vec2( 0.0 ), vec2( 1.0 ) );
            float rT = coc( viewDist( uv ), focus );
            float w = clamp( rT - length( offPx ) + 1.0, 0.0, 1.0 );
            sum += max( texture2D( tDiffuse, uv ).rgb, vec3( 0.0 ) ) * w;
            wsum += w;
          }
          col = sum / wsum;
        }
        vec2 ndc = vUv * 2.0 - 1.0;
        vec3 viewP = vec3( ndc.x * uTanHalf.x * zC, ndc.y * uTanHalf.y * zC, -zC );
        float worldY = uCamY + dot( uCamRowY, viewP );
        float hz = 1.0 - exp( -uHazeDensity * max( zC - uHazeStart, 0.0 ) );
        hz *= smoothstep( uHazeY.x, uHazeY.y, worldY );
        hz *= 1.0 - smoothstep( 300.0, 480.0, zC );
        col = mix( col, uHazeColor, clamp( hz * uHaze, 0.0, 1.0 ) );
        col *= uExposure;
        col = pow( col * ( 1.0 / uPivot ), vec3( uContrast ) ) * uPivot;
        float l = luma( col );
        col *= mix( 1.0 - uToe, 1.0, smoothstep( 0.0, uToeRange, l ) );
        l = luma( col );
        col *= 1.0 + uHiGain * smoothstep( uHiKnee.x, uHiKnee.y, l );
        l = luma( col );
        float shadowMask = 1.0 - smoothstep( 0.0, 0.30, l );
        col *= mix( vec3( 1.0 ), uShadowTint, shadowMask );
        l = luma( col );
        col = max( mix( vec3( l ), col, uSaturation ), vec3( 0.0 ) );
        vec2 q = vUv - 0.5;
        float d = length( q ) * 1.41421356;
        col *= 1.0 - uVignette * smoothstep( 0.46, 1.0, d );
        l = luma( col );
        float gw = smoothstep( 0.030, 0.095, l ) * ( 0.25 + 0.75 * min( l * 3.0, 1.0 ) );
        float n = hash12( gl_FragCoord.xy + vec2( uGrainSeed * 31.7, uGrainSeed * 17.3 ) );
        col += ( n - 0.5 ) * uGrain * gw;
        gl_FragColor = vec4( max( col, vec3( 0.0 ) ), texel.a );
      }
    `,
  };
}
Promise.all([
  import('three/addons/postprocessing/EffectComposer.js'),
  import('three/addons/postprocessing/RenderPass.js'),
  import('three/addons/postprocessing/UnrealBloomPass.js'),
  import('three/addons/postprocessing/ShaderPass.js'),
  import('three/addons/postprocessing/SMAAPass.js'),
  import('three/addons/postprocessing/OutputPass.js'),
  import('three/addons/postprocessing/Pass.js'),
]).then(([{ EffectComposer }, { RenderPass: RP }, { UnrealBloomPass }, { ShaderPass }, { SMAAPass }, { OutputPass }, { FullScreenQuad: FSQ }]) => {
  if (URL_LOW_Q) return;
  RenderPassC = RP; FullScreenQuadC = FSQ;
  SceneDepthPass = class extends RP {
    constructor(scene, camera, target) {
      super(scene, camera);
      this.needsSwap = false;
      this.target = target;
      this._copyMat = new THREE.ShaderMaterial({
        name: 'PostFX.blit',
        uniforms: THREE.UniformsUtils.clone(CopyShaderLens.uniforms),
        vertexShader: CopyShaderLens.vertexShader,
        fragmentShader: CopyShaderLens.fragmentShader,
        depthTest: false,
        depthWrite: false,
        blending: THREE.NoBlending,
      });
      this._quad = new FullScreenQuadC(this._copyMat);
    }
    render(renderer, writeBuffer, readBuffer, deltaTime, maskActive) {
      const toScreen = this.renderToScreen;
      this.renderToScreen = false;
      super.render(renderer, writeBuffer, this.target, deltaTime, maskActive);
      this.renderToScreen = toScreen;
      this._copyMat.uniforms.tDiffuse.value = this.target.texture;
      renderer.setRenderTarget(toScreen ? null : readBuffer);
      this._quad.render(renderer);
    }
    setSize(width, height) { this.target.setSize(width, height); }
    dispose() { this._quad.dispose(); this._copyMat.dispose(); }
  };
  const size = renderer.getSize(new THREE.Vector2());
  const pr = renderer.getPixelRatio();
  const pw = Math.max(1, Math.floor(size.x * pr));
  const ph = Math.max(1, Math.floor(size.y * pr));
  const sceneTarget = new THREE.WebGLRenderTarget(pw, ph, {
    type: THREE.HalfFloatType, samples: IS_COARSE ? 2 : 4, stencilBuffer: false,
  });
  sceneTarget.texture.name = 'PostFX.scene';
  sceneTarget.depthTexture = new THREE.DepthTexture(pw, ph, THREE.UnsignedIntType);
  sceneTarget.depthTexture.name = 'PostFX.depth';
  const ldrTarget = new THREE.WebGLRenderTarget(pw, ph, {
    type: THREE.HalfFloatType, stencilBuffer: false,
  });
  ldrTarget.texture.name = 'PostFX.hdr';
  const MOBILE_TIER = IS_COARSE;
  composer = new EffectComposer(renderer, ldrTarget);
  const depthPass = new SceneDepthPass(scene, camera, sceneTarget);
  composer.addPass(depthPass);
  bloomPass = new UnrealBloomPass(new THREE.Vector2(pw, ph), 0.32, 0.88, 0.72);
  bloomPass.highPassUniforms['smoothWidth'].value = 0.25;
  composer.addPass(bloomPass);
  gradePass = new ShaderPass(makeLensShader(MOBILE_TIER ? 6 : 12));
  gradePass.uniforms.tDepth.value = sceneTarget.depthTexture;
  composer.addPass(gradePass);
  if (!MOBILE_TIER) {
    smaaPass = new SMAAPass(pw, ph);
    composer.addPass(smaaPass);
  }
  composer.addPass(new OutputPass());
  composer.setSize(size.x, size.y);
  const gu = gradePass.uniforms;
  function syncCamera() {
    const e = camera.projectionMatrix.elements;
    const tx = e[0] !== 0 ? 1 / Math.abs(e[0]) : 0.5;
    const ty = e[5] !== 0 ? 1 / Math.abs(e[5]) : 0.35;
    gu.uTanHalf.value.set(tx, ty);
    gu.uNear.value = camera.near;
    gu.uFar.value = camera.far;
    const m = camera.matrixWorld.elements;
    gu.uCamRowY.value.set(m[1], m[5], m[9]);
    gu.uCamY.value = m[13];
    const dy = m[9] * -1;
    let fb = 37;
    if (dy < -0.02) fb = THREE.MathUtils.clamp((1.0 - m[13]) / dy, 8, 130);
    gu.uFocusFallback.value = fb;
  }
  postfxSync = () => syncCamera();
  postfxResizeFn = (w, h) => {
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(w, h);
    const dpr = renderer.getPixelRatio();
    const dw = Math.max(1, Math.floor(w * dpr));
    const dh = Math.max(1, Math.floor(h * dpr));
    gu.uTexel.value.set(1 / dw, 1 / dh);
    gu.uPixelScale.value = dh / 1080;
    depthPass.setSize(dw, dh);
    syncCamera();
  };
  postfxResizeFn(size.x, size.y);
}).catch(e => { window.__POSTFX_ERR = String((e && e.stack) || e); console.error('PostFX setup failed:', e); });

const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 1600);
camera.layers.enable(1);
function applySize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  if (composer) composer.setSize(innerWidth, innerHeight);
  if (postfxResizeFn) postfxResizeFn(innerWidth, innerHeight);
}
addEventListener('resize', applySize);
applySize();

/* ---------- lucht: sky-dome + sterren (port van fifacher lighting.js) ---------- */
let starTimeUniforms = null;
{
  const skyMat = new THREE.ShaderMaterial({
    name: 'skyMat',
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    toneMapped: true,
    uniforms: {
      uZenith: { value: new THREE.Color('#02040a') },
      uHorizon: { value: new THREE.Color('#0e1e35') },
      uGlow: { value: new THREE.Color('#5e3b1a') },
      uBelow: { value: new THREE.Color('#020306') },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 uZenith, uHorizon, uGlow, uBelow;
      float hash12(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash12(i), b = hash12(i + vec2(1.0, 0.0));
        float c = hash12(i + vec2(0.0, 1.0)), d = hash12(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(uHorizon, uZenith, pow(clamp(h * 1.15, 0.0, 1.0), 1.45));
        float az = atan(d.z, d.x);
        vec2 cp = vec2(az * 2.4, h * 9.0);
        float cloud = 0.62 * vnoise(cp) + 0.28 * vnoise(cp * 2.7 + 11.3)
                    + 0.10 * vnoise(cp * 6.1 + 4.1);
        float band = exp(-max(h - 0.012, 0.0) * 13.0) * smoothstep(-0.05, 0.03, h);
        col += uGlow * band * (0.55 + 0.85 * cloud);
        col = mix(col, uBelow, smoothstep(-0.01, -0.16, h));
        col += (hash12(gl_FragCoord.xy) - 0.5) * (1.0 / 255.0);
        gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(650, 48, 28), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -100;
  scene.add(sky);
}
{
  const CANDIDATES = 750;
  const STAR_RADIUS = 650 * 0.985;
  const pos = [], col = [], size = [], phase = [], alpha = [];
  const tints = [
    [0.72, 0.79, 1.0],
    [0.91, 0.93, 1.0],
    [1.0, 0.85, 0.66],
  ];
  const minY = 0.16;
  for (let i = 0; i < CANDIDATES; i++) {
    const y = minY + (1 - minY) * Math.random();
    const az = Math.random() * Math.PI * 2;
    const tRoll = Math.random();
    const bright = Math.random() < 0.07;
    const sz = bright ? 2.0 + Math.random() * 0.9 : 1.0 + Math.random();
    const al = bright ? 0.20 + Math.random() * 0.06 : 0.05 + Math.random() * 0.09;
    const ph = Math.random() * Math.PI * 2;
    if (!bright && tRoll > 0.09) continue;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    pos.push(Math.cos(az) * r * STAR_RADIUS, y * STAR_RADIUS, Math.sin(az) * r * STAR_RADIUS);
    const tint = tints[i % 10 < 7 ? 0 : i % 10 < 9 ? 1 : 2];
    col.push(tint[0], tint[1], tint[2]);
    size.push(sz);
    alpha.push(al);
    phase.push(ph);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
  g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
  g.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alpha, 1));
  const starMat = new THREE.ShaderMaterial({
    name: 'starMat',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: { uTime: { value: 0 }, uPR: { value: renderer.getPixelRatio() } },
    vertexShader: `
      attribute vec3 aColor;
      attribute float aSize, aPhase, aAlpha;
      uniform float uTime, uPR;
      varying vec3 vC;
      varying float vA;
      void main() {
        vC = aColor;
        float tw = 0.78 + 0.22 * sin(uTime * (0.5 + fract(aPhase) * 1.1) + aPhase * 7.0);
        vA = aAlpha * tw;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPR;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vC;
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.1, d) * vA;
        gl_FragColor = vec4(vC, a);
      }
    `,
  });
  const stars = new THREE.Points(g, starMat);
  stars.frustumCulled = false;
  stars.renderOrder = -99;
  scene.add(stars);
  starTimeUniforms = starMat.uniforms;
}

/* ---------- licht ---------- */
import('three/addons/environments/RoomEnvironment.js').then(({ RoomEnvironment }) => {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;
  if ('environmentIntensity' in scene) scene.environmentIntensity = 0.05;
  pmrem.dispose();
  envScene.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) o.material.dispose();
  });
}).catch(() => {});
const hemiLight = new THREE.HemisphereLight(0x2b4877, 0x3f7a24, 0.34);
hemiLight.layers.enable(1);
scene.add(hemiLight);
const ambLight = new THREE.AmbientLight(0x1b2740, 0.05);
ambLight.layers.enable(1);
scene.add(ambLight);
for (const sx of [-1, 1]) {
  const bounce = new THREE.PointLight(0x54a02c, 330, 0, 2);
  bounce.position.set(sx * 18, -20, 0);
  bounce.layers.enable(1);
  scene.add(bounce);
}
{
  const starPos = [];
  for (let i = 0; i < 130; i++) {
    const az = Math.random() * Math.PI * 2, y = 0.18 + Math.random() * 0.75;
    const r = Math.sqrt(Math.max(0, 1 - y * y)) * 250;
    starPos.push(Math.cos(az) * r, y * 250, Math.sin(az) * r);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xbcd0ff, size: 1.6,
    sizeAttenuation: false, transparent: true, opacity: 0.6, fog: false, depthWrite: false })));
}

/* ================= VELD ================= */
function makePitchTexture() {
  const W = 2048, H = 2048, mPPx = W / 64, mPPz = H / 100;
  const px = x => (x + 32) * mPPx;
  const pz = z => (z + 50) * mPPz;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');

  g.fillStyle = 'hsl(115, 37%, 18.5%)'; g.fillRect(0, 0, W, H);

  g.fillStyle = 'rgba(6, 22, 12, 0.20)';
  g.fillRect(0, 0, px(-22.5), H); g.fillRect(px(22.5), 0, W - px(22.5), H);
  g.fillRect(px(-22.5), 0, px(22.5) - px(-22.5), pz(-35)); g.fillRect(px(-22.5), pz(35), px(22.5) - px(-22.5), H - pz(35));
  for (let x = -32; x < 32; x += 3) {
    const light = (Math.round((x + 32) / 3) % 2 === 0);
    g.fillStyle = light ? 'rgba(228, 250, 214, 0.045)' : 'rgba(0, 12, 0, 0.05)';
    const w3 = px(Math.min(x + 3, 32)) - px(x);
    g.fillRect(px(x), pz(-50), w3, pz(-35) - pz(-50));
    g.fillRect(px(x), pz(35), w3, H - pz(35));
  }

  const blob = (x, z, r, color) => {
    const rp = r * mPPx;
    const grd = g.createRadialGradient(px(x), pz(z), 0, px(x), pz(z), rp);
    grd.addColorStop(0, color);
    grd.addColorStop(0.6, color.replace(/([\d.]+)\)$/, (m, a) => `${parseFloat(a) * 0.45})`));
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(px(x) - rp, pz(z) - rp, rp * 2, rp * 2);
  };
  const macro = [
    [-22, -10, 23, 'rgba(16, 54, 44, 0.20)'],
    [17, 11, 25, 'rgba(14, 50, 40, 0.17)'],
    [-3, 18, 20, 'rgba(158, 172, 96, 0.11)'],
    [29, -14, 20, 'rgba(150, 168, 92, 0.09)'],
    [-33, 5, 17, 'rgba(12, 48, 38, 0.15)'],
    [8, -20, 17, 'rgba(148, 166, 92, 0.08)'],
    [35, 8, 16, 'rgba(14, 50, 40, 0.13)'],
    [-12, 1, 15, 'rgba(160, 174, 98, 0.07)'],
  ];
  for (const [mx, mz, mr, mc] of macro) blob(mx, mz, mr, mc);
  for (let i = 0; i < 16; i++) {
    const bx = (Math.random() * 2 - 1) * 37;
    const bz = (Math.random() * 2 - 1) * 25;
    const warm = Math.random() < 0.5;
    blob(bx, bz, 9 + Math.random() * 11, warm ? 'rgba(166,184,100,0.07)' : 'rgba(14,52,40,0.09)');
  }
  for (let i = 0; i < 110; i++) {
    const bx = (Math.random() * 2 - 1) * 39;
    const bz = (Math.random() * 2 - 1) * 26;
    const warm = Math.random() < 0.5;
    const a = (0.035 + Math.random() * 0.055).toFixed(3);
    blob(bx, bz, 1.5 + Math.random() * 4, warm ? `rgba(172,190,104,${a})` : `rgba(16,54,36,${a})`);
  }

  for (let i = 0; i < 26000; i++) {
    const a = Math.random() * 0.07;
    g.fillStyle = Math.random() < 0.5 ? `rgba(12,46,16,${a})` : `rgba(84,148,74,${a})`;
    g.fillRect(Math.random() * W, Math.random() * H, 2 + Math.random() * 3, 1 + Math.random() * 2);
  }

  g.save();
  g.beginPath();
  g.rect(px(-FIELD.hw) - 2, pz(-FIELD.hl) - 2, FIELD.hw * 2 * mPPx + 4, FIELD.hl * 2 * mPPz + 4);
  g.clip();
  g.strokeStyle = 'rgba(255,255,255,0.95)';
  g.lineWidth = 0.13 * mPPx;
  g.shadowColor = 'rgba(0,0,0,0.35)';
  g.shadowBlur = 4;
  const rect = (x1, z1, x2, z2) => {
    g.strokeRect(px(x1), pz(z1), (x2 - x1) * mPPx, (z2 - z1) * mPPz);
    const lw = 0.13 * mPPx;
    const horiz = Math.abs(x2 - x1) >= Math.abs(z2 - z1);
    for (let i = 0; i < 10; i++) {
      const t = Math.random();
      g.fillStyle = `rgba(23,63,27,${0.35 + Math.random() * 0.3})`;
      if (horiz) g.fillRect(px(x1 + (x2 - x1) * t), pz(z1) - lw * 0.4 + Math.random() * lw, 2 + Math.random() * 5, lw * 0.8);
      else g.fillRect(px(x1) - lw * 0.4 + Math.random() * lw, pz(z1 + (z2 - z1) * t), lw * 0.8, 2 + Math.random() * 5);
    }
  };

  rect(-FIELD.hw, -FIELD.hl, FIELD.hw, FIELD.hl);
  g.beginPath(); g.moveTo(px(-FIELD.hw), pz(0)); g.lineTo(px(FIELD.hw), pz(0)); g.stroke();

  g.beginPath(); g.arc(px(0), pz(0), 6 * mPPx, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(px(0), pz(0), 0.2 * mPPx, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill();

  for (const s of [-1, 1]) {
    rect(-11, s === 1 ? FIELD.hl - 12 : -FIELD.hl, 11, s === 1 ? FIELD.hl : -FIELD.hl + 12);
    rect(-5, s === 1 ? FIELD.hl - 4.5 : -FIELD.hl, 5, s === 1 ? FIELD.hl : -FIELD.hl + 4.5);
    const spotZ = s * (FIELD.hl - 8);
    g.beginPath(); g.arc(px(0), pz(spotZ), 0.2 * mPPx, 0, Math.PI * 2); g.fill();
    const a0 = Math.asin(4 / 6);
    g.beginPath();
    if (s === 1) g.arc(px(0), pz(spotZ), 6 * mPPx, Math.PI + a0, -a0);
    else g.arc(px(0), pz(spotZ), 6 * mPPx, a0, Math.PI - a0);
    g.stroke();
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const cornerArc = (a0, a1) => { g.beginPath(); g.arc(px(sx * FIELD.hw), pz(sz * FIELD.hl), 1 * mPPx, a0, a1); g.stroke(); };
    if (sx < 0 && sz < 0) cornerArc(0, Math.PI / 2);
    else if (sx > 0 && sz < 0) cornerArc(Math.PI / 2, Math.PI);
    else if (sx > 0 && sz > 0) cornerArc(Math.PI, Math.PI * 1.5);
    else cornerArc(Math.PI * 1.5, Math.PI * 2);
  }
  g.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

function makePitchRoughnessTexture() {
  const W = 512, H = 1024, mPPx = W / 64, mPPz = H / 100;
  const px = x => (x + 32) * mPPx;
  const pz = z => (z + 50) * mPPz;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = 'rgb(206,206,206)';
  g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(230,230,230,0.75)';
  g.fillRect(0, 0, px(-22.5), H); g.fillRect(px(22.5), 0, W - px(22.5), H);
  g.fillRect(px(-22.5), 0, px(22.5) - px(-22.5), pz(-35)); g.fillRect(px(-22.5), pz(35), px(22.5) - px(-22.5), H - pz(35));
  for (let i = 0; i < 60; i++) {
    const x = (Math.random() * 2 - 1) * 26;
    const z = (Math.random() * 2 - 1) * 38.7;
    const r = (2.7 + Math.random() * 10.6) * mPPx;
    const v = Math.random() < 0.5 ? 238 : 168;
    const grd = g.createRadialGradient(px(x), pz(z), 0, px(x), pz(z), r);
    grd.addColorStop(0, `rgba(${v},${v},${v},0.3)`);
    grd.addColorStop(1, `rgba(${v},${v},${v},0)`);
    g.fillStyle = grd;
    g.fillRect(px(x) - r, pz(z) - r, r * 2, r * 2);
  }
  const matte = (x, z, rx, rz, a) => {
    g.save();
    g.translate(px(x), pz(z));
    g.scale(rx * mPPx, rz * mPPz);
    const grd = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    grd.addColorStop(0, `rgba(250,250,250,${a})`);
    grd.addColorStop(1, 'rgba(250,250,250,0)');
    g.fillStyle = grd;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  };
  matte(0, -34, 2.53, 4.0, 0.85);
  matte(0, 34, 2.53, 4.0, 0.85);
  matte(0, 0, 2.13, 2.13, 0.55);
  matte(0, -27.7, 0.87, 0.87, 0.7);
  matte(0, 27.7, 0.87, 0.87, 0.7);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 8;
  return tex;
}

const pitchMat = new THREE.MeshStandardMaterial({ map: makePitchTexture(), roughnessMap: makePitchRoughnessTexture(), roughness: 1.0, metalness: 0 });
pitchMat.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nfloat gSq;\nfloat gLay;')
    .replace('#include <map_fragment>', `#include <map_fragment>\n{
      vec2 wp = vWPos.xz;
      float wander = 0.20 * sin(wp.y * 0.057) + 0.10 * sin(wp.y * 0.176 + 1.9) + 0.04 * sin(wp.y * 0.51 + 0.7);
      float scH = (wp.y + 50.0 + wander) / 7.0;
      float hp = fract(scH);
      float eh = clamp(max(0.011429, fwidth(scH) * 0.6), 0.0, 0.24);
      gSq = -1.0 + 2.0 * smoothstep(0.0, eh, hp) - 2.0 * smoothstep(0.5, 0.5 + eh, hp);
      vec2 vdxz = wp - cameraPosition.xz;
      float vlen = max(length(vdxz), 1e-4);
      gLay = clamp((vdxz.x / vlen) * gSq, -1.0, 1.0);
      diffuseColor.rgb *= 1.0 + gSq * 0.016 + gLay * 0.070;
      diffuseColor.rgb *= mix(vec3(1.008, 1.0, 0.986), vec3(0.993, 1.0, 1.011), gSq * 0.5 + 0.5);
    }`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor += gLay * 0.062 - gSq * 0.020;\nroughnessFactor = clamp(roughnessFactor, 0.14, 1.0);')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{\n  vec3 wxv = normalize((viewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);\n  normal = normalize(normal + wxv * (gSq * 0.135));\n}');
};
pitchMat.customProgramCacheKey = () => 'houthalen-turf-v2';
const pitch = new THREE.Mesh(
  new THREE.PlaneGeometry(64, 100),
  pitchMat
);
pitch.rotation.x = -Math.PI / 2;
pitch.receiveShadow = true;
scene.add(pitch);

/* ---------- doelen ---------- */
function makeNetTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1.6;
  for (let i = 0; i <= 64; i += 8) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 64); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(64, i); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const netTex = makeNetTexture();
function netPlane(w, h) {
  const t = netTex.clone(); t.needsUpdate = true;
  t.repeat.set(w / 0.4, h / 0.4);
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
}
function buildGoal(sideZ) {
  const grp = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0xf8f8f8, roughness: 0.35, metalness: 0.1 });
  const postGeo = new THREE.CylinderGeometry(0.065, 0.065, FIELD.goalH, 12);
  postGeo.scale(1, 1, 0.72);
  for (const sx of [-1, 1]) {
    const p = new THREE.Mesh(postGeo, postMat);
    p.position.set(sx * FIELD.goalHW, FIELD.goalH / 2, 0);
    p.castShadow = true; grp.add(p);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, FIELD.goalHW * 2 + 0.13, 12), postMat);
  bar.rotation.z = Math.PI / 2;
  bar.scale.y = 1; bar.scale.z = 0.72;
  bar.position.set(0, FIELD.goalH, 0);
  bar.castShadow = true; grp.add(bar);

  const d = FIELD.goalDepth;
  const back = netPlane(FIELD.goalHW * 2, FIELD.goalH);
  back.position.set(0, FIELD.goalH / 2, sideZ > 0 ? d : -d);
  grp.add(back);
  for (const sx of [-1, 1]) {
    const side = netPlane(d, FIELD.goalH);
    side.rotation.y = Math.PI / 2;
    side.position.set(sx * FIELD.goalHW, FIELD.goalH / 2, sideZ > 0 ? d / 2 : -d / 2);
    grp.add(side);
  }
  const top = netPlane(FIELD.goalHW * 2, d);
  top.rotation.x = Math.PI / 2;
  top.position.set(0, FIELD.goalH, sideZ > 0 ? d / 2 : -d / 2);
  grp.add(top);

  const backZ = sideZ > 0 ? d : -d;
  for (const sx of [-1, 1]) {
    const pts = [
      new THREE.Vector3(sx * FIELD.goalHW, FIELD.goalH, 0),
      new THREE.Vector3(sx * FIELD.goalHW, FIELD.goalH - 0.04, backZ * 0.18),
      new THREE.Vector3(sx * FIELD.goalHW, FIELD.goalH * 0.62, backZ * 0.7),
      new THREE.Vector3(sx * FIELD.goalHW, 0.05, backZ),
    ];
    const stanchion = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.028, 8), postMat);
    stanchion.castShadow = true; grp.add(stanchion);
  }
  const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, FIELD.goalHW * 2, 8), postMat);
  topRail.rotation.z = Math.PI / 2;
  topRail.position.set(0, FIELD.goalH - 0.01, backZ);
  grp.add(topRail);
  const backBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, FIELD.goalHW * 2, 8), postMat);
  backBar.rotation.z = Math.PI / 2;
  backBar.position.set(0, 0.03, backZ);
  grp.add(backBar);
  for (let i = 0; i <= 6; i++) {
    const pegX = -FIELD.goalHW + 0.15 + (i / 6) * (FIELD.goalHW * 2 - 0.3);
    const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.008, 0.16, 6), postMat);
    peg.position.set(pegX, 0.05, backZ + (sideZ > 0 ? 0.02 : -0.02));
    grp.add(peg);
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 5, 10), postMat);
    hook.rotation.y = Math.PI / 2; hook.position.set(pegX, 0.115, backZ);
    grp.add(hook);
  }

  grp.position.z = sideZ;
  scene.add(grp);
}
buildGoal(FIELD.hl);
buildGoal(-FIELD.hl);

/* ---------- versleten doelhoeken + middencirkel ---------- */
{
  const c = document.createElement('canvas'); c.width = 128; c.height = 64;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(64, 32, 4, 64, 32, 62);
  rg.addColorStop(0, 'rgba(58,46,28,0.5)');
  rg.addColorStop(0.55, 'rgba(58,46,28,0.22)');
  rg.addColorStop(1, 'rgba(58,46,28,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 128, 64);
  const wt = new THREE.CanvasTexture(c);
  const wm = new THREE.MeshBasicMaterial({ map: wt, transparent: true, depthWrite: false });
  for (const sz of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(7, 3.4), wm);
    w.rotation.x = -Math.PI / 2;
    w.position.set(0, 0.006, sz * (FIELD.hl - 1.2));
    scene.add(w);
  }
  const cw = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), wm);
  cw.rotation.x = -Math.PI / 2; cw.position.set(0, 0.006, 0); scene.add(cw);
  for (const sz of [-1, 1]) {
    const pw = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), wm);
    pw.rotation.x = -Math.PI / 2; pw.position.set(0, 0.006, sz * (FIELD.hl - 8));
    scene.add(pw);
  }
}

/* ---------- grasblad-detail in de nabijheid (fifacher pitch.js: fijn raster, 22,5° gedraaid) ---------- */
{
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * 256, y = Math.random() * 256;
    const h = 3 + Math.random() * 6, lean = (Math.random() - 0.5) * 2.4;
    const a = 0.10 + Math.random() * 0.16;
    g.strokeStyle = Math.random() < 0.5 ? `rgba(96,158,84,${a})` : `rgba(16,54,22,${a})`;
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + lean, y - h); g.stroke();
  }
  const bladeTex = new THREE.CanvasTexture(c);
  bladeTex.wrapS = bladeTex.wrapT = THREE.RepeatWrapping;
  bladeTex.repeat.set(FIELD.hw * 2 / 1.2, FIELD.hl * 2 / 1.2);
  const bladePlane = new THREE.Mesh(new THREE.PlaneGeometry(FIELD.hw * 2, FIELD.hl * 2),
    new THREE.MeshBasicMaterial({ map: bladeTex, transparent: true, depthWrite: false, opacity: 0.5 }));
  bladePlane.rotation.x = -Math.PI / 2;
  bladePlane.rotation.z = 0.3927;
  bladePlane.position.y = 0.004;
  bladePlane.renderOrder = 0;
  scene.add(bladePlane);
}

/* ---------- hoekvlaggen ---------- */
const flagGeo = [];
for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
  const grp = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 8),
    new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.4 }));
  pole.position.y = 0.8; pole.castShadow = true;
  const flagShape = new THREE.Shape();
  flagShape.moveTo(0, 0); flagShape.lineTo(0.55, 0.14); flagShape.lineTo(0, 0.3);
  const flag = new THREE.Mesh(new THREE.ShapeGeometry(flagShape),
    new THREE.MeshStandardMaterial({ color: 0xffd35a, side: THREE.DoubleSide }));
  flag.position.set(0, 1.55, 0);
  grp.add(pole, flag);
  grp.position.set(sx * FIELD.hw, 0, sz * FIELD.hl);
  scene.add(grp);
  flagGeo.push({ mesh: flag, baseY: flag.rotation.y, phase: Math.random() * 6.28 });
}
function updateFlags(t) {
  for (const f of flagGeo) {
    f.mesh.rotation.y = Math.sin(t * 3.1 + f.phase) * 0.45;
    f.mesh.rotation.z = Math.sin(t * 5.3 + f.phase * 1.7) * 0.12;
    f.mesh.scale.x = 1 + Math.sin(t * 6.1 + f.phase) * 0.07;
  }
}

/* ---------- reclameborden ---------- */
function makeBoardTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 64;
  const g = c.getContext('2d');
  const brands = [
    { hue: 152, text: 'HOUTHALEN VV' },
    { hue: 208, text: 'MIJNSTADION' },
    { hue: 44, text: 'U12 · 8V8' },
    { hue: 340, text: 'STAMNUMMER 2402' },
  ];
  const PW = 256;
  brands.forEach((b, i) => {
    const x0 = i * PW;
    const hue = b.hue;
    const bg = g.createLinearGradient(0, 0, 0, 64);
    bg.addColorStop(0, `hsl(${hue}, 62%, 37%)`);
    bg.addColorStop(0.5, `hsl(${hue}, 66%, 26%)`);
    bg.addColorStop(1, `hsl(${hue}, 64%, 14%)`);
    g.fillStyle = bg;
    g.fillRect(x0, 0, PW, 64);
    g.fillStyle = 'rgba(0,0,0,0.96)';
    g.fillRect(x0, 0, 3, 64);
    g.fillRect(x0 + PW - 3, 0, 3, 64);
    const mg = g.createLinearGradient(x0 + 14, 0, x0 + 40, 64);
    mg.addColorStop(0, `hsl(${(hue + 14) % 360}, 96%, 78%)`);
    mg.addColorStop(1, `hsl(${(hue + 42) % 360}, 92%, 55%)`);
    g.fillStyle = mg;
    g.fillRect(x0 + 14, 12, 26, 40);
    g.fillStyle = `hsl(${hue}, 82%, 20%)`;
    g.beginPath();
    g.moveTo(x0 + 27, 12);
    g.lineTo(x0 + 40, 12);
    g.lineTo(x0 + 27, 52);
    g.lineTo(x0 + 14, 52);
    g.closePath();
    g.fill();
    g.fillStyle = '#fff9ec';
    g.font = 'bold 21px "Segoe UI", Arial, sans-serif';
    g.textBaseline = 'middle';
    g.fillText(b.text, x0 + 50, 34);
  });
  g.globalAlpha = 0.2;
  g.fillStyle = '#000';
  for (let y = 0; y < 64; y += 4) g.fillRect(0, y, 1024, 1);
  for (let x = 0; x < 1024; x += 4) g.fillRect(x, 0, 1, 64);
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
const boardTex = makeBoardTexture();
const boardTexes = [];
function addBoards(x, z, len, rotY) {
  const t = boardTex.clone(); t.needsUpdate = true;
  t.repeat.set(len / 16, 1);
  const b = new THREE.Mesh(new THREE.BoxGeometry(len, 0.9, 0.12),
    new THREE.MeshBasicMaterial({ map: t }));
  b.position.set(x, 0.45, z);
  b.rotation.y = rotY;
  boardTexes.push(t);
  scene.add(b);
}
addBoards(-FIELD.hw - 2.2, 0, 74, Math.PI / 2);
addBoards(FIELD.hw + 2.2, 0, 74, -Math.PI / 2);
addBoards(0, -FIELD.hl - 3.5, 50, 0);
addBoards(0, FIELD.hl + 3.5, 50, Math.PI);

/* ---------- tribunes + lichttorens ---------- */
function addStand(x, z, len, rotY) {
  const grp = new THREE.Group();
  grp.position.set(x, 0, z);
  grp.rotation.y = rotY;
  const standLayer = (o) => { o.traverse(c => { if (c.isMesh) c.layers.set(1); }); };
  const mat = new THREE.MeshStandardMaterial({ color: 0x2f333a, roughness: 0.94, emissive: 0x05070a });
  const tier1 = new THREE.Mesh(new THREE.BoxGeometry(len, 7, 7), mat);
  tier1.position.set(0, 3.5, 0.5);
  const upperTier = new THREE.Mesh(new THREE.BoxGeometry(len, 5, 5.5),
    new THREE.MeshStandardMaterial({ color: 0x212529, roughness: 0.9, emissive: 0x04060a }));
  upperTier.position.set(0, 11, 0.2);
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(len, 4.6, 0.7),
    new THREE.MeshStandardMaterial({ color: 0x1e2126, roughness: 0.92, emissive: 0x03050a }));
  backWall.position.set(0, 15.4, -2.4);
  const ribbon = new THREE.Mesh(new THREE.BoxGeometry(len - 1, 0.9, 0.16),
    new THREE.MeshBasicMaterial({ color: 0x1d5c2e }));
  ribbon.position.set(0, 8.1, 3.1);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(len + 2, 0.4, 10),
    new THREE.MeshStandardMaterial({ color: 0x1d2228, roughness: 0.86, emissive: 0x05070b }));
  roof.position.set(0, 14.6, 0.6);
  grp.add(tier1, upperTier, backWall, ribbon, roof);
  standLayer(grp);
  for (const vx of [-len / 4, len / 4]) {
    const vom = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.7, 2.6),
      new THREE.MeshBasicMaterial({ color: 0xc9b06a }));
    vom.position.set(vx, 1.35, 0.4);
    vom.layers.set(1);
    grp.add(vom);
  }
  for (let i = 0; i <= Math.round(len / 6); i++) {
    const a = -len / 2 + (i * len) / Math.round(len / 6);
    const roofRib = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.55, 9),
      new THREE.MeshStandardMaterial({ color: 0x272c33, roughness: 0.62, metalness: 0.25, emissive: 0x080b10 }));
    roofRib.position.set(a, 14.2, 0.6);
    roofRib.layers.set(1);
    grp.add(roofRib);
  }
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.2, 0.1),
      new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.85, emissive: 0x04060a }));
    rib.position.set(-len / 2 + (i + 0.5) * len / 4, 14.6, -2.78);
    rib.layers.set(1);
    grp.add(rib);
  }
  scene.add(grp);
}
addStand(-39, 0, 80, Math.PI / 2);
addStand(39, 0, 80, -Math.PI / 2);
addStand(0, -48.5, 66, 0);
addStand(0, 48.5, 66, Math.PI);

/* ---------- hoekblokken tussen de tribunes ---------- */
for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
  const block = new THREE.Mesh(new THREE.BoxGeometry(11, 17, 11),
    new THREE.MeshStandardMaterial({ color: 0x4a5058, roughness: 0.92, emissive: 0x232a33 }));
  block.position.set(sx * 37.5, 8.5, sz * 42);
  block.layers.set(1);
  scene.add(block);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.5, 11.8),
    new THREE.MeshStandardMaterial({ color: 0x545b63, roughness: 0.78, emissive: 0x0b0e13 }));
  cap.position.set(sx * 37.5, 17.2, sz * 42);
  cap.layers.set(1);
  scene.add(cap);
}

/* ---------- dug-outs ---------- */
for (const dz of [-9, 9]) {
  const grp = new THREE.Group();
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.9, 5.5),
    new THREE.MeshStandardMaterial({ color: 0x1c2a20, roughness: 0.8 }));
  back.position.y = 0.95;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 5.7),
    new THREE.MeshStandardMaterial({ color: 0x14181d, roughness: 0.7 }));
  roof.position.set(0.8, 1.95, 0);
  const bench = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.45, 5),
    new THREE.MeshStandardMaterial({ color: 0x121b15, roughness: 0.85 }));
  bench.position.set(0.4, 0.22, 0);
  grp.add(back, roof, bench);
  grp.position.set(-FIELD.hw - 1.6, 0, dz);
  scene.add(grp);
}

/* ---------- grote LED-schermen (hoeken) + scorebord boven de goals ---------- */
function makeScreenTexture(draw) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 288;
  const g = c.getContext('2d');
  draw(g, c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return { canvas: c, ctx: g, tex: t };
}
const cornerScreens = ['MIJNSTADION', 'HOUTHALEN VV', 'U12 · 8v8', 'SAMEN GROEN']
  .map((txt, i) => {
    const s = makeScreenTexture((g, W, H) => {
      g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H);
      g.fillStyle = i % 2 ? '#5ad46a' : '#8f7020';
      g.font = '900 64px "Arial Black",Arial,sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(txt, W / 2, H / 2);
      g.strokeStyle = 'rgba(90,212,106,.5)'; g.lineWidth = 6; g.strokeRect(8, 8, W - 16, H - 16);
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(7, 3.9),
      new THREE.MeshBasicMaterial({ map: s.tex, color: 0xb8bcc2 }));
    return { s, mesh };
  });
let si = 0;
for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
  const cs = cornerScreens[si++];
  cs.mesh.position.set(sx * 34, 12.5, sz * 39);
  cs.mesh.lookAt(0, 7, 0);
  scene.add(cs.mesh);
}
let scoreScreenS = null;
const scoreSnap = { s0: 0, s1: 0, clk: 0 };
function drawScoreScreen(g, W, H) {
  g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#e8edf5';
  g.font = '900 74px "Arial Black",Arial,sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(`HOU  ${scoreSnap.s0} - ${scoreSnap.s1}  BLW`, W / 2, H / 2 - 18);
  g.font = '700 30px system-ui,sans-serif';
  g.fillStyle = '#5ad46a';
  const mm = Math.floor(scoreSnap.clk / 60), ss = Math.floor(scoreSnap.clk % 60);
  g.fillText(`U12 · MIJNSTADION · ${mm}:${String(ss).padStart(2, '0')}`, W / 2, H / 2 + 52);
}
function updateScoreScreens() {
  if (!scoreScreenS) return;
  drawScoreScreen(scoreScreenS.ctx, 512, 288);
  scoreScreenS.tex.needsUpdate = true;
}
for (const sz of [-1, 1]) {
  if (!scoreScreenS) {
    scoreScreenS = makeScreenTexture((g, W, H) => drawScoreScreen(g, W, H));
  }
  const ss = new THREE.Mesh(new THREE.PlaneGeometry(11, 6.2),
    new THREE.MeshBasicMaterial({ map: scoreScreenS.tex }));
  ss.position.set(0, 19, sz * (FIELD.hl + 8));
  ss.lookAt(0, 8, 0);
  scene.add(ss);
}

/* ---------- publiek: geïnstanceerde fans ---------- */
const coarseFan = IS_LOW || IS_COARSE;
const FAN_MAX = coarseFan ? 3600 : 9600;
const fanBodies = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.62, 0.3),
  new THREE.MeshStandardMaterial({ roughness: 0.9, emissive: 0x0a0c10 }), FAN_MAX);
const fanHeads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 6, 5),
  new THREE.MeshStandardMaterial({ roughness: 0.7, emissive: 0x0a0c10 }), FAN_MAX);
fanBodies.layers.set(1);
fanHeads.layers.set(1);
fanBodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
fanHeads.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
const fanBase = new Float32Array(FAN_MAX * 4);
let fanN = 0;
{
  const homeCols = ['#123f21', '#174a28', '#0f3419', '#143f22', '#2a2d33', '#23262b', '#5c4a1a', '#1b1e22'];
  const awayCols = ['#16233f', '#2a2d33', '#1a2c58'];
  const skinCols = ['#f1c8a0', '#d9a06b', '#a5673f', '#8a4b2a', '#6e3b22'];
  const hairCols = ['#2b1d12', '#4a2f1a', '#111111', '#6b4a25', '#9b6b30'];
  const col = new THREE.Color();
  const m4 = new THREE.Matrix4();
  const p3 = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const q0 = new THREE.Quaternion();
  const standsDef = [
    { x: -35, z: 0, dx: -1, dz: 0, ax: 0, az: 1, len: 76, away: false },
    { x: 35, z: 0, dx: 1, dz: 0, ax: 0, az: 1, len: 76, away: false },
    { x: 0, z: -40, dx: 0, dz: -1, ax: 1, az: 0, len: 62, away: false },
    { x: 0, z: 40, dx: 0, dz: 1, ax: 1, az: 0, len: 62, away: true },
  ];
  for (const st of standsDef) {
    const seats = Math.floor((st.len - 1) / 0.56);
    for (let r = 0; r < 12; r++) {
      for (let s = 0; s < seats; s++) {
        if (fanN >= FAN_MAX) break;
        const along = -st.len / 2 + 0.5 + s * 0.56;
        const bx = st.x + st.dx * r * 0.78 + st.ax * along;
        const bz = st.z + st.dz * r * 0.78 + st.az * along;
        const by = 1.12 + r * 0.75;
        const isAway = st.away && Math.abs(st.ax ? along : bx) < 9;
        let shirtC;
        if (isAway) shirtC = awayCols[(Math.random() * awayCols.length) | 0];
        else {
          const rr = Math.random();
          shirtC = rr < 0.52 ? homeCols[(Math.random() * 4) | 0]
            : rr < 0.68 ? homeCols[4 + ((Math.random() * 3) | 0)]
            : homeCols[6 + ((Math.random() * 2) | 0)];
        }
        m4.compose(p3.set(bx, by, bz), q0, one);
        fanBodies.setMatrixAt(fanN, m4);
        m4.compose(p3.set(bx, by + 0.44, bz), q0, one);
        fanHeads.setMatrixAt(fanN, m4);
        fanBodies.setColorAt(fanN, col.set(shirtC));
        fanHeads.setColorAt(fanN, col.set(skinCols[(Math.random() * skinCols.length) | 0]));
        fanBase[fanN * 4] = bx; fanBase[fanN * 4 + 1] = by;
        fanBase[fanN * 4 + 2] = bz; fanBase[fanN * 4 + 3] = Math.random() * Math.PI * 2;
        fanN++;
      }
    }
  }
  fanBodies.count = fanN; fanHeads.count = fanN;
  fanBodies.instanceMatrix.needsUpdate = true;
  fanHeads.instanceMatrix.needsUpdate = true;
  if (fanBodies.instanceColor) fanBodies.instanceColor.needsUpdate = true;
  if (fanHeads.instanceColor) fanHeads.instanceColor.needsUpdate = true;
  scene.add(fanBodies, fanHeads);
}
const _fm = new THREE.Matrix4(), _fp = new THREE.Vector3(), _fq = new THREE.Quaternion(), _fs = new THREE.Vector3(1, 1, 1);
let fanT = 0, fanExcite = 0, laOlaA = 0, laOlaOn = 0;
function updateCrowd(dt, excitement) {
  fanT += dt;
  fanExcite = excitement;
  laOlaOn = (fanT % 18) < 7 && excitement < 0.5 ? 1 : 0;
  laOlaA = ((fanT % 18) / 7) * Math.PI * 2 - Math.PI;
  const waveLift = laOlaOn ? 0.42 : 0;
  if (excitement < 0.02 && !laOlaOn) return;
  for (let i = 0; i < fanN; i++) {
    const bx = fanBase[i * 4], by = fanBase[i * 4 + 1], bz = fanBase[i * 4 + 2];
    let jy = Math.abs(Math.sin(fanT * 7 + fanBase[i * 4 + 3])) * 0.5 * excitement;
    if (laOlaOn) {
      const ang = Math.atan2(bz, bx) + Math.PI;
      let d = laOlaA - ang;
      d = ((d % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const prox = Math.min(d, Math.PI * 2 - d);
      if (prox < 0.55) jy += Math.pow(1 - prox / 0.55, 2) * waveLift;
    }
    _fm.compose(_fp.set(bx, by + jy, bz), _fq, _fs);
    fanBodies.setMatrixAt(i, _fm);
    _fm.compose(_fp.set(bx, by + 0.44 + jy, bz), _fq, _fs);
    fanHeads.setMatrixAt(i, _fm);
  }
  fanBodies.instanceMatrix.needsUpdate = true;
  fanHeads.instanceMatrix.needsUpdate = true;
}

function srgbEnc(x) { return x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055; }
const goboTex = (() => {
  const size = IS_LOW ? 256 : 512;
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const d = img.data;
  const warm = [1.0, 0.972, 0.905], cool = [0.85, 0.915, 1.0];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - (size - 1) / 2) / (size / 2), dy = (y - (size - 1) / 2) / (size / 2);
      const r = Math.sqrt(dx * dx + dy * dy);
      let v = 0;
      if (r < 1) { const cc = Math.cos(r * Math.PI * 0.5); v = cc * cc; }
      let t = Math.min(Math.max((r - 0.12) / 0.78, 0), 1);
      t = t * t * (3 - 2 * t);
      const o = (y * size + x) * 4;
      for (let k = 0; k < 3; k++) {
        const tint = warm[k] + (cool[k] - warm[k]) * t;
        d[o + k] = Math.round(255 * srgbEnc(Math.min(Math.max(v * tint, 0), 1)));
      }
      d[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
})();
function addFloodlight(x, z, gain, withShadow) {
  const grp = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 28, 8),
    new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.5, metalness: 0.5 }));
  pole.position.y = 14;
  grp.add(pole);
  const head = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.4, 0.5),
    new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.8, metalness: 0.3, emissive: 0x0d1014 }));
  head.position.y = 29;
  grp.add(head);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff6d8, toneMapped: false, fog: false });
  const lampGeo = new THREE.PlaneGeometry(0.74, 0.5);
  for (let r = 0; r < 4; r++) for (let col = 0; col < 10; col++) {
    const lm = new THREE.Mesh(lampGeo, lampMat);
    lm.position.set(-1.89 + col * 0.42, 29 + 0.9 - r * 0.44, 0.28);
    grp.add(lm);
  }
  grp.position.set(x, 0, z);
  grp.lookAt(0, 4, 0);
  grp.traverse(c => { if (c.isMesh && c.material !== lampMat) c.layers.set(1); });
  scene.add(grp);
  const lamp = new THREE.Vector3(x, 29, z);
  const target = new THREE.Vector3(Math.sign(x) * 12, 0, 0);
  const sp = new THREE.SpotLight(0xfff2df, 10400 * gain, 0, 0.82, 0.7, 2);
  sp.position.copy(lamp);
  sp.target.position.set(Math.sign(x) * 12, 0, 0);
  sp.map = goboTex;
  if (withShadow) {
    sp.castShadow = true;
    const shadowMapSize = IS_LOW ? 1024 : 3072;
    sp.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    sp.shadow.camera.near = 20;
    sp.shadow.camera.far = 215;
    sp.shadow.focus = 1;
    sp.shadow.bias = -0.00002;
    sp.shadow.normalBias = 0.018;
  }
  scene.add(sp, sp.target);
}
addFloodlight(-46, -36, 1.05, true);
addFloodlight(46, -36, 0.85, false);
addFloodlight(46, 36, 1.05, true);
addFloodlight(-46, 36, 1.05, true);

/* ================= SPELERS ================= */
const skinTones = [0xf1c8a0, 0xd9a06b, 0xa5673f, 0x8a4b2a];
const hairCols = [0x2b1d12, 0x4a2f1a, 0x111111, 0x6b4a25, 0x9b6b30];

let kitShadeTex = null;
function makeKitShadeTexture() {
  if (kitShadeTex) return kitShadeTex;
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.55, '#dcdfe4'); grad.addColorStop(1, '#8f959d');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 128);
  for (let i = 0; i < 700; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
    g.fillRect(Math.random() * 64, Math.random() * 128, 2, 2);
  }
  kitShadeTex = new THREE.CanvasTexture(c); kitShadeTex.colorSpace = THREE.SRGBColorSpace;
  return kitShadeTex;
}

function buildPlayerMesh(teamIdx, isGK, number, name) {
  const T = TEAMS[teamIdx];
  const shirt = isGK ? T.gkShirt : T.shirt;
  const grp = new THREE.Group();

  const shortsMat = new THREE.MeshStandardMaterial({ color: isGK ? 0x22282e : T.shorts, roughness: 0.8 });
  const sockMat = new THREE.MeshStandardMaterial({ color: isGK ? 0x22282e : T.socks, roughness: 0.85 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.72, map: makeKitShadeTexture() });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinTones[(Math.random() * skinTones.length) | 0], roughness: 0.6 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairCols[(Math.random() * hairCols.length) | 0], roughness: 0.9 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.35 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x2fbf4f, roughness: 0.55 });
  const handMat = isGK ? gloveMat : skinMat;

  const thighGeo = new THREE.CapsuleGeometry(0.085, 0.2, 4, 8);
  const shinGeo = new THREE.CapsuleGeometry(0.062, 0.18, 4, 8);
  const sockGeo = new THREE.CapsuleGeometry(0.072, 0.1, 4, 8);
  const bootGeo = new THREE.BoxGeometry(0.15, 0.09, 0.26);

  function makeLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(0.11 * side, 0.78, 0);
    const thigh = new THREE.Mesh(thighGeo, skinMat);
    thigh.position.y = -0.16; thigh.castShadow = true;
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -0.33;
    const shin = new THREE.Mesh(shinGeo, skinMat); shin.position.y = -0.13; shin.castShadow = true;
    const sock = new THREE.Mesh(sockGeo, sockMat); sock.position.y = -0.28; sock.castShadow = true;
    const boot = new THREE.Mesh(bootGeo, bootMat); boot.position.set(0, -0.37, 0.04); boot.castShadow = true;
    knee.add(shin, sock, boot);
    hip.add(knee);
    return { hip, knee };
  }
  const LL = makeLeg(-1), LR = makeLeg(1);
  grp.add(LL.hip, LR.hip);

  const shorts = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 0.26), shortsMat);
  shorts.position.y = 0.72; shorts.castShadow = true;
  grp.add(shorts);

  const torsoGrp = new THREE.Group();
  torsoGrp.position.y = 0.82;
  grp.add(torsoGrp);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.3, 4, 12), shirtMat);
  torso.position.y = 0.2; torso.castShadow = true;
  torsoGrp.add(torso);

  const uarmGeo = new THREE.CapsuleGeometry(0.058, 0.14, 4, 8);
  const farmGeo = new THREE.CapsuleGeometry(0.05, 0.13, 4, 8);
  function makeArm(side) {
    const sh = new THREE.Group();
    sh.position.set(0.27 * side, 0.44, 0);
    const ua = new THREE.Mesh(uarmGeo, shirtMat); ua.position.y = -0.11; ua.castShadow = true;
    sh.add(ua);
    const el = new THREE.Group();
    el.position.y = -0.24;
    const fa = new THREE.Mesh(farmGeo, skinMat); fa.position.y = -0.1; fa.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), handMat);
    hand.position.y = -0.19; hand.castShadow = true;
    el.add(fa, hand);
    sh.add(el);
    sh.rotation.z = 0.14 * side;
    torsoGrp.add(sh);
    return { sh, el };
  }
  const AL = makeArm(-1), AR = makeArm(1);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 8), skinMat);
  neck.position.y = 0.52; neck.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 12), skinMat);
  head.position.y = 0.64; head.castShadow = true;
  const hs = (Math.random() * 5) | 0;
  let hair;
  if (hs === 0) {
    hair = new THREE.Mesh(new THREE.SphereGeometry(0.162, 16, 8, 0, Math.PI * 2, 0, Math.PI / 1.9), hairMat);
    hair.position.y = 0.65;
  } else if (hs === 1) {
    hair = new THREE.Mesh(new THREE.SphereGeometry(0.156, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.3), hairMat);
    hair.position.y = 0.655;
  } else if (hs === 2) {
    hair = new THREE.Mesh(new THREE.SphereGeometry(0.168, 16, 8, 0, Math.PI * 2, 0, Math.PI / 1.7), hairMat);
    hair.position.y = 0.655; hair.scale.set(1.04, 0.86, 1.04);
  } else if (hs === 3) {
    hair = new THREE.Mesh(new THREE.SphereGeometry(0.205, 14, 10), hairMat);
    hair.position.y = 0.72; hair.scale.set(1, 0.92, 1);
  } else {
    hair = new THREE.Group();
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.163, 16, 8, 0, Math.PI * 2, 0, Math.PI / 1.9), hairMat);
    cap.position.y = 0.65;
    const back = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), hairMat);
    back.position.set(0, 0.56, -0.09); back.scale.set(1, 1.5, 0.7);
    hair.add(cap, back);
  }
  hair.castShadow = true;
  torsoGrp.add(neck, head, hair);

  /* rugplaat: grote nummer + speler naam (fifacher-stijl kit-atlas) */
  const bc = document.createElement('canvas'); bc.width = 128; bc.height = 160;
  const bg = bc.getContext('2d');
  bg.textAlign = 'center'; bg.textBaseline = 'middle';
  bg.lineWidth = 4; bg.strokeStyle = 'rgba(0,0,0,.55)';
  bg.font = '700 15px system-ui,sans-serif';
  const nm = name.toUpperCase();
  const disp = nm.length > 9 ? nm.slice(0, 9) : nm;
  bg.strokeText(disp.split('').join(' '), 64, 22);
  bg.fillStyle = '#ffffff'; bg.fillText(disp.split('').join(' '), 64, 22);
  bg.font = '900 82px "Arial Black",Arial,sans-serif';
  bg.strokeText(String(number), 64, 100);
  bg.fillText(String(number), 64, 100);
  const backTex = new THREE.CanvasTexture(bc); backTex.colorSpace = THREE.SRGBColorSpace;
  grp.userData.plate = { canvas: bc, tex: backTex };
  const backPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.38),
    new THREE.MeshStandardMaterial({ map: backTex, transparent: true, roughness: 0.8 }));
  backPlate.position.set(0, 0.24, -0.235);
  backPlate.rotation.y = Math.PI;
  torsoGrp.add(backPlate);

  /* borstplaat: club-crest in de teamkleuren */
  const cc = document.createElement('canvas'); cc.width = 96; cc.height = 128;
  const cg = cc.getContext('2d');
  const crestA = '#' + new THREE.Color(teamIdx === 0 ? 0x1e8a3c : 0x2a5fd0).getHexString();
  const crestB = teamIdx === 0 ? '#8f7020' : '#ffffff';
  cg.beginPath();
  cg.moveTo(18, 10); cg.lineTo(78, 10); cg.lineTo(78, 52);
  cg.quadraticCurveTo(78, 74, 48, 88);
  cg.quadraticCurveTo(18, 74, 18, 52);
  cg.closePath();
  cg.fillStyle = crestA; cg.fill();
  cg.save(); cg.clip();
  cg.beginPath(); cg.moveTo(48, 10); cg.lineTo(78, 10); cg.lineTo(78, 88); cg.lineTo(48, 88); cg.closePath();
  cg.fillStyle = crestB; cg.fill();
  cg.restore();
  cg.lineWidth = 5; cg.strokeStyle = 'rgba(255,255,255,.85)'; cg.stroke();
  cg.fillStyle = teamIdx === 0 ? '#8f7020' : '#1d4390';
  cg.font = '900 22px Arial,sans-serif'; cg.textAlign = 'center'; cg.textBaseline = 'middle';
  cg.fillText('VV', 48, 46);
  cg.fillStyle = '#f2f5f9';
  cg.font = '700 15px system-ui,sans-serif';
  cg.fillText(teamIdx === 0 ? 'HOUTHALEN VV' : 'BLAUW-WIT', 48, 110);
  const crestTex = new THREE.CanvasTexture(cc); crestTex.colorSpace = THREE.SRGBColorSpace;
  const crestPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.2),
    new THREE.MeshStandardMaterial({ map: crestTex, transparent: true, roughness: 0.8 }));
  crestPlate.position.set(-0.06, 0.3, 0.215);
  torsoGrp.add(crestPlate);

  grp.scale.setScalar(PLAYER_SCALE);
  grp.rotation.order = 'YXZ';
  grp.userData = { hipL: LL.hip, hipR: LR.hip, kneeL: LL.knee, kneeR: LR.knee, armL: AL.sh, armR: AR.sh, elbL: AL.el, elbR: AR.el, torso: torsoGrp };
  return grp;
}

const players = [];
const contactTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, 'rgba(0,0,0,0.72)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.34)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
for (let t = 0; t < 2; t++) {
  for (let i = 0; i < FORMATION.length; i++) {
    const f = FORMATION[i];
    const mesh = buildPlayerMesh(t, f.gk, NUMBERS[i], PLAYERNAMES[t][i]);
    mesh.scale.multiplyScalar(0.96 + Math.random() * 0.09);
    scene.add(mesh);
    const contact = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15),
      new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false }));
    contact.rotation.x = -Math.PI / 2;
    contact.position.y = 0.012;
    contact.renderOrder = 1;
    scene.add(contact);
    const sgn = t === 0 ? 1 : -1;
    players.push({
      team: t, idx: i, isGK: f.gk,
      number: NUMBERS[i],
      name: PLAYERNAMES[t][i],
      mesh,
      contact,
      pos: new THREE.Vector3(f.x * (t === 0 ? 1 : -1), 0, f.z * sgn),
      home: new THREE.Vector3(f.x * (t === 0 ? 1 : -1), 0, f.z * sgn),
      vel: new THREE.Vector3(),
      facing: new THREE.Vector3(0, 0, sgn),
      kickCd: 0, kickAnim: 0, celebrate: 0, runPhase: Math.random() * 6, idleT: Math.random() * 6,
      stamina: 1, sinBin: 0,
      speed: (f.gk ? 4.7 : 5.4 + Math.random() * 0.5) * (0.96 + Math.random() * 0.08),
    });
  }
}

/* ---------- aanvoerdersband (Houthalen: gekozen aanvoerder, Blauw-Wit: idx 5) ---------- */
let capBandMesh = null;
for (const p of players) {
  if (p.team === 0 ? p.name !== CAPTAIN : p.idx !== 5) continue;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.06, 10),
    new THREE.MeshStandardMaterial({ color: p.team === 0 ? 0xf5c518 : 0xe04848, roughness: 0.6 }));
  band.position.y = -0.11;
  p.mesh.userData.armL.add(band);
  if (p.team === 0) capBandMesh = band;
}

/* ---------- sectie-banners aan de relingen ---------- */
function makeBannerTex(text, bg, fg) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 256, 64);
  g.fillStyle = fg; g.font = '800 28px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 128, 34);
  return new THREE.CanvasTexture(c);
}
const bannerGeo = new THREE.PlaneGeometry(3.4, 0.85);
function addBanner(tex, x, z, rotY) {
  const m = new THREE.Mesh(bannerGeo, new THREE.MeshBasicMaterial({ map: tex }));
  m.position.set(x, 7.55, z); m.rotation.y = rotY;
  scene.add(m);
}
const bGroen = makeBannerTex('HOUTHALEN VV', '#14582a', '#ffffff');
const bGroen2 = makeBannerTex('SAMEN GROEN', '#14632b', '#eaffea');
const bBlauw = makeBannerTex('BLAUW-WIT', '#1d4390', '#ffffff');
addBanner(bGroen, -35.8, -10, Math.PI / 2);
addBanner(bGroen2, -35.8, 10, Math.PI / 2);
addBanner(bGroen, -8, -45.35, 0);
addBanner(bGroen2, 8, -45.35, 0);
addBanner(bBlauw, 0, 45.35, Math.PI);

/* ---------- scheidsrechter ---------- */
const referee = {
  mesh: buildPlayerMesh(2, false, 20, 'SCHEIDS'),
  pos: new THREE.Vector3(0, 0, -6),
  runPhase: 0,
};
referee.mesh.scale.multiplyScalar(1.02);
scene.add(referee.mesh);
function updateReferee(dt) {
  const b = ball.pos;
  const off = referee.pos.clone().sub(b);
  let tx, tz;
  if (off.lengthSq() < 9) {
    const side = b.x >= 0 ? -1 : 1;
    tx = b.x + side * 4.2;
    tz = b.z * 0.92;
  } else {
    tx = b.x * 0.75; tz = b.z * 0.75 - 3;
  }
  tx = THREE.MathUtils.clamp(tx, -FIELD.hw + 1, FIELD.hw - 1);
  tz = THREE.MathUtils.clamp(tz, -FIELD.hl + 1, FIELD.hl - 1);
  const dx = tx - referee.pos.x, dz = tz - referee.pos.z;
  const d = Math.hypot(dx, dz);
  const sp = Math.min(d * 1.6, 5.2);
  if (d > 0.05) {
    referee.pos.x += (dx / d) * Math.min(sp * dt, d);
    referee.pos.z += (dz / d) * Math.min(sp * dt, d);
    referee.mesh.rotation.y = Math.atan2(dx, dz);
  }
  referee.runPhase += dt * (2.6 + sp * 1.8) * Math.min(1, sp / 2);
  const u = referee.mesh.userData;
  const s2 = Math.sin(referee.runPhase), A = Math.min(1, sp / 3) * 0.7;
  u.hipL.rotation.x = -s2 * A; u.hipR.rotation.x = s2 * A;
  u.kneeL.rotation.x = 0.25 + A * Math.max(0, Math.cos(referee.runPhase));
  u.kneeR.rotation.x = 0.25 + A * Math.max(0, -Math.cos(referee.runPhase));
  u.armL.rotation.x = s2 * A * 0.8; u.armR.rotation.x = -s2 * A * 0.8;
  referee.mesh.position.set(referee.pos.x, Math.abs(s2) * A * 0.04, referee.pos.z);
}

/* ---------- bal ---------- */
function makeBallTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f6f6f6'; g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#151515';
  const pent = (x, y, r, rot) => {
    g.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = rot + i * Math.PI * 2 / 5;
      const px2 = x + Math.cos(a) * r, py2 = y + Math.sin(a) * r;
      i === 0 ? g.moveTo(px2, py2) : g.lineTo(px2, py2);
    }
    g.closePath(); g.fill();
  };
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 7; col++)
      pent(38 + col * 70 + (row % 2) * 35, 30 + row * 58, 20, (row * 7 + col) * 0.4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const ballMesh = new THREE.Mesh(
  new THREE.SphereGeometry(BALL_R, 32, 24),
  new THREE.MeshPhysicalMaterial({ map: makeBallTexture(), roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.3 })
);
ballMesh.castShadow = true;
ballMesh.scale.setScalar(1.3);
scene.add(ballMesh);

const ballShadow = new THREE.Mesh(
  new THREE.CircleGeometry(BALL_R * 1.2, 20),
  new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35 })
);
ballShadow.rotation.x = -Math.PI / 2;
scene.add(ballShadow);

const ball = {
  spin: 0,
  pos: new THREE.Vector3(0, BALL_R, 0),
  vel: new THREE.Vector3(),
  owner: null,
};
const rollAxis = new THREE.Vector3();

/* ---------- bestuurde-speler ring ---------- */
const ring = new THREE.Mesh(
  new THREE.RingGeometry(0.6, 0.78, 32),
  new THREE.MeshBasicMaterial({ color: 0x7dff6e, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
);
ring.rotation.x = -Math.PI / 2;
ring.position.y = 0.03;
scene.add(ring);

/* ================= GELUID ================= */
let AC = null, master = null, muted = false;
let noiseBuf = null, brightFilter = null, speakDuck = 1;
let nextShoutAt = 0, nextChantAt = 0, chantUntil = 0;
let crowdGain = null, crowdLevel = 0, crowdT = 0;
function initAudio() {
  if (AC) return;
  AC = new (window.AudioContext || window.webkitAudioContext)();
  master = AC.createGain();
  master.gain.value = muted ? 0 : 1;
  master.connect(AC.destination);
  const len = AC.sampleRate * 2;
  noiseBuf = AC.createBuffer(1, len, AC.sampleRate);
  const d = noiseBuf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { last = (last + 0.045 * (Math.random() * 2 - 1)) / 1.045; d[i] = last * 3.2; }
  crowdGain = AC.createGain();
  crowdGain.gain.value = 0.05;
  crowdGain.connect(master);
  const BANDS = [
    { f: 180, q: 0.7, g: 0.85, rate: 0.9, lfo: 0.055 },
    { f: 520, q: 0.6, g: 1.0, rate: 1.0, lfo: 0.083 },
    { f: 1250, q: 0.8, g: 0.42, rate: 1.13, lfo: 0.121 },
    { f: 3200, q: 1.2, g: 0.12, rate: 0.77, lfo: 0.047 },
  ];
  for (const b of BANDS) {
    const s2 = AC.createBufferSource(); s2.buffer = noiseBuf; s2.loop = true;
    s2.playbackRate.value = b.rate;
    const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = b.f; f.Q.value = b.q;
    const g = AC.createGain(); g.gain.value = b.g;
    const lfo = AC.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = b.lfo;
    const lg = AC.createGain(); lg.gain.value = b.g * 0.42;
    lfo.connect(lg).connect(g.gain); lfo.start();
    s2.connect(f).connect(g).connect(crowdGain);
    s2.start(0, Math.random() * 2);
    if (b.f === 520) brightFilter = f;
  }
  nextShoutAt = AC.currentTime + 2 + Math.random() * 4;
  nextChantAt = AC.currentTime + 8;
}
function sfxPost() {
  if (!AC) return;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = 'square';
  o.frequency.setValueAtTime(880, AC.currentTime);
  o.frequency.exponentialRampToValueAtTime(320, AC.currentTime + 0.16);
  g.gain.setValueAtTime(0.22, AC.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + 0.22);
  o.connect(g).connect(master);
  o.start(); o.stop(AC.currentTime + 0.25);
}
function sfxKick(power) {
  if (!AC) return;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(120 + power * 4, AC.currentTime);
  o.frequency.exponentialRampToValueAtTime(50, AC.currentTime + 0.09);
  g.gain.setValueAtTime(0.35, AC.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + 0.12);
  o.connect(g).connect(master);
  o.start(); o.stop(AC.currentTime + 0.13);
}
function sfxWhistle(long) {
  if (!AC) return;
  const t = AC.currentTime;
  const notes = long ? [[0, 0.6]] : [[0, 0.18], [0.25, 0.18]];
  for (const [off, dur] of notes) {
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = 'square'; o.frequency.value = 2350;
    const lfo = AC.createOscillator(), lg = AC.createGain();
    lfo.frequency.value = 28; lg.gain.value = 120;
    lfo.connect(lg).connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t + off);
    g.gain.linearRampToValueAtTime(0.12, t + off + 0.02);
    g.gain.setValueAtTime(0.12, t + off + dur - 0.04);
    g.gain.linearRampToValueAtTime(0.0001, t + off + dur);
    o.connect(g).connect(master);
    o.start(t + off); o.stop(t + off + dur + 0.05);
    lfo.start(t + off); lfo.stop(t + off + dur + 0.05);
  }
}
function sfxShout() {
  if (!AC) return;
  const t = AC.currentTime;
  if (Math.random() < 0.4) {
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = 'sine';
    const f0 = 1700 + Math.random() * 1100;
    o.frequency.setValueAtTime(f0 * 0.92, t);
    o.frequency.linearRampToValueAtTime(f0, t + 0.06);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.035 + Math.random() * 0.03, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0006, t + 0.25 + Math.random() * 0.3);
    o.connect(g).connect(master);
    o.start(t); o.stop(t + 0.7);
  } else {
    const s = AC.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 0.7 + Math.random() * 0.7;
    const f = AC.createBiquadFilter(); f.type = 'bandpass';
    f.frequency.setValueAtTime(500 + Math.random() * 400, t);
    f.frequency.linearRampToValueAtTime(320 + Math.random() * 250, t + 0.35);
    f.Q.value = 2.5;
    const g = AC.createGain();
    const dur = 0.25 + Math.random() * 0.4;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.05 + Math.random() * 0.05, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
    s.connect(f).connect(g).connect(master);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }
}
function sfxClap(gain, at) {
  if (!AC) return;
  const t = at !== undefined ? at : AC.currentTime;
  for (let i = 0; i < 3; i++) {
    const s = AC.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 1 + i * 0.06;
    const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500 + i * 320; f.Q.value = 1.1;
    const g = AC.createGain();
    const t0 = t + i * 0.011;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime((gain || 0.5) * (1 - i * 0.22), t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.13);
    s.connect(f).connect(g).connect(master);
    s.start(t0, Math.random() * 1.5); s.stop(t0 + 0.15);
  }
}
function sfxChantKick(t, gain) {
  if (!AC) return;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(46, t + 0.14);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + 0.3);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + 0.32);
}
function sfxVoiceChord(t, freq, dur, gain) {
  if (!AC) return;
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.09);
  g.gain.setValueAtTime(gain, t + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 950; f.Q.value = 0.8;
  g.connect(f).connect(master);
  for (const cents of [-9, -3, 4, 11]) {
    const o = AC.createOscillator(); o.type = 'sawtooth';
    o.frequency.value = freq * Math.pow(2, cents / 1200);
    o.connect(g); o.start(t); o.stop(t + dur + 0.02);
  }
}
function sfxBrass(t, freq, dur, gain) {
  if (!AC) return;
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.045);
  g.gain.setValueAtTime(gain * 0.85, t + dur * 0.65);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  const f = AC.createBiquadFilter(); f.type = 'lowpass';
  f.frequency.setValueAtTime(700, t);
  f.frequency.linearRampToValueAtTime(2600, t + 0.08);
  f.frequency.linearRampToValueAtTime(1400, t + dur);
  g.connect(f).connect(master);
  for (const det of [[1, -6], [1, 7], [2, 0]]) {
    const o = AC.createOscillator(); o.type = 'sawtooth';
    o.frequency.value = freq * det[0] * Math.pow(2, det[1] / 1200);
    const og = AC.createGain(); og.gain.value = det[0] === 2 ? 0.35 : 1;
    o.connect(og).connect(g);
    o.start(t); o.stop(t + dur + 0.02);
  }
}
function scheduleChant(t0) {
  if (!AC) return t0;
  const beat = 0.5, bars = 4;
  for (let b = 0; b < bars; b++) for (let i = 0; i < 4; i++) {
    const t = t0 + (b * 4 + i) * beat;
    sfxChantKick(t, i === 0 ? 0.5 : 0.32);
    if (i % 2 === 1) sfxClap(0.3, t);
  }
  for (let b = 0; b < bars; b++) {
    sfxVoiceChord(t0 + b * 4 * beat, 146.83, 0.9, 0.09);
    sfxVoiceChord(t0 + b * 4 * beat + beat * 2, 174.61, 0.9, 0.09);
  }
  return t0 + bars * 4 * beat;
}
function sfxAnthem() {
  if (!AC || muted) return;
  const t0 = AC.currentTime + 0.15, beat = 0.44;
  const line = [[146.83, 1], [146.83, 0.5], [174.61, 0.5], [196, 1], [220, 1],
    [220, 0.5], [261.63, 0.5], [293.66, 1.5], [220, 0.5], [196, 2]];
  let t = t0;
  for (const n of line) { sfxBrass(t, n[0], n[1] * beat * 0.95, 0.19); t += n[1] * beat; }
  for (let i = 0; i < 20; i++) {
    sfxChantKick(t0 + i * beat, i % 4 === 0 ? 0.85 : 0.5);
    if (i % 2 === 1) sfxClap(0.4, t0 + i * beat);
  }
}
function updateAudio(dt) {
  if (!AC) return;
  const t = AC.currentTime;
  let speaking = false;
  try { speaking = !!(typeof speechSynthesis !== 'undefined' && speechSynthesis.speaking); } catch (e) { /* negeer */ }
  speakDuck += ((speaking ? 0.35 : 1) - speakDuck) * Math.min(1, dt * (speaking ? 8 : 2.2));
  if (t > chantUntil) {
    if (t > nextChantAt && crowdLevel > 0.45) {
      chantUntil = scheduleChant(t + 0.1);
      nextChantAt = chantUntil + 22 + Math.random() * 25;
    } else if (t > nextChantAt) nextChantAt = t + 6;
  }
  if (t > nextShoutAt) {
    sfxShout();
    nextShoutAt = t + (1.6 + Math.random() * 4.5) * (1 - Math.min(1, crowdLevel) * 0.55);
  }
  if (brightFilter) brightFilter.frequency.setTargetAtTime(520 + crowdLevel * 700, t, 0.4);
}
function sfxGoal() {
  if (!AC) return;
  const t = AC.currentTime;
  [523, 659, 784, 1047].forEach((f, i) => {
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.14, t + i * 0.12);
    g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.12 + 0.5);
    o.connect(g).connect(master);
    o.start(t + i * 0.12); o.stop(t + i * 0.12 + 0.55);
  });
  const len = AC.sampleRate * 2.5;
  const buf = AC.createBuffer(1, len, AC.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = AC.createBufferSource(); src.buffer = buf;
  const bp = AC.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 0.5;
  const rg = AC.createGain();
  rg.gain.setValueAtTime(0.001, t);
  rg.gain.linearRampToValueAtTime(0.32, t + 0.25);
  rg.gain.exponentialRampToValueAtTime(0.001, t + 2.4);
  src.connect(bp).connect(rg).connect(master);
  src.start(); src.stop(t + 2.5);
  for (let i = 0; i < 7; i++) {
    const ts = t + 0.15 + Math.random() * 2.4;
    const o = AC.createOscillator(), og = AC.createGain();
    o.type = 'sine'; o.frequency.value = 1900 + Math.random() * 900;
    og.gain.setValueAtTime(0.0001, ts);
    og.gain.linearRampToValueAtTime(0.05, ts + 0.03);
    og.gain.exponentialRampToValueAtTime(0.0008, ts + 0.4);
    o.connect(og).connect(master);
    o.start(ts); o.stop(ts + 0.45);
  }
}

/* ---------- commentaar (stem + ondertiteling, altijd zichtbaar) ---------- */
let nlVoice = null, hypeVoice = null, voicesResolved = false, speakGen = 0, subT = 0, subEl = null;
let comMuted = false;
const badVoices = new Set();
function showSub(who, text) {
  if (!subEl && typeof document !== 'undefined') subEl = document.getElementById('sub');
  if (!subEl) return;
  subEl.textContent = '';
  const b = document.createElement('b'); b.textContent = who;
  subEl.appendChild(b);
  subEl.appendChild(document.createTextNode(' \u2014 ' + text));
  subEl.classList.add('on');
  subT = 3.4;
}
function pickVoice() {
  if (!('speechSynthesis' in window)) return;
  const vs = speechSynthesis.getVoices()
    .filter(v => v.lang && v.lang.toLowerCase().startsWith('nl') && !badVoices.has(v.name));
  nlVoice = vs[0] || null;
  hypeVoice = vs[1] || vs[0] || null;
  voicesResolved = vs.length > 0;
}
if (typeof speechSynthesis !== 'undefined') {
  pickVoice();
  speechSynthesis.onvoiceschanged = () => { voicesResolved = false; pickVoice(); };
}
function say(lines, excitement, who) {
  const text = Array.isArray(lines) ? lines[(Math.random() * lines.length) | 0] : lines;
  if (!comMuted) {
    showSub(who || 'COMMENTATOR', text);
    comQuiet = 0;
  }
  if (muted || comMuted || typeof speechSynthesis === 'undefined' || !speechSynthesis.getVoices) return;
  try {
    if (!voicesResolved) pickVoice();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'nl-NL';
    const chosen = excitement ? hypeVoice : nlVoice;
    if (chosen) u.voice = chosen;
    u.rate = 1 + (Math.random() * 0.1 - 0.03) + (excitement ? 0.15 : 0);
    u.pitch = (excitement ? 1.24 : 1) + (Math.random() * 0.14 - 0.07) + (excitement ? 0.12 : 0);
    u.volume = 0.9;
    const myGen = ++speakGen;
    let started = false;
    u.onstart = () => { started = true; };
    const vname = chosen && chosen.name;
    if (vname) setTimeout(() => {
      if (started || myGen !== speakGen) return;
      badVoices.add(vname);
      voicesResolved = false;
    }, 1100);
    speechSynthesis.speak(u);
  } catch (e) { /* stem niet beschikbaar */ }
}
function toggleCom() {
  comMuted = !comMuted;
  showSub('COMMENTAAR', comMuted ? 'uit \u2014 toets N' : 'aan \u2014 toets N');
  if (comMuted && typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
}

/* ---------- commentaar-motor: spotlight, sfeer, balverlies, reddingen ---------- */
const COM_BALVERLIES = [
  'Oh, balverlies! Dat mag niet gebeuren.',
  'De bal is weg, oppassen nu!',
  'Blauw-Wit onderschept hem, kijk uit!',
  'Te gemakkelijk weggegeven, jongens!',
];
const COM_SFEER = [
  'Wat een sfeer hier in het Mijnstadion!',
  'Het publiek zingt voor de groenen!',
  'Mooie avond om te voetballen in Houthalen!',
  'De tribunes zijn goed gevuld vanavond!',
  'Je hoort het publiek de ploeg vooruit slepen!',
];
const COM_DOMINANTIE = [
  'Houthalen loopt ruim voor, wat een avond!',
  'Dit is een demonstratie van de groenen!',
  'De bezoekers kunnen er niets aan doen vanavond.',
];
const ZELF_TEMPLATES = [
  '{N} met dat overzicht, dat is pure klasse!',
  '{N} gaat er vlot doorheen, mooi meegenomen!',
  '{N}, de motor van het team!',
  '{N} heeft blik in de ogen, altijd goed weg!',
  '{N}, sterk in de duels!',
  '{N} met dat linkerbeen, dat kan er zijn!',
  'Altijd handig, {N}!',
  '{N} leest het spel goed, prachtig om te zien!',
];
function comZelf(name) {
  if (!name) return null;
  let h = 0; for (const ch of name) h += ch.charCodeAt(0);
  return ZELF_TEMPLATES[h % ZELF_TEMPLATES.length].replaceAll('{N}', name);
}
let comCd = 0, comSpotCd = 12, comQuiet = 0, comSaveCd = 0, comTurnCd = 0, lastOwnerTeam = 0;
function updateCommentary(dt) {
  if (subT > 0 && subEl) { subT -= dt; if (subT <= 0) subEl.classList.remove('on'); }
  if (state.phase !== 'play' || paused) return;
  if (comCd > 0) comCd -= dt;
  if (comSaveCd > 0) comSaveCd -= dt;
  if (comTurnCd > 0) comTurnCd -= dt;
  if (comSpotCd > 0) comSpotCd -= dt;
  comQuiet += dt;
  const ownerTeam = ball.owner ? ball.owner.team : lastOwnerTeam;
  if (lastOwnerTeam === 0 && ownerTeam === 1 && comTurnCd <= 0 && comCd <= 0) {
    say(COM_BALVERLIES, false);
    comCd = 6; comTurnCd = 14;
  }
  lastOwnerTeam = ownerTeam;
  if (comSpotCd <= 0 && comCd <= 0) {
    let best = null, age = -1;
    for (const p of players) {
      if (p.team !== 0 || p.isGK || p.sinBin > 0) continue;
      const a = performance.now() - (p.lastHeard || 0);
      if (a > age) { age = a; best = p; }
    }
    if (best) {
      best.lastHeard = performance.now();
      say([best.name + ' heeft hem!', 'Mooi bezit bij ' + best.name + '.', best.name + ' is er weer eens bij!'], false);
      comCd = 7;
    }
    comSpotCd = 14 + Math.random() * 8;
  }
  if (comQuiet > 22 && comCd <= 0) {
    say(state.score[0] - state.score[1] >= 3 ? COM_DOMINANTIE : COM_SFEER, false);
    comCd = 8; comQuiet = 0;
  }
}

/* ================= INPUT ================= */
const keys = {};
let charge = 0, charging = false, chargeKind = null;
const touch = { x: 0, y: 0, active: false, sprint: false };

function startCharge(kind) {
  if (!charging) { charging = true; chargeKind = kind; charge = 0; }
}
function releaseCharge() {
  if (!charging) return;
  const kind = chargeKind, pw = charge;
  charging = false; charge = 0; chargeKind = null;
  if (kind === 'shoot') { if (ball.owner === controlled) userShoot(pw); else userSlideTackle(); }
  else if (kind === 'pass') userPass(pw);
}

let paused = false;
function togglePause() {
  if (state.phase === 'menu' || state.phase === 'end') return;
  paused = !paused;
  if (paused) setBanner('\u23f8 PAUZE \u2014 druk P of tik op \u23f8', 1e9);
  else { state.bannerT = 0; ui.banner.classList.remove('show', 'goal', 'away'); }
  const b = document.getElementById('btnPause');
  if (b) b.textContent = paused ? '\u25b6' : '\u23f8';
}
function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 1;
  if (typeof speechSynthesis !== 'undefined' && muted) speechSynthesis.cancel();
  const b = document.getElementById('btnMute');
  if (b) b.textContent = muted ? '\ud83d\udd07' : '\ud83d\udd0a';
}

addEventListener('keydown', e => {
  keys[e.code] = true;
  lastInputT = performance.now();
  if (e.code === 'Space') { startCharge('shoot'); e.preventDefault(); }
  if (e.code === 'KeyE') startCharge('pass');
  if (e.code === 'KeyX') startCharge('pass');
  if (e.code === 'KeyQ') switchPlayer(true);
  if (e.code === 'KeyC') userThrough(0.5);
  if (e.code === 'KeyV') userLob(0.7);
  if (e.code === 'KeyT') cycleCam();
  if (e.code === 'KeyP') togglePause();
  if (e.code === 'KeyM') toggleMute();
  if (e.code === 'KeyN') toggleCom();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => {
  keys[e.code] = false;
  lastInputT = performance.now();
  if (e.code === 'Space' && chargeKind === 'shoot') releaseCharge();
  if (e.code === 'KeyE' && chargeKind === 'pass') releaseCharge();
  if (e.code === 'KeyX' && chargeKind === 'pass') releaseCharge();
});
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

let lastInputT = performance.now();

function setupTouch() {
  const joy = document.getElementById('joy');
  const stick = document.getElementById('joystick');
  if (!joy) return;
  let joyId = null;
  const setStick = (dx, dy) => { stick.style.transform = `translate(${dx}px, ${dy}px)`; };
  const handle = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier !== joyId) continue;
      const r = joy.getBoundingClientRect();
      let dx = t.clientX - (r.left + r.width / 2);
      let dy = t.clientY - (r.top + r.height / 2);
      const max = r.width / 2;
      const d = Math.hypot(dx, dy);
      if (d > max) { dx = dx / d * max; dy = dy / d * max; }
      setStick(dx, dy);
      touch.x = dx / max;
      touch.y = -dy / max;
      touch.active = true;
      lastInputT = performance.now();
    }
    if (e.type !== 'touchmove') e.preventDefault();
  };
  joy.addEventListener('touchstart', e => {
    joyId = e.changedTouches[0].identifier;
    handle(e);
  }, { passive: false });
  joy.addEventListener('touchmove', handle, { passive: false });
  const end = e => {
    for (const t of e.changedTouches) {
      if (t.identifier === joyId) {
        joyId = null; touch.x = 0; touch.y = 0; touch.active = false; setStick(0, 0);
      }
    }
  };
  joy.addEventListener('touchend', end);
  joy.addEventListener('touchcancel', end);

  const bind = (id, down, up) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('touchstart', e => { e.preventDefault(); down(); }, { passive: false });
    el.addEventListener('touchend', e => { e.preventDefault(); if (up) up(); }, { passive: false });
    el.addEventListener('touchcancel', () => { if (up) up(); });
  };
  bind('btnShoot', () => startCharge('shoot'), () => releaseCharge());
  bind('btnPass', () => startCharge('pass'), () => releaseCharge());
  bind('btnThrough', () => userThrough(0.5));
  bind('btnLob', () => userLob(0.7));
  bind('btnSprint', () => { touch.sprint = true; }, () => { touch.sprint = false; });
  bind('btnPause', () => togglePause());
  bind('btnMute', () => toggleMute());
  bind('btnCam', () => cycleCam());
}
setupTouch();

/* ---------- gamepad (fifacher input.js-techniek: radiale deadzone, positie-knoppen) ---------- */
const pad = { sx: 0, sy: 0, mag: 0, sprint: false, prev: [] };
function pollGamepad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  let gp = null;
  for (const g of pads) if (g && g.connected) { gp = g; break; }
  pad.sx = 0; pad.sy = 0; pad.mag = 0; pad.sprint = false;
  if (!gp) { pad.prev = []; return; }
  let ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
  let mag = Math.hypot(ax, ay);
  if (mag < 0.24) { ax = 0; ay = 0; mag = 0; }
  else { const s = (mag - 0.24) / (1 - 0.24); ax = ax / mag * s; ay = ay / mag * s; mag = s; }
  if (mag === 0) {
    if (gp.buttons[12] && gp.buttons[12].pressed) ay = -1;
    if (gp.buttons[13] && gp.buttons[13].pressed) ay = 1;
    if (gp.buttons[14] && gp.buttons[14].pressed) ax = -1;
    if (gp.buttons[15] && gp.buttons[15].pressed) ax = 1;
    mag = Math.hypot(ax, ay);
    if (mag > 1) { ax /= mag; ay /= mag; mag = 1; }
  }
  pad.sx = ax; pad.sy = -ay; pad.mag = mag;
  pad.sprint = !!(gp.buttons[7] && (gp.buttons[7].pressed || gp.buttons[7].value > 0.4));
  const btn = i => !!(gp.buttons[i] && gp.buttons[i].pressed);
  const edge = i => btn(i) && !pad.prev[i];
  const rel = i => !btn(i) && !!pad.prev[i];
  if (edge(0)) startCharge('pass');
  if (rel(0)) releaseCharge();
  if (edge(1)) startCharge('shoot');
  if (rel(1)) releaseCharge();
  if (edge(2)) userThrough(0.5);
  if (edge(3)) userLob(0.7);
  if (edge(4) || edge(5)) switchPlayer(true);
  pad.prev = gp.buttons.map(b => b.pressed);
}

/* ================= STATE ================= */
const state = {
  phase: 'menu',
  score: [0, 0],
  half: 1,
  clock: 0,
  kickTeam: 0,
  celebrate: 0,
  restartT: 0,
  bannerT: 0,
  cardPending: 0,
  kickFreeze: 0,
  cardText: '',
  stats: { poss: [0, 0], shots: [0, 0], fouls: [0, 0], cards: [0, 0] },
};
let lastTouchTeam = 0;
let lastKicker = null;
let sinceShot = 99, passTarget = null, gkDive = null, slideCd = 0;

const ui = {
  score: document.getElementById('score'),
  clock: document.getElementById('clock'),
  half: document.getElementById('halflbl'),
  banner: document.getElementById('banner'),
  rec: document.getElementById('recpill'),
  chargeEl: document.getElementById('charge'),
  chargeFill: document.getElementById('chargefill'),
  overlay: document.getElementById('overlay'),
  finalScore: document.getElementById('finalscore'),
  startBtn: document.getElementById('startbtn'),
  possFill: document.getElementById('possfill'),
  matchcard: document.getElementById('matchcard'),
  added: document.getElementById('added'),
};
let cardT = 0, possAcc = 0;
function showMatchcard() {
  if (!ui.matchcard) return;
  const mcComp = document.getElementById('mc-comp');
  if (mcComp) mcComp.textContent = 'U12 · 8 TEGEN 8 · MIJNSTADION · AANVOERDER: ' + CAPTAIN.toUpperCase();
  ui.matchcard.classList.add('show');
  ui.matchcard.style.opacity = '1';
  cardT = 2.4;
}

function setPlayerName(p, name) {
  const plate = p.mesh.userData.plate;
  if (plate) {
    const g = plate.canvas.getContext('2d');
    g.clearRect(0, 0, plate.canvas.width, plate.canvas.height);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.55)';
    g.font = '700 15px system-ui,sans-serif';
    const nm = name.toUpperCase();
    const disp = nm.length > 9 ? nm.slice(0, 9) : nm;
    g.strokeText(disp.split('').join(' '), 64, 22);
    g.fillStyle = '#ffffff'; g.fillText(disp.split('').join(' '), 64, 22);
    g.font = '900 82px "Arial Black",Arial,sans-serif';
    g.strokeText(String(p.number), 64, 100);
    g.fillText(String(p.number), 64, 100);
    plate.tex.needsUpdate = true;
  }
  p.name = name;
}
let controlled = players.find(p => p.team === 0 && p.name === CAPTAIN);
const captEl = document.getElementById('captline');
function captText() {
  if (captEl) captEl.innerHTML = 'Aanvoerder vandaag: <b>' + CAPTAIN.toUpperCase() + '</b> &nbsp;&middot;&nbsp; ' + GK_NAME + ' in doel &nbsp;&middot;&nbsp; tik op een naam om te kiezen';
}
captText();
function setCaptain(naam) {
  if (!naam || naam === GK_NAME || naam === CAPTAIN) return;
  let nu = players.find(p => p.team === 0 && p.name === naam);
  if (!nu) {
    nu = players.find(p => p.team === 0 && p.name === CAPTAIN);
    if (!nu) return;
    setPlayerName(nu, naam);
  }
  const oude = players.find(p => p.team === 0 && p.name === CAPTAIN);
  CAPTAIN = naam;
  if (capBandMesh && oude && oude !== nu) oude.mesh.userData.armL.remove(capBandMesh);
  nu.mesh.userData.armL.add(capBandMesh);
  captText();
  controlled = nu;
}
function setKeeper(naam) {
  if (!naam || naam === GK_NAME) return;
  const gk = players.find(p => p.team === 0 && p.isGK);
  if (!gk) return;
  const out = players.find(p => p.team === 0 && !p.isGK && p.name === naam);
  if (out) setPlayerName(out, GK_NAME);
  setPlayerName(gk, naam);
  GK_NAME = naam;
  if (CAPTAIN === naam) {
    const cand = players.find(p => p.team === 0 && !p.isGK);
    if (cand) setCaptain(cand.name);
  }
  captText();
  buildChips();
}
const capPick = document.getElementById('cappick');
const gkPick = document.getElementById('gkpick');
let buildChips = () => {};
if (capPick) {
  buildChips = () => {
    capPick.innerHTML = '';
    for (const nm of SQUAD) {
      if (nm === GK_NAME) continue;
      const chip = document.createElement('span');
      chip.className = 'chip' + (nm === CAPTAIN ? ' sel' : '');
      chip.textContent = nm.toUpperCase();
      chip.addEventListener('click', () => {
        setCaptain(nm);
        for (const c of capPick.querySelectorAll('.chip')) c.classList.toggle('sel', c.textContent === CAPTAIN.toUpperCase());
      });
      capPick.appendChild(chip);
    }
  };
  buildChips();
}
if (gkPick) {
  for (const nm of ['Robin', 'Yahya']) {
    const chip = document.createElement('span');
    chip.className = 'chip' + (nm === GK_NAME ? ' sel' : '');
    chip.textContent = nm.toUpperCase();
    chip.addEventListener('click', () => {
      setKeeper(nm);
      for (const c of gkPick.querySelectorAll('.chip')) c.classList.toggle('sel', c.textContent === GK_NAME.toUpperCase());
    });
    gkPick.appendChild(chip);
  }
}

function setBanner(text, ms, cls) {
  ui.banner.textContent = text;
  ui.banner.classList.remove('goal', 'away');
  if (cls) ui.banner.classList.add(...cls.split(' '));
  ui.banner.classList.add('show');
  state.bannerT = ms / 1000;
}

function resetKickoff() {
  for (const p of players) {
    p.pos.copy(p.home);
    p.vel.set(0, 0, 0);
    p.kickCd = 0;
  }
  ball.pos.set(0, BALL_R, 0);
  ball.vel.set(0, 0, 0);
  ball.owner = null;
  for (const p of players) {
    p.sinBin = 0;
    p.stamina = 1;
    p.mesh.visible = true;
  }
  state.cardPending = 0;
  state.kickFreeze = 1.5;
  camState.seq = null; camState.snap = true;
  const k = state.kickTeam;
  const kicker = players.find(p => p.team === k && (k === 0 ? p.name === CAPTAIN : p.idx === 5));
  if (kicker) {
    kicker.pos.set(0.6 * (k === 0 ? 1 : -1), 0, -1.2 * (k === 0 ? 1 : -1));
    ball.owner = kicker;
  }
  lastTouchTeam = k;
  const medek = players.find(p => p.team === k && !p.isGK && p !== kicker && (k === 0 || p.idx === 6));
  if (medek) medek.pos.set(-1.8 * (k === 0 ? 1 : -1), 0, -0.8 * (k === 0 ? 1 : -1));
  controlled = players.find(p => p.team === 0 && p.name === CAPTAIN);
}

ui.startBtn.addEventListener('click', () => {
  initAudio();
  ui.overlay.classList.add('hidden');
  ui.finalScore.style.display = 'none';
  state.phase = 'play';
  state.score = [0, 0]; state.half = 1; state.clock = 0; state.kickTeam = 0;
  state.stats = { poss: [0, 0], shots: [0, 0], fouls: [0, 0], cards: [0, 0] };
  resetKickoff();
  sfxWhistle(false);
  sfxAnthem();
  setBanner('AFTRAP!', 1400);
  showMatchcard();
  say('Welkom in het Mijnstadion voor de wedstrijd van Houthalen onder twaalf! Aftrap!');
});

/* ================= SPELER WISSELEN ================= */
function switchPlayer(manual) {
  const cand = players.filter(p => p.team === 0 && !p.isGK && p.sinBin <= 0);
  cand.sort((a, b) => a.pos.distanceTo(ball.pos) - b.pos.distanceTo(ball.pos));
  if (manual) {
    const others = cand.filter(p => p !== controlled);
    if (others.length) {
      controlled = others[0];
      if (comCd <= 0) {
        controlled.lastHeard = performance.now();
        const eigen = comZelf(controlled.name);
        say(eigen && Math.random() < 0.5 ? [eigen] : [controlled.name + '!'], true);
        comCd = 5;
      }
    }
  } else {
    if (!ball.owner || ball.owner.team !== 0) {
      if (cand[0] !== controlled && (!controlled || cand[0].pos.distanceTo(ball.pos) < controlled.pos.distanceTo(ball.pos) - 1.0))
        controlled = cand[0];
    }
  }
}

/* ================= ACTIES ================= */
function kickBall(p, dir, power, lift, curl) {
  ball.owner = null;
  ball.vel.copy(dir).normalize().multiplyScalar(power);
  ball.vel.y = lift;
  ball.spin = curl || 0;
  p.kickCd = 0.55;
  p.kickAnim = 0.32;
  lastTouchTeam = p.team;
  lastKicker = p;
  sfxKick(power);
}

function goalCenter(team) { return new THREE.Vector3(0, 0, team === 0 ? FIELD.hl : -FIELD.hl); }

function userShoot(power) {
  const p = controlled;
  if (state.phase !== 'play' || ball.owner !== p) return;
  const gc = goalCenter(0);
  const target = new THREE.Vector3(THREE.MathUtils.clamp(p.pos.x * 0.25, -1.8, 1.8), 0, gc.z);
  const dir = target.sub(p.pos);
  dir.y = 0;
  const wx = touch.active ? touch.y : (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) - (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0);
  const wz = touch.active ? touch.x : (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0) - (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0);
  const dl = dir.length() || 1;
  const curl = ((wx * dir.z - wz * dir.x) / dl) * 7;
  const pw = 16 + power * 15;
  kickBall(p, dir, pw, 2 + power * 3.6, curl);
  state.stats.shots[0]++;
  sinceShot = 0;
  p.facing.copy(dir).normalize();
}

function userSlideTackle() {
  if (state.phase !== 'play' || slideCd > 0) return;
  const carrier = ball.owner && ball.owner.team !== 0 ? ball.owner : null;
  if (!carrier) { slideCd = 0.4; return; }
  const d = controlled.pos.distanceTo(carrier.pos);
  if (d > 2.6) { slideCd = 0.4; return; }
  slideCd = 1.9;
  controlled.kickAnim = 0.4;
  sfxKick(12);
  if (d < 1.5 && Math.random() < 0.62) {
    ball.owner = null;
    ball.vel.set((Math.random() - 0.5) * 3, 1 + Math.random(), 2.5 + Math.random() * 3);
    lastTouchTeam = 0;
    lastKicker = controlled;
    controlled.kickCd = 0.3;
  }
}

function worldMove() {
  if (touch.active) return { x: touch.y, z: touch.x };
  return { x: (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) - (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0),
    z: (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0) - (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0) };
}

function userPass(power) {
  const p = controlled;
  if (state.phase !== 'play' || ball.owner !== p) return;
  const mate = bestPassTarget(p);
  if (!mate) return;
  const target = mate.pos.clone().addScaledVector(mate.vel, 0.45);
  const dir = target.sub(p.pos); dir.y = 0;
  const d = dir.length();
  const pw = THREE.MathUtils.clamp(d * 0.62 + 7, 11, 18) * (1 + (power || 0) * 1.1);
  const t = d / pw;
  kickBall(p, dir, pw, d > 11 ? 4.905 * t * 0.45 : 0.2);
  passTarget = mate;
}

function userThrough(power) {
  const p = controlled;
  if (state.phase !== 'play' || ball.owner !== p) return;
  const mv = worldMove();
  const aimLen = Math.hypot(mv.x, mv.z);
  let best = null, bs = -1e9, btgt = null;
  for (const m of players) {
    if (m.team !== 0 || m === p || m.isGK || m.sinBin > 0) continue;
    const ax = m.pos.x + m.vel.x * 0.7;
    const az = m.pos.z + m.vel.z * 0.7 + 5.5;
    if (Math.abs(ax) > FIELD.hw - 1 || Math.abs(az) > FIELD.hl - 0.7) continue;
    const d0 = Math.hypot(p.pos.x - ax, p.pos.z - az);
    if (d0 < 4.7 || d0 > 28) continue;
    if (az - p.pos.z < 1.3) continue;
    let s = (az - p.pos.z) * 0.09;
    let space = 25;
    for (const o of players) {
      if (o.team === 0) continue;
      const od = o.pos.distanceToSquared(m.pos);
      if (od < space) space = od;
    }
    s += Math.min(space, 12) * 0.13;
    if (aimLen > 0.2) {
      const tx = (ax - p.pos.x) / d0, tz = (az - p.pos.z) / d0;
      s += ((tx * mv.x + tz * mv.z) / aimLen) * 1.6;
    }
    if (s > bs) { bs = s; best = m; btgt = new THREE.Vector3(ax, 0, az); }
  }
  if (!best) return;
  const dir = btgt.clone().sub(p.pos); dir.y = 0;
  const d = dir.length() || 1;
  const pw = THREE.MathUtils.clamp(d * 0.7 + 9, 14, 23) * (0.85 + power * 0.3);
  const t = d / pw;
  kickBall(p, dir, pw, d > 13 ? 4.905 * t * 0.35 : 0.15);
  passTarget = best;
  p.facing.copy(dir).normalize();
}

function userLob(power) {
  const p = controlled;
  if (state.phase !== 'play' || ball.owner !== p) return;
  let best = null, bs = -1e9, btgt = null;
  for (const m of players) {
    if (m.team !== 0 || m === p || m.isGK || m.sinBin > 0) continue;
    const ax = m.pos.x + m.vel.x * 0.7;
    const az = m.pos.z + m.vel.z * 0.7 + 7.3;
    if (Math.abs(ax) > FIELD.hw - 1 || Math.abs(az) > FIELD.hl - 0.7) continue;
    const d0 = Math.hypot(p.pos.x - ax, p.pos.z - az);
    if (d0 < 6 || d0 > 30) continue;
    let s = (az - p.pos.z) * 0.09;
    let space = 25;
    for (const o of players) {
      if (o.team === 0) continue;
      const od = o.pos.distanceToSquared(m.pos);
      if (od < space) space = od;
    }
    s += Math.min(space, 12) * 0.13;
    if (s > bs) { bs = s; best = m; btgt = new THREE.Vector3(ax, 0, az); }
  }
  if (!best) return;
  const dir = btgt.clone().sub(p.pos); dir.y = 0;
  const d = dir.length() || 1;
  const pw = THREE.MathUtils.clamp(d * 0.5 + 9, 13, 21) * (0.85 + power * 0.3);
  const t = d / pw;
  kickBall(p, dir, pw, 4.905 * t * 1.15);
  passTarget = best;
  p.facing.copy(dir).normalize();
}

function bestPassTarget(p) {
  let best = null, bestScore = -1e9;
  const gc = goalCenter(p.team);
  for (const m of players) {
    if (m.team !== p.team || m === p) continue;
    const d = m.pos.distanceTo(p.pos);
    if (d < 3.5 || d > 22) continue;
    const toMate = m.pos.clone().sub(p.pos).normalize();
    const toGoal = gc.clone().sub(p.pos).normalize();
    let score = toMate.dot(toGoal) * 6 - d * 0.09;
    for (const o of players) {
      if (o.team === p.team) continue;
      const toO = o.pos.clone().sub(p.pos);
      const proj = toO.dot(toMate);
      if (proj > 0 && proj < d) {
        const perp = toO.clone().sub(toMate.clone().multiplyScalar(proj)).length();
        if (perp < 1.6) score -= 6;
      }
    }
    let space = 20;
    for (const o of players) {
      if (o.team === p.team) continue;
      const od = o.pos.distanceToSquared(m.pos);
      if (od < space) space = od;
    }
    score += Math.min(space, 9) * 0.09;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return best;
}

/* ================= TACKLES + OVERTREDINGEN ================= */
function tryTackles(dt) {
  if (state.phase !== 'play') return;
  const p = ball.owner;
  if (!p || p.isGK) return;
  for (const o of players) {
    if (o.team === p.team || o.kickCd > 0 || o.sinBin > 0) continue;
    const d = o.pos.distanceTo(p.pos);
    if (d >= 1.15 || Math.random() >= 1.8 * dt) continue;
    const fromBehind = o.vel.dot(p.facing) > 1.0;
    const roll = Math.random();
    const winCut = fromBehind ? 0.72 : 0.80;
    const foulCut = fromBehind ? 0.88 : 0.96;
    if (roll < winCut) {
      ball.owner = o;
      lastTouchTeam = o.team;
      o.kickCd = 0.35;
      p.kickCd = 0.7;
      p.vel.multiplyScalar(0.4);
      if (o.team === 0 && !o.isGK) controlled = o;
    } else if (roll < foulCut) {
      o.kickCd = 0.9;
    } else {
      foul(o, p, fromBehind && o.vel.length() > 7.5);
    }
    break;
  }
}

function foul(offender, victim, hard) {
  const atk = victim.team;
  lastTouchTeam = atk;
  offender.kickCd = 1.2;
  offender.vel.multiplyScalar(0.3);
  state.stats.fouls[offender.team]++;
  const ownGoalZ = offender.team === 0 ? -FIELD.hl : FIELD.hl;
  const sideZ = Math.sign(ownGoalZ);
  const inOwnBox = Math.abs(victim.pos.x) < 11 &&
    Math.sign(victim.pos.z) === sideZ &&
    Math.abs(victim.pos.z) > FIELD.hl - 12;
  sfxWhistle(false);
  let hold = 1.4;
  if (inOwnBox) {
    hold = 1.8;
    const spotZ = sideZ * (FIELD.hl - 8);
    setRestart('\u26bd PENALTY!', nearestFieldPlayer(atk, 0, spotZ), 0, spotZ, hold, 1700);
    say(atk === 0 ? ['PENALTY voor Houthalen!'] : ['Penalty voor Blauw-Wit, zware overtreding.'], atk === 0);
  } else {
    setRestart('VRIJE TRAP!', nearestFieldPlayer(atk, victim.pos.x, victim.pos.z),
      victim.pos.x, victim.pos.z, hold, 1300);
    say(atk === 0 ? ['Vrije trap voor Houthalen.', 'Overtreding, vrije trap voor de groenen.'] : ['Vrije trap voor Blauw-Wit.'], false);
  }
  if (hard && !offender.isGK) {
    offender.sinBin = 25;
    say(['Gele kaart! Dat is een tijdstraf van vijfentwintig seconden.'], false);
    state.stats.cards[offender.team]++;
    state.cardText = '\ud83d\udfe8 GELE KAART \u2014 25s TIJDSTRAF!';
    state.cardPending = hold * 0.85;
    if (offender === controlled) {
      const cand = players.filter(q => q.team === 0 && !q.isGK && q.sinBin <= 0 && q !== offender);
      cand.sort((a, b) => a.pos.distanceTo(ball.pos) - b.pos.distanceTo(ball.pos));
      if (cand[0]) controlled = cand[0];
    }
  }
}

/* ================= HERSTARTS ================= */
function nearestFieldPlayer(team, x, z) {
  let best = null, bd = 1e9;
  for (const p of players) {
    if (p.team !== team || p.isGK || p.sinBin > 0) continue;
    const d = (p.pos.x - x) * (p.pos.x - x) + (p.pos.z - z) * (p.pos.z - z);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

function setRestart(label, taker, x, z, hold = 1.2, bannerMs = 1100) {
  state.phase = 'restart';
  state.restartT = hold;
  passTarget = null;
  gkDive = null;
  ball.owner = null;
  ball.vel.set(0, 0, 0);
  ball.pos.set(
    THREE.MathUtils.clamp(x, -FIELD.hw + 0.4, FIELD.hw - 0.4), BALL_R,
    THREE.MathUtils.clamp(z, -FIELD.hl + 0.4, FIELD.hl - 0.4)
  );
  if (taker) {
    taker.pos.set(ball.pos.x, 0, ball.pos.z);
    taker.vel.set(0, 0, 0);
    ball.owner = taker;
    lastTouchTeam = taker.team;
    if (taker.team === 0 && !taker.isGK) controlled = taker;
    for (const o of players) {
      if (o.team === taker.team || o.sinBin > 0) continue;
      const dx = o.pos.x - ball.pos.x, dz = o.pos.z - ball.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 5) {
        const nx = d > 0.01 ? dx / d : 1, nz = d > 0.01 ? dz / d : 0;
        o.pos.x = THREE.MathUtils.clamp(ball.pos.x + nx * 5, -FIELD.hw + 0.3, FIELD.hw - 0.3);
        o.pos.z = THREE.MathUtils.clamp(ball.pos.z + nz * 5, -FIELD.hl + 0.3, FIELD.hl - 0.3);
        o.vel.set(0, 0, 0);
      }
    }
  }
  state.cardPending = 0;
  state.kickFreeze = 0.6;
  setBanner(label, bannerMs);
}

function handleOut() {
  const b = ball.pos;

  if (Math.abs(b.z) > FIELD.hl + BALL_R) {
    const side = Math.sign(b.z);
    const defTeam = side === 1 ? 1 : 0;
    const atkTeam = 1 - defTeam;
    const inMouth = Math.abs(b.x) < FIELD.goalHW;
    if (inMouth && b.y < FIELD.goalH) return;
    if (lastTouchTeam === defTeam) {
      const cx = (b.x >= 0 ? 1 : -1) * (FIELD.hw - 0.8);
      const cz = side * (FIELD.hl - 0.8);
      if (Math.abs(b.x) < FIELD.goalHW + 1.4 && b.y < FIELD.goalH + 1.2) {
        say(['Ooooh! Net naast!', 'Nauwelijks naast! Wat een kans!', 'Net langs de paal!'], true);
      }
      setRestart('CORNER!', nearestFieldPlayer(atkTeam, cx, cz), cx, cz);
    } else {
      const gk = players.find(p => p.team === defTeam && p.isGK);
      if (Math.abs(b.x) < FIELD.goalHW + 1.4 && b.y < FIELD.goalH + 1.2) {
        say(['Over de lat! Dat was dichtbij!', 'Net te hoog!'], true);
      }
      setRestart('DOELSCHOP', gk, 0, side * (FIELD.hl - 5));
    }
    return;
  }

  if (Math.abs(b.x) > FIELD.hw + BALL_R) {
    const team = 1 - lastTouchTeam;
    const px = Math.sign(b.x) * (FIELD.hw - 0.6);
    const pz = THREE.MathUtils.clamp(b.z, -FIELD.hl + 2, FIELD.hl - 2);
    setRestart('INWORP', nearestFieldPlayer(team, px, pz), px, pz);
  }
}

/* ================= AI ================= */
function nearestToBall(team, excludeGK) {
  let best = null, bd = 1e9;
  for (const p of players) {
    if (p.team !== team) continue;
    if (excludeGK && p.isGK) continue;
    const d = p.pos.distanceTo(ball.pos);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

function aiUpdate(p, dt) {
  const myTeamHasBall = ball.owner && ball.owner.team === p.team;
  const oppHasBall = ball.owner && ball.owner.team !== p.team;
  let target;

  if (p.isGK) { aiGK(p, dt); return; }

  if (state.kickFreeze > 0 && ball.owner && ball.owner.team !== p.team) {
    moveToward(p, p.home, dt, 0.9);
    return;
  }

  if (passTarget === p && !ball.owner) {
    const t = ball.pos.clone().addScaledVector(ball.vel, 0.35);
    t.y = 0;
    moveToward(p, t, dt, 1.0);
    return;
  }

  let chaser = null, chaser2 = null;
  {
    let d1 = 1e9, d2 = 1e9;
    for (const q of players) {
      if (q.team !== p.team || q.isGK || q.sinBin > 0) continue;
      const d = q.pos.distanceTo(ball.pos);
      if (d < d1) { d2 = d1; chaser2 = chaser; d1 = d; chaser = q; }
      else if (d < d2) { d2 = d; chaser2 = q; }
    }
  }

  if (ball.owner === p) {
    const gc = goalCenter(p.team);
    const distGoal = p.pos.distanceTo(gc);
    let nearestOpp = null, nod = 1e9;
    for (const o of players) {
      if (o.team === p.team) continue;
      const d = o.pos.distanceTo(p.pos);
      if (d < nod) { nod = d; nearestOpp = o; }
    }
    const urg = THREE.MathUtils.clamp((sinceShot - 12) / 8, 0, 1);
    if (distGoal < 16 + 6 * urg && Math.abs(p.pos.x) < 12 &&
        (Math.random() < TUNE.shotRate * (1 + urg) * dt || (urg >= 1 && distGoal < 22))) {
      const target2 = new THREE.Vector3(THREE.MathUtils.clamp(p.pos.x * 0.3 + (Math.random() - 0.5) * 2.4, -2, 2), 0, gc.z);
      const dir = target2.clone().sub(p.pos); dir.y = 0;
      const flat = dir.length() || 1;
      const speed = THREE.MathUtils.clamp(21 + flat * 0.28 + Math.random() * 3, 22, 30);
      const t = flat / speed;
      const aimY = 0.35 + Math.random() * 0.9;
      const vy = (aimY - ball.pos.y) / t + 4.905 * t * 0.8;
      kickBall(p, dir, speed, vy, (Math.random() - 0.5) * 9);
      state.stats.shots[p.team]++;
      sinceShot = 0;
      scheduleGkDive(p, target2, vy, t);
      return;
    }
    if (nod < 2.8 && Math.random() < TUNE.passRate * (1 + urg) * dt) {
      const mate = bestPassTarget(p);
      if (mate) {
        const tgt = mate.pos.clone().addScaledVector(mate.vel, 0.45);
        const dir = tgt.sub(p.pos); dir.y = 0;
        const d = dir.length();
        const pw = THREE.MathUtils.clamp(d * 0.62 + 7, 11, 18);
        const t = d / pw;
        kickBall(p, dir, pw, d > 11 ? 4.905 * t * 0.45 : 0.2);
        passTarget = mate;
        return;
      }
    }
    const dir = gc.clone().sub(p.pos); dir.y = 0; dir.normalize();
    if (nearestOpp && nod < 3.5) {
      const away = p.pos.clone().sub(nearestOpp.pos); away.y = 0; away.normalize();
      dir.add(away.multiplyScalar(0.7)).normalize();
    }
    target = p.pos.clone().add(dir.multiplyScalar(4));
  } else if (p === chaser && (!myTeamHasBall || ball.pos.distanceTo(p.home) < 24)) {
    target = ball.pos.clone();
    if (ball.owner) target.add(ball.owner.vel.clone().multiplyScalar(0.25));
    if (oppHasBall) target.z += (p.team === 0 ? -0.6 : 0.6);
  } else if ((!ball.owner || oppHasBall) && p === chaser2 &&
    (p.team === 0 ? ball.pos.z < 5 : ball.pos.z > -5) && p.pos.distanceTo(ball.pos) < 3.0) {
    if (ball.owner) {
      const ownGoal = goalCenter(1 - p.team);
      target = ball.pos.clone().lerp(ownGoal, 0.3);
    } else {
      target = ball.pos.clone();
    }
  } else {
    const atk = p.team === 0 ? 1 : -1;
    target = p.home.clone();
    target.x += (ball.pos.x - target.x) * 0.45;
    target.z += (ball.pos.z - target.z) * 0.4;

    if (myTeamHasBall) {
      target.z += atk * TUNE.push;
      if (p.idx === 4 || p.idx === 6) target.x += Math.sign(p.home.x || 1) * 3.5;
      if (p.idx === 7) {
        const lo = Math.min(atk * (FIELD.hl - 16), atk * (FIELD.hl - 4));
        const hi = Math.max(atk * (FIELD.hl - 16), atk * (FIELD.hl - 4));
        target.z = THREE.MathUtils.clamp(target.z, lo, hi);
      }
      let opp = null, od = 1e9;
      for (const o of players) {
        if (o.team === p.team) continue;
        const d = o.pos.distanceTo(target);
        if (d < od) { od = d; opp = o; }
      }
      if (opp && od < 4.5) {
        const away = target.clone().sub(opp.pos); away.y = 0;
        if (away.lengthSq() < 0.01) away.set(1, 0, 0);
        away.normalize();
        target.addScaledVector(away, 5 - od);
      }
    } else if (oppHasBall) {
      target.z -= atk * 2.5;
    }

    target.x = THREE.MathUtils.clamp(target.x, -FIELD.hw + 1, FIELD.hw - 1);
    target.z = THREE.MathUtils.clamp(target.z, -FIELD.hl + 1, FIELD.hl - 1);
  }

  moveToward(p, target, dt, oppHasBall && (p === chaser || p === chaser2) ? TUNE.chase : 0.92);
}

function scheduleGkDive(shooter, aim, vy, t) {
  const gk = players.find(q => q.team !== shooter.team && q.isGK);
  if (!gk) return;
  const flat = gk.pos.distanceTo(aim);
  const saveP = THREE.MathUtils.clamp(0.52 + (flat - 8) * 0.022 -
    (Math.abs(aim.x) / 2.4) * 0.32 - (vy > 2.6 ? 0.12 : 0), 0.15, 0.85);
  gkDive = { gk, t: Math.max(0, t - 0.42), willSave: Math.random() < saveP, aimX: aim.x };
}

function aiGK(p, dt) {
  if (gkDive && gkDive.gk === p) {
    gkDive.t -= dt;
    if (gkDive.t <= 0) {
      p.diveX = gkDive.willSave ? THREE.MathUtils.clamp(gkDive.aimX, -2.4, 2.4) : -Math.sign(gkDive.aimX || 1) * 1.6;
      p.diveT = 0.9;
      gkDive = null;
    }
  }
  const lineZ = p.team === 0 ? -FIELD.hl + 1.2 : FIELD.hl - 1.2;
  const target = new THREE.Vector3(THREE.MathUtils.clamp(ball.pos.x * 0.35, -2.0, 2.0), 0, lineZ);
  if (p.diveT > 0) {
    p.diveT -= dt;
    target.x = p.diveX;
    moveToward(p, target, dt, 1.35);
    return;
  }
  const ballNear = ball.pos.distanceTo(new THREE.Vector3(0, 0, lineZ));
  if ((!ball.owner || ball.owner.team !== p.team) && ballNear < 11 && Math.abs(ball.pos.z - lineZ) < 12) {
    target.copy(ball.pos);
  }
  moveToward(p, target, dt, 1.0);

  if (ball.owner === p) {
    p.gkHold = (p.gkHold || 0) + dt;
    if (p.gkHold > 1.1) {
      p.gkHold = 0;
      if (Math.random() < 0.35) {
        let best = null, bs = -1e9, btgt = null;
        const adir = p.team === 0 ? 1 : -1;
        for (const m of players) {
          if (m.team !== p.team || m === p || m.isGK || m.sinBin > 0) continue;
          const tgt = m.pos.clone().addScaledVector(m.vel, 0.6);
          tgt.z += adir * 3.3;
          const d = p.pos.distanceTo(tgt);
          if (d < 8 || d > 30.5) continue;
          let s = (tgt.z - p.pos.z) * adir * 0.05;
          let space = 20;
          for (const o of players) {
            if (o.team === p.team) continue;
            space = Math.min(space, o.pos.distanceToSquared(tgt));
          }
          s += Math.min(space, 10) * 0.08;
          if (s > bs) { bs = s; best = m; btgt = tgt; }
        }
        if (best) {
          const dir = btgt.clone().sub(p.pos); dir.y = 0;
          const d = dir.length();
          const pw = THREE.MathUtils.clamp(d * 0.5 + 8, 14, 22);
          const t = d / pw;
          kickBall(p, dir, pw, 4.905 * t * 0.75);
          passTarget = best;
          return;
        }
      }
      const mate = bestPassTarget(p) || nearestToBall(p.team, true);
      if (mate) {
        const dir = mate.pos.clone().sub(p.pos); dir.y = 0;
        const d = dir.length();
        const pw = THREE.MathUtils.clamp(d * 0.62 + 7, 11, 18);
        const t = d / pw;
        kickBall(p, dir, pw, d > 11 ? 4.905 * t * 0.45 : 0.2);
        passTarget = mate;
      }
    }
  } else p.gkHold = 0;
}

function moveToward(p, target, dt, speedMul) {
  const dir = target.clone().sub(p.pos); dir.y = 0;
  const d = dir.length();
  if (d > 0.15) dir.normalize();
  const sp = p.speed * speedMul * Math.min(1, d / 1.2);
  p.vel.lerp(dir.multiplyScalar(sp), Math.min(1, 8 * dt));
}

/* ================= HOOPLUS ================= */
function updatePlayers(dt) {
  for (const p of players) {
    p.kickCd = Math.max(0, p.kickCd - dt);

    if (p.sinBin > 0) {
      p.sinBin -= dt;
      p.vel.set(0, 0, 0);
      p.mesh.visible = false;
      if (p.sinBin <= 0) {
        p.pos.copy(p.home);
        p.vel.set(0, 0, 0);
        p.mesh.visible = true;
      }
      continue;
    }
    p.mesh.visible = true;

    if (state.phase === 'play') {
      if (p === controlled && performance.now() - lastInputT < 4000) {
        const ix = (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) + (keys['KeyS'] || keys['ArrowDown'] ? -1 : 0);
        const iz = (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0) + (keys['KeyA'] || keys['ArrowLeft'] ? -1 : 0);
        let sprint = keys['ShiftLeft'] || keys['ShiftRight'] || touch.sprint || pad.sprint;
        const wish = new THREE.Vector3(ix, 0, iz);
        if (touch.active) wish.set(touch.y, 0, touch.x);
        if (pad.mag > 0.01) wish.set(pad.sy, 0, pad.sx);
        const moving = wish.lengthSq() > 0.01;
        if (sprint && moving && p.stamina > 0.02) {
          p.stamina = Math.max(0, p.stamina - 0.22 * dt);
        } else {
          sprint = false;
          p.stamina = Math.min(1, p.stamina + 0.1 * dt);
        }
        if (wish.lengthSq() > 1) wish.normalize();
        const sp = p.speed * (sprint ? 1.32 : 1);
        p.vel.lerp(wish.multiplyScalar(sp), Math.min(1, 10 * dt));
      } else {
        aiUpdate(p, dt);
      }
    } else {
      p.vel.multiplyScalar(0.9);
    }

    p.pos.addScaledVector(p.vel, dt);
    p.pos.x = THREE.MathUtils.clamp(p.pos.x, -FIELD.hw + 0.3, FIELD.hw - 0.3);
    p.pos.z = THREE.MathUtils.clamp(p.pos.z, -FIELD.hl + 0.3, FIELD.hl - 0.3);

    if (p.vel.lengthSq() > 0.4) {
      p.facing.lerp(p.vel.clone().normalize(), Math.min(1, 10 * dt)).normalize();
    }
  }

  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i], b = players[j];
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
      const d2 = dx * dx + dz * dz;
      const minD = 0.55;
      if (d2 < minD * minD && d2 > 1e-6) {
        const d = Math.sqrt(d2), push = (minD - d) / 2;
        const nx = dx / d, nz = dz / d;
        a.pos.x -= nx * push; a.pos.z -= nz * push;
        b.pos.x += nx * push; b.pos.z += nz * push;
      }
    }
  }

  for (const p of players) {
    if (p.sinBin > 0) { p.contact.visible = false; continue; }
    p.mesh.position.set(p.pos.x, 0, p.pos.z);
    p.mesh.rotation.y = Math.atan2(p.facing.x, p.facing.z);
    p.contact.position.set(p.pos.x, 0.012, p.pos.z);
    p.contact.visible = true;
    const sp = p.vel.length();
    const w = Math.min(1, Math.max(0, (sp - 0.35) / 0.9));
    p.idleT += dt;
    p.runPhase += dt * (2.6 + sp * 1.8) * w;
    const u = p.mesh.userData;
    const A = w * Math.min(0.92, sp * 0.15);
    const s = Math.sin(p.runPhase), c = Math.cos(p.runPhase);
    let hipL = -s * A, hipR = s * A;
    let kneeL = w * (0.22 + A * (0.4 + 1.15 * Math.max(0, c)));
    let kneeR = w * (0.22 + A * (0.4 + 1.15 * Math.max(0, -c)));
    if (p.kickAnim > 0) {
      p.kickAnim -= dt;
      const t = 1 - Math.max(0, p.kickAnim) / 0.32;
      hipR = 0.9 - 2.3 * t;
      kneeR = 0.3 + 1.5 * (1 - t) * (1 - t);
    }
    if (p.celebrate > 0) {
      p.celebrate -= dt;
      u.hipL.rotation.x = 0; u.hipR.rotation.x = 0;
      u.kneeL.rotation.x = 0.15; u.kneeR.rotation.x = 0.15;
      u.armL.rotation.x = -2.7; u.armR.rotation.x = -2.7;
      u.elbL.rotation.x = u.elbR.rotation.x = -0.15;
      u.torso.rotation.x = -0.08;
      u.torso.rotation.z = 0;
      p.mesh.position.y = Math.abs(Math.sin(p.celebrate * 9)) * 0.16;
      p.mesh.rotation.x = 0;
      continue;
    }
    u.hipL.rotation.x = hipL;
    u.hipR.rotation.x = hipR;
    u.kneeL.rotation.x = kneeL;
    u.kneeR.rotation.x = kneeR;
    u.armL.rotation.x = s * A * 0.85;
    u.armR.rotation.x = -s * A * 0.85;
    u.elbL.rotation.x = u.elbR.rotation.x = -(0.45 + 0.75 * w);
    u.torso.rotation.x = w * Math.min(0.1, sp * 0.012) + (1 - w) * Math.sin(p.idleT * 1.7) * 0.015;
    u.torso.rotation.z = s * w * 0.045;
    p.mesh.position.y = w * Math.abs(Math.sin(p.runPhase)) * Math.min(0.06, sp * 0.012);
    p.mesh.rotation.x = w * Math.min(0.12, sp * 0.014);
  }
}

/* ---------- bal-fysica: kwadratische luchtweerstand, effect, houtwerk ---------- */
const DRAG_K = 0.0125, MAGNUS_K = 0.05, MAGNUS_MAX = 22;
const POST_R = 0.07, WOOD_E = 0.72, ROLL_DECEL = 3.2;
const MAX_SPEED = 46, SPIN_KEEP_BOUNCE = 0.62, YAW_GRASS_LAMBDA = 3.5;
function stepBallFree(h) {
  ball.vel.y -= G * h;
  const sp = ball.vel.length();
  if (sp > MAX_SPEED) ball.vel.multiplyScalar(MAX_SPEED / sp);
  if (sp > 0.01) {
    const k = DRAG_K * sp;
    ball.vel.x -= ball.vel.x * k * h;
    ball.vel.y -= ball.vel.y * k * h * 0.6;
    ball.vel.z -= ball.vel.z * k * h;
    if (ball.spin && ball.pos.y > 0.05) {
      let ax = MAGNUS_K * ball.spin * ball.vel.z;
      let az = -MAGNUS_K * ball.spin * ball.vel.x;
      const m = Math.hypot(ax, az);
      if (m > MAGNUS_MAX) { ax *= MAGNUS_MAX / m; az *= MAGNUS_MAX / m; }
      ball.vel.x += ax * h; ball.vel.z += az * h;
      ball.spin *= Math.max(0, 1 - 0.2 * h);
    }
  }
  ball.pos.addScaledVector(ball.vel, h);
  collideWoodwork();
  if (ball.pos.y < BALL_R) {
    ball.pos.y = BALL_R;
    const hs = Math.hypot(ball.vel.x, ball.vel.z);
    if (ball.vel.y < -0.75) {
      ball.vel.y = -ball.vel.y * 0.62;
      const slip = Math.max(0, hs - Math.abs(ball.spin || 0) * BALL_R);
      ball.spin = (ball.spin || 0) * SPIN_KEEP_BOUNCE +
        Math.sign(ball.vel.x || 1) * Math.min(30, slip * 0.42);
    } else ball.vel.y = 0;
    if (hs > 0.001) {
      const drop = ROLL_DECEL * h;
      const f = hs <= drop ? 0 : (hs - drop) / hs;
      ball.vel.x *= f; ball.vel.z *= f;
    }
    if (ball.spin) ball.spin *= Math.max(0, 1 - YAW_GRASS_LAMBDA * h);
    if (Math.hypot(ball.vel.x, ball.vel.z) < 0.15) { ball.vel.x = 0; ball.vel.z = 0; }
  }
}
function collideWoodwork() {
  const p = ball.pos;
  if (Math.abs(p.z) < FIELD.hl - 1 || Math.abs(p.z) > FIELD.hl + FIELD.goalDepth + 1) return;
  const sz = Math.sign(p.z) || 1, gz = sz * FIELD.hl;
  const rr = BALL_R + POST_R;
  if (p.y < FIELD.goalH + rr) {
    for (const px of [-FIELD.goalHW, FIELD.goalHW]) {
      const dx = p.x - px, dz = p.z - gz;
      const d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && d2 > 1e-8) {
        const d = Math.sqrt(d2), nx = dx / d, nz = dz / d;
        p.x = px + nx * rr; p.z = gz + nz * rr;
        const vn = ball.vel.x * nx + ball.vel.z * nz;
        if (vn < 0) {
          ball.vel.x -= (1 + WOOD_E) * vn * nx;
          ball.vel.z -= (1 + WOOD_E) * vn * nz;
          ball.spin *= 0.85;
          if (Math.abs(vn) > 3) sfxPost();
        }
      }
    }
  }
  if (Math.abs(p.x) < FIELD.goalHW + POST_R) {
    const dz = p.z - gz, dy = p.y - (FIELD.goalH + POST_R);
    const d2 = dz * dz + dy * dy;
    if (d2 < rr * rr && d2 > 1e-8) {
      const d = Math.sqrt(d2), nz = dz / d, ny = dy / d;
      p.z = gz + nz * rr; p.y = FIELD.goalH + POST_R + ny * rr;
      const vn = ball.vel.z * nz + ball.vel.y * ny;
      if (vn < 0) {
        ball.vel.z -= (1 + WOOD_E) * vn * nz;
        ball.vel.y -= (1 + WOOD_E) * vn * ny;
        ball.spin *= 0.85;
        if (Math.abs(vn) > 3) sfxPost();
      }
    }
  }
}

function updateBall(dt) {
  if (state.phase === 'menu' || state.phase === 'end') return;

  if (!ball.owner) {
    const bsp = ball.vel.length();
    for (const p of players) {
      if (p.kickCd > 0 || p.sinBin > 0) continue;
      if (ball.pos.y > 1.25) continue;
      if (bsp > 12 && p !== passTarget && !p.isGK) continue;
      const d = p.pos.distanceTo(ball.pos);
      const captureDist = 1.05;
      if (d < captureDist && bsp < 27) {
        if (p.isGK && bsp > 26) {
          ball.vel.multiplyScalar(-0.25);
          ball.vel.y = 3;
          p.kickCd = 0.3;
        } else {
          const prevTeam = lastTouchTeam;
          ball.owner = p;
          passTarget = null;
          lastTouchTeam = p.team;
          if (p.isGK && prevTeam !== p.team && comSaveCd <= 0) {
            comSaveCd = 8;
            say(['Wat een redding!', 'De keeper pakt hem! Prachtige stop!', 'Gered! Wat een keep!'], true);
            sfxClap(0.65);
          }
          if (p.team === 0 && !p.isGK) controlled = p;
          break;
        }
      }
    }
  }

  if (ball.owner) {
    const p = ball.owner;
    p.touchPhase = (p.touchPhase || 0) + (Math.hypot(p.vel.x, p.vel.z) * 2.0 + 2.0) * dt;
    const lead = 0.27 + 0.09 * Math.max(0, Math.sin(p.touchPhase));
    ball.pos.set(p.pos.x + p.facing.x * lead, BALL_R, p.pos.z + p.facing.z * lead);
    ball.vel.copy(p.vel);

    tryTackles(dt);
    checkGoal();
  } else {
    const steps = THREE.MathUtils.clamp(Math.ceil(ball.vel.length() * dt / 0.12), 1, 4);
    const h = dt / steps;
    for (let i = 0; i < steps; i++) stepBallFree(h);

    checkGoal();

    if (state.phase === 'play') {
      handleOut();
    } else {
      const inGoalMouth = Math.abs(ball.pos.x) < FIELD.goalHW;
      if (inGoalMouth && Math.abs(ball.pos.z) > FIELD.hl + 0.25 && Math.abs(ball.pos.z) < FIELD.hl + FIELD.goalDepth) {
        ball.vel.multiplyScalar(0.35);
        ball.pos.z = Math.sign(ball.pos.z) * Math.min(Math.abs(ball.pos.z), FIELD.hl + FIELD.goalDepth - 0.15);
        if (Math.abs(ball.pos.z) > FIELD.hl + 0.25) { ball.vel.z *= -0.15; }
      }
    }
  }

  ballMesh.position.copy(ball.pos);
  const rollSpeed = Math.hypot(ball.vel.x, ball.vel.z);
  if (!ball.owner && rollSpeed > 0.05) {
    rollAxis.set(ball.vel.z, 0, -ball.vel.x).normalize();
    ballMesh.rotateOnWorldAxis(rollAxis, rollSpeed * dt / (BALL_R * 1.3));
  }
  ballShadow.position.set(ball.pos.x, 0.012, ball.pos.z);
  const sh = THREE.MathUtils.clamp(1 - (ball.pos.y - BALL_R) / 6, 0.15, 1);
  ballShadow.scale.setScalar(0.7 + sh * 0.6);
  ballShadow.material.opacity = 0.32 * sh;
}

function checkGoal() {
  if (state.phase !== 'play') return;
  const z = ball.pos.z;
  if (Math.abs(z) > FIELD.hl + 0.3 && Math.abs(ball.pos.x) < FIELD.goalHW && ball.pos.y < FIELD.goalH) {
    const scorer = z > 0 ? 0 : 1;
    state.score[scorer]++;
    state.phase = 'celebrate';
    state.celebrate = 2.6;
    state.kickTeam = 1 - scorer;
    ball.vel.multiplyScalar(0.22);
    passTarget = null;
    gkDive = null;
    for (const p of players) if (p.team === scorer) p.celebrate = 2.6;
    sfxGoal(); sfxWhistle(false);
    scoreSnap.s0 = state.score[0]; scoreSnap.s1 = state.score[1];
    updateScoreScreens();
    const scorerTxt = (scorer === 0 && lastKicker && lastKicker.team === 0)
      ? `⚽ GOAL! HOUTHALEN VV — #${lastKicker.number}` : scorer === 0 ? '⚽ GOAL! HOUTHALEN VV!' : 'Goal Blauw-Wit…';
    setBanner(scorerTxt, 2400, scorer === 0 ? 'goal' : 'goal away');
    ui.score.classList.add('pop');
    setTimeout(() => ui.score.classList.remove('pop'), 700);
    if (camMode === 0) camState.seq = { phase: 'hold', t: 0,
      hero: (scorer === 0 && lastKicker && lastKicker.team === 0) ? lastKicker : null };
    if (scorer === 0) {
      const naam = (lastKicker && lastKicker.team === 0) ? lastKicker.name : null;
      const eigen = naam ? comZelf(naam) : null;
      say(naam ? [naam + '! GOOOOL! Wat een moment voor Houthalen!',
        'DOEL! ' + naam + ', prachtig! Het stadion gaat uit zijn dak!',
        eigen ? eigen + ' En nu scoort hij ook nog!' : 'Binnen! Fantastisch, ' + naam + '!']
        : ['Goool! Wat een moment voor Houthalen!', 'DOEL! Prachtig! Het stadion gaat uit zijn dak!', 'Binnen! Fantastisch voor de groenen!'], true);
    }
    else say(['Goal voor Blauw-Wit, helaas.', 'Houthalen moet hem incasseren, de bezoekers scoren.'], false);
    updateHUD();
  }
}

/* ================= HUD / Tijd ================= */
function updateHUD() {
  ui.score.textContent = `${state.score[0]} - ${state.score[1]}`;
  const m = Math.floor(state.clock / 60), s = Math.floor(state.clock % 60);
  ui.clock.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  ui.half.innerHTML = `${state.half}<span>${state.half === 1 ? 'E' : 'DE'} HELFT</span>`;
}

function updateMatch(dt) {
  if (state.phase === 'celebrate') {
    state.celebrate -= dt;
    crowdLevel = Math.min(1, crowdLevel + dt * 2.5);
    if (state.celebrate <= 0) {
      resetKickoff();
      state.phase = 'play';
      sfxWhistle(false);
    }
    return;
  }
  if (state.phase === 'restart') {
    state.restartT -= dt;
    if (state.restartT <= 0) state.phase = 'play';
    return;
  }
  if (state.phase !== 'play') return;

  state.kickFreeze = Math.max(0, state.kickFreeze - dt);
  state.clock += dt;
  sinceShot += dt;
  slideCd = Math.max(0, slideCd - dt);

  if (state.half === 1 && state.clock >= HALF_SECONDS) {
    state.half = 2; state.clock = 0; state.kickTeam = 1;
    resetKickoff();
    sfxWhistle(true);
    setBanner('RUST — 2e helft!', 2200);
    showMatchcard();
  } else if (state.half === 2 && state.clock >= HALF_SECONDS) {
    state.phase = 'end';
    sfxWhistle(true);
    const [a, b] = state.score;
    ui.banner.textContent = a > b ? '🏆 WINST!' : a < b ? 'Verloren…' : 'Gelijkspel';
    ui.banner.classList.add('show');
    ui.finalScore.style.display = 'block';
    const pt = state.stats.poss[0] + state.stats.poss[1];
    const p0 = pt > 1 ? Math.round(state.stats.poss[0] / pt * 100) : 50;
    ui.finalScore.textContent =
      `Houthalen VV ${a} - ${b} FC Blauw-Wit \u2022 balbezit ${p0}%-${100 - p0}%` +
      ` \u2022 schoten ${state.stats.shots[0]}-${state.stats.shots[1]}` +
      ` \u2022 overtredingen ${state.stats.fouls[0]}-${state.stats.fouls[1]}` +
      ` \u2022 kaarten ${state.stats.cards[0]}-${state.stats.cards[1]}`;
    ui.startBtn.textContent = 'NOG EEN KEER ▶';
    ui.overlay.classList.remove('hidden');
    say(a > b ? ['Einde van de wedstrijd! Winst voor Houthalen!'] : a < b ? ['Einde van de wedstrijd, helaas verloren.'] : ['Einde van de wedstrijd, gelijkspel.']);
  }
  updateHUD();
}

function updateBanner(dt) {
  if (state.cardPending > 0) {
    state.cardPending -= dt;
    if (state.cardPending <= 0) setBanner(state.cardText, 2000);
  }
  if (state.bannerT > 0) {
    state.bannerT -= dt;
    if (state.bannerT <= 0) ui.banner.classList.remove('show', 'goal', 'away');
  }
}

/* ================= CAMERA ================= */
/* ---------- tv-regie-rig: lens en tilt opgelost uit beeldcompositie ---------- */
const TV_Y = 8.4, TV_X = -34.5;
const TV_SPAN = 33, TV_SPAN_WIDE = 36, TV_SPAN_GOAL = 3;
const TV_DOLLY = 0.86, TV_DOLLY_MAX = 24, TV_PAN_MAX = 5;
const TV_ANCHOR = -1.0, TV_CROP_DEF = -18.2, TV_CROP_BALL = 1.0, TV_CROP_MAN = 0.9;
const HERO_Y = 2.45, HERO_DIST = 9.6, HERO_H = 1.75, HERO_FILL = 0.6, HERO_FEET = -0.78;
const GOAL_BACK = 6.4, GOAL_Y = 4.6, GOAL_ANCHOR = -0.46;

const camState = {
  pos: new THREE.Vector3(TV_X, TV_Y, 0), tgt: new THREE.Vector3(0, 1, 0), fov: 40,
  ballSm: new THREE.Vector3(0, 0.11, 0), velSm: new THREE.Vector3(),
  snap: true, seq: null, time: 0,
};
camera.position.copy(camState.pos);
camera.lookAt(camState.tgt);
const STAND_VOL = [
  { x0: -42, x1: -35, z0: -40, z1: 40, y0: -1, y1: 17.7 },
  { x0: 35, x1: 42, z0: -40, z1: 40, y0: -1, y1: 17.7 },
  { x0: -43.4, x1: -33.4, z0: -40, z1: 40, y0: 14.2, y1: 15.2 },
  { x0: 33.4, x1: 43.4, z0: -40, z1: 40, y0: 14.2, y1: 15.2 },
  { x0: -33, x1: 33, z0: -52.9, z1: -42.9, y0: -1, y1: 17.7 },
  { x0: -33, x1: 33, z0: 42.9, z1: 52.9, y0: -1, y1: 17.7 },
  { x0: -33, x1: 33, z0: -52.9, z1: -42.9, y0: 14.2, y1: 15.2 },
  { x0: -33, x1: 33, z0: 42.9, z1: 52.9, y0: 14.2, y1: 15.2 },
];
const camDes = { p: new THREE.Vector3(), t: new THREE.Vector3(), fov: 40 };
let replayA = Math.PI * 1.25;
const _camLead = new THREE.Vector3();
const CAM_NAMES = ['TV', 'DICHTBIJ', 'STADION', 'POORT', 'REPLAY'];
let camMode = 0;
function cycleCam() {
  camMode = (camMode + 1) % CAM_NAMES.length;
  camState.seq = null; camState.snap = true;
  setBanner('\ud83d\udcfa CAMERA: ' + CAM_NAMES[camMode], 900);
}
function dampV3(cur, to, lam, dt) { cur.lerp(to, 1 - Math.exp(-lam * Math.max(dt, 0))); }
function dampF(cur, to, lam, dt) { return cur + (to - cur) * (1 - Math.exp(-lam * Math.max(dt, 0))); }
function sstepF(x, a, b) { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
function safeAspect() { const a = camera.aspect; return Number.isFinite(a) && a > 0.2 ? Math.max(a, 0.9) : 16 / 9; }
function anchorTilt(drop, horiz, fovDeg, s) {
  const base = -Math.atan2(drop, Math.max(horiz, 0.5));
  return base + Math.atan(-s * Math.tan(fovDeg * Math.PI / 360));
}
function aimAt(out, px, py, pz, hx, hz, tilt, dist) {
  const hl = Math.hypot(hx, hz) || 1;
  const k = (Math.cos(tilt) * dist) / hl;
  out.set(px + hx * k, py + Math.sin(tilt) * dist, pz + hz * k);
}
function fovForSpan(span, xc) {
  const dMid = Math.hypot(-TV_X, TV_Y);
  const bMid = -Math.atan2(TV_Y, -TV_X);
  const bCrop = -Math.atan2(TV_Y, Math.max(xc - TV_X, 4));
  const k = span / (2 * dMid * safeAspect());
  let t = 0.26;
  for (let i = 0; i < 3; i++) t = k / Math.cos(bMid - (bCrop - Math.atan(TV_ANCHOR * t)));
  return THREE.MathUtils.clamp(2 * Math.atan(t) * 180 / Math.PI, 18, 62);
}
function nearSideX(cz) {
  let x = 0;
  for (const p of players) {
    if (p.sinBin > 0) continue;
    if (Math.abs(p.pos.z - cz) > 16) continue;
    const px = p.pos.x + Math.min(0, p.vel.x) * 0.34;
    if (px < x) x = px;
  }
  return x;
}
function desireTV(out) {
  _camLead.copy(camState.velSm); _camLead.y = 0; _camLead.multiplyScalar(0.6);
  if (_camLead.length() > 6) _camLead.setLength(6);
  const aimZ = THREE.MathUtils.clamp(camState.ballSm.z + _camLead.z, -FIELD.hl - 2, FIELD.hl + 2);
  const pz = THREE.MathUtils.clamp(aimZ * TV_DOLLY, -TV_DOLLY_MAX, TV_DOLLY_MAX);
  out.p.set(TV_X, TV_Y, pz);
  let span = THREE.MathUtils.lerp(TV_SPAN, TV_SPAN_WIDE, sstepF(Math.abs(camState.ballSm.z), 9, 26));
  if (camState.seq && camState.seq.phase === 'hold') span -= TV_SPAN_GOAL;
  let xc = TV_CROP_DEF;
  if (camState.ballSm.x - TV_CROP_BALL < xc) xc = camState.ballSm.x - TV_CROP_BALL;
  const nx = nearSideX(pz) - TV_CROP_MAN;
  if (nx < xc) xc = nx;
  xc = THREE.MathUtils.clamp(xc, -FIELD.hw, TV_CROP_DEF);
  span = Math.min(span + (TV_CROP_DEF - xc) * 0.9, TV_SPAN_WIDE + 3);
  out.fov = fovForSpan(span, xc);
  const tilt = anchorTilt(TV_Y, xc - TV_X, out.fov, TV_ANCHOR);
  const panZ = THREE.MathUtils.clamp((aimZ - pz) * 0.45, -TV_PAN_MAX, TV_PAN_MAX);
  aimAt(out.t, TV_X, TV_Y, pz, 36, panZ, tilt, 60);
}
function desireDichtbij(out) {
  out.p.set(-20, 6.8, camState.ballSm.z * 0.85);
  out.t.set(camState.ballSm.x * 0.6, 1.0, camState.ballSm.z);
  out.fov = 46;
}
function heroPlayer() {
  if (camState.seq && camState.seq.hero) return camState.seq.hero;
  let best = null, bd = 1e9;
  for (const p of players) {
    if (p.isGK || p.sinBin > 0) continue;
    const d = p.pos.distanceTo(camState.ballSm);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}
function desireHero(out) {
  const h = heroPlayer();
  const hp = h ? h.pos : camState.ballSm;
  const dx = THREE.MathUtils.clamp(-hp.x * 0.02, -0.45, 0.45);
  const dl = Math.hypot(dx, 1);
  const cx = THREE.MathUtils.clamp(hp.x + (dx / dl) * HERO_DIST, -FIELD.hw - 2.5, FIELD.hw + 2.5);
  const cz = THREE.MathUtils.clamp(hp.z - (1 / dl) * HERO_DIST, -FIELD.hl - 2, FIELD.hl + 2);
  out.p.set(cx, HERO_Y, cz);
  const d = Math.max(Math.hypot(hp.x - cx, hp.z - cz), 2.5);
  out.fov = THREE.MathUtils.clamp(2 * Math.atan(HERO_H / (d * HERO_FILL * 2)) * 180 / Math.PI, 15, 36);
  const tilt = anchorTilt(HERO_Y, d, out.fov, HERO_FEET);
  aimAt(out.t, cx, HERO_Y, cz, hp.x - cx, hp.z - cz, tilt, d);
}
function desireStadion(out) {
  const t = camState.time;
  const px = -FIELD.hw - 6 + 1.4 * Math.sin(t * 0.045);
  const py = 21 + 0.8 * Math.sin(t * 0.031);
  const pz = -FIELD.hl * 0.45 - 1.0 * Math.sin(t * 0.037);
  out.p.set(px, py, pz);
  out.fov = 50;
  const tilt = -0.24 + 0.012 * Math.sin(t * 0.043);
  aimAt(out.t, px, py, pz, FIELD.hw + 6, FIELD.hl * 0.45, tilt, 55);
}
function desirePoort(out) {
  out.p.set(0, GOAL_Y, FIELD.hl + GOAL_BACK);
  const dGoal = Math.abs(camState.ballSm.z - FIELD.hl);
  const frac = THREE.MathUtils.lerp(0.72, 0.82, sstepF(dGoal, 12, 40));
  const tanH = (FIELD.goalHW + 0.06) / Math.max(GOAL_BACK, 0.5) / frac;
  out.fov = THREE.MathUtils.clamp(2 * Math.atan(tanH / safeAspect()) * 180 / Math.PI, 30, 52);
  const tilt = anchorTilt(GOAL_Y - FIELD.goalH, GOAL_BACK, out.fov, GOAL_ANCHOR);
  const lat = THREE.MathUtils.clamp(camState.ballSm.x * 0.003, -0.05, 0.05);
  aimAt(out.t, 0, GOAL_Y, FIELD.hl + GOAL_BACK, lat, -1, tilt, 60);
}
function desireReplay(out) {
  const b = camState.ballSm;
  const cx = THREE.MathUtils.clamp(b.x + Math.cos(replayA) * 6, -FIELD.hw - 2.5, FIELD.hw + 2.5);
  const cz = THREE.MathUtils.clamp(b.z + Math.sin(replayA) * 6, -FIELD.hl - 2, FIELD.hl + 2);
  out.p.set(cx, 1.9, cz);
  const d = Math.max(Math.hypot(b.x - cx, b.z - cz), 2.5);
  out.fov = THREE.MathUtils.clamp(2 * Math.atan(HERO_H / (d * 0.46 * 2)) * 180 / Math.PI, 16, 40);
  const tilt = anchorTilt(1.9 - THREE.MathUtils.clamp(b.y, 0, 2.5), d, out.fov, -0.55);
  aimAt(out.t, cx, 1.9, cz, b.x - cx, b.z - cz, tilt, d);
}
function updateCamera(dt) {
  camState.time += dt;
  replayA += dt * 0.28;
  dampV3(camState.ballSm, ball.pos, 6, dt);
  dampV3(camState.velSm, ball.vel, 3, dt);
  if (camState.seq) {
    camState.seq.t += dt;
    if (camState.seq.phase === 'hold' && camState.seq.t >= 0.9) {
      camState.seq.phase = 'hero'; camState.seq.t = 0; camState.snap = true;
    }
  }
  if (camState.seq && camState.seq.phase === 'hero') desireHero(camDes);
  else if (camMode === 0) desireTV(camDes);
  else if (camMode === 1) desireDichtbij(camDes);
  else if (camMode === 2) desireStadion(camDes);
  else if (camMode === 3) desirePoort(camDes);
  else desireReplay(camDes);
  for (const v of STAND_VOL) {
    if (camDes.p.x > v.x0 && camDes.p.x < v.x1 && camDes.p.z > v.z0 && camDes.p.z < v.z1 && camDes.p.y > v.y0 && camDes.p.y < v.y1) {
      camDes.p.y = 18.4;
      break;
    }
  }
  if (camState.snap) {
    camState.pos.copy(camDes.p); camState.tgt.copy(camDes.t); camState.fov = camDes.fov;
    camState.snap = false;
  } else {
    dampV3(camState.pos, camDes.p, 2.5, dt);
    dampV3(camState.tgt, camDes.t, 3.5, dt);
    camState.fov = dampF(camState.fov, camDes.fov, 2, dt);
  }
  camera.position.copy(camState.pos);
  camera.lookAt(camState.tgt);
  if (Math.abs(camera.fov - camState.fov) > 1e-4) {
    camera.fov = camState.fov;
    camera.updateProjectionMatrix();
  }
}

/* ================= RADAR + HUD ================= */
for (const p of players) {
  p.hudCol = '#' + new THREE.Color(p.isGK ? TEAMS[p.team].gkShirt : TEAMS[p.team].shirt).getHexString();
}
const minimapEl = document.getElementById('minimap');
const mctx = minimapEl ? minimapEl.getContext('2d') : null;
const stamFill = document.getElementById('stamfill');
function drawMinimap() {
  if (!mctx) return;
  const W = minimapEl.width, H = minimapEl.height;
  mctx.clearRect(0, 0, W, H);
  mctx.fillStyle = 'rgba(16,48,20,0.78)';
  mctx.fillRect(0, 0, W, H);
  mctx.strokeStyle = 'rgba(255,255,255,0.75)';
  mctx.lineWidth = 1;
  mctx.strokeRect(1.5, 1.5, W - 3, H - 3);
  mctx.beginPath(); mctx.moveTo(W / 2, 2); mctx.lineTo(W / 2, H - 2); mctx.stroke();
  const mx = x => (x + FIELD.hw) / (FIELD.hw * 2) * (W - 8) + 4;
  const mz = z => (z + FIELD.hl) / (FIELD.hl * 2) * (H - 8) + 4;
  for (const p of players) {
    if (p.sinBin > 0) continue;
    mctx.fillStyle = p.hudCol;
    mctx.beginPath();
    mctx.arc(mx(p.pos.x), mz(p.pos.z), p === controlled ? 4.2 : 3, 0, Math.PI * 2);
    mctx.fill();
    if (p === controlled) {
      mctx.strokeStyle = '#7dff6e';
      mctx.lineWidth = 1.6;
      mctx.stroke();
    }
  }
  mctx.fillStyle = '#ffffff';
  mctx.beginPath();
  mctx.arc(mx(ball.pos.x), mz(ball.pos.z), 2.4, 0, Math.PI * 2);
  mctx.fill();
}

/* ================= LOOP ================= */
switchPlayer(false);
let last = performance.now();
let simAcc = 0;
const SIM_DT = 1 / 120;
let fpsAvg = 60, fpsCheckT = 0, dprStep = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.25, Math.max(0, (now - last) / 1000));
  last = now;
  if (starTimeUniforms) starTimeUniforms.uTime.value = now / 1000;
  if (dt > 0) fpsAvg += (1 / dt - fpsAvg) * Math.min(1, dt * 1.5);
  fpsCheckT += dt;
  if (fpsCheckT > 3) {
    fpsCheckT = 0;
    if (dprStep < 2 && fpsAvg < 42 && state.phase === 'play') {
      dprStep++;
      renderer.setPixelRatio(Math.max(1, renderer.getPixelRatio() - 0.25));
      fpsAvg = 55;
    }
  }

  if (charging && ball.owner === controlled && !paused) {
    charge = Math.min(1, charge + dt * 1.4);
    ui.chargeEl.style.display = 'block';
    ui.chargeFill.style.width = (charge * 100) + '%';
  } else {
    ui.chargeEl.style.display = 'none';
  }

  if (stamFill && controlled) stamFill.style.width = Math.round(controlled.stamina * 100) + '%';
  if (cardT > 0) {
    cardT -= dt;
    ui.matchcard.style.opacity = String(Math.max(0, Math.min(1, cardT / 0.5)));
    if (cardT <= 0) ui.matchcard.classList.remove('show');
  }
  possAcc += dt;
  if (possAcc > 0.5) {
    possAcc = 0;
    const tot = state.stats.poss[0] + state.stats.poss[1];
    const pct = tot > 4 ? THREE.MathUtils.clamp(state.stats.poss[0] / tot * 100, 10, 90) : 50;
    if (ui.possFill) ui.possFill.style.width = pct.toFixed(0) + '%';
    scoreSnap.clk = state.clock;
    updateScoreScreens();
    if (ui.clock) ui.clock.style.opacity = state.phase === 'play' ? '1' : '0.62';
    if (ui.added) {
      const rem = HALF_SECONDS - state.clock;
      ui.added.style.display = (state.phase === 'play' && rem < 30 && rem > 0) ? 'inline-block' : 'none';
      ui.added.textContent = '+' + Math.max(1, Math.ceil(rem / 15));
    }
  }
  if (crowdGain) crowdGain.gain.value = (0.05 + crowdLevel * 0.09) * speakDuck;
  if (state.phase !== 'celebrate') crowdLevel = Math.max(0, crowdLevel - dt * 1.2);
  for (const t of boardTexes) t.offset.x += dt * 0.015;
  crowdT += dt;
  const exc = state.phase === 'celebrate' ? Math.min(1, state.celebrate * 0.8 + 0.3) : 0;
  if (exc > 0 || crowdT > 0.09) { updateCrowd(dt, exc > 0 ? exc : 0.06); crowdT = 0; }
  updateFlags(performance.now() / 1000);
  if (state.phase !== 'celebrate') updateReferee(dt);
  pollGamepad();
  updateCommentary(dt);
  updateAudio(dt);
  if (ui.rec) ui.rec.classList.toggle('show', camMode === 4 && (state.phase === 'play' || state.phase === 'celebrate'));

  if (!paused) {
    updateBanner(dt);

    if (state.phase === 'play' || state.phase === 'celebrate' || state.phase === 'restart') {
      simAcc += dt;
      let guard = 0;
      while (simAcc >= SIM_DT && guard++ < 30) {
        updateMatch(SIM_DT);
        updatePlayers(SIM_DT);
        updateBall(SIM_DT);
        if (state.phase === 'play') {
          switchPlayer(false);
          if (ball.owner) state.stats.poss[ball.owner.team] += SIM_DT;
        }
        simAcc -= SIM_DT;
      }
    } else simAcc = 0;
  }

  if (controlled) {
    ring.position.set(controlled.pos.x, 0.03, controlled.pos.z);
    ring.material.color.setHex(ball.owner === controlled ? 0x7dff6e : 0xffe45a);
    ring.visible = true;
  }
  ring.scale.setScalar(1 + Math.sin(now * 0.006) * 0.08);

  drawMinimap();
  updateCamera(dt);
  if (composer) {
    if (postfxSync) postfxSync();
    composer.render();
  }
  else renderer.render(scene, camera);
}
updateHUD();
resetKickoff();

/* ---------- fifacher main.js-technieken: URL-params, resize bij draaien, auto-pauze ---------- */
const URLQ = new URLSearchParams((typeof location !== 'undefined' && location.search) || '');
if (URLQ.get('cam')) {
  const ci = CAM_NAMES.findIndex(n => n.toLowerCase() === URLQ.get('cam').toLowerCase());
  if (ci >= 0) { camMode = ci; }
}
const URL_LOW = URLQ.get('quality') === 'low';
const TUNE = {
  shotRate: parseFloat(URLQ.get('aiShot')) || 2.0,
  passRate: parseFloat(URLQ.get('aiPass')) || 3.0,
  push: parseFloat(URLQ.get('aiPush')) || 9.5,
  chase: parseFloat(URLQ.get('aiChase')) || 0.85,
};
window.addEventListener('orientationchange', () => setTimeout(applySize, 250));
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.phase === 'play' && !paused) togglePause();
});

requestAnimationFrame(loop);

if (typeof window !== 'undefined') {
  window.__GAME = {
    state, ball, players, FIELD, keys,
    get scene() { return scene; },
    get renderer() { return renderer; },
    get camera() { return camera; },
    get composer() { return composer; },
    get bloomPass() { return bloomPass; },
    get gradePass() { return gradePass; },
    getControlled: () => controlled,
    get lastTouch() { return lastTouchTeam; },
    set lastTouch(v) { lastTouchTeam = v; },
    tackleStep: tryTackles,
    get cam() { return [camera.position.x, camera.position.y, camera.position.z, camMode]; },
    get camTgt() { return [camState.tgt.x, camState.tgt.y, camState.tgt.z, camState.fov]; },
  };
}
