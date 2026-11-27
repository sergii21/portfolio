import { Container, Sprite, type Texture } from 'pixi.js';

type Range = readonly [min: number, max: number];

export interface Burst {
  x: number;
  y: number;
  count: number;
  texture: Texture;
  /** Initial speed in pixels per second. */
  speed: Range;
  /** Launch direction in radians; defaults to every direction. */
  angle?: Range;
  /** Downward acceleration in pixels per second squared. */
  gravity?: number;
  /** Lifetime in seconds. */
  life: Range;
  scale: Range;
  tints?: readonly number[];
}

interface Particle {
  sprite: Sprite;
  velocityX: number;
  velocityY: number;
  gravity: number;
  spin: number;
  age: number;
  life: number;
}

const between = ([min, max]: Range): number => min + Math.random() * (max - min);

/** A small pooled particle system: sprites are reused instead of created per burst. */
export class ParticleLayer {
  readonly container = new Container();

  private readonly live: Particle[] = [];
  private readonly pool: Sprite[] = [];

  burst({ x, y, count, texture, speed, angle = [0, Math.PI * 2], gravity = 0, life, scale, tints }: Burst): void {
    for (let index = 0; index < count; index++) {
      const sprite = this.pool.pop() ?? this.createSprite();
      const direction = between(angle);
      const velocity = between(speed);
      sprite.texture = texture;
      sprite.position.set(x, y);
      sprite.scale.set(between(scale));
      sprite.rotation = Math.random() * Math.PI * 2;
      sprite.tint = tints ? tints[Math.floor(Math.random() * tints.length)]! : 0xffffff;
      sprite.alpha = 1;
      sprite.visible = true;
      this.live.push({
        sprite,
        velocityX: Math.cos(direction) * velocity,
        velocityY: Math.sin(direction) * velocity,
        gravity,
        spin: (Math.random() - 0.5) * 8,
        age: 0,
        life: between(life),
      });
    }
  }

  update(seconds: number): void {
    for (let index = this.live.length - 1; index >= 0; index--) {
      const particle = this.live[index]!;
      particle.age += seconds;
      if (particle.age >= particle.life) {
        particle.sprite.visible = false;
        this.pool.push(particle.sprite);
        this.live.splice(index, 1);
        continue;
      }
      particle.velocityY += particle.gravity * seconds;
      particle.sprite.x += particle.velocityX * seconds;
      particle.sprite.y += particle.velocityY * seconds;
      particle.sprite.rotation += particle.spin * seconds;
      // Fade over the last 30% of the lifetime.
      particle.sprite.alpha = Math.min(1, (1 - particle.age / particle.life) / 0.3);
    }
  }

  clear(): void {
    for (const particle of this.live) {
      particle.sprite.visible = false;
      this.pool.push(particle.sprite);
    }
    this.live.length = 0;
  }

  private createSprite(): Sprite {
    const sprite = new Sprite();
    sprite.anchor.set(0.5);
    this.container.addChild(sprite);
    return sprite;
  }
}
