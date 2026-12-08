import { BikeInput } from './types';

export type TouchControlKey = 'left' | 'right' | 'accelerate' | 'brake' | 'nitro';

export class MultiTouchController {
  private activePointers: Record<TouchControlKey, Set<number>> = {
    left: new Set<number>(),
    right: new Set<number>(),
    accelerate: new Set<number>(),
    brake: new Set<number>(),
    nitro: new Set<number>(),
  };

  public press(control: TouchControlKey, pointerId: number): BikeInput {
    this.activePointers[control].add(pointerId);
    return this.getInput();
  }

  public release(control: TouchControlKey, pointerId: number): BikeInput {
    this.activePointers[control].delete(pointerId);
    return this.getInput();
  }

  public releasePointerEverywhere(pointerId: number): BikeInput {
    (Object.keys(this.activePointers) as TouchControlKey[]).forEach((key) => {
      this.activePointers[key].delete(pointerId);
    });
    return this.getInput();
  }

  public releaseAll(): BikeInput {
    (Object.keys(this.activePointers) as TouchControlKey[]).forEach((key) => {
      this.activePointers[key].clear();
    });
    return this.getInput();
  }

  public isPressed(control: TouchControlKey): boolean {
    return this.activePointers[control].size > 0;
  }

  public getInput(): BikeInput {
    const left = this.activePointers.left.size > 0 ? 1 : 0;
    const right = this.activePointers.right.size > 0 ? 1 : 0;
    return {
      steer: right - left,
      throttle: this.activePointers.accelerate.size > 0,
      brake: this.activePointers.brake.size > 0,
      nitro: this.activePointers.nitro.size > 0,
    };
  }
}
