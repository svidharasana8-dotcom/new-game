import * as THREE from 'three';
import { AudioEngine } from './AudioEngine';
import { CharacterRig } from './CharacterRig';
import { MOTORCYCLES } from './data';
import { MotorcycleController } from './MotorcycleController';
import { ProceduralTextureSet } from './ProceduralTextures';
import { ControlMode, SaveData } from './types';

export class VehicleManager {
  public readonly bike: MotorcycleController;
  public readonly playerRig: CharacterRig;
  public readonly companionRig: CharacterRig;

  public controlMode: ControlMode = ControlMode.PLAYER_DRIVER_AI_SHOOTER;
  public seatSwapTimer = 0;
  public readonly seatSwapDuration = 0.45;
  private swapFromDriverToPassenger = false;

  public onFootPos = new THREE.Vector3(0, 0, 12);
  public onFootYaw = 0;
  public companionFootPos = new THREE.Vector3(-1.8, 0, 12);

  constructor(
    scene: THREE.Scene,
    saveData: SaveData,
    textures: ProceduralTextureSet,
    isSoftwareGl: boolean,
  ) {
    const spec = MOTORCYCLES.find((b) => b.id === saveData.selectedBikeId) || MOTORCYCLES[0];
    const color = saveData.bikeColors[spec.id] || spec.defaultColor;
    const upgrades = saveData.bikeUpgrades[spec.id] || { engine: 0, handling: 0, armor: 0, fuel: 0 };

    this.bike = new MotorcycleController(scene, spec, color, upgrades, textures, isSoftwareGl);

    this.playerRig = new CharacterRig(
      {
        suitColor: saveData.character.playerSuitColor,
        helmetColor: saveData.character.playerHelmetColor,
        visorColor: saveData.character.playerVisorColor,
      },
      false,
    );
    this.companionRig = new CharacterRig(
      {
        suitColor: saveData.character.companionSuitColor,
        helmetColor: saveData.character.companionHelmetColor,
        visorColor: saveData.character.companionVisorColor,
      },
      true,
    );

    scene.add(this.playerRig.root);
    scene.add(this.companionRig.root);
  }

  public syncSaveData(saveData: SaveData, isSoftwareGl: boolean): void {
    const spec = MOTORCYCLES.find((b) => b.id === saveData.selectedBikeId) || MOTORCYCLES[0];
    const color = saveData.bikeColors[spec.id] || spec.defaultColor;
    const upgrades = saveData.bikeUpgrades[spec.id] || { engine: 0, handling: 0, armor: 0, fuel: 0 };

    if (
      this.bike.spec.id !== spec.id ||
      this.bike.paintColor !== color ||
      JSON.stringify(this.bike.upgrades) !== JSON.stringify(upgrades)
    ) {
      this.bike.rebuild(spec, color, upgrades, isSoftwareGl);
    }

    this.playerRig.setColors({
      suitColor: saveData.character.playerSuitColor,
      helmetColor: saveData.character.playerHelmetColor,
      visorColor: saveData.character.playerVisorColor,
    });
    this.companionRig.setColors({
      suitColor: saveData.character.companionSuitColor,
      helmetColor: saveData.character.companionHelmetColor,
      visorColor: saveData.character.companionVisorColor,
    });
  }

  public switchSeats(audio: AudioEngine): void {
    if (this.controlMode === ControlMode.ON_FOOT || this.seatSwapTimer > 0) return;

    this.swapFromDriverToPassenger =
      this.controlMode === ControlMode.PLAYER_DRIVER_AI_SHOOTER;

    this.controlMode = this.swapFromDriverToPassenger
      ? ControlMode.AI_DRIVER_PLAYER_SHOOTER
      : ControlMode.PLAYER_DRIVER_AI_SHOOTER;

    this.seatSwapTimer = this.seatSwapDuration;
    audio.playSeatSwap();
  }

  public toggleMount(groundHeightAt: (x: number, z: number) => number, audio: AudioEngine): boolean {
    if (this.controlMode === ControlMode.ON_FOOT) {
      const dist = Math.hypot(
        this.onFootPos.x - this.bike.position.x,
        this.onFootPos.z - this.bike.position.z,
      );
      if (dist <= 5.5) {
        this.controlMode = ControlMode.PLAYER_DRIVER_AI_SHOOTER;
        audio.playSeatSwap();
        return true;
      }
      return false;
    } else {
      // Dismount onto left side of bike
      const sideX = Math.cos(this.bike.yaw) * 1.5;
      const sideZ = -Math.sin(this.bike.yaw) * 1.5;
      this.onFootPos.set(
        this.bike.position.x + sideX,
        groundHeightAt(this.bike.position.x + sideX, this.bike.position.z + sideZ),
        this.bike.position.z + sideZ,
      );
      this.onFootYaw = this.bike.yaw;
      this.companionFootPos.set(
        this.bike.position.x - sideX,
        groundHeightAt(this.bike.position.x - sideX, this.bike.position.z - sideZ),
        this.bike.position.z - sideZ,
      );
      this.controlMode = ControlMode.ON_FOOT;
      audio.playSeatSwap();
      return true;
    }
  }

  public updateRiders(
    dt: number,
    cameraYaw: number,
    cameraPitch: number,
    aiAimYawWorld: number,
    aiAimPitch: number,
    steerInput: number,
    onFootSpeed: number,
    groundHeightAt: (x: number, z: number) => number,
  ): void {
    if (this.seatSwapTimer > 0) {
      this.seatSwapTimer = Math.max(0, this.seatSwapTimer - dt);
    }

    if (this.controlMode === ControlMode.ON_FOOT) {
      this.playerRig.root.position.copy(this.onFootPos);
      this.playerRig.root.rotation.set(0, this.onFootYaw, 0);
      this.playerRig.updatePose('on_foot', dt, onFootSpeed, 0, cameraPitch, 0);

      // Companion follows nearby on foot
      const targetX = this.onFootPos.x - Math.cos(this.onFootYaw) * 1.8 - Math.sin(this.onFootYaw) * 1.2;
      const targetZ = this.onFootPos.z + Math.sin(this.onFootYaw) * 1.8 - Math.cos(this.onFootYaw) * 1.2;
      this.companionFootPos.x = THREE.MathUtils.damp(this.companionFootPos.x, targetX, 4.5, dt);
      this.companionFootPos.z = THREE.MathUtils.damp(this.companionFootPos.z, targetZ, 4.5, dt);
      this.companionFootPos.y = groundHeightAt(this.companionFootPos.x, this.companionFootPos.z);

      const compDist = Math.hypot(targetX - this.companionFootPos.x, targetZ - this.companionFootPos.z);
      this.companionRig.root.position.copy(this.companionFootPos);
      this.companionRig.root.rotation.set(0, aiAimYawWorld, 0);
      this.companionRig.updatePose('on_foot', dt, compDist > 0.3 ? 5 : 0, 0, aiAimPitch, 0);
      return;
    }

    // Both riders seated on bike
    const driverPos = new THREE.Vector3();
    const passPos = new THREE.Vector3();
    this.bike.driverSeatAnchor.getWorldPosition(driverPos);
    this.bike.passengerSeatAnchor.getWorldPosition(passPos);

    let t = 1;
    let arcLift = 0;
    if (this.seatSwapTimer > 0) {
      t = 1 - this.seatSwapTimer / this.seatSwapDuration;
      arcLift = Math.sin(t * Math.PI) * 0.45;
    }

    const playerIsDriver = this.controlMode === ControlMode.PLAYER_DRIVER_AI_SHOOTER;
    const playerTarget = playerIsDriver ? driverPos : passPos;
    const playerStart = playerIsDriver ? passPos : driverPos;
    const compTarget = playerIsDriver ? passPos : driverPos;
    const compStart = playerIsDriver ? driverPos : passPos;

    this.playerRig.root.position.lerpVectors(playerStart, playerTarget, t);
    this.playerRig.root.position.y += arcLift;
    this.playerRig.root.rotation.set(
      this.bike.chassisGroup.rotation.x,
      this.bike.yaw,
      this.bike.leanPivot.rotation.z,
      'YXZ',
    );

    this.companionRig.root.position.lerpVectors(compStart, compTarget, t);
    this.companionRig.root.position.y += arcLift * 0.7;
    this.companionRig.root.rotation.set(
      this.bike.chassisGroup.rotation.x,
      this.bike.yaw,
      this.bike.leanPivot.rotation.z,
      'YXZ',
    );

    const playerAimLocal = this.normalizeAngle(cameraYaw - this.bike.yaw);
    const compAimLocal = this.normalizeAngle(aiAimYawWorld - this.bike.yaw);

    if (playerIsDriver) {
      this.playerRig.updatePose('driver', dt, this.bike.speed, 0, 0, steerInput);
      this.companionRig.updatePose('passenger_shooter', dt, this.bike.speed, compAimLocal, aiAimPitch, 0);
    } else {
      this.playerRig.updatePose('passenger_shooter', dt, this.bike.speed, playerAimLocal, cameraPitch, 0);
      this.companionRig.updatePose('driver', dt, this.bike.speed, 0, 0, steerInput);
    }
  }

  private normalizeAngle(a: number): number {
    let out = a;
    while (out > Math.PI) out -= Math.PI * 2;
    while (out < -Math.PI) out += Math.PI * 2;
    return out;
  }
}
