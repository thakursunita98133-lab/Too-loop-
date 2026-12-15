import type { MouthShape } from '../engine/animation';
import { computeBlinkAmount } from '../engine/animation';
import type { SceneCharacter } from '../types/studio';

const INK = '#1B1726';

function drawLimb(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width: number,
  color: string
) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = width + 6;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

function drawShoe(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.ellipse(x + 6, y + 2, 16, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws a fully articulated, vibrant 2D cartoon character with clean ink outlines,
 * animated limbs/poses, expressions, accessories, blinking, and lip-sync mouth shapes.
 */
export function drawCartoonCharacter(
  ctx: CanvasRenderingContext2D,
  char: SceneCharacter,
  stageX: number,
  stageY: number,
  unitScale: number,
  localTime: number,
  mouthShape: MouthShape,
  isSelected: boolean
) {
  const scale = char.scale * unitScale;
  const seed = char.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) * 0.17;
  const blink = computeBlinkAmount(localTime, seed);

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

  // Soft ground shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 4 * scale, 48 * scale, 12 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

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

  // Lion animated tail behind body
  if (isLion) {
    const tailWave = Math.sin(localTime * 5) * 14;
    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-24, -68);
    ctx.quadraticCurveTo(-64, -76 + tailWave, -74, -104 + tailWave);
    ctx.stroke();
    ctx.strokeStyle = char.skinColor;
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.fillStyle = char.hairColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(-76, -108 + tailWave, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Legs
  const hipY = -58;
  const legColor = isRobot ? '#475569' : isLion ? char.skinColor : '#1E293B';
  drawLimb(ctx, -16, hipY, -18 + leftLegSwing, -8, 16, legColor);
  drawLimb(ctx, 16, hipY, 18 + rightLegSwing, -8, 16, legColor);
  drawShoe(ctx, -18 + leftLegSwing, -6, char.accentColor);
  drawShoe(ctx, 18 + rightLegSwing, -6, char.accentColor);

  // Back Arm (left)
  const shoulderY = -124;
  const armLen = 46;
  const lHandX = -32 - Math.sin(leftArmAngle) * armLen;
  const lHandY = shoulderY + Math.cos(leftArmAngle) * armLen;
  drawLimb(ctx, -28, shoulderY, lHandX, lHandY, 14, char.outfitColor);
  ctx.fillStyle = char.skinColor;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(lHandX, lHandY, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Torso / Outfit
  ctx.save();
  ctx.fillStyle = char.outfitColor;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  if (isGirl) {
    // A-line dress
    ctx.beginPath();
    ctx.moveTo(-24, -134);
    ctx.lineTo(24, -134);
    ctx.lineTo(42, -52);
    ctx.lineTo(-42, -52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (isSidekick) {
    // Round lovable belly torso
    ctx.beginPath();
    ctx.ellipse(0, -94, 42, 46, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (isRobot) {
    ctx.beginPath();
    ctx.roundRect(-34, -138, 68, 82, 14);
    ctx.fill();
    ctx.stroke();
    // Chest panel
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.roundRect(-20, -120, 40, 28, 6);
    ctx.fill();
    ctx.fillStyle = char.accentColor;
    ctx.beginPath();
    ctx.arc(-8, -106, 4.5, 0, Math.PI * 2);
    ctx.arc(8, -106, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.roundRect(-32, -138, 64, 82, 22);
    ctx.fill();
    ctx.stroke();
  }

  // Outfit collar/stripe detail
  if (!isRobot) {
    ctx.fillStyle = char.accentColor;
    ctx.beginPath();
    ctx.roundRect(-14, -136, 28, 12, 6);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Front Arm (right)
  const rHandX = 32 + Math.sin(-rightArmAngle) * armLen;
  const rHandY = shoulderY + Math.cos(-rightArmAngle) * armLen;
  drawLimb(ctx, 28, shoulderY, rHandX, rHandY, 14, char.outfitColor);
  ctx.fillStyle = char.skinColor;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(rHandX, rHandY, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // HEAD GROUP
  ctx.save();
  ctx.translate(0, -148);
  ctx.rotate(headTilt);

  // Lion mane behind head
  if (isLion) {
    ctx.fillStyle = char.hairColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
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
    ctx.stroke();
  }

  // Girl pigtails / twin buns behind head
  if (isGirl) {
    ctx.fillStyle = char.hairColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(-48, -56, 20, 0, Math.PI * 2);
    ctx.arc(48, -56, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Ears
  if (isLion) {
    ctx.fillStyle = char.skinColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(-34, -74, 15, 0, Math.PI * 2);
    ctx.arc(34, -74, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (!isRobot) {
    ctx.fillStyle = char.skinColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(-44, -36, 10, 0, Math.PI * 2);
    ctx.arc(44, -36, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    // Robot antenna
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, -82);
    ctx.lineTo(0, -104);
    ctx.stroke();
    ctx.fillStyle = char.accentColor;
    ctx.beginPath();
    ctx.arc(0, -108, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Head Shape
  ctx.fillStyle = char.skinColor;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  if (isRobot) {
    ctx.beginPath();
    ctx.roundRect(-44, -82, 88, 78, 18);
    ctx.fill();
    ctx.stroke();
    // Visor screen
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.roundRect(-34, -66, 68, 34, 10);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.ellipse(0, -40, 46, 44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Hair styles (for human archetypes)
  if (!isRobot && !isLion) {
    ctx.fillStyle = char.hairColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    if (char.archetype === 'boy') {
      // Spiky heroic hair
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
      ctx.stroke();
    } else if (isGirl) {
      // Smooth curved bangs
      ctx.beginPath();
      ctx.arc(0, -46, 46, Math.PI, 0);
      ctx.quadraticCurveTo(20, -64, 0, -56);
      ctx.quadraticCurveTo(-20, -64, -46, -46);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (isElder) {
      // Friendly side hair tufts
      ctx.beginPath();
      ctx.arc(-40, -54, 12, 0, Math.PI * 2);
      ctx.arc(40, -54, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      // Curly round top hair
      ctx.beginPath();
      ctx.arc(-20, -76, 16, 0, Math.PI * 2);
      ctx.arc(0, -82, 18, 0, Math.PI * 2);
      ctx.arc(20, -76, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Rosy cheeks
  if (!isRobot) {
    ctx.fillStyle = 'rgba(244, 63, 94, 0.25)';
    ctx.beginPath();
    ctx.ellipse(-24, -26, 8, 5, 0, 0, Math.PI * 2);
    ctx.ellipse(24, -26, 8, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // EYES
  const eyeY = -46;
  const eyeSpacing = 17;
  const eyeScaleY = Math.max(0.08, 1 - blink);

  if (isRobot) {
    ctx.fillStyle = char.accentColor;
    ctx.save();
    ctx.translate(-eyeSpacing, eyeY);
    ctx.scale(1, eyeScaleY);
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(eyeSpacing, eyeY);
    ctx.scale(1, eyeScaleY);
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * eyeSpacing, eyeY);
      if (char.expression === 'laughing') {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 2, 9, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      } else {
        ctx.scale(1, eyeScaleY);
        // Sclera
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, 0, 10, char.expression === 'surprised' ? 13 : 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Pupil
        const pupilR = char.expression === 'surprised' ? 4.5 : 6;
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(2, 1, pupilR, 0, Math.PI * 2);
        ctx.fill();
        // Catchlight
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(4, -2, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // EYEBROWS based on expression
  if (!isRobot) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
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

  // Lion nose & Elder mustache
  if (isLion) {
    ctx.fillStyle = '#451A03';
    ctx.beginPath();
    ctx.moveTo(-7, -34);
    ctx.lineTo(7, -34);
    ctx.lineTo(0, -27);
    ctx.closePath();
    ctx.fill();
  }
  if (isElder) {
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(-10, -24, 13, 6, -0.15, 0, Math.PI * 2);
    ctx.ellipse(10, -24, 13, 6, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // MOUTH (Lip-sync + Expression)
  ctx.save();
  ctx.translate(0, -18);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;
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
      // Tongue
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
    // Resting expression mouth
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
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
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
      ctx.fillStyle = char.accentColor;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, -64, 42, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Cap visor
      ctx.beginPath();
      ctx.ellipse(26, -64, 28, 8, 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'crown': {
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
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
      ctx.stroke();
      break;
    }
    case 'bow': {
      ctx.fillStyle = char.accentColor;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(-12, -84, 14, 9, -0.3, 0, Math.PI * 2);
      ctx.ellipse(12, -84, 14, 9, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -84, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'headband': {
      ctx.fillStyle = char.accentColor;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-44, -72, 88, 12, 6);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'none':
    default:
      break;
  }

  ctx.restore(); // End head
  ctx.restore(); // End character
}
