import type { BackdropId } from '../types/studio';

function drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, alpha = 0.92) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.arc(28, -8, 32, 0, Math.PI * 2);
  ctx.arc(60, 0, 24, 0, Math.PI * 2);
  ctx.arc(28, 12, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  height: number,
  canopyColor: string,
  highlightColor: string,
  sway: number
) {
  ctx.save();
  ctx.translate(x, groundY);
  // Trunk
  ctx.fillStyle = '#6D4325';
  ctx.strokeStyle = '#2B1A0E';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-height * 0.08, 0);
  ctx.lineTo(-height * 0.05 + sway * 4, -height * 0.65);
  ctx.lineTo(height * 0.05 + sway * 4, -height * 0.65);
  ctx.lineTo(height * 0.08, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Canopy silhouette (outer ink stroke first, then seamless interior fill)
  const cx = sway * 6;
  const cy = -height * 0.72;
  const r = height * 0.28;
  const blobs = [
    { x: cx - r * 0.62, y: cy + r * 0.16, rad: r * 0.76 },
    { x: cx + r * 0.62, y: cy + r * 0.16, rad: r * 0.76 },
    { x: cx, y: cy - r * 0.32, rad: r * 0.92 },
  ];

  ctx.fillStyle = '#2B1A0E';
  for (const b of blobs) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.rad + 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = canopyColor;
  for (const b of blobs) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Canopy highlight
  ctx.fillStyle = highlightColor;
  ctx.beginPath();
  ctx.arc(cx - r * 0.2, cy - r * 0.52, r * 0.38, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHut(ctx: CanvasRenderingContext2D, x: number, groundY: number, scale: number) {
  ctx.save();
  ctx.translate(x, groundY);
  ctx.scale(scale, scale);

  // Wall
  ctx.fillStyle = '#FDE68A';
  ctx.strokeStyle = '#3B2314';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(-62, -78, 124, 78, 6);
  ctx.fill();
  ctx.stroke();

  // Door
  ctx.fillStyle = '#9A5B2C';
  ctx.beginPath();
  ctx.roundRect(-18, -50, 36, 50, [14, 14, 0, 0]);
  ctx.fill();
  ctx.stroke();

  // Window
  ctx.fillStyle = '#7DD3FC';
  ctx.beginPath();
  ctx.roundRect(26, -54, 24, 24, 4);
  ctx.fill();
  ctx.stroke();

  // Thatched Roof
  ctx.fillStyle = '#D97706';
  ctx.beginPath();
  ctx.moveTo(-82, -74);
  ctx.quadraticCurveTo(0, -148, 82, -74);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws an animated, multi-layered 2D cartoon backdrop onto the stage canvas.
 */
export function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  backdrop: BackdropId,
  width: number,
  height: number,
  time: number,
  customImage?: HTMLImageElement | null
) {
  if (customImage && customImage.complete && customImage.naturalWidth > 0) {
    const imgRatio = customImage.naturalWidth / customImage.naturalHeight;
    const canvasRatio = width / height;
    let drawW = width;
    let drawH = height;
    let drawX = 0;
    let drawY = 0;
    if (imgRatio > canvasRatio) {
      drawW = height * imgRatio;
      drawX = -(drawW - width) / 2;
    } else {
      drawH = width / imgRatio;
      drawY = -(drawH - height) / 2;
    }
    ctx.drawImage(customImage, drawX, drawY, drawW, drawH);
    return;
  }

  const sway = Math.sin(time * 1.4);
  const groundY = height * 0.72;

  switch (backdrop) {
    case 'village': {
      const sky = ctx.createLinearGradient(0, 0, 0, groundY);
      sky.addColorStop(0, '#38BDF8');
      sky.addColorStop(0.65, '#BAE6FD');
      sky.addColorStop(1, '#FEF9C3');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      // Sun
      ctx.save();
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(width * 0.84, height * 0.17, Math.min(width, height) * 0.075, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(253, 224, 71, 0.25)';
      ctx.beginPath();
      ctx.arc(
        width * 0.84,
        height * 0.17,
        Math.min(width, height) * (0.105 + Math.sin(time * 2) * 0.008),
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.restore();

      // Drifting clouds
      const c1 = ((time * 16 + width * 0.15) % (width + 240)) - 120;
      const c2 = ((time * 11 + width * 0.58) % (width + 260)) - 130;
      drawCloud(ctx, c1, height * 0.15, 1.0);
      drawCloud(ctx, c2, height * 0.23, 0.78);

      // Distant hills
      ctx.fillStyle = '#86EFAC';
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      ctx.quadraticCurveTo(width * 0.25, height * 0.48, width * 0.55, groundY);
      ctx.quadraticCurveTo(width * 0.8, height * 0.52, width, groundY - 20);
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      ctx.fill();

      // Village huts
      drawHut(ctx, width * 0.18, groundY + 10, width / 1280);
      drawHut(ctx, width * 0.78, groundY + 6, (width / 1280) * 0.86);

      // Trees
      drawTree(ctx, width * 0.07, groundY + 18, height * 0.34, '#22C55E', '#86EFAC', sway);
      drawTree(ctx, width * 0.92, groundY + 20, height * 0.36, '#16A34A', '#4ADE80', -sway);

      // Foreground meadow & dirt path
      const grass = ctx.createLinearGradient(0, groundY, 0, height);
      grass.addColorStop(0, '#4ADE80');
      grass.addColorStop(1, '#15803D');
      ctx.fillStyle = grass;
      ctx.fillRect(0, groundY, width, height - groundY);

      ctx.fillStyle = '#EAB308';
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.moveTo(width * 0.38, groundY);
      ctx.quadraticCurveTo(width * 0.5, height * 0.84, width * 0.22, height);
      ctx.lineTo(width * 0.78, height);
      ctx.quadraticCurveTo(width * 0.56, height * 0.84, width * 0.55, groundY);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      break;
    }

    case 'forest': {
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, '#0F766E');
      sky.addColorStop(0.55, '#115E59');
      sky.addColorStop(1, '#064E3B');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      // Sunbeams filtering through canopy
      ctx.save();
      ctx.fillStyle = 'rgba(217, 249, 157, 0.09)';
      for (let i = 0; i < 4; i += 1) {
        const bx = width * (0.16 + i * 0.22);
        ctx.beginPath();
        ctx.moveTo(bx, 0);
        ctx.lineTo(bx + width * 0.08, 0);
        ctx.lineTo(bx - width * 0.05, groundY + 40);
        ctx.lineTo(bx - width * 0.14, groundY + 40);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Back silhouettes
      for (let i = 0; i < 6; i += 1) {
        drawTree(
          ctx,
          width * (0.08 + i * 0.18),
          groundY + 12,
          height * (0.46 + (i % 2) * 0.08),
          '#15803D',
          '#22C55E',
          sway * (i % 2 === 0 ? 0.6 : -0.6)
        );
      }

      // Forest floor
      const floor = ctx.createLinearGradient(0, groundY, 0, height);
      floor.addColorStop(0, '#16A34A');
      floor.addColorStop(1, '#14532D');
      ctx.fillStyle = floor;
      ctx.fillRect(0, groundY, width, height - groundY);

      // Stone path
      ctx.fillStyle = '#A16207';
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.ellipse(width * 0.5, height * 0.87, width * 0.44, height * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Floating fireflies
      for (let i = 0; i < 14; i += 1) {
        const fx = ((i * 197 + time * 18 * (i % 2 === 0 ? 1 : -1)) % width + width) % width;
        const fy = height * (0.24 + ((i * 53) % 45) / 100) + Math.sin(time * 2.4 + i) * 14;
        const glow = 0.45 + 0.55 * Math.sin(time * 3.5 + i * 1.7);
        ctx.fillStyle = `rgba(217, 249, 157, ${glow})`;
        ctx.beginPath();
        ctx.arc(fx, fy, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'park': {
      const sky = ctx.createLinearGradient(0, 0, 0, groundY);
      sky.addColorStop(0, '#3B82F6');
      sky.addColorStop(1, '#DBEAFE');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      const c1 = ((time * 14 + width * 0.2) % (width + 240)) - 120;
      drawCloud(ctx, c1, height * 0.16, 0.95);

      // Distant city skyline
      ctx.fillStyle = '#93C5FD';
      const buildings = [0.06, 0.14, 0.22, 0.34, 0.44, 0.62, 0.72, 0.82, 0.9];
      buildings.forEach((bx, idx) => {
        const bh = height * (0.16 + ((idx * 37) % 18) / 100);
        ctx.fillRect(width * bx, groundY - bh, width * 0.065, bh);
      });

      drawTree(ctx, width * 0.14, groundY + 10, height * 0.36, '#16A34A', '#4ADE80', sway);
      drawTree(ctx, width * 0.86, groundY + 10, height * 0.38, '#15803D', '#86EFAC', -sway);

      // Park bench
      ctx.fillStyle = '#B45309';
      ctx.strokeStyle = '#29150A';
      ctx.lineWidth = 3;
      ctx.fillRect(width * 0.41, groundY - 38, width * 0.18, 16);
      ctx.strokeRect(width * 0.41, groundY - 38, width * 0.18, 16);
      ctx.fillRect(width * 0.4, groundY - 16, width * 0.2, 10);
      ctx.strokeRect(width * 0.4, groundY - 16, width * 0.2, 10);

      ctx.fillStyle = '#22C55E';
      ctx.fillRect(0, groundY, width, height - groundY);
      // Paved walkway
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(0, height * 0.78, width, height * 0.16);
      break;
    }

    case 'classroom': {
      // Warm classroom wall
      ctx.fillStyle = '#FEF3C7';
      ctx.fillRect(0, 0, width, groundY);
      // Wainscoting
      ctx.fillStyle = '#FDE68A';
      ctx.fillRect(0, height * 0.54, width, groundY - height * 0.54);
      // Wood floor
      ctx.fillStyle = '#B45309';
      ctx.fillRect(0, groundY, width, height - groundY);

      // Chalkboard
      ctx.fillStyle = '#14532D';
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 10;
      ctx.fillRect(width * 0.24, height * 0.14, width * 0.52, height * 0.36);
      ctx.strokeRect(width * 0.24, height * 0.14, width * 0.52, height * 0.36);

      // Chalk doodles
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 3;
      ctx.font = `600 ${Math.round(height * 0.04)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillText('A B C  ·  1 + 2 = 3', width * 0.34, height * 0.32);

      // Wall Clock
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(width * 0.87, height * 0.2, height * 0.055, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(width * 0.87, height * 0.2);
      ctx.lineTo(width * 0.87, height * 0.165);
      ctx.moveTo(width * 0.87, height * 0.2);
      ctx.lineTo(width * 0.895, height * 0.21);
      ctx.stroke();
      break;
    }

    case 'livingroom': {
      ctx.fillStyle = '#FFFBEB';
      ctx.fillRect(0, 0, width, groundY);
      ctx.fillStyle = '#D97706';
      ctx.fillRect(0, groundY, width, height - groundY);

      // Window
      ctx.fillStyle = '#7DD3FC';
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 7;
      ctx.fillRect(width * 0.12, height * 0.15, width * 0.22, height * 0.28);
      ctx.strokeRect(width * 0.12, height * 0.15, width * 0.22, height * 0.28);

      // Cozy Sofa
      ctx.fillStyle = '#E11D48';
      ctx.strokeStyle = '#4C0519';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(width * 0.36, height * 0.5, width * 0.42, height * 0.22, 18);
      ctx.fill();
      ctx.stroke();

      // Floor Rug
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.ellipse(width * 0.5, height * 0.86, width * 0.36, height * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'rooftop': {
      const sky = ctx.createLinearGradient(0, 0, 0, groundY);
      sky.addColorStop(0, '#020617');
      sky.addColorStop(0.65, '#1E1B4B');
      sky.addColorStop(1, '#312E81');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      // Twinkling stars
      for (let i = 0; i < 42; i += 1) {
        const sx = ((i * 193) % 98) / 100 * width + 10;
        const sy = ((i * 71) % 52) / 100 * height + 10;
        const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(time * 2.2 + i));
        ctx.fillStyle = `rgba(254, 249, 195, ${twinkle})`;
        ctx.beginPath();
        ctx.arc(sx, sy, (i % 3) + 1.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Crescent Moon
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(width * 0.82, height * 0.18, height * 0.068, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(width * 0.84, height * 0.165, height * 0.058, 0, Math.PI * 2);
      ctx.fill();

      // Lit city towers
      for (let i = 0; i < 10; i += 1) {
        const bx = width * (i * 0.105);
        const bh = height * (0.14 + ((i * 29) % 18) / 100);
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(bx, groundY - bh, width * 0.085, bh);
        ctx.fillStyle = '#FACC15';
        for (let r = 0; r < 3; r += 1) {
          ctx.fillRect(bx + 14, groundY - bh + 18 + r * 22, 10, 10);
          ctx.fillRect(bx + 36, groundY - bh + 18 + r * 22, 10, 10);
        }
      }

      // Rooftop parapet & deck
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, groundY - 12, width, 16);
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(0, groundY + 4, width, height - groundY);
      break;
    }

    case 'beach': {
      const sky = ctx.createLinearGradient(0, 0, 0, groundY);
      sky.addColorStop(0, '#F43F5E');
      sky.addColorStop(0.55, '#FB923C');
      sky.addColorStop(1, '#FDE047');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      // Setting Sun
      ctx.fillStyle = '#FEF9C3';
      ctx.beginPath();
      ctx.arc(width * 0.5, height * 0.56, height * 0.11, 0, Math.PI * 2);
      ctx.fill();

      // Ocean
      const sea = ctx.createLinearGradient(0, height * 0.56, 0, groundY);
      sea.addColorStop(0, '#0284C7');
      sea.addColorStop(1, '#0EA5E9');
      ctx.fillStyle = sea;
      ctx.fillRect(0, height * 0.56, width, groundY - height * 0.56);

      // Animated wave ripples
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 4; i += 1) {
        const wy = height * (0.6 + i * 0.03);
        const shift = Math.sin(time * 2 + i) * 18;
        ctx.beginPath();
        ctx.moveTo(width * 0.15 + shift, wy);
        ctx.quadraticCurveTo(width * 0.35 + shift, wy - 6, width * 0.55 + shift, wy);
        ctx.stroke();
      }

      // Warm Golden Sand
      const sand = ctx.createLinearGradient(0, groundY, 0, height);
      sand.addColorStop(0, '#FCD34D');
      sand.addColorStop(1, '#D97706');
      ctx.fillStyle = sand;
      ctx.fillRect(0, groundY, width, height - groundY);

      // Palm tree on left
      drawTree(ctx, width * 0.1, groundY + 14, height * 0.42, '#15803D', '#4ADE80', sway * 1.2);
      break;
    }

    case 'space': {
      const cosmos = ctx.createLinearGradient(0, 0, 0, height);
      cosmos.addColorStop(0, '#020617');
      cosmos.addColorStop(0.65, '#0F172A');
      cosmos.addColorStop(1, '#1E293B');
      ctx.fillStyle = cosmos;
      ctx.fillRect(0, 0, width, height);

      for (let i = 0; i < 50; i += 1) {
        const sx = ((i * 211) % 98) / 100 * width + 10;
        const sy = ((i * 89) % 62) / 100 * height + 8;
        const twinkle = 0.4 + 0.6 * Math.sin(time * 3 + i);
        ctx.fillStyle = `rgba(224, 242, 254, ${twinkle})`;
        ctx.beginPath();
        ctx.arc(sx, sy, (i % 2) + 1.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ringed Planet
      ctx.save();
      ctx.translate(width * 0.78, height * 0.26);
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(0, 0, height * 0.085, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.ellipse(0, 0, height * 0.14, height * 0.032, -0.25, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Deck Floor
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, groundY, width, height - groundY);
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      ctx.lineTo(width, groundY);
      ctx.stroke();
      break;
    }
  }
}
