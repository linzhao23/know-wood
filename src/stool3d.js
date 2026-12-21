import * as THREE from 'three';
import { paintBoardFace, canvasFrom } from './woodgrain.js';

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const smoothstep = (t) => t * t * (3 - 2 * t);

export const JOINTS = [
  {
    id: 'zanbian',
    name: '攒边打槽装板',
    en: 'Mitered Frame & Floating Panel',
    desc: '四根边料围成方框，内侧开出凹槽，面心板四周削出薄榫舌「浮」在槽里，槽底留出看不见的伸缩缝。湿度变化时面心板可以轻微胀缩，却不会撑裂外框。',
    parts: ['rail-long', 'rail-end', 'panel'],
    camera: { az: 0.62, el: 0.42, dist: 9.2, targetY: 2.95 },
  },
  {
    id: 'gejiao',
    name: '格角榫',
    en: 'Mitered Mortise & Tenon',
    desc: '大边与抹头的两端削成 45° 斜角对拼，内部藏着榫头和卯眼。拼合后从外面看不到木头端面，也不露榫头，既坚固又保持明式家具简洁利落的线条。',
    parts: ['rail-long', 'rail-end'],
    camera: { az: 0.78, el: 0.52, dist: 8.8, targetY: 3.15 },
  },
  {
    id: 'chuandai',
    name: '燕尾穿带',
    en: 'Sliding Dovetail Battens',
    desc: '面心板背面横向穿入两根上窄下宽的梯形木条（穿带），如同隐形肋骨，防止大板面在干燥或受潮后翘曲。穿带两端略入抹头，不打死胶，仍给木板留出呼吸空间。',
    parts: ['batten', 'panel'],
    camera: { az: 0.68, el: -0.34, dist: 8.9, targetY: 3.25 },
  },
  {
    id: 'tuizun',
    name: '抱肩双榫',
    en: 'Twin Leg Tenons & Aprons',
    desc: '每条腿足顶部做出并排两根短榫插入凳面框角，稳稳承重；下方四条牙条与腿足咬合抵抗侧向晃动。垂直方向的两根牙条榫头特意一高一低错开，在腿足内互不打架。',
    parts: ['leg', 'apron'],
    camera: { az: 0.58, el: 0.16, dist: 9.4, targetY: 2.7 },
  },
  {
    id: 'zhicheng',
    name: '直枨格肩榫',
    en: 'Straight Stretcher Joints',
    desc: '靠近地面的四根直枨用格肩榫连起四条腿足，组成刚性方框。与牙条一样，两向直枨的榫头在腿足内部上下错层，既让四脚稳如磐石，又不削弱腿足截面强度。',
    parts: ['leg', 'stretcher'],
    camera: { az: 0.72, el: 0.08, dist: 9.4, targetY: 1.45 },
  },
];

function createWoodTexture(opts) {
  const c = canvasFrom(256, 256, paintBoardFace, opts);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function normalizeBoxUV(geo, scale = 0.28) {
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));
    if (ny >= nx && ny >= nz) {
      uv[i * 2] = x * scale + 0.5;
      uv[i * 2 + 1] = z * scale + 0.5;
    } else if (nx >= nz) {
      uv[i * 2] = z * scale + 0.5;
      uv[i * 2 + 1] = y * scale + 0.5;
    } else {
      uv[i * 2] = x * scale + 0.5;
      uv[i * 2 + 1] = y * scale + 0.5;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

function createFloorShadowTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 16, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(54, 38, 22, 0.28)');
  g.addColorStop(0.55, 'rgba(54, 38, 22, 0.12)');
  g.addColorStop(1, 'rgba(54, 38, 22, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createStoolViewer(canvas, options = {}) {
  const {
    interactive = true,
    waxed = false,
    initialExplode = 0,
    autoRotate = false,
    desktopOffsetX = 0,
    allowZoom = false,
    onSelectJoint = null,
  } = options;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    return null;
  }

  const isMobile = () => window.innerWidth <= 860;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile() ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);

  // 柔和宣纸氛围布光
  const hemi = new THREE.HemisphereLight(0xfff9ee, 0xcab89d, 1.35);
  scene.add(hemi);
  const keyLight = new THREE.DirectionalLight(0xfff2dc, 1.65);
  keyLight.position.set(7, 11, 8);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0xe6ecf2, 0.7);
  fillLight.position.set(-8, 4, -5);
  scene.add(fillLight);
  const rimLight = new THREE.DirectionalLight(0xffe6c2, 0.55);
  rimLight.position.set(0, -5, -7);
  scene.add(rimLight);

  // 共享木纹与暗部卯眼材质
  const texStraight = createWoodTexture({ d: 0.08, taper: 0.04, rings: 24, seed: 5 });
  const texPanel = createWoodTexture({ d: 0.62, taper: 0.13, rings: 18, seed: 9 });
  const mortiseMat = new THREE.MeshBasicMaterial({ color: 0x3b2413 });
  const baseLineMat = new THREE.LineBasicMaterial({ color: 0x2a1e14, transparent: true, opacity: 0.34 });

  // 地面接触柔和投影
  const shadowTex = createFloorShadowTexture();
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 6.8), shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = -0.01;
  scene.add(shadowPlane);

  const stoolRoot = new THREE.Group();
  scene.add(stoolRoot);

  const parts = [];
  const pickMeshes = [];

  function makePartMaterial(tex) {
    return new THREE.MeshStandardMaterial({
      map: tex,
      color: waxed ? 0xf5dfc4 : 0xffffff,
      roughness: waxed ? 0.34 : 0.62,
      metalness: waxed ? 0.06 : 0.03,
      transparent: false,
      opacity: 1,
    });
  }

  function addEdges(mesh, lineMat) {
    const edges = new THREE.EdgesGeometry(mesh.geometry, 22);
    const lines = new THREE.LineSegments(edges, lineMat);
    mesh.add(lines);
    return lines;
  }

  function createPart({ partId, groupTag, jointId, homePos, explodeOffset, assemblyWindow, tex }) {
    const g = new THREE.Group();
    const mat = makePartMaterial(tex);
    const lineMat = baseLineMat.clone();
    g.position.copy(homePos);
    g.userData = {
      partId,
      groupTag,
      jointId,
      homePos: homePos.clone(),
      explodeOffset: explodeOffset.clone(),
      assemblyWindow,
      material: mat,
      lineMat,
    };
    stoolRoot.add(g);
    parts.push(g);
    return g;
  }

  function addWoodMesh(part, geo, px = 0, py = 0, pz = 0) {
    const mesh = new THREE.Mesh(geo, part.userData.material);
    mesh.position.set(px, py, pz);
    mesh.userData.part = part;
    addEdges(mesh, part.userData.lineMat);
    part.add(mesh);
    pickMeshes.push(mesh);
    return mesh;
  }

  function addMortise(part, w, h, d, px, py, pz, ry = 0) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mortiseMat);
    m.position.set(px, py, pz);
    m.rotation.y = ry;
    part.add(m);
  }

  // 构建 45° 斜角梯形边料几何体（局部坐落于 Back 位：外边 Z=-0.28, 内边 Z=+0.28, Y∈[0, 0.34]）
  function makeRailGeometry() {
    const shape = new THREE.Shape();
    shape.moveTo(-1.90, 0.28);
    shape.lineTo(1.90, 0.28);
    shape.lineTo(1.34, -0.28);
    shape.lineTo(-1.34, -0.28);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.34, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    normalizeBoxUV(geo, 0.26);
    return geo;
  }

  const railGeo = makeRailGeometry();

  // 1. 大边 (Long Seat Rails) × 2  — Z = -1.62 (Back), +1.62 (Front)
  const railLongConfigs = [
    { id: 'rail-long-back', z: -1.62, ry: 0, expZ: -0.95 },
    { id: 'rail-long-front', z: 1.62, ry: Math.PI, expZ: 0.95 },
  ];
  railLongConfigs.forEach((cfg) => {
    const p = createPart({
      partId: cfg.id,
      groupTag: 'rail-long',
      jointId: 'gejiao',
      homePos: new THREE.Vector3(0, 4.46, cfg.z),
      explodeOffset: new THREE.Vector3(0, 1.55, cfg.expZ),
      assemblyWindow: [0.35, 0.72],
      tex: texStraight,
    });
    p.rotation.y = cfg.ry;
    addWoodMesh(p, railGeo);
    // 内侧装板凹槽
    addMortise(p, 2.68, 0.10, 0.02, 0, 0.20, 0.281);
    // 两侧 45° 斜角卯眼
    addMortise(p, 0.17, 0.13, 0.02, -1.62, 0.17, 0.0, Math.PI / 4);
    addMortise(p, 0.17, 0.13, 0.02, 1.62, 0.17, 0.0, -Math.PI / 4);
    // 底面承接腿足双榫的暗卯眼
    addMortise(p, 0.10, 0.02, 0.19, -1.67, -0.005, -0.05);
    addMortise(p, 0.10, 0.02, 0.19, 1.67, -0.005, -0.05);
  });

  // 2. 抹头 (End Seat Rails) × 2  — X = +1.62 (Right), -1.62 (Left)，带 格角榫 榫头
  const railEndConfigs = [
    { id: 'rail-end-right', x: 1.62, ry: -Math.PI / 2, expX: 0.95 },
    { id: 'rail-end-left', x: -1.62, ry: Math.PI / 2, expX: -0.95 },
  ];
  railEndConfigs.forEach((cfg) => {
    const p = createPart({
      partId: cfg.id,
      groupTag: 'rail-end',
      jointId: 'gejiao',
      homePos: new THREE.Vector3(cfg.x, 4.46, 0),
      explodeOffset: new THREE.Vector3(cfg.expX, 1.55, 0),
      assemblyWindow: [0.35, 0.72],
      tex: texStraight,
    });
    p.rotation.y = cfg.ry;
    addWoodMesh(p, railGeo);
    // 内侧凹槽
    addMortise(p, 2.68, 0.10, 0.02, 0, 0.20, 0.281);
    // 两侧突出格角榫榫头（垂直 45° 斜面向相邻大边内延伸 0.24，合拢时完全隐藏）
    const inv = Math.SQRT1_2;
    [-1, 1].forEach((side) => {
      const tGeo = new THREE.BoxGeometry(0.16, 0.12, 0.24);
      const tMesh = new THREE.Mesh(tGeo, p.userData.material);
      // 局部沿斜角外法线 (±inv, 0, +inv)
      tMesh.position.set(side * (1.62 + 0.12 * inv), 0.17, 0.12 * inv);
      tMesh.rotation.y = side * (Math.PI / 4);
      tMesh.userData.part = p;
      addEdges(tMesh, p.userData.lineMat);
      p.add(tMesh);
      pickMeshes.push(tMesh);
    });
  });

  // 3. 面心板 (Floating Seat Panel) × 1
  const panel = createPart({
    partId: 'seat-panel',
    groupTag: 'panel',
    jointId: 'zanbian',
    homePos: new THREE.Vector3(0, 4.69, 0),
    explodeOffset: new THREE.Vector3(0, 2.35, 0),
    assemblyWindow: [0.45, 0.80],
    tex: texPanel,
  });
  const plateGeo = new THREE.BoxGeometry(2.66, 0.22, 2.66);
  const tongueGeo = new THREE.BoxGeometry(2.84, 0.09, 2.84);
  addWoodMesh(panel, plateGeo, 0, 0, 0);
  addWoodMesh(panel, tongueGeo, 0, -0.025, 0);

  // 4. 穿带 (Sliding Dovetail Battens) × 2  — 梯形截面，上窄 0.15 下宽 0.23 高 0.16
  const bShape = new THREE.Shape();
  bShape.moveTo(-0.075, 0.08);
  bShape.lineTo(0.075, 0.08);
  bShape.lineTo(0.115, -0.08);
  bShape.lineTo(-0.115, -0.08);
  bShape.closePath();
  const battenGeo = new THREE.ExtrudeGeometry(bShape, { depth: 2.86, bevelEnabled: false });
  battenGeo.translate(0, 0, -1.43);
  battenGeo.rotateY(Math.PI / 2); // 沿 X 跨过面心板
  normalizeBoxUV(battenGeo, 0.35);

  [-0.62, 0.62].forEach((z, idx) => {
    const batten = createPart({
      partId: `batten-${idx}`,
      groupTag: 'batten',
      jointId: 'chuandai',
      homePos: new THREE.Vector3(0, 4.51, z),
      explodeOffset: new THREE.Vector3(0, 0.92, z < 0 ? -0.35 : 0.35),
      assemblyWindow: [0.28, 0.62],
      tex: texStraight,
    });
    addWoodMesh(batten, battenGeo);
  });

  // 5. 腿足 (Legs) × 4  — 顶部双榫 + 牙条/直枨暗卯眼
  const legGeo = new THREE.BoxGeometry(0.34, 4.46, 0.34);
  const legTenonGeo = new THREE.BoxGeometry(0.09, 0.26, 0.18);
  [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ].forEach(([sx, sz]) => {
    const leg = createPart({
      partId: `leg-${sx}-${sz}`,
      groupTag: 'leg',
      jointId: 'tuizun',
      homePos: new THREE.Vector3(sx * 1.67, 0, sz * 1.67),
      explodeOffset: new THREE.Vector3(sx * 0.78, -0.25, sz * 0.78),
      assemblyWindow: [0.0, 0.42],
      tex: texStraight,
    });
    addWoodMesh(leg, legGeo, 0, 2.23, 0);
    // 顶部抱肩双榫
    addWoodMesh(leg, legTenonGeo, -0.075, 4.59, 0);
    addWoodMesh(leg, legTenonGeo, 0.075, 4.59, 0);
    // 内侧面暗卯眼（牙条高度 + 直枨高度）
    addMortise(leg, 0.02, 0.19, 0.10, -sx * 0.172, 4.30, 0);
    addMortise(leg, 0.10, 0.19, 0.02, 0, 4.11, -sz * 0.172);
    addMortise(leg, 0.02, 0.11, 0.10, -sx * 0.172, 1.09, 0);
    addMortise(leg, 0.10, 0.11, 0.02, 0, 0.99, -sz * 0.172);
  });

  // 6. 牙条 (Aprons) × 4  — X/Z 向榫头高低错开，绝不冲突
  const apronXGeo = new THREE.BoxGeometry(3.0, 0.50, 0.20);
  const apronZGeo = new THREE.BoxGeometry(0.20, 0.50, 3.0);
  const apronTenonX = new THREE.BoxGeometry(0.16, 0.18, 0.09);
  const apronTenonZ = new THREE.BoxGeometry(0.09, 0.18, 0.16);

  [-1, 1].forEach((sz) => {
    const ap = createPart({
      partId: `apron-x-${sz}`,
      groupTag: 'apron',
      jointId: 'tuizun',
      homePos: new THREE.Vector3(0, 4.21, sz * 1.67),
      explodeOffset: new THREE.Vector3(0, 0.35, sz * 1.25),
      assemblyWindow: [0.05, 0.50],
      tex: texStraight,
    });
    addWoodMesh(ap, apronXGeo);
    addWoodMesh(ap, apronTenonX, -1.58, 0.09, 0); // 上错层 Y = 4.21..4.39
    addWoodMesh(ap, apronTenonX, 1.58, 0.09, 0);
  });

  [-1, 1].forEach((sx) => {
    const ap = createPart({
      partId: `apron-z-${sx}`,
      groupTag: 'apron',
      jointId: 'tuizun',
      homePos: new THREE.Vector3(sx * 1.67, 4.21, 0),
      explodeOffset: new THREE.Vector3(sx * 1.25, 0.35, 0),
      assemblyWindow: [0.05, 0.50],
      tex: texStraight,
    });
    addWoodMesh(ap, apronZGeo);
    addWoodMesh(ap, apronTenonZ, 0, -0.10, -1.58); // 下错层 Y = 4.02..4.20
    addWoodMesh(ap, apronTenonZ, 0, -0.10, 1.58);
  });

  // 7. 直枨 (Straight Stretchers) × 4  — X/Z 向榫头高低错开
  const strXGeo = new THREE.BoxGeometry(3.0, 0.24, 0.20);
  const strZGeo = new THREE.BoxGeometry(0.20, 0.24, 3.0);
  const strTenonX = new THREE.BoxGeometry(0.16, 0.10, 0.09);
  const strTenonZ = new THREE.BoxGeometry(0.09, 0.10, 0.16);

  [-1, 1].forEach((sz) => {
    const st = createPart({
      partId: `stretcher-x-${sz}`,
      groupTag: 'stretcher',
      jointId: 'zhicheng',
      homePos: new THREE.Vector3(0, 1.04, sz * 1.67),
      explodeOffset: new THREE.Vector3(0, -0.45, sz * 1.25),
      assemblyWindow: [0.0, 0.45],
      tex: texStraight,
    });
    addWoodMesh(st, strXGeo);
    addWoodMesh(st, strTenonX, -1.58, 0.05, 0); // 上错层 Y = 1.04..1.14
    addWoodMesh(st, strTenonX, 1.58, 0.05, 0);
  });

  [-1, 1].forEach((sx) => {
    const st = createPart({
      partId: `stretcher-z-${sx}`,
      groupTag: 'stretcher',
      jointId: 'zhicheng',
      homePos: new THREE.Vector3(sx * 1.67, 1.04, 0),
      explodeOffset: new THREE.Vector3(sx * 1.25, -0.45, 0),
      assemblyWindow: [0.0, 0.45],
      tex: texStraight,
    });
    addWoodMesh(st, strZGeo);
    addWoodMesh(st, strTenonZ, 0, -0.05, -1.58); // 下错层 Y = 0.94..1.04
    addWoodMesh(st, strTenonZ, 0, -0.05, 1.58);
  });

  // 相机轨道状态
  const orbit = {
    az: 0.62,
    el: 0.28,
    dist: 10.6,
    targetY: 2.55,
    tAz: 0.62,
    tEl: 0.28,
    tDist: 10.6,
    tTargetY: 2.55,
  };

  let currentExplode = 0;
  let selectedJointId = null;
  let inView = true;
  let destroyed = false;
  let rafId = 0;

  function applyExplode(t) {
    currentExplode = clamp(t, 0, 1);
    parts.forEach((p) => {
      const [w0, w1] = p.userData.assemblyWindow;
      const localT = smoothstep(clamp((currentExplode - w0) / Math.max(0.001, w1 - w0), 0, 1));
      p.position.copy(p.userData.homePos).addScaledVector(p.userData.explodeOffset, localT);
    });
    shadowMat.opacity = 0.9 * (1 - currentExplode * 0.85);
    // 拆解时略微拉远相机便于完整查看
    if (!selectedJointId && !allowZoom) {
      orbit.tDist = 10.6 + currentExplode * 2.6;
      orbit.tTargetY = 2.4 + currentExplode * 0.55;
    }
  }

  function applyJointHighlight(idOrNull) {
    const joint = idOrNull ? JOINTS.find((j) => j.id === idOrNull) : null;
    parts.forEach((p) => {
      const mat = p.userData.material;
      const lineMat = p.userData.lineMat;
      if (!joint) {
        mat.transparent = false;
        mat.opacity = 1;
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
        lineMat.opacity = 0.34;
        return;
      }
      const active = joint.parts.includes(p.userData.groupTag);
      if (active) {
        mat.transparent = false;
        mat.opacity = 1;
        mat.emissive.setHex(0x3b1d08);
        mat.emissiveIntensity = 0.38;
        lineMat.opacity = 0.58;
      } else {
        mat.transparent = true;
        mat.opacity = 0.22;
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
        lineMat.opacity = 0.1;
      }
    });
  }

  function selectJoint(idOrNull) {
    selectedJointId = idOrNull || null;
    const joint = selectedJointId ? JOINTS.find((j) => j.id === selectedJointId) : null;
    applyJointHighlight(joint ? joint.id : null);
    if (joint) {
      orbit.tAz = joint.camera.az;
      orbit.tEl = joint.camera.el;
      orbit.tDist = joint.camera.dist;
      orbit.tTargetY = joint.camera.targetY;
    } else {
      orbit.tDist = 10.4 + currentExplode * 1.8;
      orbit.tTargetY = 2.4 + currentExplode * 0.6;
      orbit.tEl = 0.28;
    }
    if (typeof onSelectJoint === 'function') onSelectJoint(joint || null);
  }

  function updateSize() {
    if (destroyed) return;
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile() ? 1.5 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  const ro = new ResizeObserver(updateSize);
  ro.observe(canvas);
  updateSize();

  const io = new IntersectionObserver(
    (entries) => {
      inView = entries.some((e) => e.isIntersecting);
      if (inView && !destroyed && !rafId) loop();
    },
    { threshold: 0.01 }
  );
  io.observe(canvas);

  // 指针交互（旋转 + 射线点选）
  let ptrDown = false;
  let ptrMoved = 0;
  let lastX = 0;
  let lastY = 0;
  let ptrType = 'mouse';
  let userDragging = false;

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  function onPointerDown(e) {
    if (!interactive) return;
    ptrDown = true;
    userDragging = true;
    ptrMoved = 0;
    lastX = e.clientX;
    lastY = e.clientY;
    ptrType = e.pointerType || 'mouse';
  }

  function onPointerMove(e) {
    if (!ptrDown || !interactive) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    ptrMoved += Math.hypot(dx, dy);

    if (ptrType === 'touch') {
      // 触屏仅在横向滑动为主时旋转，避免抢占纵向页面滚动
      if (Math.abs(dx) > Math.abs(dy) * 0.7) {
        orbit.tAz -= dx * 0.008;
      }
    } else {
      orbit.tAz -= dx * 0.007;
      orbit.tEl = clamp(orbit.tEl + dy * 0.006, -0.75, 1.25);
    }
  }

  function onPointerUp(e) {
    if (!ptrDown) return;
    ptrDown = false;
    userDragging = false;

    if (interactive && ptrMoved < 6 && currentExplode > 0.35 && onSelectJoint) {
      const rect = canvas.getBoundingClientRect();
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(pickMeshes, false);
      if (hits.length > 0) {
        const hitPart = hits[0].object.userData.part;
        const jId = hitPart?.userData?.jointId;
        if (jId) {
          selectJoint(selectedJointId === jId ? null : jId);
        }
      } else if (selectedJointId) {
        selectJoint(null);
      }
    }
  }

  function onWheel(e) {
    if (!allowZoom) return;
    e.preventDefault();
    orbit.tDist = clamp(orbit.tDist + e.deltaY * 0.005, 6.2, 13.5);
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  if (allowZoom) canvas.addEventListener('wheel', onWheel, { passive: false });

  function loop() {
    if (destroyed || !inView) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(loop);

    if (autoRotate && !userDragging && !selectedJointId) {
      orbit.tAz += 0.0032;
    }

    orbit.az += (orbit.tAz - orbit.az) * 0.09;
    orbit.el += (orbit.tEl - orbit.el) * 0.09;
    orbit.dist += (orbit.tDist - orbit.dist) * 0.09;
    orbit.targetY += (orbit.tTargetY - orbit.targetY) * 0.09;

    const mobileScale = isMobile() ? (allowZoom ? 1.08 : 1.68) : 1.0;
    const dist = orbit.dist * mobileScale;
    const tx = isMobile() ? 0 : desktopOffsetX;
    const ty = orbit.targetY;
    const tz = 0;

    camera.position.set(
      tx + dist * Math.cos(orbit.el) * Math.sin(orbit.az),
      ty + dist * Math.sin(orbit.el),
      tz + dist * Math.cos(orbit.el) * Math.cos(orbit.az)
    );
    camera.lookAt(tx, ty, tz);

    renderer.render(scene, camera);
  }

  applyExplode(initialExplode);
  loop();

  return {
    setExplode(t) {
      applyExplode(t);
    },
    selectJoint,
    getSelectedJoint() {
      return selectedJointId;
    },
    destroy() {
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      if (allowZoom) canvas.removeEventListener('wheel', onWheel);
      texStraight.dispose();
      texPanel.dispose();
      shadowTex.dispose();
      mortiseMat.dispose();
      baseLineMat.dispose();
      renderer.dispose();
    },
  };
}
