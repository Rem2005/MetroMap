import { afterEach, describe, expect, it } from 'vitest';
import {
  computeGraphRoute,
  districtCourtGraph,
  getGraphFloorTransition,
  getStationGraph,
  hasStation,
  listStations,
  registerStationGraph,
  svgToWorld3D,
  svgToWorldXZ,
  UnknownStationError,
  unregisterStationGraph,
  validateStationGraph,
  type StationGraph,
} from '../src/index';

function buildSyntheticStation(): StationGraph {
  return {
    schemaVersion: 2,
    station: {
      id: 'synthetic-hub',
      lines: ['aqua'],
      defaultEntryLandmarkId: 'sh-entry',
      label: { en: 'Synthetic Hub', mr: 'सिंथेटिक हब', hi: 'सिंथेटिक हब' },
    },
    floors: [
      {
        level: 'S1',
        rank: 1,
        viewBox: [1000, 500],
        svgAsset: '/maps/synthetic-hub-s1.svg',
        worldBounds: { widthMeters: 20, depthMeters: 10, elevationMeters: 0 },
        plainName: { en: 'the street hall', mr: 'रस्ता मजला', hi: 'सड़क तल' },
      },
      {
        level: 'P1',
        rank: 2,
        viewBox: [1000, 500],
        svgAsset: '/maps/synthetic-hub-p1.svg',
        worldBounds: { widthMeters: 20, depthMeters: 10, elevationMeters: 5 },
        plainName: { en: 'the upper platform', mr: 'वरचा प्लॅटफॉर्म', hi: 'ऊपरी प्लेटफ़ॉर्म' },
      },
    ],
    destinations: [
      {
        id: 'sh-eastbound',
        station: 'synthetic-hub',
        goalNodeIds: ['sh-platform-east'],
        expectedZone: 'paid',
        label: { en: 'Eastbound Line', mr: 'पूर्व मार्ग', hi: 'पूर्व दिशा' },
        arrivalInstruction: {
          en: 'Board the eastbound train on your right.',
          mr: 'उजवीकडील पूर्व दिशेची ट्रेन पकडा.',
          hi: 'दाईं ओर पूर्व दिशा की ट्रेन लें।',
        },
        routeIdPrefix: 'sh-east',
        warning: null,
        feederTip: null,
      },
    ],
    landmarks: [
      {
        id: 'sh-entry',
        nodeId: 'sh-entry',
        station: 'synthetic-hub',
        level: 'S1',
        category: 'gate',
        line: 'neutral',
        zone: 'unpaid',
        pin: [100, 250],
        label: { en: 'South Entrance', mr: 'दक्षिण प्रवेश', hi: 'दक्षिण प्रवेश' },
        plainLanguageLocation: {
          en: 'You are at the south entrance.',
          mr: 'तुम्ही दक्षिण प्रवेशद्वारावर आहात.',
          hi: 'आप दक्षिण प्रवेश पर हैं।',
        },
      },
      {
        id: 'sh-lift-s1',
        nodeId: 'sh-lift-s1',
        station: 'synthetic-hub',
        level: 'S1',
        category: 'lift',
        line: 'neutral',
        zone: 'paid',
        pin: [500, 250],
        label: { en: 'Hub Lift', mr: 'हब लिफ्ट', hi: 'हब लिफ़्ट' },
        plainLanguageLocation: {
          en: 'You are at the hub lift.',
          mr: 'तुम्ही हब लिफ्टजवळ आहात.',
          hi: 'आप हब लिफ़्ट के पास हैं।',
        },
      },
      {
        id: 'sh-platform-east',
        nodeId: 'sh-platform-east',
        station: 'synthetic-hub',
        level: 'P1',
        category: 'station',
        line: 'aqua',
        zone: 'paid',
        pin: [800, 250],
        label: { en: 'Eastbound Platform', mr: 'पूर्व प्लॅटफॉर्म', hi: 'पूर्व प्लेटफ़ॉर्म' },
        plainLanguageLocation: {
          en: 'You are on the eastbound platform.',
          mr: 'तुम्ही पूर्व प्लॅटफॉर्मवर आहात.',
          hi: 'आप पूर्व प्लेटफ़ॉर्म पर हैं।',
        },
      },
    ],
    nodes: [
      {
        id: 'sh-entry',
        station: 'synthetic-hub',
        level: 'S1',
        x: 100,
        y: 250,
        kind: 'landmark',
        zone: 'unpaid',
        label: { en: 'South Entrance', mr: 'दक्षिण प्रवेश', hi: 'दक्षिण प्रवेश' },
      },
      {
        id: 'sh-gate',
        station: 'synthetic-hub',
        level: 'S1',
        x: 300,
        y: 250,
        kind: 'corridor',
        zone: 'paid',
      },
      {
        id: 'sh-lift-s1',
        station: 'synthetic-hub',
        level: 'S1',
        x: 500,
        y: 250,
        kind: 'landmark',
        zone: 'paid',
        label: { en: 'Hub Lift', mr: 'हब लिफ्ट', hi: 'हब लिफ़्ट' },
      },
      {
        id: 'sh-lift-p1',
        station: 'synthetic-hub',
        level: 'P1',
        x: 500,
        y: 250,
        kind: 'corridor',
        zone: 'paid',
      },
      {
        id: 'sh-platform-east',
        station: 'synthetic-hub',
        level: 'P1',
        x: 800,
        y: 250,
        kind: 'landmark',
        zone: 'paid',
        label: { en: 'Eastbound Platform', mr: 'पूर्व प्लॅटफॉर्म', hi: 'पूर्व प्लेटफ़ॉर्म' },
      },
    ],
    edges: [
      {
        from: 'sh-entry',
        to: 'sh-gate',
        mode: 'fare-gate',
        cost: 2,
        bidirectional: true,
        accessible: true,
      },
      {
        from: 'sh-gate',
        to: 'sh-lift-s1',
        mode: 'walk',
        cost: 3,
        bidirectional: true,
        accessible: true,
      },
      {
        from: 'sh-lift-s1',
        to: 'sh-lift-p1',
        mode: 'lift',
        cost: 20,
        bidirectional: true,
        accessible: true,
      },
      {
        from: 'sh-lift-p1',
        to: 'sh-platform-east',
        mode: 'walk',
        cost: 4,
        bidirectional: true,
        accessible: true,
      },
    ],
  };
}

describe('Multi-station registry and unified coordinates', () => {
  afterEach(() => {
    unregisterStationGraph('synthetic-hub');
  });

  it('throws UnknownStationError instead of silently falling back to District Court', () => {
    expect(hasStation('district-court')).toBe(true);
    expect(hasStation('non-existent-station')).toBe(false);
    expect(() => getStationGraph('non-existent-station')).toThrow(UnknownStationError);
  });

  it('registers, validates, lists, and routes a synthetic second station', () => {
    const synthetic = buildSyntheticStation();
    expect(validateStationGraph(synthetic)).toEqual([]);

    registerStationGraph(synthetic);
    expect(listStations().map((s) => s.id)).toContain('synthetic-hub');

    const loaded = getStationGraph('synthetic-hub');
    const route = computeGraphRoute(loaded, 'sh-entry', 'sh-eastbound', true, 'en');
    expect(route.crossedFareGate).toBe(true);
    expect(route.mapSteps.map((s) => s.level)).toEqual(['S1', 'P1']);
    expect(route.route.detectedStation).toBe('synthetic-hub');
  });

  it('derives 3D world coordinates and floor transitions from FloorSpec and StationGraph', () => {
    const floorG = districtCourtGraph.floors.find((f) => f.level === 'G')!;
    const centerXZ = svgToWorldXZ(floorG.viewBox[0] / 2, floorG.viewBox[1] / 2, floorG);
    expect(centerXZ.x).toBeCloseTo(0, 6);
    expect(centerXZ.z).toBeCloseTo(0, 6);

    const floorL2 = districtCourtGraph.floors.find((f) => f.level === 'L2')!;
    const liftPoint3D = svgToWorld3D(660, 20, floorL2, 0.45);
    expect(liftPoint3D.y).toBeCloseTo(8.45, 6);

    const liftTransition = getGraphFloorTransition(districtCourtGraph, 'G', 'L1', true);
    expect(liftTransition).not.toBeNull();
    expect(liftTransition!.mode).toBe('lift');
    expect(liftTransition!.from.y).toBeCloseTo(0.45, 6);
    expect(liftTransition!.to.y).toBeCloseTo(4.45, 6);

    const escTransition = getGraphFloorTransition(districtCourtGraph, 'G', 'L1', false);
    expect(escTransition?.mode).toBe('escalator');
  });
});
