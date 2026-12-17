import React, { useEffect, useRef, useState } from 'react';
import { Compass, Crosshair, Map as MapIcon, Navigation, X } from 'lucide-react';
import type { MinimapSnapshot } from '../game/RopeHeroEngine';
import { AVENUE_CENTERS, MAP_HALF_EXTENT } from '../game/city';

interface MinimapProps {
  data: MinimapSnapshot;
  expanded: boolean;
  onExpand: () => void;
  onClose: () => void;
  onSetWaypoint: (x: number, z: number) => void;
  onClearWaypoint: () => void;
  onTeleport: (x: number, z: number) => void;
}

type MapClickMode = 'waypoint' | 'teleport';

export const Minimap: React.FC<MinimapProps> = ({
  data,
  expanded,
  onExpand,
  onClose,
  onSetWaypoint,
  onClearWaypoint,
  onTeleport,
}) => {
  const radarRef = useRef<HTMLCanvasElement | null>(null);
  const fullMapRef = useRef<HTMLCanvasElement | null>(null);
  const [clickMode, setClickMode] = useState<MapClickMode>('waypoint');

  // Render circular HUD radar
  useEffect(() => {
    const canvas = radarRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 112;
    const half = size / 2;
    const scale = 0.34;

    ctx.clearRect(0, 0, size, size);

    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = '#0b1220';
    ctx.fillRect(0, 0, size, size);

    ctx.translate(half, half);
    ctx.rotate(data.camYaw);
    ctx.translate(-data.heroX * scale, -data.heroZ * scale);

    // Avenues
    ctx.fillStyle = '#1e293b';
    const roadW = 20 * scale;
    const roadSpan = MAP_HALF_EXTENT * 2 * scale;
    for (const a of AVENUE_CENTERS) {
      ctx.fillRect(a * scale - roadW / 2, -MAP_HALF_EXTENT * scale, roadW, roadSpan);
      ctx.fillRect(-MAP_HALF_EXTENT * scale, a * scale - roadW / 2, roadSpan, roadW);
    }

    // Buildings
    ctx.fillStyle = '#475569';
    for (const b of data.buildings) {
      ctx.fillRect(
        (b.x - b.w / 2) * scale,
        (b.z - b.d / 2) * scale,
        b.w * scale,
        b.d * scale
      );
    }

    // Cars & Police
    for (const c of data.cars) {
      ctx.fillStyle = c.isPolice ? '#38bdf8' : '#f97316';
      ctx.beginPath();
      ctx.arc(c.x * scale, c.z * scale, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Helicopters
    ctx.fillStyle = '#10b981';
    for (const h of data.helicopters) {
      ctx.beginPath();
      ctx.arc(h.x * scale, h.z * scale, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Tanks
    ctx.fillStyle = '#f59e0b';
    for (const t of data.tanks) {
      ctx.fillRect(t.x * scale - 2.6, t.z * scale - 2.6, 5.2, 5.2);
    }

    // Energy Cores
    ctx.fillStyle = '#22d3ee';
    for (const core of data.cores) {
      ctx.beginPath();
      ctx.arc(core.x * scale, core.z * scale, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Syndicate Hostiles
    ctx.fillStyle = '#ef4444';
    for (const host of data.hostiles) {
      ctx.beginPath();
      ctx.arc(host.x * scale, host.z * scale, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Story Mission Beacon
    if (data.missionTarget) {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(data.missionTarget.x * scale, data.missionTarget.z * scale, 5.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(data.missionTarget.x * scale, data.missionTarget.z * scale, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Waypoint marker
    if (data.waypoint) {
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(data.waypoint.x * scale, data.waypoint.z * scale, 4.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Active rope anchor line
    if (data.ropeAnchor) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(data.heroX * scale, data.heroZ * scale);
      ctx.lineTo(data.ropeAnchor.x * scale, data.ropeAnchor.z * scale);
      ctx.stroke();
    }

    ctx.restore();

    // Hero directional arrow fixed at center
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(data.camYaw - data.heroYaw + Math.PI);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(0, -5.5);
    ctx.lineTo(4.2, 4.5);
    ctx.lineTo(0, 2.2);
    ctx.lineTo(-4.2, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Outer border ring
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(half, half, half - 1, 0, Math.PI * 2);
    ctx.stroke();
  }, [data]);

  // Render full interactive city map when expanded
  useEffect(() => {
    if (!expanded) return;
    const canvas = fullMapRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 520;
    const half = size / 2;
    const scale = (size - 32) / (MAP_HALF_EXTENT * 2);

    const toX = (wx: number) => half + wx * scale;
    const toY = (wz: number) => half + wz * scale;

    ctx.clearRect(0, 0, size, size);

    // Base map backdrop
    ctx.fillStyle = '#090f1d';
    ctx.fillRect(0, 0, size, size);

    // Subtle grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (const a of AVENUE_CENTERS) {
      const px = toX(a);
      const py = toY(a);
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(size, py);
      ctx.stroke();
    }

    // Avenues
    ctx.fillStyle = '#1e293b';
    const roadW = 20 * scale;
    const span = MAP_HALF_EXTENT * 2 * scale;
    for (const a of AVENUE_CENTERS) {
      ctx.fillRect(toX(a) - roadW / 2, toY(-MAP_HALF_EXTENT), roadW, span);
      ctx.fillRect(toX(-MAP_HALF_EXTENT), toY(a) - roadW / 2, span, roadW);
    }

    // Central Plaza roundabout
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(toX(0), toY(0), 9.5 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Buildings
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1;
    for (const b of data.buildings) {
      const x = toX(b.x - b.w / 2);
      const y = toY(b.z - b.d / 2);
      const w = b.w * scale;
      const d = b.d * scale;
      ctx.fillRect(x, y, w, d);
      ctx.strokeRect(x, y, w, d);
    }

    // Energy Cores
    ctx.fillStyle = '#22d3ee';
    for (const core of data.cores) {
      ctx.beginPath();
      ctx.arc(toX(core.x), toY(core.z), 3.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Traffic Cars & Police Cruisers
    for (const c of data.cars) {
      ctx.fillStyle = c.isPolice ? '#38bdf8' : '#fb923c';
      ctx.beginPath();
      ctx.arc(toX(c.x), toY(c.z), c.isPolice ? 4.2 : 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Helicopters (H markers)
    for (const h of data.helicopters) {
      const hx = toX(h.x);
      const hy = toY(h.z);
      ctx.fillStyle = '#064e3b';
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hx, hy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ecfdf5';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('H', hx, hy + 0.5);
    }

    // Tanks (T markers)
    for (const t of data.tanks) {
      const tx = toX(t.x);
      const ty = toY(t.z);
      ctx.fillStyle = '#451a03';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.fillRect(tx - 9, ty - 9, 18, 18);
      ctx.strokeRect(tx - 9, ty - 9, 18, 18);
      ctx.fillStyle = '#fef3c7';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('T', tx, ty + 0.5);
    }

    // Syndicate Hostiles
    ctx.fillStyle = '#ef4444';
    for (const host of data.hostiles) {
      ctx.beginPath();
      ctx.arc(toX(host.x), toY(host.z), 4.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Story Mission Beacon (M marker)
    if (data.missionTarget) {
      const mx = toX(data.missionTarget.x);
      const my = toY(data.missionTarget.z);
      ctx.fillStyle = '#422006';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(mx, my, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('M', mx, my + 0.5);
    }

    // Waypoint beam marker + GPS route line
    if (data.waypoint) {
      const wx = toX(data.waypoint.x);
      const wy = toY(data.waypoint.z);
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.7)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(toX(data.heroX), toY(data.heroZ));
      ctx.lineTo(wx, wy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(wx, wy, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(wx, wy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hero Marker
    const heroPx = toX(data.heroX);
    const heroPy = toY(data.heroZ);
    ctx.save();
    ctx.translate(heroPx, heroPy);
    ctx.rotate(-data.heroYaw + Math.PI);
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(7, 7);
    ctx.lineTo(0, 3.5);
    ctx.lineTo(-7, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Cardinal N marker
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('N', half, 14);
  }, [data, expanded]);

  const handleFullMapClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = fullMapRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const normX = ((e.clientX - rect.left) / rect.width) * 520;
    const normY = ((e.clientY - rect.top) / rect.height) * 520;
    const scale = (520 - 32) / (MAP_HALF_EXTENT * 2);
    const wx = Math.max(-MAP_HALF_EXTENT + 12, Math.min(MAP_HALF_EXTENT - 12, (normX - 260) / scale));
    const wz = Math.max(-MAP_HALF_EXTENT + 12, Math.min(MAP_HALF_EXTENT - 12, (normY - 260) / scale));

    if (clickMode === 'teleport') {
      onTeleport(wx, wz);
      onClose();
    } else {
      onSetWaypoint(wx, wz);
    }
  };

  const jumpToNearest = (points: Array<{ x: number; z: number }>) => {
    if (points.length === 0) return;
    let best = points[0];
    let bestDist = Infinity;
    for (const p of points) {
      const d = Math.hypot(p.x - data.heroX, p.z - data.heroZ);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    if (clickMode === 'teleport') {
      onTeleport(best.x, best.z + 6);
      onClose();
    } else {
      onSetWaypoint(best.x, best.z);
    }
  };

  return (
    <>
      {/* Clickable Circular Radar Minimap */}
      <button
        type="button"
        onClick={onExpand}
        aria-label="Open interactive city map"
        title="Click to open full City Map (M)"
        className="pointer-events-auto fixed left-4 top-[136px] z-20 flex flex-col items-center rounded-full transition-transform hover:scale-105 active:scale-95 focus:outline-none focus:ring-2 focus:ring-emerald-400 sm:top-[146px]"
      >
        <canvas
          ref={radarRef}
          width={112}
          height={112}
          className="h-24 w-24 rounded-full sm:h-28 sm:w-28"
        />
        <span className="mt-1 flex items-center gap-1 rounded bg-slate-950/90 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-slate-200 border border-white/15">
          <MapIcon className="h-2.5 w-2.5 text-emerald-400" />
          MAP
        </span>
      </button>

      {/* Expanded Interactive Full-Screen City Map Modal */}
      {expanded && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Interactive City Map"
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/95 p-4"
        >
          <div className="flex w-full max-w-2xl flex-col gap-3 rounded-xl border border-white/15 bg-slate-900 p-4 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Compass className="h-5 w-5 text-amber-400" />
                <h2 className="font-display text-base font-bold text-white sm:text-lg">
                  Metropolis Map (6×6 Grid)
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex rounded-lg border border-white/15 bg-slate-950 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setClickMode('waypoint')}
                    className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-semibold transition-colors ${
                      clickMode === 'waypoint'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Crosshair className="h-3.5 w-3.5" />
                    Waypoint
                  </button>
                  <button
                    type="button"
                    onClick={() => setClickMode('teleport')}
                    className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-semibold transition-colors ${
                      clickMode === 'teleport'
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    Fast Travel
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close city map"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-slate-950 text-slate-300 hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="relative mx-auto w-full max-w-[480px] overflow-hidden rounded-lg border border-white/15 bg-slate-950">
              <canvas
                ref={fullMapRef}
                width={520}
                height={520}
                onClick={handleFullMapClick}
                className="aspect-square w-full cursor-crosshair block"
              />
            </div>

            {/* Quick-Jump Sector Controls & Legend */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (clickMode === 'teleport') {
                      onTeleport(0, 0);
                      onClose();
                    } else {
                      onSetWaypoint(0, 0);
                    }
                  }}
                  className="rounded-md border border-white/15 bg-slate-950 px-2.5 py-1.5 font-medium text-slate-200 hover:bg-slate-800"
                >
                  Plaza
                </button>
                <button
                  type="button"
                  onClick={() => jumpToNearest(data.helicopters)}
                  className="rounded-md border border-emerald-500/40 bg-emerald-950/60 px-2.5 py-1.5 font-medium text-emerald-300 hover:bg-emerald-900/60"
                >
                  Nearest Heli (H)
                </button>
                <button
                  type="button"
                  onClick={() => jumpToNearest(data.tanks)}
                  className="rounded-md border border-amber-500/40 bg-amber-950/60 px-2.5 py-1.5 font-medium text-amber-300 hover:bg-amber-900/60"
                >
                  Nearest Tank (T)
                </button>
                {data.missionTarget && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!data.missionTarget) return;
                      if (clickMode === 'teleport') {
                        onTeleport(data.missionTarget.x, data.missionTarget.z + 6);
                        onClose();
                      } else {
                        onSetWaypoint(data.missionTarget.x, data.missionTarget.z);
                      }
                    }}
                    className="rounded-md border border-yellow-500/45 bg-yellow-950/60 px-2.5 py-1.5 font-medium text-yellow-300 hover:bg-yellow-900/60"
                  >
                    Mission (M)
                  </button>
                )}
                {data.waypoint && (
                  <button
                    type="button"
                    onClick={onClearWaypoint}
                    className="rounded-md border border-rose-500/40 bg-rose-950/60 px-2.5 py-1.5 font-medium text-rose-300 hover:bg-rose-900/60"
                  >
                    Clear Pin
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                <span className="text-yellow-300 font-semibold">M Mission</span>
                <span className="text-rose-400 font-semibold">Hostiles</span>
                <span className="text-emerald-400 font-semibold">H Heli</span>
                <span className="text-amber-400 font-semibold">T Tank</span>
                <span className="text-cyan-300 font-semibold">Cores</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
