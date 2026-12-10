import * as THREE from 'three';
import { ROAD_NODES, RoadNode } from './data';
import { WorldManager } from './WorldManager';

export interface AIDriverOutput {
  throttle: number;
  steer: number;
  handbrake: boolean;
  isAvoiding: boolean;
  isEmergencyStop: boolean;
  hasDestination: boolean;
  distanceToTarget: number;
}

export class AIDriver {
  private nodeMap = new Map<string, RoadNode>(ROAD_NODES.map((n) => [n.id, n]));
  private currentPath: RoadNode[] = [];
  private pathTargetKey = '';
  private patrolLoopIds = ['city_center', 'city_e', 'desert_w', 'desert_hub', 'mtn_e', 'mtn_peak', 'mtn_w', 'forest_n', 'forest_hub', 'forest_e', 'city_w'];
  private patrolCursor = 0;

  public computeSteering(
    bikePos: THREE.Vector3,
    bikeYaw: number,
    bikeSpeed: number,
    destination: { x: number; z: number } | null,
    world: WorldManager,
  ): AIDriverOutput {
    let targetX = bikePos.x;
    let targetZ = bikePos.z;
    let hasDestination = false;

    if (destination) {
      hasDestination = true;
      const directDist = Math.hypot(destination.x - bikePos.x, destination.z - bikePos.z);
      if (directDist < 34) {
        // Final approach directly to objective
        targetX = destination.x;
        targetZ = destination.z;
      } else {
        const key = `${Math.round(destination.x / 10)}_${Math.round(destination.z / 10)}`;
        if (this.pathTargetKey !== key || this.currentPath.length === 0) {
          this.pathTargetKey = key;
          this.currentPath = this.findRoadPath(bikePos.x, bikePos.z, destination.x, destination.z);
        }
        while (
          this.currentPath.length > 0 &&
          Math.hypot(this.currentPath[0].x - bikePos.x, this.currentPath[0].z - bikePos.z) < 18
        ) {
          this.currentPath.shift();
        }
        if (this.currentPath.length > 0) {
          targetX = this.currentPath[0].x;
          targetZ = this.currentPath[0].z;
        } else {
          targetX = destination.x;
          targetZ = destination.z;
        }
      }

      if (directDist < 7) {
        return {
          throttle: 0,
          steer: 0,
          handbrake: true,
          isAvoiding: false,
          isEmergencyStop: false,
          hasDestination: true,
          distanceToTarget: directDist,
        };
      }
    } else {
      // Autonomous scenic patrol loop around the open world highway
      const nodeId = this.patrolLoopIds[this.patrolCursor % this.patrolLoopIds.length];
      const node = this.nodeMap.get(nodeId) || ROAD_NODES[0];
      if (Math.hypot(node.x - bikePos.x, node.z - bikePos.z) < 20) {
        this.patrolCursor = (this.patrolCursor + 1) % this.patrolLoopIds.length;
      }
      const activeNode = this.nodeMap.get(this.patrolLoopIds[this.patrolCursor % this.patrolLoopIds.length]) || ROAD_NODES[0];
      targetX = activeNode.x;
      targetZ = activeNode.z;
    }

    const desiredYaw = Math.atan2(targetX - bikePos.x, targetZ - bikePos.z);
    let angleError = this.normalizeAngle(desiredYaw - bikeYaw);

    // Forward obstacle & traffic avoidance whiskers
    let isAvoiding = false;
    let isEmergencyStop = false;
    const lookDist = THREE.MathUtils.clamp(8 + Math.abs(bikeSpeed) * 0.45, 9, 26);

    const forwardClear = this.probeClearance(bikePos.x, bikePos.z, bikeYaw, lookDist, world);
    if (forwardClear < 1.0) {
      isAvoiding = true;
      const leftClear = this.probeClearance(bikePos.x, bikePos.z, bikeYaw + 0.55, lookDist, world);
      const rightClear = this.probeClearance(bikePos.x, bikePos.z, bikeYaw - 0.55, lookDist, world);

      if (forwardClear < 0.28 && leftClear < 0.35 && rightClear < 0.35) {
        isEmergencyStop = true;
      } else {
        angleError = leftClear > rightClear ? 0.85 : -0.85;
      }
    }

    // Positive steer turns left (+yaw in MotorcycleController uses -steer, wait:
    // In MotorcycleController: this.yaw -= steer * turnRate...
    // So negative steer increases yaw (turns toward +angleError)!
    const steer = THREE.MathUtils.clamp(-angleError * 1.45, -1, 1);

    if (isEmergencyStop) {
      return {
        throttle: -0.9,
        steer: 0,
        handbrake: true,
        isAvoiding: true,
        isEmergencyStop: true,
        hasDestination,
        distanceToTarget: destination ? Math.hypot(destination.x - bikePos.x, destination.z - bikePos.z) : 999,
      };
    }

    // Smooth cornering speed modulation so player can aim comfortably
    const turnSharpness = Math.abs(angleError);
    let throttle = 0.78;
    if (turnSharpness > 1.1) throttle = 0.25;
    else if (turnSharpness > 0.55) throttle = 0.48;
    if (isAvoiding) throttle = Math.min(throttle, 0.42);
    if (bikeSpeed > 32) throttle = Math.min(throttle, 0.35);

    return {
      throttle,
      steer,
      handbrake: false,
      isAvoiding,
      isEmergencyStop: false,
      hasDestination,
      distanceToTarget: destination ? Math.hypot(destination.x - bikePos.x, destination.z - bikePos.z) : 999,
    };
  }

  private probeClearance(
    x: number,
    z: number,
    yaw: number,
    dist: number,
    world: WorldManager,
  ): number {
    const steps = 4;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);

    for (let s = 1; s <= steps; s++) {
      const d = (s / steps) * dist;
      const px = x + sin * d;
      const pz = z + cos * d;

      // Building/rock collider check
      for (let i = 0; i < world.colliders.length; i++) {
        const c = world.colliders[i];
        if (px >= c.minX - 1.6 && px <= c.maxX + 1.6 && pz >= c.minZ - 1.6 && pz <= c.maxZ + 1.6) {
          return s / steps;
        }
      }
      // Traffic vehicle check
      for (let i = 0; i < world.traffic.length; i++) {
        const car = world.traffic[i];
        if (Math.hypot(px - car.x, pz - car.z) < car.radius + 2.2) {
          return s / steps;
        }
      }
    }
    return 1.0;
  }

  private findRoadPath(startX: number, startZ: number, goalX: number, goalZ: number): RoadNode[] {
    const startNode = this.closestNode(startX, startZ);
    const goalNode = this.closestNode(goalX, goalZ);
    if (startNode.id === goalNode.id) return [goalNode];

    const open = new Set<string>([startNode.id]);
    const cameFrom = new Map<string, string>();
    const gScore = new Map<string, number>([[startNode.id, 0]]);
    const fScore = new Map<string, number>([
      [startNode.id, Math.hypot(goalNode.x - startNode.x, goalNode.z - startNode.z)],
    ]);

    while (open.size > 0) {
      let currentId = '';
      let bestF = Infinity;
      for (const id of open) {
        const f = fScore.get(id) ?? Infinity;
        if (f < bestF) {
          bestF = f;
          currentId = id;
        }
      }

      if (currentId === goalNode.id) {
        const path: RoadNode[] = [];
        let curr: string | undefined = currentId;
        while (curr) {
          const n = this.nodeMap.get(curr);
          if (n) path.unshift(n);
          curr = cameFrom.get(curr);
        }
        return path;
      }

      open.delete(currentId);
      const currNode = this.nodeMap.get(currentId);
      if (!currNode) continue;

      for (const nId of currNode.neighbors) {
        const neighbor = this.nodeMap.get(nId);
        if (!neighbor) continue;
        const tentativeG =
          (gScore.get(currentId) ?? Infinity) +
          Math.hypot(neighbor.x - currNode.x, neighbor.z - currNode.z);

        if (tentativeG < (gScore.get(nId) ?? Infinity)) {
          cameFrom.set(nId, currentId);
          gScore.set(nId, tentativeG);
          fScore.set(
            nId,
            tentativeG + Math.hypot(goalNode.x - neighbor.x, goalNode.z - neighbor.z),
          );
          open.add(nId);
        }
      }
    }

    return [goalNode];
  }

  private closestNode(x: number, z: number): RoadNode {
    let best = ROAD_NODES[0];
    let bestD = Infinity;
    for (const n of ROAD_NODES) {
      const d = Math.hypot(n.x - x, n.z - z);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  private normalizeAngle(a: number): number {
    let out = a;
    while (out > Math.PI) out -= Math.PI * 2;
    while (out < -Math.PI) out += Math.PI * 2;
    return out;
  }
}
