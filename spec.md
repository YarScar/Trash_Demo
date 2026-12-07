# Project Specification: Kensington vs. Fishtown — Philadelphia Litter & Socioeconomic Divide in 3D

## 1. Product Overview & Purpose

This web application is an interactive 3D spatial storytelling tool built with CesiumJS that visualizes the stark environmental and socioeconomic contrast between two adjacent Philadelphia neighborhoods: **Fishtown** and **Kensington**. Although they share a boundary along Frankford Avenue and Lehigh Avenue, these neighborhoods exhibit dramatically different street-level litter conditions and household income profiles.

The experience begins with a **4-stop guided camera tour** that introduces the geographic boundary, contrasts clean corridors in Fishtown against heavily littered blocks beneath the Market-Frankford Line in Kensington, and demonstrates how socioeconomic indicators align with street conditions. Once the tour concludes (or whenever the user clicks **"Explore on My Own"**), the application hands over full camera and selection control. Users can click any street segment in the study corridor to inspect its exact Litter Index score alongside its surrounding Census Tract's poverty rate and median household income—while a **reactive 3D trash can** moves onto the selected block and dynamically scales in size to reflect the local litter severity.

---

## 2. Core User Experience & Interactions

### A. Opening Guided Tour (4 Stops)
Upon initial data load, the app launches into a sleek narrative overlay card anchored at the bottom-left of the screen while flying the Cesium camera (`viewer.camera.flyTo`) through four curated stops:

1. **Stop 1 — The Dividing Line (Overview):** High-angle oblique view centered at `[-75.1265, 39.9835]` looking north-northwest from `1,800m` altitude, framing both Fishtown (south/east) and Kensington (north/west) simultaneously across Frankford Ave and Lehigh Ave.
2. **Stop 2 — Fishtown Corridor:** Swoops down to `[-75.1338, 39.9725]` at `320m` altitude over Frankford Ave & Girard Ave. Highlights a clean commercial/residential stretch (`Litter Score ~1.2`, low tract poverty) and anchors the 3D trash can at a compact baseline scale (`0.7x`).
3. **Stop 3 — Crossing Lehigh Avenue:** Flies northeast to `[-75.1210, 39.9875]` at `380m` altitude right along the Lehigh Avenue transition border where street-level litter scores jump sharply from green/yellow into orange/red.
4. **Stop 4 — Kensington & The El:** Swoops over Kensington Ave & Allegheny Ave (`[-75.1145, 39.9965]`, `320m` altitude) beneath the elevated Market-Frankford Line tracks. Highlights severe litter blocks (`Litter Score ~3.6+`, high tract poverty) and scales the 3D trash can up to `3.6x` so it towers alongside the 3D rowhomes.

Each tour card includes **Next**, **Previous**, step indicators (`1 / 4`), and a prominent **"Skip to Free Explore"** button.

### B. Free-Roam Exploration & Block Inspector
Once in Free-Roam mode:
* **Click-to-Inspect (`ScreenSpaceEventHandler`):** Clicking any color-coded street polyline selects that block, highlights it with a bright cyan/white outline glow, and opens a compact **Block & Tract Inspector Card** on the right side of the screen.
* **Inspector Data Display:**
  * Street block name/corridor (e.g., `KENSINGTON AVE`) and neighborhood zone (`Kensington` vs. `Fishtown` based on tract/boundary).
  * **Litter Index Score** (`1.00` to `4.00`) with a color-coded severity badge (`1.0–1.5 Clean`, `1.5–2.5 Moderate`, `2.5–3.2 Heavy`, `3.2–4.0 Severe`).
  * **Census Tract Context:** Tract ID, **Median Household Income** (formatted USD), and **Poverty Rate (%)**, plus a visual comparison bar showing how that block compares to the study-area average.
* **Layer Toggles & Legend:** A minimal floating control bar allows toggling the **3D Buildings**, **Street Litter Lines**, and **Census Tract Poverty Shading**, alongside a clear color legend.

### C. Reactive 3D Trash Can Beacon (Option A)
A single 3D trash can entity acts as a tangible spatial indicator of litter severity:
* **Placement:** During the guided tour, it automatically positions itself at the midpoint of each stop's featured street segment. During Free-Roam mode, clicking any street segment smoothly moves the trash can to that segment's geographic midpoint (`Cartesian3`).
* **Dynamic Scaling (`CallbackProperty`):** The trash can's scale smoothly interpolates (`lerp` inside `scene.preUpdate` or a `CallbackProperty`) toward a target scale mapped linearly from the selected block's `SCORE` (`1.0` → `0.65x` scale; `4.0` → `3.8x` scale), giving an immediate physical sense of scale relative to surrounding 3D buildings.
* **Asset Strategy with Safe Fallback:** The app attempts to load `/models/trashcan.glb` using `Cesium.ModelGraphics`. Because open-source `.glb` assets might not be added immediately by the developer, the layer also checks if `/models/trashcan.glb` is reachable (via a lightweight `HEAD` request); if missing, it seamlessly renders a clean procedural 3D trash can constructed from Cesium `CylinderGraphics` (tapered metallic body, rim, and domed lid with handle) scaled by the exact same dynamic factor so the feature works out-of-the-box with zero broken assets.

---

## 3. Data Architecture & Live APIs

All geospatial and demographic data is fetched live at runtime using `@tanstack/react-query` (`staleTime: 5 * 60 * 1000`, `refetchOnWindowFocus: false`)—no large static GeoJSON files are bundled. Both spatial queries are scoped to a tight bounding box covering Fishtown and Kensington:
* **Study Bounding Box (WGS84 / EPSG:4326):** `xmin: -75.146, ymin: 39.964, xmax: -75.102, ymax: 40.006`

### Source 1: City of Philadelphia Litter Index (Street Blocks)
* **Provider:** City of Philadelphia Open Data / ArcGIS Online REST Service
* **Endpoint:**

      https://services.arcgis.com/fLeGjb7u4uXqeF9q/arcgis/rest/services/Litter_Index_Blocks/FeatureServer/1/query

* **Query Parameters:**
  * `where`: `1=1`
  * `geometry`: `-75.146,39.964,-75.102,40.006`
  * `geometryType`: `esriGeometryEnvelope`
  * `inSR`: `4326`
  * `spatialRel`: `esriSpatialRelIntersects`
  * `outFields`: `OBJECTID,STREET_NAME,SCORE,YEAR,NEIGHBORHOOD` (or `*` to ensure field resilience across annual schema updates)
  * `outSR`: `4326`
  * `f`: `geojson`
* **Auth / CORS / Rate Limits:** Public endpoint, no API key required, CORS enabled (`*`), returns ~1,800–2,500 GeoJSON `LineString` features within the bounding box (well under ArcGIS's 2,000–5,000 record default page limit; if `exceededTransferLimit` is true, paginate via `resultOffset`).
* **Response Structure (Single Feature):**

      {
        "type": "Feature",
        "properties": {
          "OBJECTID": 14822,
          "STREET_NAME": "N FRONT ST",
          "SCORE": 3.42,
          "YEAR": 2023
        },
        "geometry": {
          "type": "LineString",
          "coordinates": [[-75.13421, 39.98102], [-75.13389, 39.98215]]
        }
      }

* **Field-to-Globe Mapping:**
  * `geometry.coordinates` → Rendered as ground-clamped `Cesium.PolylineGraphics` (`clampToGround: true`, `width: 5`) or batched `GroundPolylinePrimitive` / `GeoJsonDataSource` polylines.
  * `properties.SCORE` (float `1.0`–`4.0`, fallback to `LITTER_SCORE` if schema varies) → Maps to polyline color ramp:
    * `1.00 – 1.60`: `#10b981` (Emerald Green — Clean)
    * `1.61 – 2.30`: `#84cc16` (Lime — Low Litter)
    * `2.31 – 3.00`: `#f59e0b` (Amber — Moderate/Heavy Litter)
    * `3.01 – 4.00`: `#ef4444` (Crimson Red — Severe Litter)
  * Midpoint of `geometry.coordinates` → Target anchor position for the 3D trash can when clicked.

### Source 2: US Census TIGERweb Tract Boundaries
* **Provider:** US Census Bureau TIGERweb ArcGIS REST Service
* **Endpoint:**

      https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Tracts_Blocks/MapServer/0/query

* **Query Parameters:**
  * `where`: `STATE='42' AND COUNTY='101'`
  * `geometry`: `-75.146,39.964,-75.102,40.006`
  * `geometryType`: `esriGeometryEnvelope`
  * `inSR`: `4326`
  * `spatialRel`: `esriSpatialRelIntersects`
  * `outFields`: `TRACT,GEOID,NAME,CENTLAT,CENTLON`
  * `outSR`: `4326`
  * `f`: `geojson`
* **Auth / CORS / Rate Limits:** Public US Government ArcGIS service, no API key required, CORS enabled, returns ~18–22 Census Tract polygons covering Fishtown and Kensington.
* **Response Structure (Single Feature):**

      {
        "type": "Feature",
        "properties": {
          "TRACT": "016100",
          "GEOID": "42101016100",
          "NAME": "Census Tract 161",
          "CENTLAT": "+39.988412",
          "CENTLON": "-075.123456"
        },
        "geometry": {
          "type": "Polygon",
          "coordinates": [[[-75.128, 39.985], [-75.120, 39.985], ...]]
        }
      }

### Source 3: US Census ACS 5-Year Socioeconomic Data
* **Provider:** US Census Bureau Data API (ACS 5-Year Estimates)
* **Endpoint:**

      https://api.census.gov/data/2023/acs/acs5?get=NAME,B19013_001E,B17001_002E,B17001_001E&for=tract:*&in=state:42%20county:101

* **Variables:**
  * `B19013_001E`: Median Household Income in the past 12 months (inflation-adjusted dollars). Note: Census uses `-666666666` for suppressed/null tracts—must sanitize values `< 0` as `null`.
  * `B17001_002E`: Income in the past 12 months below poverty level (count).
  * `B17001_001E`: Total population for whom poverty status is determined (count).
  * Derived `povertyRate`: `(Number(B17001_002E) / Number(B17001_001E)) * 100`.
* **Auth / CORS / Rate Limits:** Public API, no key needed for low-volume client requests (< 500/day), CORS enabled. Returns a 2D JSON array where row `0` is column headers (`["NAME", "B19013_001E", "B17001_002E", "B17001_001E", "state", "county", "tract"]`) and subsequent rows are tract records.

### Data Join & Spatial Enrichment Pipeline (`src/services/dataJoin.ts`)
1. React Query fetches all three endpoints in parallel (`Promise.all` or independent `useQuery` hooks combined via `useMemo`).
2. **Attribute Join:** ACS rows are indexed into a `Map<string, TractDemographics>` keyed by the 6-digit `tract` FIPS string (matching `properties.TRACT` from TIGERweb).
3. **Polygon Rendering:** Each enriched Census Tract polygon is rendered on the globe as a subtle ground-clamped translucent `PolygonGraphics` (`classificationType: Cesium.ClassificationType.TERRAIN`, alpha `0.22`), shaded from cool slate-blue (higher income / `<15%` poverty) to warm dusty rose (lower income / `>35%` poverty) so the socioeconomic divide forms a subtle carpet underneath the glowing street lines.
4. **Point-in-Polygon Spatial Lookup:** When a user clicks any street block (`LineString`), a lightweight ray-casting point-in-polygon helper (`findTractForCoordinate`) checks the block's midpoint against the ~20 tract polygons in memory (taking `<0.1ms`) so the Inspector Card immediately displays both the block's Litter Score and its exact Census Tract poverty rate and median income.

---

## 4. Technical Architecture & Stack

### Core Stack
* **Framework:** React 18 + TypeScript + Vite
* **3D Engine:** CesiumJS (`cesium`) configured exclusively with `vite-plugin-cesium` (no manual asset copy scripts, no `CESIUM_BASE_URL` overrides, no `cesium.d.ts` shims).
* **Data Fetching & Caching:** `@tanstack/react-query` configured in `main.tsx` with `staleTime: 5 * 60 * 1000` and `refetchOnWindowFocus: false`.
* **UI State Management:** `zustand` store (`useAppStore.ts`) managing active tour step (`0..3` or `null` when in Free-Roam), currently selected street block + enriched tract data, layer visibility flags, and 3D trash can target position/scale.
* **Styling:** Plain modular CSS (`App.css` and component-scoped `.css` files) with a dark translucent glassmorphic HUD aesthetic that contrasts cleanly against the 3D map.

### CesiumJS Implementation Details
* **Entry Point (`main.tsx`):** Renders `<App />` directly without `<React.StrictMode>` so Cesium's `Viewer` WebGL context is never double-mounted or prematurely destroyed in development.
* **Ion Token Handling:** Reads `import.meta.env.VITE_CESIUM_ION_TOKEN`. If missing or equal to `"your_cesium_ion_token_here"`, logs a clear `console.warn` explaining how to add a free Cesium Ion token to `.env`, and gracefully falls back to OpenStreetMap imagery (`OpenStreetMapImageryProvider`) and ellipsoid terrain so the map still boots and displays all Philadelphia data without crashing. When a valid token is present, loads `Cesium.createWorldTerrainAsync()` and `Cesium.createOsmBuildingsAsync()` so users see Philadelphia's rowhomes, industrial warehouses, and the elevated Market-Frankford El structure.
* **Viewer Ref Architecture (`App.tsx` → `Globe.tsx`):** `App.tsx` owns `const viewerRef = useRef<Cesium.Viewer | null>(null)` and passes it to `<Globe />` (which initializes `new Cesium.Viewer(...)` inside `useEffect` and calls `viewer.destroy()` on cleanup) as well as to overlay components (`GuidedTour`, `BlockInspector`, `ControlBar`) so UI controls can smoothly fly the camera (`viewer.camera.flyTo`).
* **Click Picking (`ScreenSpaceEventHandler`):** Configured for `Cesium.ScreenSpaceEventType.LEFT_CLICK` inside `Globe.tsx`. Uses `viewer.scene.pick(movement.position)` to detect clicked street entities, updates the Zustand selection state, highlights the chosen polyline, and updates the 3D trash can's target position and scale.
* **Code Readability:** Every file must include clear, educational comments explaining the CesiumJS concepts (e.g., `Cartesian3`, `CallbackProperty`, `ClassificationType`, `ScreenSpaceEventHandler`, camera heading/pitch/roll) so the project owner can easily learn from and extend the codebase.

---

## 5. Project File Structure

    philly-litter-3d/
    ├── .env.example                  # Template for VITE_CESIUM_ION_TOKEN
    ├── index.html                    # App entry HTML with page title & clean viewport
    ├── package.json                  # Dependencies: cesium, vite-plugin-cesium, @tanstack/react-query, zustand
    ├── vite.config.ts                # Minimal Vite config with react() and cesium() plugins only
    ├── public/
    │   └── models/
    │       └── README.md             # Instructions for optionally dropping a custom trashcan.glb here
    └── src/
        ├── main.tsx                  # React root (no StrictMode) + QueryClientProvider setup
        ├── App.tsx                   # Top-level layout holding viewerRef and composing Globe + HUD overlays
        ├── App.css                   # Global dark HUD theme, glassmorphic cards, and layout styles
        ├── types/
        │   └── spatial.ts            # TypeScript interfaces for LitterBlock, CensusTract, TourStop, and Selection
        ├── store/
        │   └── useAppStore.ts        # Zustand store for tour state, selected block, layer toggles, and trash can target
        ├── services/
        │   ├── phillyLitterApi.ts    # ArcGIS REST fetcher & GeoJSON parser for Philly Litter Index blocks
        │   ├── censusApi.ts          # Parallel fetcher for TIGERweb tract polygons + ACS 5-year poverty/income
        │   └── spatialJoin.ts        # Attribute join (FIPS) + point-in-polygon lookup + color scale helpers
        ├── data/
        │   └── tourStops.ts          # Curated 4-stop camera coordinates, narrative copy, and featured block matchers
        ├── hooks/
        │   └── useNeighborhoodData.ts # React Query hook combining litter blocks and enriched census tracts
        └── components/
            ├── globe/
            │   ├── Globe.tsx         # Initializes Cesium.Viewer, OSM 3D Buildings, camera, and click picking
            │   ├── LitterLayer.tsx   # Renders ground-clamped color-coded street polylines & selection highlight
            │   ├── TractLayer.tsx    # Renders translucent Census Tract poverty polygons beneath streets
            │   └── TrashCanEntity.tsx # Reactive 3D trash can (.glb loader + procedural fallback + smooth scale lerp)
            └── ui/
                ├── GuidedTour.tsx    # Bottom-left 4-stop narrative tour card with Next/Prev/Skip controls
                ├── BlockInspector.tsx # Right-side detail panel showing block litter score + tract income/poverty
                └── MapControls.tsx   # Top-left title badge, layer visibility toggles, and color legend

---

## 6. MVP Boundaries & Future Enhancements

* **Included in MVP (v1):**
  * Live ArcGIS Philly Litter Index block polylines scoped to Kensington & Fishtown.
  * Live US Census TIGERweb + ACS 5-Year tract polygons with poverty rate and median income.
  * 4-stop guided camera tour transitioning into full click-to-inspect free exploration.
  * Single dynamic 3D trash can that moves to the active/clicked street block and smoothly scales with its Litter Index score (with automatic procedural 3D fallback if `/models/trashcan.glb` is absent).
  * Cesium OSM 3D Buildings + Terrain integration with graceful fallback when no Ion token is configured.
* **Deferred to Future Versions:**
  * Multi-year historical slider comparing Litter Index changes from 2017 to present.
  * 311 Illegal Dumping & Sanitation Service Request point clustering overlay.
  * Automated neighborhood summary report export.