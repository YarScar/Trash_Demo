# Custom 3D Trash Can Model (Optional)

Drop a glTF binary model named `trashcan.glb` into this directory (`public/models/trashcan.glb`) to use a custom 3D mesh for the reactive trash can beacon.

## Requirements & Behavior
- **Path:** `/models/trashcan.glb` (served automatically from `public/models/trashcan.glb`)
- **Orientation:** Y-up / Z-up standard glTF seated near local origin `(0, 0, 0)` so it rests cleanly on the street surface
- **Recommended Base Height:** ~`1.0m` to `1.5m` tall (the app scales it dynamically from `0.65x` for clean blocks up to `3.8x` for severe litter blocks)

## Automatic Procedural Fallback
If `/models/trashcan.glb` is not present, the app detects this via a lightweight `HEAD` request and automatically renders a procedural 3D trash can built with Cesium `CylinderGraphics` (tapered metallic bin body, top rim, and domed lid with handle), scaled identically by the selected block's Litter Index score.
