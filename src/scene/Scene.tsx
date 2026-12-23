import { OrbitControls } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useRef } from 'react';
import type { Object3D } from 'three';
import type { Id } from '../domain/document';
import { useUi } from '../state/ui';
import { CameraRig, Keyboard, SPAWN, type Travel } from './Camera';
import { TravelContext } from './Gate';
import { PlaceScene } from './PlaceScene';
import { PointerCells, ZoneSelection } from './Pointer';
import { onTextureChange } from './textures';

function World() {
  const trail = useUi((s) => s.trail);
  const invalidate = useThree((s) => s.invalidate);
  const travel = useRef<Travel | null>(null);
  const startTravel = useCallback(
    (portal: Object3D, to: Id[]) => {
      if (to.join('/') === useUi.getState().trail.join('/')) return;
      travel.current = { portal, trail: to };
      invalidate();
    },
    [invalidate],
  );
  useEffect(() => onTextureChange(() => invalidate()), [invalidate]);
  return (
    <TravelContext.Provider value={startTravel}>
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.12}
        maxPolarAngle={Math.PI * 0.48}
        minDistance={1.5}
        maxDistance={45}
      />
      <CameraRig travel={travel} />
      <Keyboard />
      <PointerCells />
      <ZoneSelection />
      <PlaceScene key={trail.join('/')} trail={trail} />
    </TravelContext.Provider>
  );
}

/** L'espace en 3D. Une image n'est calculée que si quelque chose change. */
export function Scene() {
  return (
    <Canvas
      className="scene"
      frameloop="demand"
      dpr={[1, 2]}
      gl={{ antialias: true }}
      camera={{ fov: 55, near: 0.05, far: 600, position: SPAWN.toArray() }}
    >
      <World />
    </Canvas>
  );
}
