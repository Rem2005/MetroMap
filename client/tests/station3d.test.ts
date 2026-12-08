import { describe, expect, it } from 'vitest';
import { getStationScene3D } from '../src/data/stationModels3d';
import { pickAtCanvasPoint } from '../src/features/station3d/hitTest';
import {
  getVisibleFloors,
  hasActiveSceneAnimation,
  hasConvergedCamera,
} from '../src/features/station3d/renderer';
import { DEFAULT_CAM, type RenderSceneParams } from '../src/features/station3d/types';

function makeParams(overrides: Partial<RenderSceneParams> = {}): RenderSceneParams {
  const scene = getStationScene3D('district-court')!;
  return {
    scene,
    station: 'district-court',
    level: 'G',
    isolateFloor: false,
    showTags: false,
    filter: 'all',
    selectedFeatureId: null,
    hoveredFeatureId: null,
    step: null,
    mapSteps: [],
    activeStep: 0,
    liftFirst: false,
    hasRoute: false,
    language: 'en',
    youAreHereLabel: 'You are here',
    orderedFloors: getVisibleFloors(scene.floors, 'G', false),
    ...overrides,
  };
}

describe('Station3D modular renderer helpers', () => {
  it('detects camera convergence cleanly', () => {
    expect(hasConvergedCamera({ ...DEFAULT_CAM }, { ...DEFAULT_CAM })).toBe(true);
    expect(
      hasConvergedCamera({ ...DEFAULT_CAM, yaw: DEFAULT_CAM.yaw + 0.05 }, { ...DEFAULT_CAM }),
    ).toBe(false);
  });

  it('activates continuous animation only when visible elements actually animate and reducedMotion is false', () => {
    // Static ticket/door filtered view without route or liftFirst -> no idle 60fps animation needed
    expect(
      hasActiveSceneAnimation(
        makeParams({ filter: 'ticket', hasRoute: false, liftFirst: false }),
        false,
      ),
    ).toBe(false);
    expect(
      hasActiveSceneAnimation(
        makeParams({ filter: 'door', hasRoute: false, liftFirst: false }),
        false,
      ),
    ).toBe(false);

    // Active route on visible floor -> animated dashed line & pulsing step badge
    expect(
      hasActiveSceneAnimation(
        makeParams({
          filter: 'ticket',
          hasRoute: true,
          mapSteps: [{ station: 'district-court', level: 'G', pathId: 'p', pin: [100, 100] }],
        }),
        false,
      ),
    ).toBe(true);

    // Lift-first cabin bobbing -> active animation
    expect(hasActiveSceneAnimation(makeParams({ filter: 'ticket', liftFirst: true }), false)).toBe(
      true,
    );

    // Escalators visible under 'all' or 'stairs' -> active animation
    expect(hasActiveSceneAnimation(makeParams({ filter: 'all' }), false)).toBe(true);

    // prefers-reduced-motion disables continuous ambient loop
    expect(
      hasActiveSceneAnimation(makeParams({ filter: 'all', hasRoute: true, liftFirst: true }), true),
    ).toBe(false);
  });

  it('prioritizes step badges over features over floor slabs in hitTest', () => {
    const hitSteps = [{ x: 50, y: 50, r: 15, stepIndex: 2 }];
    const hitPolys = [
      {
        pts: [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
          { x: 100, y: 100 },
          { x: 0, y: 100 },
        ],
        floorLevel: 'G',
      },
      {
        pts: [
          { x: 20, y: 20 },
          { x: 80, y: 20 },
          { x: 80, y: 80 },
          { x: 20, y: 80 },
        ],
        featureId: 'dc-g-lift',
      },
    ];

    expect(pickAtCanvasPoint(52, 52, hitSteps, hitPolys)).toEqual({ kind: 'step', stepIndex: 2 });
    expect(pickAtCanvasPoint(25, 25, hitSteps, hitPolys)).toEqual({
      kind: 'feature',
      featureId: 'dc-g-lift',
    });
    expect(pickAtCanvasPoint(10, 10, hitSteps, hitPolys)).toEqual({
      kind: 'floor',
      floorLevel: 'G',
    });
    expect(pickAtCanvasPoint(150, 150, hitSteps, hitPolys)).toBeNull();
  });
});
