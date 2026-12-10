import * as THREE from 'three';
import { AudioEngine } from './AudioEngine';
import { DifficultyLevel, EnemyState } from './types';
import { EnemyHitTarget, WeaponManager } from './WeaponManager';
import { WorldManager } from './WorldManager';

export interface EnemyEntity extends EnemyHitTarget {
  kind: 'trooper' | 'raider_bike';
  mesh: THREE.Group;
  state: EnemyState;
  hp: number;
  maxHp: number;
  yaw: number;
  homeX: number;
  homeZ: number;
  patrolAngle: number;
  fireCooldown: number;
  coverTimer: number;
  alive: boolean;
  missionTag: string;
}

export class EnemyController {
  private scene: THREE.Scene;
  public enemies: EnemyEntity[] = [];
  private difficulty: DifficultyLevel = 'Veteran';
  private nextId = 1;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public setDifficulty(diff: DifficultyLevel): void {
    this.difficulty = diff;
  }

  public clearByTag(tag: string): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (this.enemies[i].missionTag === tag) {
        this.scene.remove(this.enemies[i].mesh);
        this.enemies.splice(i, 1);
      }
    }
  }

  public clearAll(): void {
    for (const e of this.enemies) {
      this.scene.remove(e.mesh);
    }
    this.enemies = [];
  }

  public spawnAmbientPatrols(world: WorldManager): void {
    this.clearByTag('ambient');
    // Spawn hostile Raider squads in Military, Industrial, and Desert enemy camps
    const camps = [
      { x: 295, z: 275, count: 4, bikes: 1 },
      { x: -290, z: 255, count: 4, bikes: 1 },
      { x: 330, z: -220, count: 3, bikes: 1 },
    ];
    for (const c of camps) {
      for (let i = 0; i < c.count; i++) {
        const ang = (i / c.count) * Math.PI * 2;
        this.spawnEnemy(
          'trooper',
          c.x + Math.cos(ang) * 14,
          c.z + Math.sin(ang) * 14,
          world,
          'ambient',
        );
      }
      for (let b = 0; b < c.bikes; b++) {
        this.spawnEnemy('raider_bike', c.x + 18, c.z - 15, world, 'ambient');
      }
    }
  }

  public spawnSquadAround(
    cx: number,
    cz: number,
    count: number,
    world: WorldManager,
    missionTag: string,
    includeBikes = true,
  ): void {
    const bikeCount = includeBikes ? Math.max(1, Math.floor(count / 4)) : 0;
    const footCount = count - bikeCount;
    for (let i = 0; i < footCount; i++) {
      const ang = (i / Math.max(1, footCount)) * Math.PI * 2;
      const dist = 12 + (i % 3) * 8;
      this.spawnEnemy(
        'trooper',
        cx + Math.cos(ang) * dist,
        cz + Math.sin(ang) * dist,
        world,
        missionTag,
      );
    }
    for (let b = 0; b < bikeCount; b++) {
      const ang = (b / Math.max(1, bikeCount)) * Math.PI * 2 + 0.5;
      this.spawnEnemy(
        'raider_bike',
        cx + Math.cos(ang) * 26,
        cz + Math.sin(ang) * 26,
        world,
        missionTag,
      );
    }
  }

  public spawnEnemy(
    kind: 'trooper' | 'raider_bike',
    x: number,
    z: number,
    world: WorldManager,
    missionTag: string,
  ): EnemyEntity {
    const id = `enemy_${this.nextId++}`;
    const y = world.groundHeightAt(x, z);
    const mesh = new THREE.Group();
    mesh.position.set(x, y, z);

    const armorMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.6, metalness: 0.3 });
    const raiderRed = new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.4,
      roughness: 0.45,
    });
    const visorMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.5,
    });

    if (kind === 'trooper') {
      const legs = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.85, 0.25), armorMat);
      legs.position.y = 0.42;
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.62, 0.32), raiderRed);
      torso.position.y = 1.15;
      torso.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), armorMat);
      head.position.y = 1.64;
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.14), visorMat);
      visor.position.set(0, 1.65, 0.13);
      const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.72), armorMat);
      rifle.position.set(0.28, 1.15, 0.32);
      mesh.add(legs, torso, head, visor, rifle);
    } else {
      // Raider combat motorcycle + rider
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.45, 1.85), raiderRed);
      chassis.position.y = 0.65;
      chassis.castShadow = true;
      const wheelGeo = new THREE.TorusGeometry(0.32, 0.09, 8, 16);
      const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
      const fw = new THREE.Mesh(wheelGeo, wheelMat);
      fw.rotation.y = Math.PI / 2;
      fw.position.set(0, 0.4, 0.78);
      const rw = new THREE.Mesh(wheelGeo, wheelMat);
      rw.rotation.y = Math.PI / 2;
      rw.position.set(0, 0.4, -0.78);
      const rider = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.85, 0.35), armorMat);
      rider.position.set(0, 1.25, -0.1);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.18), visorMat);
      visor.position.set(0, 1.66, 0.12);
      mesh.add(chassis, fw, rw, rider, visor);
    }

    // Subtle health bar overhead
    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 0.12),
      new THREE.MeshBasicMaterial({ color: 0x18181b, side: THREE.DoubleSide }),
    );
    hpBg.position.y = kind === 'trooper' ? 2.15 : 2.3;
    const hpFill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.06, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide }),
    );
    hpFill.position.set(0, 0, 0.01);
    hpBg.add(hpFill);
    mesh.add(hpBg);

    this.scene.add(mesh);

    const diffMult = this.difficulty === 'Rookie' ? 0.75 : this.difficulty === 'Apex' ? 1.35 : 1.0;
    const baseHp = kind === 'trooper' ? 85 : 155;

    const entity: EnemyEntity = {
      id,
      kind,
      mesh,
      position: mesh.position,
      radius: kind === 'trooper' ? 0.95 : 1.35,
      height: kind === 'trooper' ? 1.85 : 1.9,
      state: EnemyState.PATROL,
      hp: baseHp * diffMult,
      maxHp: baseHp * diffMult,
      yaw: Math.random() * Math.PI * 2,
      homeX: x,
      homeZ: z,
      patrolAngle: Math.random() * Math.PI * 2,
      fireCooldown: 0.8 + Math.random(),
      coverTimer: 0,
      alive: true,
      missionTag,
      isAlive: () => entity.alive,
      takeDamage: (dmg: number) => {
        if (!entity.alive) return;
        entity.hp -= dmg;
        const ratio = Math.max(0.01, entity.hp / entity.maxHp);
        hpFill.scale.x = ratio;
        hpFill.position.x = -(1 - ratio) * 0.53;
        if (entity.state === EnemyState.PATROL) {
          entity.state = EnemyState.PURSUE;
        }
        if (entity.hp <= 0) {
          entity.alive = false;
          this.scene.remove(entity.mesh);
        }
      },
    };

    this.enemies.push(entity);
    return entity;
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    playerInSafeZone: boolean,
    world: WorldManager,
    weapons: WeaponManager,
    audio: AudioEngine,
    cameraPos: THREE.Vector3,
    onEnemyKilled: (enemy: EnemyEntity) => void,
  ): void {
    const diffDmg = this.difficulty === 'Rookie' ? 0.65 : this.difficulty === 'Apex' ? 1.45 : 1.0;
    const diffRate = this.difficulty === 'Rookie' ? 1.35 : this.difficulty === 'Apex' ? 0.75 : 1.0;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) {
        weapons.spawnExplosion(e.position.x, e.position.y, e.position.z, e.kind === 'raider_bike' ? 4.2 : 1.8, 0xef4444);
        onEnemyKilled(e);
        this.enemies.splice(i, 1);
        continue;
      }

      const dx = playerPos.x - e.position.x;
      const dz = playerPos.z - e.position.z;
      const dist = Math.hypot(dx, dz);
      const detectRange = e.missionTag === 'ambient' ? 78 : 145;
      const attackRange = e.kind === 'raider_bike' ? 72 : 62;

      // Billboard overhead health bar toward camera
      const hpBar = e.mesh.children[e.mesh.children.length - 1];
      if (hpBar) {
        hpBar.lookAt(cameraPos);
      }

      // FSM state transitions
      if (playerInSafeZone) {
        e.state = EnemyState.RETREAT;
      } else if (e.hp < e.maxHp * 0.22 && e.kind === 'trooper') {
        e.state = EnemyState.TAKE_COVER;
      } else if (dist <= attackRange) {
        e.state = EnemyState.ATTACK;
      } else if (dist <= detectRange) {
        e.state = e.state === EnemyState.PATROL ? EnemyState.DETECT : EnemyState.PURSUE;
      } else {
        e.state = EnemyState.PATROL;
      }

      let moveSpeed = 0;
      let targetYaw = e.yaw;

      switch (e.state) {
        case EnemyState.PATROL: {
          e.patrolAngle += dt * 0.45;
          const px = e.homeX + Math.cos(e.patrolAngle) * 10;
          const pz = e.homeZ + Math.sin(e.patrolAngle) * 10;
          targetYaw = Math.atan2(px - e.position.x, pz - e.position.z);
          moveSpeed = e.kind === 'raider_bike' ? 14 : 3.2;
          break;
        }
        case EnemyState.DETECT:
        case EnemyState.PURSUE: {
          targetYaw = Math.atan2(dx, dz);
          moveSpeed = e.kind === 'raider_bike' ? 24 : 6.2;
          break;
        }
        case EnemyState.TAKE_COVER: {
          // Strafe sideways away from player
          targetYaw = Math.atan2(dx, dz) + Math.PI * 0.6;
          moveSpeed = 5.5;
          break;
        }
        case EnemyState.ATTACK: {
          targetYaw = Math.atan2(dx, dz);
          if (e.kind === 'raider_bike') {
            // Orbit around player at combat distance
            targetYaw += dist < 24 ? 1.25 : 0.45;
            moveSpeed = 20;
          } else {
            // Slight strafe while shooting
            moveSpeed = Math.sin(performance.now() * 0.002 + i) * 2.5;
          }
          break;
        }
        case EnemyState.RETREAT: {
          targetYaw = Math.atan2(e.homeX - e.position.x, e.homeZ - e.position.z);
          moveSpeed = e.kind === 'raider_bike' ? 18 : 5;
          break;
        }
      }

      e.yaw = targetYaw;
      if (Math.abs(moveSpeed) > 0.1) {
        const nx = e.position.x + Math.sin(e.yaw) * moveSpeed * dt;
        const nz = e.position.z + Math.cos(e.yaw) * moveSpeed * dt;
        const col = world.resolveCircleCollision(nx, nz, e.radius);
        e.position.x = col.x;
        e.position.z = col.z;
      }
      e.position.y = world.groundHeightAt(e.position.x, e.position.z);
      e.mesh.rotation.y = Math.atan2(dx, dz);

      // Firing logic
      e.fireCooldown -= dt;
      if ((e.state === EnemyState.ATTACK || e.state === EnemyState.TAKE_COVER) && e.fireCooldown <= 0 && dist < 85 && !playerInSafeZone) {
        e.fireCooldown = (e.kind === 'raider_bike' ? 0.65 : 1.05) * diffRate;
        const origin = new THREE.Vector3(e.position.x, e.position.y + 1.35, e.position.z);
        const target = new THREE.Vector3(
          playerPos.x + (Math.random() - 0.5) * 1.4,
          playerPos.y + 1.05 + (Math.random() - 0.5) * 0.6,
          playerPos.z + (Math.random() - 0.5) * 1.4,
        );
        const dir = target.sub(origin).normalize();
        weapons.fireAIProjectile(
          origin,
          dir,
          (e.kind === 'raider_bike' ? 9 : 7) * diffDmg,
          125,
          '#ef4444',
          false,
        );
        audio.playGunshot('Assault Rifle', true);
      }
    }
  }
}
