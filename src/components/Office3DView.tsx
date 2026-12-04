import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Eye, RotateCcw, Wallet } from 'lucide-react';
import { buildOfficeScene, OfficeMemberActor } from '../three/buildOfficeScene';
import type { CompanySnapshot } from '../types';
import type { NavTab } from './DashboardView';

interface Office3DViewProps {
  snapshot: CompanySnapshot;
  selectedMemberId: string | null;
  onSelectMember: (memberId: string) => void;
  onNavigate?: (tab: NavTab) => void;
}

type CameraPresetKey = 'overview' | 'boss' | 'leadership' | 'squad' | 'top';

const CAMERA_PRESETS: Record<
  CameraPresetKey,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: { label: 'Isometric View', pos: [11.2, 9.8, 11.4], target: [0.0, 0.5, -0.3] },
  boss: { label: 'Boss Corner', pos: [2.4, 5.2, 2.8], target: [-3.3, 0.8, -2.9] },
  leadership: { label: 'Manager & PM', pos: [4.2, 6.4, 5.4], target: [-2.1, 0.8, -1.8] },
  squad: { label: '5 Employees', pos: [7.4, 6.8, 6.2], target: [1.5, 0.7, -1.2] },
  top: { label: 'Floor Plan', pos: [0.0, 16.5, 0.8], target: [0.0, 0.0, -0.2] },
};

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function formatMoney(amount: number, currency = '$'): string {
  return `${currency}${Math.round(amount).toLocaleString()}`;
}

export function Office3DView({
  snapshot,
  selectedMemberId,
  onSelectMember,
  onNavigate,
}: Office3DViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onSelectRef = useRef(onSelectMember);
  onSelectRef.current = onSelectMember;

  const selectedIdRef = useRef<string | null>(selectedMemberId);
  selectedIdRef.current = selectedMemberId;

  const [hoveredInfo, setHoveredInfo] = useState<{
    memberId: string;
    name: string;
    title: string;
    roleLabel: string;
    x: number;
    y: number;
  } | null>(null);
  const [activePreset, setActivePreset] = useState<CameraPresetKey>('overview');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  const sceneControllerRef = useRef<{
    focusPreset: (key: CameraPresetKey) => void;
    focusMember: (memberId: string) => void;
    syncSelection: (memberId: string | null) => void;
  } | null>(null);

  const orderedRoster = useMemo(() => {
    const boss = { member: snapshot.owner, roleTag: 'Boss' };
    const managers = snapshot.employees
      .filter((e) => e.roleLevel === 'MANAGER' || e.roleLevel === 'CEO')
      .map((m) => ({ member: m, roleTag: 'Manager' }));
    const pms = snapshot.employees
      .filter((e) => e.roleLevel === 'PROJECT_MANAGER')
      .map((m) => ({ member: m, roleTag: 'PM' }));
    const employees = snapshot.employees
      .filter(
        (e) =>
          e.roleLevel !== 'MANAGER' &&
          e.roleLevel !== 'CEO' &&
          e.roleLevel !== 'PROJECT_MANAGER'
      )
      .map((m) => ({ member: m, roleTag: 'Employee' }));
    return [boss, ...managers, ...pms, ...employees];
  }, [snapshot.owner, snapshot.employees]);

  // Office-wide financial & calendar summary for top-left HUD
  const officeFinanceSummary = useMemo(() => {
    const currency = snapshot.officePolicy?.currency || '$';
    const allPeople = [snapshot.owner, ...snapshot.employees];
    const totalPayroll = allPeople.reduce(
      (sum, p) => sum + (p.monthlySalary || 0) + (p.bonusThisMonth || 0),
      0
    );
    const totalOpsExpenses = (snapshot.monthlyExpenses || []).reduce(
      (sum, exp) => sum + (exp.amount || 0),
      0
    );
    return {
      currency,
      totalPayroll,
      totalOpsExpenses,
      grandTotal: totalPayroll + totalOpsExpenses,
      workingDays: snapshot.officePolicy?.totalWorkingDaysInMonth ?? 22,
      holidaysCount: (snapshot.holidays || []).length,
      monthLabel: snapshot.officePolicy?.monthLabel || 'This Month',
    };
  }, [snapshot.owner, snapshot.employees, snapshot.monthlyExpenses, snapshot.officePolicy, snapshot.holidays]);

  // Compute quick live stats for hovered member tooltip (Work, Desktop App, Salary, Days/Holidays)
  const hoveredStats = useMemo(() => {
    if (!hoveredInfo) return null;
    const currency = snapshot.officePolicy?.currency || '$';
    const member =
      hoveredInfo.memberId === 'OWNER'
        ? snapshot.owner
        : snapshot.employees.find((e) => e.id === hoveredInfo.memberId);

    const salaryLine = member
      ? `${formatMoney((member.monthlySalary || 0) + (member.bonusThisMonth || 0), currency)}/mo · ${member.daysWorkedThisMonth ?? 16}/${member.workingDaysPerMonth ?? 22}d worked · ${member.holidaysTakenThisMonth ?? 0} leave`
      : '';

    const appLine = member?.activeComputerApp || 'Active Workstation';

    if (hoveredInfo.memberId === 'OWNER') {
      const openCount = snapshot.tasks.filter((t) => t.status !== 'Completed').length;
      const doneCount = snapshot.tasks.filter(
        (t) => t.status === 'Completed' || t.status === 'Verified'
      ).length;
      return {
        appLine,
        workLine: `${doneCount} verified · ${openCount} open tasks (${snapshot.projects.length} projects)`,
        salaryLine,
      };
    }

    const tasks = snapshot.tasks.filter((t) => t.assignedToId === hoveredInfo.memberId);
    const est = tasks.reduce((s, t) => s + (t.estimatedHours ?? 12), 0);
    const used = tasks.reduce((s, t) => s + (t.hoursWorked ?? 0), 0);
    const left = Math.max(0, Math.round((est - used) * 10) / 10);
    const pct = est > 0 ? Math.min(100, Math.round((used / est) * 100)) : 0;
    return {
      appLine,
      workLine: `${used}h done · ${left}h remaining (${pct}%)`,
      salaryLine,
    };
  }, [hoveredInfo, snapshot.owner, snapshot.employees, snapshot.officePolicy, snapshot.projects.length, snapshot.tasks]);

  // Rebuild key only when member list/names/leave statuses/active apps change
  const sceneSignature = useMemo(
    () =>
      `${snapshot.owner.name}:${snapshot.owner.activeComputerApp}:${snapshot.employees
        .map((e) => `${e.id}:${e.name}:${e.roleLevel}:${e.onLeave}:${e.activeComputerApp}`)
        .join('|')}`,
    [snapshot.owner.name, snapshot.owner.activeComputerApp, snapshot.employees]
  );

  // Mount Three.js scene cleanly inside isolated canvas container
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL is unavailable in this browser.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 960, container.clientHeight || 620);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const studioBg = new THREE.Color(0xe39b86);
    scene.background = studioBg;
    scene.fog = new THREE.Fog(studioBg, 26, 48);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const width = container.clientWidth || 960;
    const height = container.clientHeight || 620;
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.2, 100);
    camera.position.set(...CAMERA_PRESETS.overview.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.overview.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 4.6;
    controls.maxDistance = 24;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.minPolarAngle = 0.12;
    controls.update();

    const hemiLight = new THREE.HemisphereLight(0xf6f9ff, 0xc77d69, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e8, 2.1);
    keyLight.position.set(11, 16, 9);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 38;
    const d = 9.5;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.65);
    rimLight.position.set(-10, 8, -8);
    scene.add(rimLight);

    const built = buildOfficeScene(scene, snapshot, {
      isSoftwareGl,
      maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // --- Live Animated Render Loop (GPU rAF + Software WebGL Fence-Paced Loop) ---
    let frameId = 0;
    let disposed = false;
    let hoveredMemberId: string | null = null;
    let cameraGoalPos: THREE.Vector3 | null = null;
    let cameraGoalTarget: THREE.Vector3 | null = null;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function applyVisualHighlights() {
      const selId = selectedIdRef.current;
      for (const actor of built.actors) {
        const isSelected = actor.memberId === selId;
        const isHovered = actor.memberId === hoveredMemberId;
        const scale = isSelected ? 1.2 : isHovered ? 1.12 : 1.0;
        actor.ringMesh.scale.set(scale, scale, 1);
        actor.ringMaterial.opacity = isSelected
          ? 0.98
          : isHovered
            ? 0.85
            : actor.roleLevel === 'OWNER'
              ? 0.8
              : 0.42;
        actor.ringMaterial.emissiveIntensity = isSelected ? 0.8 : isHovered ? 0.5 : 0.16;
      }
    }

    function tick() {
      if (disposed) return;

      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      if (cameraGoalPos && cameraGoalTarget) {
        if (isSoftwareGl) {
          camera.position.copy(cameraGoalPos);
          controls.target.copy(cameraGoalTarget);
          cameraGoalPos = null;
          cameraGoalTarget = null;
        } else {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, cameraGoalPos.x, 6, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, cameraGoalPos.y, 6, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, cameraGoalPos.z, 6, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, cameraGoalTarget.x, 6, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, cameraGoalTarget.y, 6, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, cameraGoalTarget.z, 6, dt);

          const posDist = camera.position.distanceTo(cameraGoalPos);
          const tgtDist = controls.target.distanceTo(cameraGoalTarget);
          if (posDist < 0.04 && tgtDist < 0.04) {
            camera.position.copy(cameraGoalPos);
            controls.target.copy(cameraGoalTarget);
            cameraGoalPos = null;
            cameraGoalTarget = null;
          }
        }
      }

      controls.update();
      built.updateAnimations(elapsed);
      applyVisualHighlights();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    const onControlStart = () => {
      cameraGoalPos = null;
      cameraGoalTarget = null;
    };
    controls.addEventListener('start', onControlStart);

    sceneControllerRef.current = {
      focusPreset: (key) => {
        const preset = CAMERA_PRESETS[key];
        _vec3A.set(...preset.pos);
        _vec3B.set(...preset.target);
        cameraGoalPos = _vec3A.clone();
        cameraGoalTarget = _vec3B.clone();
      },
      focusMember: (memberId) => {
        const actor = built.actors.find((a) => a.memberId === memberId);
        if (!actor) return;
        cameraGoalPos = actor.cameraFocusPos.clone();
        cameraGoalTarget = actor.seatPosition.clone();
      },
      syncSelection: () => {
        // Highlight picked up immediately on next tick
      },
    };

    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let pointerDownX = 0;
    let pointerDownY = 0;
    let lastMoveCheck = 0;

    const pickActorAt = (clientX: number, clientY: number): OfficeMemberActor | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(built.hitProxies, false);
      if (hits.length === 0) return null;
      const memberId = hits[0].object.userData.memberId as string | undefined;
      return built.actors.find((a) => a.memberId === memberId) ?? null;
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastMoveCheck < 45) return;
      lastMoveCheck = now;
      const actor = pickActorAt(e.clientX, e.clientY);
      const nextHover = actor?.memberId ?? null;
      if (nextHover !== hoveredMemberId) {
        hoveredMemberId = nextHover;
        renderer.domElement.style.cursor = actor ? 'pointer' : 'grab';
      }
      if (actor) {
        const rect = container.getBoundingClientRect();
        setHoveredInfo({
          memberId: actor.memberId,
          name: actor.name,
          title: actor.title,
          roleLabel: actor.roleLabel,
          x: Math.min(Math.max(e.clientX - rect.left + 14, 12), rect.width - 280),
          y: Math.max(e.clientY - rect.top - 16, 12),
        });
      } else {
        setHoveredInfo(null);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (moved > 6) return;
      const actor = pickActorAt(e.clientX, e.clientY);
      if (actor) {
        cameraGoalPos = actor.cameraFocusPos.clone();
        cameraGoalTarget = actor.seatPosition.clone();
        onSelectRef.current(actor.memberId);
      }
    };

    const onPointerLeave = () => {
      if (hoveredMemberId !== null) {
        hoveredMemberId = null;
        setHoveredInfo(null);
        renderer.domElement.style.cursor = 'grab';
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('3D graphics context paused. Reload or click Reset View to restore.');
    };

    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const resizeObserver = new ResizeObserver(() => {
      if (disposed || !container) return;
      const w = container.clientWidth || 960;
      const h = container.clientHeight || 620;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Start live animation loop
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      built.dispose();
      envTarget.dispose();
      renderer.dispose();
      sceneControllerRef.current = null;
    };
  }, [sceneSignature]);

  useEffect(() => {
    sceneControllerRef.current?.syncSelection(selectedMemberId);
  }, [selectedMemberId]);

  function handlePresetClick(key: CameraPresetKey) {
    setActivePreset(key);
    sceneControllerRef.current?.focusPreset(key);
  }

  function handleDockSelectMember(memberId: string) {
    sceneControllerRef.current?.focusMember(memberId);
    onSelectMember(memberId);
  }

  return (
    <div className="relative w-full h-[calc(100vh-128px)] min-h-[580px] rounded-xl overflow-hidden border border-slate-200 bg-[#e39b86]">
      {/* Isolated WebGL Canvas Container */}
      <div ref={mountRef} className="w-full h-full" />

      {/* WebGL Fallback Notice */}
      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-900/80 p-6">
          <div className="bg-white rounded-lg p-6 max-w-md text-center space-y-3">
            <div className="font-display font-semibold text-slate-900">3D Office Notice</div>
            <p className="text-sm text-slate-600">{webglError}</p>
          </div>
        </div>
      )}

      {/* Minimal Top-Left Office Specification & Finance/Calendar Summary (Solid Surface, Zero backdrop-blur) */}
      <div className="pointer-events-none absolute top-4 left-4 z-10 max-w-md">
        <div className="pointer-events-auto bg-white/95 border border-slate-200/90 rounded-lg px-4 py-3 shadow-sm space-y-1.5">
          <div className="text-[11px] font-mono text-slate-500">
            {snapshot.companyName} · {officeFinanceSummary.monthLabel} · Live 3D Workstations
          </div>
          <div className="font-display text-sm font-semibold text-slate-900">
            1 Boss · {snapshot.employees.filter((e) => e.roleLevel === 'MANAGER' || e.roleLevel === 'CEO').length} Manager ·{' '}
            {snapshot.employees.filter((e) => e.roleLevel === 'PROJECT_MANAGER').length} Project Manager ·{' '}
            {
              snapshot.employees.filter(
                (e) =>
                  e.roleLevel !== 'MANAGER' &&
                  e.roleLevel !== 'CEO' &&
                  e.roleLevel !== 'PROJECT_MANAGER'
              ).length
            }{' '}
            Employees
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono text-slate-700 tabular-nums pt-1 border-t border-slate-100">
            <span>
              Spend:{' '}
              <strong className="text-slate-900">
                {formatMoney(officeFinanceSummary.grandTotal, officeFinanceSummary.currency)}
              </strong>
            </span>
            <span className="text-slate-300">·</span>
            <span>{officeFinanceSummary.workingDays} Working Days</span>
            <span className="text-slate-300">·</span>
            <span>{officeFinanceSummary.holidaysCount} Holidays</span>
          </div>
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-[11px] text-slate-500">
              Click any member to inspect tasks, salary, days & screen.
            </span>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('finance')}
                className="text-[11px] font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Wallet className="w-3 h-3" />
                <span>Payroll & Holidays</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Live Hover Tooltip over 3D Character */}
      {hoveredInfo && hoveredStats && (
        <div
          className="pointer-events-none absolute z-20 w-68 bg-slate-900 text-white rounded-lg px-3.5 py-2.5 shadow-lg border border-slate-700"
          style={{ left: hoveredInfo.x, top: hoveredInfo.y }}
        >
          <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-300">
            <span>{hoveredInfo.roleLabel}</span>
            <span>{hoveredInfo.memberId}</span>
          </div>
          <div className="mt-0.5 text-sm font-semibold truncate">{hoveredInfo.name}</div>
          <div className="text-xs text-slate-300 truncate">{hoveredInfo.title}</div>
          <div className="mt-2 pt-1.5 border-t border-slate-700/80 text-[11px] text-sky-300 truncate">
            Desktop: {hoveredStats.appLine}
          </div>
          <div className="mt-0.5 text-[11px] font-mono text-amber-300 tabular-nums">
            {hoveredStats.workLine}
          </div>
          {hoveredStats.salaryLine && (
            <div className="mt-0.5 text-[11px] font-mono text-emerald-300 tabular-nums">
              {hoveredStats.salaryLine}
            </div>
          )}
        </div>
      )}

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 w-[min(920px,95%)] flex flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="mb-1.5 px-3 py-1 rounded-md bg-white/95 border border-slate-200 text-xs font-medium text-slate-700 hover:text-slate-900 inline-flex items-center gap-1.5 shadow-sm whitespace-nowrap"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Show Office Controls & Roster</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Hide Controls</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="w-full bg-white/95 border border-slate-200 rounded-xl p-3 shadow-md space-y-2.5">
            {/* Row 1: Camera Presets */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-500 mr-1 inline-flex items-center gap-1">
                  <Eye className="w-3.5 h-3.5" />
                  <span>Camera:</span>
                </span>
                {(Object.keys(CAMERA_PRESETS) as CameraPresetKey[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handlePresetClick(key)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      activePreset === key
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {CAMERA_PRESETS[key].label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => handlePresetClick('overview')}
                className="px-2.5 py-1 rounded-md border border-slate-200 text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset View</span>
              </button>
            </div>

            {/* Row 2: Direct Clickable 8-Member Office Seats */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {orderedRoster.map(({ member, roleTag }) => {
                const isSelected = selectedMemberId === member.id;
                const roleAccent =
                  roleTag === 'Boss'
                    ? 'text-amber-700'
                    : roleTag === 'Manager'
                      ? 'text-blue-700'
                      : roleTag === 'PM'
                        ? 'text-teal-700'
                        : 'text-slate-500';
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => handleDockSelectMember(member.id)}
                    className={`px-2.5 py-1.5 rounded-md border text-left transition-colors shrink-0 ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50 text-slate-900'
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-[10px] font-mono">
                      <span className={`font-semibold ${roleAccent}`}>{roleTag}</span>
                      <span className="text-slate-400">· {member.id}</span>
                    </div>
                    <div className="text-xs font-medium truncate max-w-[115px]">{member.name}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
