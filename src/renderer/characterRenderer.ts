import type { MouthShape } from '../engine/animation';
import { computeBlinkAmount } from '../engine/animation';
import type { RenderStyle, SceneCharacter } from '../types/studio';

const INK_2D = '#1B1726';
const INK_GHIBLI = '#3D261C';
const INK_3D_AO = 'rgba(15, 23, 42, 0.16)';

function parseHex(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return [r, g, b];
  }
  return null;
}

/** Shifts a hex color brighter (+amount) or darker (-amount) while preserving hue warmth. */
function shadeHex(hex: string, amount: number): string {
  const rgb = parseHex(hex);
  if (!rgb) return hex;
  const [r, g, b] = rgb;
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  if (amount >= 0) {
    // Warm sunlit highlight mix toward creamy white
    const nr = clamp(r + (255 - r) * amount);
    const ng = clamp(g + (252 - g) * amount);
    const nb = clamp(b + (242 - b) * amount);
    return `rgb(${nr}, ${ng}, ${nb})`;
  }
  // Cool-warm shadow mix
  const k = 1 + amount;
  const nr = clamp(r * k);
  const ng = clamp(g * k * 0.96);
  const nb = clamp(b * k * 1.02);
  return `rgb(${nr}, ${ng}, ${nb})`;
}

function getInkStyle(style: RenderStyle): { stroke: string; weightScale: number } {
  if (style === 'ghibli') {
    return { stroke: INK_GHIBLI, weightScale: 0.72 };
  }
  if (style === '3d') {
    return { stroke: INK_3D_AO, weightScale: 0.38 };
  }
  return { stroke: INK_2D, weightScale: 1 };
}

function createVolumetricSphereFill(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  baseColor: string,
  style: RenderStyle
): string | CanvasGradient {
  if (style === '2d') return baseColor;
  const lightX = cx - radius * 0.32;
  const lightY = cy - radius * 0.34;
  const grad = ctx.createRadialGradient(lightX, lightY, radius * 0.08, cx, cy, radius * 1.15);
  if (style === '3d') {
    grad.addColorStop(0, shadeHex(baseColor, 0.36));
    grad.addColorStop(0.55, baseColor);
    grad.addColorStop(1, shadeHex(baseColor, -0.34));
  } else {
    // Ghibli soft painterly cel-gradient
    grad.addColorStop(0, shadeHex(baseColor, 0.16));
    grad.addColorStop(0.72, baseColor);
    grad.addColorStop(1, shadeHex(baseColor, -0.15));
  }
  return grad;
}

function drawLimb(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width: number,
  color: string,
  style: RenderStyle
) {
  const { stroke, weightScale } = getInkStyle(style);
  ctx.save();
  ctx.lineCap = 'round';

  if (style === '3d') {
    // Soft ambient occlusion edge
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width + 2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Cylindrical perpendicular gradient
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const grad = ctx.createLinearGradient(
      mx - nx * (width * 0.55),
      my - ny * (width * 0.55),
      mx + nx * (width * 0.55),
      my + ny * (width * 0.55)
    );
    grad.addColorStop(0, shadeHex(color, 0.32));
    grad.addColorStop(0.5, color);
    grad.addColorStop(1, shadeHex(color, -0.32));
    ctx.strokeStyle = grad;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  ctx.strokeStyle = stroke;
  ctx.lineWidth = width + 5.5 * weightScale;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.strokeStyle = style === 'ghibli' ? shadeHex(color, 0.04) : color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  if (style === 'ghibli') {
    // Subtle sunlit rim edge
    ctx.strokeStyle = shadeHex(color, 0.24);
    ctx.lineWidth = width * 0.28;
    ctx.beginPath();
    ctx.moveTo(x1 - 2, y1 - 1);
    ctx.lineTo(x2 - 2, y2 - 1);
    ctx.stroke();
  }
  ctx.restore();
}

function drawShoe(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  style: RenderStyle
) {
  const { stroke, weightScale } = getInkStyle(style);
  ctx.save();
  ctx.fillStyle = createVolumetricSphereFill(ctx, x + 6, y + 2, 16, color, style);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 3.5 * weightScale;
  ctx.beginPath();
  ctx.ellipse(x + 6, y + 2, 16, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  if (style !== '3d') {
    ctx.stroke();
  }
  if (style === '3d' || style === 'ghibli') {
    // Glossy toe highlight
    ctx.fillStyle = style === '3d' ? 'rgba(255, 255, 255, 0.42)' : 'rgba(255, 252, 235, 0.3)';
    ctx.beginPath();
    ctx.ellipse(x + 9, y - 2, 6, 2.5, -0.15, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function getIrisTone(char: SceneCharacter): string {
  switch (char.archetype) {
    case 'girl':
      return '#1E40AF';
    case 'lion':
      return '#B45309';
    case 'elder':
      return '#334155';
    case 'sidekick':
      return '#0F766E';
    default:
      return '#292524';
  }
}

/**
 * Draws a fully articulated cartoon character in Studio Ghibli anime ('ghibli'),
 * Pixar-style volumetric 3D animation ('3d'), or crisp classic 2D ('2d').
 */
export function drawCartoonCharacter(
  ctx: CanvasRenderingContext2D,
  char: SceneCharacter,
  stageX: number,
  stageY: number,
  unitScale: number,
  localTime: number,
  mouthShape: MouthShape,
  isSelected: boolean,
  renderStyle: RenderStyle = 'ghibli'
) {
  const scale = char.scale * unitScale;
  const seed = char.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) * 0.17;
  const blink = computeBlinkAmount(localTime, seed);
  const { stroke: inkColor, weightScale } = getInkStyle(renderStyle);

  // Pose-driven kinematics
  let bodyBob = Math.sin(localTime * 3.2 + seed) * 3;
  let bodyTilt = 0;
  let headTilt = Math.sin(localTime * 2.1 + seed) * 0.04;
  let leftLegSwing = 0;
  let rightLegSwing = 0;
  let leftArmAngle = 0.4;
  let rightArmAngle = -0.4;

  switch (char.pose) {
    case 'walk': {
      const cycle = localTime * 7.5;
      bodyBob = Math.abs(Math.sin(cycle)) * -10;
      leftLegSwing = Math.sin(cycle) * 24;
      rightLegSwing = -Math.sin(cycle) * 24;
      leftArmAngle = 0.45 - Math.sin(cycle) * 0.65;
      rightArmAngle = -0.45 + Math.sin(cycle) * 0.65;
      bodyTilt = 0.05;
      break;
    }
    case 'run': {
      const cycle = localTime * 12.5;
      bodyBob = Math.abs(Math.sin(cycle)) * -18;
      leftLegSwing = Math.sin(cycle) * 36;
      rightLegSwing = -Math.sin(cycle) * 36;
      leftArmAngle = 0.6 - Math.sin(cycle) * 0.95;
      rightArmAngle = -0.6 + Math.sin(cycle) * 0.95;
      bodyTilt = 0.14;
      break;
    }
    case 'wave': {
      bodyBob = Math.sin(localTime * 4) * 4;
      rightArmAngle = -2.4 + Math.sin(localTime * 10) * 0.38;
      leftArmAngle = 0.35;
      headTilt = 0.07;
      break;
    }
    case 'jump': {
      const hop = Math.abs(Math.sin(localTime * 5.2));
      bodyBob = -hop * 56;
      leftArmAngle = -2.2;
      rightArmAngle = 2.2;
      leftLegSwing = -14 * hop;
      rightLegSwing = 14 * hop;
      break;
    }
    case 'dance': {
      const beat = localTime * 6.5;
      bodyBob = Math.abs(Math.sin(beat)) * -16;
      bodyTilt = Math.sin(beat * 0.5) * 0.14;
      headTilt = -Math.sin(beat * 0.5) * 0.12;
      leftArmAngle = -1.6 + Math.sin(beat) * 0.7;
      rightArmAngle = 1.6 - Math.sin(beat) * 0.7;
      leftLegSwing = Math.sin(beat) * 16;
      rightLegSwing = -Math.sin(beat) * 16;
      break;
    }
    case 'talk': {
      const talkPulse = mouthShape === 'closed' ? 0.2 : 1;
      bodyBob = Math.sin(localTime * 5) * 3 * talkPulse;
      rightArmAngle = -1.1 + Math.sin(localTime * 7.5) * 0.38 * talkPulse;
      leftArmAngle = 0.5 + Math.cos(localTime * 5.2) * 0.22 * talkPulse;
      headTilt = Math.sin(localTime * 4.5) * 0.06 * talkPulse;
      break;
    }
    case 'think': {
      bodyBob = Math.sin(localTime * 2) * 2;
      rightArmAngle = -1.95;
      leftArmAngle = 0.55;
      headTilt = -0.11;
      break;
    }
    case 'celebrate': {
      const bounce = Math.abs(Math.sin(localTime * 8));
      bodyBob = -bounce * 26;
      leftArmAngle = -2.55 + Math.sin(localTime * 12) * 0.2;
      rightArmAngle = 2.55 - Math.sin(localTime * 12) * 0.2;
      break;
    }
    case 'idle':
    default:
      break;
  }

  ctx.save();
  ctx.translate(stageX, stageY);

  // Ground contact shadow tailored to render style
  if (renderStyle === '3d') {
    const shGrad = ctx.createRadialGradient(0, 4 * scale, 6 * scale, 0, 4 * scale, 54 * scale);
    shGrad.addColorStop(0, 'rgba(15, 23, 42, 0.44)');
    shGrad.addColorStop(0.65, 'rgba(15, 23, 42, 0.18)');
    shGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.ellipse(0, 4 * scale, 54 * scale, 15 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle =
      renderStyle === 'ghibli' ? 'rgba(34, 24, 16, 0.24)' : 'rgba(15, 23, 42, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 4 * scale, 48 * scale, 12 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Selection ring in editor
  if (isSelected) {
    ctx.save();
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.ellipse(0, 4 * scale, 56 * scale, 16 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.scale(char.flipX ? -scale : scale, scale);
  ctx.translate(0, bodyBob);
  ctx.rotate(bodyTilt);

  const isRobot = char.archetype === 'robot';
  const isLion = char.archetype === 'lion';
  const isSidekick = char.archetype === 'sidekick';
  const isGirl = char.archetype === 'girl';
  const isElder = char.archetype === 'elder';
  const isGrandma = char.archetype === 'grandma';
  const isWoman = char.archetype === 'woman';
  const isMan = char.archetype === 'man';
  const isSareeWearer = isGrandma || isWoman;

  // Lion animated tail behind body
  if (isLion) {
    const tailWave = Math.sin(localTime * 5) * 14;
    ctx.save();
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = renderStyle === '3d' ? 7.5 : 10 * weightScale + 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-24, -68);
    ctx.quadraticCurveTo(-64, -76 + tailWave, -74, -104 + tailWave);
    ctx.stroke();
    ctx.strokeStyle = char.skinColor;
    ctx.lineWidth = 6.5;
    ctx.stroke();

    ctx.fillStyle = createVolumetricSphereFill(
      ctx,
      -76,
      -108 + tailWave,
      11,
      char.hairColor,
      renderStyle
    );
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3 * weightScale;
    ctx.beginPath();
    ctx.arc(-76, -108 + tailWave, 11, 0, Math.PI * 2);
    ctx.fill();
    if (renderStyle !== '3d') ctx.stroke();
    ctx.restore();
  }

  // Legs
  const hipY = -58;
  const legColor = isRobot
    ? '#475569'
    : isLion
      ? char.skinColor
      : isElder || isSareeWearer
        ? shadeHex(char.outfitColor, -0.22)
        : '#1E293B';
  drawLimb(ctx, -16, hipY, -18 + leftLegSwing, -8, 16, legColor, renderStyle);
  drawLimb(ctx, 16, hipY, 18 + rightLegSwing, -8, 16, legColor, renderStyle);
  drawShoe(ctx, -18 + leftLegSwing, -6, char.accentColor, renderStyle);
  drawShoe(ctx, 18 + rightLegSwing, -6, char.accentColor, renderStyle);

  // Back Arm (left)
  const shoulderY = -124;
  const armLen = 46;
  const lHandX = -32 - Math.sin(leftArmAngle) * armLen;
  const lHandY = shoulderY + Math.cos(leftArmAngle) * armLen;
  drawLimb(ctx, -28, shoulderY, lHandX, lHandY, 14, char.outfitColor, renderStyle);
  ctx.fillStyle = createVolumetricSphereFill(ctx, lHandX, lHandY, 10, char.skinColor, renderStyle);
  ctx.strokeStyle = inkColor;
  ctx.lineWidth = 3 * weightScale;
  ctx.beginPath();
  ctx.arc(lHandX, lHandY, 10, 0, Math.PI * 2);
  ctx.fill();
  if (renderStyle !== '3d') ctx.stroke();

  // Torso / Outfit
  ctx.save();
  ctx.fillStyle = createVolumetricSphereFill(ctx, 0, -96, 46, char.outfitColor, renderStyle);
  ctx.strokeStyle = inkColor;
  ctx.lineWidth = 4 * weightScale;

  if (isGirl || isSareeWearer) {
    ctx.beginPath();
    ctx.moveTo(-24, -134);
    ctx.lineTo(24, -134);
    ctx.lineTo(42, isSareeWearer ? -42 : -52);
    ctx.lineTo(-42, isSareeWearer ? -42 : -52);
    ctx.closePath();
    ctx.fill();
    if (renderStyle !== '3d') ctx.stroke();

    // Diagonal saree pallu / dupatta border drape for Saas, Dadi & Bahu
    if (isSareeWearer) {
      ctx.fillStyle = createVolumetricSphereFill(ctx, 0, -90, 26, char.accentColor, renderStyle);
      ctx.beginPath();
      ctx.moveTo(-24, -134);
      ctx.lineTo(-9, -134);
      ctx.lineTo(35, -56);
      ctx.lineTo(24, -46);
      ctx.closePath();
      ctx.fill();
    }
  } else if (isSidekick) {
    ctx.beginPath();
    ctx.ellipse(0, -94, 42, 46, 0, 0, Math.PI * 2);
    ctx.fill();
    if (renderStyle !== '3d') ctx.stroke();
  } else if (isRobot) {
    ctx.beginPath();
    ctx.roundRect(-34, -138, 68, 82, 14);
    ctx.fill();
    if (renderStyle !== '3d') ctx.stroke();
    // Chest panel with glossy bevel
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.roundRect(-20, -120, 40, 28, 6);
    ctx.fill();
    ctx.fillStyle = createVolumetricSphereFill(ctx, -8, -106, 5, char.accentColor, renderStyle);
    ctx.beginPath();
    ctx.arc(-8, -106, 4.5, 0, Math.PI * 2);
    ctx.arc(8, -106, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.roundRect(-32, -138, 64, 82, 22);
    ctx.fill();
    if (renderStyle !== '3d') ctx.stroke();

    // Smart Ad-Host / Papa tie placket
    if (isMan) {
      ctx.fillStyle = char.accentColor;
      ctx.beginPath();
      ctx.moveTo(-5, -130);
      ctx.lineTo(5, -130);
      ctx.lineTo(7, -86);
      ctx.lineTo(0, -78);
      ctx.lineTo(-7, -86);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Ghibli painterly sunlit rim + cel fold shadow on torso
  if (renderStyle === 'ghibli' && !isRobot) {
    ctx.fillStyle = 'rgba(255, 250, 232, 0.28)';
    ctx.beginPath();
    ctx.ellipse(-16, -110, 10, 24, 0.15, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft 3D under-chin neck ambient occlusion shadow
  if (renderStyle === '3d' || renderStyle === 'ghibli') {
    ctx.fillStyle = renderStyle === '3d' ? 'rgba(15, 23, 42, 0.25)' : 'rgba(61, 38, 28, 0.14)';
    ctx.beginPath();
    ctx.ellipse(0, -133, 20, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Outfit collar/stripe detail
  if (!isRobot && !isSareeWearer) {
    ctx.fillStyle = createVolumetricSphereFill(ctx, 0, -130, 14, char.accentColor, renderStyle);
    ctx.beginPath();
    ctx.roundRect(-14, -136, 28, 12, 6);
    ctx.fill();
    if (renderStyle !== '3d') ctx.stroke();
  }
  ctx.restore();

  // Front Arm (right)
  const rHandX = 32 + Math.sin(-rightArmAngle) * armLen;
  const rHandY = shoulderY + Math.cos(-rightArmAngle) * armLen;
  drawLimb(ctx, 28, shoulderY, rHandX, rHandY, 14, char.outfitColor, renderStyle);
  ctx.fillStyle = createVolumetricSphereFill(ctx, rHandX, rHandY, 10, char.skinColor, renderStyle);
  ctx.strokeStyle = inkColor;
  ctx.lineWidth = 3 * weightScale;
  ctx.beginPath();
  ctx.arc(rHandX, rHandY, 10, 0, Math.PI * 2);
  ctx.fill();
  if (renderStyle !== '3d') ctx.stroke();

  // HEAD GROUP
  ctx.save();
  ctx.translate(0, -148);
  ctx.rotate(headTilt);

  // Lion mane behind head
  if (isLion) {
    ctx.fillStyle = createVolumetricSphereFill(ctx, 0, -36, 62, char.hairColor, renderStyle);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 4 * weightScale;
    ctx.beginPath();
    const petals = 12;
    for (let i = 0; i < petals; i += 1) {
      const a = (i / petals) * Math.PI * 2;
      const px = Math.cos(a) * 56;
      const py = -36 + Math.sin(a) * 56;
      ctx.moveTo(px + 18, py);
      ctx.arc(px, py, 18, 0, Math.PI * 2);
    }
    ctx.fill();
    if (renderStyle !== '3d') ctx.stroke();
  }

  // Girl pigtails / Grandma jooda hair bun / Woman flowing hair behind head
  if (isGirl) {
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 4 * weightScale;
    for (const bx of [-48, 48]) {
      ctx.fillStyle = createVolumetricSphereFill(ctx, bx, -56, 20, char.hairColor, renderStyle);
      ctx.beginPath();
      ctx.arc(bx, -56, 20, 0, Math.PI * 2);
      ctx.fill();
      if (renderStyle !== '3d') ctx.stroke();
    }
  } else if (isGrandma) {
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3.5 * weightScale;
    ctx.fillStyle = createVolumetricSphereFill(ctx, 0, -88, 20, char.hairColor, renderStyle);
    ctx.beginPath();
    ctx.arc(0, -88, 19, 0, Math.PI * 2);
    ctx.fill();
    if (renderStyle !== '3d') ctx.stroke();
  } else if (isWoman) {
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3.5 * weightScale;
    ctx.fillStyle = createVolumetricSphereFill(ctx, 0, -34, 48, char.hairColor, renderStyle);
    ctx.beginPath();
    ctx.roundRect(-48, -56, 96, 56, 28);
    ctx.fill();
    if (renderStyle !== '3d') ctx.stroke();
  }

  // Ears
  if (isLion) {
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3.5 * weightScale;
    for (const ex of [-34, 34]) {
      ctx.fillStyle = createVolumetricSphereFill(ctx, ex, -74, 15, char.skinColor, renderStyle);
      ctx.beginPath();
      ctx.arc(ex, -74, 15, 0, Math.PI * 2);
      ctx.fill();
      if (renderStyle !== '3d') ctx.stroke();
      if (renderStyle !== '2d') {
        ctx.fillStyle = shadeHex(char.skinColor, -0.2);
        ctx.beginPath();
        ctx.arc(ex, -74, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (!isRobot) {
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3.5 * weightScale;
    for (const ex of [-44, 44]) {
      ctx.fillStyle = createVolumetricSphereFill(ctx, ex, -36, 10, char.skinColor, renderStyle);
      ctx.beginPath();
      ctx.arc(ex, -36, 10, 0, Math.PI * 2);
      ctx.fill();
      if (renderStyle !== '3d') ctx.stroke();
    }
  } else {
    // Robot antenna
    ctx.strokeStyle = renderStyle === '3d' ? '#64748B' : inkColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, -82);
    ctx.lineTo(0, -104);
    ctx.stroke();
    ctx.fillStyle = createVolumetricSphereFill(ctx, 0, -108, 8, char.accentColor, renderStyle);
    ctx.beginPath();
    ctx.arc(0, -108, 8, 0, Math.PI * 2);
    ctx.fill();
    if (renderStyle !== '3d') ctx.stroke();
  }

  // Head Shape
  ctx.fillStyle = createVolumetricSphereFill(ctx, 0, -40, 47, char.skinColor, renderStyle);
  ctx.strokeStyle = inkColor;
  ctx.lineWidth = 4 * weightScale;
  if (isRobot) {
    ctx.beginPath();
    ctx.roundRect(-44, -82, 88, 78, 18);
    ctx.fill();
    if (renderStyle !== '3d') ctx.stroke();
    // Visor screen with 3D glass reflection
    const visorGrad = ctx.createLinearGradient(-34, -66, 34, -32);
    visorGrad.addColorStop(0, '#1E293B');
    visorGrad.addColorStop(1, '#020617');
    ctx.fillStyle = visorGrad;
    ctx.beginPath();
    ctx.roundRect(-34, -66, 68, 34, 10);
    ctx.fill();
    if (renderStyle !== '2d') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.beginPath();
      ctx.roundRect(-30, -63, 60, 10, 6);
      ctx.fill();
    }
  } else {
    ctx.beginPath();
    ctx.ellipse(0, -40, 46, 44, 0, 0, Math.PI * 2);
    ctx.fill();
    if (renderStyle !== '3d') ctx.stroke();

    // Soft anime sunlit face highlight in Ghibli mode
    if (renderStyle === 'ghibli') {
      ctx.fillStyle = 'rgba(255, 250, 232, 0.25)';
      ctx.beginPath();
      ctx.ellipse(-20, -54, 16, 12, -0.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Hair styles (for human archetypes)
  if (!isRobot && !isLion) {
    ctx.fillStyle = createVolumetricSphereFill(ctx, 0, -68, 48, char.hairColor, renderStyle);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3.5 * weightScale;
    if (char.archetype === 'boy') {
      ctx.beginPath();
      ctx.moveTo(-45, -48);
      ctx.quadraticCurveTo(-48, -88, -14, -86);
      ctx.lineTo(-4, -102);
      ctx.lineTo(10, -86);
      ctx.lineTo(28, -96);
      ctx.lineTo(36, -78);
      ctx.quadraticCurveTo(50, -70, 45, -46);
      ctx.quadraticCurveTo(22, -68, 0, -64);
      ctx.quadraticCurveTo(-24, -68, -45, -48);
      ctx.closePath();
      ctx.fill();
      if (renderStyle !== '3d') ctx.stroke();
    } else if (isMan) {
      // Neat side-parted short hair for Papa / Ad Anchor
      ctx.beginPath();
      ctx.arc(0, -48, 46, Math.PI * 1.02, -0.02 * Math.PI);
      ctx.quadraticCurveTo(18, -68, -8, -60);
      ctx.quadraticCurveTo(-30, -66, -46, -48);
      ctx.closePath();
      ctx.fill();
      if (renderStyle !== '3d') ctx.stroke();
    } else if (isGirl || isWoman || isGrandma) {
      // Smooth curved bangs / center part for Girl, Woman (Bahu), Grandma (Saas / Dadi)
      ctx.beginPath();
      ctx.arc(0, -46, 46, Math.PI, 0);
      ctx.quadraticCurveTo(20, -64, 0, isSareeWearer ? -66 : -56);
      ctx.quadraticCurveTo(-20, -64, -46, -46);
      ctx.closePath();
      ctx.fill();
      if (renderStyle !== '3d') ctx.stroke();
    } else if (isElder) {
      ctx.beginPath();
      ctx.arc(-40, -54, 12, 0, Math.PI * 2);
      ctx.arc(40, -54, 12, 0, Math.PI * 2);
      ctx.fill();
      if (renderStyle !== '3d') ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(-20, -76, 16, 0, Math.PI * 2);
      ctx.arc(0, -82, 18, 0, Math.PI * 2);
      ctx.arc(20, -76, 16, 0, Math.PI * 2);
      ctx.fill();
      if (renderStyle !== '3d') ctx.stroke();
    }

    // Iconic Ghibli / 3D curved hair sheen ribbon
    if (renderStyle !== '2d' && !isElder) {
      ctx.save();
      ctx.strokeStyle =
        renderStyle === '3d' ? 'rgba(255, 255, 255, 0.32)' : 'rgba(255, 250, 232, 0.28)';
      ctx.lineWidth = renderStyle === '3d' ? 5 : 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-4, -54, 30, Math.PI * 1.18, Math.PI * 1.62);
      ctx.stroke();
      ctx.restore();
    }

    // Forehead Bindi for Saas, Dadi, and Bahu
    if (isSareeWearer) {
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.arc(0, -60, isGrandma ? 3.8 : 3.0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Rosy cheeks
  if (!isRobot) {
    if (renderStyle === '2d') {
      ctx.fillStyle = 'rgba(244, 63, 94, 0.25)';
      ctx.beginPath();
      ctx.ellipse(-24, -26, 8, 5, 0, 0, Math.PI * 2);
      ctx.ellipse(24, -26, 8, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      for (const cx of [-24, 24]) {
        const blush = ctx.createRadialGradient(cx, -26, 1, cx, -26, 11);
        blush.addColorStop(0, 'rgba(244, 63, 94, 0.34)');
        blush.addColorStop(1, 'rgba(244, 63, 94, 0)');
        ctx.fillStyle = blush;
        ctx.beginPath();
        ctx.ellipse(cx, -26, 11, 7, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (renderStyle === 'ghibli') {
        // Signature anime cheek blush strokes
        ctx.strokeStyle = 'rgba(225, 29, 72, 0.38)';
        ctx.lineWidth = 1.6;
        for (const cx of [-26, 22]) {
          ctx.beginPath();
          ctx.moveTo(cx, -24);
          ctx.lineTo(cx + 3, -28);
          ctx.moveTo(cx + 5, -24);
          ctx.lineTo(cx + 8, -28);
          ctx.stroke();
        }
      }
    }
  }

  // EYES
  const eyeY = -46;
  const eyeSpacing = 17;
  const eyeScaleY = Math.max(0.08, 1 - blink);
  const irisColor = getIrisTone(char);

  if (isRobot) {
    for (const ex of [-eyeSpacing, eyeSpacing]) {
      ctx.save();
      ctx.translate(ex, eyeY);
      ctx.scale(1, eyeScaleY);
      ctx.fillStyle = createVolumetricSphereFill(ctx, 0, 0, 8, char.accentColor, renderStyle);
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      if (renderStyle !== '2d') {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(-2.5, -2.5, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  } else {
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * eyeSpacing, eyeY);
      if (char.expression === 'laughing') {
        ctx.strokeStyle = inkColor === INK_3D_AO ? '#1E293B' : inkColor;
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 2, 9, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      } else {
        ctx.scale(1, eyeScaleY);
        const eyeH = char.expression === 'surprised' ? 13 : 11.5;
        const eyeW = renderStyle === 'ghibli' ? 10.5 : 10;

        // Soft eye-socket shading in 3D mode
        if (renderStyle === '3d') {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
          ctx.beginPath();
          ctx.ellipse(0, 1, eyeW + 2, eyeH + 2, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Sclera (spherical shading in 3D/Ghibli)
        if (renderStyle === '3d') {
          const sclera = ctx.createRadialGradient(-2, -3, 2, 0, 0, eyeH + 2);
          sclera.addColorStop(0, '#FFFFFF');
          sclera.addColorStop(0.75, '#F8FAFC');
          sclera.addColorStop(1, '#CBD5E1');
          ctx.fillStyle = sclera;
        } else {
          ctx.fillStyle = renderStyle === 'ghibli' ? '#FFFDF9' : '#FFFFFF';
        }
        ctx.strokeStyle = renderStyle === '3d' ? 'rgba(30, 41, 59, 0.35)' : inkColor;
        ctx.lineWidth = renderStyle === '3d' ? 1.4 : 2.8 * weightScale;
        ctx.beginPath();
        ctx.ellipse(0, 0, eyeW, eyeH, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Ghibli thick expressive upper eyelash curve
        if (renderStyle === 'ghibli') {
          ctx.strokeStyle = INK_GHIBLI;
          ctx.lineWidth = 3.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.ellipse(0, 0, eyeW, eyeH, 0, Math.PI * 1.08, Math.PI * 1.92);
          ctx.stroke();
        }

        const pupilR = char.expression === 'surprised' ? 5 : 6.6;
        if (renderStyle === '2d') {
          ctx.fillStyle = INK_2D;
          ctx.beginPath();
          ctx.arc(2, 1, pupilR, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(4, -2, 2.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Layered iris + pupil + dual specular catchlights
          const irisGrad = ctx.createLinearGradient(0, -pupilR, 0, pupilR);
          irisGrad.addColorStop(0, shadeHex(irisColor, -0.35));
          irisGrad.addColorStop(0.65, irisColor);
          irisGrad.addColorStop(1, shadeHex(irisColor, 0.35));
          ctx.fillStyle = irisGrad;
          ctx.beginPath();
          ctx.arc(1.2, 0.8, pupilR + 0.8, 0, Math.PI * 2);
          ctx.fill();

          // Deep pupil core
          ctx.fillStyle = '#0F172A';
          ctx.beginPath();
          ctx.arc(1.2, 0.6, pupilR * 0.56, 0, Math.PI * 2);
          ctx.fill();

          // Main upper catchlight + lower jewel glint
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.ellipse(-1.4, -2.2, 2.8, 2.2, -0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
          ctx.beginPath();
          ctx.arc(3.4, 3.2, 1.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  // EYEBROWS based on expression
  if (!isRobot) {
    ctx.strokeStyle = renderStyle === '3d' ? shadeHex(char.hairColor, -0.35) : inkColor;
    ctx.lineWidth = renderStyle === '3d' ? 4 : 3.5 * weightScale;
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      const bx = side * eyeSpacing;
      if (char.expression === 'angry') {
        ctx.moveTo(bx - 10 * side, -64);
        ctx.lineTo(bx + 8 * side, -56);
      } else if (char.expression === 'sad') {
        ctx.moveTo(bx - 10 * side, -56);
        ctx.lineTo(bx + 8 * side, -63);
      } else if (char.expression === 'surprised' || char.expression === 'excited') {
        ctx.arc(bx, -60, 10, Math.PI * 1.2, Math.PI * 1.8);
      } else if (char.expression === 'thinking') {
        ctx.moveTo(bx - 9, side === -1 ? -61 : -65);
        ctx.lineTo(bx + 9, side === -1 ? -61 : -63);
      } else {
        ctx.moveTo(bx - 9, -62);
        ctx.quadraticCurveTo(bx, -66, bx + 9, -62);
      }
      ctx.stroke();
    }
  }

  // Cute nose detail for 3D / Ghibli + Lion nose + Elder mustache
  if (isLion) {
    ctx.fillStyle = createVolumetricSphereFill(ctx, 0, -31, 7, '#451A03', renderStyle);
    ctx.beginPath();
    ctx.moveTo(-7, -34);
    ctx.lineTo(7, -34);
    ctx.lineTo(0, -27);
    ctx.closePath();
    ctx.fill();
  } else if (!isRobot && renderStyle === '3d') {
    // Sculpted 3D button nose
    ctx.fillStyle = createVolumetricSphereFill(
      ctx,
      0,
      -31,
      5.5,
      shadeHex(char.skinColor, -0.08),
      '3d'
    );
    ctx.beginPath();
    ctx.ellipse(0, -31, 5.5, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (!isRobot && renderStyle === 'ghibli') {
    // Subtle anime nose shadow tick
    ctx.strokeStyle = 'rgba(61, 38, 28, 0.45)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-1, -33);
    ctx.lineTo(2, -30);
    ctx.stroke();
  }

  if (isElder) {
    ctx.fillStyle = createVolumetricSphereFill(ctx, 0, -24, 15, '#F8FAFC', renderStyle);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 2.5 * weightScale;
    ctx.beginPath();
    ctx.ellipse(-10, -24, 13, 6, -0.15, 0, Math.PI * 2);
    ctx.ellipse(10, -24, 13, 6, 0.15, 0, Math.PI * 2);
    ctx.fill();
    if (renderStyle !== '3d') ctx.stroke();
  }

  // MOUTH (Lip-sync + Expression)
  ctx.save();
  ctx.translate(0, -18);
  ctx.strokeStyle = renderStyle === '3d' ? '#7F1D1D' : inkColor;
  ctx.lineWidth = renderStyle === '3d' ? 2.6 : 3.4 * weightScale;
  ctx.lineCap = 'round';

  if (mouthShape !== 'closed') {
    ctx.fillStyle = '#9F1239';
    if (mouthShape === 'oh') {
      ctx.beginPath();
      ctx.ellipse(0, 2, 8, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (mouthShape === 'wide') {
      ctx.beginPath();
      ctx.ellipse(0, 2, 14, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FB7185';
      ctx.beginPath();
      ctx.ellipse(0, 7, 8, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (mouthShape === 'open') {
      ctx.beginPath();
      ctx.arc(0, -2, 12, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.ellipse(0, 1, 9, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else {
    if (char.expression === 'sad' || char.expression === 'angry') {
      ctx.beginPath();
      ctx.arc(0, 9, 10, Math.PI * 1.2, Math.PI * 1.8);
      ctx.stroke();
    } else if (char.expression === 'surprised') {
      ctx.fillStyle = '#9F1239';
      ctx.beginPath();
      ctx.arc(0, 2, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (char.expression === 'thinking') {
      ctx.beginPath();
      ctx.moveTo(-9, 2);
      ctx.lineTo(9, 0);
      ctx.stroke();
    } else if (char.expression === 'excited' || char.expression === 'laughing') {
      ctx.fillStyle = '#9F1239';
      ctx.beginPath();
      ctx.arc(0, -3, 13, 0.05 * Math.PI, 0.95 * Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(0, -4, 12, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
    }
  }
  ctx.restore();

  // ACCESSORIES
  switch (char.accessory) {
    case 'glasses': {
      ctx.strokeStyle = renderStyle === '3d' ? '#334155' : inkColor;
      ctx.lineWidth = 3.2;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.beginPath();
      ctx.arc(-17, eyeY, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(17, eyeY, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-4, eyeY);
      ctx.lineTo(4, eyeY);
      ctx.stroke();
      break;
    }
    case 'cap': {
      ctx.fillStyle = createVolumetricSphereFill(ctx, 0, -76, 42, char.accentColor, renderStyle);
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = 3.5 * weightScale;
      ctx.beginPath();
      ctx.arc(0, -64, 42, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      if (renderStyle !== '3d') ctx.stroke();
      ctx.fillStyle = createVolumetricSphereFill(
        ctx,
        26,
        -64,
        28,
        shadeHex(char.accentColor, -0.1),
        renderStyle
      );
      ctx.beginPath();
      ctx.ellipse(26, -64, 28, 8, 0.08, 0, Math.PI * 2);
      ctx.fill();
      if (renderStyle !== '3d') ctx.stroke();
      break;
    }
    case 'crown': {
      ctx.fillStyle = createVolumetricSphereFill(ctx, 0, -95, 28, '#FACC15', renderStyle);
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = 3.5 * weightScale;
      ctx.beginPath();
      ctx.moveTo(-26, -80);
      ctx.lineTo(-22, -106);
      ctx.lineTo(-8, -90);
      ctx.lineTo(0, -110);
      ctx.lineTo(8, -90);
      ctx.lineTo(22, -106);
      ctx.lineTo(26, -80);
      ctx.closePath();
      ctx.fill();
      if (renderStyle !== '3d') ctx.stroke();
      break;
    }
    case 'bow': {
      ctx.fillStyle = createVolumetricSphereFill(ctx, 0, -84, 18, char.accentColor, renderStyle);
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = 3 * weightScale;
      ctx.beginPath();
      ctx.ellipse(-12, -84, 14, 9, -0.3, 0, Math.PI * 2);
      ctx.ellipse(12, -84, 14, 9, 0.3, 0, Math.PI * 2);
      ctx.fill();
      if (renderStyle !== '3d') ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -84, 6, 0, Math.PI * 2);
      ctx.fill();
      if (renderStyle !== '3d') ctx.stroke();
      break;
    }
    case 'headband': {
      ctx.fillStyle = createVolumetricSphereFill(ctx, 0, -66, 44, char.accentColor, renderStyle);
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = 3 * weightScale;
      ctx.beginPath();
      ctx.roundRect(-44, -72, 88, 12, 6);
      ctx.fill();
      if (renderStyle !== '3d') ctx.stroke();
      break;
    }
    case 'none':
    default:
      break;
  }

  ctx.restore(); // End head
  ctx.restore(); // End character
}
