import React, { useEffect, useRef } from 'react';
import type { MinimapSnapshot } from '../game/RopeHeroEngine';
import { AVENUE_CENTERS } from '../game/city';

interface MinimapProps {
  data: MinimapSnapshot;
}

export const Minimap: React.FC<MinimapProps> = ({ data }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 112;
    const half = size / 2;
    const scale = 0.42; // 1 meter = 0.42 px (~266m visible diameter)

    ctx.clearRect(0, 0, size, size);

    // Circular clip
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.clip();

    // Base city background
    ctx.fillStyle = '#0b1220';
    ctx.fillRect(0, 0, size, size);

    // Rotate map relative to camera yaw so "up" on radar = forward look direction
    ctx.translate(half, half);
    ctx.rotate(data.camYaw);
    ctx.translate(-data.heroX * scale, -data.heroZ * scale);

    // Draw avenues
    ctx.fillStyle = '#1e293b';
    const roadW = 20 * scale;
    for (const a of AVENUE_CENTERS) {
      ctx.fillRect(a * scale - roadW / 2, -200 * scale, roadW, 400 * scale);
      ctx.fillRect(-200 * scale, a * scale - roadW / 2, 400 * scale, roadW);
    }

    // Draw buildings
    ctx.fillStyle = '#475569';
    for (const b of data.buildings) {
      ctx.fillRect(
        (b.x - b.w / 2) * scale,
        (b.z - b.d / 2) * scale,
        b.w * scale,
        b.d * scale
      );
    }

    // Draw traffic cars
    ctx.fillStyle = '#f97316';
    for (const c of data.cars) {
      ctx.beginPath();
      ctx.arc(c.x * scale, c.z * scale, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw remaining Energy Cores
    ctx.fillStyle = '#22d3ee';
    for (const core of data.cores) {
      ctx.beginPath();
      ctx.arc(core.x * scale, core.z * scale, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Active rope anchor line
    if (data.ropeAnchor) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(data.heroX * scale, data.heroZ * scale);
      ctx.lineTo(data.ropeAnchor.x * scale, data.ropeAnchor.z * scale);
      ctx.stroke();
    }

    ctx.restore();

    // Hero directional arrow fixed at center
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(data.camYaw - data.heroYaw + Math.PI);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(0, -5.5);
    ctx.lineTo(4.2, 4.5);
    ctx.lineTo(0, 2.2);
    ctx.lineTo(-4.2, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Outer border ring
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(half, half, half - 1, 0, Math.PI * 2);
    ctx.stroke();
  }, [data]);

  return (
    <div className="pointer-events-none fixed left-4 top-16 z-20 flex flex-col items-center">
      <canvas
        ref={canvasRef}
        width={112}
        height={112}
        className="h-24 w-24 rounded-full sm:h-28 sm:w-28"
        aria-label="City radar minimap"
      />
    </div>
  );
};
