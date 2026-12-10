import * as THREE from 'three';
import { ProceduralTextureSet } from './ProceduralTextures';
import { MotorcycleSpec, MotorcycleUpgrades } from './types';

interface SmokeParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export class MotorcycleController {
  public readonly root: THREE.Group;
  public readonly leanPivot: THREE.Group;
  public readonly chassisGroup: THREE.Group;
  public readonly driverSeatAnchor: THREE.Object3D;
  public readonly passengerSeatAnchor: THREE.Object3D;

  private frontForkPivot: THREE.Group;
  private frontWheel: THREE.Group;
  private rearWheel: THREE.Group;
  private paintMat: THREE.MeshStandardMaterial;
  private rimAccentMat: THREE.MeshStandardMaterial;
  private tailLightMat: THREE.MeshStandardMaterial;
  private headlightBeam: THREE.SpotLight | null = null;
  private contactShadow: THREE.Mesh;

  public spec: MotorcycleSpec;
  public upgrades: MotorcycleUpgrades;
  public paintColor: string;

  // Physics state
  public position = new THREE.Vector3(0, 0, 12);
  public velocity = new THREE.Vector3();
  public yaw = 0;
  public speed = 0; // m/s forward (+), reverse (-)
  public verticalVel = 0;
  public isGrounded = true;
  public leanAngle = 0;
  public wheelieAngle = 0;
  public suspensionOffset = 0;
  public steerAngle = 0;
  public isDrifting = false;
  public isWheelie = false;

  public health = 180;
  public maxHealth = 180;
  public fuel = 60;
  public maxFuel = 60;

  private smokePool: SmokeParticle[] = [];
  private smokeTimer = 0;

  constructor(
    scene: THREE.Scene,
    spec: MotorcycleSpec,
    paintColor: string,
    upgrades: MotorcycleUpgrades,
    textures: ProceduralTextureSet,
    isSoftwareGl: boolean,
  ) {
    this.spec = spec;
    this.paintColor = paintColor;
    this.upgrades = { ...upgrades };
    this.applyUpgradesToStats();

    this.root = new THREE.Group();
    this.leanPivot = new THREE.Group();
    this.chassisGroup = new THREE.Group();
    this.root.add(this.leanPivot);
    this.leanPivot.add(this.chassisGroup);

    this.driverSeatAnchor = new THREE.Object3D();
    this.driverSeatAnchor.position.set(0, 0.25, -0.1);
    this.chassisGroup.add(this.driverSeatAnchor);

    this.passengerSeatAnchor = new THREE.Object3D();
    this.passengerSeatAnchor.position.set(0, 0.34, -0.78);
    this.chassisGroup.add(this.passengerSeatAnchor);

    this.paintMat = new THREE.MeshPhysicalMaterial({
      color: paintColor,
      metalness: 0.72,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    this.rimAccentMat = new THREE.MeshStandardMaterial({
      color: spec.rimStyle === 'futuristic' ? 0x22d3ee : 0xcbd5e1,
      emissive: spec.rimStyle === 'futuristic' ? 0x06b6d4 : 0x000000,
      emissiveIntensity: spec.rimStyle === 'futuristic' ? 1.4 : 0,
      metalness: 0.85,
      roughness: 0.22,
    });
    this.tailLightMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.3,
    });

    this.frontForkPivot = new THREE.Group();
    this.frontWheel = new THREE.Group();
    this.rearWheel = new THREE.Group();

    // Soft radial contact shadow grounded beneath bike
    this.contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 3.4),
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.55,
      }),
    );
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.04;
    this.root.add(this.contactShadow);

    this.buildMotorcycleGeometry(spec, isSoftwareGl);
    this.initSmokePool(scene);
    scene.add(this.root);
  }

  private applyUpgradesToStats(): void {
    this.maxHealth = this.spec.durability + this.upgrades.armor * 45;
    this.health = Math.min(this.health, this.maxHealth);
    if (this.health <= 0) this.health = this.maxHealth;
    this.maxFuel = this.spec.fuelCapacity + this.upgrades.fuel * 20;
    this.fuel = Math.min(this.fuel, this.maxFuel);
    if (this.fuel <= 0) this.fuel = this.maxFuel;
  }

  public rebuild(spec: MotorcycleSpec, paintColor: string, upgrades: MotorcycleUpgrades, isSoftwareGl: boolean): void {
    this.spec = spec;
    this.paintColor = paintColor;
    this.upgrades = { ...upgrades };
    this.maxHealth = spec.durability + upgrades.armor * 45;
    this.health = this.maxHealth;
    this.maxFuel = spec.fuelCapacity + upgrades.fuel * 20;
    this.fuel = this.maxFuel;

    // Clear existing chassis children except seat anchors
    while (this.chassisGroup.children.length > 0) {
      this.chassisGroup.remove(this.chassisGroup.children[0]);
    }
    this.chassisGroup.add(this.driverSeatAnchor, this.passengerSeatAnchor);

    this.paintMat.color.set(paintColor);
    this.rimAccentMat.color.set(spec.rimStyle === 'futuristic' ? 0x22d3ee : 0xcbd5e1);
    this.rimAccentMat.emissive.set(spec.rimStyle === 'futuristic' ? 0x06b6d4 : 0x000000);
    this.rimAccentMat.emissiveIntensity = spec.rimStyle === 'futuristic' ? 1.4 : 0;

    this.frontForkPivot = new THREE.Group();
    this.frontWheel = new THREE.Group();
    this.rearWheel = new THREE.Group();
    this.buildMotorcycleGeometry(spec, isSoftwareGl);
  }

  private buildWheel(radius: number, width: number, style: MotorcycleSpec['rimStyle']): THREE.Group {
    const wheel = new THREE.Group();
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.88, metalness: 0.08 });
    const tire = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.08, 0.11, 12, 24), tireMat);
    tire.rotation.y = Math.PI / 2;
    tire.castShadow = true;
    wheel.add(tire);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(radius - 0.16, 0.035, 8, 24),
      this.rimAccentMat,
    );
    rim.rotation.y = Math.PI / 2;
    wheel.add(rim);

    // Spokes / hub
    const spokeCount = style === 'futuristic' ? 3 : style === 'spoked' ? 8 : 5;
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, width * 0.8, 10),
      this.rimAccentMat,
    );
    hub.rotation.z = Math.PI / 2;
    wheel.add(hub);

    for (let i = 0; i < spokeCount; i++) {
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(0.03, (radius - 0.17) * 2, 0.035),
        this.rimAccentMat,
      );
      spoke.rotation.x = (i / spokeCount) * Math.PI;
      wheel.add(spoke);
    }

    return wheel;
  }

  private buildMotorcycleGeometry(spec: MotorcycleSpec, isSoftwareGl: boolean): void {
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.82, roughness: 0.3 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.94, roughness: 0.16 });
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.88, metalness: 0.05 });

    const wheelRadius = spec.category === 'Off-Road' ? 0.44 : spec.category === 'Heavy' ? 0.42 : 0.39;
    const wheelBase = spec.category === 'Heavy' ? 1.95 : 1.72;

    // 1. Rear Wheel & Swingarm
    this.rearWheel = this.buildWheel(wheelRadius, 0.24, spec.rimStyle);
    this.rearWheel.position.set(0, wheelRadius, -wheelBase * 0.5);
    this.chassisGroup.add(this.rearWheel);

    const swingarm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.82), darkMetal);
    swingarm.position.set(0, wheelRadius + 0.04, -wheelBase * 0.28);
    this.chassisGroup.add(swingarm);

    // 2. Engine Block & Twin Exhausts
    const engine = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.42, 0.58),
      spec.category === 'Heavy' ? chromeMat : darkMetal,
    );
    engine.position.set(0, 0.48, 0.02);
    engine.castShadow = true;
    this.chassisGroup.add(engine);

    for (const side of [-0.22, 0.22]) {
      const pipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.065, 1.05, 10),
        spec.category === 'Futuristic' ? this.rimAccentMat : chromeMat,
      );
      pipe.rotation.x = Math.PI / 2 - 0.14;
      pipe.position.set(side, 0.36, -0.52);
      this.chassisGroup.add(pipe);
    }

    // 3. Main Frame & Sculpted Fuel Tank
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 1.25), darkMetal);
    frame.position.set(0, 0.72, -0.08);
    this.chassisGroup.add(frame);

    const tankShape = new THREE.Shape();
    tankShape.moveTo(-0.32, 0);
    tankShape.lineTo(0.35, 0.04);
    tankShape.quadraticCurveTo(0.42, 0.28, 0.15, 0.32);
    tankShape.quadraticCurveTo(-0.18, 0.3, -0.34, 0.08);
    tankShape.closePath();

    const tankGeo = new THREE.ExtrudeGeometry(tankShape, {
      depth: spec.category === 'Adventure' || spec.category === 'Heavy' ? 0.44 : 0.34,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.03,
      bevelSegments: 2,
    });
    tankGeo.rotateY(Math.PI / 2);
    tankGeo.translate(spec.category === 'Adventure' || spec.category === 'Heavy' ? -0.22 : -0.17, 0.78, 0.22);
    const tank = new THREE.Mesh(tankGeo, this.paintMat);
    tank.castShadow = true;
    this.chassisGroup.add(tank);

    // 4. Sport/Adventure Fairing or Futuristic Shell
    if (spec.category === 'Sport' || spec.category === 'Futuristic' || spec.category === 'Adventure') {
      const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.65), this.paintMat);
      cowl.position.set(0, 0.88, 0.62);
      cowl.rotation.x = 0.28;
      cowl.castShadow = true;
      this.chassisGroup.add(cowl);

      const windscreen = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.26, 0.04),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.9, transparent: true, opacity: 0.65 }),
      );
      windscreen.position.set(0, 1.14, 0.56);
      windscreen.rotation.x = -0.65;
      this.chassisGroup.add(windscreen);
    }

    // 5. Tandem Seat & Tail Cowl
    const driverSeat = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.52), seatMat);
    driverSeat.position.set(0, 0.84, -0.16);
    const passengerSeat = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.44), seatMat);
    passengerSeat.position.set(0, 0.93, -0.68);
    const tailCowl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.58), this.paintMat);
    tailCowl.position.set(0, 0.86, -0.78);
    tailCowl.rotation.x = -0.18;
    this.chassisGroup.add(driverSeat, passengerSeat, tailCowl);

    // Taillight
    const taillight = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.06), this.tailLightMat);
    taillight.position.set(0, 0.92, -1.07);
    this.chassisGroup.add(taillight);

    // 6. Front Steering Assembly (Forks, Handlebars, Front Wheel, Headlight)
    this.frontForkPivot.position.set(0, 0.92, wheelBase * 0.42);
    this.chassisGroup.add(this.frontForkPivot);

    const rakeAngle = spec.category === 'Heavy' ? -0.45 : -0.3;
    const forkGroup = new THREE.Group();
    forkGroup.rotation.x = rakeAngle;
    this.frontForkPivot.add(forkGroup);

    for (const fx of [-0.13, 0.13]) {
      const forkTube = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.92, 8), chromeMat);
      forkTube.position.set(fx, -0.22, 0);
      forkGroup.add(forkTube);
    }

    // Handlebars
    const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.78, 8), darkMetal);
    handlebar.rotation.z = Math.PI / 2;
    handlebar.position.set(0, 0.22, -0.05);
    forkGroup.add(handlebar);

    // Headlight mesh
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: spec.category === 'Futuristic' ? 0x38bdf8 : 0xfef3c7,
      emissiveIntensity: 2.0,
    });
    const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.1), headMat);
    headMesh.position.set(0, 0.05, 0.14);
    forkGroup.add(headMesh);

    if (!isSoftwareGl) {
      this.headlightBeam = new THREE.SpotLight(0xfffbeb, 0, 55, Math.PI / 5, 0.5, 1.5);
      this.headlightBeam.position.set(0, 0.08, 0.25);
      const target = new THREE.Object3D();
      target.position.set(0, -0.8, 16);
      forkGroup.add(target);
      this.headlightBeam.target = target;
      forkGroup.add(this.headlightBeam);
    }

    this.frontWheel = this.buildWheel(wheelRadius, 0.2, spec.rimStyle);
    this.frontWheel.position.set(0, -0.52, 0);
    forkGroup.add(this.frontWheel);
  }

  private initSmokePool(scene: THREE.Scene): void {
    const geo = new THREE.SphereGeometry(0.28, 6, 6);
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xd4d4d8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.smokePool.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.6 });
    }
  }

  private spawnSmoke(x: number, y: number, z: number, colorHex: number): void {
    for (const p of this.smokePool) {
      if (p.life <= 0) {
        p.mesh.position.set(x + (Math.random() - 0.5) * 0.3, y + 0.15, z + (Math.random() - 0.5) * 0.3);
        p.mesh.scale.setScalar(0.5);
        (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.55;
        p.mesh.visible = true;
        p.vx = (Math.random() - 0.5) * 1.4;
        p.vy = 1.2 + Math.random() * 1.2;
        p.vz = (Math.random() - 0.5) * 1.4;
        p.maxLife = 0.55;
        p.life = p.maxLife;
        break;
      }
    }
  }

  public updatePhysics(
    dt: number,
    throttle: number, // -1..1
    steer: number, // -1..1
    handbrake: boolean,
    boostWheelie: boolean,
    isOnRoad: boolean,
    groundY: number,
    isNight: boolean,
    resolveCollision: (x: number, z: number, radius: number) => { x: number; z: number; hit: boolean },
  ): void {
    const engineBonus = 1 + this.upgrades.engine * 0.1;
    const handlingBonus = 1 + this.upgrades.handling * 0.1;

    const maxForwardMs = (this.spec.maxSpeed / 3.6) * engineBonus * (boostWheelie ? 1.15 : 1.0);
    const maxReverseMs = 9;
    const accelRate = (12 + (this.spec.acceleration / 100) * 24) * engineBonus;
    const brakeRate = 22 + (this.spec.braking / 100) * 24;
    const surfaceGrip = isOnRoad ? 1.0 : this.spec.offroadGrip;

    // Fuel affects top speed if completely empty (limp mode at 35% speed so player is never soft-locked)
    const fuelMult = this.fuel > 0.1 ? 1.0 : 0.35;

    if (throttle > 0.05) {
      this.speed += throttle * accelRate * surfaceGrip * dt;
    } else if (throttle < -0.05) {
      if (this.speed > 1.5) {
        this.speed -= brakeRate * dt;
      } else {
        this.speed += throttle * 14 * dt;
      }
    } else {
      // Natural engine braking & rolling resistance
      this.speed *= Math.exp(-1.1 * dt);
    }

    if (handbrake && this.isGrounded) {
      this.speed *= Math.exp(-2.8 * dt);
      this.isDrifting = Math.abs(this.speed) > 8 && Math.abs(steer) > 0.15;
    } else {
      this.isDrifting = false;
    }

    this.speed = THREE.MathUtils.clamp(this.speed, -maxReverseMs, maxForwardMs * fuelMult);

    // Fuel consumption
    if (Math.abs(this.speed) > 1 && this.fuel > 0) {
      this.fuel = Math.max(0, this.fuel - dt * (0.14 + (Math.abs(this.speed) / 60) * 0.35));
    }

    // Steering & lean
    const speedFactor = THREE.MathUtils.clamp(Math.abs(this.speed) / 7, 0.25, 1.0);
    const highSpeedDamp = 1 - THREE.MathUtils.clamp(Math.abs(this.speed) / 95, 0, 0.42);
    const turnRate =
      (1.55 + (this.spec.handling / 100) * 1.4) *
      handlingBonus *
      (this.isDrifting ? 1.38 : 1.0) *
      highSpeedDamp;

    const dirSign = this.speed >= -0.2 ? 1 : -1;
    if (Math.abs(this.speed) > 0.35) {
      this.yaw -= steer * turnRate * speedFactor * dirSign * dt;
    }

    // Move horizontally
    const forwardX = Math.sin(this.yaw);
    const forwardZ = Math.cos(this.yaw);
    this.velocity.set(forwardX * this.speed, 0, forwardZ * this.speed);

    const nextX = this.position.x + this.velocity.x * dt;
    const nextZ = this.position.z + this.velocity.z * dt;
    const col = resolveCollision(nextX, nextZ, 1.05);
    this.position.x = col.x;
    this.position.z = col.z;
    if (col.hit) {
      this.speed *= 0.45;
    }

    // Vertical gravity & ramp launch
    const prevGround = this.position.y;
    if (this.isGrounded) {
      const slopeDelta = groundY - prevGround;
      if (slopeDelta > 0.18 && this.speed > 18) {
        // Ramp airtime launch
        this.verticalVel = Math.min(13, (slopeDelta / Math.max(dt, 0.016)) * 0.45);
        this.isGrounded = false;
      } else {
        this.position.y = groundY;
        this.verticalVel = 0;
      }
    } else {
      this.verticalVel -= 26 * dt;
      this.position.y += this.verticalVel * dt;
      if (this.position.y <= groundY) {
        this.position.y = groundY;
        this.suspensionOffset = THREE.MathUtils.clamp(this.verticalVel * 0.018, -0.18, 0);
        this.verticalVel = 0;
        this.isGrounded = true;
      }
    }

    // Visual animations (lean, wheelie, fork turn, suspension, wheels)
    const targetLean = -steer * THREE.MathUtils.clamp(Math.abs(this.speed) / 28, 0, 1) * 0.54;
    this.leanAngle = THREE.MathUtils.damp(this.leanAngle, targetLean, 9, dt);

    const wantWheelie = boostWheelie && this.speed > 8 && this.isGrounded;
    this.isWheelie = wantWheelie;
    const targetWheelie = wantWheelie ? -0.34 : throttle < -0.3 && this.speed > 5 ? 0.14 : 0;
    this.wheelieAngle = THREE.MathUtils.damp(this.wheelieAngle, targetWheelie, 7, dt);

    this.suspensionOffset = THREE.MathUtils.damp(this.suspensionOffset, 0, 10, dt);
    this.steerAngle = THREE.MathUtils.damp(this.steerAngle, -steer * 0.42, 12, dt);

    this.root.position.copy(this.position);
    this.root.rotation.y = this.yaw;
    this.leanPivot.rotation.z = this.leanAngle;
    this.chassisGroup.rotation.x = this.wheelieAngle;
    this.chassisGroup.position.y = this.suspensionOffset;
    this.frontForkPivot.rotation.y = this.steerAngle;

    const wheelSpin = (this.speed * dt) / 0.4;
    this.frontWheel.rotation.x += wheelSpin;
    this.rearWheel.rotation.x += wheelSpin;

    this.tailLightMat.emissiveIntensity = throttle < -0.1 || handbrake ? 3.2 : 1.1;
    if (this.headlightBeam) {
      this.headlightBeam.intensity = isNight ? 5.5 : 0;
    }

    // Contact shadow stays on ground below bike even during jumps
    this.contactShadow.position.y = groundY - this.position.y + 0.04;
    const airScale = THREE.MathUtils.clamp(1 - (this.position.y - groundY) * 0.12, 0.4, 1);
    this.contactShadow.scale.setScalar(airScale);

    // Tire smoke / damage smoke
    this.smokeTimer -= dt;
    if (this.smokeTimer <= 0 && (this.isDrifting || this.health < this.maxHealth * 0.35)) {
      this.smokeTimer = 0.045;
      if (this.isDrifting) {
        this.spawnSmoke(
          this.position.x - forwardX * 0.9,
          this.position.y,
          this.position.z - forwardZ * 0.9,
          0xe2e8f0,
        );
      }
      if (this.health < this.maxHealth * 0.35) {
        this.spawnSmoke(this.position.x, this.position.y + 0.6, this.position.z, 0x3f3f46);
      }
    }

    for (const p of this.smokePool) {
      if (p.life > 0) {
        p.life -= dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        const ratio = Math.max(0, p.life / p.maxLife);
        p.mesh.scale.setScalar(0.5 + (1 - ratio) * 1.4);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = ratio * 0.45;
        if (p.life <= 0) p.mesh.visible = false;
      }
    }
  }

  public getSpeedKmh(): number {
    return Math.round(Math.abs(this.speed) * 3.6);
  }
}
