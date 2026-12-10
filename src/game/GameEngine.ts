import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AICompanionController } from './AICompanionController';
import { AudioEngine } from './AudioEngine';
import { CameraController } from './CameraController';
import { LANDMARKS, MISSIONS, WEAPONS } from './data';
import { EnemyController } from './EnemyController';
import { MissionManager } from './MissionManager';
import { PlayerController } from './PlayerController';
import { createProceduralTextures } from './ProceduralTextures';
import { ControlMode, HUDState, MinimapBlip, SaveData } from './types';
import { VehicleManager } from './VehicleManager';
import { WeaponManager } from './WeaponManager';
import { WorldManager } from './WorldManager';

const _aimOrigin = new THREE.Vector3();
const _aimDir = new THREE.Vector3();
const _muzzlePos = new THREE.Vector3();
const _playerPos = new THREE.Vector3();
const _compPos = new THREE.Vector3();

export interface EngineCallbacks {
  onHudUpdate: (hud: HUDState) => void;
  onSaveUpdate: (save: SaveData) => void;
  onOpenModal: (modal: 'map' | 'inventory' | 'garage' | 'pause') => void;
}

export class GameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private isSoftwareGl: boolean;
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  public audio: AudioEngine;
  public world: WorldManager;
  public vehicles: VehicleManager;
  public aiCompanion: AICompanionController;
  public weapons: WeaponManager;
  public enemies: EnemyController;
  public missions: MissionManager;
  public cameraCtrl: CameraController;
  public playerCtrl: PlayerController;

  private saveData: SaveData;
  private callbacks: EngineCallbacks;

  public isPlaying = false;
  public isPaused = false;
  private health = 100;
  private maxHealth = 100;
  private armor = 100;
  private maxArmor = 100;
  private kills = 0;
  private timeOfDay = 16.5;
  private damageFlashTimer = 0;
  private waypoint: { x: number; z: number } | null = null;
  private waypointBeacon: THREE.Mesh;
  private nearbyPrompt: string | null = null;
  private missionBanner: HUDState['missionBanner'] = null;
  private bannerTimer = 0;
  private onFootVerticalVel = 0;
  private onFootGrounded = true;
  private hudEmitAccumulator = 0;

  constructor(container: HTMLElement, saveData: SaveData, callbacks: EngineCallbacks) {
    this.container = container;
    this.saveData = saveData;
    this.callbacks = callbacks;
    this.timeOfDay = saveData.settings.fixedTimeOfDay;

    // Detect software WebGL (SwiftShader / llvmpipe / WARP)
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    this.scene = new THREE.Scene();

    // Procedural studio environment reflection (RoomEnvironment + PMREM)
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const textures = createProceduralTextures(maxAnisotropy);

    this.audio = new AudioEngine(saveData.settings);
    this.world = new WorldManager(this.scene, textures, this.isSoftwareGl);
    this.vehicles = new VehicleManager(this.scene, saveData, textures, this.isSoftwareGl);
    this.aiCompanion = new AICompanionController();
    this.weapons = new WeaponManager(this.scene, saveData);
    this.enemies = new EnemyController(this.scene);
    this.enemies.setDifficulty(saveData.settings.difficulty);
    this.enemies.spawnAmbientPatrols(this.world);
    this.missions = new MissionManager(this.scene);
    this.cameraCtrl = new CameraController(
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
    );
    this.playerCtrl = new PlayerController();
    this.playerCtrl.attach(this.renderer.domElement, () => this.isPlaying && !this.isPaused);

    // Custom player waypoint beacon
    this.waypointBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 1.0, 42, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.3, side: THREE.DoubleSide }),
    );
    this.waypointBeacon.visible = false;
    this.scene.add(this.waypointBeacon);

    // Spawn player motorcycle on Vanguard City main boulevard
    this.vehicles.bike.position.set(0, this.world.groundHeightAt(0, 18), 18);
    this.vehicles.bike.yaw = Math.PI; // Facing north toward city center
    this.cameraCtrl.yaw = 0;

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.cameraCtrl.camera);
    }

    window.addEventListener('resize', this.onResize);
    this.emitHud();
    this.startLoop();
  }

  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.cameraCtrl.camera.aspect = w / Math.max(1, h);
    this.cameraCtrl.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  public startGame(missionId = 'free_roam', initialRole?: ControlMode): void {
    this.audio.init();
    this.isPlaying = true;
    this.isPaused = false;
    this.health = this.maxHealth;
    this.armor = this.maxArmor;
    this.vehicles.bike.health = this.vehicles.bike.maxHealth;
    this.vehicles.bike.fuel = this.vehicles.bike.maxFuel;

    if (initialRole && initialRole !== ControlMode.ON_FOOT) {
      this.vehicles.controlMode = initialRole;
    }

    const def = this.missions.startMission(missionId, this.world, this.enemies);
    if (!initialRole) {
      this.vehicles.controlMode = def.recommendedRole;
    }
    this.showBanner(def.title, def.description, 'info', 4.5);
    this.emitHud();
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
    if (paused) {
      this.playerCtrl.resetInputs();
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    }
    this.emitHud();
  }

  public stopToMenu(): void {
    this.isPlaying = false;
    this.isPaused = false;
    this.playerCtrl.resetInputs();
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.audio.updateEngine(0, false, false, this.vehicles.bike.spec.category);
    this.emitHud();
  }

  public syncSaveData(nextSave: SaveData): void {
    this.saveData = nextSave;
    this.audio.applySettings(nextSave.settings);
    this.enemies.setDifficulty(nextSave.settings.difficulty);
    this.vehicles.syncSaveData(nextSave, this.isSoftwareGl);
    this.weapons.syncFromSave(nextSave);
    if (!nextSave.settings.autoTimeCycle) {
      this.timeOfDay = nextSave.settings.fixedTimeOfDay;
    }
    this.emitHud();
  }

  public setWaypoint(x: number, z: number): void {
    this.waypoint = { x, z };
    const y = this.world.groundHeightAt(x, z);
    this.waypointBeacon.position.set(x, y + 21, z);
    this.waypointBeacon.visible = true;
    this.aiCompanion.setDialogue('wp_set', 'Navigation pin locked. Switching to AI Driver (F) will route us there.');
    this.emitHud();
  }

  public clearWaypoint(): void {
    this.waypoint = null;
    this.waypointBeacon.visible = false;
    this.emitHud();
  }

  private showBanner(title: string, subtitle: string, type: 'info' | 'success' | 'danger', dur = 4): void {
    this.missionBanner = { title, subtitle, type };
    this.bannerTimer = dur;
  }

  private startLoop(): void {
    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(0.05, this.clock.getDelta() || 0.016);
      this.step(dt);
      this.renderer.render(this.scene, this.cameraCtrl.camera);

      if (this.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private step(dt: number): void {
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer <= 0) this.missionBanner = null;
    }
    if (this.damageFlashTimer > 0) {
      this.damageFlashTimer = Math.max(0, this.damageFlashTimer - dt);
    }

    // Idle scenic camera orbit on Main Menu
    if (!this.isPlaying) {
      const t = performance.now() * 0.00025;
      const bp = this.vehicles.bike.position;
      this.cameraCtrl.camera.position.set(
        bp.x + Math.sin(t) * 5.8,
        bp.y + 2.3,
        bp.z + Math.cos(t) * 5.8,
      );
      this.cameraCtrl.camera.lookAt(bp.x, bp.y + 1.0, bp.z);
      this.world.update(dt, this.timeOfDay, this.saveData.settings.weather, bp.x, bp.z);
      this.vehicles.updateRiders(
        dt,
        this.vehicles.bike.yaw,
        0,
        this.vehicles.bike.yaw,
        0,
        0,
        0,
        (x, z) => this.world.groundHeightAt(x, z),
      );
      return;
    }

    if (this.isPaused) return;

    // 1. Day/Night Clock
    if (this.saveData.settings.autoTimeCycle) {
      this.timeOfDay = (this.timeOfDay + dt * 0.08) % 24;
    } else {
      this.timeOfDay = this.saveData.settings.fixedTimeOfDay;
    }
    const isNight = this.timeOfDay < 6.2 || this.timeOfDay > 19.2;

    // 2. Consume discrete player triggers
    const triggers = this.playerCtrl.consumeTriggers();
    if (triggers.togglePause) {
      this.setPaused(true);
      this.callbacks.onOpenModal('pause');
      return;
    }
    if (triggers.toggleMap) {
      this.setPaused(true);
      this.callbacks.onOpenModal('map');
      return;
    }
    if (triggers.toggleInventory) {
      this.setPaused(true);
      this.callbacks.onOpenModal('inventory');
      return;
    }
    if (triggers.toggleSeatSwap) {
      this.vehicles.switchSeats(this.audio);
      if (this.vehicles.controlMode === ControlMode.AI_DRIVER_PLAYER_SHOOTER) {
        this.aiCompanion.setDialogue('took_wheel', 'I have the handlebars! Lay down fire from the rear!');
      } else {
        this.aiCompanion.setDialogue('gave_wheel', 'You are driving! I will watch our perimeter.');
      }
    }
    if (triggers.toggleMount) {
      const ok = this.vehicles.toggleMount((x, z) => this.world.groundHeightAt(x, z), this.audio);
      if (!ok) {
        this.showBanner('Too Far', 'Move closer to your motorcycle to mount.', 'info', 2);
      }
    }
    if (triggers.reload) {
      this.weapons.startReload(this.audio);
    }
    if (triggers.weaponSlot !== null) {
      this.weapons.switchSlot(triggers.weaponSlot);
      this.saveData.activeWeaponSlot = triggers.weaponSlot;
    }

    // Check interactive landmark prompts (E to open Garage when near garage)
    const activePos =
      this.vehicles.controlMode === ControlMode.ON_FOOT
        ? this.vehicles.onFootPos
        : this.vehicles.bike.position;

    this.nearbyPrompt = null;
    for (const lm of LANDMARKS) {
      const d = Math.hypot(activePos.x - lm.x, activePos.z - lm.z);
      if (lm.type === 'gas_station' && d < 14) {
        if (this.vehicles.bike.fuel < this.vehicles.bike.maxFuel * 0.99) {
          this.vehicles.bike.fuel = Math.min(this.vehicles.bike.maxFuel, this.vehicles.bike.fuel + dt * 28);
        }
        this.nearbyPrompt = 'Refueling at Gas Station...';
      } else if (lm.type === 'garage' && d < 14) {
        if (this.vehicles.bike.health < this.vehicles.bike.maxHealth) {
          this.vehicles.bike.health = Math.min(this.vehicles.bike.maxHealth, this.vehicles.bike.health + dt * 45);
        }
        this.nearbyPrompt = 'Apex Garage Bay — Bike Repaired';
      } else if (lm.type === 'safe_zone' && d < 24) {
        if (this.health < this.maxHealth) this.health = Math.min(this.maxHealth, this.health + dt * 16);
        if (this.armor < this.maxArmor) this.armor = Math.min(this.maxArmor, this.armor + dt * 12);
        this.nearbyPrompt = 'Safe Zone — Health & Armor Restored';
      }
    }

    // Loot crate pickups
    for (const lc of this.world.lootCrates) {
      if (lc.collected) continue;
      if (Math.hypot(activePos.x - lc.x, activePos.z - lc.z) < 4.5) {
        lc.collected = true;
        lc.respawnTimer = 60;
        lc.mesh.visible = false;
        this.audio.playPickup();
        this.weapons.refillAllAmmo();
        this.armor = Math.min(this.maxArmor, this.armor + 45);
        this.health = Math.min(this.maxHealth, this.health + 35);
        this.saveData.credits += 250;
        if (!this.saveData.collectedCaches.includes(lc.id)) {
          this.saveData.collectedCaches.push(lc.id);
        }
        this.callbacks.onSaveUpdate({ ...this.saveData });
        this.showBanner('Supply Cache Secured', '+250 Credits · Ammo & Armor Restored', 'success', 3.2);
      }
    }

    // 3. Camera Look Delta
    const { dx, dy } = this.playerCtrl.consumeLookDelta();
    if (dx !== 0 || dy !== 0) {
      this.cameraCtrl.addLookDelta(
        dx,
        dy,
        this.saveData.settings.mouseSensitivity,
        this.saveData.settings.invertY,
      );
    }

    // 4. AI Companion Update
    const objectiveTarget = this.missions.getObjectiveTarget() || this.waypoint;
    const inSafeZone = this.world.isInSafeZone(activePos.x, activePos.z);

    this.vehicles.companionRig.root.getWorldPosition(_compPos);
    const aiDriveOut = this.aiCompanion.update(
      dt,
      this.vehicles.controlMode,
      this.vehicles.bike.position,
      this.vehicles.bike.yaw,
      this.vehicles.bike.speed,
      _compPos,
      objectiveTarget,
      inSafeZone,
      this.vehicles.bike.fuel < this.vehicles.bike.maxFuel * 0.2,
      this.world,
      this.enemies.enemies,
      this.weapons,
      this.audio,
    );

    // Clear player waypoint once arrived
    if (this.waypoint && Math.hypot(activePos.x - this.waypoint.x, activePos.z - this.waypoint.z) < 12) {
      this.clearWaypoint();
    }

    // 5. Motorcycle or On-Foot Physics
    let steerUsed = 0;
    let onFootSpeed = 0;
    const driveIn = this.playerCtrl.getDriveInputs();

    if (this.vehicles.controlMode === ControlMode.PLAYER_DRIVER_AI_SHOOTER) {
      steerUsed = driveIn.steer;
      this.vehicles.bike.updatePhysics(
        dt,
        driveIn.throttle,
        driveIn.steer,
        driveIn.handbrake,
        driveIn.boost,
        this.world.isRoadSurface(this.vehicles.bike.position.x, this.vehicles.bike.position.z),
        this.world.groundHeightAt(this.vehicles.bike.position.x, this.vehicles.bike.position.z),
        isNight,
        (x, z, r) => this.world.resolveCircleCollision(x, z, r),
      );
    } else if (this.vehicles.controlMode === ControlMode.AI_DRIVER_PLAYER_SHOOTER && aiDriveOut) {
      steerUsed = aiDriveOut.steer;
      this.vehicles.bike.updatePhysics(
        dt,
        aiDriveOut.throttle,
        aiDriveOut.steer,
        aiDriveOut.handbrake,
        false,
        this.world.isRoadSurface(this.vehicles.bike.position.x, this.vehicles.bike.position.z),
        this.world.groundHeightAt(this.vehicles.bike.position.x, this.vehicles.bike.position.z),
        isNight,
        (x, z, r) => this.world.resolveCircleCollision(x, z, r),
      );
    } else {
      // Bike coasts safely to a stop when dismounted
      this.vehicles.bike.updatePhysics(
        dt,
        0,
        0,
        true,
        false,
        this.world.isRoadSurface(this.vehicles.bike.position.x, this.vehicles.bike.position.z),
        this.world.groundHeightAt(this.vehicles.bike.position.x, this.vehicles.bike.position.z),
        isNight,
        (x, z, r) => this.world.resolveCircleCollision(x, z, r),
      );

      // On-foot movement relative to camera yaw
      const foot = this.playerCtrl.getFootInputs();
      const moveLen = Math.hypot(foot.moveForward, foot.moveRight);
      if (moveLen > 0.05) {
        const camFwdX = -Math.sin(this.cameraCtrl.yaw);
        const camFwdZ = -Math.cos(this.cameraCtrl.yaw);
        const camRightX = Math.cos(this.cameraCtrl.yaw);
        const camRightZ = -Math.sin(this.cameraCtrl.yaw);
        const moveX = (camFwdX * foot.moveForward + camRightX * foot.moveRight) / moveLen;
        const moveZ = (camFwdZ * foot.moveForward + camRightZ * foot.moveRight) / moveLen;
        onFootSpeed = foot.sprint ? 10.5 : 6.2;

        const nextX = this.vehicles.onFootPos.x + moveX * onFootSpeed * dt;
        const nextZ = this.vehicles.onFootPos.z + moveZ * onFootSpeed * dt;
        const col = this.world.resolveCircleCollision(nextX, nextZ, 0.55);
        this.vehicles.onFootPos.x = col.x;
        this.vehicles.onFootPos.z = col.z;
      }

      this.vehicles.onFootYaw = this.cameraCtrl.yaw + Math.PI;
      const gY = this.world.groundHeightAt(this.vehicles.onFootPos.x, this.vehicles.onFootPos.z);
      if (this.onFootGrounded && foot.jump) {
        this.onFootVerticalVel = 9.5;
        this.onFootGrounded = false;
      }
      if (!this.onFootGrounded) {
        this.onFootVerticalVel -= 24 * dt;
        this.vehicles.onFootPos.y += this.onFootVerticalVel * dt;
        if (this.vehicles.onFootPos.y <= gY) {
          this.vehicles.onFootPos.y = gY;
          this.onFootVerticalVel = 0;
          this.onFootGrounded = true;
        }
      } else {
        this.vehicles.onFootPos.y = gY;
      }
    }

    // 6. Audio Engine Update
    this.audio.updateEngine(
      this.vehicles.bike.getSpeedKmh(),
      this.vehicles.controlMode !== ControlMode.ON_FOOT,
      this.vehicles.bike.isDrifting,
      this.vehicles.bike.spec.category,
    );

    // 7. Update Riders & Weapon Visuals
    const activeWepState = this.weapons.getActiveState();
    this.vehicles.playerRig.setWeaponAppearance(
      activeWepState.finishColor,
      this.vehicles.controlMode !== ControlMode.PLAYER_DRIVER_AI_SHOOTER,
    );
    this.vehicles.companionRig.setWeaponAppearance(
      '#38bdf8',
      this.vehicles.controlMode !== ControlMode.AI_DRIVER_PLAYER_SHOOTER,
    );

    this.vehicles.updateRiders(
      dt,
      this.cameraCtrl.yaw + Math.PI,
      this.cameraCtrl.pitch,
      this.aiCompanion.combat.currentAimYaw,
      this.aiCompanion.combat.currentAimPitch,
      steerUsed,
      onFootSpeed,
      (x, z) => this.world.groundHeightAt(x, z),
    );

    // 8. Camera Update
    const combatIn = this.playerCtrl.getCombatInputs();
    const activeWeapon = this.weapons.getActiveSpec();
    const lookedRecently = performance.now() - this.playerCtrl.lastMouseMoveTime < 1400;

    this.cameraCtrl.update(
      dt,
      this.vehicles.controlMode,
      this.vehicles.bike.position,
      this.vehicles.bike.yaw,
      this.vehicles.bike.getSpeedKmh(),
      this.vehicles.bike.leanAngle,
      this.vehicles.onFootPos,
      combatIn.aim,
      activeWeapon.zoomFov,
      lookedRecently,
      (x, z) => this.world.groundHeightAt(x, z),
    );

    // 9. Player Shooting (allowed in AI Driver Shooter mode, On-Foot mode, or forward-fire in Player Driver if LMB pressed!)
    if (combatIn.shoot) {
      const canShoot =
        this.vehicles.controlMode === ControlMode.AI_DRIVER_PLAYER_SHOOTER ||
        this.vehicles.controlMode === ControlMode.ON_FOOT ||
        this.vehicles.controlMode === ControlMode.PLAYER_DRIVER_AI_SHOOTER;

      if (canShoot) {
        this.cameraCtrl.getAimRay(_aimOrigin, _aimDir);
        this.vehicles.playerRig.muzzleAnchor.getWorldPosition(_muzzlePos);
        // Ray-projected aim point 85m ahead of camera so bullets hit exact crosshair target
        const targetPt = _aimOrigin.clone().addScaledVector(_aimDir, 85);
        const fireDir = targetPt.sub(_muzzlePos).normalize();

        const fired = this.weapons.tryFirePlayer(_muzzlePos, fireDir, this.audio, combatIn.aim);
        if (fired) {
          this.cameraCtrl.kickRecoil(activeWeapon.category === 'Sniper' ? 0.065 : 0.014);
        }
      }
    }

    // 10. Update World, Enemies, Projectiles, Missions
    const focus = activePos;
    this.world.update(dt, this.timeOfDay, this.saveData.settings.weather, focus.x, focus.z);

    _playerPos.copy(focus);
    this.enemies.update(
      dt,
      _playerPos,
      inSafeZone,
      this.world,
      this.weapons,
      this.audio,
      this.cameraCtrl.camera.position,
      () => {
        this.kills += 1;
        this.saveData.credits += 90;
      },
    );

    this.weapons.update(
      dt,
      this.world,
      this.enemies.enemies,
      _playerPos,
      (dmg) => this.applyPlayerDamage(dmg),
      this.audio,
    );

    const outcome = this.missions.update(dt, _playerPos, this.world, this.enemies, this.audio);
    if (outcome) {
      if (outcome.rewardCredits > 0) {
        this.saveData.credits += outcome.rewardCredits;
      }
      if (outcome.completed && this.missions.activeMission) {
        const id = MISSIONS.find((m) => m.title === outcome.title)?.id;
        if (id && !this.saveData.completedMissionIds.includes(id)) {
          this.saveData.completedMissionIds.push(id);
        }
      }
      if (outcome.waveReached && outcome.waveReached > this.saveData.bestSurvivalWave) {
        this.saveData.bestSurvivalWave = outcome.waveReached;
      }
      if (
        outcome.timeTakenSec &&
        (this.saveData.bestTimeTrialSec === null || outcome.timeTakenSec < this.saveData.bestTimeTrialSec)
      ) {
        this.saveData.bestTimeTrialSec = outcome.timeTakenSec;
      }
      this.callbacks.onSaveUpdate({ ...this.saveData });
      this.showBanner(
        outcome.title,
        outcome.subtitle,
        outcome.failed ? 'danger' : 'success',
        5.5,
      );
    }

    // Respawn ambient patrols if cleared
    if (
      this.missions.activeMission?.mode === 'FREE_ROAM' &&
      this.enemies.enemies.length < 4
    ) {
      this.enemies.spawnAmbientPatrols(this.world);
    }

    // 11. Emit HUD Snapshot at ~20Hz for crisp React UI without render overhead
    this.hudEmitAccumulator += dt;
    if (this.hudEmitAccumulator >= 0.05) {
      this.hudEmitAccumulator = 0;
      this.emitHud();
    }
  }

  private applyPlayerDamage(dmg: number): void {
    this.damageFlashTimer = 0.25;
    this.cameraCtrl.addShake(0.18, 0.16);

    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, dmg * 0.65);
      this.armor -= absorbed;
      dmg -= absorbed;
    }

    this.health -= dmg;
    if (this.vehicles.controlMode !== ControlMode.ON_FOOT) {
      this.vehicles.bike.health = Math.max(20, this.vehicles.bike.health - dmg * 0.45);
    }

    if (this.health <= 0) {
      // Respawn safely at nearest Safe Zone without losing progress
      const safe = this.world.getNearestSafeZone(
        this.vehicles.bike.position.x,
        this.vehicles.bike.position.z,
      );
      const sx = safe ? safe.x : -35;
      const sz = safe ? safe.z : -35;
      const sy = this.world.groundHeightAt(sx, sz);
      this.vehicles.bike.position.set(sx, sy, sz);
      this.vehicles.bike.speed = 0;
      this.vehicles.bike.health = this.vehicles.bike.maxHealth;
      this.vehicles.bike.fuel = this.vehicles.bike.maxFuel;
      this.vehicles.controlMode = ControlMode.PLAYER_DRIVER_AI_SHOOTER;
      this.health = this.maxHealth;
      this.armor = this.maxArmor * 0.5;
      this.showBanner(
        'Emergency Extraction',
        `Recovered to ${safe?.name || 'Safe Zone'}. Health & motorcycle restored.`,
        'danger',
        4.5,
      );
    }
  }

  private emitHud(): void {
    const activePos =
      this.vehicles.controlMode === ControlMode.ON_FOOT
        ? this.vehicles.onFootPos
        : this.vehicles.bike.position;

    const blips: MinimapBlip[] = [];
    for (const e of this.enemies.enemies) {
      if (e.alive) blips.push({ x: e.position.x, z: e.position.z, type: 'enemy' });
    }
    for (const lm of LANDMARKS) {
      if (lm.type === 'gas_station') blips.push({ x: lm.x, z: lm.z, type: 'gas', label: lm.name });
      else if (lm.type === 'garage') blips.push({ x: lm.x, z: lm.z, type: 'garage', label: lm.name });
      else if (lm.type === 'safe_zone') blips.push({ x: lm.x, z: lm.z, type: 'safe', label: lm.name });
      else if (lm.type === 'loot') blips.push({ x: lm.x, z: lm.z, type: 'loot', label: lm.name });
    }
    const objTarget = this.missions.getObjectiveTarget();
    if (objTarget) {
      blips.push({ x: objTarget.x, z: objTarget.z, type: 'objective', label: 'Objective' });
    }
    if (this.waypoint) {
      blips.push({ x: this.waypoint.x, z: this.waypoint.z, type: 'waypoint', label: 'Waypoint' });
    }

    const activeSpec = this.weapons.getActiveSpec();
    const activeState = this.weapons.getActiveState();
    const combatIn = this.playerCtrl.getCombatInputs();

    const hud: HUDState = {
      isPlaying: this.isPlaying,
      isPaused: this.isPaused,
      controlMode: this.vehicles.controlMode,
      aiState: this.aiCompanion.state,
      aiDialogue: this.aiCompanion.dialogue,
      health: Math.round(this.health),
      maxHealth: this.maxHealth,
      armor: Math.round(this.armor),
      maxArmor: this.maxArmor,
      bikeHealth: Math.round(this.vehicles.bike.health),
      bikeMaxHealth: Math.round(this.vehicles.bike.maxHealth),
      fuel: this.vehicles.bike.fuel,
      maxFuel: this.vehicles.bike.maxFuel,
      speedKmh: this.vehicles.bike.getSpeedKmh(),
      isDrifting: this.vehicles.bike.isDrifting,
      isWheelie: this.vehicles.bike.isWheelie,
      isAiming: combatIn.aim,
      isReloading: this.weapons.isReloading,
      reloadProgress: this.weapons.isReloading
        ? 1 - this.weapons.reloadTimer / Math.max(0.1, this.weapons.reloadDuration)
        : 0,
      activeWeapon: activeSpec,
      activeWeaponState: { ...activeState },
      allWeapons: WEAPONS.map((w) => ({ spec: w, state: { ...this.weapons.weaponStates[w.id] } })),
      playerPos: { x: activePos.x, y: activePos.y, z: activePos.z },
      playerYaw:
        this.vehicles.controlMode === ControlMode.PLAYER_DRIVER_AI_SHOOTER
          ? this.vehicles.bike.yaw
          : this.cameraCtrl.yaw + Math.PI,
      bikePos: {
        x: this.vehicles.bike.position.x,
        y: this.vehicles.bike.position.y,
        z: this.vehicles.bike.position.z,
      },
      currentRegion: this.world.getRegionAt(activePos.x, activePos.z),
      activeMission: this.missions.activeMission,
      missionProgressText: this.missions.progressText,
      missionTimerSec: this.missions.timerSec,
      survivalWave: this.missions.survivalWave,
      enemiesRemaining: this.enemies.enemies.filter((e) => e.alive).length,
      kills: this.kills,
      credits: this.saveData.credits,
      timeOfDay: this.timeOfDay,
      weather: this.saveData.settings.weather,
      waypoint: this.waypoint,
      nearbyPrompt: this.nearbyPrompt,
      hitMarkerTimer: this.weapons.hitMarkerTimer,
      damageFlashTimer: this.damageFlashTimer,
      minimapBlips: blips,
      missionBanner: this.missionBanner,
      inSafeZone: this.world.isInSafeZone(activePos.x, activePos.z),
      seatSwapProgress:
        this.vehicles.seatSwapTimer > 0
          ? 1 - this.vehicles.seatSwapTimer / this.vehicles.seatSwapDuration
          : 0,
    };

    this.callbacks.onHudUpdate(hud);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResize);
    this.playerCtrl.detach();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
