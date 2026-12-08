import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { districtCourtGraph } from '../src/index';

describe('District Court SVG & Graph Geometry Cross-Check', () => {
  it('matches SVG viewBox dimensions for every floor in districtCourtGraph', () => {
    for (const floor of districtCourtGraph.floors) {
      const svgPath = path.resolve(
        __dirname,
        `../../client/public/maps/district-court-${floor.level.toLowerCase()}.svg`,
      );
      expect(fs.existsSync(svgPath)).toBe(true);
      const svg = fs.readFileSync(svgPath, 'utf8');
      const match = svg.match(/viewBox="\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)\s*"/);
      expect(match).not.toBeNull();
      if (match) {
        expect([Number(match[1]), Number(match[2])]).toEqual(floor.viewBox);
      }
    }
  });
});
