import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Expand,
  Hand,
  Maximize2,
  Minimize2,
  MoveHorizontal,
  PanelBottomClose,
  PanelBottomOpen,
  RotateCcw,
  Shrink,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ANATOMY_PARTS, UI_TEXT } from '../data/i18n';
import {
  AnatomyPartId,
  LabModule,
  Language,
  MeasurementMode,
  MetrologyReading,
  ObjectKind,
} from '../types/caliper';
import { formatNumber, formatSigned, getPrecisionDigits, snapToVc } from '../utils/metrology';

interface CaliperCanvasProps {
  module: LabModule;
  lang: Language;
  sMm: number;
  n: number;
  jawOpeningMm: number;
  zeroErrorMm: number;
  reading: MetrologyReading;
  measurementMode: MeasurementMode;
  objectKind: ObjectKind;
  objectSizeMm: number;
  isJawsClosedForCheck: boolean;
  showAnatomyLabels: boolean;
  selectedPart: AnatomyPartId;
  onSelectPart: (part: AnatomyPartId) => void;
  onJawChange: (newJawMm: number) => void;
  quizMode: boolean;
  showQuizGuides: boolean;
  onQuickCloseJaws?: () => void;
  onQuickMeasureObject?: () => void;
  isStageExpanded?: boolean;
  onToggleStageExpanded?: () => void;
}

interface HotspotHit {
  id: AnatomyPartId;
  /** World coordinates inside the caliper stage */
  x: number;
  y: number;
  r: number;
}

interface LoupeBounds {
  cx: number;
  cy: number;
  r: number;
  pxPerMm: number;
}

interface LayoutGeometry {
  W: number;
  H: number;
  stageBottomY: number;
  pxPerMm: number;
  x0: number;
  beamY: number;
  beamH: number;
  beamRightX: number;
  vernierZeroX: number;
  vernierSpanPx: number;
  carriageLeftX: number;
  carriageRightX: number;
  carriageTopY: number;
  carriageBottomY: number;
  hotspots: HotspotHit[];
  loupeBounds: LoupeBounds | null;
}

interface CameraState {
  zoom: number;
  panX: number;
  panY: number;
}

const MIN_ZOOM = 0.75;
const MAX_ZOOM = 8.0;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const CaliperCanvas: React.FC<CaliperCanvasProps> = ({
  module,
  lang,
  sMm,
  n,
  jawOpeningMm,
  zeroErrorMm,
  reading,
  measurementMode,
  objectKind,
  objectSizeMm,
  isJawsClosedForCheck,
  showAnatomyLabels,
  selectedPart,
  onSelectPart,
  onJawChange,
  quizMode,
  showQuizGuides,
  onQuickCloseJaws,
  onQuickMeasureObject,
  isStageExpanded = false,
  onToggleStageExpanded,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const geomRef = useRef<LayoutGeometry | null>(null);

  // Camera zoom & pan state (ref for 60 FPS zero-lag rendering + React state for UI toolbar)
  const cameraRef = useRef<CameraState>({ zoom: 1, panX: 0, panY: 0 });
  const [zoomUi, setZoomUi] = useState<number>(1);
  const [panMode, setPanMode] = useState<boolean>(false);
  const [spacePressed, setSpacePressed] = useState<boolean>(false);
  const [showOpticalBench, setShowOpticalBench] = useState<boolean>(true);

  // Optical Loupe own zoom & horizontal scrub offset (mm)
  const loupeViewRef = useRef<{ zoomFactor: number; panMm: number }>({
    zoomFactor: 1,
    panMm: 0,
  });

  // Smooth camera flight animation
  const camAnimRef = useRef<{
    active: boolean;
    startTime: number;
    duration: number;
    from: CameraState;
    to: CameraState;
  } | null>(null);

  // Pointer tracking for jaw drag, camera pan, loupe scrub, and 2-finger pinch zoom
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{
    active: boolean;
    startDist: number;
    startMidX: number;
    startMidY: number;
    startCam: CameraState;
  }>({
    active: false,
    startDist: 1,
    startMidX: 0,
    startMidY: 0,
    startCam: { zoom: 1, panX: 0, panY: 0 },
  });

  const dragRef = useRef<{
    mode: 'none' | 'jaw' | 'pan' | 'loupe';
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startJawMm: number;
    startPanX: number;
    startPanY: number;
    startLoupePanMm: number;
  }>({
    mode: 'none',
    pointerId: -1,
    startClientX: 0,
    startClientY: 0,
    startJawMm: 0,
    startPanX: 0,
    startPanY: 0,
    startLoupePanMm: 0,
  });

  const [hoveredPart, setHoveredPart] = useState<AnatomyPartId | null>(null);
  const [cursorStyle, setCursorStyle] = useState<string>('default');
  const [canvasSize, setCanvasSize] = useState<{ w: number; h: number }>({ w: 800, h: 580 });

  // Reset loupe manual scrub when switching modules or changing jaw/object programmatically
  useEffect(() => {
    loupeViewRef.current.panMm = 0;
  }, [module, objectKind]);

  // Spacebar temporary pan shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' &&
        !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
      ) {
        setSpacePressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Keep latest props in ref for smooth 60 FPS requestAnimationFrame drawing
  const stateRef = useRef({
    module,
    lang,
    sMm,
    n,
    jawOpeningMm,
    zeroErrorMm,
    reading,
    measurementMode,
    objectKind,
    objectSizeMm,
    isJawsClosedForCheck,
    showAnatomyLabels,
    selectedPart,
    hoveredPart,
    quizMode,
    showQuizGuides,
    showOpticalBench,
  });

  stateRef.current = {
    module,
    lang,
    sMm,
    n,
    jawOpeningMm,
    zeroErrorMm,
    reading,
    measurementMode,
    objectKind,
    objectSizeMm,
    isJawsClosedForCheck,
    showAnatomyLabels,
    selectedPart,
    hoveredPart,
    quizMode,
    showQuizGuides,
    showOpticalBench,
  };

  // Clamp camera pan so the caliper never gets completely lost off-screen
  const clampCamera = useCallback((cam: CameraState, W: number, H: number): CameraState => {
    const z = clamp(cam.zoom, MIN_ZOOM, MAX_ZOOM);
    const marginX = W * 0.72;
    const marginY = H * 0.65;
    const minPanX = -W * z + W * 0.15;
    const maxPanX = marginX;
    const minPanY = -H * z + H * 0.15;
    const maxPanY = marginY;
    return {
      zoom: z,
      panX: clamp(cam.panX, minPanX, maxPanX),
      panY: clamp(cam.panY, minPanY, maxPanY),
    };
  }, []);

  const setCameraImmediate = useCallback(
    (next: CameraState) => {
      camAnimRef.current = null;
      const clamped = clampCamera(next, canvasSize.w, canvasSize.h);
      cameraRef.current = clamped;
      setZoomUi(clamped.zoom);
    },
    [canvasSize.w, canvasSize.h, clampCamera]
  );

  const animateCameraTo = useCallback(
    (target: CameraState, duration = 260) => {
      const clamped = clampCamera(target, canvasSize.w, canvasSize.h);
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (prefersReduced) {
        setCameraImmediate(clamped);
        return;
      }
      camAnimRef.current = {
        active: true,
        startTime: performance.now(),
        duration,
        from: { ...cameraRef.current },
        to: clamped,
      };
      setZoomUi(clamped.zoom);
    },
    [canvasSize.w, canvasSize.h, clampCamera, setCameraImmediate]
  );

  // Zoom around a specific screen point (default: center of caliper viewport)
  const zoomAroundPoint = useCallback(
    (targetZoom: number, screenX?: number, screenY?: number, animated = false) => {
      const g = geomRef.current;
      const cx = screenX ?? canvasSize.w * 0.5;
      const cy = screenY ?? (g ? g.stageBottomY * 0.5 : canvasSize.h * 0.4);
      const cur = cameraRef.current;
      const nextZoom = clamp(targetZoom, MIN_ZOOM, MAX_ZOOM);
      const worldX = (cx - cur.panX) / cur.zoom;
      const worldY = (cy - cur.panY) / cur.zoom;
      const nextCam: CameraState = {
        zoom: nextZoom,
        panX: cx - worldX * nextZoom,
        panY: cy - worldY * nextZoom,
      };
      if (animated) {
        animateCameraTo(nextCam, 200);
      } else {
        setCameraImmediate(nextCam);
      }
    },
    [canvasSize.w, canvasSize.h, animateCameraTo, setCameraImmediate]
  );

  // Focus camera directly onto any world point (worldX, worldY) at targetZoom
  const focusWorldPoint = useCallback(
    (worldX: number, worldY: number, targetZoom: number) => {
      const g = geomRef.current;
      const viewCenterX = canvasSize.w * 0.5;
      const viewCenterY = g ? g.stageBottomY * 0.52 : canvasSize.h * 0.42;
      const nextZoom = clamp(targetZoom, MIN_ZOOM, MAX_ZOOM);
      animateCameraTo(
        {
          zoom: nextZoom,
          panX: viewCenterX - worldX * nextZoom,
          panY: viewCenterY - worldY * nextZoom,
        },
        300
      );
    },
    [canvasSize.w, canvasSize.h, animateCameraTo]
  );

  const handleFocusZero = useCallback(() => {
    const g = geomRef.current;
    if (!g) return;
    focusWorldPoint(g.x0 + 4 * g.pxPerMm, g.beamY + g.beamH * 0.85, 4.2);
  }, [focusWorldPoint]);

  const handleFocusVernier = useCallback(() => {
    const g = geomRef.current;
    if (!g) return;
    const focusX = g.vernierZeroX + Math.min(g.vernierSpanPx * 0.45, 45);
    focusWorldPoint(focusX, g.beamY + g.beamH * 0.9, 4.2);
  }, [focusWorldPoint]);

  const handleResetView = useCallback(() => {
    loupeViewRef.current = { zoomFactor: 1, panMm: 0 };
    animateCameraTo({ zoom: 1, panX: 0, panY: 0 }, 240);
  }, [animateCameraTo]);

  // Observe container size
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 50 && height > 50) {
          setCanvasSize({ w: Math.floor(width), h: Math.floor(height) });
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Native wheel zoom listener (non-passive so preventDefault stops page scroll)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const g = geomRef.current;

      // Check if cursor is inside the Circular Magnifying Loupe
      if (g && g.loupeBounds) {
        const dx = mx - g.loupeBounds.cx;
        const dy = my - g.loupeBounds.cy;
        if (dx * dx + dy * dy <= g.loupeBounds.r * g.loupeBounds.r) {
          const factor = Math.exp(-e.deltaY * 0.0018);
          loupeViewRef.current.zoomFactor = clamp(
            loupeViewRef.current.zoomFactor * factor,
            0.55,
            3.2
          );
          return;
        }
      }

      // Otherwise cursor-anchored zoom on the entire Caliper Stage!
      const zoomFactor = Math.exp(-e.deltaY * 0.0018);
      zoomAroundPoint(cameraRef.current.zoom * zoomFactor, mx, my, false);
    };

    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [zoomAroundPoint]);

  // Main 60 FPS render loop
  useEffect(() => {
    let rafId = 0;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = (timeMs: number) => {
      // Advance smooth camera animation if active
      const anim = camAnimRef.current;
      if (anim && anim.active) {
        const elapsed = timeMs - anim.startTime;
        const progress = Math.min(1, elapsed / anim.duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        cameraRef.current = {
          zoom: anim.from.zoom + (anim.to.zoom - anim.from.zoom) * eased,
          panX: anim.from.panX + (anim.to.panX - anim.from.panX) * eased,
          panY: anim.from.panY + (anim.to.panY - anim.from.panY) * eased,
        };
        if (progress >= 1) {
          camAnimRef.current = null;
        }
      }

      const { w: W, h: H } = canvasSize;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const targetW = Math.round(W * dpr);
      const targetH = Math.round(H * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const st = stateRef.current;

      const geom = drawScene(
        ctx,
        W,
        H,
        timeMs,
        st,
        cameraRef.current,
        loupeViewRef.current
      );
      geomRef.current = geom;

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [canvasSize]);

  // Coordinate conversions between screen space and caliper world space
  const screenToWorld = (sx: number, sy: number) => {
    const cam = cameraRef.current;
    return {
      x: (sx - cam.panX) / cam.zoom,
      y: (sy - cam.panY) / cam.zoom,
    };
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement> | React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const hitTestLoupe = (sx: number, sy: number): boolean => {
    const g = geomRef.current;
    if (!g || !g.loupeBounds) return false;
    const dx = sx - g.loupeBounds.cx;
    const dy = sy - g.loupeBounds.cy;
    return dx * dx + dy * dy <= g.loupeBounds.r * g.loupeBounds.r;
  };

  const hitTestHotspot = (sx: number, sy: number): AnatomyPartId | null => {
    const g = geomRef.current;
    if (!g || sy > g.stageBottomY) return null;
    const wp = screenToWorld(sx, sy);
    const camZoom = cameraRef.current.zoom;
    for (const hs of g.hotspots) {
      const dx = wp.x - hs.x;
      const dy = wp.y - hs.y;
      const hitR = (hs.r + 7) / Math.min(camZoom, 2.2);
      if (dx * dx + dy * dy <= hitR * hitR) {
        return hs.id;
      }
    }
    return null;
  };

  const hitTestCarriage = (sx: number, sy: number): boolean => {
    const g = geomRef.current;
    if (!g || sy > g.stageBottomY) return false;
    const wp = screenToWorld(sx, sy);
    return (
      wp.x >= g.carriageLeftX - 16 &&
      wp.x <= g.carriageRightX + 20 &&
      wp.y >= g.carriageTopY - 12 &&
      wp.y <= g.carriageBottomY + 14
    );
  };

  const clampJawForPhysics = (rawMm: number): number => {
    const st = stateRef.current;
    const maxBeamOpen = 68;
    if (st.module === 1) {
      return Math.max(0, Math.min(58, rawMm));
    }
    if (st.module === 3 && st.isJawsClosedForCheck) {
      return 0;
    }
    if (st.module === 2) {
      if (st.measurementMode === 'external') {
        return Math.max(st.objectSizeMm, Math.min(maxBeamOpen, rawMm));
      }
      return Math.max(0, Math.min(st.objectSizeMm, rawMm));
    }
    return Math.max(st.objectSizeMm, Math.min(maxBeamOpen, rawMm));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    activePointersRef.current.set(e.pointerId, pt);
    e.currentTarget.setPointerCapture(e.pointerId);

    // 2-finger touch pinch-to-zoom initialization
    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchRef.current = {
        active: true,
        startDist: Math.max(10, dist),
        startMidX: (pts[0].x + pts[1].x) * 0.5,
        startMidY: (pts[0].y + pts[1].y) * 0.5,
        startCam: { ...cameraRef.current },
      };
      dragRef.current.mode = 'none';
      return;
    }

    // 1. Drag inside Circular Magnifying Loupe -> scrub loupe across any scale position!
    if (hitTestLoupe(pt.x, pt.y)) {
      dragRef.current = {
        mode: 'loupe',
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startJawMm: jawOpeningMm,
        startPanX: cameraRef.current.panX,
        startPanY: cameraRef.current.panY,
        startLoupePanMm: loupeViewRef.current.panMm,
      };
      setCursorStyle('grabbing');
      return;
    }

    const forcePan = panMode || spacePressed || e.button === 1;

    // 2. Module 1 Hotspot pin click (when not forcing pan)
    if (!forcePan && module === 1 && showAnatomyLabels) {
      const hit = hitTestHotspot(pt.x, pt.y);
      if (hit) {
        onSelectPart(hit);
        return;
      }
    }

    // 3. Sliding Vernier Carriage drag (when not forcing pan)
    if (!forcePan && hitTestCarriage(pt.x, pt.y) && !(module === 3 && isJawsClosedForCheck)) {
      dragRef.current = {
        mode: 'jaw',
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startJawMm: jawOpeningMm,
        startPanX: cameraRef.current.panX,
        startPanY: cameraRef.current.panY,
        startLoupePanMm: loupeViewRef.current.panMm,
      };
      setCursorStyle('grabbing');
      return;
    }

    // 4. Pan camera freely when dragging anywhere on the caliper stage!
    const g = geomRef.current;
    if (!g || pt.y <= g.stageBottomY || forcePan) {
      camAnimRef.current = null;
      dragRef.current = {
        mode: 'pan',
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startJawMm: jawOpeningMm,
        startPanX: cameraRef.current.panX,
        startPanY: cameraRef.current.panY,
        startLoupePanMm: loupeViewRef.current.panMm,
      };
      setCursorStyle('grabbing');
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, pt);
    }

    // Handle active 2-finger pinch zoom + pan
    if (pinchRef.current.active && activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) * 0.5;
      const midY = (pts[0].y + pts[1].y) * 0.5;
      const scaleRatio = dist / pinchRef.current.startDist;
      const startCam = pinchRef.current.startCam;
      const nextZoom = clamp(startCam.zoom * scaleRatio, MIN_ZOOM, MAX_ZOOM);

      const worldMidX = (pinchRef.current.startMidX - startCam.panX) / startCam.zoom;
      const worldMidY = (pinchRef.current.startMidY - startCam.panY) / startCam.zoom;

      setCameraImmediate({
        zoom: nextZoom,
        panX: midX - worldMidX * nextZoom,
        panY: midY - worldMidY * nextZoom,
      });
      return;
    }

    const g = geomRef.current;

    if (dragRef.current.mode === 'jaw' && g) {
      const deltaPx = (e.clientX - dragRef.current.startClientX) / cameraRef.current.zoom;
      const deltaMm = deltaPx / g.pxPerMm;
      const rawNext = dragRef.current.startJawMm + deltaMm;
      const clamped = clampJawForPhysics(rawNext);
      const snapped = snapToVc(clamped, reading.vcMm);
      const finalMm = clampJawForPhysics(snapped);
      onJawChange(finalMm);
      return;
    }

    if (dragRef.current.mode === 'pan') {
      const dx = e.clientX - dragRef.current.startClientX;
      const dy = e.clientY - dragRef.current.startClientY;
      setCameraImmediate({
        zoom: cameraRef.current.zoom,
        panX: dragRef.current.startPanX + dx,
        panY: dragRef.current.startPanY + dy,
      });
      return;
    }

    if (dragRef.current.mode === 'loupe' && g && g.loupeBounds) {
      const dx = e.clientX - dragRef.current.startClientX;
      const deltaMm = -dx / g.loupeBounds.pxPerMm;
      loupeViewRef.current.panMm = clamp(
        dragRef.current.startLoupePanMm + deltaMm,
        -60,
        85
      );
      return;
    }

    // Idle hover cursor feedback
    if (hitTestLoupe(pt.x, pt.y)) {
      setCursorStyle('ew-resize');
      return;
    }

    if (panMode || spacePressed) {
      setCursorStyle('grab');
      return;
    }

    if (module === 1 && showAnatomyLabels) {
      const hit = hitTestHotspot(pt.x, pt.y);
      setHoveredPart(hit);
      if (hit) {
        setCursorStyle('pointer');
        return;
      }
    } else if (hoveredPart !== null) {
      setHoveredPart(null);
    }

    if (hitTestCarriage(pt.x, pt.y) && !(module === 3 && isJawsClosedForCheck)) {
      setCursorStyle('ew-resize');
    } else if (!g || pt.y <= g.stageBottomY) {
      setCursorStyle('grab');
    } else {
      setCursorStyle('default');
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchRef.current.active = false;
    }
    if (dragRef.current.pointerId === e.pointerId) {
      dragRef.current.mode = 'none';
      dragRef.current.pointerId = -1;
      setCursorStyle(panMode || spacePressed ? 'grab' : 'default');
    }
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if not captured
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    if (hitTestLoupe(pt.x, pt.y)) {
      loupeViewRef.current = { zoomFactor: 1, panMm: 0 };
      return;
    }
    const g = geomRef.current;
    if (g && pt.y <= g.stageBottomY) {
      if (cameraRef.current.zoom >= 2.4) {
        handleResetView();
      } else {
        zoomAroundPoint(3.6, pt.x, pt.y, true);
      }
    }
  };

  const t = UI_TEXT[lang];
  const zoomPercent = Math.round(zoomUi * 100);
  const zoomSliderFill = ((zoomUi - MIN_ZOOM) / (MAX_ZOOM - MIN_ZOOM)) * 100;

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full min-h-[580px] lg:min-h-0 bg-white rounded-2xl border border-sky-200 shadow-sm overflow-hidden select-none"
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        onPointerLeave={() => {
          if (dragRef.current.mode === 'none') {
            setHoveredPart(null);
            setCursorStyle('default');
          }
        }}
        style={{ cursor: cursorStyle, touchAction: 'none' }}
        className="block w-full h-full"
      />

      {/* Top Studio Overlay Bar: Interactive Camera Zoom/Pan Toolbar + Module 3 Quick Switch */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
        {/* Universal Scale Zoom & Pan Camera Bar */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 bg-white/94 backdrop-blur-sm px-2 py-1.5 rounded-xl border border-sky-200 shadow-xs">
          {/* Pan vs Jaw Tool Switch */}
          <button
            type="button"
            onClick={() => setPanMode((p) => !p)}
            title={panMode ? t.panModeLabel : t.dragJawModeLabel}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              panMode
                ? 'bg-emerald-600 text-white shadow-2xs'
                : 'bg-sky-50 text-slate-800 hover:bg-sky-100 border border-sky-200/70'
            }`}
          >
            {panMode ? (
              <Hand className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <MoveHorizontal className="w-3.5 h-3.5 text-sky-700 shrink-0" />
            )}
            <span>{panMode ? t.panModeLabel : t.dragJawModeLabel}</span>
          </button>

          <div className="h-4 w-px bg-sky-200 mx-0.5 hidden sm:block" />

          {/* Zoom Out / Slider / Zoom In */}
          <button
            type="button"
            onClick={() => zoomAroundPoint(cameraRef.current.zoom / 1.35, undefined, undefined, true)}
            aria-label={t.zoomOut}
            title={t.zoomOut}
            className="p-1.5 rounded-lg text-slate-700 hover:bg-sky-50 hover:text-slate-950 transition-colors cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>

          <div className="flex items-center gap-1.5 px-1">
            <input
              type="range"
              aria-label="Scale Zoom Level"
              min={MIN_ZOOM}
              max={MAX_ZOOM}
              step={0.05}
              value={zoomUi}
              onChange={(e) => zoomAroundPoint(parseFloat(e.target.value), undefined, undefined, false)}
              className="progressive-slider w-20 sm:w-24"
              style={
                {
                  '--slider-fill': `${zoomSliderFill.toFixed(1)}%`,
                } as React.CSSProperties
              }
            />
            <span className="font-mono-tabular text-[11px] font-bold text-emerald-700 w-10 text-right">
              {zoomPercent}%
            </span>
          </div>

          <button
            type="button"
            onClick={() => zoomAroundPoint(cameraRef.current.zoom * 1.35, undefined, undefined, true)}
            aria-label={t.zoomIn}
            title={t.zoomIn}
            className="p-1.5 rounded-lg text-slate-700 hover:bg-sky-50 hover:text-slate-950 transition-colors cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          <div className="h-4 w-px bg-sky-200 mx-0.5" />

          {/* Quick Focus Jump Buttons: Zero Mark, Vernier Scale, Fit 1x */}
          <button
            type="button"
            onClick={handleFocusZero}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200/80 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Crosshair className="w-3 h-3 shrink-0" />
            <span>{t.focusZero}</span>
          </button>

          <button
            type="button"
            onClick={handleFocusVernier}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Maximize2 className="w-3 h-3 shrink-0" />
            <span>{t.focusVernier}</span>
          </button>

          <button
            type="button"
            onClick={handleResetView}
            title={t.resetView}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-slate-700 hover:bg-sky-50 border border-transparent hover:border-sky-200 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3 h-3 shrink-0" />
            <span>{t.resetView}</span>
          </button>

          <div className="h-4 w-px bg-sky-200 mx-0.5" />

          {/* Toggle Bottom Optical Bench (Maximize Full-Stage Scale View) */}
          <button
            type="button"
            onClick={() => setShowOpticalBench((p) => !p)}
            title={t.toggleOpticalBench}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
              showOpticalBench
                ? 'text-slate-700 hover:bg-sky-50'
                : 'bg-sky-600 text-white shadow-2xs'
            }`}
          >
            {showOpticalBench ? (
              <PanelBottomClose className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <PanelBottomOpen className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="hidden sm:inline">{t.toggleOpticalBench}</span>
          </button>

          {/* Expand Simulation Screen Full-Width (Hide Sidebars) */}
          {onToggleStageExpanded && (
            <>
              <div className="h-4 w-px bg-sky-200 mx-0.5" />
              <button
                type="button"
                onClick={onToggleStageExpanded}
                title={isStageExpanded ? t.collapseStage : t.expandStage}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  isStageExpanded
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : 'bg-sky-50 text-sky-900 hover:bg-sky-100 border border-sky-200/80'
                }`}
              >
                {isStageExpanded ? (
                  <Shrink className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Expand className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{isStageExpanded ? t.collapseStage : t.expandStage}</span>
              </button>
            </>
          )}
        </div>

        {/* Module 3 Quick Close/Measure Toggle */}
        {module === 3 && (onQuickCloseJaws || onQuickMeasureObject) && (
          <div className="pointer-events-auto flex items-center gap-1 bg-white/94 backdrop-blur-sm p-1 rounded-xl border border-sky-200 shadow-xs">
            <button
              type="button"
              onClick={onQuickCloseJaws}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                isJawsClosedForCheck
                  ? 'bg-emerald-600 text-white shadow-2xs'
                  : 'text-slate-700 hover:bg-sky-50'
              }`}
            >
              <Minimize2 className="w-3 h-3 shrink-0" />
              <span>{t.closeJawsCheck}</span>
            </button>
            <button
              type="button"
              onClick={onQuickMeasureObject}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                !isJawsClosedForCheck
                  ? 'bg-sky-600 text-white shadow-2xs'
                  : 'text-slate-700 hover:bg-sky-50'
              }`}
            >
              {t.measureObjectBtn}
            </button>
          </div>
        )}
      </div>

      {/* Subtle bottom-left interaction helper when optical bench is collapsed */}
      {!showOpticalBench && (
        <div className="pointer-events-none absolute bottom-3 left-4">
          <span className="text-xs font-medium text-slate-600 bg-white/88 backdrop-blur-xs px-2.5 py-1 rounded-lg border border-sky-200/80">
            {t.dragHint}
          </span>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// High-DPI Canvas Rendering Engine with Full Vector Camera Zoom & Pan
// ============================================================================

interface DrawState {
  module: LabModule;
  lang: Language;
  sMm: number;
  n: number;
  jawOpeningMm: number;
  zeroErrorMm: number;
  reading: MetrologyReading;
  measurementMode: MeasurementMode;
  objectKind: ObjectKind;
  objectSizeMm: number;
  isJawsClosedForCheck: boolean;
  showAnatomyLabels: boolean;
  selectedPart: AnatomyPartId;
  hoveredPart: AnatomyPartId | null;
  quizMode: boolean;
  showQuizGuides: boolean;
  showOpticalBench: boolean;
}

function snapPx(v: number, camZoom = 1): number {
  if (camZoom > 1.25) return v;
  return Math.round(v) + 0.5;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawScene(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  timeMs: number,
  st: DrawState,
  cam: CameraState,
  loupeView: { zoomFactor: number; panMm: number }
): LayoutGeometry {
  // 1. Studio light-blue drafting background
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#f8fcff');
  bgGrad.addColorStop(1, '#eef7ff');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // 2. Caliper layout parameters (world space — heroically fills enlarged canvas)
  const beamLengthMm = 108;
  const isDepthMode = st.module === 2 && st.measurementMode === 'depth';
  const totalUnitsNeeded = isDepthMode ? 168 : 128;
  const pxPerMm = Math.max(4.0, Math.min(8.8, (W - 52) / totalUnitsNeeded));

  const fixedHeadW = Math.round(pxPerMm * 15);
  const totalCalWidth = (beamLengthMm + (isDepthMode ? 56 : 6)) * pxPerMm + fixedHeadW;
  const x0 = Math.round(
    Math.max(fixedHeadW + 18, (W - totalCalWidth) * 0.48 + fixedHeadW)
  );

  // Vertical placement
  let beamY = Math.round(H * 0.34);
  if (!st.showOpticalBench) {
    beamY = Math.round(H * 0.44);
  } else if (st.module === 1) {
    beamY = Math.round(Math.max(122, Math.min(188, H * 0.30)));
  } else if (st.module === 2) {
    if (st.measurementMode === 'internal') {
      beamY = Math.round(Math.max(158, Math.min(222, H * 0.36)));
    } else {
      beamY = Math.round(Math.max(126, Math.min(192, H * 0.30)));
    }
  } else {
    beamY = Math.round(Math.max(122, Math.min(186, H * 0.30)));
  }

  const beamH = Math.round(Math.max(30, Math.min(38, pxPerMm * 6.8)));
  const beamRightX = x0 + beamLengthMm * pxPerMm;

  const jawX = x0 + st.jawOpeningMm * pxPerMm;
  const activeZeroErr = st.module === 3 ? st.zeroErrorMm : 0;
  const vernierZeroX = x0 + (st.jawOpeningMm + activeZeroErr) * pxPerMm;
  const vernierSpanMm = (st.n - 1) * st.sMm;
  const vernierSpanPx = vernierSpanMm * pxPerMm;

  const outsideJawDepth = Math.round(Math.max(82, Math.min(118, pxPerMm * 20.5)));
  const insideJawHeight = Math.round(Math.max(44, Math.min(62, pxPerMm * 10.6)));

  // Compute optical bench top boundary so zoomed caliper clips neatly above the bench when visible
  let benchTop = H;
  if (st.showOpticalBench) {
    if (st.module === 1) {
      benchTop = Math.max(beamY + beamH + outsideJawDepth + 20, Math.round(H * 0.56));
    } else if (st.module === 2) {
      benchTop = Math.max(beamY + beamH + outsideJawDepth + 14, Math.round(H * 0.53));
    } else {
      benchTop = Math.max(beamY + beamH + outsideJawDepth + 16, Math.round(H * 0.53));
    }
  }
  const stageBottomY = st.showOpticalBench ? benchTop - 4 : H;

  const activeHighlight =
    st.module === 1 ? st.hoveredPart ?? st.selectedPart : null;

  // =========================================================================
  // WORLD SPACE CALIPER STAGE (Clipped to stageBottomY, Transformed by Camera)
  // =========================================================================
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, stageBottomY);
  ctx.clip();

  // Apply Camera Zoom & Pan transform!
  ctx.translate(cam.panX, cam.panY);
  ctx.scale(cam.zoom, cam.zoom);

  // Subtle precision metrology grid moving in world space with zoom!
  const gridStep = cam.zoom >= 3 ? 12 : 24;
  const worldLeft = -cam.panX / cam.zoom;
  const worldTop = -cam.panY / cam.zoom;
  const worldRight = (W - cam.panX) / cam.zoom;
  const worldBottom = (stageBottomY - cam.panY) / cam.zoom;

  ctx.strokeStyle = 'rgba(14, 165, 233, 0.08)';
  ctx.lineWidth = 1 / cam.zoom;
  ctx.beginPath();
  for (let gx = Math.floor(worldLeft / gridStep) * gridStep; gx <= worldRight; gx += gridStep) {
    ctx.moveTo(gx, worldTop);
    ctx.lineTo(gx, worldBottom);
  }
  for (let gy = Math.floor(worldTop / gridStep) * gridStep; gy <= worldBottom; gy += gridStep) {
    ctx.moveTo(worldLeft, gy);
    ctx.lineTo(worldRight, gy);
  }
  ctx.stroke();

  // 3. Depth Rod behind the main beam
  const depthRodLengthPx = Math.max(0, st.jawOpeningMm * pxPerMm);
  drawDepthRod(
    ctx,
    beamRightX,
    beamY + beamH * 0.5,
    depthRodLengthPx,
    activeHighlight === 'depth_rod',
    cam.zoom
  );

  // 4. Depth Vessel (if Depth mode) behind/around depth rod
  if (st.module === 2 && st.measurementMode === 'depth') {
    drawDepthObject(
      ctx,
      st.objectKind,
      beamRightX,
      beamY + beamH * 0.5,
      st.objectSizeMm * pxPerMm,
      Math.abs(st.jawOpeningMm - st.objectSizeMm) < 0.02
    );
  }

  // 5. Fixed Caliper Body (Main Beam + Fixed Jaws + Progressive Zoom Detail!)
  drawFixedBody(
    ctx,
    x0,
    beamY,
    beamH,
    beamLengthMm,
    pxPerMm,
    fixedHeadW,
    outsideJawDepth,
    insideJawHeight,
    st.sMm,
    st.module === 3,
    activeHighlight,
    cam.zoom
  );

  // 6. Test Specimen for External & Internal modes
  const showObject =
    st.module === 2 || (st.module === 3 && !st.isJawsClosedForCheck);
  const isClamped =
    showObject && Math.abs(st.jawOpeningMm - st.objectSizeMm) < st.reading.vcMm * 0.45;

  if (showObject) {
    const effectiveMode: MeasurementMode =
      st.module === 3 ? 'external' : st.measurementMode;
    if (effectiveMode === 'external') {
      drawExternalObject(
        ctx,
        st.objectKind,
        x0,
        beamY + beamH + 14,
        st.objectSizeMm * pxPerMm,
        outsideJawDepth - 24,
        isClamped
      );
    } else if (effectiveMode === 'internal') {
      drawInternalObject(
        ctx,
        st.objectKind,
        x0,
        beamY - insideJawHeight + 6,
        st.objectSizeMm * pxPerMm,
        insideJawHeight - 6,
        isClamped
      );
    }
  }

  // 7. Movable Sliding Vernier Carriage (with progressive high-zoom tick labels!)
  const showDirectAlignLaser =
    cam.zoom >= 2.0 &&
    !st.reading.isBelowZero &&
    (st.module !== 3 || !st.quizMode || st.showQuizGuides);

  const carriageMetrics = drawMovableCarriage(
    ctx,
    jawX,
    vernierZeroX,
    beamY,
    beamH,
    vernierSpanPx,
    pxPerMm,
    outsideJawDepth,
    insideJawHeight,
    st.sMm,
    st.n,
    isClamped,
    activeHighlight,
    cam.zoom,
    showDirectAlignLaser ? st.reading.vernierCoincidence : -1
  );

  // 8. Front Wall of Depth Glass Tube for 3D realism
  if (st.module === 2 && st.measurementMode === 'depth') {
    drawDepthObjectGlassFront(
      ctx,
      st.objectKind,
      beamRightX,
      beamY + beamH * 0.5,
      st.objectSizeMm * pxPerMm
    );
  }

  // 9. Module 1 Anatomy Hotspots (in world space, smoothly scaled for clarity)
  const hotspots: HotspotHit[] = [];
  if (st.module === 1 && st.showAnatomyLabels) {
    const hs = drawAnatomyHotspots(
      ctx,
      st.lang,
      x0,
      beamY,
      beamH,
      beamRightX,
      jawX,
      carriageMetrics.rightX,
      outsideJawDepth,
      insideJawHeight,
      depthRodLengthPx,
      st.selectedPart,
      st.hoveredPart,
      cam.zoom
    );
    hotspots.push(...hs);
  }

  ctx.restore(); // End world-space caliper transform & stage clip

  // Subtle stage divider hairline when optical bench is open
  if (st.showOpticalBench) {
    ctx.strokeStyle = 'rgba(14, 165, 233, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(16, snapPx(stageBottomY));
    ctx.lineTo(W - 16, snapPx(stageBottomY));
    ctx.stroke();
  }

  // =========================================================================
  // SCREEN SPACE OPTICAL BENCH (Pinned crisp panels at bottom when toggled ON)
  // =========================================================================
  let loupeBounds: LoupeBounds | null = null;

  if (st.showOpticalBench) {
    if (st.module === 1) {
      const boxH = Math.max(175, H - benchTop - 14);
      drawVcProofZoomBox(ctx, 18, benchTop + 4, W - 36, boxH - 4, st);
    } else if (st.module === 2) {
      const availH = H - benchTop - 12;
      const loupeR = Math.max(88, Math.min(124, availH * 0.44, W * 0.22));
      const loupeCx = Math.round(W * 0.5);
      const loupeCy = Math.round(benchTop + availH * 0.54);

      // Transform focus point into screen space for optical connector line
      const focusWorldX = vernierZeroX + Math.min(vernierSpanPx * 0.42, 40);
      const focusWorldY = beamY + beamH * 0.72;
      const focusScreenX = focusWorldX * cam.zoom + cam.panX;
      const focusScreenY = focusWorldY * cam.zoom + cam.panY;

      if (
        focusScreenX > 16 &&
        focusScreenX < W - 16 &&
        focusScreenY > 44 &&
        focusScreenY < stageBottomY - 6
      ) {
        drawOpticalConnector(ctx, focusScreenX, focusScreenY, loupeCx, loupeCy, loupeR);
      }

      const usedPxPerMm = drawMagnifyingLoupe(
        ctx,
        loupeCx,
        loupeCy,
        loupeR,
        st,
        timeMs,
        true,
        st.reading.apparentMm,
        false,
        loupeView
      );
      loupeBounds = { cx: loupeCx, cy: loupeCy, r: loupeR, pxPerMm: usedPxPerMm };
    } else if (st.module === 3) {
      const benchH = Math.max(195, H - benchTop - 12);
      const gap = 16;
      const padX = 18;
      const leftW = Math.round((W - padX * 2 - gap) * 0.49);
      const rightW = W - padX * 2 - gap - leftW;

      drawZeroErrorInsetWindow(ctx, padX, benchTop + 4, leftW, benchH - 4, st);

      const rightPanelX = padX + leftW + gap;
      drawRoundedRect(ctx, rightPanelX, benchTop + 4, rightW, benchH - 4, 16);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.fill();
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      const loupeR = Math.max(68, Math.min(118, (benchH - 46) * 0.47, rightW * 0.39));
      const loupeCx = Math.round(rightPanelX + rightW * 0.5);
      const loupeCy = Math.round(benchTop + 30 + (benchH - 38) * 0.5);

      ctx.fillStyle = '#0f172a';
      ctx.font = '600 12px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(UI_TEXT[st.lang].loupeTitle, rightPanelX + 14, benchTop + 12);

      const focusWorldX = vernierZeroX + Math.min(vernierSpanPx * 0.38, 36);
      const focusWorldY = beamY + beamH * 0.72;
      const focusScreenX = focusWorldX * cam.zoom + cam.panX;
      const focusScreenY = focusWorldY * cam.zoom + cam.panY;

      if (
        focusScreenX > 16 &&
        focusScreenX < W - 16 &&
        focusScreenY > 44 &&
        focusScreenY < stageBottomY - 6
      ) {
        drawOpticalConnector(ctx, focusScreenX, focusScreenY, loupeCx, loupeCy, loupeR);
      }

      const showGuides = !st.quizMode || st.showQuizGuides;
      const usedPxPerMm = drawMagnifyingLoupe(
        ctx,
        loupeCx,
        loupeCy,
        loupeR,
        st,
        timeMs,
        showGuides,
        st.reading.apparentMm,
        st.quizMode,
        loupeView
      );
      loupeBounds = { cx: loupeCx, cy: loupeCy, r: loupeR, pxPerMm: usedPxPerMm };
    }
  }

  return {
    W,
    H,
    stageBottomY,
    pxPerMm,
    x0,
    beamY,
    beamH,
    beamRightX,
    vernierZeroX,
    vernierSpanPx,
    carriageLeftX: carriageMetrics.leftX,
    carriageRightX: carriageMetrics.rightX,
    carriageTopY: beamY - insideJawHeight,
    carriageBottomY: beamY + beamH + outsideJawDepth,
    hotspots,
    loupeBounds,
  };
}

// ============================================================================
// Caliper Component Renderers (Vector-Sharp at 1x to 8x Zoom)
// ============================================================================

function drawDepthRod(
  ctx: CanvasRenderingContext2D,
  beamRightX: number,
  centerY: number,
  extensionPx: number,
  highlighted: boolean,
  camZoom: number
) {
  const rodH = 7;
  const rodY = centerY - rodH / 2;
  const startX = beamRightX - 18;
  const totalW = 18 + extensionPx;

  ctx.save();
  if (highlighted) {
    ctx.shadowColor = 'rgba(2, 132, 199, 0.55)';
    ctx.shadowBlur = 12;
  }

  const grad = ctx.createLinearGradient(0, rodY, 0, rodY + rodH);
  grad.addColorStop(0, '#cbd5e1');
  grad.addColorStop(0.35, '#f8fafc');
  grad.addColorStop(0.7, '#94a3b8');
  grad.addColorStop(1, '#475569');

  ctx.fillStyle = grad;
  ctx.fillRect(startX, rodY, totalW, rodH);
  ctx.strokeStyle = highlighted ? '#0284c7' : '#475569';
  ctx.lineWidth = (highlighted ? 1.8 : 1) / Math.pow(camZoom, 0.35);
  ctx.strokeRect(snapPx(startX, camZoom), snapPx(rodY, camZoom), totalW, rodH);
  ctx.restore();
}

function drawFixedBody(
  ctx: CanvasRenderingContext2D,
  x0: number,
  beamY: number,
  beamH: number,
  beamLengthMm: number,
  pxPerMm: number,
  fixedHeadW: number,
  outsideJawDepth: number,
  insideJawHeight: number,
  sMm: number,
  showNegativeTicks: boolean,
  activeHighlight: AnatomyPartId | null,
  camZoom: number
) {
  const leftEdge = x0 - fixedHeadW;
  const beamRightX = x0 + beamLengthMm * pxPerMm;
  const strokeScale = 1 / Math.pow(Math.max(1, camZoom), 0.48);

  ctx.save();

  ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;

  ctx.beginPath();
  ctx.moveTo(beamRightX, beamY);
  ctx.lineTo(x0, beamY);
  ctx.lineTo(x0, beamY - insideJawHeight);
  ctx.lineTo(x0 - 3, beamY - insideJawHeight);
  ctx.quadraticCurveTo(leftEdge + 4, beamY - insideJawHeight * 0.55, leftEdge, beamY - 4);
  ctx.lineTo(leftEdge, beamY + beamH + outsideJawDepth * 0.58);
  ctx.quadraticCurveTo(
    leftEdge + 2,
    beamY + beamH + outsideJawDepth * 0.92,
    x0 - 4,
    beamY + beamH + outsideJawDepth
  );
  ctx.lineTo(x0, beamY + beamH + outsideJawDepth);
  ctx.lineTo(x0, beamY + beamH);
  ctx.lineTo(beamRightX, beamY + beamH);
  ctx.closePath();

  const steelGrad = ctx.createLinearGradient(
    0,
    beamY - insideJawHeight,
    0,
    beamY + beamH + outsideJawDepth
  );
  steelGrad.addColorStop(0, '#e2e8f0');
  steelGrad.addColorStop(0.22, '#f8fafc');
  steelGrad.addColorStop(0.45, '#cbd5e1');
  steelGrad.addColorStop(0.56, '#f1f5f9');
  steelGrad.addColorStop(0.85, '#cbd5e1');
  steelGrad.addColorStop(1, '#94a3b8');

  ctx.fillStyle = steelGrad;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.25 * strokeScale;
  ctx.stroke();

  // Main beam brushed horizontal sheen overlay
  const beamGrad = ctx.createLinearGradient(0, beamY, 0, beamY + beamH);
  beamGrad.addColorStop(0, '#f8fafc');
  beamGrad.addColorStop(0.18, '#eef2f6');
  beamGrad.addColorStop(0.52, '#e2e8f0');
  beamGrad.addColorStop(0.88, '#cbd5e1');
  beamGrad.addColorStop(1, '#94a3b8');
  ctx.fillStyle = beamGrad;
  ctx.fillRect(x0 - 8, beamY + 1, beamRightX - (x0 - 8) - 1, beamH - 2);

  // Top bevel gleam
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1 * strokeScale;
  ctx.beginPath();
  ctx.moveTo(x0 - 8, snapPx(beamY + 1, camZoom));
  ctx.lineTo(beamRightX - 1, snapPx(beamY + 1, camZoom));
  ctx.stroke();

  // Fine brushed grain
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.08)';
  for (let gy = beamY + 4; gy < beamY + beamH - 3; gy += 3) {
    ctx.beginPath();
    ctx.moveTo(x0 - 6, snapPx(gy, camZoom));
    ctx.lineTo(beamRightX - 2, snapPx(gy, camZoom));
    ctx.stroke();
  }

  // Highlight glow for Module 1 Anatomy selection
  if (activeHighlight === 'main_scale') {
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 2.2 * strokeScale;
    ctx.strokeRect(x0 - 4, beamY - 1, beamRightX - x0 + 5, beamH + 2);
  } else if (activeHighlight === 'outside_jaws') {
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 2.2 * strokeScale;
    ctx.strokeRect(leftEdge - 2, beamY + beamH, fixedHeadW + 4, outsideJawDepth + 2);
  } else if (activeHighlight === 'inside_jaws') {
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 2.2 * strokeScale;
    ctx.strokeRect(leftEdge + 2, beamY - insideJawHeight - 2, fixedHeadW, insideJawHeight + 2);
  }

  // Engraved Main Scale Ticks (Progressive micro-detail as user zooms in!)
  const tickBottomY = beamY + beamH - 0.5;
  const startMm = showNegativeTicks ? -2 : 0;
  const maxTickMm = beamLengthMm - 3;
  const effectivePxPerMm = pxPerMm * camZoom;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';

  for (let step = Math.round(startMm / sMm); step <= Math.round(maxTickMm / sMm); step++) {
    const mm = step * sMm;
    const tx = snapPx(x0 + mm * pxPerMm, camZoom);
    const isCm = Math.abs(mm % 10) < 1e-6 && mm >= 0;
    const isHalfCm = !isCm && Math.abs(mm % 5) < 1e-6 && mm >= 0;
    const isWholeMm = Math.abs(mm % 1) < 1e-6;

    let tickLen = beamH * 0.25;
    let lw = 0.85;
    if (isCm) {
      tickLen = beamH * 0.48;
      lw = 1.25;
    } else if (isHalfCm) {
      tickLen = beamH * 0.37;
      lw = 1.05;
    } else if (isWholeMm) {
      tickLen = beamH * 0.28;
      lw = 0.9;
    } else {
      tickLen = beamH * 0.19;
      lw = 0.7;
    }

    ctx.strokeStyle = mm < 0 ? 'rgba(100, 116, 139, 0.65)' : '#0f172a';
    ctx.lineWidth = lw * strokeScale;
    ctx.beginPath();
    ctx.moveTo(tx, tickBottomY);
    ctx.lineTo(tx, tickBottomY - tickLen);
    ctx.stroke();

    if (isCm) {
      const cmVal = Math.round(mm / 10);
      ctx.fillStyle = '#0f172a';
      const cmFont = Math.max(7.5, Math.min(10.5, pxPerMm * 2.0));
      ctx.font = `700 ${cmFont}px "JetBrains Mono", monospace`;
      ctx.fillText(String(cmVal), tx, tickBottomY - tickLen - 1.5);
    } else if (isHalfCm && effectivePxPerMm >= 9.5) {
      ctx.fillStyle = '#475569';
      ctx.font = '600 5.5px "JetBrains Mono", monospace';
      ctx.fillText('.5', tx, tickBottomY - tickLen - 1.2);
    } else if (isWholeMm && mm > 0 && effectivePxPerMm >= 17) {
      const subDigit = Math.round(mm) % 10;
      ctx.fillStyle = '#64748b';
      ctx.font = '500 4.2px "JetBrains Mono", monospace';
      ctx.fillText(String(subDigit), tx, tickBottomY - tickLen - 1);
    }
  }

  ctx.fillStyle = '#334155';
  ctx.font = '600 9px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText('cm', beamRightX - 6, beamY + 12);

  ctx.restore();
}

function drawMovableCarriage(
  ctx: CanvasRenderingContext2D,
  jawX: number,
  vernierZeroX: number,
  beamY: number,
  beamH: number,
  vernierSpanPx: number,
  pxPerMm: number,
  outsideJawDepth: number,
  insideJawHeight: number,
  sMm: number,
  n: number,
  isClamped: boolean,
  activeHighlight: AnatomyPartId | null,
  camZoom: number,
  highlightCoincideV: number
): { leftX: number; rightX: number } {
  const strokeScale = 1 / Math.pow(Math.max(1, camZoom), 0.48);
  const carriagePadRight = Math.max(22, pxPerMm * 5);
  const carriageRightX = Math.max(
    jawX + Math.max(58, pxPerMm * 14),
    vernierZeroX + vernierSpanPx + carriagePadRight
  );
  const carriageLeftX = jawX;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.18)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;

  // 1. Movable Upper Inside Jaw
  const insideJawW = Math.max(15, pxPerMm * 3.8);
  ctx.beginPath();
  ctx.moveTo(jawX, beamY - 6);
  ctx.lineTo(jawX, beamY - insideJawHeight);
  ctx.lineTo(jawX + 3, beamY - insideJawHeight);
  ctx.quadraticCurveTo(
    jawX + insideJawW,
    beamY - insideJawHeight * 0.5,
    jawX + insideJawW + 3,
    beamY - 6
  );
  ctx.closePath();

  const jawGrad = ctx.createLinearGradient(jawX, 0, jawX + insideJawW + 4, 0);
  jawGrad.addColorStop(0, '#f8fafc');
  jawGrad.addColorStop(0.5, '#cbd5e1');
  jawGrad.addColorStop(1, '#94a3b8');
  ctx.fillStyle = jawGrad;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = activeHighlight === 'inside_jaws' ? '#0284c7' : '#475569';
  ctx.lineWidth = (activeHighlight === 'inside_jaws' ? 2.2 : 1.2) * strokeScale;
  ctx.stroke();

  // 2. Movable Lower Outside Jaw
  const outsideJawW = Math.max(18, pxPerMm * 4.4);
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  ctx.beginPath();
  ctx.moveTo(jawX, beamY + beamH + 14);
  ctx.lineTo(jawX, beamY + beamH + outsideJawDepth);
  ctx.lineTo(jawX + 4, beamY + beamH + outsideJawDepth);
  ctx.quadraticCurveTo(
    jawX + outsideJawW + 4,
    beamY + beamH + outsideJawDepth * 0.85,
    jawX + outsideJawW + 4,
    beamY + beamH + 14
  );
  ctx.closePath();
  ctx.fillStyle = jawGrad;
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = activeHighlight === 'outside_jaws' ? '#0284c7' : '#475569';
  ctx.lineWidth = (activeHighlight === 'outside_jaws' ? 2.2 : 1.2) * strokeScale;
  ctx.stroke();

  // 3. Upper Carriage Rail + Locking Thumb Screw
  const topRailH = 9;
  const topRailY = beamY - topRailH;
  const railGrad = ctx.createLinearGradient(0, topRailY, 0, beamY);
  railGrad.addColorStop(0, '#f1f5f9');
  railGrad.addColorStop(0.5, '#cbd5e1');
  railGrad.addColorStop(1, '#94a3b8');

  drawRoundedRect(ctx, carriageLeftX, topRailY, carriageRightX - carriageLeftX, topRailH + 2, 3);
  ctx.fillStyle = railGrad;
  ctx.fill();
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.1 * strokeScale;
  ctx.stroke();

  const screwX = Math.round(carriageLeftX + (carriageRightX - carriageLeftX) * 0.56);
  const screwTopY = topRailY - 14;
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(screwX - 3, topRailY - 5, 6, 6);
  const screwGrad = ctx.createLinearGradient(screwX - 9, 0, screwX + 9, 0);
  screwGrad.addColorStop(0, '#64748b');
  screwGrad.addColorStop(0.3, '#f1f5f9');
  screwGrad.addColorStop(0.7, '#cbd5e1');
  screwGrad.addColorStop(1, '#475569');
  drawRoundedRect(ctx, screwX - 9, screwTopY, 18, 10, 2.5);
  ctx.fillStyle = screwGrad;
  ctx.fill();
  ctx.strokeStyle = activeHighlight === 'thumb_screw' ? '#0284c7' : '#334155';
  ctx.lineWidth = (activeHighlight === 'thumb_screw' ? 2.2 : 1.1) * strokeScale;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(30, 41, 59, 0.35)';
  ctx.lineWidth = 0.8 * strokeScale;
  for (let kx = screwX - 6; kx <= screwX + 6; kx += 3) {
    ctx.beginPath();
    ctx.moveTo(snapPx(kx, camZoom), screwTopY + 1);
    ctx.lineTo(snapPx(kx, camZoom), screwTopY + 9);
    ctx.stroke();
  }

  // 4. Lower Vernier Beveled Reading Strip
  const vernierY = beamY + beamH;
  const vernierH = 21;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;

  const vGrad = ctx.createLinearGradient(0, vernierY, 0, vernierY + vernierH);
  vGrad.addColorStop(0, '#f8fafc');
  vGrad.addColorStop(0.28, '#e2e8f0');
  vGrad.addColorStop(0.78, '#cbd5e1');
  vGrad.addColorStop(1, '#94a3b8');

  drawRoundedRect(
    ctx,
    carriageLeftX,
    vernierY - 0.5,
    carriageRightX - carriageLeftX,
    vernierH + 0.5,
    3
  );
  ctx.fillStyle = vGrad;
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = activeHighlight === 'vernier_scale' ? '#0284c7' : '#475569';
  ctx.lineWidth = (activeHighlight === 'vernier_scale' ? 2.2 : 1.2) * strokeScale;
  ctx.stroke();

  // Knurled Thumb Roller
  const rollerX = carriageRightX - 16;
  const rollerY = vernierY + vernierH;
  drawRoundedRect(ctx, rollerX, rollerY - 2, 13, 9, 3);
  ctx.fillStyle = '#94a3b8';
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1 * strokeScale;
  ctx.stroke();

  if (isClamped) {
    ctx.strokeStyle = 'rgba(5, 150, 105, 0.85)';
    ctx.lineWidth = 2.4 * strokeScale;
    ctx.beginPath();
    ctx.moveTo(snapPx(jawX, camZoom), beamY + beamH + 16);
    ctx.lineTo(snapPx(jawX, camZoom), beamY + beamH + outsideJawDepth - 6);
    ctx.stroke();
  }

  // 5. Engraved Vernier Scale Ticks (Progressive high-zoom numbering!)
  const vsdMm = ((n - 1) / n) * sMm;
  const vTopY = vernierY;
  const effectiveVsdPx = vsdMm * pxPerMm * camZoom;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  for (let i = 0; i <= n; i++) {
    const vx = snapPx(vernierZeroX + i * vsdMm * pxPerMm, camZoom);
    const isMajor =
      n === 10
        ? i === 0 || i === 5 || i === 10
        : n === 20
        ? i % 5 === 0
        : i % 10 === 0;
    const isMid = n === 50 && i % 5 === 0 && !isMajor;
    const isCoinciding = highlightCoincideV === i;

    const tickLen = isMajor ? 10 : isMid ? 7.5 : 6;
    ctx.strokeStyle = isCoinciding
      ? '#059669'
      : i === 0
      ? '#0284c7'
      : '#0f172a';
    ctx.lineWidth = (isCoinciding ? 1.7 : i === 0 ? 1.4 : isMajor ? 1.1 : 0.75) * strokeScale;

    ctx.beginPath();
    ctx.moveTo(vx, vTopY);
    ctx.lineTo(vx, vTopY + tickLen);
    ctx.stroke();

    // Subtle vertical alignment beam when zoomed in >= 2x!
    if (isCoinciding) {
      ctx.save();
      ctx.strokeStyle = 'rgba(5, 150, 105, 0.7)';
      ctx.lineWidth = 1.2 * strokeScale;
      ctx.setLineDash([2.5 * strokeScale, 2 * strokeScale]);
      ctx.beginPath();
      ctx.moveTo(vx, beamY + 2);
      ctx.lineTo(vx, vernierY + vernierH - 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Progressive label visibility based on screen spacing between adjacent Vernier ticks
    let showLabel = false;
    if (effectiveVsdPx >= 11) {
      showLabel = true;
    } else if (effectiveVsdPx >= 6) {
      showLabel = n === 10 ? true : i % 2 === 0;
    } else {
      showLabel =
        n === 10
          ? i === 0 || i === 5 || i === 10
          : n === 20
          ? i === 0 || i === 10 || i === 20
          : i === 0 || i === 25 || i === 50;
    }

    if (showLabel) {
      ctx.fillStyle = isCoinciding ? '#047857' : i === 0 ? '#0369a1' : '#0f172a';
      const fontSize = effectiveVsdPx >= 11 && !isMajor ? 5.2 : camZoom >= 2.2 ? 6.5 : 8.2;
      ctx.font = `${isMajor || i === 0 || isCoinciding ? '700' : '600'} ${fontSize}px "JetBrains Mono", monospace`;
      ctx.fillText(String(i), vx, vTopY + tickLen + 1.2);
    }
  }

  // Grip arrows on right side of carriage
  const gripCx = carriageRightX - 10;
  const gripCy = vernierY + vernierH * 0.5;
  ctx.fillStyle = 'rgba(51, 65, 85, 0.45)';
  ctx.font = '700 9px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('⇄', gripCx, gripCy);

  ctx.restore();
  return { leftX: carriageLeftX, rightX: carriageRightX };
}

// ============================================================================
// Realistic Procedural Test Objects
// ============================================================================

function drawExternalObject(
  ctx: CanvasRenderingContext2D,
  kind: ObjectKind,
  x0: number,
  topY: number,
  widthPx: number,
  availH: number,
  isClamped: boolean
) {
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 5;

  if (kind === 'brass_cylinder') {
    const h = Math.min(availH * 0.74, 58);
    const y = topY + (availH - h) * 0.45;
    const grad = ctx.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, '#78350f');
    grad.addColorStop(0.16, '#d97706');
    grad.addColorStop(0.32, '#fde68a');
    grad.addColorStop(0.46, '#f59e0b');
    grad.addColorStop(0.76, '#b45309');
    grad.addColorStop(1, '#451a03');

    drawRoundedRect(ctx, x0, y, widthPx, h, 4);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = isClamped ? '#059669' : '#78350f';
    ctx.lineWidth = isClamped ? 1.8 : 1.1;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 251, 235, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x0 + 4, y + 2);
    ctx.lineTo(x0 + 4, y + h - 2);
    ctx.moveTo(x0 + widthPx - 4, y + 2);
    ctx.lineTo(x0 + widthPx - 4, y + h - 2);
    ctx.stroke();
  } else if (kind === 'steel_bob') {
    const r = widthPx / 2;
    const cx = x0 + r;
    const cy = topY + Math.max(r + 2, availH * 0.48);

    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy + r + 5, 4.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.shadowColor = 'rgba(15, 23, 42, 0.2)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 5;

    const radGrad = ctx.createRadialGradient(
      cx - r * 0.34,
      cy - r * 0.34,
      r * 0.08,
      cx,
      cy,
      r
    );
    radGrad.addColorStop(0, '#ffffff');
    radGrad.addColorStop(0.24, '#e2e8f0');
    radGrad.addColorStop(0.62, '#64748b');
    radGrad.addColorStop(0.88, '#1e293b');
    radGrad.addColorStop(1, '#475569');

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = radGrad;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = isClamped ? '#059669' : '#334155';
    ctx.lineWidth = isClamped ? 1.8 : 1.1;
    ctx.stroke();
  } else {
    const h = Math.min(availH * 0.78, 62);
    const y = topY + (availH - h) * 0.44;
    const glassGrad = ctx.createLinearGradient(x0, y, x0 + widthPx, y + h);
    glassGrad.addColorStop(0, 'rgba(224, 242, 254, 0.78)');
    glassGrad.addColorStop(0.45, 'rgba(125, 211, 252, 0.42)');
    glassGrad.addColorStop(0.65, 'rgba(186, 230, 253, 0.56)');
    glassGrad.addColorStop(1, 'rgba(56, 189, 248, 0.36)');

    drawRoundedRect(ctx, x0, y, widthPx, h, 3);
    ctx.fillStyle = glassGrad;
    ctx.fill();
    ctx.shadowColor = 'transparent';

    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.beginPath();
    ctx.moveTo(x0 + widthPx * 0.16, y);
    ctx.lineTo(x0 + widthPx * 0.32, y);
    ctx.lineTo(x0 + widthPx * 0.12, y + h);
    ctx.lineTo(x0 - widthPx * 0.04, y + h);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.beginPath();
    ctx.moveTo(x0 + widthPx * 0.52, y);
    ctx.lineTo(x0 + widthPx * 0.6, y);
    ctx.lineTo(x0 + widthPx * 0.4, y + h);
    ctx.lineTo(x0 + widthPx * 0.32, y + h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = isClamped ? '#059669' : '#0284c7';
    ctx.lineWidth = isClamped ? 2 : 1.35;
    drawRoundedRect(ctx, x0, y, widthPx, h, 3);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.lineWidth = 0.9;
    ctx.strokeRect(x0 + 3.5, y + 3.5, Math.max(0, widthPx - 7), h - 7);
  }

  ctx.restore();
}

function drawInternalObject(
  ctx: CanvasRenderingContext2D,
  kind: ObjectKind,
  innerLeftX: number,
  jawTopY: number,
  innerWidthPx: number,
  jawH: number,
  isClamped: boolean
) {
  const wallT = kind === 'glass_beaker' ? 8 : 11;
  const outerLeft = innerLeftX - wallT;
  const outerW = innerWidthPx + wallT * 2;
  const vesselH = Math.max(66, jawH + 34);
  const topY = jawTopY - (vesselH - jawH) - 4;
  const bottomY = jawTopY + jawH - 6;

  ctx.save();

  if (kind === 'glass_beaker') {
    ctx.fillStyle = 'rgba(224, 242, 254, 0.38)';
    ctx.fillRect(innerLeftX, topY + 6, innerWidthPx, bottomY - topY - 6);

    const wallGrad = ctx.createLinearGradient(outerLeft, 0, innerLeftX, 0);
    wallGrad.addColorStop(0, 'rgba(56, 189, 248, 0.55)');
    wallGrad.addColorStop(0.5, 'rgba(224, 242, 254, 0.85)');
    wallGrad.addColorStop(1, 'rgba(14, 165, 233, 0.55)');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(outerLeft, topY, wallT, bottomY - topY);

    const wallGradR = ctx.createLinearGradient(
      innerLeftX + innerWidthPx,
      0,
      outerLeft + outerW,
      0
    );
    wallGradR.addColorStop(0, 'rgba(14, 165, 233, 0.55)');
    wallGradR.addColorStop(0.5, 'rgba(224, 242, 254, 0.85)');
    wallGradR.addColorStop(1, 'rgba(56, 189, 248, 0.55)');
    ctx.fillStyle = wallGradR;
    ctx.fillRect(innerLeftX + innerWidthPx, topY, wallT, bottomY - topY);

    ctx.fillStyle = 'rgba(186, 230, 253, 0.72)';
    ctx.fillRect(outerLeft, topY, outerW, 8);

    ctx.strokeStyle = isClamped ? '#059669' : '#0284c7';
    ctx.lineWidth = isClamped ? 1.8 : 1.2;
    ctx.strokeRect(outerLeft, topY, wallT, bottomY - topY);
    ctx.strokeRect(innerLeftX + innerWidthPx, topY, wallT, bottomY - topY);
    ctx.strokeRect(outerLeft, topY, outerW, 8);

    ctx.strokeStyle = 'rgba(2, 132, 199, 0.45)';
    ctx.lineWidth = 1;
    for (let gy = topY + 18; gy < bottomY - 12; gy += 11) {
      ctx.beginPath();
      ctx.moveTo(innerLeftX + 6, gy);
      ctx.lineTo(innerLeftX + 16, gy);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = 'rgba(241, 245, 249, 0.65)';
    ctx.fillRect(innerLeftX, topY + 8, innerWidthPx, bottomY - topY - 8);

    const pipeGrad = ctx.createLinearGradient(0, topY, 0, bottomY);
    pipeGrad.addColorStop(0, '#9a3412');
    pipeGrad.addColorStop(0.35, '#ea580c');
    pipeGrad.addColorStop(0.6, '#fdba74');
    pipeGrad.addColorStop(1, '#7c2d12');

    ctx.fillStyle = pipeGrad;
    ctx.fillRect(outerLeft, topY, wallT, bottomY - topY);
    ctx.fillRect(innerLeftX + innerWidthPx, topY, wallT, bottomY - topY);
    ctx.fillRect(outerLeft, topY, outerW, 9);

    ctx.strokeStyle = isClamped ? '#059669' : '#7c2d12';
    ctx.lineWidth = isClamped ? 1.8 : 1.2;
    ctx.strokeRect(outerLeft, topY, wallT, bottomY - topY);
    ctx.strokeRect(innerLeftX + innerWidthPx, topY, wallT, bottomY - topY);
    ctx.strokeRect(outerLeft, topY, outerW, 9);
  }

  const arrowY = topY - 10;
  ctx.strokeStyle = isClamped ? '#059669' : '#0369a1';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(innerLeftX, arrowY);
  ctx.lineTo(innerLeftX + innerWidthPx, arrowY);
  ctx.moveTo(innerLeftX, arrowY - 4);
  ctx.lineTo(innerLeftX, arrowY + 4);
  ctx.moveTo(innerLeftX + innerWidthPx, arrowY - 4);
  ctx.lineTo(innerLeftX + innerWidthPx, arrowY + 4);
  ctx.stroke();

  ctx.restore();
}

function drawDepthObject(
  ctx: CanvasRenderingContext2D,
  kind: ObjectKind,
  beamRightX: number,
  centerY: number,
  depthPx: number,
  isClamped: boolean
) {
  const innerRadius = 21;
  const wallT = 7;
  const innerBottomX = beamRightX + depthPx;

  ctx.save();
  if (kind === 'test_tube') {
    ctx.fillStyle = 'rgba(224, 242, 254, 0.45)';
    ctx.beginPath();
    ctx.moveTo(beamRightX, centerY - innerRadius);
    ctx.lineTo(innerBottomX - innerRadius * 0.4, centerY - innerRadius);
    ctx.quadraticCurveTo(innerBottomX + 4, centerY - innerRadius, innerBottomX + 4, centerY);
    ctx.quadraticCurveTo(
      innerBottomX + 4,
      centerY + innerRadius,
      innerBottomX - innerRadius * 0.4,
      centerY + innerRadius
    );
    ctx.lineTo(beamRightX, centerY + innerRadius);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = isClamped ? '#059669' : '#0284c7';
    ctx.lineWidth = isClamped ? 2.4 : 1.5;
    ctx.beginPath();
    ctx.moveTo(innerBottomX, centerY - innerRadius + 4);
    ctx.lineTo(innerBottomX, centerY + innerRadius - 4);
    ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
    ctx.fillRect(beamRightX, centerY - innerRadius, depthPx, innerRadius * 2);

    const wallGrad = ctx.createLinearGradient(
      0,
      centerY - innerRadius - wallT,
      0,
      centerY + innerRadius + wallT
    );
    wallGrad.addColorStop(0, '#475569');
    wallGrad.addColorStop(0.5, '#cbd5e1');
    wallGrad.addColorStop(1, '#334155');
    ctx.fillStyle = wallGrad;

    ctx.fillRect(beamRightX, centerY - innerRadius - wallT, depthPx + wallT + 4, wallT);
    ctx.fillRect(beamRightX, centerY + innerRadius, depthPx + wallT + 4, wallT);
    ctx.fillRect(
      innerBottomX,
      centerY - innerRadius - wallT,
      wallT + 4,
      (innerRadius + wallT) * 2
    );

    ctx.strokeStyle = isClamped ? '#059669' : '#334155';
    ctx.lineWidth = isClamped ? 1.8 : 1.2;
    ctx.strokeRect(beamRightX, centerY - innerRadius - wallT, depthPx + wallT + 4, wallT);
    ctx.strokeRect(beamRightX, centerY + innerRadius, depthPx + wallT + 4, wallT);
    ctx.strokeRect(
      innerBottomX,
      centerY - innerRadius - wallT,
      wallT + 4,
      (innerRadius + wallT) * 2
    );
  }
  ctx.restore();
}

function drawDepthObjectGlassFront(
  ctx: CanvasRenderingContext2D,
  kind: ObjectKind,
  beamRightX: number,
  centerY: number,
  depthPx: number
) {
  if (kind !== 'test_tube') return;
  const innerRadius = 21;
  const outerR = innerRadius + 6;
  const innerBottomX = beamRightX + depthPx;

  ctx.save();
  ctx.strokeStyle = '#0284c7';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(beamRightX, centerY - outerR);
  ctx.lineTo(innerBottomX - innerRadius * 0.2, centerY - outerR);
  ctx.quadraticCurveTo(innerBottomX + 10, centerY - outerR, innerBottomX + 10, centerY);
  ctx.quadraticCurveTo(
    innerBottomX + 10,
    centerY + outerR,
    innerBottomX - innerRadius * 0.2,
    centerY + outerR
  );
  ctx.lineTo(beamRightX, centerY + outerR);
  ctx.stroke();

  ctx.fillStyle = 'rgba(186, 230, 253, 0.75)';
  ctx.fillRect(beamRightX - 2, centerY - outerR - 3, 5, (outerR + 3) * 2);
  ctx.strokeStyle = '#0284c7';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(beamRightX - 2, centerY - outerR - 3, 5, (outerR + 3) * 2);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(beamRightX + 8, centerY - innerRadius + 3);
  ctx.lineTo(innerBottomX - 10, centerY - innerRadius + 3);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(3, 105, 161, 0.45)';
  ctx.lineWidth = 1;
  for (let x = beamRightX + 14; x < innerBottomX - 10; x += 14) {
    ctx.beginPath();
    ctx.moveTo(x, centerY - innerRadius + 1);
    ctx.lineTo(x, centerY - innerRadius + 9);
    ctx.stroke();
  }
  ctx.restore();
}

// ============================================================================
// Module 1: Anatomy Hotspot Pins & Side-by-Side VC Proof Zoom Box
// ============================================================================

function drawAnatomyHotspots(
  ctx: CanvasRenderingContext2D,
  lang: Language,
  x0: number,
  beamY: number,
  beamH: number,
  beamRightX: number,
  jawX: number,
  carriageRightX: number,
  outsideJawDepth: number,
  insideJawHeight: number,
  depthRodLengthPx: number,
  selectedPart: AnatomyPartId,
  hoveredPart: AnatomyPartId | null,
  camZoom: number
): HotspotHit[] {
  const screwX = Math.round(jawX + (carriageRightX - jawX) * 0.56);
  const invScale = 1 / Math.min(Math.max(camZoom, 1), 2.4);

  const pins: Array<{
    id: AnatomyPartId;
    index: number;
    anchorX: number;
    anchorY: number;
    pinX: number;
    pinY: number;
    labelSide: 'left' | 'right' | 'top';
  }> = [
    {
      id: 'main_scale',
      index: 1,
      anchorX: Math.min(
        beamRightX - 45,
        Math.max(carriageRightX + 35, x0 + (beamRightX - x0) * 0.62)
      ),
      anchorY: beamY + beamH * 0.35,
      pinX: Math.min(
        beamRightX - 45,
        Math.max(carriageRightX + 35, x0 + (beamRightX - x0) * 0.62)
      ),
      pinY: beamY - 34,
      labelSide: 'top',
    },
    {
      id: 'vernier_scale',
      index: 2,
      anchorX: jawX + (carriageRightX - jawX) * 0.48,
      anchorY: beamY + beamH + 14,
      pinX: jawX + (carriageRightX - jawX) * 0.55,
      pinY: beamY + beamH + 54,
      labelSide: 'right',
    },
    {
      id: 'outside_jaws',
      index: 3,
      anchorX: x0 - 12,
      anchorY: beamY + beamH + outsideJawDepth * 0.66,
      pinX: x0 - 14,
      pinY: beamY + beamH + outsideJawDepth + 2,
      labelSide: 'right',
    },
    {
      id: 'inside_jaws',
      index: 4,
      anchorX: x0 - 6,
      anchorY: beamY - insideJawHeight * 0.65,
      pinX: x0 - 6,
      pinY: beamY - insideJawHeight - 22,
      labelSide: 'right',
    },
    {
      id: 'depth_rod',
      index: 5,
      anchorX: beamRightX + Math.max(12, depthRodLengthPx * 0.65),
      anchorY: beamY + beamH * 0.5,
      pinX: beamRightX + Math.max(18, depthRodLengthPx * 0.72),
      pinY: beamY + beamH + 34,
      labelSide: 'left',
    },
    {
      id: 'thumb_screw',
      index: 6,
      anchorX: screwX,
      anchorY: beamY - 22,
      pinX: screwX,
      pinY: beamY - 54,
      labelSide: 'top',
    },
  ];

  const hits: HotspotHit[] = [];

  for (const pin of pins) {
    const isActive = selectedPart === pin.id || hoveredPart === pin.id;
    const partInfo = ANATOMY_PARTS.find((p) => p.id === pin.id)!;

    ctx.save();
    ctx.strokeStyle = isActive ? '#059669' : '#0284c7';
    ctx.lineWidth = (isActive ? 1.8 : 1.2) * invScale;
    ctx.setLineDash(isActive ? [] : [3 * invScale, 3 * invScale]);
    ctx.beginPath();
    ctx.moveTo(pin.anchorX, pin.anchorY);
    ctx.lineTo(pin.pinX, pin.pinY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(pin.anchorX, pin.anchorY, 3 * invScale, 0, Math.PI * 2);
    ctx.fillStyle = isActive ? '#059669' : '#0284c7';
    ctx.fill();

    // Draw pin scaled cleanly so it doesn't get giant when zoomed in
    ctx.translate(pin.pinX, pin.pinY);
    ctx.scale(invScale, invScale);

    const r = isActive ? 13 : 11;
    ctx.shadowColor = isActive ? 'rgba(5, 150, 105, 0.35)' : 'rgba(2, 132, 199, 0.25)';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = isActive ? '#059669' : '#ffffff';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = isActive ? '#047857' : '#0284c7';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = isActive ? '#ffffff' : '#0369a1';
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(pin.index), 0, 0.5);

    const labelText = partInfo.shortName[lang];
    ctx.font = `${isActive ? '700' : '600'} 11.5px "Hind Siliguri", "Plus Jakarta Sans", sans-serif`;
    const tw = ctx.measureText(labelText).width;
    let lx = r + 8;
    let ly = 0;
    if (pin.labelSide === 'left') {
      lx = -r - 8 - tw;
    } else if (pin.labelSide === 'top') {
      lx = -tw / 2;
      ly = -r - 12;
    }

    drawRoundedRect(ctx, lx - 6, ly - 10, tw + 12, 20, 6);
    ctx.fillStyle = isActive ? '#0f172a' : 'rgba(255, 255, 255, 0.94)';
    ctx.fill();
    ctx.strokeStyle = isActive ? '#0f172a' : '#bae6fd';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = isActive ? '#ffffff' : '#0f172a';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, lx, ly + 0.5);

    ctx.restore();
    hits.push({ id: pin.id, x: pin.pinX, y: pin.pinY, r: r + 4 });
  }

  return hits;
}

function drawVcProofZoomBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  st: DrawState
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, 16);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.fill();
  ctx.strokeStyle = '#bae6fd';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 13px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(UI_TEXT[st.lang].vcProofTitle, x + 16, y + 12);

  const digits = getPrecisionDigits(st.reading.vcMm);
  const eqSummary = `n = ${st.n}  ·  ${st.n} VSD = ${st.n - 1} MSD  ·  VC = ${formatNumber(
    st.reading.vcMm,
    digits.mm
  )} mm`;
  ctx.fillStyle = '#059669';
  ctx.font = '700 12px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(eqSummary, x + w - 16, y + 13);

  const padX = 28;
  const scaleLeft = x + padX;
  const scaleW = w - padX * 2;
  const dividerY = y + Math.round(h * 0.56);

  const showFullSpan = st.n <= 20;
  const visibleMsdCount = showFullSpan ? st.n + 1 : 12;
  const visibleMm = visibleMsdCount * st.sMm;
  const zPxPerMm = scaleW / visibleMm;

  const msBarH = 38;
  const msBarY = dividerY - msBarH;
  const msGrad = ctx.createLinearGradient(0, msBarY, 0, dividerY);
  msGrad.addColorStop(0, '#f8fafc');
  msGrad.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = msGrad;
  ctx.fillRect(scaleLeft - 10, msBarY, scaleW + 20, msBarH);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1;
  ctx.strokeRect(snapPx(scaleLeft - 10), snapPx(msBarY), scaleW + 20, msBarH);

  const vsBarH = 38;
  const vsGrad = ctx.createLinearGradient(0, dividerY, 0, dividerY + vsBarH);
  vsGrad.addColorStop(0, '#e0f2fe');
  vsGrad.addColorStop(1, '#f8fafc');
  ctx.fillStyle = vsGrad;
  ctx.fillRect(scaleLeft - 10, dividerY, scaleW + 20, vsBarH);
  ctx.strokeStyle = '#7dd3fc';
  ctx.strokeRect(snapPx(scaleLeft - 10), snapPx(dividerY), scaleW + 20, vsBarH);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  for (let i = 0; i <= visibleMsdCount; i++) {
    const tx = snapPx(scaleLeft + i * st.sMm * zPxPerMm);
    const isMajor = i % 5 === 0;
    const isAlignEnd = showFullSpan && i === st.n - 1;
    const tLen = isMajor ? 18 : 12;

    ctx.strokeStyle = isAlignEnd ? '#059669' : i === 0 ? '#0284c7' : '#0f172a';
    ctx.lineWidth = isAlignEnd || i === 0 ? 2 : isMajor ? 1.5 : 1.1;
    ctx.beginPath();
    ctx.moveTo(tx, dividerY);
    ctx.lineTo(tx, dividerY - tLen);
    ctx.stroke();

    if (st.n <= 10 || i % 2 === 0 || isAlignEnd) {
      ctx.fillStyle = isAlignEnd ? '#047857' : '#0f172a';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillText(String(i), tx, dividerY - tLen - 3);
    }
  }

  const vsdMm = ((st.n - 1) / st.n) * st.sMm;
  const maxVernierDraw = showFullSpan ? st.n : Math.min(st.n, visibleMsdCount);
  ctx.textBaseline = 'top';
  for (let i = 0; i <= maxVernierDraw; i++) {
    const vx = snapPx(scaleLeft + i * vsdMm * zPxPerMm);
    const isMajor = i % 5 === 0;
    const isAlignEnd = showFullSpan && i === st.n;
    const tLen = isMajor ? 18 : 12;

    ctx.strokeStyle = isAlignEnd ? '#059669' : i === 0 ? '#0284c7' : '#0f172a';
    ctx.lineWidth = isAlignEnd || i === 0 ? 2 : isMajor ? 1.5 : 1.1;
    ctx.beginPath();
    ctx.moveTo(vx, dividerY);
    ctx.lineTo(vx, dividerY + tLen);
    ctx.stroke();

    if (st.n <= 10 || i % 2 === 0 || isAlignEnd) {
      ctx.fillStyle = isAlignEnd ? '#047857' : '#0369a1';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillText(String(i), vx, dividerY + tLen + 3);
    }
  }

  const ms1X = scaleLeft + st.sMm * zPxPerMm;
  const vs1X = scaleLeft + vsdMm * zPxPerMm;

  ctx.fillStyle = 'rgba(5, 150, 105, 0.24)';
  ctx.fillRect(vs1X, dividerY - 14, ms1X - vs1X, 28);

  ctx.strokeStyle = 'rgba(2, 132, 199, 0.5)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(snapPx(scaleLeft), msBarY - 6);
  ctx.lineTo(snapPx(scaleLeft), dividerY + vsBarH + 6);
  ctx.stroke();

  if (showFullSpan) {
    const alignX = snapPx(scaleLeft + (st.n - 1) * st.sMm * zPxPerMm);
    ctx.strokeStyle = 'rgba(5, 150, 105, 0.85)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(alignX, msBarY - 6);
    ctx.lineTo(alignX, dividerY + vsBarH + 6);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.fillStyle = '#047857';
    ctx.font = '700 10.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(
      `${st.n} VSD = ${st.n - 1} MSD`,
      Math.min(x + w - 72, alignX),
      msBarY - 7
    );
  }
  ctx.setLineDash([]);

  const footerY = dividerY + vsBarH + 14;
  ctx.fillStyle = '#065f46';
  ctx.font = '600 11.5px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const gapText =
    st.lang === 'bn'
      ? `১ম দাগের সূক্ষ্ম পার্থক্য: VC = 1 MSD − 1 VSD = ${st.sMm} − (${st.n - 1}/${st.n})×${st.sMm} = ${formatNumber(
          st.reading.vcMm,
          digits.mm
        )} mm (${formatNumber(st.reading.vcCm, digits.cm)} cm)`
      : `First-mark gap: VC = 1 MSD − 1 VSD = ${st.sMm} − (${st.n - 1}/${st.n})×${st.sMm} = ${formatNumber(
          st.reading.vcMm,
          digits.mm
        )} mm (${formatNumber(st.reading.vcCm, digits.cm)} cm)`;
  ctx.fillText(gapText, scaleLeft, footerY);

  const midGapX = (vs1X + ms1X) / 2;
  ctx.strokeStyle = '#059669';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(midGapX, dividerY + 14);
  ctx.lineTo(midGapX, dividerY + vsBarH + 10);
  ctx.stroke();

  ctx.restore();
}

// ============================================================================
// Module 2 & 3: Interactive Circular Magnifying Zoom Loupe (Scrub & Wheel Zoom!)
// ============================================================================

function drawOpticalConnector(
  ctx: CanvasRenderingContext2D,
  targetX: number,
  targetY: number,
  loupeCx: number,
  loupeCy: number,
  loupeR: number
) {
  ctx.save();
  ctx.strokeStyle = 'rgba(2, 132, 199, 0.72)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.arc(targetX, targetY, 15, 0, Math.PI * 2);
  ctx.stroke();

  const dx = loupeCx - targetX;
  const dy = loupeCy - targetY;
  const dist = Math.hypot(dx, dy);
  if (dist > loupeR + 22) {
    const ux = dx / dist;
    const uy = dy / dist;
    ctx.strokeStyle = 'rgba(2, 132, 199, 0.42)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(targetX + ux * 15, targetY + uy * 15);
    ctx.lineTo(loupeCx - ux * (loupeR + 4), loupeCy - uy * (loupeR + 4));
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
}

function drawMagnifyingLoupe(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  st: DrawState,
  timeMs: number,
  showHelperGuides: boolean,
  apparentMm: number,
  maskNumericValues: boolean,
  loupeView: { zoomFactor: number; panMm: number }
): number {
  ctx.save();

  ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.shadowColor = 'transparent';

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  const vsdMm = ((st.n - 1) / st.n) * st.sMm;
  const vCoincide = st.reading.vernierCoincidence;
  const coincideMmOnMain = apparentMm + vCoincide * vsdMm;

  const spanBetweenZeroAndV = Math.max(
    6 * st.sMm,
    Math.abs(coincideMmOnMain - apparentMm) + 3 * st.sMm
  );
  const baseZoomPxPerMm =
    st.n === 10
      ? Math.min(20, (r * 1.48) / Math.max(9.5 * st.sMm, spanBetweenZeroAndV))
      : st.n === 20
      ? Math.min(18, (r * 1.55) / Math.max(12 * st.sMm, spanBetweenZeroAndV))
      : Math.min(16, (r * 1.55) / Math.max(14 * st.sMm, spanBetweenZeroAndV));

  // Apply user's interactive loupe zoom & horizontal scrub pan!
  const desiredZoomPxPerMm = baseZoomPxPerMm * loupeView.zoomFactor;

  const baseCenterMm =
    st.n <= 20
      ? apparentMm + Math.min(4.6 * st.sMm, (st.n - 1) * st.sMm * 0.48)
      : (apparentMm + coincideMmOnMain) * 0.5;
  const centerMm = clamp(baseCenterMm + loupeView.panMm, -2, 108);

  const mapMmToX = (mm: number) => cx + (mm - centerMm) * desiredZoomPxPerMm;
  const splitY = cy + 4;

  const upperGrad = ctx.createLinearGradient(0, cy - r, 0, splitY);
  upperGrad.addColorStop(0, '#cbd5e1');
  upperGrad.addColorStop(0.45, '#f1f5f9');
  upperGrad.addColorStop(0.85, '#e2e8f0');
  upperGrad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = upperGrad;
  ctx.fillRect(cx - r, cy - r, r * 2, r + 4);

  const lowerGrad = ctx.createLinearGradient(0, splitY, 0, cy + r);
  lowerGrad.addColorStop(0, '#f8fafc');
  lowerGrad.addColorStop(0.32, '#e2e8f0');
  lowerGrad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = lowerGrad;
  ctx.fillRect(cx - r, splitY, r * 2, r);

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - r, snapPx(splitY));
  ctx.lineTo(cx + r, snapPx(splitY));
  ctx.stroke();

  const minVisibleMm = Math.floor((centerMm - r / desiredZoomPxPerMm - 2) / st.sMm) * st.sMm;
  const maxVisibleMm = Math.ceil((centerMm + r / desiredZoomPxPerMm + 2) / st.sMm) * st.sMm;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';

  for (
    let step = Math.round(minVisibleMm / st.sMm);
    step <= Math.round(maxVisibleMm / st.sMm);
    step++
  ) {
    const mm = step * st.sMm;
    if (mm < -3 || mm > 110) continue;
    const gx = snapPx(mapMmToX(mm));
    const isCm = Math.abs(mm % 10) < 1e-6 && mm >= 0;
    const isHalfCm = !isCm && Math.abs(mm % 5) < 1e-6 && mm >= 0;
    const isWholeMm = Math.abs(mm % 1) < 1e-6;

    const len = isCm ? 34 : isHalfCm ? 26 : isWholeMm ? 18 : 12;
    ctx.strokeStyle = mm < 0 ? '#64748b' : '#0f172a';
    ctx.lineWidth = isCm ? 2.1 : isHalfCm ? 1.6 : 1.25;
    ctx.beginPath();
    ctx.moveTo(gx, splitY);
    ctx.lineTo(gx, splitY - len);
    ctx.stroke();

    if (isCm) {
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.fillText(String(Math.round(mm / 10)), gx, splitY - len - 5);
    } else if (isHalfCm && desiredZoomPxPerMm >= 14) {
      ctx.fillStyle = '#475569';
      ctx.font = '600 9.5px "JetBrains Mono", monospace';
      ctx.fillText('.5', gx, splitY - len - 3);
    } else if (isWholeMm && mm > 0 && desiredZoomPxPerMm >= 26) {
      ctx.fillStyle = '#64748b';
      ctx.font = '500 8.5px "JetBrains Mono", monospace';
      ctx.fillText(String(Math.round(mm) % 10), gx, splitY - len - 2);
    }
  }

  ctx.textBaseline = 'top';
  for (let i = 0; i <= st.n; i++) {
    const mmPos = apparentMm + i * vsdMm;
    const vx = snapPx(mapMmToX(mmPos));
    if (vx < cx - r - 10 || vx > cx + r + 10) continue;

    const isMajor =
      st.n === 10 ? i % 5 === 0 : st.n === 20 ? i % 5 === 0 : i % 10 === 0;
    const isCoinciding = showHelperGuides && i === vCoincide && !st.reading.isBelowZero;

    const len = isMajor ? 26 : 17;
    ctx.strokeStyle = isCoinciding
      ? '#059669'
      : i === 0
      ? '#0284c7'
      : '#0f172a';
    ctx.lineWidth = isCoinciding ? 2.6 : i === 0 ? 2.3 : isMajor ? 1.6 : 1.2;

    ctx.beginPath();
    ctx.moveTo(vx, splitY);
    ctx.lineTo(vx, splitY + len);
    ctx.stroke();

    const vSpacingPx = vsdMm * desiredZoomPxPerMm;
    const showNum =
      vSpacingPx >= 13
        ? true
        : st.n === 10
        ? true
        : st.n === 20
        ? i % 2 === 0
        : i % 5 === 0;

    if (showNum) {
      ctx.fillStyle = isCoinciding ? '#047857' : i === 0 ? '#0369a1' : '#1e293b';
      ctx.font = `${isMajor || i === 0 || isCoinciding ? '700' : '500'} ${
        st.n === 10 ? 11 : 9.5
      }px "JetBrains Mono", monospace`;
      ctx.fillText(String(i), vx, splitY + len + 4);
    }
  }

  if (showHelperGuides && !st.reading.isBelowZero) {
    const pulse = 0.78 + 0.22 * Math.sin(timeMs * 0.005);

    const mX = mapMmToX(st.reading.mainScaleMm);
    if (mX >= cx - r + 14 && mX <= cx + r - 14) {
      const mBoxY = Math.max(cy - r + 18, splitY - 68);
      ctx.save();
      ctx.shadowColor = `rgba(2, 132, 199, ${0.55 * pulse})`;
      ctx.shadowBlur = 10;
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(snapPx(mX), mBoxY + 18);
      ctx.lineTo(snapPx(mX), splitY - 3);
      ctx.stroke();

      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.moveTo(mX, splitY - 4);
      ctx.lineTo(mX - 5, splitY - 12);
      ctx.lineTo(mX + 5, splitY - 12);
      ctx.closePath();
      ctx.fill();
      ctx.shadowColor = 'transparent';

      const mTag = maskNumericValues
        ? 'M'
        : `M = ${formatNumber(st.reading.mainScaleMm, st.sMm < 1 ? 1 : 0)}`;
      ctx.font = '700 10.5px "JetBrains Mono", monospace';
      const mw = ctx.measureText(mTag).width + 10;
      // Compute safe horizontal chord width at mBoxY inside circular lens!
      const dyM = Math.abs(mBoxY + 9 - cy);
      const halfChordM = Math.max(24, Math.sqrt(Math.max(0, r * r - dyM * dyM)) - 10);
      const mBoxX = Math.max(
        cx - halfChordM,
        Math.min(cx + halfChordM - mw, mX - mw / 2)
      );
      drawRoundedRect(ctx, mBoxX, mBoxY, mw, 18, 5);
      ctx.fillStyle = '#0284c7';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(mTag, mBoxX + mw / 2, mBoxY + 9);
      ctx.restore();
    }

    const vX = mapMmToX(coincideMmOnMain);
    if (vX >= cx - r + 14 && vX <= cx + r - 14) {
      const vBoxY = Math.min(cy + r - 34, splitY + 44);
      ctx.save();
      ctx.fillStyle = `rgba(16, 185, 129, ${0.16 * pulse})`;
      ctx.fillRect(vX - 4.5, cy - r, 9, r * 2);

      ctx.shadowColor = `rgba(5, 150, 105, ${0.65 * pulse})`;
      ctx.shadowBlur = 12;
      ctx.strokeStyle = '#059669';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.moveTo(snapPx(vX), cy - r + 10);
      ctx.lineTo(snapPx(vX), cy + r - 12);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.shadowColor = 'transparent';

      const vTag = maskNumericValues ? 'V' : `V = ${vCoincide}`;
      ctx.font = '700 10.5px "JetBrains Mono", monospace';
      const vw = ctx.measureText(vTag).width + 10;
      const dyV = Math.abs(vBoxY + 9 - cy);
      const halfChordV = Math.max(24, Math.sqrt(Math.max(0, r * r - dyV * dyV)) - 10);
      const vBoxX = Math.max(
        cx - halfChordV,
        Math.min(cx + halfChordV - vw, vX - vw / 2)
      );
      drawRoundedRect(ctx, vBoxX, vBoxY, vw, 18, 5);
      ctx.fillStyle = '#059669';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(vTag, vBoxX + vw / 2, vBoxY + 9);
      ctx.restore();
    }
  }

  const innerVig = ctx.createRadialGradient(cx, cy, r * 0.68, cx, cy, r);
  innerVig.addColorStop(0, 'rgba(255, 255, 255, 0)');
  innerVig.addColorStop(0.84, 'rgba(14, 165, 233, 0.05)');
  innerVig.addColorStop(1, 'rgba(15, 23, 42, 0.16)');
  ctx.fillStyle = innerVig;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, r - 9, Math.PI * 1.12, Math.PI * 1.38);
  ctx.stroke();

  ctx.restore();

  const rimGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  rimGrad.addColorStop(0, '#334155');
  rimGrad.addColorStop(0.35, '#94a3b8');
  rimGrad.addColorStop(0.65, '#1e293b');
  rimGrad.addColorStop(1, '#475569');
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 2, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#0284c7';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 0.5, 0, Math.PI * 2);
  ctx.stroke();

  if (st.module === 2) {
    const effZoom = (3.5 * loupeView.zoomFactor).toFixed(1);
    const label =
      st.lang === 'bn'
        ? `${effZoom}× ম্যাগনিফাইং লেন্স · টেনে বা স্ক্রল করে দেখুন`
        : `${effZoom}× Magnifying Loupe · Drag or scroll to inspect`;
    ctx.font = '700 11px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
    const lw = ctx.measureText(label).width + 18;
    drawRoundedRect(ctx, cx - lw / 2, cy - r - 24, lw, 20, 8);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, cy - r - 14);
  }

  ctx.restore();
  return desiredZoomPxPerMm;
}

// ============================================================================
// Module 3: Magnified Zero-Error Calibration Inset Window
// ============================================================================

function drawZeroErrorInsetWindow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  st: DrawState
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, 16);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.fill();
  ctx.strokeStyle = st.isJawsClosedForCheck ? '#059669' : '#bae6fd';
  ctx.lineWidth = st.isJawsClosedForCheck ? 2 : 1.2;
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 12.5px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(UI_TEXT[st.lang].zeroZoomTitle, x + 14, y + 10);

  if (st.quizMode && !st.isJawsClosedForCheck) {
    ctx.fillStyle = '#f0f9ff';
    drawRoundedRect(ctx, x + 14, y + 36, w - 28, h - 50, 12);
    ctx.fill();
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#0369a1';
    ctx.font = '600 13px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const promptLine1 =
      st.lang === 'bn'
        ? 'শূন্য ত্রুটি (e) দেখতে ওপরে'
        : 'Click "Close Jaws Completely" above';
    const promptLine2 =
      st.lang === 'bn'
        ? '“চোয়াল একসাথে লাগাও” ক্লিক করুন'
        : 'to inspect the closed zero-mark alignment';
    ctx.fillText(promptLine1, x + w / 2, y + h * 0.48);
    ctx.fillText(promptLine2, x + w / 2, y + h * 0.62);
    ctx.restore();
    return;
  }

  if (!st.quizMode) {
    const errTypeLabel =
      st.reading.zeroErrorType === 'none'
        ? 'e = 0.00 cm'
        : `e = ${formatSigned(st.reading.zeroErrorCm, 2)} cm`;
    ctx.fillStyle =
      st.reading.zeroErrorType === 'none'
        ? '#059669'
        : st.reading.zeroErrorType === 'positive'
        ? '#d97706'
        : '#e11d48';
    ctx.font = '700 11.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(errTypeLabel, x + w - 14, y + 11);
  } else {
    ctx.fillStyle = '#0369a1';
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText('e = ?', x + w - 14, y + 11);
  }

  const padX = 16;
  const viewX = x + padX;
  const viewY = y + 36;
  const viewW = w - padX * 2;
  const viewH = h - 76;
  const splitY = viewY + Math.round(viewH * 0.5);

  ctx.save();
  drawRoundedRect(ctx, viewX, viewY, viewW, viewH, 10);
  ctx.clip();

  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(viewX, viewY, viewW, splitY - viewY);
  ctx.fillStyle = '#e0f2fe';
  ctx.fillRect(viewX, splitY, viewW, viewY + viewH - splitY);

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(viewX, snapPx(splitY));
  ctx.lineTo(viewX + viewW, snapPx(splitY));
  ctx.stroke();

  const minMm = -1.6;
  const maxMm = 10.6;
  const zPxPerMm = viewW / (maxMm - minMm);
  const toX = (mm: number) => viewX + (mm - minMm) * zPxPerMm;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  for (let mm = -1; mm <= 10; mm++) {
    const gx = snapPx(toX(mm));
    const isZero = mm === 0;
    const isMajor = mm === 0 || mm === 5 || mm === 10;
    const tLen = isMajor ? 22 : 14;

    ctx.strokeStyle = isZero ? '#0284c7' : mm < 0 ? '#94a3b8' : '#0f172a';
    ctx.lineWidth = isZero ? 2.2 : isMajor ? 1.5 : 1.1;
    ctx.beginPath();
    ctx.moveTo(gx, splitY);
    ctx.lineTo(gx, splitY - tLen);
    ctx.stroke();

    if (mm === 0 || mm === 5 || mm === 10) {
      ctx.fillStyle = isZero ? '#0369a1' : '#0f172a';
      ctx.font = '700 10.5px "JetBrains Mono", monospace';
      ctx.fillText(mm === 0 ? '0' : mm === 10 ? '1' : '.5', gx, splitY - tLen - 2);
    }
  }

  const vsdMm = ((st.n - 1) / st.n) * st.sMm;
  const k = st.reading.zeroErrorCoincidenceK;
  const showZeroHints = !st.quizMode || st.showQuizGuides;

  ctx.textBaseline = 'top';
  for (let i = 0; i <= st.n; i++) {
    const vPosMm = st.zeroErrorMm + i * vsdMm;
    const vx = snapPx(toX(vPosMm));
    const isMajor = i === 0 || i === 5 || i === 10;
    const isCoincide = showZeroHints && i === k;
    const tLen = isMajor ? 22 : 14;

    ctx.strokeStyle = isCoincide
      ? '#059669'
      : i === 0
      ? st.reading.zeroErrorType === 'positive'
        ? '#d97706'
        : st.reading.zeroErrorType === 'negative'
        ? '#e11d48'
        : '#0284c7'
      : '#0f172a';
    ctx.lineWidth = isCoincide ? 2.4 : i === 0 ? 2.2 : isMajor ? 1.5 : 1.1;

    ctx.beginPath();
    ctx.moveTo(vx, splitY);
    ctx.lineTo(vx, splitY + tLen);
    ctx.stroke();

    if (st.n === 10 || i % 2 === 0) {
      ctx.fillStyle = isCoincide ? '#047857' : i === 0 ? '#0f172a' : '#334155';
      ctx.font = `${isMajor || isCoincide ? '700' : '500'} 10px "JetBrains Mono", monospace`;
      ctx.fillText(String(i), vx, splitY + tLen + 3);
    }
  }

  if (showZeroHints) {
    if (Math.abs(st.zeroErrorMm) > 1e-5) {
      const m0X = toX(0);
      const v0X = toX(st.zeroErrorMm);
      ctx.fillStyle =
        st.zeroErrorMm > 0 ? 'rgba(217, 119, 6, 0.22)' : 'rgba(225, 29, 72, 0.22)';
      ctx.fillRect(Math.min(m0X, v0X), viewY, Math.abs(v0X - m0X), viewH);
    }

    const kX = snapPx(toX(st.zeroErrorMm + k * vsdMm));
    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(kX, viewY + 4);
    ctx.lineTo(kX, viewY + viewH - 4);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();

  drawRoundedRect(ctx, viewX, viewY, viewW, viewH, 10);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1;
  ctx.stroke();

  const footY = viewY + viewH + 10;
  ctx.font = '600 11.5px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  if (st.quizMode) {
    ctx.fillStyle = '#334155';
    ctx.fillText(
      st.lang === 'bn'
        ? 'ভার্নিয়ার ০-এর অবস্থান (ডানে = +, বামে = −) এবং সমপাতিত দাগ k গুনে e বের করুন।'
        : 'Check if Vernier 0 is right (+) or left (−) of Main 0, then count coinciding mark k.',
      viewX,
      footY
    );
  } else {
    const summary =
      st.reading.zeroErrorType === 'none'
        ? st.lang === 'bn'
          ? 'উভয় স্কেলের ০-দাগ এক সরলরেখায় মিলেছে (e = 0)'
          : 'Main 0 and Vernier 0 coincide perfectly (e = 0)'
        : st.reading.zeroErrorType === 'positive'
        ? st.lang === 'bn'
          ? `ভার্নিয়ার ০ ডানে, k = ${k} মিলেছে → e = +${k} × ${st.reading.vcCm} = ${formatSigned(
              st.reading.zeroErrorCm,
              2
            )} cm`
          : `Vernier 0 right, k = ${k} aligns → e = +${k} × ${st.reading.vcCm} = ${formatSigned(
              st.reading.zeroErrorCm,
              2
            )} cm`
        : st.lang === 'bn'
        ? `ভার্নিয়ার ০ বামে, k = ${k} মিলেছে → e = −(${st.n}−${k}) × ${st.reading.vcCm} = ${formatSigned(
            st.reading.zeroErrorCm,
            2
          )} cm`
        : `Vernier 0 left, k = ${k} aligns → e = −(${st.n}−${k}) × ${st.reading.vcCm} = ${formatSigned(
            st.reading.zeroErrorCm,
            2
          )} cm`;

    ctx.fillStyle =
      st.reading.zeroErrorType === 'none'
        ? '#047857'
        : st.reading.zeroErrorType === 'positive'
        ? '#b45309'
        : '#be123c';
    ctx.fillText(summary, viewX, footY);
  }

  ctx.restore();
}
