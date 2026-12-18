# ROPIUM Open-World Master Map Plan — San Verano & Bay County

> **World Dimensions:** `1,440 m × 1,440 m` (`X ∈ [-720, +720]`, `Z ∈ [-720, +720]`)  
> **Orientation:** North (`-Z`), South (`+Z`), West (`-X`), East (`+X`)  
> **Inspiration:** Grand Theft Auto V (Los Santos & Blaine County) / GTA: San Andreas — cohesive coastal metropolis, river delta, alpine peaks, international airport, industrial port, and countryside linked by an interstate ring highway, bridges, and mountain tunnels.

---

## 1. Macro Geography & Natural Boundaries

The playable world is a dramatic coastal peninsula and mountain basin framed by the **Pacific Ocean** on three sides (West, South, East) and the **Sierra Kronos Mountain Range** across the North.

| Natural Feature | Coordinates (`X, Z`) | Description & Gameplay Role |
| --- | --- | --- |
| **Pacific Ocean** | West `X < -545`, South `Z > 565`, East `X > 590` | Deep azure ocean with coastal shallow shelf, waves/shimmer, and harbor channels. |
| **Golden Palm Beach** | `X ∈ [-560, -450]`, `Z ∈ [-140, 410]` | Wide golden sand shoreline with palm groves, boardwalk, and **Del Verano Pier** jutting west into the ocean (`X = -595, Z = 128`). |
| **Verano River** | Flows from **Mirror Lake** (`X = -20, Z = -465`) east-southeast to `X = 352`, then straight south (`X ∈ [326, 378]`) into **East Harbor Bay** | Natural river divide separating Downtown & Oakwood from Eastside Industrial & Port Verano, crossed by 3 major bridges. |
| **Mirror Lake** | Center `(-64, -495)`, span `210 m × 110 m` | Alpine freshwater lake ringed by evergreen/oak trees, lakeside dirt loop, and scenic lookout point. |
| **Mount Kronos** | Peak `(-410, -565)`, height `142 m` | Tallest rocky mountain massif in the NW highlands; pierced at its southern base by the **Kronos Mountain Tunnel**. |
| **Eagle Peak & Sierra Ridge** | Peaks `(220, -580)` (`114 m`) & `(495, -525)` (`86 m`) | Eastern alpine ridge overlooking the river valley, rural farms, and northern ring freeway. |
| **Bay County Countryside** | `Z ∈ [-670, -370]` | Rolling olive-green foothills, rural ranches, barns, wind-swept dirt trails, and mountain switchbacks. |

---

## 2. District Zoning (9 Distinct Regions)

Every district has a unique architectural palette, building height profile, road density, and landmark identity:

1. **Downtown San Verano** (`X ∈ [-160, 160], Z ∈ [-160, 160]`)
   - *Character:* Dense glass-and-steel financial skyline (32–82 m towers), Central Roundabout Plaza & Fountain at `(0, 0)`, paved boulevards, palm-lined medians.
   - *Key POIs:* **Central City Bank** `(32, -96)`, **San Verano Police HQ** `(32, 32)`, **All Saints Hospital** `(-32, 32)`, **Plaza Cinema** `(96, 32)`, **Fire Station #1** `(96, -32)`, **Ammu-Nation Downtown** `(16, -24)`, **Central Helipad** `(32, -32)`, **Armor Tank Yard** `(-32, -32)`.
2. **Neon Strip & Entertainment District** (`X ∈ [-380, -160], Z ∈ [-160, 260]`)
   - *Character:* Vibrant nightlife strip, luxury hotels, beachfront casinos, arena complex, neon-accented towers.
   - *Key POIs:* **Vice Grand Hotel** `(-96, 32)` & **Neon Strip Towers** `(-224, 32)`, **Metropolis Arena / Stadium** `(-224, 160)`, **Sunset Boulevard Strip** (`Z = 64`), **Pay 'n' Spray Gas Station** `(-32, 96)`.
3. **Golden Palm Beach & Pier** (`X ∈ [-560, -380], Z ∈ [-140, 410]`)
   - *Character:* Coastal resort strip, golden sand beach, oceanfront promenade, **Del Verano Pier** extending into the Pacific.
   - *Key POIs:* **Del Verano Pier** `(-560, 128)`, **Boardwalk Garage** `(-416, 64)`, **Beachfront Helipad** `(-416, 288)`.
4. **Vinecrest Hills (Wealthy Suburbs)** (`X ∈ [-380, -160], Z ∈ [-380, -160]`)
   - *Character:* Upscale low-rise estates, gated hillside mansions, manicured lawns, scenic vistas above Downtown.
   - *Key POIs:* **Vinecrest Estates**, **Hilltop Overlook** `(-288, -288)`, **Vinecrest Shopping Plaza** `(-224, -224)`.
5. **Oakwood Residential** (`X ∈ [-160, 310], Z ∈ [-380, -160]`)
   - *Character:* Classic brownstone townhouses, mid-rise brick apartments, corner convenience shops, tree-lined avenues, and **Central City Park**.
   - *Key POIs:* **Oakwood Central Park** `(96, -224)`, **Northside Police Precinct** `(160, -288)`, **Oakwood Clinic** `(-96, -288)`.
6. **Eastside Industrial Zone** (`X ∈ [395, 585], Z ∈ [-340, 160]`)
   - *Character:* Across the Verano River — metal warehouses, logistics depots, auto repair garages, fuel yards, and heavy trucks.
   - *Key POIs:* **Eastside Tank & Armor Depot** `(480, -160)`, **Industrial Auto Garage** `(448, 32)`, **Eastside Gas Depot** `(448, -96)`.
7. **Port Verano & Container Docks** (`X ∈ [395, 585], Z ∈ [160, 520]`)
   - *Character:* Deep-water concrete shipping piers, multi-colored stacked shipping containers, tall red harbor gantry cranes, freight yards.
   - *Key POIs:* **Pier 4 Container Terminal** `(490, 310)`, **Harbor Coastguard Helipad** `(490, 445)`, **Port Customs Warehouse** `(448, 224)`.
8. **San Verano International Airport (SVIA)** (`X ∈ [-390, 290], Z ∈ [365, 560]`)
   - *Character:* Massive commercial & tactical airfield on the southern peninsula — 540 m asphalt runway (`09L / 27R`) with crisp white threshold stripes & taxiways, air traffic control tower, passenger terminal, steel hangars, and aviation fuel farm.
   - *Key POIs:* **SVIA Main Terminal** `(-64, 405)`, **ATC Control Tower** `(140, 415)`, **Runway 09L/27R** `(Z = 488)`, **Airport Helipad & Hangars** `(-250, 415)`.
9. **Bay County Countryside & Mount Kronos** (`Z ∈ [-670, -370]`)
   - *Character:* Rural highways, timber cabins, farmsteads, Mirror Lake waterfront, evergreen forest clusters, and towering Mount Kronos / Eagle Peak terrain.
   - *Key POIs:* **Mirror Lake Dock** `(-64, -445)`, **Kronos Tunnel West/East Portals** `(-335, -448)` / `(-185, -448)`, **Sierra Gas & Diner** `(192, -448)`.

---

## 3. Road Network, Highways, Bridges & Tunnels

### Road Hierarchy (Consistent in 3D & Cartographic Map)
1. **Interstate Ring Freeway (`I-95` — Gold/Amber Highway)**
   - **West Coastal Highway (`X = -448`)**: Runs from Vinecrest Hills south along Golden Palm Beach to SVIA Airport.
   - **North Sierra Freeway (`Z = -448`)**: Cuts through **Kronos Mountain Tunnel** (`X = -335..-185`), skirts Mirror Lake, crosses **North Verano Arch Bridge**, and connects to Eastside Industrial.
   - **East Harbor Freeway (`X = 448`)**: Spines through Eastside Industrial and Port Verano Docks.
   - **South Airport Expressway (`Z = 352`)**: Connects Golden Palm Beach, SVIA Terminal entrances, **Harbor Parkway Bridge**, and Port Verano.
2. **Crosstown Expressways (`I-10` & `US-1`)**
   - **Liberty Boulevard / `I-10` (`Z = 0`)**: Primary East-West grand boulevard linking Golden Palm Beach → Downtown Plaza → **Central Bay Cable-Stayed Bridge** → Eastside Industrial.
   - **Verano Parkway / `US-1` (`X = 0`)**: Primary North-South arterial linking Mirror Lake → Oakwood → Downtown Plaza → SVIA Airport Terminal.
3. **Urban Avenues & Named Streets**
   - Crisp grid spacing (`64 m` blocks across the urban core) with named boulevards:
     - East-West: *Sierra Hwy (`-448`)*, *Vinecrest Dr (`-256`)*, *Oakwood Ave (`-128`)*, *Liberty Blvd (`0`)*, *Sunset Strip (`128`)*, *Bayfront Pkwy (`256`)*, *Runway Blvd (`352`)*.
     - North-South: *Oceanic Hwy (`-448`)*, *Palms Ave (`-256`)*, *Commerce St (`-128`)*, *Verano Pkwy (`0`)*, *Civic Ave (`128`)*, *Riverside Dr (`256`)*, *Portside Hwy (`448`)*.
4. **Bridges (3 Iconic River Spans over Verano River at `X = 352`)**
   - **North Verano Arch Bridge** (`Z = -256` & `Z = -448` Sierra Viaduct)
   - **Central Bay Suspension Bridge** (`Z = 0` — twin golden-steel pylons, cables, elevated approach)
   - **Harbor Parkway Bridge** (`Z = 256` & `Z = 352` Port Causeway)
5. **Tunnels**
   - **Kronos Mountain Tunnel** (`X ∈ [-335, -185], Z = -448`): Concrete vaulted highway bore beneath Mount Kronos's southern ridge with illuminated roadway and clear tunnel signage on both the 3D portals and the cartographic map (dashed tunnel lines).

---

## 4. Cartographic Visual Specification (GTA-Style Atlas & Radar)

- **Perspective:** Pure top-down bird's-eye cartographic projection with crisp vector strokes.
- **Color Palette (Cohesive Realistic Terrain):**
  - Deep Ocean: `#1e4b73` · Coastal Shallows: `#3d7fa8` · River / Mirror Lake: `#2f78a6`
  - Beach Sand: `#e4d1a0` · Countryside Meadow: `#8ba777` · Foothill Woods: `#708e62`
  - Mountain Contours: `#7a8076` → `#94988d` → `#b9bab0` (stepped elevation bands)
  - Urban Land / Blocks: `#c7cbd0` · Downtown Core: `#b6bcc4` · Industrial Concrete: `#a3a8b0` · Airport Tarmac: `#4b525c`
  - Interstate Freeways: `#e59a2e` (casing `#2c323b`) · Major Avenues: `#f6f7f9` (casing `#4b5563`) · Local/Rural Roads: `#dcdfe3`
- **Cartographic Details:**
  - Crisp road casings, highway route shields (`I-95`, `I-10`, `US-1`), dashed mountain tunnel segments, bridge deck outlines over water, building footprints shaded by district height, airport runway markings (`09L / 27R`), container dock berths, readable district names, street labels, and clean GTA-style POI symbols.
- **Interactivity:**
  - Zoom (`1×` to `4×`), pan/drag when zoomed, click to set GPS Waypoint or Fast Travel anywhere across the 1.44 km × 1.44 km region, toggleable map layers, and quick-jump buttons for all 9 districts & key landmarks.

---

## 5. Dual-Engine Parity (Three.js WebGL + Native Bevy 0.20)

- **Shared Coordinates:** `MAP_HALF_EXTENT = 720.0`, identical district bounds, identical bridge/river/lake/mountain/airport/port coordinates, and preserved core mission hubs (`(0,0)`, `(32,-96)`, `(-16,96)`, `(32,-32)`, `(-32,-32)`, `(96,-32)`, `(-96,32)`).
- **Mobile & WebGL Budget:**
  - Instanced / shared geometries & materials for ocean, beaches, river, bridges, mountain contours, airport markings, and container stacks so both Android Vulkan (Mali/PowerVR, `Msaa::Off`, `ClusterConfig::Single`, `shadow_maps_enabled: false`) and WebGL run smoothly at high FPS.
  - Extended camera far clip (`1500 m` WebGL / `980 m` Bevy) and calibrated horizon atmospheric fog so distant skyscrapers, Mount Kronos peaks, and coastal bridges frame every vista naturally.
