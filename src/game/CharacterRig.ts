import * as THREE from 'three';

export interface CharacterColors {
  suitColor: string;
  helmetColor: string;
  visorColor: string;
}

export class CharacterRig {
  public readonly root: THREE.Group;
  private pelvis: THREE.Group;
  private torso: THREE.Group;
  private head: THREE.Group;
  private leftArm: THREE.Group;
  private rightArm: THREE.Group;
  private leftLeg: THREE.Group;
  private rightLeg: THREE.Group;
  public readonly muzzleAnchor: THREE.Object3D;
  private weaponMesh: THREE.Group;

  private suitMat: THREE.MeshStandardMaterial;
  private helmetMat: THREE.MeshStandardMaterial;
  private visorMat: THREE.MeshStandardMaterial;
  private weaponMat: THREE.MeshStandardMaterial;

  private walkPhase = 0;

  constructor(colors: CharacterColors, isCompanion = false) {
    this.root = new THREE.Group();

    this.suitMat = new THREE.MeshStandardMaterial({
      color: colors.suitColor,
      roughness: 0.65,
      metalness: 0.18,
    });
    const gearMat = new THREE.MeshStandardMaterial({
      color: isCompanion ? 0x334155 : 0x27272a,
      roughness: 0.5,
      metalness: 0.35,
    });
    this.helmetMat = new THREE.MeshStandardMaterial({
      color: colors.helmetColor,
      roughness: 0.25,
      metalness: 0.65,
    });
    this.visorMat = new THREE.MeshStandardMaterial({
      color: colors.visorColor,
      emissive: colors.visorColor,
      emissiveIntensity: 0.55,
      roughness: 0.1,
      metalness: 0.9,
    });
    this.weaponMat = new THREE.MeshStandardMaterial({
      color: 0x27272a,
      roughness: 0.35,
      metalness: 0.78,
    });

    this.pelvis = new THREE.Group();
    this.pelvis.position.y = 0.92;
    this.root.add(this.pelvis);

    const hip = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.24), gearMat);
    this.pelvis.add(hip);

    // Torso & armored vest
    this.torso = new THREE.Group();
    this.torso.position.y = 0.12;
    this.pelvis.add(this.torso);

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.52, 0.28), this.suitMat);
    chest.position.y = 0.26;
    chest.castShadow = true;
    this.torso.add(chest);

    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.36, 0.31), gearMat);
    vest.position.y = 0.3;
    this.torso.add(vest);

    // Backpack
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.16), gearMat);
    pack.position.set(0, 0.3, -0.2);
    this.torso.add(pack);

    // Helmet & Visor
    this.head = new THREE.Group();
    this.head.position.set(0, 0.58, 0);
    this.torso.add(this.head);

    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.175, 14, 12), this.helmetMat);
    helmet.position.y = 0.14;
    helmet.castShadow = true;
    const chin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.22), this.helmetMat);
    chin.position.set(0, 0.06, 0.08);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.1, 0.12), this.visorMat);
    visor.position.set(0, 0.15, 0.125);
    this.head.add(helmet, chin, visor);

    // Arms
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.28, 0.46, 0);
    this.torso.add(this.leftArm);
    const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.52, 8), this.suitMat);
    lUpper.position.y = -0.24;
    lUpper.castShadow = true;
    this.leftArm.add(lUpper);

    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.28, 0.46, 0);
    this.torso.add(this.rightArm);
    const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.52, 8), this.suitMat);
    rUpper.position.y = -0.24;
    rUpper.castShadow = true;
    this.rightArm.add(rUpper);

    // Weapon in right hand
    this.weaponMesh = new THREE.Group();
    this.weaponMesh.position.set(0, -0.44, 0.18);
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.52), this.weaponMat);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.36, 8), this.weaponMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, 0.36);
    this.weaponMesh.add(receiver, barrel);
    this.rightArm.add(this.weaponMesh);

    this.muzzleAnchor = new THREE.Object3D();
    this.muzzleAnchor.position.set(0, 0.02, 0.58);
    this.weaponMesh.add(this.muzzleAnchor);

    // Legs
    this.leftLeg = new THREE.Group();
    this.leftLeg.position.set(-0.12, -0.06, 0);
    this.pelvis.add(this.leftLeg);
    const lLegMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.065, 0.82, 8), this.suitMat);
    lLegMesh.position.y = -0.41;
    lLegMesh.castShadow = true;
    const lBoot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.26), gearMat);
    lBoot.position.set(0, -0.78, 0.05);
    this.leftLeg.add(lLegMesh, lBoot);

    this.rightLeg = new THREE.Group();
    this.rightLeg.position.set(0.12, -0.06, 0);
    this.pelvis.add(this.rightLeg);
    const rLegMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.065, 0.82, 8), this.suitMat);
    rLegMesh.position.y = -0.41;
    rLegMesh.castShadow = true;
    const rBoot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.26), gearMat);
    rBoot.position.set(0, -0.78, 0.05);
    this.rightLeg.add(rLegMesh, rBoot);
  }

  public setColors(colors: CharacterColors): void {
    this.suitMat.color.set(colors.suitColor);
    this.helmetMat.color.set(colors.helmetColor);
    this.visorMat.color.set(colors.visorColor);
    this.visorMat.emissive.set(colors.visorColor);
  }

  public setWeaponAppearance(finishColor: string, visible: boolean): void {
    this.weaponMesh.visible = visible;
    this.weaponMat.color.set(finishColor);
  }

  public updatePose(
    mode: 'driver' | 'passenger_shooter' | 'on_foot',
    dt: number,
    speed: number,
    aimYawLocal: number,
    aimPitch: number,
    steerInput: number,
  ): void {
    if (mode === 'driver') {
      this.weaponMesh.visible = false;
      this.pelvis.position.y = 0.72;
      this.torso.rotation.set(0.32, steerInput * 0.12, 0);
      this.head.rotation.set(-0.22, steerInput * 0.25, 0);
      this.leftArm.rotation.set(-1.05, 0.15, 0.12);
      this.rightArm.rotation.set(-1.05, -0.15, -0.12);
      this.leftLeg.rotation.set(-0.75, 0, -0.24);
      this.rightLeg.rotation.set(-0.75, 0, 0.24);
    } else if (mode === 'passenger_shooter') {
      this.weaponMesh.visible = true;
      this.pelvis.position.y = 0.78;
      // Clamp torso yaw relative to bike forward
      this.torso.rotation.set(0.08, aimYawLocal, 0);
      this.head.rotation.set(aimPitch * 0.5, 0, 0);
      this.rightArm.rotation.set(-Math.PI / 2 + aimPitch, 0, 0);
      this.leftArm.rotation.set(-Math.PI / 2 + aimPitch + 0.1, 0.35, 0.2);
      this.leftLeg.rotation.set(-0.72, 0, -0.26);
      this.rightLeg.rotation.set(-0.72, 0, 0.26);
    } else {
      // On-foot walking / sprinting / aiming
      this.weaponMesh.visible = true;
      this.pelvis.position.y = 0.92;
      const moving = Math.abs(speed) > 0.3;
      if (moving) {
        this.walkPhase += dt * (4 + Math.abs(speed) * 0.85);
        const swing = Math.sin(this.walkPhase) * 0.65;
        this.leftLeg.rotation.set(swing, 0, 0);
        this.rightLeg.rotation.set(-swing, 0, 0);
        this.leftArm.rotation.set(-swing * 0.5, 0, 0.08);
      } else {
        this.leftLeg.rotation.set(0, 0, 0);
        this.rightLeg.rotation.set(0, 0, 0);
        this.leftArm.rotation.set(-0.25, 0, 0.12);
      }
      this.torso.rotation.set(0.04, 0, 0);
      this.head.rotation.set(aimPitch * 0.6, 0, 0);
      this.rightArm.rotation.set(-Math.PI / 2 + aimPitch + 0.12, 0, 0);
    }
  }
}
