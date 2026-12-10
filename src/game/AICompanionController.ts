import * as THREE from 'three';
import { AICombatSupport } from './AICombatSupport';
import { AIDriver, AIDriverOutput } from './AIDriver';
import { AudioEngine } from './AudioEngine';
import { EnemyEntity } from './EnemyController';
import { AICompanionState, ControlMode } from './types';
import { WeaponManager } from './WeaponManager';
import { WorldManager } from './WorldManager';

export class AICompanionController {
  public readonly driver = new AIDriver();
  public readonly combat = new AICombatSupport();

  public state: AICompanionState = AICompanionState.PASSENGER_MODE;
  public dialogue = 'Ready on your six. Take the bars or switch seats anytime (F).';
  private dialogueTimer = 4.0;
  private lastEventKey = '';

  public setDialogue(key: string, text: string, duration = 4.2): void {
    if (this.lastEventKey === key && this.dialogueTimer > 0.5) return;
    this.lastEventKey = key;
    this.dialogue = text;
    this.dialogueTimer = duration;
  }

  public update(
    dt: number,
    controlMode: ControlMode,
    bikePos: THREE.Vector3,
    bikeYaw: number,
    bikeSpeed: number,
    companionPos: THREE.Vector3,
    destination: { x: number; z: number } | null,
    inSafeZone: boolean,
    lowFuel: boolean,
    world: WorldManager,
    enemies: EnemyEntity[],
    weapons: WeaponManager,
    audio: AudioEngine,
  ): AIDriverOutput | null {
    if (this.dialogueTimer > 0) {
      this.dialogueTimer = Math.max(0, this.dialogueTimer - dt);
    }

    if (lowFuel && this.dialogueTimer <= 0) {
      this.setDialogue('low_fuel', 'Fuel reserves critical—head toward a Gas Station pump.', 5);
    }

    if (controlMode === ControlMode.AI_DRIVER_PLAYER_SHOOTER) {
      const driveOut = this.driver.computeSteering(bikePos, bikeYaw, bikeSpeed, destination, world);

      if (driveOut.isEmergencyStop) {
        this.state = AICompanionState.EMERGENCY_STOP;
        this.setDialogue('estop', 'Obstacle dead ahead—executing emergency stop!');
      } else if (driveOut.isAvoiding) {
        this.state = AICompanionState.AVOIDANCE;
        this.setDialogue('avoid', 'Swerving around traffic and road hazards.');
      } else if (driveOut.hasDestination) {
        this.state = AICompanionState.NAVIGATION;
        if (driveOut.distanceToTarget < 14) {
          this.setDialogue('arrived', 'Arrived at destination. Holding position.');
        } else {
          this.setDialogue('nav', 'Autopilot locked on objective. Clear to engage targets!');
        }
      } else {
        this.state = AICompanionState.DRIVING;
        this.setDialogue('patrol', 'Cruising highway loop. Drop a map pin (M) to redirect me.');
      }

      this.combat.currentAimYaw = bikeYaw;
      this.combat.currentAimPitch = 0;
      return driveOut;
    }

    if (controlMode === ControlMode.PLAYER_DRIVER_AI_SHOOTER) {
      const combatRes = this.combat.update(
        dt,
        companionPos,
        bikeYaw,
        inSafeZone,
        enemies,
        weapons,
        audio,
      );

      if (combatRes.targetFound) {
        this.state = AICompanionState.COMBAT_SUPPORT;
        this.setDialogue('combat', 'Hostiles spotted! Engaging with suppressing fire.');
      } else {
        this.state = AICompanionState.PASSENGER_MODE;
        if (this.dialogueTimer <= 0) {
          this.dialogue = inSafeZone
            ? 'Safe Zone perimeter active. Weapons holstered.'
            : 'Scanning horizon for Raider signatures.';
        }
      }
      return null;
    }

    // ON_FOOT mode
    const combatRes = this.combat.update(
      dt,
      companionPos,
      bikeYaw,
      inSafeZone,
      enemies,
      weapons,
      audio,
    );
    if (combatRes.targetFound) {
      this.state = AICompanionState.COMBAT_SUPPORT;
      this.setDialogue('foot_combat', 'Covering your flank on foot!');
    } else {
      this.state = AICompanionState.FOLLOWING;
      if (this.dialogueTimer <= 0) {
        this.dialogue = 'Right behind you. Press E near the bike to remount.';
      }
    }
    return null;
  }
}
