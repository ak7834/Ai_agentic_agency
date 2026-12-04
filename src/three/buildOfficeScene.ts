import * as THREE from 'three';
import type { CompanySnapshot, EmployeePublic } from '../types';

export interface OfficeMemberActor {
  memberId: string;
  name: string;
  title: string;
  roleLabel: string;
  roleLevel: EmployeePublic['roleLevel'];
  presence: EmployeePublic['presence'];
  onLeave: boolean;
  activeComputerApp: string;
  seatPosition: THREE.Vector3;
  cameraFocusPos: THREE.Vector3;
  rootGroup: THREE.Group;
  ringMesh: THREE.Mesh;
  ringMaterial: THREE.MeshStandardMaterial;
  hitProxy: THREE.Mesh;
  screenMaterial?: THREE.MeshStandardMaterial;
}

export interface BuiltOfficeScene {
  actors: OfficeMemberActor[];
  hitProxies: THREE.Mesh[];
  updateAnimations: (elapsed: number, forceScreens?: boolean) => void;
  dispose: () => void;
}

interface SeatBlueprint {
  pos: [number, number, number];
  rotY: number;
  camOffset: [number, number, number];
  shirtColor: number;
  accentColor: number;
  hairColor: number;
  skinColor: number;
  screenAccent: string;
  zone: 'BOSS' | 'MANAGER' | 'PM' | 'EMPLOYEE';
}

interface AnimatedDesktopScreen {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  mode: EmployeePublic['computerScreenMode'];
  accentHex: string;
  memberName: string;
  appName: string;
  onLeave: boolean;
  phase: number;
}

interface AnimatedActorRig {
  leftHand: THREE.Object3D;
  rightHand: THREE.Object3D;
  headGroup: THREE.Object3D;
  baseLeftY: number;
  baseRightY: number;
  ledMat?: THREE.MeshStandardMaterial;
  onLeave: boolean;
  phase: number;
}

const SKIN_TONES = [0xf1c29b, 0xe0ac82, 0xc68658, 0xf5cfa9, 0xd49a6a];
const HAIR_TONES = [0x1f242c, 0x3b2a1e, 0x5c3c24, 0x262930, 0x4b3322];

// 8 curated seats matching the architectural cutaway diorama + overflow conference seats
const SEAT_BLUEPRINTS: SeatBlueprint[] = [
  // 0: Boss (OWNER) — Corner Executive Desk (-X, -Z corner)
  {
    pos: [-3.25, 0, -2.85],
    rotY: Math.PI * 0.25,
    camOffset: [5.4, 5.2, 5.4],
    shirtColor: 0x1e293b,
    accentColor: 0xd97706,
    hairColor: 0x1e222a,
    skinColor: 0xd89f72,
    screenAccent: '#f59e0b',
    zone: 'BOSS',
  },
  // 1: Manager (E001) — Left Wing Management Desk
  {
    pos: [-3.55, 0, -0.35],
    rotY: -Math.PI * 0.5,
    camOffset: [5.6, 5.0, 4.4],
    shirtColor: 0x1d4ed8,
    accentColor: 0x60a5fa,
    hairColor: 0x3a281d,
    skinColor: 0xefc09b,
    screenAccent: '#38bdf8',
    zone: 'MANAGER',
  },
  // 2: Project Manager (E002) — Back-Center Command Desk
  {
    pos: [-0.85, 0, -3.25],
    rotY: 0,
    camOffset: [4.6, 5.0, 5.8],
    shirtColor: 0x0f766e,
    accentColor: 0x2dd4bf,
    hairColor: 0x4a2e1d,
    skinColor: 0xf1c4a0,
    screenAccent: '#14b8a6',
    zone: 'PM',
  },
  // 3: Employee 1 (E003) — Back-Right Desk Station 1 (Frontend)
  {
    pos: [1.35, 0, -3.25],
    rotY: 0,
    camOffset: [4.2, 4.8, 5.8],
    shirtColor: 0x334155,
    accentColor: 0x38bdf8,
    hairColor: 0x24272f,
    skinColor: 0xedb992,
    screenAccent: '#38bdf8',
    zone: 'EMPLOYEE',
  },
  // 4: Employee 2 (E004) — Back-Right Desk Station 2 (Backend)
  {
    pos: [3.45, 0, -3.05],
    rotY: -Math.PI * 0.15,
    camOffset: [4.2, 4.8, 5.8],
    shirtColor: 0x3730a3,
    accentColor: 0x818cf8,
    hairColor: 0x1e2026,
    skinColor: 0xd99e71,
    screenAccent: '#818cf8',
    zone: 'EMPLOYEE',
  },
  // 5: Employee 3 (E005) — Curved Right Wing Station (AI Engineer)
  {
    pos: [4.05, 0, -0.75],
    rotY: Math.PI * 0.5,
    camOffset: [5.4, 4.8, 4.8],
    shirtColor: 0x0369a1,
    accentColor: 0x22d3ee,
    hairColor: 0x2b1d15,
    skinColor: 0xf0c19d,
    screenAccent: '#22d3ee',
    zone: 'EMPLOYEE',
  },
  // 6: Employee 4 (E006) — Front-Left QA Desk
  {
    pos: [-3.55, 0, 1.85],
    rotY: -Math.PI * 0.5,
    camOffset: [5.6, 4.8, 4.4],
    shirtColor: 0x047857,
    accentColor: 0x34d399,
    hairColor: 0x4f3220,
    skinColor: 0xe8b58d,
    screenAccent: '#34d399',
    zone: 'EMPLOYEE',
  },
  // 7: Employee 5 (E007) — Central Studio Collaboration Table (UI/UX Designer)
  {
    pos: [-0.2, 0, -0.55],
    rotY: Math.PI,
    camOffset: [5.2, 5.0, 5.2],
    shirtColor: 0x7c2d12,
    accentColor: 0xfb923c,
    hairColor: 0x2c221c,
    skinColor: 0xcf9468,
    screenAccent: '#fb923c',
    zone: 'EMPLOYEE',
  },
  // Overflow seats if Boss hires extra staff
  {
    pos: [1.0, 0, -0.55],
    rotY: Math.PI,
    camOffset: [5.2, 5.0, 5.2],
    shirtColor: 0x475569,
    accentColor: 0x94a3b8,
    hairColor: 0x1f242c,
    skinColor: 0xe6b58f,
    screenAccent: '#64748b',
    zone: 'EMPLOYEE',
  },
  {
    pos: [0.4, 0, 1.15],
    rotY: 0,
    camOffset: [5.2, 5.0, 5.2],
    shirtColor: 0x4338ca,
    accentColor: 0xa5b4fc,
    hairColor: 0x3b2a1e,
    skinColor: 0xd89f72,
    screenAccent: '#818cf8',
    zone: 'EMPLOYEE',
  },
];

function createCarpetTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#97969a';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 138 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgba(${v},${v},${v + 2},0.22)`;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.strokeStyle = 'rgba(70,70,76,0.12)';
  ctx.lineWidth = 1;
  for (let p = 0; p <= 512; p += 64) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function drawAnimatedDesktopScreen(scr: AnimatedDesktopScreen, elapsed: number): void {
  const { ctx, mode, accentHex, memberName, appName, onLeave, phase } = scr;
  const t = elapsed + phase;
  const W = 256;
  const H = 160;

  // Base dark OS wallpaper
  ctx.fillStyle = '#090f1d';
  ctx.fillRect(0, 0, W, H);

  // Top OS Window Bar
  ctx.fillStyle = '#162033';
  ctx.fillRect(0, 0, W, 22);

  // Traffic light window buttons
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(10, 11, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(20, 11, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.arc(30, 11, 3, 0, Math.PI * 2);
  ctx.fill();

  // Header app label + active pulse indicator
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 9px monospace';
  const headerLabel = `${memberName.split(' ')[0]} · ${appName}`.slice(0, 29);
  ctx.fillText(headerLabel, 40, 14);

  if (onLeave) {
    // Out-of-office screensaver
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(28, 50, 200, 62);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(28, 50, 200, 62);
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('OUT OF OFFICE · STANDBY', 46, 77);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '9px monospace';
    ctx.fillText('Scheduled Leave Active', 66, 95);
    const dotX = 46 + ((Math.sin(t * 1.4) + 1) * 0.5) * 160;
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(dotX, 126, 16, 3);
    scr.texture.needsUpdate = true;
    return;
  }

  // Blinking live indicator dot in top right
  const liveAlpha = 0.5 + 0.5 * Math.sin(t * 5);
  ctx.fillStyle = `rgba(52, 211, 153, ${liveAlpha.toFixed(2)})`;
  ctx.beginPath();
  ctx.arc(W - 10, 11, 3.2, 0, Math.PI * 2);
  ctx.fill();

  if (mode === 'EXECUTIVE_FINANCE') {
    // Boss: Live Payroll, Monthly Expense Bars & Revenue Trend
    ctx.fillStyle = '#111b2e';
    ctx.fillRect(8, 28, 116, 44);
    ctx.fillRect(130, 28, 118, 44);
    ctx.fillRect(8, 78, 240, 74);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '8px monospace';
    ctx.fillText('MONTHLY PAYROLL', 14, 40);
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('$62,900', 14, 60);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '8px monospace';
    ctx.fillText('OFFICE EXPENSES', 136, 40);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('$8,600', 136, 60);

    // Animated vertical financial bars
    const barCount = 9;
    for (let i = 0; i < barCount; i++) {
      const bx = 18 + i * 25;
      const baseH = 18 + ((i * 11) % 28);
      const wave = Math.sin(t * 2.2 + i * 0.7) * 9;
      const bh = Math.max(8, Math.min(54, baseH + wave));
      ctx.fillStyle = i === barCount - 1 ? '#f59e0b' : i % 2 === 0 ? '#3b82f6' : '#0ea5e9';
      ctx.fillRect(bx, 144 - bh, 14, bh);
    }

    // Animated trend overlay line
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < barCount; i++) {
      const lx = 25 + i * 25;
      const ly = 112 - Math.sin(t * 1.8 + i * 0.65) * 14 - i * 1.4;
      if (i === 0) ctx.moveTo(lx, ly);
      else ctx.lineTo(lx, ly);
    }
    ctx.stroke();
  } else if (mode === 'MANAGER_OPS') {
    // Manager: Team Capacity Gauges + Sprint Delivery Matrix
    const teams = [
      { label: 'FRONTEND', color: '#38bdf8', base: 0.78 },
      { label: 'BACKEND', color: '#818cf8', base: 0.84 },
      { label: 'AI CORE', color: '#22d3ee', base: 0.72 },
      { label: 'QA + UX', color: '#34d399', base: 0.88 },
    ];
    teams.forEach((tm, idx) => {
      const y = 30 + idx * 24;
      ctx.fillStyle = '#94a3b8';
      ctx.font = '8px monospace';
      ctx.fillText(tm.label, 10, y + 10);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(66, y + 2, 148, 10);
      const ratio = Math.min(0.98, Math.max(0.25, tm.base + Math.sin(t * 2.1 + idx) * 0.1));
      ctx.fillStyle = tm.color;
      ctx.fillRect(66, y + 2, 148 * ratio, 10);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(`${Math.round(ratio * 100)}%`, 220, y + 10);
    });

    // Live ops sparkline panel
    ctx.fillStyle = '#111b2e';
    ctx.fillRect(10, 128, 236, 24);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let x = 0; x <= 220; x += 8) {
      const py = 140 + Math.sin(t * 4 + x * 0.08) * 7;
      if (x === 0) ctx.moveTo(18 + x, py);
      else ctx.lineTo(18 + x, py);
    }
    ctx.stroke();
  } else if (mode === 'PM_KANBAN') {
    // Project Manager: Animated 3-Column Kanban Board
    const cols = ['TODO', 'IN PROG', 'DONE'];
    cols.forEach((c, idx) => {
      const cx = 8 + idx * 82;
      ctx.fillStyle = '#111b2e';
      ctx.fillRect(cx, 28, 76, 124);
      ctx.fillStyle = idx === 2 ? '#34d399' : idx === 1 ? '#2dd4bf' : '#94a3b8';
      ctx.font = 'bold 8px monospace';
      ctx.fillText(c, cx + 8, 40);

      // Static cards per column
      for (let k = 0; k < 3; k++) {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(cx + 6, 48 + k * 24, 64, 18);
        ctx.fillStyle = idx === 2 ? '#10b981' : '#38bdf8';
        ctx.fillRect(cx + 10, 54 + k * 24, 28 + ((k * 13) % 24), 4);
      }
    });

    // Smoothly gliding active sprint card across columns
    const slide = (t * 0.35) % 1;
    const cardX = 14 + slide * 164;
    const cardY = 124 - Math.sin(slide * Math.PI) * 14;
    ctx.fillStyle = '#0d9488';
    ctx.fillRect(cardX, cardY, 64, 18);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(cardX + 6, cardY + 7, 38, 4);
  } else if (mode === 'FRONTEND_CODE') {
    // Employee 1: VS Code IDE + Scrolling Syntax-Highlighted React Code
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 22, 46, H - 22);
    for (let f = 0; f < 6; f++) {
      ctx.fillStyle = f === 2 ? '#1e3a5f' : '#1e293b';
      ctx.fillRect(6, 30 + f * 18, 34, 10);
    }

    const scrollOffset = Math.floor(t * 10) % 24;
    const syntaxColors = ['#38bdf8', '#c084fc', '#34d399', '#fbbf24', '#e2e8f0'];
    for (let row = 0; row < 10; row++) {
      const y = 30 + row * 12;
      const lineIdx = row + scrollOffset;
      const indent = (lineIdx % 3) * 10;
      ctx.fillStyle = '#475569';
      ctx.font = '8px monospace';
      ctx.fillText(String(lineIdx + 10), 52, y + 7);

      ctx.fillStyle = syntaxColors[lineIdx % syntaxColors.length];
      ctx.fillRect(72 + indent, y + 1, 24 + ((lineIdx * 17) % 34), 5);
      ctx.fillStyle = syntaxColors[(lineIdx + 2) % syntaxColors.length];
      ctx.fillRect(102 + indent + ((lineIdx * 7) % 18), y + 1, 32 + ((lineIdx * 13) % 42), 5);
    }

    // Blinking IDE cursor
    if (Math.floor(t * 3) % 2 === 0) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(156, 78, 4, 10);
    }

    // Mini UI preview inset on right
    ctx.fillStyle = '#111b2e';
    ctx.fillRect(184, 30, 64, 118);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(190, 38, 52, 16);
    const animW = 24 + ((Math.sin(t * 2.5) + 1) * 0.5) * 26;
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(190, 64, animW, 8);
    ctx.fillStyle = '#34d399';
    ctx.fillRect(190, 80, 44, 24);
  } else if (mode === 'BACKEND_API') {
    // Employee 2: Scrolling Live API Logs + Latency Oscilloscope
    const logs = [
      '200 GET /api/snapshot 11ms',
      '200 POST /api/tasks 19ms',
      '200 PATCH /api/payroll 14ms',
      '201 POST /api/ai/run 84ms',
      '200 GET /api/health 4ms',
      '200 PATCH /api/office 12ms',
    ];
    const startIdx = Math.floor(t * 2.4);
    for (let i = 0; i < 6; i++) {
      const msg = logs[(startIdx + i) % logs.length];
      ctx.fillStyle = msg.startsWith('201') ? '#818cf8' : '#34d399';
      ctx.font = '8.5px monospace';
      ctx.fillText(msg, 10, 36 + i * 13);
    }

    // Live API latency waveform
    ctx.fillStyle = '#111b2e';
    ctx.fillRect(8, 114, 240, 38);
    ctx.strokeStyle = '#818cf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= 228; x += 6) {
      const spike = Math.sin(t * 6 + x * 0.14) * 9 + Math.cos(t * 2.5 + x * 0.05) * 4;
      const y = 133 + spike;
      if (x === 0) ctx.moveTo(14 + x, y);
      else ctx.lineTo(14 + x, y);
    }
    ctx.stroke();
  } else if (mode === 'AI_PIPELINE') {
    // Employee 3: Animated Neural/Agent Graph with Moving Token Pulses
    const nodes: Array<[number, number, string]> = [
      [34, 88, 'IN'],
      [96, 52, 'LLM'],
      [96, 124, 'MEM'],
      [164, 88, 'ACT'],
      [224, 88, 'OUT'],
    ];
    const edges: Array<[number, number]> = [
      [0, 1],
      [0, 2],
      [1, 3],
      [2, 3],
      [3, 4],
    ];

    ctx.strokeStyle = '#1e3a5f';
    ctx.lineWidth = 2;
    edges.forEach(([a, b]) => {
      ctx.beginPath();
      ctx.moveTo(nodes[a][0], nodes[a][1]);
      ctx.lineTo(nodes[b][0], nodes[b][1]);
      ctx.stroke();
    });

    // Traveling glowing data packets
    edges.forEach(([a, b], idx) => {
      const prog = (t * 0.8 + idx * 0.22) % 1;
      const px = nodes[a][0] + (nodes[b][0] - nodes[a][0]) * prog;
      const py = nodes[a][1] + (nodes[b][1] - nodes[a][1]) * prog;
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(px, py, 4, 0, Math.PI * 2);
      ctx.fill();
    });

    nodes.forEach(([nx, ny, label], idx) => {
      const pulse = 13 + Math.sin(t * 3 + idx) * 1.5;
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(nx, ny, pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.font = 'bold 8px monospace';
      ctx.fillText(label, nx - 8, ny + 3);
    });
  } else if (mode === 'QA_RUNNER') {
    // Employee 4: Automated Test Suite Runner with Ticking Green Checks
    const progress = (t * 0.28) % 1;
    const passedCount = Math.min(6, Math.floor(progress * 7));

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(10, 30, 236, 10);
    ctx.fillStyle = '#10b981';
    ctx.fillRect(10, 30, 236 * progress, 10);

    const specs = [
      'auth.rbac.spec.ts',
      'payroll.calc.spec.ts',
      'office3d.raycast.ts',
      'holiday.policy.spec',
      'tasks.hours.spec.ts',
      'gemini.agent.spec',
    ];
    specs.forEach((sp, i) => {
      const y = 55 + i * 16;
      const passed = i < passedCount;
      ctx.fillStyle = passed ? '#34d399' : '#fbbf24';
      ctx.font = 'bold 9px monospace';
      ctx.fillText(passed ? 'PASS' : 'RUN ', 12, y);
      ctx.fillStyle = passed ? '#cbd5e1' : '#94a3b8';
      ctx.fillText(sp, 48, y);
    });
  } else {
    // DESIGN_STUDIO (Employee 5): Figma-style Wireframe Studio + Moving Cursor
    // Left layers panel
    ctx.fillStyle = '#111b2e';
    ctx.fillRect(6, 28, 44, 124);
    for (let l = 0; l < 5; l++) {
      ctx.fillStyle = l === 1 ? accentHex : '#334155';
      ctx.fillRect(12, 36 + l * 18, 32, 8);
    }

    // Artboard frame
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(62, 34, 134, 112);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(70, 42, 118, 22);
    const boxW = 46 + Math.sin(t * 2) * 10;
    ctx.fillStyle = '#fb923c';
    ctx.fillRect(70, 72, boxW, 34);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(70 + boxW + 8, 72, 110 - boxW, 34);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(70, 114, 118, 24);

    // Right color swatches
    const swatches = ['#fb923c', '#38bdf8', '#10b981', '#818cf8', '#f59e0b'];
    swatches.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(208, 36 + i * 20, 36, 14);
    });

    // Animated designer cursor gliding across artboard
    const curX = 115 + Math.cos(t * 2.1) * 38;
    const curY = 88 + Math.sin(t * 2.6) * 26;
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(curX, curY);
    ctx.lineTo(curX + 10, curY + 6);
    ctx.lineTo(curX + 4, curY + 12);
    ctx.closePath();
    ctx.fill();
  }

  scr.texture.needsUpdate = true;
}

function createWallArtTexture(variant: 'geo' | 'warm' | 'arch', maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  if (variant === 'geo') {
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, 256, 320);
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(128, 140, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(64, 240);
    ctx.lineTo(128, 110);
    ctx.lineTo(192, 240);
    ctx.closePath();
    ctx.stroke();
  } else if (variant === 'warm') {
    ctx.fillStyle = '#9a3412';
    ctx.fillRect(0, 0, 256, 320);
    ctx.fillStyle = '#fed7aa';
    ctx.beginPath();
    ctx.arc(128, 128, 74, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(46, 180, 164, 96);
    ctx.fillStyle = '#fb923c';
    ctx.fillRect(68, 200, 120, 56);
  } else {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 256, 320);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(28, 42, 200, 110);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(28, 174, 92, 108);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(136, 174, 92, 108);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 24, 128, 128, 124);
  grad.addColorStop(0, 'rgba(55, 24, 18, 0.34)');
  grad.addColorStop(0.65, 'rgba(55, 24, 18, 0.14)');
  grad.addColorStop(1, 'rgba(55, 24, 18, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
}

/**
 * Rich multi-part 3D Desktop Computer Workstation:
 * Desk mat, beveled monitor(s) with webcam & rear accent glow, angled aluminum stand + VESA hub,
 * 3D desktop PC tower with tinted glass & live status LED, mechanical keyboard with sculpted keycap rows,
 * ergonomic mouse, and desk coffee mug.
 */
function buildMonitorRig(
  screenTex: THREE.CanvasTexture,
  dual: boolean,
  accentHex: string,
  bezelMat: THREE.Material,
  metalMat: THREE.Material,
  castShadow: boolean
): {
  group: THREE.Group;
  screenMat: THREE.MeshStandardMaterial;
  ledMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  const accentColor = new THREE.Color(accentHex);

  const screenMat = new THREE.MeshStandardMaterial({
    map: screenTex,
    emissiveMap: screenTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.45,
    roughness: 0.22,
    metalness: 0.08,
  });

  const deskPadMat = new THREE.MeshStandardMaterial({
    color: 0x1e2530,
    roughness: 0.92,
    metalness: 0.02,
  });

  const keycapMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.65,
    metalness: 0.1,
  });

  const ledMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.85,
    roughness: 0.25,
  });

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.12,
    metalness: 0.85,
    transparent: true,
    opacity: 0.72,
  });

  // Felt desk mat under keyboard & mouse
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.008, 0.36), deskPadMat);
  pad.position.set(0.03, 0.004, 0.22);
  pad.receiveShadow = true;
  group.add(pad);

  const makeScreen = (xOffset: number, rotY: number) => {
    const unit = new THREE.Group();
    unit.position.set(xOffset, 0, -0.04);
    unit.rotation.y = rotY;

    // Sculpted aluminum base + riser foot
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.018, 0.19), metalMat);
    base.position.set(0, 0.009, 0.01);
    base.castShadow = castShadow;
    unit.add(base);

    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.25, 0.032), metalMat);
    neck.position.set(0, 0.135, -0.055);
    neck.rotation.x = 0.12;
    neck.castShadow = castShadow;
    unit.add(neck);

    // Rear VESA mount hub
    const vesa = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.032), bezelMat);
    vesa.position.set(0, 0.34, -0.05);
    unit.add(vesa);

    // Main beveled display housing
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.43, 0.034), bezelMat);
    panel.position.set(0, 0.36, -0.02);
    panel.castShadow = castShadow;
    unit.add(panel);

    // Bottom metallic chin accent + power LED
    const chin = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.026, 0.038), metalMat);
    chin.position.set(0, 0.155, -0.018);
    unit.add(chin);

    const powerLed = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.008, 0.006), ledMat);
    powerLed.position.set(0.29, 0.155, 0.004);
    unit.add(powerLed);

    // Top 3D Webcam bar
    const webcam = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.026, 0.036), bezelMat);
    webcam.position.set(0, 0.588, -0.012);
    unit.add(webcam);

    // Rear subtle ambient accent light strip
    const backGlow = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.018, 0.012), ledMat);
    backGlow.position.set(0, 0.43, -0.042);
    unit.add(backGlow);

    // Live animated IPS display plane
    const display = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 0.37), screenMat);
    display.position.set(0, 0.37, -0.002);
    unit.add(display);

    return unit;
  };

  if (dual) {
    group.add(makeScreen(-0.37, 0.15));
    group.add(makeScreen(0.37, -0.15));
  } else {
    group.add(makeScreen(0, 0));
  }

  // 3D Desktop PC Tower beside the monitor
  const towerX = dual ? 0.84 : 0.52;
  const tower = new THREE.Group();
  tower.position.set(towerX, 0, -0.08);
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.39, 0.34), bezelMat);
  chassis.position.y = 0.195;
  chassis.castShadow = castShadow;
  tower.add(chassis);

  const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.31, 0.26), glassMat);
  sideGlass.position.set(-0.091, 0.2, 0.0);
  tower.add(sideGlass);

  const frontLedStrip = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.31, 0.012), ledMat);
  frontLedStrip.position.set(-0.068, 0.2, 0.172);
  tower.add(frontLedStrip);

  const gpuGlow = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.025, 0.18), ledMat);
  gpuGlow.position.set(-0.075, 0.17, 0.01);
  tower.add(gpuGlow);
  group.add(tower);

  // Sculpted 3D Mechanical Keyboard with 3 keycap rows + accent Escape/Enter keys
  const kbGroup = new THREE.Group();
  kbGroup.position.set(-0.02, 0.014, 0.22);
  const kbBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.016, 0.15), bezelMat);
  kbBase.castShadow = castShadow;
  kbGroup.add(kbBase);

  for (let r = 0; r < 3; r++) {
    const rowMesh = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.012, 0.028), keycapMat);
    rowMesh.position.set(0, 0.012, -0.042 + r * 0.04);
    kbGroup.add(rowMesh);
  }
  const escKey = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.015, 0.026), ledMat);
  escKey.position.set(-0.175, 0.013, -0.042);
  kbGroup.add(escKey);
  group.add(kbGroup);

  // Sculpted 3D Ergonomic Mouse
  const mouseBody = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.024, 0.11), bezelMat);
  mouseBody.position.set(0.3, 0.02, 0.23);
  mouseBody.castShadow = castShadow;
  group.add(mouseBody);

  const scrollWheel = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.01, 0.024), ledMat);
  scrollWheel.position.set(0.3, 0.033, 0.195);
  group.add(scrollWheel);

  // Ceramic Coffee Mug on desk corner
  const mugMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.085, 12), mugMat);
  mug.position.set(-0.4, 0.0425, 0.24);
  mug.castShadow = castShadow;
  group.add(mug);

  return { group, screenMat, ledMat };
}

/**
 * 3D Creative Laptop + Companion Studio Monitor Rig for Employee 5 at the Central Table
 * so ALL 8 members have live animated 3D computer screens!
 */
function buildLaptopWorkstationRig(
  screenTex: THREE.CanvasTexture,
  accentHex: string,
  bezelMat: THREE.Material,
  metalMat: THREE.Material,
  castShadow: boolean
): {
  group: THREE.Group;
  screenMat: THREE.MeshStandardMaterial;
  ledMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  const accentColor = new THREE.Color(accentHex);

  const screenMat = new THREE.MeshStandardMaterial({
    map: screenTex,
    emissiveMap: screenTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.45,
    roughness: 0.22,
    metalness: 0.08,
  });

  const ledMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.85,
    roughness: 0.25,
  });

  const deskPadMat = new THREE.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.92 });

  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.008, 0.38), deskPadMat);
  pad.position.set(0.04, 0.004, 0.05);
  group.add(pad);

  // Angled aluminum pro laptop stand + deck
  const laptopDeck = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.018, 0.27), metalMat);
  laptopDeck.position.set(-0.08, 0.018, 0.06);
  laptopDeck.castShadow = castShadow;
  group.add(laptopDeck);

  const laptopKeys = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.008, 0.14), bezelMat);
  laptopKeys.position.set(-0.08, 0.03, 0.04);
  group.add(laptopKeys);

  // Open 16" laptop display facing the designer
  const lidGroup = new THREE.Group();
  lidGroup.position.set(-0.08, 0.025, -0.075);
  lidGroup.rotation.x = -0.22;
  const lidBody = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.27, 0.016), bezelMat);
  lidBody.position.set(0, 0.135, 0);
  lidBody.castShadow = castShadow;
  lidGroup.add(lidBody);

  const lidDisplay = new THREE.Mesh(new THREE.PlaneGeometry(0.37, 0.24), screenMat);
  lidDisplay.position.set(0, 0.135, 0.009);
  lidGroup.add(lidDisplay);
  group.add(lidGroup);

  // Companion 3D Vertical Studio Monitor right beside laptop
  const sideUnit = new THREE.Group();
  sideUnit.position.set(0.32, 0, -0.05);
  sideUnit.rotation.y = -0.22;
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.016, 0.14), metalMat);
  stand.position.y = 0.008;
  sideUnit.add(stand);
  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.22, 0.03), metalMat);
  pole.position.set(0, 0.12, -0.035);
  sideUnit.add(pole);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.025), bezelMat);
  frame.position.set(0, 0.3, -0.015);
  frame.castShadow = castShadow;
  sideUnit.add(frame);
  const sideDisplay = new THREE.Mesh(new THREE.PlaneGeometry(0.33, 0.3), screenMat);
  sideDisplay.position.set(0, 0.3, -0.001);
  sideUnit.add(sideDisplay);
  const accentBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.014, 0.01), ledMat);
  accentBar.position.set(0, 0.47, -0.015);
  sideUnit.add(accentBar);
  group.add(sideUnit);

  // Wireless mouse
  const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.095), bezelMat);
  mouse.position.set(0.24, 0.016, 0.12);
  group.add(mouse);

  return { group, screenMat, ledMat };
}

function buildCompositeOfficeChair(
  chairFabricMat: THREE.Material,
  metalMat: THREE.Material,
  castShadow: boolean
): THREE.Group {
  const chair = new THREE.Group();

  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.34), metalMat);
    leg.position.set(Math.sin(angle) * 0.15, 0.045, Math.cos(angle) * 0.15);
    leg.rotation.y = angle;
    chair.add(leg);

    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.03, 10), chairFabricMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(Math.sin(angle) * 0.3, 0.025, Math.cos(angle) * 0.3);
    chair.add(wheel);
  }

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.38, 12), metalMat);
  stem.position.y = 0.24;
  stem.castShadow = castShadow;
  chair.add(stem);

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.075, 0.5), chairFabricMat);
  seat.position.set(0, 0.45, 0);
  seat.castShadow = castShadow;
  seat.receiveShadow = true;
  chair.add(seat);

  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.56, 0.04), metalMat);
  spine.position.set(0, 0.72, -0.24);
  chair.add(spine);

  const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.54, 0.065), chairFabricMat);
  backrest.position.set(0, 0.78, -0.22);
  backrest.rotation.x = -0.08;
  backrest.castShadow = castShadow;
  chair.add(backrest);

  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.18, 0.04), metalMat);
    post.position.set(side * 0.26, 0.54, -0.02);
    chair.add(post);

    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.03, 0.28), chairFabricMat);
    pad.position.set(side * 0.26, 0.64, 0.02);
    chair.add(pad);
  }

  return chair;
}

function buildCompositeCharacter(opts: {
  shirtColor: number;
  accentColor: number;
  hairColor: number;
  skinColor: number;
  isBoss: boolean;
  isManager: boolean;
  isPm: boolean;
  onLeave: boolean;
  castShadow: boolean;
}): {
  group: THREE.Group;
  leftHand: THREE.Object3D;
  rightHand: THREE.Object3D;
  headGroup: THREE.Object3D;
} {
  const person = new THREE.Group();

  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x262c36, roughness: 0.85, metalness: 0.02 });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: opts.onLeave ? 0x94a3b8 : opts.shirtColor,
    roughness: 0.72,
    metalness: 0.05,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: opts.accentColor,
    roughness: 0.35,
    metalness: 0.25,
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: opts.skinColor, roughness: 0.68, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: opts.hairColor, roughness: 0.82, metalness: 0.04 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.45, metalness: 0.12 });

  for (const side of [-1, 1]) {
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.13, 0.34), pantsMat);
    thigh.position.set(side * 0.11, 0.53, 0.14);
    thigh.castShadow = opts.castShadow;
    person.add(thigh);

    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.4, 0.12), pantsMat);
    shin.position.set(side * 0.11, 0.31, 0.28);
    shin.castShadow = opts.castShadow;
    person.add(shin);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.08, 0.21), shoeMat);
    shoe.position.set(side * 0.11, 0.08, 0.32);
    person.add(shoe);
  }

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.48, 0.22), shirtMat);
  torso.position.set(0, 0.82, -0.02);
  torso.castShadow = opts.castShadow;
  person.add(torso);

  const accent = new THREE.Mesh(
    new THREE.BoxGeometry(opts.isBoss ? 0.1 : 0.07, 0.24, 0.03),
    accentMat
  );
  accent.position.set(0, 0.87, 0.098);
  person.add(accent);

  let leftHand!: THREE.Mesh;
  let rightHand!: THREE.Mesh;

  for (const side of [-1, 1]) {
    const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.28, 0.11), shirtMat);
    upperArm.position.set(side * 0.25, 0.86, 0.02);
    upperArm.rotation.x = -0.35;
    upperArm.castShadow = opts.castShadow;
    person.add(upperArm);

    const foreArm = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.095, 0.27), shirtMat);
    foreArm.position.set(side * 0.22, 0.74, 0.19);
    foreArm.rotation.y = side * -0.18;
    foreArm.castShadow = opts.castShadow;
    person.add(foreArm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), skinMat);
    hand.position.set(side * 0.18, 0.74, 0.34);
    person.add(hand);
    if (side === -1) leftHand = hand;
    else rightHand = hand;
  }

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.09, 10), skinMat);
  neck.position.set(0, 1.09, 0.0);
  person.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.24, 0.01);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 16), skinMat);
  head.castShadow = opts.castShadow;
  headGroup.add(head);

  const hairTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.152, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hairTop.position.set(0, 0.02, -0.01);
  hairTop.castShadow = opts.castShadow;
  headGroup.add(hairTop);

  if (opts.isPm) {
    const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 12), hairMat);
    hairBack.position.set(0, -0.03, -0.13);
    headGroup.add(hairBack);
  }

  person.add(headGroup);

  if (opts.isBoss || opts.isManager) {
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.045, 0.015), accentMat);
    badge.position.set(0.11, 0.94, 0.112);
    person.add(badge);
  }

  return { group: person, leftHand, rightHand, headGroup };
}

function buildPottedPlant(castShadow: boolean): THREE.Group {
  const plant = new THREE.Group();
  const potMat = new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.65, metalness: 0.04 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x44362c, roughness: 0.95 });
  const leafMatA = new THREE.MeshStandardMaterial({ color: 0x3f7d4d, roughness: 0.6 });
  const leafMatB = new THREE.MeshStandardMaterial({ color: 0x2d623b, roughness: 0.65 });

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.36, 16), potMat);
  pot.position.y = 0.18;
  pot.castShadow = castShadow;
  pot.receiveShadow = true;
  plant.add(pot);

  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.04, 14), soilMat);
  soil.position.y = 0.35;
  plant.add(soil);

  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2;
    const leaf = new THREE.Mesh(
      new THREE.ConeGeometry(0.09, 0.46, 5),
      i % 2 === 0 ? leafMatA : leafMatB
    );
    leaf.position.set(Math.sin(angle) * 0.12, 0.56 + (i % 2) * 0.06, Math.cos(angle) * 0.12);
    leaf.rotation.z = -Math.sin(angle) * 0.45;
    leaf.rotation.x = Math.cos(angle) * 0.45;
    leaf.castShadow = castShadow;
    plant.add(leaf);
  }

  return plant;
}

function buildCubeShelf(
  width: number,
  height: number,
  depth: number,
  whiteMat: THREE.Material,
  binMat: THREE.Material,
  woodMat: THREE.Material,
  castShadow: boolean
): THREE.Group {
  const shelf = new THREE.Group();
  const cols = 3;
  const rows = 3;
  const thick = 0.045;

  const left = new THREE.Mesh(new THREE.BoxGeometry(thick, height, depth), whiteMat);
  left.position.set(-width / 2 + thick / 2, height / 2, 0);
  left.castShadow = castShadow;
  shelf.add(left);

  const right = new THREE.Mesh(new THREE.BoxGeometry(thick, height, depth), whiteMat);
  right.position.set(width / 2 - thick / 2, height / 2, 0);
  right.castShadow = castShadow;
  shelf.add(right);

  for (let r = 0; r <= rows; r++) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(width, thick, depth), whiteMat);
    board.position.set(0, r * (height / rows) + (r === 0 ? thick / 2 : -thick / 2), 0);
    board.castShadow = castShadow;
    board.receiveShadow = true;
    shelf.add(board);
  }

  for (let c = 1; c < cols; c++) {
    const div = new THREE.Mesh(new THREE.BoxGeometry(thick * 0.8, height - thick, depth - 0.02), whiteMat);
    div.position.set(-width / 2 + c * (width / cols), height / 2, 0);
    shelf.add(div);
  }

  const cellW = width / cols - 0.08;
  const cellH = height / rows - 0.08;
  for (let c = 0; c < cols; c++) {
    const cx = -width / 2 + (c + 0.5) * (width / cols);
    const bin = new THREE.Mesh(new THREE.BoxGeometry(cellW, cellH, depth - 0.06), binMat);
    bin.position.set(cx, cellH / 2 + thick, 0);
    shelf.add(bin);

    const bookStack = new THREE.Mesh(
      new THREE.BoxGeometry(cellW * 0.55, cellH * 0.65, depth * 0.6),
      c % 2 === 0 ? woodMat : binMat
    );
    bookStack.position.set(cx - 0.04, height / rows + cellH * 0.35 + thick, 0);
    shelf.add(bookStack);
  }

  return shelf;
}

export function buildOfficeScene(
  scene: THREE.Scene,
  snapshot: CompanySnapshot,
  opts: { isSoftwareGl: boolean; maxAnisotropy: number }
): BuiltOfficeScene {
  const root = new THREE.Group();
  scene.add(root);
  const castShadow = !opts.isSoftwareGl;

  const disposableTextures: THREE.Texture[] = [];
  const registerTex = <T extends THREE.Texture>(t: T): T => {
    disposableTextures.push(t);
    return t;
  };

  // --- Architectural Palette & PBR Materials ---
  const carpetTex = registerTex(createCarpetTexture(opts.maxAnisotropy));
  const floorMat = new THREE.MeshStandardMaterial({
    map: carpetTex,
    roughness: 0.92,
    metalness: 0.02,
  });
  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0xe6e0db,
    roughness: 0.85,
    metalness: 0.02,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xf7f5f2,
    roughness: 0.88,
    metalness: 0.02,
  });
  const wallTopMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.6,
    metalness: 0.02,
  });
  const deskWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xfafafa,
    roughness: 0.34,
    metalness: 0.04,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.28,
    metalness: 0.82,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.36,
    metalness: 0.65,
  });
  const chairFabricMat = new THREE.MeshStandardMaterial({
    color: 0x22262e,
    roughness: 0.84,
    metalness: 0.05,
  });
  const oakWoodMat = new THREE.MeshStandardMaterial({
    color: 0xc9965b,
    roughness: 0.62,
    metalness: 0.05,
  });
  const sofaCreamMat = new THREE.MeshStandardMaterial({
    color: 0xefe7dc,
    roughness: 0.88,
    metalness: 0.02,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x5c4237,
    roughness: 0.52,
    metalness: 0.08,
  });
  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff5ee,
    emissive: new THREE.Color(0xffece0),
    emissiveIntensity: 0.55,
    roughness: 0.15,
    metalness: 0.05,
  });

  // --- 1. Architectural Floor Slab + Soft Studio Ground Shadow ---
  const roomW = 11.4;
  const roomD = 10.2;

  const shadowTex = registerTex(createContactShadowTexture());
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(17.5, 16.5),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = -0.37;
  root.add(shadowPlane);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(roomW + 0.5, 0.36, roomD + 0.5), plinthMat);
  plinth.position.set(0, -0.18, 0);
  plinth.receiveShadow = true;
  root.add(plinth);

  const floor = new THREE.Mesh(new THREE.BoxGeometry(roomW, 0.04, roomD), floorMat);
  floor.position.set(0, 0.01, 0);
  floor.receiveShadow = true;
  root.add(floor);

  // --- 2. Cutaway Back Walls + Recessed Windows + Framed Wall Art ---
  const wallH = 3.15;
  const wallT = 0.28;

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(roomW + wallT, wallH, wallT), wallMat);
  backWall.position.set(-wallT / 2, wallH / 2, -roomD / 2 - wallT / 2);
  backWall.receiveShadow = true;
  backWall.castShadow = castShadow;
  root.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, wallH, roomD), wallMat);
  leftWall.position.set(-roomW / 2 - wallT / 2, wallH / 2, 0);
  leftWall.receiveShadow = true;
  leftWall.castShadow = castShadow;
  root.add(leftWall);

  const backCap = new THREE.Mesh(new THREE.BoxGeometry(roomW + wallT + 0.04, 0.06, wallT + 0.04), wallTopMat);
  backCap.position.set(-wallT / 2, wallH + 0.03, -roomD / 2 - wallT / 2);
  root.add(backCap);

  const leftCap = new THREE.Mesh(new THREE.BoxGeometry(wallT + 0.04, 0.06, roomD + 0.04), wallTopMat);
  leftCap.position.set(-roomW / 2 - wallT / 2, wallH + 0.03, 0);
  root.add(leftCap);

  const backWin1 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.55, 0.08), windowGlowMat);
  backWin1.position.set(0.3, 1.85, -roomD / 2 + 0.02);
  root.add(backWin1);

  const backWin2 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.55, 0.08), windowGlowMat);
  backWin2.position.set(4.1, 1.85, -roomD / 2 + 0.02);
  root.add(backWin2);

  const leftWin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.55, 2.7), windowGlowMat);
  leftWin.position.set(-roomW / 2 + 0.02, 1.85, 1.4);
  root.add(leftWin);

  const addWallFrame = (
    pos: [number, number, number],
    rotY: number,
    variant: 'geo' | 'warm' | 'arch',
    w = 0.85,
    h = 1.05
  ) => {
    const g = new THREE.Group();
    g.position.set(...pos);
    g.rotation.y = rotY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.05), darkMetalMat);
    frame.castShadow = castShadow;
    g.add(frame);
    const artTex = registerTex(createWallArtTexture(variant, opts.maxAnisotropy));
    const canvasMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: artTex, roughness: 0.45 })
    );
    canvasMesh.position.z = 0.028;
    g.add(canvasMesh);
    root.add(g);
  };

  addWallFrame([-2.6, 1.95, -roomD / 2 + 0.04], 0, 'geo', 0.86, 1.04);
  addWallFrame([2.3, 1.95, -roomD / 2 + 0.04], 0, 'warm', 0.86, 1.04);
  addWallFrame([-roomW / 2 + 0.04, 1.95, -1.7], Math.PI / 2, 'arch', 0.92, 1.1);

  // --- 3. Continuous White L/U Perimeter Workstations ---
  const deskH = 0.74;
  const deskThick = 0.06;

  const addDeskSegment = (x: number, z: number, w: number, d: number) => {
    const top = new THREE.Mesh(new THREE.BoxGeometry(w, deskThick, d), deskWhiteMat);
    top.position.set(x, deskH, z);
    top.castShadow = castShadow;
    top.receiveShadow = true;
    root.add(top);
  };

  addDeskSegment(0.5, -4.35, 9.8, 1.15);
  addDeskSegment(-4.85, -0.5, 1.15, 7.2);
  addDeskSegment(-4.35, -3.95, 1.8, 1.75);
  addDeskSegment(5.0, -2.0, 1.15, 4.1);

  const pedestalCoords: Array<[number, number]> = [
    [-4.85, 2.85],
    [-4.85, -1.85],
    [-2.05, -4.4],
    [0.25, -4.4],
    [2.45, -4.4],
    [5.0, -0.25],
  ];
  for (const [px, pz] of pedestalCoords) {
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.52, deskH - 0.06, 0.62), deskWhiteMat);
    ped.position.set(px, (deskH - 0.06) / 2 + 0.03, pz);
    ped.castShadow = castShadow;
    ped.receiveShadow = true;
    root.add(ped);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.64), metalMat);
    handle.position.set(px, 0.52, pz);
    root.add(handle);
  }

  // Office printer / scanner station on left wing
  const printer = new THREE.Group();
  printer.position.set(-4.85, deskH + 0.03, 0.65);
  const pBody = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.34, 0.56), darkMetalMat);
  pBody.position.y = 0.17;
  pBody.castShadow = castShadow;
  printer.add(pBody);
  const pPaper = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 0.22), deskWhiteMat);
  pPaper.position.set(0.34, 0.12, 0);
  printer.add(pPaper);
  root.add(printer);

  // Boss brass desk lamp on executive corner
  const lamp = new THREE.Group();
  lamp.position.set(-4.95, deskH + 0.03, -4.35);
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.03, 14), oakWoodMat);
  lampBase.position.y = 0.015;
  lamp.add(lampBase);
  const lampArm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 10), metalMat);
  lampArm.position.set(0.05, 0.22, 0.05);
  lampArm.rotation.z = -0.22;
  lamp.add(lampArm);
  const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.16, 14), darkMetalMat);
  lampShade.position.set(0.13, 0.42, 0.12);
  lampShade.rotation.z = 0.35;
  lamp.add(lampShade);
  root.add(lamp);

  // --- 4. Central Conference / Collaboration Table ---
  const confGroup = new THREE.Group();
  confGroup.position.set(0.35, 0, 0.3);
  const confTop = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.06, 1.38), deskWhiteMat);
  confTop.position.y = 0.74;
  confTop.castShadow = castShadow;
  confTop.receiveShadow = true;
  confGroup.add(confTop);

  for (const sx of [-1.25, 1.25]) {
    for (const sz of [-0.56, 0.56]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.06), metalMat);
      leg.position.set(sx, 0.36, sz);
      leg.castShadow = castShadow;
      confGroup.add(leg);
    }
  }

  const centerBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.1, 14), oakWoodMat);
  centerBowl.position.set(0.82, 0.82, 0.08);
  confGroup.add(centerBowl);

  for (const gx of [-0.8, 0.2, 1.15]) {
    const guestChair = buildCompositeOfficeChair(chairFabricMat, metalMat, castShadow);
    guestChair.position.set(gx, 0, 0.92);
    guestChair.rotation.y = Math.PI;
    guestChair.scale.setScalar(0.88);
    confGroup.add(guestChair);
  }
  root.add(confGroup);

  // --- 5. Front Lounge Area ---
  const sofa = new THREE.Group();
  sofa.position.set(-1.3, 0, 3.65);
  sofa.rotation.y = Math.PI * 0.18;
  const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.34, 0.84), sofaCreamMat);
  sofaBase.position.y = 0.23;
  sofaBase.castShadow = castShadow;
  sofaBase.receiveShadow = true;
  sofa.add(sofaBase);
  const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.56, 0.22), sofaCreamMat);
  sofaBack.position.set(0, 0.58, 0.31);
  sofaBack.castShadow = castShadow;
  sofa.add(sofaBack);
  for (const sx of [-0.98, 0.98]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.44, 0.84), sofaCreamMat);
    arm.position.set(sx, 0.44, 0);
    arm.castShadow = castShadow;
    sofa.add(arm);
  }
  root.add(sofa);

  const coffeeTable = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.32, 0.56), oakWoodMat);
  coffeeTable.position.set(-0.2, 0.16, 2.75);
  coffeeTable.rotation.y = Math.PI * 0.18;
  coffeeTable.castShadow = castShadow;
  coffeeTable.receiveShadow = true;
  root.add(coffeeTable);

  const loungeChair = new THREE.Group();
  loungeChair.position.set(1.15, 0, 3.45);
  loungeChair.rotation.y = -Math.PI * 0.32;
  const lcSeat = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.36, 0.86), leatherMat);
  lcSeat.position.y = 0.22;
  lcSeat.castShadow = castShadow;
  loungeChair.add(lcSeat);
  const lcBack = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.54, 0.22), leatherMat);
  lcBack.position.set(0, 0.56, 0.32);
  lcBack.castShadow = castShadow;
  loungeChair.add(lcBack);
  root.add(loungeChair);

  const easel = new THREE.Group();
  easel.position.set(2.3, 0, 2.35);
  easel.rotation.y = -Math.PI * 0.25;
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.05, 0.05), deskWhiteMat);
  board.position.set(0, 1.15, 0);
  board.rotation.x = -0.14;
  board.castShadow = castShadow;
  easel.add(board);
  for (const lx of [-0.32, 0.32]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.55, 8), oakWoodMat);
    leg.position.set(lx, 0.75, 0.05);
    leg.rotation.x = -0.14;
    easel.add(leg);
  }
  root.add(easel);

  const leftShelf = buildCubeShelf(1.55, 1.65, 0.42, deskWhiteMat, darkMetalMat, oakWoodMat, castShadow);
  leftShelf.position.set(-4.85, 0.02, 4.1);
  leftShelf.rotation.y = Math.PI / 2;
  root.add(leftShelf);

  const rightShelf = buildCubeShelf(2.2, 1.45, 0.44, deskWhiteMat, darkMetalMat, oakWoodMat, castShadow);
  rightShelf.position.set(3.55, 0.02, 2.15);
  rightShelf.rotation.y = -Math.PI * 0.04;
  root.add(rightShelf);

  const plant1 = buildPottedPlant(castShadow);
  plant1.position.set(2.25, 0.02, 3.35);
  root.add(plant1);

  const plant2 = buildPottedPlant(castShadow);
  plant2.position.set(-4.65, 0.02, -4.45);
  plant2.scale.setScalar(0.82);
  root.add(plant2);

  // --- 6. Build Interactive 3D Characters + Animated 3D Computers for ALL 8+ Members ---
  const orderedMembers: Array<{ member: EmployeePublic; roleLabel: string }> = [
    { member: snapshot.owner, roleLabel: 'Boss' },
    ...snapshot.employees
      .filter((e) => e.roleLevel === 'MANAGER' || e.roleLevel === 'CEO')
      .map((m) => ({ member: m, roleLabel: 'Manager' })),
    ...snapshot.employees
      .filter((e) => e.roleLevel === 'PROJECT_MANAGER')
      .map((m) => ({ member: m, roleLabel: 'Project Manager' })),
    ...snapshot.employees
      .filter((e) => e.roleLevel !== 'MANAGER' && e.roleLevel !== 'CEO' && e.roleLevel !== 'PROJECT_MANAGER')
      .map((m) => ({ member: m, roleLabel: 'Employee' })),
  ];

  // Desk workstation coordinates mapped for ALL 8 seats (0-6 perimeter desktops, 7 central studio dual-rig)
  const deskMonitorMounts: Array<
    | { pos: [number, number, number]; rotY: number; kind: 'DESKTOP'; dual: boolean }
    | { pos: [number, number, number]; rotY: number; kind: 'STUDIO_LAPTOP' }
  > = [
    { pos: [-4.15, deskH + 0.03, -3.75], rotY: Math.PI * 0.25, kind: 'DESKTOP', dual: true }, // 0 Boss
    { pos: [-4.68, deskH + 0.03, -0.35], rotY: Math.PI * 0.5, kind: 'DESKTOP', dual: true }, // 1 Manager
    { pos: [-0.85, deskH + 0.03, -4.3], rotY: 0, kind: 'DESKTOP', dual: true }, // 2 PM
    { pos: [1.35, deskH + 0.03, -4.3], rotY: 0, kind: 'DESKTOP', dual: false }, // 3 Emp 1
    { pos: [3.65, deskH + 0.03, -4.2], rotY: -Math.PI * 0.15, kind: 'DESKTOP', dual: false }, // 4 Emp 2
    { pos: [4.85, deskH + 0.03, -0.75], rotY: -Math.PI * 0.5, kind: 'DESKTOP', dual: false }, // 5 Emp 3
    { pos: [-4.68, deskH + 0.03, 1.85], rotY: Math.PI * 0.5, kind: 'DESKTOP', dual: false }, // 6 Emp 4
    { pos: [-0.2, deskH + 0.03, 0.22], rotY: Math.PI, kind: 'STUDIO_LAPTOP' }, // 7 Emp 5 (Central Studio Table)
  ];

  const actors: OfficeMemberActor[] = [];
  const hitProxies: THREE.Mesh[] = [];
  const animatedScreens: AnimatedDesktopScreen[] = [];
  const animatedActors: AnimatedActorRig[] = [];

  orderedMembers.forEach((item, index) => {
    const bp = SEAT_BLUEPRINTS[index] ?? {
      pos: [-1.5 + (index - 8) * 1.1, 0, 1.2],
      rotY: 0,
      camOffset: [4.8, 4.8, 4.8] as [number, number, number],
      shirtColor: 0x334155,
      accentColor: 0x3b82f6,
      hairColor: HAIR_TONES[index % HAIR_TONES.length],
      skinColor: SKIN_TONES[index % SKIN_TONES.length],
      screenAccent: '#3b82f6',
      zone: 'EMPLOYEE' as const,
    };

    const emp = item.member;
    const isBoss = emp.roleLevel === 'OWNER';
    const isManager = emp.roleLevel === 'MANAGER' || emp.roleLevel === 'CEO';
    const isPm = emp.roleLevel === 'PROJECT_MANAGER';

    const actorGroup = new THREE.Group();
    actorGroup.position.set(bp.pos[0], 0.03, bp.pos[2]);

    const characterRotY =
      index === 0
        ? -Math.PI * 0.75
        : index === 1 || index === 6
          ? -Math.PI * 0.5
          : index === 2 || index === 3
            ? Math.PI
            : index === 4
              ? Math.PI * 0.85
              : index === 5
                ? Math.PI * 0.5
                : 0;

    const unitGroup = new THREE.Group();
    unitGroup.rotation.y = characterRotY;

    const chair = buildCompositeOfficeChair(chairFabricMat, metalMat, castShadow);
    unitGroup.add(chair);

    const charRig = buildCompositeCharacter({
      shirtColor: bp.shirtColor,
      accentColor: bp.accentColor,
      hairColor: bp.hairColor,
      skinColor: bp.skinColor,
      isBoss,
      isManager,
      isPm,
      onLeave: emp.onLeave,
      castShadow,
    });
    unitGroup.add(charRig.group);
    actorGroup.add(unitGroup);

    const baseRingColor = isBoss
      ? 0xd97706
      : isManager
        ? 0x2563eb
        : isPm
          ? 0x0d9488
          : 0x64748b;
    const ringMat = new THREE.MeshStandardMaterial({
      color: baseRingColor,
      emissive: new THREE.Color(baseRingColor),
      emissiveIntensity: isBoss ? 0.35 : 0.15,
      roughness: 0.4,
      metalness: 0.1,
      transparent: true,
      opacity: isBoss ? 0.85 : 0.45,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.58, 32), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    actorGroup.add(ring);

    const hitProxy = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.58, 1.6, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitProxy.position.y = 0.8;
    hitProxy.layers.set(1);
    hitProxy.userData.memberId = emp.id;
    actorGroup.add(hitProxy);
    hitProxies.push(hitProxy);

    root.add(actorGroup);

    // Mount live animated 3D computer rig for this seat
    let screenMaterial: THREE.MeshStandardMaterial | undefined;
    let ledMat: THREE.MeshStandardMaterial | undefined;
    const mount = deskMonitorMounts[index];
    if (mount) {
      const screenCanvas = document.createElement('canvas');
      screenCanvas.width = 256;
      screenCanvas.height = 160;
      const screenCtx = screenCanvas.getContext('2d')!;
      const screenTex = registerTex(new THREE.CanvasTexture(screenCanvas));
      screenTex.colorSpace = THREE.SRGBColorSpace;
      screenTex.anisotropy = opts.maxAnisotropy;

      const animScreen: AnimatedDesktopScreen = {
        canvas: screenCanvas,
        ctx: screenCtx,
        texture: screenTex,
        mode: emp.computerScreenMode || 'FRONTEND_CODE',
        accentHex: bp.screenAccent,
        memberName: emp.name,
        appName: emp.activeComputerApp || emp.title,
        onLeave: emp.onLeave,
        phase: index * 1.15,
      };
      drawAnimatedDesktopScreen(animScreen, 0);
      animatedScreens.push(animScreen);

      const rig =
        mount.kind === 'STUDIO_LAPTOP'
          ? buildLaptopWorkstationRig(screenTex, bp.screenAccent, darkMetalMat, metalMat, castShadow)
          : buildMonitorRig(screenTex, mount.dual, bp.screenAccent, darkMetalMat, metalMat, castShadow);

      rig.group.position.set(...mount.pos);
      rig.group.rotation.y = mount.rotY;
      root.add(rig.group);
      screenMaterial = rig.screenMat;
      ledMat = rig.ledMat;
    }

    animatedActors.push({
      leftHand: charRig.leftHand,
      rightHand: charRig.rightHand,
      headGroup: charRig.headGroup,
      baseLeftY: charRig.leftHand.position.y,
      baseRightY: charRig.rightHand.position.y,
      ledMat,
      onLeave: emp.onLeave,
      phase: index * 1.37,
    });

    const seatPosition = new THREE.Vector3(bp.pos[0], 0.8, bp.pos[2]);
    const cameraFocusPos = new THREE.Vector3(
      bp.pos[0] + bp.camOffset[0],
      bp.camOffset[1],
      bp.pos[2] + bp.camOffset[2]
    );

    actors.push({
      memberId: emp.id,
      name: emp.name,
      title: emp.title,
      roleLabel: item.roleLabel,
      roleLevel: emp.roleLevel,
      presence: emp.presence,
      onLeave: emp.onLeave,
      activeComputerApp: emp.activeComputerApp || emp.title,
      seatPosition,
      cameraFocusPos,
      rootGroup: actorGroup,
      ringMesh: ring,
      ringMaterial: ringMat,
      hitProxy,
      screenMaterial,
    });
  });

  // Throttle canvas screen redraws (~10fps on GPU, ~3.5fps on Software WebGL) for zero lag
  let lastScreenDraw = -10;
  const screenInterval = opts.isSoftwareGl ? 0.28 : 0.095;

  const updateAnimations = (elapsed: number, forceScreens = false) => {
    if (forceScreens || elapsed - lastScreenDraw >= screenInterval) {
      lastScreenDraw = elapsed;
      for (const scr of animatedScreens) {
        drawAnimatedDesktopScreen(scr, elapsed);
      }
    }

    for (const rig of animatedActors) {
      if (rig.onLeave) continue;
      const t = elapsed + rig.phase;
      // Subtle realistic typing motion on keyboard
      rig.leftHand.position.y = rig.baseLeftY + Math.sin(t * 7.5) * 0.011;
      rig.rightHand.position.y = rig.baseRightY + Math.cos(t * 8.1) * 0.011;
      // Gentle screen-scanning head glance
      rig.headGroup.rotation.y = Math.sin(t * 0.9) * 0.13;
      rig.headGroup.rotation.x = Math.sin(t * 1.4) * 0.035;
      // Subtle PC tower LED breathing
      if (rig.ledMat) {
        rig.ledMat.emissiveIntensity = 0.65 + Math.sin(t * 2.6) * 0.25;
      }
    }
  };

  const dispose = () => {
    scene.remove(root);
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material.dispose();
        }
      }
    });
    disposableTextures.forEach((t) => t.dispose());
  };

  return { actors, hitProxies, updateAnimations, dispose };
}
