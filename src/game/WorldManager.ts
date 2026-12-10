import * as THREE from 'three';
import { LANDMARKS, ROAD_NODES, WORLD_REGIONS } from './data';
import { ProceduralTextureSet } from './ProceduralTextures';
import { WeatherType, WorldLandmark, WorldRegion } from './types';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  tag: string;
}

export interface ExplosiveBarrel {
  id: string;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  hp: number;
  exploded: boolean;
  respawnTimer: number;
}

export interface LootCrate {
  id: string;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  respawnTimer: number;
}

export interface TrafficVehicle {
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  fromNodeIdx: number;
  toNodeIdx: number;
  progress: number;
  radius: number;
}

export interface JumpRamp {
  x: number;
  z: number;
  yaw: number;
  width: number;
  length: number;
  height: number;
}

interface RoadSegment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  lenSq: number;
}

const WORLD_RADIUS = 620;
const PLAYABLE_LIMIT = 465;

export class WorldManager {
  public readonly scene: THREE.Scene;
  private textures: ProceduralTextureSet;
  public colliders: ColliderBox[] = [];
  public barrels: ExplosiveBarrel[] = [];
  public lootCrates: LootCrate[] = [];
  public traffic: TrafficVehicle[] = [];
  public ramps: JumpRamp[] = [];
  public landmarkMeshes: Map<string, THREE.Object3D> = new Map();

  private roadSegments: RoadSegment[] = [];
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private skyColor = new THREE.Color(0x1e293b);
  private fogColor = new THREE.Color(0x1e293b);
  private rainPoints: THREE.Points | null = null;
  private dustPoints: THREE.Points | null = null;
  private radarDishes: THREE.Object3D[] = [];
  private safeZoneRings: THREE.Mesh[] = [];
  private streetLampBulbs: THREE.MeshStandardMaterial[] = [];
  private currentWeather: WeatherType = WeatherType.CLEAR;
  private isSoftwareGl: boolean;

  constructor(
    scene: THREE.Scene,
    textures: ProceduralTextureSet,
    isSoftwareGl: boolean,
  ) {
    this.scene = scene;
    this.textures = textures;
    this.isSoftwareGl = isSoftwareGl;

    // Build road segment cache for fast distance-to-road queries
    const nodeMap = new Map(ROAD_NODES.map((n) => [n.id, n]));
    const seen = new Set<string>();
    for (const node of ROAD_NODES) {
      for (const nId of node.neighbors) {
        const key = [node.id, nId].sort().join('--');
        if (seen.has(key)) continue;
        seen.add(key);
        const other = nodeMap.get(nId);
        if (!other) continue;
        const dx = other.x - node.x;
        const dz = other.z - node.z;
        this.roadSegments.push({
          ax: node.x,
          az: node.z,
          bx: other.x,
          bz: other.z,
          lenSq: dx * dx + dz * dz,
        });
      }
    }

    // Lighting rig (<= 3 shadow casters: only sun casts shadow)
    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x451a03, 0.72);
    this.hemiLight.position.set(0, 120, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.85);
    this.sunLight.position.set(140, 180, 90);
    this.sunLight.castShadow = !isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    const d = 120;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 420;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x60a5fa, 0.45);
    this.rimLight.position.set(-120, 80, -140);
    this.scene.add(this.rimLight);

    this.scene.background = this.skyColor;
    this.scene.fog = new THREE.FogExp2(this.fogColor.getHex(), 0.0022);

    this.buildTerrain();
    this.buildRoadNetwork();
    this.buildCity();
    this.buildDesert();
    this.buildForest();
    this.buildMountains();
    this.buildMilitaryBase();
    this.buildIndustrialZone();
    this.buildVillage();
    this.buildLandmarks();
    this.buildRamps();
    this.buildExplosiveBarrels();
    this.buildTraffic();
    this.buildWeatherParticles();
  }

  public distanceToRoad(x: number, z: number): number {
    let minDistSq = Infinity;
    for (let i = 0; i < this.roadSegments.length; i++) {
      const s = this.roadSegments[i];
      const vx = s.bx - s.ax;
      const vz = s.bz - s.az;
      const wx = x - s.ax;
      const wz = z - s.az;
      let t = (wx * vx + wz * vz) / (s.lenSq || 1);
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const px = s.ax + t * vx;
      const pz = s.az + t * vz;
      const dx = x - px;
      const dz = z - pz;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDistSq) minDistSq = dSq;
    }
    return Math.sqrt(minDistSq);
  }

  public groundHeightAt(x: number, z: number): number {
    // Smooth mountain rise in the north & natural perimeter cliff rim
    const distFromCenter = Math.sqrt(x * x + z * z);
    let h = 0;

    // Gentle terrain undulation outside the city center
    const cityMask = THREE.MathUtils.smoothstep(distFromCenter, 130, 240);
    const rolling =
      (Math.sin(x * 0.018) * Math.cos(z * 0.018) * 3.5 +
        Math.sin(x * 0.042 + 1.2) * Math.sin(z * 0.037) * 1.6) *
      cityMask;
    h += rolling;

    // Ironpeak Mountain Ridge in the North (z < -210)
    if (z < -200) {
      const mFactor = THREE.MathUtils.smoothstep(-z, 200, 420);
      h += mFactor * 16;
    }

    // Natural perimeter ridge outside playable limit (never a square box!)
    if (distFromCenter > PLAYABLE_LIMIT) {
      const rim = THREE.MathUtils.smoothstep(distFromCenter, PLAYABLE_LIMIT, WORLD_RADIUS);
      h += rim * 44 + Math.sin(x * 0.05) * Math.cos(z * 0.05) * 6 * rim;
    }

    // Flatten road corridors & hub plazas smoothly
    const roadDist = this.distanceToRoad(x, z);
    const roadFlatten = 1 - THREE.MathUtils.smoothstep(roadDist, 8, 22);
    // Mountain road gently climbs to y=12 at peak, other roads stay near y=0..2
    const roadBaseY = z < -200 ? THREE.MathUtils.smoothstep(-z, 200, 380) * 11.5 : 0;
    h = THREE.MathUtils.lerp(h, roadBaseY, roadFlatten);

    // Flatten landmark pads
    for (const lm of LANDMARKS) {
      const d = Math.hypot(x - lm.x, z - lm.z);
      if (d < 28) {
        const lmFlatten = 1 - THREE.MathUtils.smoothstep(d, 14, 28);
        h = THREE.MathUtils.lerp(h, roadBaseY, lmFlatten);
      }
    }

    // Ramp elevation check
    for (const r of this.ramps) {
      const dx = x - r.x;
      const dz = z - r.z;
      const cos = Math.cos(-r.yaw);
      const sin = Math.sin(-r.yaw);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) <= r.width * 0.5 && Math.abs(lz) <= r.length * 0.5) {
        const t = (lz + r.length * 0.5) / r.length; // 0 at base, 1 at lip
        h = Math.max(h, h + t * r.height);
      }
    }

    return h;
  }

  public isRoadSurface(x: number, z: number): boolean {
    return this.distanceToRoad(x, z) < 9.2;
  }

  public getRegionAt(x: number, z: number): WorldRegion {
    let best = WORLD_REGIONS[0];
    let bestScore = Infinity;
    for (const r of WORLD_REGIONS) {
      const d = Math.hypot(x - r.center.x, z - r.center.z) / r.radius;
      if (d < bestScore) {
        bestScore = d;
        best = r;
      }
    }
    return best;
  }

  public getNearestSafeZone(x: number, z: number): WorldLandmark | null {
    let best: WorldLandmark | null = null;
    let bestD = Infinity;
    for (const lm of LANDMARKS) {
      if (lm.type !== 'safe_zone') continue;
      const d = Math.hypot(x - lm.x, z - lm.z);
      if (d < bestD) {
        bestD = d;
        best = lm;
      }
    }
    return best;
  }

  public isInSafeZone(x: number, z: number): boolean {
    for (const lm of LANDMARKS) {
      if (lm.type === 'safe_zone' && Math.hypot(x - lm.x, z - lm.z) < 26) {
        return true;
      }
    }
    return false;
  }

  private buildTerrain(): void {
    const size = WORLD_RADIUS * 2.1;
    const segs = 136;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cCity = new THREE.Color('#272b33');
    const cDesert = new THREE.Color('#c28b52');
    const cForest = new THREE.Color('#2d4a2e');
    const cMountain = new THREE.Color('#5b626e');
    const cMilitary = new THREE.Color('#3b3a30');
    const cIndustrial = new THREE.Color('#33373d');
    const cVillage = new THREE.Color('#7c6d4f');
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = this.groundHeightAt(x, z);
      pos.setY(i, y);

      // Biome vertex coloring
      const region = this.getRegionAt(x, z);
      switch (region.biome) {
        case 'city':
          tmp.copy(cCity);
          break;
        case 'desert':
          tmp.copy(cDesert);
          break;
        case 'forest':
          tmp.copy(cForest);
          break;
        case 'mountain':
          tmp.copy(cMountain);
          break;
        case 'military':
          tmp.copy(cMilitary);
          break;
        case 'industrial':
          tmp.copy(cIndustrial);
          break;
        case 'village':
          tmp.copy(cVillage);
          break;
      }
      // Darken snow/granite peaks
      if (y > 18) {
        tmp.lerp(new THREE.Color('#64748b'), 0.65);
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this.textures.terrainGrid,
      roughness: 0.92,
      metalness: 0.04,
    });
    const terrain = new THREE.Mesh(geo, mat);
    terrain.receiveShadow = true;
    this.scene.add(terrain);
  }

  private buildRoadNetwork(): void {
    const roadMat = new THREE.MeshStandardMaterial({
      map: this.textures.asphalt,
      roughness: 0.72,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const dirtMat = new THREE.MeshStandardMaterial({
      map: this.textures.dirtRoad,
      roughness: 0.95,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    const nodeMap = new Map(ROAD_NODES.map((n) => [n.id, n]));
    const built = new Set<string>();

    for (const node of ROAD_NODES) {
      for (const nId of node.neighbors) {
        const key = [node.id, nId].sort().join('--');
        if (built.has(key)) continue;
        built.add(key);
        const other = nodeMap.get(nId);
        if (!other) continue;

        const dx = other.x - node.x;
        const dz = other.z - node.z;
        const dist = Math.hypot(dx, dz);
        const steps = Math.max(4, Math.ceil(dist / 16));
        const isTrail = node.id.startsWith('forest') || other.id.startsWith('forest');

        for (let i = 0; i < steps; i++) {
          const t0 = i / steps;
          const t1 = (i + 1) / steps;
          const x0 = THREE.MathUtils.lerp(node.x, other.x, t0);
          const z0 = THREE.MathUtils.lerp(node.z, other.z, t0);
          const x1 = THREE.MathUtils.lerp(node.x, other.x, t1);
          const z1 = THREE.MathUtils.lerp(node.z, other.z, t1);
          const y0 = this.groundHeightAt(x0, z0) + 0.06;
          const y1 = this.groundHeightAt(x1, z1) + 0.06;

          const segLen = Math.hypot(x1 - x0, z1 - z0) + 0.8;
          const mx = (x0 + x1) * 0.5;
          const my = (y0 + y1) * 0.5;
          const mz = (z0 + z1) * 0.5;

          const segGeo = new THREE.BoxGeometry(isTrail ? 11.5 : 14.5, 0.14, segLen);
          const mesh = new THREE.Mesh(segGeo, isTrail ? dirtMat : roadMat);
          mesh.position.set(mx, my, mz);
          mesh.lookAt(x1, y1, z1);
          mesh.receiveShadow = true;
          this.scene.add(mesh);
        }
      }

      // Junction roundabout/intersection pad
      const padY = this.groundHeightAt(node.x, node.z) + 0.07;
      const padGeo = new THREE.CylinderGeometry(8.2, 8.2, 0.14, 16);
      const pad = new THREE.Mesh(padGeo, roadMat);
      pad.position.set(node.x, padY, node.z);
      pad.receiveShadow = true;
      this.scene.add(pad);
    }
  }

  private addBoxCollider(x: number, z: number, w: number, d: number, height: number, tag: string): void {
    this.colliders.push({
      minX: x - w * 0.5,
      maxX: x + w * 0.5,
      minZ: z - d * 0.5,
      maxZ: z + d * 0.5,
      height,
      tag,
    });
  }

  private buildCity(): void {
    const cityBlocks = [
      { x: -65, z: -65, w: 26, d: 24, h: 48, accent: '#38bdf8' },
      { x: 65, z: -65, w: 28, d: 26, h: 62, accent: '#ef4444' },
      { x: -70, z: 65, w: 24, d: 28, h: 42, accent: '#f59e0b' },
      { x: 75, z: 75, w: 30, d: 24, h: 54, accent: '#38bdf8' },
      { x: -95, z: -30, w: 22, d: 22, h: 36, accent: '#a855f7' },
      { x: 95, z: 35, w: 24, d: 24, h: 44, accent: '#ef4444' },
      { x: -40, z: -105, w: 24, d: 20, h: 32, accent: '#22d3ee' },
      { x: 45, z: -105, w: 22, d: 22, h: 38, accent: '#f59e0b' },
      { x: -45, z: 105, w: 22, d: 22, h: 34, accent: '#38bdf8' },
      { x: 48, z: 105, w: 24, d: 22, h: 40, accent: '#ef4444' },
    ];

    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8, metalness: 0.15 });
    const facadeMat = new THREE.MeshStandardMaterial({
      map: this.textures.buildingWindows,
      roughness: 0.35,
      metalness: 0.5,
    });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.3 });

    for (const b of cityBlocks) {
      const baseY = this.groundHeightAt(b.x, b.z);
      const group = new THREE.Group();
      group.position.set(b.x, baseY, b.z);

      // 1. Podium lobby base
      const podium = new THREE.Mesh(new THREE.BoxGeometry(b.w + 2.5, 5, b.d + 2.5), concreteMat);
      podium.position.y = 2.5;
      podium.castShadow = true;
      podium.receiveShadow = true;
      group.add(podium);

      // 2. Main glazed tower
      const tower = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h - 5, b.d), facadeMat);
      tower.position.y = 5 + (b.h - 5) * 0.5;
      tower.castShadow = true;
      tower.receiveShadow = true;
      group.add(tower);

      // 3. Rooftop parapet & crown
      const crown = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.72, 3.2, b.d * 0.72), roofMat);
      crown.position.y = b.h + 1.6;
      group.add(crown);

      // 4. Illuminated architectural neon band
      const neonMat = new THREE.MeshStandardMaterial({
        color: b.accent,
        emissive: b.accent,
        emissiveIntensity: 1.6,
        roughness: 0.2,
      });
      const band = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.5, 0.8, b.d + 0.5), neonMat);
      band.position.y = b.h - 1.5;
      group.add(band);

      // 5. Spire antenna
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.4, 9, 8), roofMat);
      spire.position.y = b.h + 7.5;
      group.add(spire);

      this.scene.add(group);
      this.addBoxCollider(b.x, b.z, b.w + 2.5, b.d + 2.5, b.h, 'building');
    }

    // Streetlights along main city avenues
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8, roughness: 0.35 });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.4,
    });
    this.streetLampBulbs.push(bulbMat);

    const lampCoords = [
      [-11, -40], [11, -40], [-11, 40], [11, 40],
      [-11, -95], [11, -95], [-11, 95], [11, 95],
      [-45, -11], [45, -11], [-95, 11], [95, 11],
    ];
    for (const [lx, lz] of lampCoords) {
      const ly = this.groundHeightAt(lx, lz);
      const lamp = new THREE.Group();
      lamp.position.set(lx, ly, lz);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 7.5, 8), poleMat);
      pole.position.y = 3.75;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 0.16), poleMat);
      arm.position.set(lx < 0 ? 1 : -1, 7.4, 0);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.2, 0.4), bulbMat);
      bulb.position.set(lx < 0 ? 1.8 : -1.8, 7.25, 0);
      lamp.add(pole, arm, bulb);
      this.scene.add(lamp);
    }
  }

  private buildDesert(): void {
    const mesaMat = new THREE.MeshStandardMaterial({ color: 0xa15c38, roughness: 0.92, metalness: 0.04 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x7c3f23, roughness: 0.88, metalness: 0.05 });

    const mesas = [
      { x: 260, z: -155, r: 22, h: 24 },
      { x: 415, z: -120, r: 28, h: 32 },
      { x: 270, z: 35, r: 19, h: 18 },
      { x: 420, z: 40, r: 24, h: 26 },
      { x: 385, z: -260, r: 25, h: 30 },
    ];
    for (const m of mesas) {
      const y = this.groundHeightAt(m.x, m.z);
      const g = new THREE.Group();
      g.position.set(m.x, y, m.z);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(m.r * 0.72, m.r, m.h, 9), mesaMat);
      base.position.y = m.h * 0.5;
      base.castShadow = true;
      base.receiveShadow = true;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(m.r * 0.78, m.r * 0.74, 3, 9), capMat);
      cap.position.y = m.h + 1.5;
      g.add(base, cap);
      this.scene.add(g);
      this.addBoxCollider(m.x, m.z, m.r * 1.4, m.r * 1.4, m.h, 'mesa');
    }

    // Sandstone Arch over Desert Canyon cache
    const archGroup = new THREE.Group();
    const ax = 390;
    const az = -165;
    archGroup.position.set(ax, this.groundHeightAt(ax, az), az);
    const leftPillar = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.5, 16, 8), mesaMat);
    leftPillar.position.set(-10, 8, 0);
    const rightPillar = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.5, 16, 8), mesaMat);
    rightPillar.position.set(10, 8, 0);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(26, 4.2, 6.5), capMat);
    lintel.position.set(0, 16.5, 0);
    archGroup.add(leftPillar, rightPillar, lintel);
    this.scene.add(archGroup);
    this.addBoxCollider(ax - 10, az, 7, 7, 16, 'arch_pillar');
    this.addBoxCollider(ax + 10, az, 7, 7, 16, 'arch_pillar');

    // Instanced Desert Cacti & Rocks
    const cactusGeo = new THREE.CylinderGeometry(0.45, 0.55, 4.5, 7);
    const cactusMat = new THREE.MeshStandardMaterial({ color: 0x3f7a44, roughness: 0.85 });
    const count = 75;
    const cacti = new THREE.InstancedMesh(cactusGeo, cactusMat, count);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let placed = 0;
    for (let i = 0; i < 200 && placed < count; i++) {
      const cx = 195 + Math.random() * 240;
      const cz = -290 + Math.random() * 410;
      if (this.distanceToRoad(cx, cz) < 16) continue;
      const cy = this.groundHeightAt(cx, cz);
      const scale = 0.75 + Math.random() * 0.7;
      dummy.position.set(cx, cy + 2.2 * scale, cz);
      dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      cacti.setMatrixAt(placed, dummy.matrix);
      color.setHSL(0.32 + Math.random() * 0.05, 0.35, 0.28 + Math.random() * 0.12);
      cacti.setColorAt(placed, color);
      placed++;
    }
    cacti.count = placed;
    cacti.instanceMatrix.needsUpdate = true;
    if (cacti.instanceColor) cacti.instanceColor.needsUpdate = true;
    cacti.computeBoundingSphere();
    cacti.castShadow = true;
    this.scene.add(cacti);
  }

  private buildForest(): void {
    // Instanced multi-tier pine trees (trunks + cones)
    const maxTrees = 180;
    const trunkGeo = new THREE.CylinderGeometry(0.45, 0.65, 5.5, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3321, roughness: 0.92 });
    const canopyGeo = new THREE.ConeGeometry(3.2, 9.5, 8);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x1e4d2b, roughness: 0.85 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, maxTrees);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, maxTrees);
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();

    let placed = 0;
    for (let i = 0; i < 450 && placed < maxTrees; i++) {
      const tx = -185 - Math.random() * 255;
      const tz = -310 + Math.random() * 430;
      if (this.distanceToRoad(tx, tz) < 15) continue;
      if (Math.hypot(tx + 365, tz + 155) < 25) continue; // Keep ranger post clear
      const ty = this.groundHeightAt(tx, tz);
      const s = 0.82 + Math.random() * 0.45;

      dummy.position.set(tx, ty + 2.7 * s, tz);
      dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      trunks.setMatrixAt(placed, dummy.matrix);

      dummy.position.set(tx, ty + 8.6 * s, tz);
      dummy.updateMatrix();
      canopies.setMatrixAt(placed, dummy.matrix);

      tint.setHSL(0.35 + (Math.random() - 0.5) * 0.06, 0.45, 0.22 + Math.random() * 0.12);
      canopies.setColorAt(placed, tint);

      if (placed % 2 === 0) {
        this.addBoxCollider(tx, tz, 1.8 * s, 1.8 * s, 10 * s, 'tree');
      }
      placed++;
    }

    trunks.count = placed;
    canopies.count = placed;
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    canopies.computeBoundingSphere();
    canopies.castShadow = true;
    this.scene.add(trunks, canopies);
  }

  private buildMountains(): void {
    // Alpine rocky outcrops + Ironpeak Radio Relay Tower
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9, metalness: 0.08 });
    const rockGeo = new THREE.DodecahedronGeometry(6, 1);
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, 70);
    const dummy = new THREE.Object3D();
    let placed = 0;

    for (let i = 0; i < 180 && placed < 70; i++) {
      const rx = -340 + Math.random() * 680;
      const rz = -230 - Math.random() * 230;
      if (this.distanceToRoad(rx, rz) < 16) continue;
      const ry = this.groundHeightAt(rx, rz);
      const sx = 0.7 + Math.random() * 1.4;
      const sy = 0.8 + Math.random() * 1.8;
      dummy.position.set(rx, ry + 2.5 * sy, rz);
      dummy.rotation.set(Math.random(), Math.random(), Math.random());
      dummy.scale.set(sx, sy, sx);
      dummy.updateMatrix();
      rocks.setMatrixAt(placed, dummy.matrix);
      this.addBoxCollider(rx, rz, 7 * sx, 7 * sx, 8 * sy, 'rock');
      placed++;
    }
    rocks.count = placed;
    rocks.instanceMatrix.needsUpdate = true;
    rocks.computeBoundingSphere();
    rocks.castShadow = true;
    this.scene.add(rocks);

    // Ironpeak Radio Tower at summit
    const tx = 28;
    const tz = -395;
    const ty = this.groundHeightAt(tx, tz);
    const tower = new THREE.Group();
    tower.position.set(tx, ty, tz);
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75, roughness: 0.35 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.5 });
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 2.4, 34, 6), steelMat);
    mast.position.y = 17;
    mast.castShadow = true;
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 0.8, 1.5, 12), steelMat);
    dish.position.set(0, 26, 2);
    dish.rotation.x = Math.PI * 0.35;
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 10), redMat);
    beacon.position.y = 34.5;
    tower.add(mast, dish, beacon);
    this.scene.add(tower);
    this.addBoxCollider(tx, tz, 5, 5, 34, 'radio_tower');
  }

  private buildMilitaryBase(): void {
    const bunkerMat = new THREE.MeshStandardMaterial({ color: 0x4b5340, roughness: 0.85, metalness: 0.15 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.75 });
    const accentMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.8 });

    const bunkers = [
      { x: 280, z: 255, w: 18, d: 14, h: 7 },
      { x: 325, z: 295, w: 20, d: 14, h: 8 },
      { x: 265, z: 315, w: 14, d: 18, h: 6.5 },
    ];
    for (const bk of bunkers) {
      const y = this.groundHeightAt(bk.x, bk.z);
      const g = new THREE.Group();
      g.position.set(bk.x, y, bk.z);
      const hull = new THREE.Mesh(new THREE.BoxGeometry(bk.w, bk.h, bk.d), bunkerMat);
      hull.position.y = bk.h * 0.5;
      hull.castShadow = true;
      hull.receiveShadow = true;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(bk.w + 1.5, 1.2, bk.d + 1.5), steelMat);
      roof.position.y = bk.h + 0.6;
      const slit = new THREE.Mesh(new THREE.BoxGeometry(bk.w * 0.7, 0.7, bk.d + 0.3), accentMat);
      slit.position.y = bk.h * 0.65;
      g.add(hull, roof, slit);
      this.scene.add(g);
      this.addBoxCollider(bk.x, bk.z, bk.w, bk.d, bk.h, 'bunker');
    }

    // Watchtower with rotating radar dish
    const wx = 310;
    const wz = 250;
    const wy = this.groundHeightAt(wx, wz);
    const wt = new THREE.Group();
    wt.position.set(wx, wy, wz);
    const legs = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 3.8, 15, 6), steelMat);
    legs.position.y = 7.5;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(6.5, 3.8, 6.5), bunkerMat);
    cabin.position.y = 16.5;
    const radarPivot = new THREE.Group();
    radarPivot.position.set(0, 19.8, 0);
    const dish = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.8, 0.4), steelMat);
    radarPivot.add(dish);
    this.radarDishes.push(radarPivot);
    wt.add(legs, cabin, radarPivot);
    this.scene.add(wt);
    this.addBoxCollider(wx, wz, 6.5, 6.5, 19, 'watchtower');
  }

  private buildIndustrialZone(): void {
    const corrMat = new THREE.MeshStandardMaterial({
      map: this.textures.industrialMetal,
      roughness: 0.55,
      metalness: 0.65,
    });
    const tankMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.78 });
    const stackMat = new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.75 });

    // Warehouse halls
    const halls = [
      { x: -275, z: 225, w: 26, d: 16, h: 12 },
      { x: -325, z: 270, w: 22, d: 28, h: 14 },
    ];
    for (const hl of halls) {
      const y = this.groundHeightAt(hl.x, hl.z);
      const g = new THREE.Group();
      g.position.set(hl.x, y, hl.z);
      const body = new THREE.Mesh(new THREE.BoxGeometry(hl.w, hl.h, hl.d), corrMat);
      body.position.y = hl.h * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(hl.w + 1, 1.4, hl.d + 1), stackMat);
      roof.position.y = hl.h + 0.7;
      g.add(body, roof);
      this.scene.add(g);
      this.addBoxCollider(hl.x, hl.z, hl.w, hl.d, hl.h, 'warehouse');
    }

    // Cylindrical oil/chemical tanks & smokestacks
    const tanks = [
      { x: -260, z: 295, r: 7, h: 16 },
      { x: -278, z: 305, r: 7, h: 16 },
    ];
    for (const tk of tanks) {
      const y = this.groundHeightAt(tk.x, tk.z);
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(tk.r, tk.r, tk.h, 16), tankMat);
      mesh.position.set(tk.x, y + tk.h * 0.5, tk.z);
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.addBoxCollider(tk.x, tk.z, tk.r * 1.9, tk.r * 1.9, tk.h, 'tank');
    }

    // Smokestacks
    for (const sx of [-315, -330]) {
      const sz = 235;
      const y = this.groundHeightAt(sx, sz);
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.4, 34, 12), stackMat);
      stack.position.set(sx, y + 17, sz);
      stack.castShadow = true;
      this.scene.add(stack);
      this.addBoxCollider(sx, sz, 4.5, 4.5, 34, 'smokestack');
    }
  }

  private buildVillage(): void {
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xd6bfa3, roughness: 0.9 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.85 });

    const huts = [
      { x: -28, z: 325, w: 10, d: 8, h: 5 },
      { x: 42, z: 320, w: 11, d: 9, h: 5.5 },
      { x: 52, z: 365, w: 9, d: 10, h: 5 },
      { x: -20, z: 375, w: 12, d: 9, h: 5.5 },
    ];
    for (const h of huts) {
      const y = this.groundHeightAt(h.x, h.z);
      const g = new THREE.Group();
      g.position.set(h.x, y, h.z);
      const body = new THREE.Mesh(new THREE.BoxGeometry(h.w, h.h, h.d), wallMat);
      body.position.y = h.h * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(h.w, h.d) * 0.78, 3.6, 4), roofMat);
      roof.position.y = h.h + 1.8;
      roof.rotation.y = Math.PI * 0.25;
      g.add(body, roof);
      this.scene.add(g);
      this.addBoxCollider(h.x, h.z, h.w, h.d, h.h, 'village_hut');
    }
  }

  private buildLandmarks(): void {
    for (const lm of LANDMARKS) {
      const y = this.groundHeightAt(lm.x, lm.z);
      const g = new THREE.Group();
      g.position.set(lm.x, y, lm.z);

      if (lm.type === 'gas_station') {
        const canopyMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4, metalness: 0.4 });
        const pillarMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5, metalness: 0.5 });
        const pumpMat = new THREE.MeshStandardMaterial({
          color: 0x22c55e,
          emissive: 0x16a34a,
          emissiveIntensity: 0.9,
        });
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(16, 1.2, 10), canopyMat);
        canopy.position.y = 6.2;
        canopy.castShadow = true;
        g.add(canopy);
        for (const px of [-6, 6]) {
          for (const pz of [-3.5, 3.5]) {
            const p = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 6, 8), pillarMat);
            p.position.set(px, 3, pz);
            g.add(p);
          }
        }
        for (const px of [-3, 3]) {
          const pump = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.2, 0.9), pumpMat);
          pump.position.set(px, 1.1, 0);
          g.add(pump);
        }
      } else if (lm.type === 'garage') {
        const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.6 });
        const neonMat = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: 1.4,
        });
        const bay = new THREE.Mesh(new THREE.BoxGeometry(15, 7, 12), frameMat);
        bay.position.set(0, 3.5, -5);
        bay.castShadow = true;
        const arch = new THREE.Mesh(new THREE.BoxGeometry(11, 0.7, 0.7), neonMat);
        arch.position.set(0, 6.2, 1.2);
        const pad = new THREE.Mesh(
          new THREE.RingGeometry(4.2, 5.2, 24),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide }),
        );
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(0, 0.12, 4.5);
        g.add(bay, arch, pad);
        this.addBoxCollider(lm.x, lm.z - 5, 15, 12, 7, 'garage');
      } else if (lm.type === 'safe_zone') {
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0x10b981,
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
        });
        const ring = new THREE.Mesh(new THREE.RingGeometry(18, 19.5, 48), ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.14;
        g.add(ring);
        this.safeZoneRings.push(ring);
      } else if (lm.type === 'loot') {
        const crate = new THREE.Mesh(
          new THREE.BoxGeometry(2.1, 1.4, 1.4),
          new THREE.MeshStandardMaterial({
            color: 0xf59e0b,
            emissive: 0xd97706,
            emissiveIntensity: 0.75,
            roughness: 0.35,
            metalness: 0.5,
          }),
        );
        crate.position.y = 0.75;
        crate.castShadow = true;
        const beacon = new THREE.Mesh(
          new THREE.CylinderGeometry(0.15, 0.15, 14, 8),
          new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.35 }),
        );
        beacon.position.y = 7;
        g.add(crate, beacon);
        this.lootCrates.push({
          id: lm.id,
          mesh: g,
          x: lm.x,
          y,
          z: lm.z,
          collected: false,
          respawnTimer: 0,
        });
      }

      this.scene.add(g);
      this.landmarkMeshes.set(lm.id, g);
    }
  }

  private buildRamps(): void {
    const rampSpecs: JumpRamp[] = [
      { x: 0, z: -85, yaw: 0, width: 7, length: 14, height: 3.4 },
      { x: 295, z: -70, yaw: Math.PI / 2, width: 7.5, length: 15, height: 4.0 },
      { x: -245, z: 195, yaw: Math.PI / 4, width: 7, length: 13, height: 3.5 },
    ];
    const rampMat = new THREE.MeshStandardMaterial({
      map: this.textures.industrialMetal,
      roughness: 0.55,
      metalness: 0.5,
    });

    for (const r of rampSpecs) {
      this.ramps.push(r);
      const baseY = this.groundHeightAt(r.x, r.z) - r.height * 0.15;
      const shape = new THREE.Shape();
      shape.moveTo(-r.length * 0.5, 0);
      shape.lineTo(r.length * 0.5, 0);
      shape.lineTo(r.length * 0.5, r.height);
      shape.closePath();

      const geo = new THREE.ExtrudeGeometry(shape, { depth: r.width, bevelEnabled: false });
      geo.rotateY(Math.PI / 2);
      geo.translate(-r.width * 0.5, 0, 0);
      const mesh = new THREE.Mesh(geo, rampMat);
      mesh.position.set(r.x, baseY, r.z);
      mesh.rotation.y = r.yaw;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    }
  }

  private buildExplosiveBarrels(): void {
    const barrelMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.45,
      metalness: 0.4,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.5,
    });

    const coords = [
      [278, 278], [312, 272], [295, 295], [338, 285],
      [-282, 248], [-302, 265], [-270, 275], [-318, 245],
      [322, -212], [342, -230], [235, -52],
    ];

    coords.forEach(([bx, bz], idx) => {
      const by = this.groundHeightAt(bx, bz);
      const g = new THREE.Group();
      g.position.set(bx, by, bz);
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.65, 12), barrelMat);
      drum.position.y = 0.82;
      drum.castShadow = true;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.3, 12), stripeMat);
      band.position.y = 0.85;
      g.add(drum, band);
      this.scene.add(g);
      this.barrels.push({
        id: `barrel_${idx}`,
        mesh: g,
        x: bx,
        y: by,
        z: bz,
        hp: 40,
        exploded: false,
        respawnTimer: 0,
      });
    });
  }

  private buildTraffic(): void {
    const carColors = [0xe2e8f0, 0x3b82f6, 0x64748b, 0xf59e0b, 0x10b981, 0x475569];
    const chassisGeo = new THREE.BoxGeometry(2.1, 0.9, 4.4);
    const cabinGeo = new THREE.BoxGeometry(1.75, 0.72, 2.2);
    const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 10);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.85 });

    const nodeCount = ROAD_NODES.length;
    for (let i = 0; i < 14; i++) {
      const fromIdx = (i * 2) % nodeCount;
      const fromNode = ROAD_NODES[fromIdx];
      const toId = fromNode.neighbors[0];
      const toIdx = ROAD_NODES.findIndex((n) => n.id === toId);
      if (toIdx < 0) continue;

      const g = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({
        color: carColors[i % carColors.length],
        roughness: 0.32,
        metalness: 0.65,
      });
      const body = new THREE.Mesh(chassisGeo, bodyMat);
      body.position.y = 0.75;
      body.castShadow = true;
      const cabin = new THREE.Mesh(cabinGeo, glassMat);
      cabin.position.set(0, 1.48, -0.2);
      g.add(body, cabin);

      for (const wx of [-0.98, 0.98]) {
        for (const wz of [-1.35, 1.35]) {
          const w = new THREE.Mesh(wheelGeo, wheelMat);
          w.position.set(wx, 0.38, wz);
          g.add(w);
        }
      }

      const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfef08a, emissiveIntensity: 1.4 });
      const tailMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.4 });
      const hl = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.2, 0.1), headMat);
      hl.position.set(0, 0.72, 2.22);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.2, 0.1), tailMat);
      tl.position.set(0, 0.72, -2.22);
      g.add(hl, tl);

      const y = this.groundHeightAt(fromNode.x, fromNode.z);
      g.position.set(fromNode.x, y, fromNode.z);
      this.scene.add(g);

      this.traffic.push({
        mesh: g,
        x: fromNode.x,
        y,
        z: fromNode.z,
        yaw: 0,
        speed: 14 + (i % 4) * 3,
        fromNodeIdx: fromIdx,
        toNodeIdx: toIdx,
        progress: (i * 0.23) % 1,
        radius: 2.3,
      });
    }
  }

  private buildWeatherParticles(): void {
    const rainCount = this.isSoftwareGl ? 600 : 1800;
    const rainGeo = new THREE.BufferGeometry();
    const rainPos = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      rainPos[i * 3] = (Math.random() - 0.5) * 140;
      rainPos[i * 3 + 1] = Math.random() * 55;
      rainPos[i * 3 + 2] = (Math.random() - 0.5) * 140;
    }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    const rainMat = new THREE.PointsMaterial({
      color: 0xbae6fd,
      size: 0.35,
      transparent: true,
      opacity: 0.65,
    });
    this.rainPoints = new THREE.Points(rainGeo, rainMat);
    this.rainPoints.visible = false;
    this.rainPoints.frustumCulled = false;
    this.scene.add(this.rainPoints);

    const dustCount = this.isSoftwareGl ? 400 : 1100;
    const dustGeo = new THREE.BufferGeometry();
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 150;
      dustPos[i * 3 + 1] = Math.random() * 22;
      dustPos[i * 3 + 2] = (Math.random() - 0.5) * 150;
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0xf59e0b,
      size: 0.65,
      transparent: true,
      opacity: 0.42,
    });
    this.dustPoints = new THREE.Points(dustGeo, dustMat);
    this.dustPoints.visible = false;
    this.dustPoints.frustumCulled = false;
    this.scene.add(this.dustPoints);
  }

  public update(
    dt: number,
    timeOfDay: number,
    weather: WeatherType,
    focusX: number,
    focusZ: number,
  ): void {
    this.currentWeather = weather;

    // 1. Dynamic Day / Night Cycle lighting & atmosphere
    const sunAngle = ((timeOfDay - 6) / 24) * Math.PI * 2;
    const sunHeight = Math.sin(sunAngle);
    const sunHoriz = Math.cos(sunAngle);
    this.sunLight.position.set(focusX + sunHoriz * 180, Math.max(15, sunHeight * 210), focusZ + 80);
    this.sunLight.target.position.set(focusX, 0, focusZ);
    this.sunLight.target.updateMatrixWorld();

    const dayAmount = THREE.MathUtils.clamp((sunHeight + 0.25) / 1.15, 0, 1);
    const isDusk = Math.abs(sunHeight) < 0.28;

    // Sky & fog mood
    if (weather === WeatherType.SANDSTORM) {
      this.skyColor.set('#92400e').lerp(new THREE.Color('#27180c'), 1 - dayAmount);
      this.sunLight.intensity = 0.9 + dayAmount * 0.5;
    } else if (weather === WeatherType.RAIN) {
      this.skyColor.set('#334155').lerp(new THREE.Color('#090d16'), 1 - dayAmount);
      this.sunLight.intensity = 0.65 + dayAmount * 0.55;
    } else if (weather === WeatherType.NIGHT_FOG) {
      this.skyColor.set('#1e293b').lerp(new THREE.Color('#07090f'), 0.65);
      this.sunLight.intensity = 0.45 + dayAmount * 0.5;
    } else {
      const daySky = new THREE.Color('#60a5fa');
      const duskSky = new THREE.Color('#c2410c');
      const nightSky = new THREE.Color('#090c15');
      this.skyColor.copy(nightSky).lerp(isDusk ? duskSky : daySky, dayAmount);
      this.sunLight.intensity = 0.35 + dayAmount * 1.75;
    }

    this.sunLight.color.set(isDusk ? '#fb923c' : dayAmount > 0.3 ? '#fff3dc' : '#93c5fd');
    this.hemiLight.intensity = 0.34 + dayAmount * 0.52;
    this.fogColor.copy(this.skyColor);
    this.scene.background = this.skyColor;

    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.copy(this.fogColor);
    fog.density =
      weather === WeatherType.SANDSTORM
        ? 0.0068
        : weather === WeatherType.NIGHT_FOG
        ? 0.0058
        : weather === WeatherType.RAIN
        ? 0.0038
        : 0.0018;

    // Street lamp glow at night
    const lampGlow = dayAmount < 0.35 ? 2.2 : 0.25;
    for (const mat of this.streetLampBulbs) {
      mat.emissiveIntensity = lampGlow;
    }

    // 2. Radar dish & safe zone animations
    for (const r of this.radarDishes) {
      r.rotation.y += dt * 0.8;
    }
    const pulse = 1 + Math.sin(performance.now() * 0.003) * 0.025;
    for (const ring of this.safeZoneRings) {
      ring.scale.set(pulse, pulse, 1);
    }

    // 3. Barrel & Loot respawns
    for (const b of this.barrels) {
      if (b.exploded) {
        b.respawnTimer -= dt;
        if (b.respawnTimer <= 0) {
          b.exploded = false;
          b.hp = 40;
          b.mesh.visible = true;
        }
      }
    }
    for (const lc of this.lootCrates) {
      if (lc.collected) {
        lc.respawnTimer -= dt;
        if (lc.respawnTimer <= 0) {
          lc.collected = false;
          lc.mesh.visible = true;
        }
      } else {
        lc.mesh.children[0].rotation.y += dt * 1.1;
      }
    }

    // 4. Update Traffic Vehicles along ROAD_NODES
    for (const car of this.traffic) {
      const fromNode = ROAD_NODES[car.fromNodeIdx];
      const toNode = ROAD_NODES[car.toNodeIdx];
      const segLen = Math.max(1, Math.hypot(toNode.x - fromNode.x, toNode.z - fromNode.z));
      car.progress += (car.speed * dt) / segLen;

      if (car.progress >= 1) {
        car.progress = 0;
        const prevIdx = car.fromNodeIdx;
        car.fromNodeIdx = car.toNodeIdx;
        const nextNode = ROAD_NODES[car.fromNodeIdx];
        const choices = nextNode.neighbors.filter((id) => ROAD_NODES[prevIdx]?.id !== id);
        const pickId =
          choices.length > 0
            ? choices[Math.floor(Math.random() * choices.length)]
            : nextNode.neighbors[0];
        const nextIdx = ROAD_NODES.findIndex((n) => n.id === pickId);
        if (nextIdx >= 0) car.toNodeIdx = nextIdx;
      }

      const fn = ROAD_NODES[car.fromNodeIdx];
      const tn = ROAD_NODES[car.toNodeIdx];
      const dx = tn.x - fn.x;
      const dz = tn.z - fn.z;
      const targetYaw = Math.atan2(dx, dz);
      // Right-hand lane offset
      const rightX = Math.cos(targetYaw) * 3.1;
      const rightZ = -Math.sin(targetYaw) * 3.1;

      car.x = THREE.MathUtils.lerp(fn.x, tn.x, car.progress) + rightX;
      car.z = THREE.MathUtils.lerp(fn.z, tn.z, car.progress) + rightZ;
      car.y = this.groundHeightAt(car.x, car.z);
      car.yaw = targetYaw;
      car.mesh.position.set(car.x, car.y, car.z);
      car.mesh.rotation.y = targetYaw;
    }

    // 5. Weather particles centered around focus position
    if (this.rainPoints) {
      this.rainPoints.visible = weather === WeatherType.RAIN;
      if (this.rainPoints.visible) {
        this.rainPoints.position.set(focusX, 0, focusZ);
        const arr = this.rainPoints.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < arr.count; i++) {
          let y = arr.getY(i) - dt * 52;
          if (y < 0) y = 55;
          arr.setY(i, y);
        }
        arr.needsUpdate = true;
      }
    }
    if (this.dustPoints) {
      this.dustPoints.visible = weather === WeatherType.SANDSTORM;
      if (this.dustPoints.visible) {
        this.dustPoints.position.set(focusX, 0, focusZ);
        const arr = this.dustPoints.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < arr.count; i++) {
          let x = arr.getX(i) + dt * 28;
          if (x > 75) x = -75;
          arr.setX(i, x);
        }
        arr.needsUpdate = true;
      }
    }
  }

  public resolveCircleCollision(x: number, z: number, radius: number): { x: number; z: number; hit: boolean } {
    let outX = x;
    let outZ = z;
    let hit = false;

    // World boundary clamp (circular outer mountain rim)
    const dist = Math.hypot(outX, outZ);
    if (dist > PLAYABLE_LIMIT - 4) {
      const scale = (PLAYABLE_LIMIT - 4) / dist;
      outX *= scale;
      outZ *= scale;
      hit = true;
    }

    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      const closestX = Math.max(c.minX, Math.min(outX, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(outZ, c.maxZ));
      const dx = outX - closestX;
      const dz = outZ - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        hit = true;
        const d = Math.sqrt(distSq);
        if (d > 0.0001) {
          const push = radius - d;
          outX += (dx / d) * push;
          outZ += (dz / d) * push;
        } else {
          outX += radius;
        }
      }
    }

    // Traffic car collision
    for (let i = 0; i < this.traffic.length; i++) {
      const car = this.traffic[i];
      const dx = outX - car.x;
      const dz = outZ - car.z;
      const minD = radius + car.radius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 0.0001) {
        hit = true;
        const d = Math.sqrt(dSq);
        const push = minD - d;
        outX += (dx / d) * push;
        outZ += (dz / d) * push;
      }
    }

    return { x: outX, z: outZ, hit };
  }

  public getCurrentWeather(): WeatherType {
    return this.currentWeather;
  }
}
