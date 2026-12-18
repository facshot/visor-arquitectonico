# FaTech | Visor Arquitectónico — Residencias Álamo

**▶ Demo en vivo:** https://visor-arquitectonico.vercel.app

![Captura de la demo](docs/screenshot.png)

Demo inmobiliaria: edificio 3D navegable (PB + 2 pisos + cubierta) y plano 2D sincronizado,
generados desde un único modelo de datos.

## Ejecutar

```bash
npm install
npm run dev        # servidor de desarrollo en http://localhost:5173 (escucha en 0.0.0.0)
npm run build      # build de producción en dist/
npm run preview    # sirve dist/ en http://localhost:4173
```

Stack: Vite, React 18, TypeScript, Three.js con React Three Fiber y drei, zustand para el estado.
Las fuentes y librerías se sirven desde el propio proyecto (sin CDN).

## Editar pisos y ambientes

Todo vive en `src/data/building.ts`, en metros. Ejes de planta: `x` de izquierda a derecha
mirando el frente (0–16) y `z` del frente (0) al contrafrente (12).

- `FLOORS`: id, nombre, nivel (`elev`), altura piso a piso (`h`) y contorno cerrado.
- `ROOMS`: ambientes con id estable, planta, unidad, tipo y polígono. La superficie se calcula
  del polígono (fórmula del área de Gauss).
- `WALLS`: muros por planta (`line: 'x'` = muro en x constante). Los perimetrales se generan solos.
- `OPENINGS`: puertas, pasos, ventanas y ventanales sobre un muro (`from`–`to`, antepecho y dintel).
  El 3D y el plano recortan el muro con la misma función (`wallPieces`).
- `CORE`: escalera en U y ascensor, alineados en las tres plantas.
- `FURNITURE`: mobiliario simplificado por ambiente, dibujado en 3D y en el plano.

Estado compartido (planta, ambiente, cámara, corte) en `src/store.ts`.
Visor en `src/three/`, plano SVG en `src/plan/PlanView.tsx`.

## Ambiente y animaciones

- Hora del día (Día / Atardecer / Noche): cielo, sol, niebla y luces se interpolan en `src/three/Atmosphere.tsx`
  a partir de `TOD` (`src/three/time.ts`). De noche se encienden plafones, luces interiores, faroles, balizas y la
  marquesina del acceso, con bloom (`@react-three/postprocessing`, desactivado en pantallas chicas).
- Gente y autos: `src/three/Life.tsx`. Los recorridos son listas de puntos en coordenadas de planta
  (`[x, z, espera]`); la gente de interiores está en `INDOOR` por planta y se mueve con el nivel.
- Vuelo de cámara al abrir, niveles que caen al aparecer, árboles que se mecen y giro automático ("Girar").
  Con `prefers-reduced-motion` todo queda estático.

Para probar el modo sin WebGL abrí la app con `#sin-webgl` al final de la URL.
Medidas y superficies son ilustrativas.
