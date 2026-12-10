import * as THREE from 'three';
import { ControlMode } from './types';

const _targetLook = new THREE.Vector3();
const _desiredPos = new THREE.Vector3();
const _rayDir = new THREE.Vector3();

export class CameraController {
  public readonly camera: THREE.PerspectiveCamera;
  public yaw = Math.PI; // Facing forward along +Z initially
  public pitch = 0.14;
  private recoilOffset = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private currentFov = 64;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(64, aspect, 0.2, 1100);
  }

  public addLookDelta(dx: number, dy: number, sensitivity: number, invertY: boolean): void {
    const sens = 0.0024 * sensitivity;
    this.yaw -= dx * sens;
    this.pitch += dy * sens * (invertY ? -1 : 1);
    this.pitch = THREE.MathUtils.clamp(this.pitch, -0.55, 0.95);
  }

  public kickRecoil(amount: number): void {
    this.recoilOffset = Math.min(0.14, this.recoilOffset + amount);
  }

  public addShake(intensity: number, duration = 0.2): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  public getAimRay(outOrigin: THREE.Vector3, outDir: THREE.Vector3): void {
    outOrigin.copy(this.camera.position);
    this.camera.getWorldDirection(outDir);
  }

  public update(
    dt: number,
    mode: ControlMode,
    bikePos: THREE.Vector3,
    bikeYaw: number,
    bikeSpeedKmh: number,
    bikeLean: number,
    onFootPos: THREE.Vector3,
    isAiming: boolean,
    aimZoomFov: number,
    hasUserMouseLookedRecently: boolean,
    groundHeightAt: (x: number, z: number) => number,
  ): void {
    this.recoilOffset = THREE.MathUtils.damp(this.recoilOffset, 0, 14, dt);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    const effPitch = this.pitch - this.recoilOffset;

    if (mode === ControlMode.PLAYER_DRIVER_AI_SHOOTER) {
      // Gently align camera behind bike when player isn't actively panning mouse
      if (!hasUserMouseLookedRecently) {
        const diff = this.normalizeAngle(bikeYaw + Math.PI - this.yaw);
        this.yaw += diff * (1 - Math.exp(-3.4 * dt));
        this.pitch = THREE.MathUtils.damp(this.pitch, 0.16, 4, dt);
      }

      const dist = isAiming ? 4.2 : 5.8 + Math.min(1.8, bikeSpeedKmh / 140);
      const height = isAiming ? 1.95 : 2.35;

      _targetLook.set(bikePos.x, bikePos.y + 1.35, bikePos.z);
      _desiredPos.set(
        bikePos.x + Math.sin(this.yaw) * Math.cos(effPitch) * dist,
        bikePos.y + height + Math.sin(effPitch) * dist,
        bikePos.z + Math.cos(this.yaw) * Math.cos(effPitch) * dist,
      );

      const targetFov = isAiming ? 54 : 64 + Math.min(16, (bikeSpeedKmh / 240) * 16);
      this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 8, dt);
    } else if (mode === ControlMode.AI_DRIVER_PLAYER_SHOOTER) {
      // Over-the-shoulder rear passenger shooter camera with 360° free aim
      const dist = isAiming ? 2.6 : 4.2;
      const shoulderSide = 0.68;
      const rightX = Math.cos(this.yaw) * shoulderSide;
      const rightZ = -Math.sin(this.yaw) * shoulderSide;

      _targetLook.set(
        bikePos.x + rightX * 0.4 - Math.sin(this.yaw) * 12,
        bikePos.y + 1.65 - Math.sin(effPitch) * 12,
        bikePos.z + rightZ * 0.4 - Math.cos(this.yaw) * 12,
      );

      _desiredPos.set(
        bikePos.x + rightX + Math.sin(this.yaw) * Math.cos(effPitch) * dist,
        bikePos.y + 1.85 + Math.sin(effPitch) * dist,
        bikePos.z + rightZ + Math.cos(this.yaw) * Math.cos(effPitch) * dist,
      );

      const targetFov = isAiming ? aimZoomFov : 62;
      this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 11, dt);
    } else {
      // ON_FOOT third-person shooter camera
      const dist = isAiming ? 2.3 : 3.9;
      const shoulderSide = 0.58;
      const rightX = Math.cos(this.yaw) * shoulderSide;
      const rightZ = -Math.sin(this.yaw) * shoulderSide;

      _targetLook.set(
        onFootPos.x + rightX * 0.35 - Math.sin(this.yaw) * 10,
        onFootPos.y + 1.55 - Math.sin(effPitch) * 10,
        onFootPos.z + rightZ * 0.35 - Math.cos(this.yaw) * 10,
      );

      _desiredPos.set(
        onFootPos.x + rightX + Math.sin(this.yaw) * Math.cos(effPitch) * dist,
        onFootPos.y + 1.7 + Math.sin(effPitch) * dist,
        onFootPos.z + rightZ + Math.cos(this.yaw) * Math.cos(effPitch) * dist,
      );

      const targetFov = isAiming ? aimZoomFov : 62;
      this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 11, dt);
    }

    // Prevent camera clipping underground
    const camGround = groundHeightAt(_desiredPos.x, _desiredPos.z) + 0.65;
    if (_desiredPos.y < camGround) _desiredPos.y = camGround;

    this.camera.position.lerp(_desiredPos, 1 - Math.exp(-16 * dt));

    if (this.shakeTimer > 0) {
      const s = this.shakeIntensity * (this.shakeTimer / 0.25);
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
    }

    this.camera.lookAt(_targetLook);

    // Subtle dynamic tilt when leaning on bike
    if (mode === ControlMode.PLAYER_DRIVER_AI_SHOOTER) {
      this.camera.rotation.z += -bikeLean * 0.14;
    }

    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    void _rayDir;
  }

  private normalizeAngle(a: number): number {
    let out = a;
    while (out > Math.PI) out -= Math.PI * 2;
    while (out < -Math.PI) out += Math.PI * 2;
    return out;
  }
}
