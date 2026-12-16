# Sfiral-Electroatoms-3D

**Interactive 3D WebGL Visualizer of Rybnikov's Periodic Table of Electroatoms, C²-Smooth Sfiral Topology, and Snisarenko's 3×3 Pythagorean Acoustic Matrix**

**Интерактивный 3D WebGL-визуализатор Периодической таблицы электроатомов Русов (Ю. С. Рыбников), C²-гладкой топологии Сфирали и акустической матрицы Пифагора 3×3 (Снисаренко)**

---

## 🌐 Live Demo / Запуск онлайн
After enabling GitHub Pages (`Settings → Pages → Branch: main`), the application runs directly in the browser without installation:  
`https://stanislavsfiral.github.io/Sfiral-Electroatoms-3D/`

---

## 🔬 Scientific & Topological Architecture / Архитектура проекта

This single-file WebGL application (`index.html`, built on Three.js with GPU instancing) synthesizes three core frameworks:

1. **Open C²-Smooth Sfiral Topology (Лаборатория AGI «Сфиралиум»):**
   * Mirror-antisymmetric complementary structure consisting of a Left coil, a smooth chiral-inversion S-loop ($S = 0$), and a Right coil.
   * Exact analytical Desmos parameterization with base radius $R_0 = 70$, axial pitch factor $k_z = 7/9$, and C²-smooth polynomial S-transition:
     $$x(p) = R_0 (1 - p)^3 \left(1 + 3p + \left(6 - \frac{\pi^2}{8}\right)p^2\right)$$
   * Binary hierarchical nesting ($70 / 2^k$, scales $1.0 \to 0.5 \to 0.25 \to 0.125 \to 0.0625 \to 0.03125$) with zero-gap endpoint docking and checkerboard Y-inversion (`+ / - / + / -`) in the **Vserod (Всерод)** fractal sphere.

2. **Periodic System of Electroatoms of the Rus (Ю. С. Рыбников):**
   * Interactive 2D Periodic Table modal (`0` to `VII` periods, including **Vserod**, **Pervorod**, **Suvorov**, **Ushakov**, **Lomonosov**, and elements up to **Oganesson**).
   * Direct mapping of atomic periods, shell buffers, and valence states onto nested 3D Sfiral tiers.

3. **3×3 Pythagorean Acoustic Matrix & Chladni Harmonics (Снисаренко):**
   * Real-time Web Audio API spectral analyzer tuned to **432 Hz** ($C = 256\text{ Hz}$) or **440 Hz**.
   * Maps Pythagorean frequency ratios (`1:1`, `9:8`, `2:1`, `4:3`, `S=0`, `27:16`, `16:9`, `3:2`) directly to traveling phase impulses, glued-node breathing, transverse Chladni standing waves along the smooth $(U_1, U_2)$ frame, and Y-axis rotation.

---

## ✨ Key Features / Основные возможности

* **2D + 3D Periodic Table:** Instant switching between the 2D table sheet and 3D topological assemblies.
* **Cross-Section Slicing & Axial Sphere Unrolling:** Real-time clipping planes (`X`, `Y`, `Z`, or camera view) and multi-copy axial spherical unrolling (`1..36` copies).
* **Audio-Reactive Mode & Video Export:** Load any `MP3/WAV` track to drive the 3×3 Pythagorean matrix and record WebM video clips with audio directly from the browser (`16:9`, `9:16`, `1:1`, or fullscreen).
* **GPU Thermal Protection:** Instanced mesh rendering (`InstancedMesh`) with selectable `30 FPS Eco`, `60 FPS`, and `Idle` modes.

---

## 👥 Authors & Attribution / Авторы

* **Stanislav Leonidovich Chernenko (Станислав Леонидович Черненко)** — 3D topological modeling, analytical geometry & WebGL implementation (ORCID: [0009-0004-2663-1430](https://orcid.org/0009-0004-2663-1430))
* **Oleg Sergeevich Basargin (Олег Сергеевич Басаргин)** — Originator of the Sfiral and Timegenetics concepts (ORCID: [0009-0004-7468-2507](https://orcid.org/0009-0004-7468-2507))
* **AGI Laboratory "Sfiralium" (Лаборатория AGI «Сфиралиум»)** — Contact: `sfiralium.lab@gmail.com`

---

## 📜 License / Лицензия

This project is distributed under the **SFIRALIUM PUBLIC LICENSE v1.0** (see the `LICENSE` file for full terms).  
Non-commercial, ethical, and humanitarian research use is permitted with mandatory attribution to the authors. Commercial exploitation and any military or oppressive applications are strictly prohibited.
