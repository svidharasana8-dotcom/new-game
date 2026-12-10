import { MobileInputState } from './types';

export interface PlayerActionTriggers {
  toggleSeatSwap: boolean;
  toggleMount: boolean;
  reload: boolean;
  weaponSlot: number | null;
  toggleMap: boolean;
  toggleInventory: boolean;
  togglePause: boolean;
}

export class PlayerController {
  public keys: Record<string, boolean> = {};
  public isShooting = false;
  public isAiming = false;
  public lookDeltaX = 0;
  public lookDeltaY = 0;
  public lastMouseMoveTime = 0;
  public mobileInput: MobileInputState = {
    moveX: 0,
    moveY: 0,
    accelerate: false,
    brake: false,
    drift: false,
    shoot: false,
    aim: false,
    lookDeltaX: 0,
    lookDeltaY: 0,
  };

  private triggers: PlayerActionTriggers = {
    toggleSeatSwap: false,
    toggleMount: false,
    reload: false,
    weaponSlot: null,
    toggleMap: false,
    toggleInventory: false,
    togglePause: false,
  };

  private isPointerDown = false;
  private canvasEl: HTMLElement | null = null;
  private isGameActive = () => false;

  private onKeyDownBound = (e: KeyboardEvent) => this.handleKeyDown(e);
  private onKeyUpBound = (e: KeyboardEvent) => this.handleKeyUp(e);
  private onMouseDownBound = (e: MouseEvent) => this.handleMouseDown(e);
  private onMouseUpBound = (e: MouseEvent) => this.handleMouseUp(e);
  private onMouseMoveBound = (e: MouseEvent) => this.handleMouseMove(e);
  private onContextMenuBound = (e: MouseEvent) => {
    if (this.isGameActive()) e.preventDefault();
  };

  public attach(canvasEl: HTMLElement, isGameActive: () => boolean): void {
    this.canvasEl = canvasEl;
    this.isGameActive = isGameActive;
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    canvasEl.addEventListener('mousedown', this.onMouseDownBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
    canvasEl.addEventListener('contextmenu', this.onContextMenuBound);
  }

  public detach(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    this.canvasEl?.removeEventListener('mousedown', this.onMouseDownBound);
    window.removeEventListener('mouseup', this.onMouseUpBound);
    window.removeEventListener('mousemove', this.onMouseMoveBound);
    this.canvasEl?.removeEventListener('contextmenu', this.onContextMenuBound);
  }

  public resetInputs(): void {
    this.keys = {};
    this.isShooting = false;
    this.isAiming = false;
    this.isPointerDown = false;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
  }

  public consumeTriggers(): PlayerActionTriggers {
    const copy = { ...this.triggers };
    this.triggers.toggleSeatSwap = false;
    this.triggers.toggleMount = false;
    this.triggers.reload = false;
    this.triggers.weaponSlot = null;
    this.triggers.toggleMap = false;
    this.triggers.toggleInventory = false;
    this.triggers.togglePause = false;
    return copy;
  }

  public consumeLookDelta(): { dx: number; dy: number } {
    const dx = this.lookDeltaX + this.mobileInput.lookDeltaX;
    const dy = this.lookDeltaY + this.mobileInput.lookDeltaY;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.mobileInput.lookDeltaX = 0;
    this.mobileInput.lookDeltaY = 0;
    return { dx, dy };
  }

  public triggerSeatSwap(): void {
    this.triggers.toggleSeatSwap = true;
  }

  public triggerMount(): void {
    this.triggers.toggleMount = true;
  }

  public triggerReload(): void {
    this.triggers.reload = true;
  }

  public triggerWeaponSlot(slot: number): void {
    this.triggers.weaponSlot = slot;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (!this.isGameActive()) return;
    this.keys[e.code] = true;

    if (e.code === 'KeyF') this.triggers.toggleSeatSwap = true;
    else if (e.code === 'KeyE') this.triggers.toggleMount = true;
    else if (e.code === 'KeyR') this.triggers.reload = true;
    else if (e.code === 'KeyM') {
      e.preventDefault();
      this.triggers.toggleMap = true;
    } else if (e.code === 'Tab') {
      e.preventDefault();
      this.triggers.toggleInventory = true;
    } else if (e.code === 'Escape') {
      this.triggers.togglePause = true;
    } else if (e.code >= 'Digit1' && e.code <= 'Digit6') {
      this.triggers.weaponSlot = Number(e.code.replace('Digit', ''));
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys[e.code] = false;
  }

  private handleMouseDown(e: MouseEvent): void {
    if (!this.isGameActive()) return;
    this.isPointerDown = true;

    // Request pointer lock on desktop canvas click for authentic TPS mouse aiming
    if (document.pointerLockElement !== this.canvasEl && this.canvasEl?.requestPointerLock) {
      try {
        void this.canvasEl.requestPointerLock();
      } catch {
        // Fallback drag-aim continues working if pointer lock is blocked in iframe
      }
    }

    if (e.button === 0) this.isShooting = true;
    if (e.button === 2) this.isAiming = true;
  }

  private handleMouseUp(e: MouseEvent): void {
    this.isPointerDown = false;
    if (e.button === 0) this.isShooting = false;
    if (e.button === 2) this.isAiming = false;
  }

  private handleMouseMove(e: MouseEvent): void {
    if (!this.isGameActive()) return;
    const locked = document.pointerLockElement === this.canvasEl;
    if (locked || this.isPointerDown) {
      this.lookDeltaX += e.movementX;
      this.lookDeltaY += e.movementY;
      this.lastMouseMoveTime = performance.now();
    }
  }

  public getDriveInputs(): { throttle: number; steer: number; handbrake: boolean; boost: boolean } {
    let throttle = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp'] || this.mobileInput.accelerate) throttle += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown'] || this.mobileInput.brake) throttle -= 1;
    if (Math.abs(this.mobileInput.moveY) > 0.15) throttle = -this.mobileInput.moveY;

    let steer = 0;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) steer -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) steer += 1;
    if (Math.abs(this.mobileInput.moveX) > 0.15) steer = this.mobileInput.moveX;

    const handbrake = Boolean(this.keys['Space'] || this.mobileInput.drift);
    const boost = Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight']);
    return { throttle, steer, handbrake, boost };
  }

  public getFootInputs(): { moveForward: number; moveRight: number; jump: boolean; sprint: boolean } {
    let moveForward = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) moveForward += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) moveForward -= 1;
    if (Math.abs(this.mobileInput.moveY) > 0.15) moveForward = -this.mobileInput.moveY;

    let moveRight = 0;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) moveRight += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) moveRight -= 1;
    if (Math.abs(this.mobileInput.moveX) > 0.15) moveRight = this.mobileInput.moveX;

    const jump = Boolean(this.keys['Space']);
    const sprint = Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight']);
    return { moveForward, moveRight, jump, sprint };
  }

  public getCombatInputs(): { shoot: boolean; aim: boolean } {
    return {
      shoot: this.isShooting || this.mobileInput.shoot,
      aim: this.isAiming || this.mobileInput.aim,
    };
  }
}
