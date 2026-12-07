import type { GraphValidationError, LevelId, StationGraph } from '../types/navigation';
import { computeGraphRoute } from './graphRouter';

export function validateStationGraph(graph: StationGraph): GraphValidationError[] {
  const errors: GraphValidationError[] = [];
  const floorMap = new Map(graph.floors.map((f) => [f.level, f]));
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));

  if (!graph.floors.length) {
    errors.push({ code: 'NO_FLOORS', message: 'Station graph must define at least one floor.' });
  }
  if (!graph.destinations.length) {
    errors.push({
      code: 'NO_DESTINATIONS',
      message: 'Station graph must define at least one destination.',
    });
  }
  if (!graph.landmarks.length) {
    errors.push({
      code: 'NO_LANDMARKS',
      message: 'Station graph must define at least one landmark.',
    });
  }

  // Validate node uniqueness, floor existence, and SVG viewBox bounds
  const seenNodes = new Set<string>();
  for (const node of graph.nodes) {
    if (seenNodes.has(node.id)) {
      errors.push({ code: 'DUPLICATE_NODE', message: `Duplicate node id "${node.id}".` });
    }
    seenNodes.add(node.id);
    const floor = floorMap.get(node.level);
    if (!floor) {
      errors.push({
        code: 'UNKNOWN_NODE_FLOOR',
        message: `Node "${node.id}" references unknown floor "${node.level}".`,
      });
      continue;
    }
    const [w, h] = floor.viewBox;
    if (node.x < 0 || node.x > w || node.y < 0 || node.y > h) {
      errors.push({
        code: 'NODE_OUT_OF_BOUNDS',
        message: `Node "${node.id}" [${node.x}, ${node.y}] exceeds floor ${node.level} viewBox [${w}, ${h}].`,
      });
    }
  }

  // Validate edges reference existing nodes and only transition between adjacent floors
  for (const edge of graph.edges) {
    const fromNode = nodeMap.get(edge.from);
    const toNode = nodeMap.get(edge.to);
    if (!fromNode) {
      errors.push({
        code: 'MISSING_EDGE_FROM',
        message: `Edge references unknown "from" node "${edge.from}".`,
      });
    }
    if (!toNode) {
      errors.push({
        code: 'MISSING_EDGE_TO',
        message: `Edge references unknown "to" node "${edge.to}".`,
      });
    }
    if (edge.cost <= 0) {
      errors.push({
        code: 'INVALID_EDGE_COST',
        message: `Edge "${edge.from} -> ${edge.to}" must have positive cost.`,
      });
    }
    if (fromNode && toNode && fromNode.level !== toNode.level) {
      if (edge.mode === 'walk') {
        errors.push({
          code: 'WALK_CROSSES_FLOORS',
          message: `Walk edge "${edge.from} -> ${edge.to}" cannot span floors ${fromNode.level} and ${toNode.level}.`,
        });
      }
      const fromRank = floorMap.get(fromNode.level)?.rank;
      const toRank = floorMap.get(toNode.level)?.rank;
      if (fromRank !== undefined && toRank !== undefined && Math.abs(fromRank - toRank) !== 1) {
        errors.push({
          code: 'NON_ADJACENT_FLOOR_TRANSITION',
          message: `Edge "${edge.from} (${fromNode.level}) -> ${edge.to} (${toNode.level})" skips intermediate floors.`,
        });
      }
    }
  }

  // Validate landmarks map to valid nodes on matching floor
  const seenLandmarks = new Set<string>();
  for (const lm of graph.landmarks) {
    if (seenLandmarks.has(lm.id)) {
      errors.push({ code: 'DUPLICATE_LANDMARK', message: `Duplicate landmark id "${lm.id}".` });
    }
    seenLandmarks.add(lm.id);
    const node = nodeMap.get(lm.nodeId);
    if (!node) {
      errors.push({
        code: 'MISSING_LANDMARK_NODE',
        message: `Landmark "${lm.id}" references missing node "${lm.nodeId}".`,
      });
    } else if (node.level !== lm.level) {
      errors.push({
        code: 'LANDMARK_LEVEL_MISMATCH',
        message: `Landmark "${lm.id}" level "${lm.level}" mismatches node level "${node.level}".`,
      });
    }
  }

  // Validate destinations reference valid goal nodes
  for (const dest of graph.destinations) {
    if (!dest.goalNodeIds.length) {
      errors.push({
        code: 'NO_GOAL_NODES',
        message: `Destination "${dest.id}" has no goalNodeIds.`,
      });
    }
    for (const goalId of dest.goalNodeIds) {
      if (!nodeMap.has(goalId)) {
        errors.push({
          code: 'MISSING_GOAL_NODE',
          message: `Destination "${dest.id}" references missing goal node "${goalId}".`,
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
            errors.push({
              code: 'EMPTY_STEPS',
              message: `Empty steps for ${lm.id} -> ${dest.id} (liftFirst=${liftFirst}).`,
            });
          }
          if (computed.route.steps.length !== computed.mapSteps.length) {
            errors.push({
              code: 'STEP_MAP_DESYNC',
              message: `Step/mapStep length mismatch for ${lm.id} -> ${dest.id} (${computed.route.steps.length} vs ${computed.mapSteps.length}).`,
            });
          }
          if (liftFirst && computed.edgeModes.some((m) => m === 'stairs' || m === 'escalator')) {
            errors.push({
              code: 'LIFT_FIRST_VIOLATION',
              message: `Lift-first route ${lm.id} -> ${dest.id} used stairs/escalator.`,
            });
          }
          // Check consecutive mapSteps do not skip floors
          for (let i = 1; i < computed.mapSteps.length; i++) {
            const prevRank = floorMap.get(computed.mapSteps[i - 1].level as LevelId)?.rank;
            const curRank = floorMap.get(computed.mapSteps[i].level as LevelId)?.rank;
            if (
              prevRank !== undefined &&
              curRank !== undefined &&
              Math.abs(prevRank - curRank) !== 1
            ) {
              errors.push({
                code: 'MAP_STEP_FLOOR_SKIP',
                message: `Route ${lm.id} -> ${dest.id} skips floor between ${computed.mapSteps[i - 1].level} and ${computed.mapSteps[i].level}.`,
              });
            }
          }
        } catch (err) {
          errors.push({
            code: 'UNREACHABLE_DESTINATION',
            message: err instanceof Error ? err.message : `Unreachable ${lm.id} -> ${dest.id}`,
          });
        }
      }
    }
  }

  return errors;
}
