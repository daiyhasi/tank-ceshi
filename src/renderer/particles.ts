/**
 * 视觉粒子与地面爆炸焦痕特效系统
 */

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  ring?: boolean;
}

interface ScorchMark {
  x: number;
  y: number;
  radius: number;
  alpha: number;
}

export class ParticleSystem {
  private particles: SparkParticle[] = [];
  private scorches: ScorchMark[] = [];

  clearRoundEffects(): void {
    this.particles = [];
    this.scorches = [];
  }

  emitMuzzleFlash(x: number, y: number, angle: number, color: string): void {
    for (let i = 0; i < 6; i++) {
      const spread = (Math.random() - 0.5) * 0.85;
      const spd = 70 + Math.random() * 110;
      const a = angle + spread;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2.2 + Math.random() * 1.8,
        color: i % 2 === 0 ? '#f59e0b' : color,
        life: 0.14 + Math.random() * 0.08,
        maxLife: 0.22,
      });
    }
  }

  emitWallBounce(x: number, y: number, nx: number, ny: number, color: string): void {
    const baseAngle = Math.atan2(ny, nx);
    for (let i = 0; i < 5; i++) {
      const a = baseAngle + (Math.random() - 0.5) * 1.6;
      const spd = 45 + Math.random() * 80;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 1.8 + Math.random() * 1.5,
        color: i === 0 ? '#18181b' : color,
        life: 0.18 + Math.random() * 0.1,
        maxLife: 0.28,
      });
    }
  }

  emitTankExplosion(x: number, y: number, color: string): void {
    // 地面焦痕
    this.scorches.push({
      x,
      y,
      radius: 22 + Math.random() * 6,
      alpha: 0.22,
    });

    // 冲击波光环
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      size: 10,
      color,
      life: 0.36,
      maxLife: 0.36,
      ring: true,
    });

    // 碎片与火花
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 55 + Math.random() * 210;
      const palette = [color, '#18181b', '#f59e0b', '#ef4444'];
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2.5 + Math.random() * 4,
        color: palette[i % palette.length],
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
      });
    }
  }

  step(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.ring) {
        p.size += 120 * dt;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
      }
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    // 1. 地面焦痕
    for (const s of this.scorches) {
      ctx.save();
      ctx.fillStyle = `rgba(24, 24, 27, ${s.alpha})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. 火花与碎片
    for (const p of this.particles) {
      const ratio = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = ratio;
      if (p.ring) {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3 * ratio;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * ratio), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}
