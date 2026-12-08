import type { GraphValidationIssue, LevelId, StationGraph } from '../types/navigation';
import { computeGraphRoute, runDijkstra } from './graphRouter';

const JARGON_REGEX = /\b(mezzanine|concourse)\b/i;

export function validateStationGraph(graph: StationGraph): GraphValidationIssue[] {
  const issues: GraphValidationIssue[] = [];
  const floorMap = new Map(graph.floors.map((f) => [f.level, f]));
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));

  if (!graph.floors.length) {
    issues.push({
      severity: 'error',
      code: 'NO_FLOORS',
      message: 'Station graph must define at least one floor.',
    });
  }
  if (!graph.destinations.length) {
    issues.push({
      severity: 'error',
      code: 'NO_DESTINATIONS',
      message: 'Station graph must define at least one destination.',
    });
  }
  if (!graph.landmarks.length) {
    issues.push({
      severity: 'error',
      code: 'NO_LANDMARKS',
      message: 'Station graph must define at least one landmark.',
    });
  }

  for (const floor of graph.floors) {
    if (JARGON_REGEX.test(floor.plainName.en)) {
      issues.push({
        severity: 'error',
        code: 'JARGON_IN_FLOOR_NAME',
        message: `Floor "${floor.level}" plainName contains forbidden transit jargon.`,
      });
    }
  }

  // Validate node uniqueness, floor existence, and SVG viewBox bounds
  const seenNodes = new Set<string>();
  for (const node of graph.nodes) {
    if (seenNodes.has(node.id)) {
      issues.push({
        severity: 'error',
        code: 'DUPLICATE_NODE',
        message: `Duplicate node id "${node.id}".`,
      });
    }
    seenNodes.add(node.id);
    const floor = floorMap.get(node.level);
    if (!floor) {
      issues.push({
        severity: 'error',
        code: 'UNKNOWN_NODE_FLOOR',
        message: `Node "${node.id}" references unknown floor "${node.level}".`,
      });
      continue;
    }
    const [w, h] = floor.viewBox;
    if (node.x < 0 || node.x > w || node.y < 0 || node.y > h) {
      issues.push({
        severity: 'error',
        code: 'NODE_OUT_OF_BOUNDS',
        message: `Node "${node.id}" [${node.x}, ${node.y}] exceeds floor ${node.level} viewBox [${w}, ${h}].`,
      });
    }
  }

  // Validate edges: endpoints, self-loops, duplicates, vertical transitions, zone boundaries, accessibility
  const seenEdges = new Set<string>();
  for (const edge of graph.edges) {
    if (edge.from === edge.to) {
      issues.push({
        severity: 'error',
        code: 'SELF_LOOP_EDGE',
        message: `Self-loop edge on node "${edge.from}" (${edge.mode}).`,
      });
    }

    const forwardKey = `${edge.from}->${edge.to}:${edge.mode}`;
    const reverseKey = `${edge.to}->${edge.from}:${edge.mode}`;
    if (seenEdges.has(forwardKey) || (edge.bidirectional && seenEdges.has(reverseKey))) {
      issues.push({
        severity: 'error',
        code: 'DUPLICATE_EDGE',
        message: `Duplicate edge "${edge.from} -> ${edge.to}" (${edge.mode}).`,
      });
    }
    seenEdges.add(forwardKey);
    if (edge.bidirectional) {
      seenEdges.add(reverseKey);
    }

    const fromNode = nodeMap.get(edge.from);
    const toNode = nodeMap.get(edge.to);
    if (!fromNode) {
      issues.push({
        severity: 'error',
        code: 'MISSING_EDGE_FROM',
        message: `Edge references unknown "from" node "${edge.from}".`,
      });
    }
    if (!toNode) {
      issues.push({
        severity: 'error',
        code: 'MISSING_EDGE_TO',
        message: `Edge references unknown "to" node "${edge.to}".`,
      });
    }
    if (edge.cost <= 0) {
      issues.push({
        severity: 'error',
        code: 'INVALID_EDGE_COST',
        message: `Edge "${edge.from} -> ${edge.to}" must have positive cost.`,
      });
    }

    if (fromNode && toNode) {
      if (fromNode.level !== toNode.level) {
        if (edge.mode === 'walk' || edge.mode === 'fare-gate') {
          issues.push({
            severity: 'error',
            code: 'WALK_CROSSES_FLOORS',
            message: `${edge.mode} edge "${edge.from} -> ${edge.to}" cannot span floors ${fromNode.level} and ${toNode.level}.`,
          });
        }
        const fromRank = floorMap.get(fromNode.level)?.rank;
        const toRank = floorMap.get(toNode.level)?.rank;
        if (fromRank !== undefined && toRank !== undefined && Math.abs(fromRank - toRank) !== 1) {
          issues.push({
            severity: 'error',
            code: 'NON_ADJACENT_FLOOR_TRANSITION',
            message: `Edge "${edge.from} (${fromNode.level}) -> ${edge.to} (${toNode.level})" skips intermediate floors.`,
          });
        }
      }

      // Paid / unpaid boundary invariant
      if (fromNode.zone !== toNode.zone && edge.mode !== 'fare-gate') {
        issues.push({
          severity: 'error',
          code: 'ZONE_BOUNDARY_VIOLATION',
          message: `Edge "${edge.from} (${fromNode.zone}) -> ${edge.to} (${toNode.zone})" crosses fare zone without mode "fare-gate".`,
        });
      }
      if (edge.mode === 'fare-gate' && fromNode.zone === toNode.zone) {
        issues.push({
          severity: 'error',
          code: 'INVALID_FARE_GATE_EDGE',
          message: `Fare-gate edge "${edge.from} -> ${edge.to}" must connect unpaid and paid zones.`,
        });
      }
    }

    if ((edge.mode === 'stairs' || edge.mode === 'escalator') && edge.accessible) {
      issues.push({
        severity: 'error',
        code: 'ACCESSIBILITY_FLAG_MISMATCH',
        message: `${edge.mode} edge "${edge.from} -> ${edge.to}" must have accessible: false.`,
      });
    }
  }

  // Validate landmarks map to valid nodes on matching floor & zone, and do not overlap pins
  const seenLandmarks = new Set<string>();
  const seenPins = new Map<string, string>();
  for (const lm of graph.landmarks) {
    if (seenLandmarks.has(lm.id)) {
      issues.push({
        severity: 'error',
        code: 'DUPLICATE_LANDMARK',
        message: `Duplicate landmark id "${lm.id}".`,
      });
    }
    seenLandmarks.add(lm.id);

    const pinKey = `${lm.level}:${lm.pin[0]},${lm.pin[1]}`;
    const existingPinLm = seenPins.get(pinKey);
    if (existingPinLm) {
      issues.push({
        severity: 'error',
        code: 'DUPLICATE_LANDMARK_PIN',
        message: `Landmarks "${existingPinLm}" and "${lm.id}" share identical coordinates [${lm.pin[0]}, ${lm.pin[1]}] on ${lm.level}.`,
      });
    }
    seenPins.set(pinKey, lm.id);

    const node = nodeMap.get(lm.nodeId);
    if (!node) {
      issues.push({
        severity: 'error',
        code: 'MISSING_LANDMARK_NODE',
        message: `Landmark "${lm.id}" references missing node "${lm.nodeId}".`,
      });
    } else {
      if (node.level !== lm.level) {
        issues.push({
          severity: 'error',
          code: 'LANDMARK_LEVEL_MISMATCH',
          message: `Landmark "${lm.id}" level "${lm.level}" mismatches node level "${node.level}".`,
        });
      }
      if (node.zone !== lm.zone) {
        issues.push({
          severity: 'error',
          code: 'LANDMARK_ZONE_MISMATCH',
          message: `Landmark "${lm.id}" zone "${lm.zone}" mismatches node zone "${node.zone}".`,
        });
      }
    }
  }

  // Validate destinations reference valid goal nodes matching expectedZone
  for (const dest of graph.destinations) {
    if (!dest.goalNodeIds.length) {
      issues.push({
        severity: 'error',
        code: 'NO_GOAL_NODES',
        message: `Destination "${dest.id}" has no goalNodeIds.`,
      });
    }
    for (const goalId of dest.goalNodeIds) {
      const goalNode = nodeMap.get(goalId);
      if (!goalNode) {
        issues.push({
          severity: 'error',
          code: 'MISSING_GOAL_NODE',
          message: `Destination "${dest.id}" references missing goal node "${goalId}".`,
        });
      } else if (goalNode.zone !== dest.expectedZone) {
        issues.push({
          severity: 'error',
          code: 'DESTINATION_ZONE_MISMATCH',
          message: `Destination "${dest.id}" goal "${goalId}" is in zone "${goalNode.zone}", expected "${dest.expectedZone}".`,
        });
      }
    }
  }

  // Check connectivity from default entry landmark to every landmark & node
  const entryLandmark = graph.landmarks.find((l) => l.id === graph.station.defaultEntryLandmarkId);
  if (!entryLandmark) {
    issues.push({
      severity: 'error',
      code: 'MISSING_DEFAULT_ENTRY',
      message: `Default entry landmark "${graph.station.defaultEntryLandmarkId}" not found.`,
    });
  } else {
    for (const node of graph.nodes) {
      const reachable = runDijkstra(graph, entryLandmark.nodeId, [node.id], false);
      if (!reachable) {
        issues.push({
          severity: 'error',
          code: 'DISCONNECTED_NODE',
          message: `Node "${node.id}" (${node.level}) is unreachable from default entry "${entryLandmark.id}".`,
        });
      }
    }
  }

  // Verify reachability and invariants for every (landmark x destination x liftFirst)
  for (const lm of graph.landmarks) {
    for (const dest of graph.destinations) {
      for (const liftFirst of [false, true]) {
        try {
          const computed = computeGraphRoute(graph, lm.id, dest.id, liftFirst, 'en');
          if (computed.route.steps.length === 0) {
            issues.push({
              severity: 'error',
              code: 'EMPTY_STEPS',
              message: `Empty steps for ${lm.id} -> ${dest.id} (liftFirst=${liftFirst}).`,
            });
          }
          if (computed.route.steps.length !== computed.mapSteps.length) {
            issues.push({
              severity: 'error',
              code: 'STEP_MAP_DESYNC',
              message: `Step/mapStep length mismatch for ${lm.id} -> ${dest.id} (${computed.route.steps.length} vs ${computed.mapSteps.length}).`,
            });
          }
          if (liftFirst && computed.edgeModes.some((m) => m === 'stairs' || m === 'escalator')) {
            issues.push({
              severity: 'error',
              code: 'LIFT_FIRST_VIOLATION',
              message: `Lift-first route ${lm.id} -> ${dest.id} used stairs/escalator.`,
            });
          }
          if (lm.zone !== dest.expectedZone && !computed.crossedFareGate) {
            issues.push({
              severity: 'error',
              code: 'FARE_GATE_BYPASS',
              message: `Route ${lm.id} (${lm.zone}) -> ${dest.id} (${dest.expectedZone}) bypassed fare gates.`,
            });
          }
          for (let i = 1; i < computed.mapSteps.length; i++) {
            const prevRank = floorMap.get(computed.mapSteps[i - 1].level as LevelId)?.rank;
            const curRank = floorMap.get(computed.mapSteps[i].level as LevelId)?.rank;
            if (
              prevRank !== undefined &&
              curRank !== undefined &&
              Math.abs(prevRank - curRank) !== 1
            ) {
              issues.push({
                severity: 'error',
                code: 'MAP_STEP_FLOOR_SKIP',
                message: `Route ${lm.id} -> ${dest.id} skips floor between ${computed.mapSteps[i - 1].level} and ${computed.mapSteps[i].level}.`,
              });
            }
          }
        } catch (err) {
          issues.push({
            severity: 'error',
            code: 'UNREACHABLE_DESTINATION',
            message: err instanceof Error ? err.message : `Unreachable ${lm.id} -> ${dest.id}`,
          });
        }
      }
    }
  }

  return issues;
}
