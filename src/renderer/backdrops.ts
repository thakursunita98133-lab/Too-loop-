import type { BackdropId, RenderStyle } from '../types/studio';

function drawCloud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  style: RenderStyle,
  alpha = 0.94
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  if (style === 'ghibli') {
    // Ghibli billowy cumulus with warm sunlit top & soft cool-blue underside shadow
    ctx.fillStyle = `rgba(186, 212, 238, ${alpha * 0.65})`;
    ctx.beginPath();
    ctx.arc(4, 9, 25, 0, Math.PI * 2);
    ctx.arc(32, 3, 30, 0, Math.PI * 2);
    ctx.arc(62, 10, 22, 0, Math.PI * 2);
    ctx.fill();

    const cloudGrad = ctx.createLinearGradient(0, -34, 0, 22);
    cloudGrad.addColorStop(0, `rgba(255, 253, 245, ${alpha})`);
    cloudGrad.addColorStop(0.75, `rgba(241, 245, 249, ${alpha})`);
    cloudGrad.addColorStop(1, `rgba(219, 234, 254, ${alpha * 0.92})`);
    ctx.fillStyle = cloudGrad;
  } else if (style === '3d') {
    const grad = ctx.createRadialGradient(22, -16, 4, 30, 4, 58);
    grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    grad.addColorStop(0.65, `rgba(241, 245, 249, ${alpha})`);
    grad.addColorStop(1, `rgba(203, 213, 225, ${alpha * 0.85})`);
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
  }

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
  sway: number,
  style: RenderStyle
) {
  ctx.save();
  ctx.translate(x, groundY);

  // Soft cast ground shadow for Ghibli & 3D depth
  if (style !== '2d') {
    ctx.fillStyle = style === '3d' ? 'rgba(15, 23, 42, 0.24)' : 'rgba(20, 42, 28, 0.2)';
    ctx.beginPath();
    ctx.ellipse(8, 3, height * 0.28, height * 0.055, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Trunk
  const trunkGrad = ctx.createLinearGradient(-height * 0.08, 0, height * 0.08, 0);
  trunkGrad.addColorStop(0, '#854D27');
  trunkGrad.addColorStop(1, '#4A2C16');
  ctx.fillStyle = style === '2d' ? '#6D4325' : trunkGrad;
  ctx.strokeStyle = style === 'ghibli' ? '#3D261C' : '#2B1A0E';
  ctx.lineWidth = style === 'ghibli' ? 2 : 3;
  ctx.beginPath();
  ctx.moveTo(-height * 0.08, 0);
  ctx.lineTo(-height * 0.05 + sway * 4, -height * 0.65);
  ctx.lineTo(height * 0.05 + sway * 4, -height * 0.65);
  ctx.lineTo(height * 0.08, 0);
  ctx.closePath();
  ctx.fill();
  if (style !== '3d') ctx.stroke();

  const cx = sway * 6;
  const cy = -height * 0.72;
  const r = height * 0.28;
  const blobs = [
    { x: cx - r * 0.62, y: cy + r * 0.16, rad: r * 0.76 },
    { x: cx + r * 0.62, y: cy + r * 0.16, rad: r * 0.76 },
    { x: cx, y: cy - r * 0.32, rad: r * 0.92 },
  ];

  if (style === '2d') {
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
    ctx.fillStyle = highlightColor;
    ctx.beginPath();
    ctx.arc(cx - r * 0.2, cy - r * 0.52, r * 0.38, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === '3d') {
    // Volumetric 3D shaded canopy spheres
    for (const b of blobs) {
      const grad = ctx.createRadialGradient(
        b.x - b.rad * 0.35,
        b.y - b.rad * 0.35,
        b.rad * 0.1,
        b.x,
        b.y,
        b.rad
      );
      grad.addColorStop(0, highlightColor);
      grad.addColorStop(0.55, canopyColor);
      grad.addColorStop(1, '#0F4D2A');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.rad, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Ghibli lush painterly foliage clusters
    ctx.fillStyle = '#166534';
    for (const b of blobs) {
      ctx.beginPath();
      ctx.arc(b.x + 2, b.y + 4, b.rad + 2, 0, Math.PI * 2);
      ctx.fill();
    }
    const ghibliCanopy = ctx.createLinearGradient(0, cy - r * 1.2, 0, cy + r);
    ghibliCanopy.addColorStop(0, highlightColor);
    ghibliCanopy.addColorStop(0.55, canopyColor);
    ghibliCanopy.addColorStop(1, '#15803D');
    ctx.fillStyle = ghibliCanopy;
    for (const b of blobs) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(254, 249, 195, 0.32)';
    ctx.beginPath();
    ctx.arc(cx - r * 0.26, cy - r * 0.58, r * 0.36, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawHut(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  scale: number,
  style: RenderStyle
) {
  ctx.save();
  ctx.translate(x, groundY);
  ctx.scale(scale, scale);

  if (style !== '2d') {
    ctx.fillStyle = 'rgba(20, 28, 36, 0.2)';
    ctx.beginPath();
    ctx.ellipse(6, 4, 72, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Wall
  const wallGrad = ctx.createLinearGradient(-62, -78, 62, 0);
  wallGrad.addColorStop(0, '#FEF3C7');
  wallGrad.addColorStop(1, '#F5D08A');
  ctx.fillStyle = style === '2d' ? '#FDE68A' : wallGrad;
  ctx.strokeStyle = style === '3d' ? 'rgba(59, 35, 20, 0.22)' : '#3B2314';
  ctx.lineWidth = style === 'ghibli' ? 2.2 : 3.5;
  ctx.beginPath();
  ctx.roundRect(-62, -78, 124, 78, 6);
  ctx.fill();
  if (style !== '3d') ctx.stroke();

  // Door
  ctx.fillStyle = '#9A5B2C';
  ctx.beginPath();
  ctx.roundRect(-18, -50, 36, 50, [14, 14, 0, 0]);
  ctx.fill();
  if (style !== '3d') ctx.stroke();

  // Window with warm glow
  ctx.fillStyle = style === 'ghibli' ? '#BAE6FD' : '#7DD3FC';
  ctx.beginPath();
  ctx.roundRect(26, -54, 24, 24, 4);
  ctx.fill();
  if (style !== '3d') ctx.stroke();

  // Thatched Roof
  const roofGrad = ctx.createLinearGradient(0, -148, 0, -74);
  roofGrad.addColorStop(0, '#F59E0B');
  roofGrad.addColorStop(1, '#B45309');
  ctx.fillStyle = style === '2d' ? '#D97706' : roofGrad;
  ctx.beginPath();
  ctx.moveTo(-82, -74);
  ctx.quadraticCurveTo(0, -148, 82, -74);
  ctx.closePath();
  ctx.fill();
  if (style !== '3d') ctx.stroke();

  ctx.restore();
}

function drawStyleAtmosphere(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
  style: RenderStyle
) {
  if (style === 'ghibli') {
    // Soft golden-hour atmospheric bloom & drifting blossom/pollen motes
    const bloom = ctx.createRadialGradient(
      width * 0.82,
      height * 0.18,
      10,
      width * 0.82,
      height * 0.18,
      width * 0.55
    );
    bloom.addColorStop(0, 'rgba(254, 243, 199, 0.22)');
    bloom.addColorStop(1, 'rgba(254, 243, 199, 0)');
    ctx.fillStyle = bloom;
    ctx.fillRect(0, 0, width, height);

    for (let i = 0; i < 10; i += 1) {
      const px = ((i * 157 + time * 26) % (width + 60)) - 30;
      const py = ((i * 93 + Math.sin(time * 1.4 + i) * 24 + time * 12) % (height * 0.78));
      ctx.fillStyle = 'rgba(255, 247, 237, 0.55)';
      ctx.beginPath();
      ctx.ellipse(px, py, 3.2, 1.8, time + i, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === '3d') {
    // Soft studio depth vignette & subtle rim atmosphere
    const vig = ctx.createRadialGradient(
      width * 0.5,
      height * 0.45,
      width * 0.28,
      width * 0.5,
      height * 0.5,
      width * 0.78
    );
    vig.addColorStop(0, 'rgba(15, 23, 42, 0)');
    vig.addColorStop(1, 'rgba(15, 23, 42, 0.22)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }
}

/**
 * Draws an animated, multi-layered cartoon backdrop styled for Ghibli anime,
 * 3D Pixar-like depth, or classic crisp 2D.
 */
export function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  backdrop: BackdropId,
  width: number,
  height: number,
  time: number,
  customImage?: HTMLImageElement | null,
  renderStyle: RenderStyle = 'ghibli'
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
      if (renderStyle === 'ghibli') {
        sky.addColorStop(0, '#0284C7');
        sky.addColorStop(0.45, '#7DD3FC');
        sky.addColorStop(0.82, '#E0F2FE');
        sky.addColorStop(1, '#FEF3C7');
      } else {
        sky.addColorStop(0, '#38BDF8');
        sky.addColorStop(0.65, '#BAE6FD');
        sky.addColorStop(1, '#FEF9C3');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      // Sun with radial glow
      ctx.save();
      const sunX = width * 0.84;
      const sunY = height * 0.17;
      const sunR = Math.min(width, height) * 0.075;
      if (renderStyle !== '2d') {
        const sunHalo = ctx.createRadialGradient(sunX, sunY, sunR * 0.3, sunX, sunY, sunR * 2.6);
        sunHalo.addColorStop(0, 'rgba(254, 240, 138, 0.75)');
        sunHalo.addColorStop(0.5, 'rgba(253, 224, 71, 0.22)');
        sunHalo.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = sunHalo;
        ctx.beginPath();
        ctx.arc(sunX, sunY, sunR * 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Drifting clouds
      const c1 = ((time * 16 + width * 0.15) % (width + 240)) - 120;
      const c2 = ((time * 11 + width * 0.58) % (width + 260)) - 130;
      drawCloud(ctx, c1, height * 0.15, 1.0, renderStyle);
      drawCloud(ctx, c2, height * 0.23, 0.78, renderStyle);

      // Misty far mountain range in Ghibli / 3D modes
      if (renderStyle !== '2d') {
        ctx.fillStyle =
          renderStyle === 'ghibli' ? 'rgba(110, 174, 186, 0.48)' : 'rgba(125, 185, 232, 0.45)';
        ctx.beginPath();
        ctx.moveTo(0, groundY);
        ctx.lineTo(width * 0.16, height * 0.44);
        ctx.lineTo(width * 0.38, height * 0.57);
        ctx.lineTo(width * 0.62, height * 0.42);
        ctx.lineTo(width * 0.88, height * 0.56);
        ctx.lineTo(width, groundY - 12);
        ctx.lineTo(width, height);
        ctx.lineTo(0, height);
        ctx.closePath();
        ctx.fill();
      }

      // Rolling mid hills
      const hillGrad = ctx.createLinearGradient(0, height * 0.48, 0, groundY + 10);
      hillGrad.addColorStop(0, renderStyle === 'ghibli' ? '#6EE7B7' : '#86EFAC');
      hillGrad.addColorStop(1, '#34D399');
      ctx.fillStyle = renderStyle === '2d' ? '#86EFAC' : hillGrad;
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      ctx.quadraticCurveTo(width * 0.25, height * 0.48, width * 0.55, groundY);
      ctx.quadraticCurveTo(width * 0.8, height * 0.52, width, groundY - 20);
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      ctx.fill();

      // Village huts
      drawHut(ctx, width * 0.18, groundY + 10, width / 1280, renderStyle);
      drawHut(ctx, width * 0.78, groundY + 6, (width / 1280) * 0.86, renderStyle);

      // Trees
      drawTree(
        ctx,
        width * 0.07,
        groundY + 18,
        height * 0.34,
        '#22C55E',
        '#86EFAC',
        sway,
        renderStyle
      );
      drawTree(
        ctx,
        width * 0.92,
        groundY + 20,
        height * 0.36,
        '#16A34A',
        '#4ADE80',
        -sway,
        renderStyle
      );

      // Foreground meadow & dirt path
      const grass = ctx.createLinearGradient(0, groundY, 0, height);
      grass.addColorStop(0, renderStyle === 'ghibli' ? '#52C466' : '#4ADE80');
      grass.addColorStop(1, '#15803D');
      ctx.fillStyle = grass;
      ctx.fillRect(0, groundY, width, height - groundY);

      ctx.fillStyle = renderStyle === 'ghibli' ? '#E9C46A' : '#EAB308';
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
      sky.addColorStop(0, renderStyle === 'ghibli' ? '#134E4A' : '#0F766E');
      sky.addColorStop(0.55, '#115E59');
      sky.addColorStop(1, '#064E3B');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      // Sunbeams filtering through canopy
      ctx.save();
      ctx.fillStyle =
        renderStyle === 'ghibli' ? 'rgba(254, 249, 195, 0.12)' : 'rgba(217, 249, 157, 0.09)';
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

      for (let i = 0; i < 6; i += 1) {
        drawTree(
          ctx,
          width * (0.08 + i * 0.18),
          groundY + 12,
          height * (0.46 + (i % 2) * 0.08),
          '#15803D',
          '#4ADE80',
          sway * (i % 2 === 0 ? 0.6 : -0.6),
          renderStyle
        );
      }

      const floor = ctx.createLinearGradient(0, groundY, 0, height);
      floor.addColorStop(0, '#16A34A');
      floor.addColorStop(1, '#14532D');
      ctx.fillStyle = floor;
      ctx.fillRect(0, groundY, width, height - groundY);

      ctx.fillStyle = '#A16207';
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.ellipse(width * 0.5, height * 0.87, width * 0.44, height * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      for (let i = 0; i < 14; i += 1) {
        const fx = ((i * 197 + time * 18 * (i % 2 === 0 ? 1 : -1)) % width + width) % width;
        const fy = height * (0.24 + ((i * 53) % 45) / 100) + Math.sin(time * 2.4 + i) * 14;
        const glow = 0.45 + 0.55 * Math.sin(time * 3.5 + i * 1.7);
        ctx.fillStyle = `rgba(217, 249, 157, ${glow})`;
        ctx.beginPath();
        ctx.arc(fx, fy, renderStyle === '3d' ? 4.2 : 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'park': {
      const sky = ctx.createLinearGradient(0, 0, 0, groundY);
      sky.addColorStop(0, renderStyle === 'ghibli' ? '#2563EB' : '#3B82F6');
      sky.addColorStop(1, '#DBEAFE');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      const c1 = ((time * 14 + width * 0.2) % (width + 240)) - 120;
      drawCloud(ctx, c1, height * 0.16, 0.95, renderStyle);

      ctx.fillStyle = renderStyle === 'ghibli' ? 'rgba(147, 197, 253, 0.72)' : '#93C5FD';
      const buildings = [0.06, 0.14, 0.22, 0.34, 0.44, 0.62, 0.72, 0.82, 0.9];
      buildings.forEach((bx, idx) => {
        const bh = height * (0.16 + ((idx * 37) % 18) / 100);
        ctx.fillRect(width * bx, groundY - bh, width * 0.065, bh);
      });

      drawTree(
        ctx,
        width * 0.14,
        groundY + 10,
        height * 0.36,
        '#16A34A',
        '#4ADE80',
        sway,
        renderStyle
      );
      drawTree(
        ctx,
        width * 0.86,
        groundY + 10,
        height * 0.38,
        '#15803D',
        '#86EFAC',
        -sway,
        renderStyle
      );

      ctx.fillStyle = '#B45309';
      ctx.strokeStyle = renderStyle === '3d' ? 'rgba(41,21,10,0.2)' : '#29150A';
      ctx.lineWidth = renderStyle === 'ghibli' ? 2 : 3;
      ctx.fillRect(width * 0.41, groundY - 38, width * 0.18, 16);
      if (renderStyle !== '3d') ctx.strokeRect(width * 0.41, groundY - 38, width * 0.18, 16);
      ctx.fillRect(width * 0.4, groundY - 16, width * 0.2, 10);
      if (renderStyle !== '3d') ctx.strokeRect(width * 0.4, groundY - 16, width * 0.2, 10);

      const parkGrass = ctx.createLinearGradient(0, groundY, 0, height);
      parkGrass.addColorStop(0, '#4ADE80');
      parkGrass.addColorStop(1, '#16A34A');
      ctx.fillStyle = renderStyle === '2d' ? '#22C55E' : parkGrass;
      ctx.fillRect(0, groundY, width, height - groundY);

      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(0, height * 0.78, width, height * 0.16);
      break;
    }

    case 'classroom': {
      const wallGrad = ctx.createLinearGradient(0, 0, 0, groundY);
      wallGrad.addColorStop(0, '#FEF9C3');
      wallGrad.addColorStop(1, '#FDE68A');
      ctx.fillStyle = renderStyle === '2d' ? '#FEF3C7' : wallGrad;
      ctx.fillRect(0, 0, width, groundY);

      ctx.fillStyle = '#FCD34D';
      ctx.fillRect(0, height * 0.54, width, groundY - height * 0.54);

      const floorGrad = ctx.createLinearGradient(0, groundY, 0, height);
      floorGrad.addColorStop(0, '#B45309');
      floorGrad.addColorStop(1, '#78350F');
      ctx.fillStyle = renderStyle === '2d' ? '#B45309' : floorGrad;
      ctx.fillRect(0, groundY, width, height - groundY);

      ctx.fillStyle = '#14532D';
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 10;
      ctx.fillRect(width * 0.24, height * 0.14, width * 0.52, height * 0.36);
      ctx.strokeRect(width * 0.24, height * 0.14, width * 0.52, height * 0.36);

      ctx.font = `600 ${Math.round(height * 0.04)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillText('A B C  ·  1 + 2 = 3', width * 0.34, height * 0.32);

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
      const wood = ctx.createLinearGradient(0, groundY, 0, height);
      wood.addColorStop(0, '#D97706');
      wood.addColorStop(1, '#92400E');
      ctx.fillStyle = renderStyle === '2d' ? '#D97706' : wood;
      ctx.fillRect(0, groundY, width, height - groundY);

      ctx.fillStyle = '#7DD3FC';
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 7;
      ctx.fillRect(width * 0.12, height * 0.15, width * 0.22, height * 0.28);
      ctx.strokeRect(width * 0.12, height * 0.15, width * 0.22, height * 0.28);

      ctx.fillStyle = '#E11D48';
      ctx.strokeStyle = renderStyle === '3d' ? 'rgba(76,5,25,0.25)' : '#4C0519';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(width * 0.36, height * 0.5, width * 0.42, height * 0.22, 18);
      ctx.fill();
      if (renderStyle !== '3d') ctx.stroke();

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

      for (let i = 0; i < 42; i += 1) {
        const sx = ((i * 193) % 98) / 100 * width + 10;
        const sy = ((i * 71) % 52) / 100 * height + 10;
        const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(time * 2.2 + i));
        ctx.fillStyle = `rgba(254, 249, 195, ${twinkle})`;
        ctx.beginPath();
        ctx.arc(sx, sy, (i % 3) + 1.2, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(width * 0.82, height * 0.18, height * 0.068, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(width * 0.84, height * 0.165, height * 0.058, 0, Math.PI * 2);
      ctx.fill();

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

      ctx.fillStyle = '#FEF9C3';
      ctx.beginPath();
      ctx.arc(width * 0.5, height * 0.56, height * 0.11, 0, Math.PI * 2);
      ctx.fill();

      const sea = ctx.createLinearGradient(0, height * 0.56, 0, groundY);
      sea.addColorStop(0, '#0284C7');
      sea.addColorStop(1, '#0EA5E9');
      ctx.fillStyle = sea;
      ctx.fillRect(0, height * 0.56, width, groundY - height * 0.56);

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

      const sand = ctx.createLinearGradient(0, groundY, 0, height);
      sand.addColorStop(0, '#FCD34D');
      sand.addColorStop(1, '#D97706');
      ctx.fillStyle = sand;
      ctx.fillRect(0, groundY, width, height - groundY);

      drawTree(
        ctx,
        width * 0.1,
        groundY + 14,
        height * 0.42,
        '#15803D',
        '#4ADE80',
        sway * 1.2,
        renderStyle
      );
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

      ctx.save();
      ctx.translate(width * 0.78, height * 0.26);
      const planetGrad = ctx.createRadialGradient(-20, -20, 6, 0, 0, height * 0.09);
      planetGrad.addColorStop(0, '#7DD3FC');
      planetGrad.addColorStop(0.6, '#38BDF8');
      planetGrad.addColorStop(1, '#0369A1');
      ctx.fillStyle = renderStyle === '2d' ? '#38BDF8' : planetGrad;
      ctx.beginPath();
      ctx.arc(0, 0, height * 0.085, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.ellipse(0, 0, height * 0.14, height * 0.032, -0.25, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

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

  drawStyleAtmosphere(ctx, width, height, time, renderStyle);
}
