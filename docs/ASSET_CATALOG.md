# ASSET CATALOG — Stage 4.9.1 Realistic Visual Resources

Generated: 2026-12-01  
Scope: Real external 3D assets downloaded for evaluation. No mass integration into the main game has been performed.

## 1. Downloaded Real Assets

### 1.1 Character

| Field | Value |
|---|---|
| Asset | The Wasteland Survivor |
| Source project | https://github.com/olatunde85/3d-gen |
| License | MIT for generator source; exported character data is CC0 MakeHuman data (no attribution required) |
| Author | Joshua Olatunde / Ara 3D Gen contributors |
| Format | GLB (single file, embedded textures) |
| File | `public/assets-preview/characters-low/The_Wasteland_Survivor.glb` |
| Size | 20.2 MB |
| Meshes | 1 |
| Materials | 23 |
| Textures | 30 embedded images (JPEG/PNG) |
| Skeleton | 1 skin, 69 joints (`Armature`) |
| Animations | 11: Idle, Walk, Run, Jump, Jump land, Fall, Hit reaction, Death (fall forward), Get up (from back), Pick up (ground), Punch |
| PBR | Yes: Base Color textures, Normal textures, Metallic/Roughness factors and textures, alpha-masked parts |
| Three.js | Compatible with GLTFLoader + AnimationMixer |
| Notes | Exported with `ara3d` CLI at `--detail low`. Still 67,508 triangles; intended for preview, not final mobile budget |

Higher-detail export also exists (not used in demo):
- `public/assets-preview/characters/The_Wasteland_Survivor.glb` — 33.7 MB, 118,230 triangles.

### 1.2 Animation Library

| Field | Value |
|---|---|
| Asset | KinemIQ Free Game Animations (CC0) |
| Source | https://github.com/Kinemiq/free-game-animations |
| Release | https://github.com/Kinemiq/free-game-animations/releases/tag/v1.0 |
| License | CC0 1.0 (Universal Animation Library by Quaternius, retargeted by KinemIQ) |
| Format | GLB clips + mannequin GLB |
| Directory | `public/assets-preview/kinemiq/` |
| Archive | `public/assets-preview/kinemiq/KinemIQ_Free_Animations_CC0_GLB.zip` (2.2 MB) |
| Mannequin | `public/assets-preview/kinemiq/KinemIQ_Mannequin.glb` (788 KB, 3 meshes, 66-bone skin, 1 animation) |
| Clips | 35 separate GLB files in `public/assets-preview/kinemiq/GLB/` |
| Examples | Idle_relaxed, Walk_forwards, Run_jog_forwards, Jump_take_off, Jump_landing, Jump_in_the_air, Hit_to_the_chest, Death_fall_backwards, Move_get_up_from_the_ground, Action_pick_up_from_a_table, Punch_jab_left_2, Sword_slash, Block_with_the_sword |
| Skeleton | 66 bones, channels match standard humanoid naming |
| Three.js | Compatible; clips can be loaded as AnimationClip resources |
| Notes | Useful as CC0 animation source. Retargeting to Ara skeleton must be verified per clip before use |

### 1.3 Realistic Vegetation (Poly Haven)

All Poly Haven assets below are CC0. Each is a glTF 1.0 export with embedded `.bin` and external JPG textures (base color, normal, ARM/roughness). Poly Haven models are high-poly photogrammetry/scans.

| Asset | Source | Directory | GLTF | Key Stats | Notes |
|---|---|---|---|---|---|
| Othonna Cerarioides | https://polyhaven.com/a/othonna_cerarioides | `public/assets-preview/polyhaven/othonna_cerarioides/` | `model.gltf` | 151,377 vertices, 7 meshes, 3 textures | Used in demo as small tree/bush |
| Fir Tree 01 | https://polyhaven.com/a/fir_tree_01 | `public/assets-preview/polyhaven/fir_tree_01/` | `model.gltf` | 9,010,699 vertices, 3 meshes, 12 textures | Too heavy for mobile; kept for reference/LOD work |
| Shrub 01 | https://polyhaven.com/a/shrub_01 | `public/assets-preview/polyhaven/shrub_01/` | `model.gltf` | 105,235 vertices, ?, 3 textures | Downloaded |
| Grass Medium 01 | https://polyhaven.com/a/grass_medium_01 | `public/assets-preview/polyhaven/grass_medium_01/` | `model.gltf` | 26,820 vertices, 17 meshes, 3 textures | Used in demo |
| Boulder 01 | https://polyhaven.com/a/boulder_01 | `public/assets-preview/polyhaven/boulder_01/` | `model.gltf` | 67,042 vertices, 1 mesh, 3 textures | Used in demo |

Additional Poly Haven candidate (not downloaded): `pine_sapling_small` (406,356 vertices), `fir_sapling` (515,299 vertices), `searsia_lucida` (463,538 vertices).

### 1.4 Modular Survival Building

| Field | Value |
|---|---|
| Asset | Modular Survival Base Builder starter scene |
| Source | https://3dassets.dev/packs/modular-survival-base-builder |
| CDN URL | https://cdn.3dassets.dev/assets/24312/v1/model.glb |
| License | CC0 (page states CC0 for assets) |
| Format | GLB |
| File | `public/assets-preview/modular-survival/starter-scene.glb` |
| Size | 194.6 KB |
| Meshes | 18 |
| Materials | 4 (`ivory`, `wood`, `metal`, `dark`) |
| Textures | 1 image/texture set |
| Vertices | 7,124 |
| Nodes | Named modular pieces: pier foundations, wall solid stud, wall log stack, wall window opening, roof flat drained, masonry fireplace, wall coat pegs, firewood wall rack, folding wall table, straight guardrail |
| Three.js | Compatible; used in demo |
| Notes | Good low-cost modular building reference. Individual piece GLBs can be fetched from the same CDN if needed |

### 1.5 Low-Poly CC0 Nature (scitizia-natureza-64)

| Field | Value |
|---|---|
| Source | https://github.com/kayquer/scitizia-natureza-64 |
| License | CC0 1.0 |
| Directory | `public/assets-preview/scitizia/` |
| Files | `pinheiro.glb`, `pedra.glb`, `arbusto_verde.glb`, `arvore_folhosa.glb` |
| Stats | Pine 198 verts; Rock 60 verts; Shrub 120 verts; Deciduous tree 312 verts |
| PBR | No textures; single solid-color material |
| Notes | Useful for scale/performance reference only; does not meet realistic PBR target |

## 2. Assets NOT Yet Downloaded or Evaluated

- Realistic human clothing/armor sets separate from Ara character.
- Additional survival buildings beyond the modular starter scene.
- HDRI skybox / environment map.
- Water shader or water plane assets.
- Detailed terrain textures (grass, mud, rock, snow) from ambientCG/Poly Haven.
- Sound effects and UI icons.

## 3. Demo Scene Using Real Assets

File: `public/demo-realistic-assets.html`

Verified by headless preview: no JS errors captured.

Contents:
- Ara 3D Gen character (`The_Wasteland_Survivor.glb`) with AnimationMixer.
- Animation toggle buttons: Idle, Walk, Run.
- Orbit camera via pointer drag.
- 3 Poly Haven `othonna_cerarioides` trees.
- Poly Haven grass patch.
- 4 Poly Haven boulders.
- Modular survival starter building.
- PBR materials, shadows, fog, hemisphere + directional light.

## 4. License Summary

| Source | License | Commercial Use | Attribution |
|---|---|---|---|
| olatunde85/3d-gen generator | MIT | Yes | Keep MIT notice for generator source |
| Exported character data | CC0 MakeHuman | Yes | Not required |
| KinemIQ free animations | CC0 1.0 | Yes | Appreciated, not required |
| Poly Haven models | CC0 | Yes | Not required |
| 3dassets.dev modular pack | CC0 | Yes | Not required |
| scitizia-natureza-64 | CC0 1.0 | Yes | Not required |

## 5. Performance Notes

- Ara low-detail character: 67,508 triangles, 20.2 MB. Acceptable for preview; too heavy for repeated NPCs on POCO F4 without LOD/compression.
- Poly Haven fir tree: 9,010,699 vertices. Not usable as-is for real-time mobile; requires decimation/LOD or replacement.
- Othonna tree: 151,377 vertices. Usable in small counts with LOD and instancing.
- Boulder: 67,042 vertices. Usable in small counts.
- Grass: 26,820 vertices across 17 meshes. Usable with instancing.
- Building starter: 7,124 vertices. Good.
- KinemIQ mannequin: 66-bone skeleton, good animation source.

## 6. Recommended Next Downloads (Specific)

1. Additional low/mid-poly trees with PBR textures from Poly Haven or GitHub (target under 50k vertices each).
2. Rocks/boulders under 20k vertices.
3. Terrain texture sets from Poly Haven/ambientCG (grass, mud, rock, sand, snow) at 1k-2k.
4. HDRI skybox from Poly Haven.
5. Water plane material or shader.
6. Individual modular building pieces from 3dassets.dev CDN for exact piece selection.
7. Separate weapon/tool GLBs compatible with Ara skeleton.

## 7. Compatibility Notes

- All downloaded assets are GLB/glTF and load with Three.js GLTFLoader.
- Ara character uses a 69-joint skeleton; KinemIQ uses a 66-joint skeleton. Retargeting must be tested clip-by-clip.
- Poly Haven glTF exports use external `.bin` and JPG textures; keep directory structure intact.
- Modular building uses 4 materials and named nodes; can be split by node name if needed.