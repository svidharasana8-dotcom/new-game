import * as THREE from 'three';
import { AudioEngine } from './AudioEngine';
import { MISSIONS } from './data';
import { EnemyController } from './EnemyController';
import { GameMode, MissionDef } from './types';
import { WorldManager } from './WorldManager';

export interface MissionOutcome {
  completed: boolean;
  failed: boolean;
  title: string;
  subtitle: string;
  rewardCredits: number;
  timeTakenSec?: number;
  waveReached?: number;
}

export class MissionManager {
  private scene: THREE.Scene;
  public activeMission: MissionDef | null = null;
  public progressText = 'Explore the open world or pick a mission.';
  public timerSec: number | null = null;
  public survivalWave = 0;
  private checkpointIndex = 0;
  private missionElapsed = 0;

  private beaconGroup: THREE.Group;
  private beaconRing: THREE.Mesh;
  private beaconBeam: THREE.Mesh;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.beaconGroup = new THREE.Group();
    this.beaconRing = new THREE.Mesh(
      new THREE.RingGeometry(4.2, 5.2, 32),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
    );
    this.beaconRing.rotation.x = -Math.PI / 2;
    this.beaconRing.position.y = 0.25;

    this.beaconBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 1.4, 48, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.24, side: THREE.DoubleSide }),
    );
    this.beaconBeam.position.y = 24;
    this.beaconGroup.add(this.beaconRing, this.beaconBeam);
    this.beaconGroup.visible = false;
    this.scene.add(this.beaconGroup);
  }

  public startMission(
    missionId: string,
    world: WorldManager,
    enemies: EnemyController,
  ): MissionDef {
    const def = MISSIONS.find((m) => m.id === missionId) || MISSIONS[0];
    this.activeMission = def;
    this.checkpointIndex = 0;
    this.missionElapsed = 0;
    this.survivalWave = def.mode === GameMode.SURVIVAL ? 1 : 0;
    this.timerSec = def.timeLimitSec ?? null;

    enemies.clearByTag('mission');

    if (def.mode === GameMode.FREE_ROAM) {
      this.progressText = 'Free Roam: Explore biomes, fight Raiders, or set a Map Waypoint (M).';
      this.beaconGroup.visible = false;
      return def;
    }

    if (def.mode === GameMode.TIME_TRIAL || def.mode === GameMode.VEHICLE_COLLECTION) {
      const cp = def.checkpoints?.[0] || { x: def.targetX, z: def.targetZ };
      this.moveBeacon(cp.x, cp.z, world, def.mode === GameMode.TIME_TRIAL ? 0x38bdf8 : 0x10b981);
      if (def.enemyCount > 0 && def.checkpoints) {
        for (const c of def.checkpoints) {
          enemies.spawnSquadAround(c.x, c.z, Math.ceil(def.enemyCount / def.checkpoints.length), world, 'mission', false);
        }
      }
      this.progressText =
        def.mode === GameMode.TIME_TRIAL
          ? `Checkpoint 1 / ${def.checkpoints?.length ?? 1}`
          : `Cache 1 / ${def.checkpoints?.length ?? 1} — Recover prototype parts`;
    } else if (def.mode === GameMode.SURVIVAL) {
      this.moveBeacon(def.targetX, def.targetZ, world, 0xef4444);
      enemies.spawnSquadAround(def.targetX, def.targetZ, def.enemyCount, world, 'mission', true);
      this.progressText = `Wave 1 — Neutralize incoming Raider forces`;
    } else {
      // Story, Moto Combat, AI Companion Escort, Enemy Territory
      this.moveBeacon(def.targetX, def.targetZ, world, 0xef4444);
      enemies.spawnSquadAround(def.targetX, def.targetZ, def.enemyCount, world, 'mission', true);
      this.progressText = `${def.title}: Eliminate ${def.enemyCount} hostiles at target sector`;
    }

    return def;
  }

  private moveBeacon(x: number, z: number, world: WorldManager, colorHex: number): void {
    const y = world.groundHeightAt(x, z);
    this.beaconGroup.position.set(x, y, z);
    (this.beaconRing.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
    (this.beaconBeam.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
    this.beaconGroup.visible = true;
  }

  public getObjectiveTarget(): { x: number; z: number } | null {
    if (!this.activeMission || this.activeMission.mode === GameMode.FREE_ROAM) return null;
    if (this.activeMission.checkpoints && this.activeMission.checkpoints[this.checkpointIndex]) {
      return this.activeMission.checkpoints[this.checkpointIndex];
    }
    return { x: this.activeMission.targetX, z: this.activeMission.targetZ };
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    world: WorldManager,
    enemies: EnemyController,
    audio: AudioEngine,
  ): MissionOutcome | null {
    if (!this.activeMission || this.activeMission.mode === GameMode.FREE_ROAM) return null;

    this.missionElapsed += dt;
    this.beaconRing.rotation.z += dt * 1.4;

    if (this.timerSec !== null) {
      this.timerSec -= dt;
      if (this.timerSec <= 0) {
        const failedMission = this.activeMission;
        this.activeMission = MISSIONS[0];
        this.beaconGroup.visible = false;
        this.timerSec = null;
        return {
          completed: false,
          failed: true,
          title: 'Mission Failed',
          subtitle: `${failedMission.title} — Time expired.`,
          rewardCredits: 0,
        };
      }
    }

    const missionEnemies = enemies.enemies.filter((e) => e.missionTag === 'mission' && e.alive);

    if (
      this.activeMission.mode === GameMode.TIME_TRIAL ||
      this.activeMission.mode === GameMode.VEHICLE_COLLECTION
    ) {
      const cps = this.activeMission.checkpoints || [{ x: this.activeMission.targetX, z: this.activeMission.targetZ }];
      const curr = cps[this.checkpointIndex];
      if (curr) {
        const d = Math.hypot(playerPos.x - curr.x, playerPos.z - curr.z);
        if (d < 9.5) {
          audio.playPickup();
          this.checkpointIndex += 1;
          if (this.checkpointIndex >= cps.length) {
            const done = this.activeMission;
            this.activeMission = MISSIONS[0];
            this.beaconGroup.visible = false;
            this.timerSec = null;
            return {
              completed: true,
              failed: false,
              title: 'Mission Complete',
              subtitle: `${done.title} cleared in ${this.missionElapsed.toFixed(1)}s`,
              rewardCredits: done.rewardCredits,
              timeTakenSec: this.missionElapsed,
            };
          } else {
            const next = cps[this.checkpointIndex];
            this.moveBeacon(
              next.x,
              next.z,
              world,
              this.activeMission.mode === GameMode.TIME_TRIAL ? 0x38bdf8 : 0x10b981,
            );
            this.progressText =
              this.activeMission.mode === GameMode.TIME_TRIAL
                ? `Checkpoint ${this.checkpointIndex + 1} / ${cps.length}`
                : `Cache ${this.checkpointIndex + 1} / ${cps.length} — Recover prototype parts`;
          }
        }
      }
      return null;
    }

    if (this.activeMission.mode === GameMode.SURVIVAL) {
      this.progressText = `Wave ${this.survivalWave} — ${missionEnemies.length} hostiles remaining`;
      if (missionEnemies.length === 0) {
        this.survivalWave += 1;
        const waveCount = 5 + this.survivalWave * 2;
        enemies.spawnSquadAround(playerPos.x, playerPos.z, waveCount, world, 'mission', true);
        audio.playPickup();
        return {
          completed: false,
          failed: false,
          title: `Wave ${this.survivalWave - 1} Cleared`,
          subtitle: `+350 CR bonus · Wave ${this.survivalWave} incoming!`,
          rewardCredits: 350,
          waveReached: this.survivalWave - 1,
        };
      }
      return null;
    }

    // Combat / Story / AI Companion / Enemy Territory
    this.progressText = `${this.activeMission.title}: ${missionEnemies.length} hostiles left`;
    if (missionEnemies.length === 0) {
      const done = this.activeMission;
      this.activeMission = MISSIONS[0];
      this.beaconGroup.visible = false;
      return {
        completed: true,
        failed: false,
        title: 'Objective Neutralized',
        subtitle: `${done.title} — +${done.rewardCredits} Credits awarded`,
        rewardCredits: done.rewardCredits,
      };
    }

    return null;
  }
}
