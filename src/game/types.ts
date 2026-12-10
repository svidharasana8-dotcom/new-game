export enum ControlMode {
  AI_DRIVER_PLAYER_SHOOTER = 'AI_DRIVER_PLAYER_SHOOTER',
  PLAYER_DRIVER_AI_SHOOTER = 'PLAYER_DRIVER_AI_SHOOTER',
  ON_FOOT = 'ON_FOOT',
}

export enum AICompanionState {
  IDLE = 'IDLE',
  DRIVING = 'DRIVING',
  FOLLOWING = 'FOLLOWING',
  COMBAT_SUPPORT = 'COMBAT_SUPPORT',
  NAVIGATION = 'NAVIGATION',
  AVOIDANCE = 'AVOIDANCE',
  EMERGENCY_STOP = 'EMERGENCY_STOP',
  PASSENGER_MODE = 'PASSENGER_MODE',
}

export enum EnemyState {
  PATROL = 'PATROL',
  DETECT = 'DETECT',
  PURSUE = 'PURSUE',
  TAKE_COVER = 'TAKE_COVER',
  ATTACK = 'ATTACK',
  RETREAT = 'RETREAT',
}

export enum WeatherType {
  CLEAR = 'CLEAR',
  RAIN = 'RAIN',
  SANDSTORM = 'SANDSTORM',
  NIGHT_FOG = 'NIGHT_FOG',
}

export enum GameMode {
  FREE_ROAM = 'FREE_ROAM',
  STORY = 'STORY',
  MOTO_COMBAT = 'MOTO_COMBAT',
  SURVIVAL = 'SURVIVAL',
  TIME_TRIAL = 'TIME_TRIAL',
  AI_COMPANION = 'AI_COMPANION',
  ENEMY_TERRITORY = 'ENEMY_TERRITORY',
  VEHICLE_COLLECTION = 'VEHICLE_COLLECTION',
}

export type DifficultyLevel = 'Rookie' | 'Veteran' | 'Apex';

export type MotorcycleCategory =
  | 'Sport'
  | 'Street'
  | 'Off-Road'
  | 'Heavy'
  | 'Adventure'
  | 'Futuristic';

export type WeaponCategory =
  | 'Pistol'
  | 'Assault Rifle'
  | 'Shotgun'
  | 'Sniper'
  | 'SMG'
  | 'Special';

export type WeaponRarity = 'Common' | 'Uncommon' | 'Rare' | 'Epic' | 'Legendary';

export interface MotorcycleSpec {
  id: string;
  name: string;
  category: MotorcycleCategory;
  description: string;
  price: number;
  maxSpeed: number; // km/h display & physics scale
  acceleration: number; // 1-100
  handling: number; // 1-100
  braking: number; // 1-100
  durability: number; // HP
  fuelCapacity: number; // Liters
  offroadGrip: number; // 0.5-1.2
  jumpForce: number;
  defaultColor: string;
  rimStyle: 'sport' | 'spoked' | 'heavy' | 'futuristic';
}

export interface MotorcycleUpgrades {
  engine: number; // 0..3
  handling: number; // 0..3
  armor: number; // 0..3
  fuel: number; // 0..3
}

export interface WeaponSpec {
  id: string;
  slot: number; // 1..6
  name: string;
  category: WeaponCategory;
  rarity: WeaponRarity;
  description: string;
  damage: number;
  fireRate: number; // shots per second
  magSize: number;
  reserveMax: number;
  reloadTime: number; // seconds
  range: number;
  spread: number;
  pellets: number;
  projectileSpeed: number;
  color: string;
  zoomFov: number;
  automatic: boolean;
}

export interface WeaponState {
  id: string;
  ammoInMag: number;
  reserveAmmo: number;
  upgradeLevel: number; // 0..3
  finishColor: string;
  unlocked: boolean;
}

export interface WorldRegion {
  id: string;
  name: string;
  biome: 'city' | 'desert' | 'forest' | 'mountain' | 'military' | 'industrial' | 'village';
  center: { x: number; z: number };
  radius: number;
  description: string;
  dangerLevel: 'Safe' | 'Low' | 'Moderate' | 'High' | 'Extreme';
  color: string;
}

export interface WorldLandmark {
  id: string;
  name: string;
  type: 'gas_station' | 'garage' | 'safe_zone' | 'loot' | 'enemy_base';
  x: number;
  z: number;
  regionId: string;
}

export interface MissionDef {
  id: string;
  title: string;
  mode: GameMode;
  recommendedRole: ControlMode;
  description: string;
  regionId: string;
  targetX: number;
  targetZ: number;
  rewardCredits: number;
  enemyCount: number;
  timeLimitSec?: number;
  checkpoints?: Array<{ x: number; z: number }>;
}

export interface CharacterCustomization {
  playerSuitColor: string;
  playerHelmetColor: string;
  playerVisorColor: string;
  companionName: string;
  companionSuitColor: string;
  companionHelmetColor: string;
  companionVisorColor: string;
}

export interface GameSettings {
  masterVolume: number;
  sfxVolume: number;
  engineVolume: number;
  difficulty: DifficultyLevel;
  weather: WeatherType;
  autoTimeCycle: boolean;
  fixedTimeOfDay: number; // 0..24 hours
  mobileControls: boolean;
  mouseSensitivity: number;
  invertY: boolean;
}

export interface SaveData {
  credits: number;
  selectedBikeId: string;
  unlockedBikeIds: string[];
  bikeColors: Record<string, string>;
  bikeUpgrades: Record<string, MotorcycleUpgrades>;
  weapons: Record<string, WeaponState>;
  activeWeaponSlot: number;
  character: CharacterCustomization;
  settings: GameSettings;
  completedMissionIds: string[];
  collectedCaches: string[];
  bestSurvivalWave: number;
  bestTimeTrialSec: number | null;
}

export interface MinimapBlip {
  x: number;
  z: number;
  type: 'enemy' | 'traffic' | 'objective' | 'waypoint' | 'gas' | 'garage' | 'safe' | 'loot';
  label?: string;
}

export interface HUDState {
  isPlaying: boolean;
  isPaused: boolean;
  controlMode: ControlMode;
  aiState: AICompanionState;
  aiDialogue: string;
  health: number;
  maxHealth: number;
  armor: number;
  maxArmor: number;
  bikeHealth: number;
  bikeMaxHealth: number;
  fuel: number;
  maxFuel: number;
  speedKmh: number;
  isDrifting: boolean;
  isWheelie: boolean;
  isAiming: boolean;
  isReloading: boolean;
  reloadProgress: number;
  activeWeapon: WeaponSpec;
  activeWeaponState: WeaponState;
  allWeapons: Array<{ spec: WeaponSpec; state: WeaponState }>;
  playerPos: { x: number; y: number; z: number };
  playerYaw: number;
  bikePos: { x: number; y: number; z: number };
  currentRegion: WorldRegion;
  activeMission: MissionDef | null;
  missionProgressText: string;
  missionTimerSec: number | null;
  survivalWave: number;
  enemiesRemaining: number;
  kills: number;
  credits: number;
  timeOfDay: number; // 0..24
  weather: WeatherType;
  waypoint: { x: number; z: number } | null;
  nearbyPrompt: string | null;
  hitMarkerTimer: number;
  damageFlashTimer: number;
  minimapBlips: MinimapBlip[];
  missionBanner: { title: string; subtitle: string; type: 'info' | 'success' | 'danger' } | null;
  inSafeZone: boolean;
  seatSwapProgress: number; // 0 when idle, >0..1 during swap animation
}

export interface MobileInputState {
  moveX: number; // -1..1
  moveY: number; // -1..1
  accelerate: boolean;
  brake: boolean;
  drift: boolean;
  shoot: boolean;
  aim: boolean;
  lookDeltaX: number;
  lookDeltaY: number;
}
