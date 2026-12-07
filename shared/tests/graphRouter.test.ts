import { describe, expect, it } from 'vitest';
import {
  computeGraphRoute,
  districtCourtGraph,
  UnreachableRouteError,
  validateStationGraph,
  type StationGraph,
} from '../src/index';

describe('District Court Station Graph Integrity', () => {
  it('passes all structural, bounds, adjacency, and reachability checks', () => {
    const errors = validateStationGraph(districtCourtGraph);
    expect(errors).toEqual([]);
  });
});

describe('computeGraphRoute (Dijkstra indoor navigation)', () => {
  it('routes from every landmark to every destination in standard and liftFirst modes with 1:1 aligned steps', () => {
    for (const landmark of districtCourtGraph.landmarks) {
      for (const destination of districtCourtGraph.destinations) {
        for (const liftFirst of [false, true]) {
          const result = computeGraphRoute(
            districtCourtGraph,
            landmark.id,
            destination.id,
            liftFirst,
            'en',
          );

          expect(result.route.steps.length).toBeGreaterThan(0);
          expect(result.route.steps.length).toBe(result.mapSteps.length);
          expect(result.mapSteps[0].level).toBe(landmark.level);
          expect(result.mapSteps[0].isStart).toBe(true);
          expect(result.route.detectedLevel).toBe(landmark.level);
          expect(result.route.detectedLandmarkId).toBe(landmark.id);

          if (liftFirst) {
            expect(result.edgeModes).not.toContain('stairs');
            expect(result.edgeModes).not.toContain('escalator');
          }
        }
      }
    }
  });

  it('routes cross-line L2 Ramwadi -> B2 Swargate through every intermediate adjacent floor without street-gate instructions', () => {
    const standard = computeGraphRoute(
      districtCourtGraph,
      'platform-l2-ramwadi',
      'swargate',
      false,
      'en',
    );
    expect(standard.mapSteps.map((s) => s.level)).toEqual(['L2', 'L1', 'G', 'B1', 'B2']);
    expect(standard.route.steps[0]).not.toContain('Enter District Court through the green gate');
    expect(standard.route.steps[standard.route.steps.length - 1]).toContain('Swargate');

    const lift = computeGraphRoute(
      districtCourtGraph,
      'platform-l2-ramwadi',
      'swargate',
      true,
      'en',
    );
    expect(lift.mapSteps.map((s) => s.level)).toEqual(['L2', 'L1', 'G', 'B1', 'B2']);
    expect(lift.edgeModes).not.toContain('stairs');
    expect(lift.edgeModes).not.toContain('escalator');
  });

  it('routes B2 PCMC -> L2 Vanaz upwards through B1 -> G -> L1 -> L2', () => {
    const result = computeGraphRoute(districtCourtGraph, 'platform-b2-pcmc', 'vanaz', true, 'en');
    expect(result.mapSteps.map((s) => s.level)).toEqual(['B2', 'B1', 'G', 'L1', 'L2']);
    expect(result.edgeModes.filter((m) => m === 'lift').length).toBe(4);
  });

  it('routes L1 -> dc-gates directly down L1 -> G without going into B1', () => {
    const result = computeGraphRoute(
      districtCourtGraph,
      'escalator-l1-right',
      'dc-gates',
      false,
      'en',
    );
    expect(result.mapSteps.map((s) => s.level)).toEqual(['L1', 'G']);
    expect(result.mapSteps.map((s) => s.level)).not.toContain('B1');
  });

  it('handles starting already at the destination platform', () => {
    const result = computeGraphRoute(
      districtCourtGraph,
      'platform-b2-swargate',
      'swargate',
      false,
      'en',
    );
    expect(result.mapSteps).toHaveLength(1);
    expect(result.route.steps).toHaveLength(1);
    expect(result.totalCost).toBe(0);
    expect(result.route.steps[0]).toContain('Platform 2 is the Swargate side');
  });

  it('generates localized Marathi and Hindi instructions without English fallback leaks', () => {
    const mr = computeGraphRoute(districtCourtGraph, 'platform-l2-vanaz', 'pcmc', true, 'mr');
    const hi = computeGraphRoute(districtCourtGraph, 'platform-l2-vanaz', 'pcmc', true, 'hi');
    expect(mr.route.steps).toHaveLength(5);
    expect(hi.route.steps).toHaveLength(5);
    expect(mr.route.steps[0]).toContain('तुम्ही येथे आहात');
    expect(hi.route.steps[0]).toContain('आप यहाँ हैं');
  });

  it('throws UnreachableRouteError when destination is unknown or lift-accessible path does not exist', () => {
    expect(() =>
      computeGraphRoute(districtCourtGraph, 'gate-g-main', 'unknown-dest', false, 'en'),
    ).toThrow(UnreachableRouteError);

    const noLiftGraph: StationGraph = {
      ...districtCourtGraph,
      edges: districtCourtGraph.edges.filter((e) => e.mode !== 'lift'),
    };
    expect(() => computeGraphRoute(noLiftGraph, 'gate-g-main', 'swargate', true, 'en')).toThrow(
      UnreachableRouteError,
    );
  });
});
