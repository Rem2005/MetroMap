import type { Language } from '../utils/offline';

export type StationId = 'district-court';

export type FeatureCategory =
  'platform' | 'train' | 'stairs' | 'escalator' | 'lift' | 'ticket' | 'gate' | 'door' | 'entry';

export type FilterGroup = 'all' | 'platform' | 'stairs' | 'lift' | 'ticket' | 'door';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Point2D {
  x: number;
  z: number;
}

export interface BoxPart {
  type: 'box';
  center: Vec3;
  size: Vec3;
  color: string;
  opacity?: number;
  stroke?: string;
  angleY?: number;
  role?: 'wall' | 'prop' | 'glass' | 'accent';
}

export interface StairsPart {
  type: 'stairs';
  start: Vec3;
  end: Vec3;
  width: number;
  steps: number;
  color: string;
  railColor?: string;
  isEscalator?: boolean;
}

export interface TrainPart {
  type: 'train';
  center: Vec3;
  length: number;
  width: number;
  height: number;
  lineColor: string;
  direction: 1 | -1;
}

export interface DoorPart {
  type: 'door';
  center: Vec3;
  width: number;
  height: number;
  depth: number;
  axis: 'x' | 'z';
  angleY?: number;
  frameColor: string;
  glassColor: string;
}

export type GeometryPart = BoxPart | StairsPart | TrainPart | DoorPart;

export interface StationFeature3D {
  id: string;
  station: StationId;
  level: string;
  category: FeatureCategory;
  filterGroup: Exclude<FilterGroup, 'all'>;
  labelPoint: Vec3;
  name: Record<Language, string>;
  description: Record<Language, string>;
  badge?: string;
  accentColor: string;
  landmarkId?: string;
  connectsToLevel?: string;
  parts: GeometryPart[];
}

export interface FloorDef3D {
  level: string;
  index: number;
  y: number;
  title: Record<Language, string>;
  subtitle: Record<Language, string>;
  accent: string;
  slabColor: string;
  rimColor: string;
  width: number;
  depth: number;
  offsetX?: number;
  offsetZ?: number;
  footprint?: Point2D[];
}

export interface StationScene3D {
  station: StationId;
  floors: FloorDef3D[];
  features: StationFeature3D[];
}

export const FLOOR_WORLD_WIDTH = 20;
export const FLOOR_WORLD_DEPTH = 12.6;

const SVG_VIEWBOX_BY_LEVEL: Record<string, { w: number; h: number }> = {
  L2: { w: 1218, h: 329 },
  L1: { w: 1303, h: 334 },
  G: { w: 1241, h: 795 },
  B1: { w: 1355, h: 685 },
  B2: { w: 1291, h: 414 },
};

/**
 * Maps V2 2D SVG map coordinates per floor viewBox into 3D floor coordinates
 * matching the 20 x 12.6 floor slab texture 1:1.
 */
export function svgToWorldXZ(sx: number, sy: number, level = 'G'): Point2D {
  const vb = SVG_VIEWBOX_BY_LEVEL[level] ?? { w: 1241, h: 795 };
  const nx = sx / vb.w - 0.5;
  const nz = sy / vb.h - 0.5;
  return {
    x: nx * FLOOR_WORLD_WIDTH,
    z: nz * FLOOR_WORLD_DEPTH,
  };
}

function makeGateRow(
  cx: number,
  y: number,
  cz: number,
  count: number,
  spacing: number,
  axis: 'x' | 'z',
  bodyColor: string,
  paddleColor: string,
): BoxPart[] {
  const parts: BoxPart[] = [];
  const half = ((count - 1) * spacing) / 2;
  for (let i = 0; i < count; i++) {
    const offset = -half + i * spacing;
    const x = axis === 'x' ? cx + offset : cx;
    const z = axis === 'z' ? cz + offset : cz;
    parts.push({
      type: 'box',
      center: { x, y: y + 0.44, z },
      size: axis === 'z' ? { x: 0.72, y: 0.88, z: 0.16 } : { x: 0.16, y: 0.88, z: 0.72 },
      color: bodyColor,
    });
    if (i < count - 1) {
      const px = axis === 'x' ? x + spacing / 2 : cx;
      const pz = axis === 'z' ? z + spacing / 2 : cz;
      parts.push({
        type: 'box',
        center: { x: px, y: y + 0.46, z: pz },
        size:
          axis === 'z'
            ? { x: 0.08, y: 0.62, z: spacing * 0.65 }
            : { x: spacing * 0.65, y: 0.62, z: 0.08 },
        color: paddleColor,
        opacity: 0.78,
        role: 'glass',
      });
    }
  }
  return parts;
}

// Exact V2 floor stack matching V2 SVGs:
// B2 (Purple Island Platform) < B1 (Lower Concourse) < G (Street) < L1 (Upper Concourse) < L2 (Aqua Platforms)
const DC_FLOORS: FloorDef3D[] = [
  {
    level: 'B2',
    index: 0,
    y: -8.0,
    title: {
      en: 'B2 — Purple Line Island Platform',
      mr: 'B2 — पर्पल लाइन आयलंड प्लॅटफॉर्म',
      hi: 'B2 — पर्पल लाइन आइलैंड प्लेटफ़ॉर्म',
    },
    subtitle: {
      en: '2 floors below street • Swargate & PCMC',
      mr: 'रस्त्यापेक्षा २ मजले खाली • स्वारगेट व पीसीएमसी',
      hi: 'सड़क से 2 मंज़िल नीचे • स्वारगेट व पीसीएमसी',
    },
    accent: '#7E3D8D',
    slabColor: '#FFFFFF',
    rimColor: '#7E3D8D',
    width: FLOOR_WORLD_WIDTH,
    depth: FLOOR_WORLD_DEPTH,
  },
  {
    level: 'B1',
    index: 1,
    y: -4.0,
    title: {
      en: 'B1 — Lower Transfer Concourse',
      mr: 'B1 — खालचा ट्रान्सफर कॉरिडोर',
      hi: 'B1 — निचला ट्रांसफ़र कॉन्कोर्स',
    },
    subtitle: {
      en: '1 floor below street • Escalators & Exit',
      mr: 'रस्त्यापेक्षा १ मजला खाली • एस्कॅलेटर व निर्गमन',
      hi: 'सड़क से 1 मंज़िल नीचे • एस्केलेटर व निकास',
    },
    accent: '#B44591',
    slabColor: '#FFFFFF',
    rimColor: '#B44591',
    width: FLOOR_WORLD_WIDTH,
    depth: FLOOR_WORLD_DEPTH,
  },
  {
    level: 'G',
    index: 2,
    y: 0,
    title: {
      en: 'G — Street Concourse & Gates',
      mr: 'G — रस्ता प्रवेश व तिकीट हॉल',
      hi: 'G — सड़क तल प्रवेश व टिकट हॉल',
    },
    subtitle: {
      en: 'Street level • Entry/Exit Gates & Enquiry',
      mr: 'रस्ता पातळी • प्रवेश/निर्गमन द्वार',
      hi: 'सड़क स्तर • प्रवेश/निकास द्वार',
    },
    accent: '#475569',
    slabColor: '#FFFFFF',
    rimColor: '#94A3B8',
    width: FLOOR_WORLD_WIDTH,
    depth: FLOOR_WORLD_DEPTH,
  },
  {
    level: 'L1',
    index: 3,
    y: 4.0,
    title: {
      en: 'L1 — Upper Interchange Concourse',
      mr: 'L1 — वरचा इंटरचेंज कॉरिडोर',
      hi: 'L1 — ऊपरी इंटरचेंज कॉन्कोर्स',
    },
    subtitle: {
      en: '1 floor above street • Aqua escalators & gates',
      mr: 'रस्त्यापेक्षा १ मजला वर • अक्वा एस्कॅलेटर व गेट',
      hi: 'सड़क से 1 मंज़िल ऊपर • अक्वा एस्केलेटर व गेट',
    },
    accent: '#64BBE8',
    slabColor: '#FFFFFF',
    rimColor: '#64BBE8',
    width: FLOOR_WORLD_WIDTH,
    depth: FLOOR_WORLD_DEPTH,
  },
  {
    level: 'L2',
    index: 4,
    y: 8.0,
    title: {
      en: 'L2 — Elevated Aqua Platforms',
      mr: 'L2 — एलिव्हेटेड अक्वा प्लॅटफॉर्म',
      hi: 'L2 — एलिवेटेड अक्वा प्लेटफ़ॉर्म',
    },
    subtitle: {
      en: 'PF 1 Ramwadi (Top) • PF 2 Vanaz (Bottom)',
      mr: 'PF 1 रामवाडी • PF 2 वनाझ',
      hi: 'PF 1 रामवाड़ी • PF 2 वनाज़',
    },
    accent: '#64BBE8',
    slabColor: '#FFFFFF',
    rimColor: '#64BBE8',
    width: FLOOR_WORLD_WIDTH,
    depth: FLOOR_WORLD_DEPTH,
  },
];

// Every 3D feature is placed at its EXACT V2 2D SVG coordinate (via dump of V2 stations.json & SVGs)
const DC_FEATURES: StationFeature3D[] = [
  // =========================================================================
  // LEVEL L2 — ELEVATED AQUA PLATFORMS (district-court-l2.svg: 1218x329)
  // =========================================================================
  {
    id: 'dc-l2-pf1-ramwadi',
    station: 'district-court',
    level: 'L2',
    category: 'platform',
    filterGroup: 'platform',
    labelPoint: { x: -1.8, y: 9.2, z: -3.2 },
    name: { en: 'Platform 1 — Ramwadi', mr: 'प्लॅटफॉर्म १ — रामवाडी', hi: 'प्लेटफ़ॉर्म 1 — रामवाड़ी' },
    description: {
      en: 'North elevated side platform for Aqua Line trains towards Ramwadi.',
      mr: 'रामवाडीकडे जाणाऱ्या अक्वा लाइन ट्रेनसाठी उत्तर प्लॅटफॉर्म १.',
      hi: 'रामवाड़ी की ओर जाने वाली अक्वा लाइन ट्रेन के लिए उत्तरी प्लेटफ़ॉर्म 1।',
    },
    badge: 'PF 1 Ramwadi',
    accentColor: '#64BBE8',
    landmarkId: 'platform-l2-ramwadi',
    parts: [
      {
        type: 'box',
        center: { x: 0.4, y: 8.22, z: -3.6 },
        size: { x: 18.2, y: 0.42, z: 3.4 },
        color: '#E0F2FE',
        opacity: 0.86,
        stroke: '#64BBE8',
      },
      {
        type: 'box',
        center: { x: 0.4, y: 8.46, z: -1.95 },
        size: { x: 18.2, y: 0.06, z: 0.22 },
        color: '#EF7C16',
      },
    ],
  },
  {
    id: 'dc-l2-pf2-vanaz',
    station: 'district-court',
    level: 'L2',
    category: 'platform',
    filterGroup: 'platform',
    labelPoint: { x: -1.8, y: 9.2, z: 2.5 },
    name: { en: 'Platform 2 — Vanaz', mr: 'प्लॅटफॉर्म २ — वनाझ', hi: 'प्लेटफ़ॉर्म 2 — वनाज़' },
    description: {
      en: 'South elevated side platform for Aqua Line trains towards Vanaz.',
      mr: 'वनाझकडे जाणाऱ्या अक्वा लाइन ट्रेनसाठी दक्षिण प्लॅटफॉर्म २.',
      hi: 'वनाज़ की ओर जाने वाली अक्वा लाइन ट्रेन के लिए दक्षिणी प्लेटफ़ॉर्म 2।',
    },
    badge: 'PF 2 Vanaz',
    accentColor: '#64BBE8',
    landmarkId: 'platform-l2-vanaz',
    parts: [
      {
        type: 'box',
        center: { x: 0.4, y: 8.22, z: 3.6 },
        size: { x: 18.2, y: 0.42, z: 3.4 },
        color: '#E0F2FE',
        opacity: 0.86,
        stroke: '#64BBE8',
      },
      {
        type: 'box',
        center: { x: 0.4, y: 8.46, z: 1.95 },
        size: { x: 18.2, y: 0.06, z: 0.22 },
        color: '#EF7C16',
      },
    ],
  },
  {
    id: 'dc-l2-center-tracks',
    station: 'district-court',
    level: 'L2',
    category: 'train',
    filterGroup: 'platform',
    labelPoint: { x: 2.5, y: 9.6, z: 0 },
    name: {
      en: 'Center Aqua Line Tracks & Trains',
      mr: 'मध्यभागी अक्वा लाइन रूळ आणि ट्रेन',
      hi: 'मध्य अक्वा लाइन ट्रैक व ट्रेन',
    },
    description: {
      en: 'Dual elevated Aqua Line tracks running through the center between Ramwadi (top) and Vanaz (bottom) platforms.',
      mr: 'रामवाडी आणि वनाझ प्लॅटफॉर्मच्या मध्यभागी जाणारे दुहेरी अक्वा लाइन रूळ.',
      hi: 'रामवाड़ी और वनाज़ प्लेटफ़ॉर्म के बीच से गुज़रने वाले दोहरे अक्वा लाइन ट्रैक।',
    },
    accentColor: '#64BBE8',
    parts: [
      {
        type: 'box',
        center: { x: 0, y: 8.05, z: -0.75 },
        size: { x: 19.6, y: 0.08, z: 1.1 },
        color: '#64748B',
      },
      {
        type: 'box',
        center: { x: 0, y: 8.05, z: 0.75 },
        size: { x: 19.6, y: 0.08, z: 1.1 },
        color: '#64748B',
      },
      {
        type: 'train',
        center: { x: 2.2, y: 8.68, z: -0.75 },
        length: 7.4,
        width: 1.05,
        height: 1.15,
        lineColor: '#64BBE8',
        direction: 1,
      },
      {
        type: 'train',
        center: { x: -2.2, y: 8.68, z: 0.75 },
        length: 7.4,
        width: 1.05,
        height: 1.15,
        lineColor: '#64BBE8',
        direction: -1,
      },
    ],
  },
  {
    id: 'dc-l2-lifts',
    station: 'district-court',
    level: 'L2',
    category: 'lift',
    filterGroup: 'lift',
    labelPoint: { x: 0.84, y: 10.2, z: -5.53 },
    name: {
      en: 'Platform Lifts (Top & Bottom)',
      mr: 'प्लॅटफॉर्म लिफ्ट (वर व खाली)',
      hi: 'प्लेटफ़ॉर्म लिफ़्ट (ऊपर व नीचे)',
    },
    description: {
      en: 'Top lift at [660, 20] and bottom lift at [660, 310] connecting L2 Aqua platforms down to L1 Concourse.',
      mr: 'L2 अक्वा प्लॅटफॉर्मला L1 कॉरिडोरशी जोडणाऱ्या वरच्या व खालच्या लिफ्ट.',
      hi: 'L2 अक्वा प्लेटफ़ॉर्म को L1 कॉन्कोर्स से जोड़ने वाली ऊपरी व निचली लिफ़्ट।',
    },
    badge: 'LIFTS',
    accentColor: '#1A803E',
    landmarkId: 'lift-l2-top',
    connectsToLevel: 'L1',
    parts: [
      {
        type: 'box',
        center: { x: 0.84, y: 9.2, z: -5.53 },
        size: { x: 1.5, y: 2.3, z: 1.2 },
        color: '#64BBE8',
        opacity: 0.36,
        stroke: '#64BBE8',
        role: 'glass',
      },
      {
        type: 'door',
        center: { x: 0.84, y: 8.9, z: -4.9 },
        width: 1.1,
        height: 1.4,
        depth: 0.14,
        axis: 'x',
        frameColor: '#1A803E',
        glassColor: '#64BBE8',
      },
      {
        type: 'box',
        center: { x: 0.84, y: 9.2, z: 5.57 },
        size: { x: 1.5, y: 2.3, z: 1.2 },
        color: '#64BBE8',
        opacity: 0.36,
        stroke: '#64BBE8',
        role: 'glass',
      },
      {
        type: 'door',
        center: { x: 0.84, y: 8.9, z: 4.94 },
        width: 1.1,
        height: 1.4,
        depth: 0.14,
        axis: 'x',
        frameColor: '#1A803E',
        glassColor: '#64BBE8',
      },
    ],
  },
  {
    id: 'dc-l2-escalators',
    station: 'district-court',
    level: 'L2',
    category: 'escalator',
    filterGroup: 'stairs',
    labelPoint: { x: -5.4, y: 9.2, z: -4.0 },
    name: {
      en: 'L2 Escalators & Stairs to L1',
      mr: 'L2 एस्कॅलेटर व पायऱ्या',
      hi: 'L2 एस्केलेटर व सीढ़ियाँ',
    },
    description: {
      en: 'West escalator/stair bays at [280, 60] & [280, 270] and east concourse stairs descending to L1.',
      mr: 'L1 मजल्याकडे खाली जाणाऱ्या एस्कॅलेटर आणि पायऱ्या.',
      hi: 'L1 तल की ओर नीचे जाने वाले एस्केलेटर और सीढ़ियाँ।',
    },
    badge: 'L2 ↔ L1',
    accentColor: '#64BBE8',
    landmarkId: 'escalator-l2-top',
    connectsToLevel: 'L1',
    parts: [
      {
        type: 'stairs',
        start: { x: -6.8, y: 4.1, z: -4.4 },
        end: { x: -4.4, y: 8.45, z: -4.4 },
        width: 0.95,
        steps: 8,
        color: '#64BBE8',
        railColor: '#64BBE8',
        isEscalator: true,
      },
      {
        type: 'stairs',
        start: { x: -6.8, y: 4.1, z: -5.4 },
        end: { x: -4.4, y: 8.45, z: -5.4 },
        width: 0.95,
        steps: 8,
        color: '#94A3B8',
        railColor: '#475569',
      },
      {
        type: 'stairs',
        start: { x: -6.8, y: 4.1, z: 4.04 },
        end: { x: -4.4, y: 8.45, z: 4.04 },
        width: 0.95,
        steps: 8,
        color: '#64BBE8',
        railColor: '#64BBE8',
        isEscalator: true,
      },
      {
        type: 'stairs',
        start: { x: -6.8, y: 4.1, z: 5.04 },
        end: { x: -4.4, y: 8.45, z: 5.04 },
        width: 0.95,
        steps: 8,
        color: '#94A3B8',
        railColor: '#475569',
      },
      {
        type: 'stairs',
        start: { x: 4.2, y: 4.1, z: -4.4 },
        end: { x: 6.5, y: 8.45, z: -4.4 },
        width: 1.0,
        steps: 8,
        color: '#94A3B8',
        railColor: '#475569',
      },
      {
        type: 'stairs',
        start: { x: 4.2, y: 4.1, z: 4.4 },
        end: { x: 6.5, y: 8.45, z: 4.4 },
        width: 1.0,
        steps: 8,
        color: '#94A3B8',
        railColor: '#475569',
      },
    ],
  },

  // =========================================================================
  // LEVEL L1 — UPPER INTERCHANGE CONCOURSE (district-court-l1.svg: 1303x334)
  // =========================================================================
  {
    id: 'dc-l1-gate',
    station: 'district-court',
    level: 'L1',
    category: 'entry',
    filterGroup: 'door',
    labelPoint: { x: -9.6, y: 5.5, z: 3.51 },
    name: {
      en: 'L1 Entry / Exit Gate (West)',
      mr: 'L1 प्रवेश / निर्गमन गेट',
      hi: 'L1 प्रवेश / निकास गेट',
    },
    description: {
      en: 'West connector doorway at [5, 260] on Level L1.',
      mr: 'L1 मजल्यावरील पश्चिम बाजूचे प्रवेश / निर्गमन गेट.',
      hi: 'L1 तल पर पश्चिमी छोर का प्रवेश / निकास गेट।',
    },
    badge: 'GATE',
    accentColor: '#1A803E',
    landmarkId: 'gate-l1',
    parts: [
      {
        type: 'door',
        center: { x: -9.8, y: 4.85, z: 3.51 },
        width: 0.3,
        height: 1.65,
        depth: 2.4,
        axis: 'z',
        frameColor: '#1A803E',
        glassColor: '#1A803E',
      },
    ],
  },
  {
    id: 'dc-l1-fare-gates',
    station: 'district-court',
    level: 'L1',
    category: 'gate',
    filterGroup: 'ticket',
    labelPoint: { x: 8.88, y: 5.4, z: -0.26 },
    name: { en: 'L1 Fare Gates (East)', mr: 'L1 टर्नस्टाइल (पूर्व)', hi: 'L1 टर्नस्टाइल (पूर्व)' },
    description: {
      en: 'East fare gate rows at [1230, 160] on Level L1.',
      mr: 'L1 मजल्याच्या पूर्व बाजूची तिकीट गेट रांग.',
      hi: 'L1 तल के पूर्वी छोर की टिकट गेट कतार।',
    },
    badge: 'GATES',
    accentColor: '#B44591',
    landmarkId: 'ticket-l1',
    parts: [
      ...makeGateRow(8.88, 4.0, -2.0, 4, 0.34, 'z', '#B44591', '#B44591'),
      ...makeGateRow(8.88, 4.0, -0.26, 4, 0.34, 'z', '#B44591', '#B44591'),
      ...makeGateRow(8.88, 4.0, 1.6, 4, 0.34, 'z', '#B44591', '#B44591'),
      ...makeGateRow(-7.2, 4.0, 0, 5, 0.5, 'z', '#475569', '#64BBE8'),
    ],
  },
  {
    id: 'dc-l1-lifts',
    station: 'district-court',
    level: 'L1',
    category: 'lift',
    filterGroup: 'lift',
    labelPoint: { x: 3.58, y: 5.8, z: -0.26 },
    name: { en: 'L1 Lifts (Upper & Lower)', mr: 'L1 लिफ्ट (वर व खाली)', hi: 'L1 लिफ़्ट (ऊपर व नीचे)' },
    description: {
      en: 'L1 lifts at [885, 160] and [885, 270] connecting L1 to Street (G) and Aqua Platforms (L2).',
      mr: 'G (रस्ता) आणि L2 (अक्वा प्लॅटफॉर्म) शी जोडणाऱ्या L1 लिफ्ट.',
      hi: 'G (सड़क) और L2 (अक्वा प्लेटफ़ॉर्म) से जोड़ने वाली L1 लिफ़्ट।',
    },
    badge: 'LIFTS',
    accentColor: '#1A803E',
    landmarkId: 'lift-l1',
    connectsToLevel: 'G',
    parts: [
      {
        type: 'box',
        center: { x: 3.58, y: 5.5, z: -0.26 },
        size: { x: 1.4, y: 3.0, z: 1.2 },
        color: '#64BBE8',
        opacity: 0.36,
        stroke: '#64BBE8',
        role: 'glass',
      },
      {
        type: 'door',
        center: { x: 2.86, y: 4.85, z: -0.26 },
        width: 0.14,
        height: 1.5,
        depth: 1.0,
        axis: 'z',
        frameColor: '#1A803E',
        glassColor: '#64BBE8',
      },
      {
        type: 'box',
        center: { x: 3.58, y: 5.5, z: 3.89 },
        size: { x: 1.4, y: 3.0, z: 1.2 },
        color: '#64BBE8',
        opacity: 0.36,
        stroke: '#64BBE8',
        role: 'glass',
      },
      {
        type: 'door',
        center: { x: 2.86, y: 4.85, z: 3.89 },
        width: 0.14,
        height: 1.5,
        depth: 1.0,
        axis: 'z',
        frameColor: '#1A803E',
        glassColor: '#64BBE8',
      },
    ],
  },
  {
    id: 'dc-l1-escalators',
    station: 'district-court',
    level: 'L1',
    category: 'escalator',
    filterGroup: 'stairs',
    labelPoint: { x: 0.74, y: 5.5, z: -4.41 },
    name: { en: 'L1 Escalators (Left, Mid, Right)', mr: 'L1 एस्कॅलेटर', hi: 'L1 एस्केलेटर' },
    description: {
      en: 'Escalators at [280, 50], [700, 50] (to Aqua/Street), and [1080, 50] (to Aqua Platforms L2).',
      mr: 'रस्त्यावरून (G) व अक्वा प्लॅटफॉर्मकडे (L2) जाणारे L1 एस्कॅलेटर.',
      hi: 'सड़क स्तर (G) और अक्वा प्लेटफ़ॉर्म (L2) के बीच L1 एस्केलेटर।',
    },
    badge: 'L1 ↔ G/L2',
    accentColor: '#64BBE8',
    landmarkId: 'escalator-l1-mid',
    connectsToLevel: 'G',
    parts: [
      {
        type: 'stairs',
        start: { x: -5.7, y: 0.1, z: -4.41 },
        end: { x: -4.2, y: 4.0, z: -4.41 },
        width: 1.0,
        steps: 8,
        color: '#94A3B8',
        railColor: '#475569',
      },
      {
        type: 'stairs',
        start: { x: 3.22, y: 0.1, z: -0.91 },
        end: { x: 0.74, y: 4.0, z: -4.41 },
        width: 1.1,
        steps: 9,
        color: '#64BBE8',
        railColor: '#64BBE8',
        isEscalator: true,
      },
      {
        type: 'stairs',
        start: { x: 6.58, y: 4.05, z: -4.41 },
        end: { x: 8.6, y: 6.6, z: -4.41 },
        width: 1.1,
        steps: 7,
        color: '#B44591',
        railColor: '#B44591',
        isEscalator: true,
      },
    ],
  },

  // =========================================================================
  // LEVEL G — STREET CONCOURSE (district-court-g.svg: 1241x795)
  // =========================================================================
  {
    id: 'dc-g-entry-gates',
    station: 'district-court',
    level: 'G',
    category: 'entry',
    filterGroup: 'door',
    labelPoint: { x: 7.81, y: 1.9, z: -2.58 },
    name: {
      en: 'Street Entry / Exit Gates',
      mr: 'रस्ता प्रवेश / निर्गमन द्वार',
      hi: 'सड़क प्रवेश / निकास द्वार',
    },
    description: {
      en: 'Main Entry/Exit Gate [1105, 235], Side Entry Gate [30, 566], and Street Exit Gate [1140, 735].',
      mr: 'मुख्य प्रवेशद्वार, बाजूचे प्रवेशद्वार आणि रस्त्यावरील निर्गमन द्वार.',
      hi: 'मुख्य प्रवेश/निकास द्वार, साइड प्रवेश द्वार और सड़क निकासी गेट।',
    },
    badge: 'ENTRY/EXIT',
    accentColor: '#1A803E',
    landmarkId: 'gate-g-main',
    parts: [
      {
        type: 'door',
        center: { x: 7.81, y: 0.9, z: -2.58 },
        width: 2.8,
        height: 1.65,
        depth: 0.28,
        axis: 'x',
        frameColor: '#1A803E',
        glassColor: '#1A803E',
      },
      {
        type: 'door',
        center: { x: -9.52, y: 0.9, z: 2.67 },
        width: 0.28,
        height: 1.65,
        depth: 2.6,
        axis: 'z',
        frameColor: '#1A803E',
        glassColor: '#1A803E',
      },
      {
        type: 'door',
        center: { x: 8.37, y: 0.9, z: 5.35 },
        width: 2.4,
        height: 1.65,
        depth: 0.28,
        axis: 'x',
        frameColor: '#1A803E',
        glassColor: '#1A803E',
      },
    ],
  },
  {
    id: 'dc-g-ticket-enquiry',
    station: 'district-court',
    level: 'G',
    category: 'ticket',
    filterGroup: 'ticket',
    labelPoint: { x: -2.05, y: 2.0, z: 1.31 },
    name: {
      en: 'Ticket / Enquiry Desk & Fare Gates',
      mr: 'तिकीट / चौकशी कक्ष व टर्नस्टाइल',
      hi: 'टिकट / सूचना कक्ष व टर्नस्टाइल',
    },
    description: {
      en: 'Ticket & Enquiry desk at [493, 480] and AFC Fare Gates at [500, 720].',
      mr: 'तिकीट व चौकशी कक्ष आणि तिकीट गेट रांग.',
      hi: 'टिकट व सूचना कक्ष और AFC टर्नस्टाइल गेट।',
    },
    badge: 'TICKETS',
    accentColor: '#7E3D8D',
    landmarkId: 'ticket-g-enquiry',
    parts: [
      {
        type: 'box',
        center: { x: -2.05, y: 0.55, z: 1.31 },
        size: { x: 1.5, y: 1.1, z: 1.3 },
        color: '#EDE9FE',
        stroke: '#7E3D8D',
      },
      {
        type: 'box',
        center: { x: -2.05, y: 1.25, z: 1.31 },
        size: { x: 1.7, y: 0.2, z: 1.5 },
        color: '#7E3D8D',
      },
      ...makeGateRow(-6.2, 0, 1.31, 5, 0.48, 'z', '#475569', '#64BBE8'),
    ],
  },
  {
    id: 'dc-g-fare-gates',
    station: 'district-court',
    level: 'G',
    category: 'gate',
    filterGroup: 'ticket',
    labelPoint: { x: -1.94, y: 1.5, z: 5.11 },
    name: { en: 'South Fare Gates', mr: 'दक्षिण तिकीट गेट', hi: 'दक्षिणी टर्नस्टाइल गेट' },
    description: {
      en: 'South fare gate array at [500, 720] on Street Level G.',
      mr: 'G मजल्यावरील दक्षिण तिकीट गेट रांग.',
      hi: 'G तल पर दक्षिणी टर्नस्टाइल गेट कतार।',
    },
    badge: 'FARE GATES',
    accentColor: '#B44591',
    landmarkId: 'ticket-g-fare',
    parts: [
      ...makeGateRow(-3.6, 0, 5.11, 5, 0.34, 'x', '#B44591', '#B44591'),
      ...makeGateRow(-1.94, 0, 5.11, 5, 0.34, 'x', '#B44591', '#B44591'),
      ...makeGateRow(-0.2, 0, 5.11, 5, 0.34, 'x', '#B44591', '#B44591'),
    ],
  },
  {
    id: 'dc-g-lift',
    station: 'district-court',
    level: 'G',
    category: 'lift',
    filterGroup: 'lift',
    labelPoint: { x: -5.23, y: 2.3, z: 1.43 },
    name: { en: 'Street-Level Lift', mr: 'रस्ता पातळी लिफ्ट', hi: 'सड़क स्तर लिफ़्ट' },
    description: {
      en: 'Main elevator at [296, 488] serving both elevated (L1/L2) and underground (B1/B2) levels.',
      mr: 'वरच्या व खालच्या मजल्यांसाठी मुख्य लिफ्ट.',
      hi: 'ऊपरी और निचली मंज़िलों के लिए मुख्य लिफ़्ट।',
    },
    badge: 'LIFT',
    accentColor: '#1A803E',
    landmarkId: 'lift-g',
    connectsToLevel: 'B1',
    parts: [
      {
        type: 'box',
        center: { x: -5.23, y: 1.7, z: 1.43 },
        size: { x: 1.45, y: 3.2, z: 1.3 },
        color: '#64BBE8',
        opacity: 0.36,
        stroke: '#64BBE8',
        role: 'glass',
      },
      {
        type: 'box',
        center: { x: -5.23, y: 0.95, z: 1.43 },
        size: { x: 1.05, y: 1.5, z: 0.95 },
        color: '#1A803E',
        opacity: 0.82,
        stroke: '#1A803E',
      },
      {
        type: 'door',
        center: { x: -4.46, y: 0.85, z: 1.43 },
        width: 0.14,
        height: 1.5,
        depth: 1.0,
        axis: 'z',
        frameColor: '#1A803E',
        glassColor: '#64BBE8',
      },
    ],
  },
  {
    id: 'dc-g-escalators-stairs',
    station: 'district-court',
    level: 'G',
    category: 'escalator',
    filterGroup: 'stairs',
    labelPoint: { x: 5.31, y: 1.9, z: 1.15 },
    name: {
      en: 'G Escalators & Stairs (Up & Down)',
      mr: 'G एस्कॅलेटर व पायऱ्या',
      hi: 'G एस्केलेटर व सीढ़ियाँ',
    },
    description: {
      en: 'Escalator up to Aqua [820, 340], Escalator down to Purple [860, 495], Stairs [950, 470], and Northwest entrance wing.',
      mr: 'अक्वा लाइनकडे वर जाणारे व पर्पल लाइनकडे खाली जाणारे एस्कॅलेटर व पायऱ्या.',
      hi: 'अक्वा लाइन की ओर ऊपर व पर्पल लाइन की ओर नीचे जाने वाले एस्केलेटर व सीढ़ियाँ।',
    },
    badge: 'STAIRS/ESC',
    accentColor: '#EF7C16',
    landmarkId: 'stairs-g',
    connectsToLevel: 'B1',
    parts: [
      // Escalator up toward L1 [820, 340] -> [700, 50]
      {
        type: 'stairs',
        start: { x: 3.22, y: 0.08, z: -0.91 },
        end: { x: 0.74, y: 3.9, z: -4.41 },
        width: 1.05,
        steps: 8,
        color: '#64BBE8',
        railColor: '#64BBE8',
        isEscalator: true,
      },
      // Escalator down toward B1 [860, 495] -> [900, 200]
      {
        type: 'stairs',
        start: { x: 3.86, y: 0.05, z: 1.55 },
        end: { x: 3.28, y: -3.9, z: -2.62 },
        width: 1.05,
        steps: 8,
        color: '#B44591',
        railColor: '#B44591',
        isEscalator: true,
      },
      // Stairs [950, 470]
      {
        type: 'stairs',
        start: { x: 5.31, y: 0.05, z: 1.15 },
        end: { x: 5.31, y: -2.2, z: -1.2 },
        width: 1.15,
        steps: 7,
        color: '#94A3B8',
        railColor: '#475569',
      },
      // Northwest entrance wing escalator/stairs [280, 60]
      {
        type: 'stairs',
        start: { x: -5.5, y: 0.05, z: -5.35 },
        end: { x: -6.9, y: 1.8, z: -6.1 },
        width: 1.1,
        steps: 6,
        color: '#EF7C16',
        railColor: '#334155',
        isEscalator: true,
      },
      // Lower exit escalator [820, 720]
      {
        type: 'stairs',
        start: { x: 3.22, y: 0.05, z: 5.11 },
        end: { x: 5.2, y: 1.1, z: 5.11 },
        width: 1.05,
        steps: 6,
        color: '#94A3B8',
        railColor: '#475569',
      },
    ],
  },

  // =========================================================================
  // LEVEL B1 — LOWER TRANSFER CONCOURSE (district-court-b1.svg: 1355x685)
  // =========================================================================
  {
    id: 'dc-b1-escalators',
    station: 'district-court',
    level: 'B1',
    category: 'escalator',
    filterGroup: 'stairs',
    labelPoint: { x: 3.28, y: -2.0, z: -2.62 },
    name: {
      en: 'B1 Transfer Escalators & Stairs',
      mr: 'B1 ट्रान्सफर एस्कॅलेटर व पायऱ्या',
      hi: 'B1 ट्रांसफ़र एस्केलेटर व सीढ़ियाँ',
    },
    description: {
      en: 'Upper escalator [900, 200] & lower exit escalator [950, 500], plus concourse connection to B2 Purple Line platforms.',
      mr: 'वरच्या आणि खालच्या B2 प्लॅटफॉर्मना जोडणारे B1 एस्कॅलेटर व पायऱ्या.',
      hi: 'ऊपरी और निचले B2 प्लेटफ़ॉर्म को जोड़ने वाले B1 एस्केलेटर व सीढ़ियाँ।',
    },
    badge: 'B1 ↔ B2',
    accentColor: '#B44591',
    landmarkId: 'escalator-b1-up',
    connectsToLevel: 'B2',
    parts: [
      {
        type: 'stairs',
        start: { x: 3.28, y: -3.9, z: -2.62 },
        end: { x: 3.17, y: -7.8, z: -0.21 },
        width: 1.1,
        steps: 8,
        color: '#B44591',
        railColor: '#B44591',
        isEscalator: true,
      },
      {
        type: 'stairs',
        start: { x: -4.1, y: -3.9, z: -3.54 },
        end: { x: -3.8, y: -7.8, z: -0.21 },
        width: 1.1,
        steps: 8,
        color: '#64BBE8',
        railColor: '#64BBE8',
        isEscalator: true,
      },
      {
        type: 'stairs',
        start: { x: 4.02, y: -3.9, z: 2.9 },
        end: { x: 2.69, y: -2.4, z: 4.8 },
        width: 1.1,
        steps: 7,
        color: '#B44591',
        railColor: '#B44591',
        isEscalator: true,
      },
      {
        type: 'stairs',
        start: { x: 2.1, y: -3.9, z: -4.8 },
        end: { x: 4.7, y: -1.8, z: -4.8 },
        width: 1.0,
        steps: 6,
        color: '#94A3B8',
        railColor: '#475569',
      },
    ],
  },
  {
    id: 'dc-b1-lift',
    station: 'district-court',
    level: 'B1',
    category: 'lift',
    filterGroup: 'lift',
    labelPoint: { x: 4.02, y: -1.6, z: -1.7 },
    name: { en: 'B1 Concourse Lift', mr: 'B1 कॉरिडोर लिफ्ट', hi: 'B1 कॉन्कोर्स लिफ़्ट' },
    description: {
      en: 'Lift at [950, 250] on Level B1 connecting down to Purple Line Platform B2 and up to Street Level G.',
      mr: 'B2 पर्पल लाइन प्लॅटफॉर्म आणि G मजल्याशी जोडणारी B1 लिफ्ट.',
      hi: 'B2 पर्पल लाइन प्लेटफ़ॉर्म और G से जोड़ने वाली B1 लिफ़्ट।',
    },
    badge: 'LIFT',
    accentColor: '#1A803E',
    landmarkId: 'lift-b1',
    connectsToLevel: 'B2',
    parts: [
      {
        type: 'box',
        center: { x: 4.02, y: -2.35, z: -1.7 },
        size: { x: 1.4, y: 3.1, z: 1.3 },
        color: '#64BBE8',
        opacity: 0.36,
        stroke: '#64BBE8',
        role: 'glass',
      },
      {
        type: 'door',
        center: { x: 3.3, y: -3.15, z: -1.7 },
        width: 0.14,
        height: 1.5,
        depth: 1.0,
        axis: 'z',
        frameColor: '#1A803E',
        glassColor: '#64BBE8',
      },
    ],
  },
  {
    id: 'dc-b1-exit-gate',
    station: 'district-court',
    level: 'B1',
    category: 'door',
    filterGroup: 'door',
    labelPoint: { x: 2.69, y: -2.2, z: 3.91 },
    name: {
      en: 'B1 Exit Gate & Fare Gates',
      mr: 'B1 निर्गमन गेट व तिकीट गेट',
      hi: 'B1 निकास गेट व टर्नस्टाइल',
    },
    description: {
      en: 'Southeast exit portal at [860, 555] with fare gate row on Level B1.',
      mr: 'B1 मजल्यावरील आग्नेय निर्गमन गेट व तिकीट तपासणी रांग.',
      hi: 'B1 तल पर दक्षिण-पूर्वी निकास गेट और टिकट गेट कतार।',
    },
    badge: 'EXIT GATE',
    accentColor: '#1A803E',
    landmarkId: 'gate-b1-exit',
    parts: [
      {
        type: 'door',
        center: { x: 2.69, y: -3.1, z: 3.91 },
        width: 2.0,
        height: 1.6,
        depth: 0.25,
        axis: 'x',
        frameColor: '#1A803E',
        glassColor: '#1A803E',
      },
      ...makeGateRow(4.2, -4.0, 1.2, 4, 0.38, 'z', '#475569', '#B44591'),
    ],
  },

  // =========================================================================
  // LEVEL B2 — PURPLE LINE ISLAND PLATFORM (district-court-b2.svg: 1291x414)
  // =========================================================================
  {
    id: 'dc-b2-island-platform',
    station: 'district-court',
    level: 'B2',
    category: 'platform',
    filterGroup: 'platform',
    labelPoint: { x: -0.7, y: -6.4, z: 0 },
    name: {
      en: 'Purple Line Island Platform (Swargate / PCMC)',
      mr: 'पर्पल लाइन आयलंड प्लॅटफॉर्म (स्वारगेट / पीसीएमसी)',
      hi: 'पर्पल लाइन आइलैंड प्लेटफ़ॉर्म (स्वारगेट / पीसीएमसी)',
    },
    description: {
      en: 'Swargate platform [600, 115] on the north edge and PCMC platform [600, 290] on the south edge, with green platform screen doors.',
      mr: 'उत्तर बाजूस स्वारगेट आणि दक्षिण बाजूस पीसीएमसी प्लॅटफॉर्म.',
      hi: 'उत्तर की ओर स्वारगेट और दक्षिण की ओर पीसीएमसी प्लेटफ़ॉर्म।',
    },
    badge: 'ISLAND PF',
    accentColor: '#7E3D8D',
    landmarkId: 'platform-b2-swargate',
    parts: [
      {
        type: 'box',
        center: { x: -0.3, y: -7.75, z: -0.1 },
        size: { x: 14.8, y: 0.44, z: 6.4 },
        color: '#EDE9FE',
        opacity: 0.86,
        stroke: '#7E3D8D',
      },
      {
        type: 'box',
        center: { x: -0.3, y: -7.51, z: -3.18 },
        size: { x: 14.6, y: 0.06, z: 0.22 },
        color: '#EF7C16',
      },
      {
        type: 'box',
        center: { x: -0.3, y: -7.51, z: 2.98 },
        size: { x: 14.6, y: 0.06, z: 0.22 },
        color: '#EF7C16',
      },
      ...[-6.0, -4.0, -2.0, 0, 2.0, 4.0, 6.0].map((px): BoxPart => ({
        type: 'box',
        center: { x: px, y: -6.95, z: -3.28 },
        size: { x: 1.05, y: 1.0, z: 0.14 },
        color: '#1A803E',
        opacity: 0.85,
        stroke: '#1A803E',
      })),
      ...[-6.0, -4.0, -2.0, 0, 2.0, 4.0, 6.0].map((px): BoxPart => ({
        type: 'box',
        center: { x: px, y: -6.95, z: 3.08 },
        size: { x: 1.05, y: 1.0, z: 0.14 },
        color: '#1A803E',
        opacity: 0.85,
        stroke: '#1A803E',
      })),
    ],
  },
  {
    id: 'dc-b2-trains',
    station: 'district-court',
    level: 'B2',
    category: 'train',
    filterGroup: 'platform',
    labelPoint: { x: -0.7, y: -5.9, z: -4.8 },
    name: {
      en: 'Purple Line Trains (Swargate & PCMC)',
      mr: 'पर्पल लाइन ट्रेन (स्वारगेट व पीसीएमसी)',
      hi: 'पर्पल लाइन ट्रेनें (स्वारगेट व पीसीएमसी)',
    },
    description: {
      en: 'Underground Purple Line tracks on both outer sides of the B2 island platform.',
      mr: 'B2 आयलंड प्लॅटफॉर्मच्या दोन्ही बाजूंनी धावणारी पर्पल लाइन ट्रेन.',
      hi: 'B2 आइलैंड प्लेटफ़ॉर्म के दोनों ओर चलने वाली पर्पल लाइन ट्रेन।',
    },
    accentColor: '#7E3D8D',
    landmarkId: 'platform-b2-pcmc',
    parts: [
      {
        type: 'box',
        center: { x: 0, y: -7.95, z: -4.8 },
        size: { x: 19.6, y: 0.08, z: 1.3 },
        color: '#64748B',
      },
      {
        type: 'box',
        center: { x: 0, y: -7.95, z: 4.8 },
        size: { x: 19.6, y: 0.08, z: 1.3 },
        color: '#64748B',
      },
      {
        type: 'train',
        center: { x: 0.8, y: -7.25, z: -4.8 },
        length: 8.6,
        width: 1.25,
        height: 1.25,
        lineColor: '#7E3D8D',
        direction: -1,
      },
      {
        type: 'train',
        center: { x: -0.8, y: -7.25, z: 4.8 },
        length: 8.6,
        width: 1.25,
        height: 1.25,
        lineColor: '#7E3D8D',
        direction: 1,
      },
    ],
  },
  {
    id: 'dc-b2-doors',
    station: 'district-court',
    level: 'B2',
    category: 'door',
    filterGroup: 'door',
    labelPoint: { x: -8.6, y: -6.1, z: -0.21 },
    name: {
      en: 'Main Exit & Concourse Doors (B2)',
      mr: 'मुख्य निर्गमन व कॉरिडोर दरवाजे (B2)',
      hi: 'मुख्य निकास व कॉन्कोर्स दरवाज़े (B2)',
    },
    description: {
      en: 'West Main Exit room & doors [200, 200] and East Concourse Exit doors [1050, 200].',
      mr: 'B2 प्लॅटफॉर्मच्या पश्चिम व पूर्व बाजूचे जोडणारे दरवाजे.',
      hi: 'B2 प्लेटफ़ॉर्म के पश्चिमी व पूर्वी छोर के कनेक्टिंग दरवाज़े।',
    },
    accentColor: '#7E3D8D',
    landmarkId: 'gate-b2-main',
    parts: [
      {
        type: 'box',
        center: { x: -8.9, y: -6.7, z: -0.21 },
        size: { x: 1.4, y: 1.55, z: 2.2 },
        color: '#E2E8F0',
        opacity: 0.65,
        stroke: '#64748B',
      },
      {
        type: 'door',
        center: { x: -8.1, y: -6.7, z: -0.21 },
        width: 0.2,
        height: 1.55,
        depth: 1.6,
        axis: 'z',
        frameColor: '#7E3D8D',
        glassColor: '#64BBE8',
      },
      {
        type: 'door',
        center: { x: 6.8, y: -6.7, z: -0.21 },
        width: 0.2,
        height: 1.55,
        depth: 1.6,
        axis: 'z',
        frameColor: '#7E3D8D',
        glassColor: '#64BBE8',
      },
    ],
  },
  {
    id: 'dc-b2-lifts',
    station: 'district-court',
    level: 'B2',
    category: 'lift',
    filterGroup: 'lift',
    labelPoint: { x: -6.9, y: -5.6, z: -0.21 },
    name: {
      en: 'B2 Dual Lift Banks (Left & Right)',
      mr: 'B2 दुहेरी लिफ्ट बँक (डावी व उजवी)',
      hi: 'B2 दोहरे लिफ़्ट बैंक (बाएँ व दाएँ)',
    },
    description: {
      en: 'West lift bank at [200, 200] and East lift bank at [1030, 200] connecting B2 to B1.',
      mr: 'डावी व उजवी लिफ्ट बँक जी B2 ला B1 शी जोडते.',
      hi: 'बायाँ व दायाँ लिफ़्ट बैंक जो B2 को B1 से जोड़ता है।',
    },
    badge: '4 LIFTS',
    accentColor: '#1A803E',
    landmarkId: 'lift-b2-left',
    connectsToLevel: 'B1',
    parts: [
      {
        type: 'box',
        center: { x: -6.9, y: -6.2, z: -1.1 },
        size: { x: 1.2, y: 3.1, z: 1.2 },
        color: '#64BBE8',
        opacity: 0.36,
        stroke: '#64BBE8',
        role: 'glass',
      },
      {
        type: 'box',
        center: { x: -6.9, y: -6.2, z: 0.7 },
        size: { x: 1.2, y: 3.1, z: 1.2 },
        color: '#64BBE8',
        opacity: 0.36,
        stroke: '#64BBE8',
        role: 'glass',
      },
      {
        type: 'door',
        center: { x: -6.25, y: -6.75, z: -0.21 },
        width: 0.14,
        height: 1.45,
        depth: 1.9,
        axis: 'z',
        frameColor: '#7E3D8D',
        glassColor: '#64BBE8',
      },
      {
        type: 'box',
        center: { x: 5.96, y: -6.2, z: -1.1 },
        size: { x: 1.2, y: 3.1, z: 1.2 },
        color: '#64BBE8',
        opacity: 0.36,
        stroke: '#64BBE8',
        role: 'glass',
      },
      {
        type: 'box',
        center: { x: 5.96, y: -6.2, z: 0.7 },
        size: { x: 1.2, y: 3.1, z: 1.2 },
        color: '#64BBE8',
        opacity: 0.36,
        stroke: '#64BBE8',
        role: 'glass',
      },
      {
        type: 'door',
        center: { x: 5.3, y: -6.75, z: -0.21 },
        width: 0.14,
        height: 1.45,
        depth: 1.9,
        axis: 'z',
        frameColor: '#7E3D8D',
        glassColor: '#64BBE8',
      },
    ],
  },
  {
    id: 'dc-b2-escalators',
    station: 'district-court',
    level: 'B2',
    category: 'escalator',
    filterGroup: 'stairs',
    labelPoint: { x: -3.8, y: -5.5, z: -0.21 },
    name: {
      en: 'B2 Central Pink Escalators & Stairs',
      mr: 'B2 मध्य पिंक एस्कॅलेटर व पायऱ्या',
      hi: 'B2 मध्य पिंक एस्केलेटर व सीढ़ियाँ',
    },
    description: {
      en: 'West escalator [400, 200] and East escalator [850, 200] ascending from B2 Island Platform to B1 Concourse.',
      mr: 'B2 आयलंड प्लॅटफॉर्मवरून B1 कॉरिडोरवर जाणारे पिंक एस्कॅलेटर व पायऱ्या.',
      hi: 'B2 आइलैंड प्लेटफ़ॉर्म से B1 कॉन्कोर्स की ओर जाने वाले पिंक एस्केलेटर व सीढ़ियाँ।',
    },
    badge: 'B2 ↔ B1',
    accentColor: '#B44591',
    landmarkId: 'escalator-b2-left',
    connectsToLevel: 'B1',
    parts: [
      {
        type: 'stairs',
        start: { x: -3.8, y: -7.5, z: -0.21 },
        end: { x: -1.4, y: -5.5, z: -0.21 },
        width: 1.1,
        steps: 7,
        color: '#B44591',
        railColor: '#B44591',
        isEscalator: true,
      },
      {
        type: 'stairs',
        start: { x: 3.17, y: -7.5, z: -0.21 },
        end: { x: 0.9, y: -5.5, z: -0.21 },
        width: 1.1,
        steps: 7,
        color: '#B44591',
        railColor: '#B44591',
        isEscalator: true,
      },
      {
        type: 'stairs',
        start: { x: -3.8, y: -7.5, z: 1.3 },
        end: { x: -1.8, y: -5.6, z: 1.3 },
        width: 1.0,
        steps: 6,
        color: '#94A3B8',
        railColor: '#475569',
      },
      {
        type: 'stairs',
        start: { x: 1.2, y: -7.5, z: 1.3 },
        end: { x: 3.17, y: -5.6, z: 1.3 },
        width: 1.0,
        steps: 6,
        color: '#94A3B8',
        railColor: '#475569',
      },
    ],
  },
];

export const STATION_MODELS_3D: Record<StationId, StationScene3D> = {
  'district-court': {
    station: 'district-court',
    floors: DC_FLOORS,
    features: DC_FEATURES,
  },
};

export function getStationScene3D(_station: string): StationScene3D {
  return STATION_MODELS_3D['district-court'];
}

/**
 * Returns exact 3D entry/exit waypoints along the matching escalator, stair, or lift shaft
 * in V2 coordinates when a route transitions between two levels (B2 <-> B1 <-> G <-> L1 <-> L2).
 */
export function getFloorTransition3D(
  _station: string,
  fromLevel: string,
  toLevel: string,
  liftFirst: boolean,
): { from: Vec3; to: Vec3 } {
  const scene = STATION_MODELS_3D['district-court'];
  const yOf = (lvl: string) => (scene.floors.find((f) => f.level === lvl)?.y ?? 0) + 0.45;
  const fromY = yOf(fromLevel);
  const toY = yOf(toLevel);

  const pair = [fromLevel, toLevel].sort().join('-');

  if (pair === 'G-L1') {
    if (liftFirst) {
      // lift-g [296, 488] <-> lift-l1 [885, 160]
      return fromLevel === 'G'
        ? { from: { x: -5.23, y: fromY, z: 1.43 }, to: { x: 3.58, y: toY, z: -0.26 } }
        : { from: { x: 3.58, y: fromY, z: -0.26 }, to: { x: -5.23, y: toY, z: 1.43 } };
    }
    // escalator-g-up [820, 340] <-> escalator-l1-mid [700, 50]
    return fromLevel === 'G'
      ? { from: { x: 3.22, y: fromY, z: -0.91 }, to: { x: 0.74, y: toY, z: -4.41 } }
      : { from: { x: 0.74, y: fromY, z: -4.41 }, to: { x: 3.22, y: toY, z: -0.91 } };
  }

  if (pair === 'L1-L2') {
    if (liftFirst) {
      // lift-l1 [885, 160] <-> lift-l2-top [660, 20]
      return fromLevel === 'L1'
        ? { from: { x: 3.58, y: fromY, z: -0.26 }, to: { x: 0.84, y: toY, z: -5.53 } }
        : { from: { x: 0.84, y: fromY, z: -5.53 }, to: { x: 3.58, y: toY, z: -0.26 } };
    }
    // escalator-l1-left/right <-> escalator-l2-top
    return fromLevel === 'L1'
      ? { from: { x: 6.58, y: fromY, z: -4.41 }, to: { x: -5.4, y: toY, z: -4.0 } }
      : { from: { x: -5.4, y: fromY, z: -4.0 }, to: { x: 6.58, y: toY, z: -4.41 } };
  }

  if (pair === 'B1-G') {
    if (liftFirst) {
      // lift-g [296, 488] <-> lift-b1 [950, 250]
      return fromLevel === 'G'
        ? { from: { x: -5.23, y: fromY, z: 1.43 }, to: { x: 4.02, y: toY, z: -1.7 } }
        : { from: { x: 4.02, y: fromY, z: -1.7 }, to: { x: -5.23, y: toY, z: 1.43 } };
    }
    // escalator-g-down [860, 495] <-> escalator-b1-up [900, 200]
    return fromLevel === 'G'
      ? { from: { x: 3.86, y: fromY, z: 1.55 }, to: { x: 3.28, y: toY, z: -2.62 } }
      : { from: { x: 3.28, y: fromY, z: -2.62 }, to: { x: 3.86, y: toY, z: 1.55 } };
  }

  if (pair === 'B1-B2') {
    if (liftFirst) {
      // lift-b1 [950, 250] <-> lift-b2-left [200, 200]
      return fromLevel === 'B1'
        ? { from: { x: 4.02, y: fromY, z: -1.7 }, to: { x: -6.9, y: toY, z: -0.21 } }
        : { from: { x: -6.9, y: fromY, z: -0.21 }, to: { x: 4.02, y: toY, z: -1.7 } };
    }
    // escalator-b1-up [900, 200] <-> escalator-b2-right [850, 200]
    return fromLevel === 'B1'
      ? { from: { x: 3.28, y: fromY, z: -2.62 }, to: { x: 3.17, y: toY, z: -0.21 } }
      : { from: { x: 3.17, y: fromY, z: -0.21 }, to: { x: 3.28, y: toY, z: -2.62 } };
  }

  return fromLevel === 'G'
    ? { from: { x: -5.23, y: fromY, z: 1.43 }, to: { x: 4.02, y: toY, z: -1.7 } }
    : { from: { x: 4.02, y: fromY, z: -1.7 }, to: { x: -5.23, y: toY, z: 1.43 } };
}
