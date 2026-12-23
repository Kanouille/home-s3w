// Pictogrammes des formes, même trait que Icon.tsx : toujours accompagnés
// d'une infobulle et du nom de la forme choisie.

const PATHS: Record<string, string> = {
  // Volumes (liens)
  sphere: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M3 12c0 2 4 3.5 9 3.5s9-1.5 9-3.5',
  cube: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5',
  cylinder: 'M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6',
  cone: 'M12 3L5 18M12 3l7 15M5 18c0 1.7 3.1 3 7 3s7-1.3 7-3-3.1-3-7-3-7 1.3-7 3',
  pyramid: 'M12 3L3 17l9 4 9-4zM12 3v18',
  diamond: 'M12 2l7 10-7 10-7-10zM5 12c2 1.5 12 1.5 14 0',
  torus: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6',
  crystal: 'M12 2l8.5 5v10L12 22l-8.5-5V7zM12 2L7 12l5 10 5-10zM3.5 7L7 12l-3.5 5M20.5 7L17 12l3.5 5M7 12h10',
  // Contours (portes, photos, sol)
  arch: 'M5 21V11a7 7 0 0 1 14 0v10z',
  rectangle: 'M5 4h14v16H5z',
  circle: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18',
  triangle: 'M12 3L21 20H3z',
  hexagon: 'M8 3h8l5 9-5 9H8l-5-9z',
};

export function ShapeIcon({ shape, size = 18 }: { shape: string; size?: number }) {
  return (
    <svg
      className="i"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={PATHS[shape] ?? PATHS.circle} />
    </svg>
  );
}
