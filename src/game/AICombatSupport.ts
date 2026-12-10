import * as THREE from 'three';
import { AudioEngine } from './AudioEngine';
import { EnemyEntity } from './EnemyController';
import { WeaponManager } from './WeaponManager';

export class AICombatSupport {
  private fireCooldown = 0;
  public currentAimYaw = 0;
  public currentAimPitch = 0;
  public activeTargetId: string | null = null;

  public update(
    dt: number,
    companionPos: THREE.Vector3,
    defaultYaw: number,
    inSafeZone: boolean,
    enemies: EnemyEntity[],
    weapons: WeaponManager,
    audio: AudioEngine,
  ): { isFiring: boolean; targetFound: boolean } {
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);

    // Never fire inside safe zones or at friendly traffic
    if (inSafeZone) {
      this.activeTargetId = null;
      this.currentAimYaw = this.dampAngle(this.currentAimYaw, defaultYaw, 7, dt);
      this.currentAimPitch = THREE.MathUtils.damp(this.currentAimPitch, 0, 7, dt);
      return { isFiring: false, targetFound: false };
    }

    let bestTarget: EnemyEntity | null = null;
    let bestDist = 110;

    for (const e of enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.position.x - companionPos.x, e.position.z - companionPos.z);
      if (d < bestDist) {
        bestDist = d;
        bestTarget = e;
      }
    }

    if (!bestTarget) {
      this.activeTargetId = null;
      this.currentAimYaw = this.dampAngle(this.currentAimYaw, defaultYaw, 6, dt);
      this.currentAimPitch = THREE.MathUtils.damp(this.currentAimPitch, 0, 6, dt);
      return { isFiring: false, targetFound: false };
    }

    this.activeTargetId = bestTarget.id;
    const dx = bestTarget.position.x - companionPos.x;
    const dy = bestTarget.position.y + 1.15 - (companionPos.y + 1.35);
    const dz = bestTarget.position.z - companionPos.z;
    const horiz = Math.max(0.1, Math.hypot(dx, dz));

    const targetYaw = Math.atan2(dx, dz);
    const targetPitch = -Math.atan2(dy, horiz);

    this.currentAimYaw = this.dampAngle(this.currentAimYaw, targetYaw, 14, dt);
    this.currentAimPitch = THREE.MathUtils.damp(this.currentAimPitch, targetPitch, 14, dt);

    if (this.fireCooldown <= 0) {
      this.fireCooldown = 0.24;
      const origin = new THREE.Vector3(companionPos.x, companionPos.y + 1.38, companionPos.z);
      const dir = new THREE.Vector3(
        dx + (Math.random() - 0.5) * 1.1,
        dy + (Math.random() - 0.5) * 0.4,
        dz + (Math.random() - 0.5) * 1.1,
      ).normalize();

      weapons.fireAIProjectile(origin, dir, 19, 230, '#38bdf8', true);
      audio.playGunshot('Assault Rifle', true);
      return { isFiring: true, targetFound: true };
    }

    return { isFiring: false, targetFound: true };
  }

  private dampAngle(current: number, target: number, lambda: number, dt: number): number {
    let diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * (1 - Math.exp(-lambda * dt));
  }
}
