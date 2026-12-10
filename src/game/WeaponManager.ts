import * as THREE from 'three';
import { AudioEngine } from './AudioEngine';
import { WEAPONS } from './data';
import { SaveData, WeaponSpec, WeaponState } from './types';
import { WorldManager } from './WorldManager';

export interface Projectile {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  damage: number;
  rangeLeft: number;
  fromPlayerTeam: boolean; // true = player or AI companion, false = enemy
  splashRadius: number;
  life: number;
}

interface ExplosionEffect {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

export interface EnemyHitTarget {
  id: string;
  position: THREE.Vector3;
  radius: number;
  height: number;
  takeDamage: (dmg: number, fromPos: THREE.Vector3) => void;
  isAlive: () => boolean;
}

export class WeaponManager {
  private scene: THREE.Scene;
  public activeSlot = 2;
  public weaponStates: Record<string, WeaponState>;
  public projectiles: Projectile[] = [];
  private explosions: ExplosionEffect[] = [];

  private fireCooldown = 0;
  public isReloading = false;
  public reloadTimer = 0;
  public reloadDuration = 1.5;
  public hitMarkerTimer = 0;

  private projGeo = new THREE.BoxGeometry(0.08, 0.08, 1.35);
  private expGeo = new THREE.SphereGeometry(1, 12, 10);

  constructor(scene: THREE.Scene, saveData: SaveData) {
    this.scene = scene;
    this.activeSlot = saveData.activeWeaponSlot;
    this.weaponStates = JSON.parse(JSON.stringify(saveData.weapons)) as Record<string, WeaponState>;
  }

  public syncFromSave(saveData: SaveData): void {
    this.activeSlot = saveData.activeWeaponSlot;
    for (const w of WEAPONS) {
      const saved = saveData.weapons[w.id];
      if (!saved) continue;
      if (!this.weaponStates[w.id]) {
        this.weaponStates[w.id] = { ...saved };
      } else {
        this.weaponStates[w.id].upgradeLevel = saved.upgradeLevel;
        this.weaponStates[w.id].finishColor = saved.finishColor;
        this.weaponStates[w.id].unlocked = saved.unlocked;
      }
    }
  }

  public getActiveSpec(): WeaponSpec {
    return WEAPONS.find((w) => w.slot === this.activeSlot) || WEAPONS[0];
  }

  public getActiveState(): WeaponState {
    const spec = this.getActiveSpec();
    return this.weaponStates[spec.id];
  }

  public switchSlot(slot: number): void {
    if (slot < 1 || slot > WEAPONS.length) return;
    if (this.activeSlot === slot) return;
    this.activeSlot = slot;
    this.isReloading = false;
    this.reloadTimer = 0;
  }

  public startReload(audio: AudioEngine): void {
    const spec = this.getActiveSpec();
    const state = this.getActiveState();
    const effectiveMag = spec.magSize + state.upgradeLevel * Math.max(1, Math.round(spec.magSize * 0.2));
    if (this.isReloading || state.ammoInMag >= effectiveMag || state.reserveAmmo <= 0) return;
    this.isReloading = true;
    this.reloadDuration = spec.reloadTime;
    this.reloadTimer = spec.reloadTime;
    audio.playReload();
  }

  public refillAllAmmo(): void {
    for (const spec of WEAPONS) {
      const state = this.weaponStates[spec.id];
      if (!state) continue;
      const effectiveMag = spec.magSize + state.upgradeLevel * Math.max(1, Math.round(spec.magSize * 0.2));
      state.ammoInMag = effectiveMag;
      state.reserveAmmo = spec.reserveMax;
    }
  }

  public tryFirePlayer(
    origin: THREE.Vector3,
    aimDir: THREE.Vector3,
    audio: AudioEngine,
    isAiming: boolean,
  ): boolean {
    if (this.fireCooldown > 0 || this.isReloading) return false;
    const spec = this.getActiveSpec();
    const state = this.getActiveState();

    if (state.ammoInMag <= 0) {
      this.startReload(audio);
      return false;
    }

    const rateMult = 1 + state.upgradeLevel * 0.1;
    const dmgMult = 1 + state.upgradeLevel * 0.15;
    this.fireCooldown = 1 / (spec.fireRate * rateMult);
    state.ammoInMag -= 1;

    const spread = spec.spread * (isAiming ? 0.45 : 1.0);
    for (let i = 0; i < spec.pellets; i++) {
      const dir = aimDir.clone();
      dir.x += (Math.random() - 0.5) * spread;
      dir.y += (Math.random() - 0.5) * spread;
      dir.z += (Math.random() - 0.5) * spread;
      dir.normalize();

      this.spawnProjectile(
        origin,
        dir,
        spec.projectileSpeed,
        spec.damage * dmgMult,
        spec.range,
        spec.color,
        true,
        spec.id === 'helios_rail' ? 5.5 : 0,
      );
    }

    audio.playGunshot(spec.category, false);
    if (state.ammoInMag === 0 && state.reserveAmmo > 0) {
      this.startReload(audio);
    }
    return true;
  }

  public fireAIProjectile(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    damage: number,
    speed: number,
    colorHex: string,
    fromPlayerTeam: boolean,
  ): void {
    this.spawnProjectile(origin, dir, speed, damage, 160, colorHex, fromPlayerTeam, 0);
  }

  private spawnProjectile(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    speed: number,
    damage: number,
    range: number,
    colorHex: string,
    fromPlayerTeam: boolean,
    splashRadius: number,
  ): void {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    const mesh = new THREE.Mesh(this.projGeo, mat);
    mesh.position.copy(origin);
    mesh.lookAt(origin.x + dir.x, origin.y + dir.y, origin.z + dir.z);
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      pos: origin.clone(),
      vel: dir.clone().multiplyScalar(speed),
      damage,
      rangeLeft: range,
      fromPlayerTeam,
      splashRadius,
      life: 2.2,
    });
  }

  public spawnExplosion(x: number, y: number, z: number, maxScale = 6.5, colorHex = 0xf97316): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.expGeo, mat);
    mesh.position.set(x, y + 0.5, z);
    mesh.scale.setScalar(0.4);
    this.scene.add(mesh);
    this.explosions.push({ mesh, life: 0.45, maxLife: 0.45, maxScale });
  }

  public update(
    dt: number,
    world: WorldManager,
    enemies: EnemyHitTarget[],
    playerPos: THREE.Vector3,
    onPlayerHit: (dmg: number) => void,
    audio: AudioEngine,
  ): void {
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.hitMarkerTimer > 0) this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);

    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const spec = this.getActiveSpec();
        const state = this.getActiveState();
        const effectiveMag = spec.magSize + state.upgradeLevel * Math.max(1, Math.round(spec.magSize * 0.2));
        const needed = effectiveMag - state.ammoInMag;
        const load = Math.min(needed, state.reserveAmmo);
        state.ammoInMag += load;
        state.reserveAmmo -= load;
        this.isReloading = false;
      }
    }

    // Update projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const stepDist = p.vel.length() * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      p.rangeLeft -= stepDist;
      p.life -= dt;

      let remove = p.rangeLeft <= 0 || p.life <= 0;

      // Ground hit
      if (!remove && p.pos.y <= world.groundHeightAt(p.pos.x, p.pos.z)) {
        remove = true;
        if (p.splashRadius > 0) {
          this.handleSplashDamage(p.pos, p.splashRadius, p.damage, enemies, audio);
        }
      }

      // World collider hit
      if (!remove) {
        for (let cIdx = 0; cIdx < world.colliders.length; cIdx++) {
          const c = world.colliders[cIdx];
          if (
            p.pos.x >= c.minX &&
            p.pos.x <= c.maxX &&
            p.pos.z >= c.minZ &&
            p.pos.z <= c.maxZ &&
            p.pos.y <= world.groundHeightAt(p.pos.x, p.pos.z) + c.height
          ) {
            remove = true;
            if (p.splashRadius > 0) {
              this.handleSplashDamage(p.pos, p.splashRadius, p.damage, enemies, audio);
            }
            break;
          }
        }
      }

      if (!remove && p.fromPlayerTeam) {
        // Check explosive barrels
        for (const b of world.barrels) {
          if (b.exploded) continue;
          if (
            Math.hypot(p.pos.x - b.x, p.pos.z - b.z) < 1.1 &&
            p.pos.y >= b.y &&
            p.pos.y <= b.y + 2.0
          ) {
            b.hp -= p.damage;
            remove = true;
            this.hitMarkerTimer = 0.14;
            if (b.hp <= 0) {
              b.exploded = true;
              b.respawnTimer = 45;
              b.mesh.visible = false;
              this.handleSplashDamage(new THREE.Vector3(b.x, b.y + 1, b.z), 12, 130, enemies, audio);
            }
            break;
          }
        }

        // Check enemies
        if (!remove) {
          for (const e of enemies) {
            if (!e.isAlive()) continue;
            const dx = p.pos.x - e.position.x;
            const dz = p.pos.z - e.position.z;
            if (
              dx * dx + dz * dz < e.radius * e.radius &&
              p.pos.y >= e.position.y - 0.2 &&
              p.pos.y <= e.position.y + e.height + 0.4
            ) {
              e.takeDamage(p.damage, playerPos);
              this.hitMarkerTimer = 0.16;
              audio.playHitMarker();
              if (p.splashRadius > 0) {
                this.handleSplashDamage(p.pos, p.splashRadius, p.damage * 0.7, enemies, audio);
              }
              remove = true;
              break;
            }
          }
        }
      } else if (!remove && !p.fromPlayerTeam) {
        // Enemy projectile hitting player/bike
        const dx = p.pos.x - playerPos.x;
        const dz = p.pos.z - playerPos.z;
        if (dx * dx + dz * dz < 1.5 * 1.5 && Math.abs(p.pos.y - (playerPos.y + 1.0)) < 1.5) {
          onPlayerHit(p.damage);
          remove = true;
        }
      }

      if (remove) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.projectiles.splice(i, 1);
      }
    }

    // Update explosions
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const ex = this.explosions[i];
      ex.life -= dt;
      const t = 1 - Math.max(0, ex.life / ex.maxLife);
      ex.mesh.scale.setScalar(0.5 + t * ex.maxScale);
      (ex.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.88;
      if (ex.life <= 0) {
        this.scene.remove(ex.mesh);
        (ex.mesh.material as THREE.Material).dispose();
        this.explosions.splice(i, 1);
      }
    }
  }

  private handleSplashDamage(
    center: THREE.Vector3,
    radius: number,
    maxDamage: number,
    enemies: EnemyHitTarget[],
    audio: AudioEngine,
  ): void {
    this.spawnExplosion(center.x, center.y, center.z, radius * 0.85, 0xf97316);
    audio.playExplosion();
    for (const e of enemies) {
      if (!e.isAlive()) continue;
      const d = Math.hypot(e.position.x - center.x, e.position.z - center.z);
      if (d <= radius) {
        const falloff = 1 - d / radius;
        e.takeDamage(maxDamage * Math.max(0.3, falloff), center);
      }
    }
  }
}
