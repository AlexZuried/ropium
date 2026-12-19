import React, { Suspense, lazy, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Compass,
  Footprints,
  MapPin,
  Minus,
  Mountain,
  Plus,
  RotateCcw,
  Waves,
} from 'lucide-react';
import { CHARACTERS, getCharacterProfile, type CharacterId } from '../../game/gameConfig';
import { DISTRICTS, WORLD_HALF_EXTENT } from '../../game/worldMapData';

const CharacterStage = lazy(() => import('./CharacterStage'));
const MAP_SIZE = 760;
const MAP_MARGIN = 24;
const MAP_SPAN = MAP_SIZE - MAP_MARGIN * 2;

function project(x: number, z: number): [number, number] {
  const span = WORLD_HALF_EXTENT * 2;
  return [
    MAP_MARGIN + ((x + WORLD_HALF_EXTENT) / span) * MAP_SPAN,
    MAP_MARGIN + ((z + WORLD_HALF_EXTENT) / span) * MAP_SPAN,
  ];
}

function linePoints(points: Array<[number, number]>): string {
  return points.map(([x, z]) => project(x, z).join(',')).join(' ');
}

export function WorldAtlasScreen({
  selectedCharacter,
  onSelectCharacter,
  onEnterWorld,
}: {
  selectedCharacter: CharacterId;
  onSelectCharacter: (id: CharacterId) => void;
  onEnterWorld: (spawn: { x: number; z: number }) => void;
}) {
  const [selectedDistrictId, setSelectedDistrictId] = useState('downtown');
  const [mapZoom, setMapZoom] = useState(1);
  const [mapCenter, setMapCenter] = useState<[number, number]>([MAP_SIZE / 2, MAP_SIZE / 2]);
  const district = useMemo(
    () => DISTRICTS.find((item) => item.id === selectedDistrictId) ?? DISTRICTS[0],
    [selectedDistrictId]
  );
  const viewSize = MAP_SIZE / mapZoom;
  const viewBox = `${mapCenter[0] - viewSize / 2} ${mapCenter[1] - viewSize / 2} ${viewSize} ${viewSize}`;
  const zoomMap = (requestedZoom: number) => {
    const nextZoom = Math.max(1, Math.min(4, requestedZoom));
    const halfView = MAP_SIZE / (nextZoom * 2);
    setMapZoom(nextZoom);
    setMapCenter((current) => [
      Math.max(halfView, Math.min(MAP_SIZE - halfView, current[0])),
      Math.max(halfView, Math.min(MAP_SIZE - halfView, current[1])),
    ]);
  };
  const focusDistrict = (id: string) => {
    const target = DISTRICTS.find((item) => item.id === id);
    if (!target) return;
    const nextZoom = Math.max(mapZoom, 1.6);
    const halfView = MAP_SIZE / (nextZoom * 2);
    const [targetX, targetY] = project(target.labelX, target.labelZ);
    setSelectedDistrictId(id);
    setMapZoom(nextZoom);
    setMapCenter([
      Math.max(halfView, Math.min(MAP_SIZE - halfView, targetX)),
      Math.max(halfView, Math.min(MAP_SIZE - halfView, targetY)),
    ]);
  };
  const character = getCharacterProfile(selectedCharacter);

  return (
    <div className="space-y-5 text-slate-100">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-cyan-400/20 bg-cyan-400/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[.2em] text-cyan-300">
            <Compass className="h-3.5 w-3.5" /> World navigation
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">Choose your horizon</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">A 24 km atlas blueprint for city streets, open water, mountain routes, a proposed rail pass, and future player-built settlements. Pick a region and choose who heads out.</p>
          <p className="mt-2 max-w-3xl rounded-lg border border-amber-300/20 bg-amber-300/5 px-3 py-2 text-xs leading-relaxed text-amber-100/80">Prototype atlas only — it is not synced to Bevy. Current Bevy data records a 1.46 km central ground plane, baseline desert/Sierra floors, and a separate 1.2 km generated Redrock test slice; traversal and map-to-world agreement remain unverified. Other atlas details are design references, not playable-world claims.</p>
        </div>
        <div className="flex gap-2">
          <Metric value="24 × 24 km" label="Atlas bounds" />
          <Metric value={String(DISTRICTS.length)} label="Named regions" />
        </div>
      </header>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,.8fr)]">
        <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#07121c] shadow-2xl shadow-black/30">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-5">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-amber-300" />
              <div>
                <div className="text-sm font-semibold text-white">San Verano world atlas</div>
                <div className="text-[11px] text-slate-500">Generated terrain artwork · live data-driven map overlays</div>
              </div>
            </div>
            <span className="rounded-full border border-amber-300/20 bg-amber-300/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-200">World design · prototype</span>
          </div>

          <div className="relative p-2 sm:p-4">
            <div className="relative aspect-square overflow-hidden rounded-xl border border-white/10 bg-[#102c43] shadow-inner">
              <svg
                viewBox={viewBox}
                className="absolute inset-0 block h-full w-full touch-pan-y"
                role="application"
                aria-label={`Interactive world atlas, zoom ${mapZoom.toFixed(1)} times. Select a region marker to focus it.`}
                onWheel={(event) => {
                  event.preventDefault();
                  zoomMap(mapZoom * (event.deltaY < 0 ? 1.2 : 1 / 1.2));
                }}
              >
                <image href="/images/san-verano-atlas-terrain.webp" x="0" y="0" width={MAP_SIZE} height={MAP_SIZE} preserveAspectRatio="xMidYMid slice" aria-hidden="true" />
                <defs>
                  <filter id="map-glow" x="-100%" y="-100%" width="300%" height="300%">
                    <feGaussianBlur stdDeviation="3" result="blur" />
                    <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
                  </filter>
                </defs>
                <rect width={MAP_SIZE} height={MAP_SIZE} fill="#07121c" fillOpacity=".08" pointerEvents="none" />

                {/* Proposed mountain railway concept. This is a design overlay, not built track. */}
                <polyline points={linePoints([[-1800, -2750], [-980, -1500], [-260, -448], [220, 160]])} fill="none" stroke="#c4a7ff" strokeWidth="3" strokeDasharray="5 8" strokeLinecap="round" opacity=".95" />
                {(() => {
                  const [x, y] = project(-1050, -1580);
                  return <text x={x + 8} y={y - 8} fill="#f0e7ff" fontSize="9" fontWeight="700" paintOrder="stroke" stroke="#162331" strokeWidth="3">RAIL PASS · CONCEPT</text>;
                })()}

                {/* District markers share the same world coordinates as the atlas source. */}
                {DISTRICTS.map((item) => {
                  const [cx, cy] = project(item.labelX, item.labelZ);
                  const active = item.id === selectedDistrictId;
                  return (
                    <g
                      key={item.id}
                      onClick={() => focusDistrict(item.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          focusDistrict(item.id);
                        }
                      }}
                      role="button"
                      tabIndex={0}
                      aria-label={`Focus ${item.name} on the atlas`}
                      aria-pressed={active}
                      className="cursor-pointer outline-none"
                    >
                      {active && <circle cx={cx} cy={cy} r="19" fill={item.accent} fillOpacity=".35" filter="url(#map-glow)" />}
                      <circle cx={cx} cy={cy} r={active ? 6 : 4} fill={item.accent} stroke="#07121c" strokeWidth="2" />
                      {active && <text x={cx + 10} y={cy - 9} fill="#fff" fontSize="10" fontWeight="700" paintOrder="stroke" stroke="#07121c" strokeWidth="3">{item.shortName}</text>}
                    </g>
                  );
                })}

                {(() => {
                  const [x, y] = project(0, 0);
                  return <g><circle cx={x} cy={y} r="9" fill="#fff" stroke="#f59e0b" strokeWidth="4" /><text x={x + 13} y={y + 4} fill="#fff" fontSize="9" fontWeight="700" paintOrder="stroke" stroke="#07121c" strokeWidth="3">START</text></g>;
                })()}
                <rect x="12" y="12" width={MAP_SIZE - 24} height={MAP_SIZE - 24} fill="none" stroke="#d8e8ef" strokeOpacity=".5" rx="8" />
              </svg>
              <div className="absolute right-3 top-3 z-10 flex items-center gap-1 rounded-xl border border-white/15 bg-slate-950/90 p-1 shadow-lg" aria-label="Atlas zoom controls">
                <button type="button" onClick={() => zoomMap(mapZoom / 1.25)} aria-label="Zoom out" title="Zoom out" className="rounded-lg p-2 text-slate-200 transition hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300"><Minus className="h-4 w-4" /></button>
                <span className="min-w-12 text-center font-mono text-[10px] text-slate-300" aria-live="polite">{mapZoom.toFixed(1)}×</span>
                <button type="button" onClick={() => zoomMap(mapZoom * 1.25)} aria-label="Zoom in" title="Zoom in" className="rounded-lg p-2 text-slate-200 transition hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300"><Plus className="h-4 w-4" /></button>
                <button type="button" onClick={() => { setMapZoom(1); setMapCenter([MAP_SIZE / 2, MAP_SIZE / 2]); }} aria-label="Reset atlas view" title="Reset atlas view" className="rounded-lg p-2 text-slate-200 transition hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300"><RotateCcw className="h-4 w-4" /></button>
              </div>
            </div>
            <div className="pointer-events-none absolute bottom-7 left-7 flex flex-wrap gap-2 sm:bottom-9 sm:left-9">
              <Legend color="bg-amber-400" label="Highway network" />
              <Legend color="bg-cyan-300" label="River & water" />
              <Legend color="bg-emerald-300" label="Region marker" />
              <Legend color="bg-violet-300" label="Rail concept" />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-white/10 px-4 py-3 text-xs sm:px-5">
            <div className="min-w-0"><span className="text-slate-500">Selected region</span><span className="ml-2 truncate font-semibold text-white">{district.name}</span></div>
            <span className="hidden shrink-0 text-slate-500 sm:inline">{district.spawnX.toLocaleString()} m, {district.spawnZ.toLocaleString()} m</span>
          </div>
        </section>

        <aside className="space-y-4">
          <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#091521]">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <div><div className="text-sm font-semibold text-white">Choose your explorer</div><div className="mt-0.5 text-[11px] text-slate-500">Real-time GLB character preview</div></div>
              <Footprints className="h-4 w-4 text-cyan-300" />
            </div>
            <div className="h-[220px] border-b border-white/10 sm:h-[255px]">
              <Suspense fallback={<div className="flex h-full items-center justify-center font-mono text-[10px] uppercase tracking-[.2em] text-slate-500">Preparing model viewer…</div>}>
                <CharacterStage characterId={selectedCharacter} accent={character.swatch} />
              </Suspense>
            </div>
            <div className="grid grid-cols-4 gap-2 p-3">
              {CHARACTERS.map((item, index) => {
                const active = item.id === selectedCharacter;
                return (
                  <button key={item.id} type="button" onClick={() => onSelectCharacter(item.id)} aria-pressed={active} className={`rounded-xl border px-2 py-2 text-left transition ${active ? 'border-cyan-300/60 bg-cyan-300/10 ring-1 ring-cyan-300/20' : 'border-white/10 bg-slate-950/50 hover:border-white/25'}`}>
                    <div className="flex items-center justify-between gap-1"><span className="font-mono text-[9px] text-slate-500">0{index + 1}</span><span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.swatch }} /></div>
                    <div className="mt-1 text-[11px] font-bold tracking-wider text-white">{item.name}</div>
                    <div className="truncate text-[9px] text-slate-500">{item.codename}</div>
                  </button>
                );
              })}
            </div>
            <div className="mx-3 mb-3 rounded-xl border border-white/10 bg-slate-950/50 p-3">
              <div className="flex items-center gap-3">
                <span className="h-10 w-1 rounded-full" style={{ backgroundColor: character.swatch }} />
                <div className="min-w-0 flex-1"><div className="text-[10px] uppercase tracking-[.18em] text-cyan-300">Selected explorer</div><div className="font-display text-lg font-bold text-white">{character.name}</div><div className="text-[11px] text-slate-400">{character.codename}</div></div>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-400">{character.perk}</p>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <Stat label="Vitality" value={character.maxHealth} max={150} color="#fb7185" />
                <Stat label="Armor" value={character.maxArmor} max={140} color="#38bdf8" />
                <Stat label="Mobility" value={Math.round(character.speedMult * 100)} max={125} color={character.swatch} />
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-cyan-300/20 bg-gradient-to-br from-cyan-400/10 via-slate-900 to-[#091521] p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div><div className="text-[10px] font-bold uppercase tracking-[.2em] text-cyan-300">Entry point</div><h2 className="mt-1 font-display text-xl font-bold text-white">{district.shortName}</h2><p className="mt-1 text-xs leading-relaxed text-slate-400">{district.tagline}</p></div>
              <div className="rounded-xl border border-white/10 bg-slate-950/60 p-2.5 text-cyan-300"><MapPin className="h-5 w-5" /></div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/15 bg-emerald-300/5 px-2.5 py-1 text-[10px] text-emerald-200"><Mountain className="h-3 w-3" />Land routes</span>
              <span className="inline-flex items-center gap-1 rounded-full border border-sky-300/15 bg-sky-300/5 px-2.5 py-1 text-[10px] text-sky-200"><Waves className="h-3 w-3" />Coastal access</span>
            </div>
            <button type="button" onClick={() => onEnterWorld({ x: district.spawnX, z: district.spawnZ })} className="mt-4 flex min-h-12 w-full items-center justify-between rounded-xl bg-cyan-300 px-4 text-sm font-bold text-slate-950 transition hover:bg-cyan-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-white">
              <span>Enter free roam</span><ArrowUpRight className="h-4 w-4" />
            </button>
            <p className="mt-2 text-center text-[10px] text-slate-500">Prototype preview · world regions are still under development</p>
          </section>
        </aside>
      </div>

      <section className="space-y-3">
        <div className="flex items-end justify-between gap-3"><div><h2 className="font-display text-lg font-bold text-white">Region directory</h2><p className="text-xs text-slate-500">Choose any named destination from the atlas.</p></div><span className="font-mono-tabular text-xs text-slate-500">{DISTRICTS.length} LOCATIONS</span></div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {DISTRICTS.map((item) => (
            <button key={item.id} type="button" onClick={() => focusDistrict(item.id)} aria-pressed={item.id === selectedDistrictId} className={`flex items-start gap-3 rounded-xl border p-3 text-left transition ${item.id === selectedDistrictId ? 'border-cyan-300/40 bg-cyan-300/5' : 'border-white/10 bg-slate-900/60 hover:border-white/20'}`}>
              <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.accent }} />
              <span className="min-w-0"><span className="block truncate text-xs font-semibold text-white">{item.shortName}</span><span className="mt-0.5 block truncate text-[10px] text-slate-500">{item.tagline}</span></span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

function Metric({ value, label }: { value: string; label: string }) {
  return <div className="rounded-xl border border-white/10 bg-slate-900/80 px-3 py-2"><div className="font-mono-tabular text-lg font-bold text-white">{value}</div><div className="text-[10px] uppercase tracking-widest text-slate-500">{label}</div></div>;
}

function Legend({ color, label }: { color: string; label: string }) {
  return <span className="rounded-md border border-white/10 bg-slate-950/80 px-2 py-1 text-[10px] text-slate-300"><i className={`mr-1.5 inline-block h-2 w-2 rounded-full ${color}`} />{label}</span>;
}

function Stat({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  const percent = Math.max(0, Math.min(100, (value / max) * 100));
  return <div><div className="flex justify-between text-[9px] uppercase tracking-wider text-slate-500"><span>{label}</span><span className="font-mono-tabular text-slate-300">{value}</span></div><div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full" style={{ width: `${percent}%`, backgroundColor: color }} /></div></div>;
}
