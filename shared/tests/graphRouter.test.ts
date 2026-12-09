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

  it('tracks paid/unpaid fare-gate crossings accurately across en/mr/hi and skips gates within paid zones', () => {
    const fromUnpaid = computeGraphRoute(
      districtCourtGraph,
      'gate-g-main',
      'swargate',
      false,
      'en',
    );
    expect(fromUnpaid.crossedFareGate).toBe(true);
    expect(fromUnpaid.route.crossedFareGate).toBe(true);
    expect(fromUnpaid.edgeModes).toContain('fare-gate');
    expect(fromUnpaid.route.steps[0]).toContain('fare gates');
    expect(fromUnpaid.route.steps[0]).toContain('. Follow the green path');

    const fromUnpaidMr = computeGraphRoute(
      districtCourtGraph,
      'gate-g-main',
      'swargate',
      false,
      'mr',
    );
    const fromUnpaidHi = computeGraphRoute(
      districtCourtGraph,
      'gate-g-main',
      'swargate',
      false,
      'hi',
    );
    expect(fromUnpaidMr.route.steps[0]).toContain('तिकीट गेटवर');
    expect(fromUnpaidHi.route.steps[0]).toContain('टिकट गेट पर');

    const fromPaid = computeGraphRoute(
      districtCourtGraph,
      'platform-l2-ramwadi',
      'swargate',
      false,
      'en',
    );
    expect(fromPaid.crossedFareGate).toBe(false);
    expect(fromPaid.edgeModes).not.toContain('fare-gate');
  });

  it('enforces accessible=false edges in liftFirst, closed operationalStatus, and one-way edges', () => {
    // 1. Mark west fare gate closed -> must reroute via East Fare Gates & g-spine-mid -> lift-g
    const closedWestGate: StationGraph = {
      ...districtCourtGraph,
      edges: districtCourtGraph.edges.map((e) =>
        e.from === 'ticket-g-fare-west' && e.to === 'g-spine-west'
          ? { ...e, operationalStatus: 'closed' as const }
          : e,
      ),
    };
    const rerouted = computeGraphRoute(closedWestGate, 'gate-g-left', 'swargate', true, 'en');
    expect(rerouted.mapSteps[0].pathPoints).toContainEqual([972, 418]);
    expect(rerouted.mapSteps[0].pathPoints).not.toContainEqual([268, 420]);

    // 2. Mark a walk edge accessible: false -> liftFirst must refuse it
    const inaccessibleGate: StationGraph = {
      ...districtCourtGraph,
      edges: districtCourtGraph.edges.map((e) =>
        e.mode === 'fare-gate' ? { ...e, accessible: false } : e,
      ),
    };
    expect(() =>
      computeGraphRoute(inaccessibleGate, 'gate-g-main', 'swargate', true, 'en'),
    ).toThrow(UnreachableRouteError);

    // 3. One-way vertical escalator: allow UP (G -> L1), forbid DOWN (L1 -> G)
    const oneWayUp: StationGraph = {
      ...districtCourtGraph,
      edges: districtCourtGraph.edges.map((e) =>
        e.from === 'escalator-l1-mid' && e.to === 'escalator-g-up'
          ? { ...e, from: 'escalator-g-up', to: 'escalator-l1-mid', bidirectional: false }
          : e,
      ),
    };
    const goingUp = computeGraphRoute(oneWayUp, 'escalator-g-up', 'ramwadi', false, 'en');
    expect(goingUp.edgeModes).toContain('escalator');
    expect(goingUp.mapSteps.map((s) => s.level)).toEqual(['G', 'L1', 'L2']);

    const goingDownForcedLift = computeGraphRoute(
      oneWayUp,
      'escalator-l1-mid',
      'swargate',
      false,
      'en',
    );
    // Forced to use L1->G lift shaft ([870, 21]) because L1->G escalator is one-way up
    expect(goingDownForcedLift.mapSteps[0].pathPoints).toContainEqual([870, 21]);
    expect(goingDownForcedLift.edgeModes).toContain('lift');
  });

  it('verifies corrected physical SVG geometry and landmark metadata', () => {
    const l1Lift = districtCourtGraph.landmarks.find((l) => l.id === 'lift-l1');
    const l1Ticket = districtCourtGraph.landmarks.find((l) => l.id === 'ticket-l1');
    const b2Gate = districtCourtGraph.landmarks.find((l) => l.id === 'gate-b2-main');
    const b2Lift = districtCourtGraph.landmarks.find((l) => l.id === 'lift-b2-left');
    const b1Concourse = districtCourtGraph.landmarks.find((l) => l.id === 'platform-b1-purple');

    expect(l1Lift?.pin).toEqual([870, 21]);
    expect(l1Ticket?.pin).toEqual([184, 160]);
    expect(b2Gate?.pin).not.toEqual(b2Lift?.pin);
    expect(b1Concourse?.category).toBe('stairs');
  });
});

describe('validateStationGraph Schema v2 invariants', () => {
  it('detects zone boundary violations, duplicate edges, and duplicate landmark pins', () => {
    const broken: StationGraph = {
      ...districtCourtGraph,
      edges: [
        ...districtCourtGraph.edges,
        {
          from: 'gate-g-main',
          to: 'g-spine-east',
          mode: 'walk',
          cost: 1,
          bidirectional: true,
          accessible: true,
        },
        districtCourtGraph.edges[0],
      ],
      landmarks: districtCourtGraph.landmarks.map((l) =>
        l.id === 'gate-b2-main' ? { ...l, pin: [260, 200] as [number, number] } : l,
      ),
    };

    const issues = validateStationGraph(broken);
    const codes = issues.map((i) => i.code);
    expect(codes).toContain('ZONE_BOUNDARY_VIOLATION');
    expect(codes).toContain('FARE_GATE_BYPASS');
    expect(codes).toContain('DUPLICATE_EDGE');
    expect(codes).toContain('DUPLICATE_LANDMARK_PIN');
  });
});
