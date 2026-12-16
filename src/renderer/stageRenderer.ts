import {
  computeCameraTransform,
  computeCharacterX,
  computeMouthShape,
} from '../engine/animation';
import { selectDialoguePage } from '../engine/dialogueLayout';
import type { RenderStyle, Scene, TimelineLookup } from '../types/studio';
import { drawBackdrop } from './backdrops';
import { drawCartoonCharacter } from './characterRenderer';

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawSpeechBubble(
  ctx: CanvasRenderingContext2D,
  speakerName: string,
  text: string,
  anchorX: number,
  anchorY: number,
  width: number,
  height: number,
  progress: number,
  renderStyle: RenderStyle = 'ghibli'
) {
  if (!text.trim()) return;
  const fontSize = Math.max(17, Math.round(height * 0.032));
  const paddingX = Math.round(width * 0.022);
  const paddingY = Math.round(height * 0.018);
  const maxBoxW = Math.min(width * 0.62, 600);

  ctx.save();
  ctx.font = `600 ${fontSize}px "DM Sans", sans-serif`;
  const allLines = wrapTextLines(ctx, text, maxBoxW - paddingX * 2);
  const { lines, pageIndex, totalPages } = selectDialoguePage(allLines, 3, progress);
  const headerLabel =
    totalPages > 1 ? `${speakerName} (${pageIndex + 1}/${totalPages})` : speakerName;
  const widest = Math.max(
    ctx.measureText(headerLabel).width + 24,
    ...lines.map((l) => ctx.measureText(l).width)
  );
  const boxW = Math.min(maxBoxW, Math.max(190, widest + paddingX * 2));
  const lineH = fontSize * 1.32;
  const headerH = fontSize * 0.95;
  const boxH = paddingY * 2 + headerH + lines.length * lineH;

  const boxX = Math.max(24, Math.min(width - boxW - 24, anchorX - boxW / 2));
  const boxY = Math.max(22, Math.min(height * 0.34, anchorY - boxH - 22));

  const bubbleBg = renderStyle === 'ghibli' ? '#FFFDF7' : '#FFFFFF';
  const bubbleStroke =
    renderStyle === 'ghibli'
      ? '#3D261C'
      : renderStyle === '3d'
        ? 'rgba(15, 23, 42, 0.25)'
        : '#1B1726';
  const strokeWidth = renderStyle === '3d' ? 2.5 : renderStyle === 'ghibli' ? 3 : 4;

  // Bubble shadow
  ctx.fillStyle = renderStyle === '3d' ? 'rgba(15, 23, 42, 0.32)' : 'rgba(15, 23, 42, 0.25)';
  ctx.beginPath();
  ctx.roundRect(boxX + 5, boxY + 6, boxW, boxH, 20);
  ctx.fill();

  // Bubble body
  ctx.fillStyle = bubbleBg;
  ctx.strokeStyle = bubbleStroke;
  ctx.lineWidth = strokeWidth;
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, 20);
  ctx.fill();
  ctx.stroke();

  // Tail pointing toward speaker (seamless fill masks bubble bottom stroke)
  const tailBaseX = Math.max(boxX + 30, Math.min(boxX + boxW - 30, anchorX));
  const tailTipX = Math.max(boxX + 18, Math.min(boxX + boxW - 18, anchorX));
  ctx.fillStyle = bubbleBg;
  ctx.beginPath();
  ctx.moveTo(tailBaseX - 15, boxY + boxH - 4);
  ctx.lineTo(tailTipX, boxY + boxH + 22);
  ctx.lineTo(tailBaseX + 15, boxY + boxH - 4);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = bubbleStroke;
  ctx.lineWidth = strokeWidth;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(tailBaseX - 14, boxY + boxH);
  ctx.lineTo(tailTipX, boxY + boxH + 22);
  ctx.lineTo(tailBaseX + 14, boxY + boxH);
  ctx.stroke();

  // Speaker Name header
  ctx.fillStyle = '#EA580C';
  ctx.font = `700 ${Math.round(fontSize * 0.78)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText(headerLabel, boxX + paddingX, boxY + paddingY + fontSize * 0.72);

  // Dialogue text
  ctx.fillStyle = '#0F172A';
  ctx.font = `600 ${fontSize}px "DM Sans", sans-serif`;
  lines.forEach((line, i) => {
    ctx.fillText(line, boxX + paddingX, boxY + paddingY + headerH + (i + 0.85) * lineH);
  });
  ctx.restore();
}

function drawBottomSubtitle(
  ctx: CanvasRenderingContext2D,
  speakerName: string | null,
  text: string,
  width: number,
  height: number,
  progress: number
) {
  if (!text.trim()) return;
  const fontSize = Math.max(18, Math.round(height * 0.034));
  ctx.save();
  ctx.font = `600 ${fontSize}px "DM Sans", sans-serif`;
  const display = speakerName ? `${speakerName}: ${text}` : text;
  const allLines = wrapTextLines(ctx, display, width * 0.82);
  const { lines } = selectDialoguePage(allLines, 2, progress);
  const lineH = fontSize * 1.35;
  const padX = 24;
  const padY = 12;
  const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
  const boxW = Math.min(width * 0.9, widest + padX * 2);
  const boxH = lines.length * lineH + padY * 2;
  const boxX = (width - boxW) / 2;
  const boxY = height - boxH - Math.round(height * 0.035);

  ctx.fillStyle = 'rgba(11, 17, 32, 0.82)';
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, 12);
  ctx.fill();

  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'center';
  lines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, boxY + padY + (idx + 0.82) * lineH);
  });
  ctx.restore();
}

/**
 * Renders a single cartoon scene (backdrop + camera motion + characters + speech bubble/subtitle).
 */
export function renderSingleScene(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  width: number,
  height: number,
  localTime: number,
  progress: number,
  options: {
    selectedCharacterId?: string | null;
    isPlaying: boolean;
    customImages?: Map<string, HTMLImageElement>;
    showSelectionRings?: boolean;
    renderStyle?: RenderStyle;
  }
) {
  const renderStyle = options.renderStyle ?? 'ghibli';
  const cam = computeCameraTransform(scene.cameraMotion, progress, scene);
  const unitScale = Math.min(width, height) / 720;

  ctx.save();
  // Apply smooth camera transform around stage center
  ctx.translate(width / 2, height / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-width / 2 - cam.offsetX * width, -height / 2 - cam.offsetY * height);

  const customImg = scene.customBackdropDataUrl
    ? options.customImages?.get(scene.customBackdropDataUrl) ?? null
    : null;
  drawBackdrop(ctx, scene.backdrop, width, height, localTime, customImg, renderStyle);

  // Sort characters by vertical baseline so foreground characters overlap cleanly
  const sortedChars = [...scene.characters].sort((a, b) => a.y - b.y);
  let speakerAnchor: { x: number; y: number; name: string } | null = null;

  for (const char of sortedChars) {
    const interpX = computeCharacterX(char, progress);
    const stageX = (interpX / 100) * width;
    const stageY = (char.y / 100) * height;
    const isSpeaker = scene.speakerId === char.id;
    const mouth = computeMouthShape(
      scene.dialogue,
      localTime,
      scene.duration,
      isSpeaker && (options.isPlaying || localTime > 0.05)
    );

    drawCartoonCharacter(
      ctx,
      char,
      stageX,
      stageY,
      unitScale,
      localTime,
      mouth,
      Boolean(options.showSelectionRings && options.selectedCharacterId === char.id),
      renderStyle
    );

    if (isSpeaker) {
      speakerAnchor = {
        x: stageX,
        y: stageY - 255 * char.scale * unitScale,
        name: char.name,
      };
    }
  }

  // Speech bubble inside camera space so it tracks the speaking character
  if (
    (scene.subtitleMode === 'bubble' || scene.subtitleMode === 'both') &&
    scene.dialogue.trim()
  ) {
    const anchorX = speakerAnchor ? speakerAnchor.x : width * 0.5;
    const anchorY = speakerAnchor ? speakerAnchor.y : height * 0.34;
    const speakerName = speakerAnchor ? speakerAnchor.name : 'Narrator';
    drawSpeechBubble(
      ctx,
      speakerName,
      scene.dialogue,
      anchorX,
      anchorY,
      width,
      height,
      progress,
      renderStyle
    );
  }

  ctx.restore();

  // Bottom cinematic subtitle stays anchored to screen frame
  if (
    (scene.subtitleMode === 'subtitle' || scene.subtitleMode === 'both') &&
    scene.dialogue.trim()
  ) {
    const speaker = scene.characters.find((c) => c.id === scene.speakerId);
    drawBottomSubtitle(
      ctx,
      speaker?.name ?? null,
      scene.dialogue,
      width,
      height,
      progress
    );
  }
}

/**
 * Renders the full timeline frame including smooth scene transitions (fade, slide, classic cartoon iris wipe).
 */
export function renderTimelineFrame(
  ctx: CanvasRenderingContext2D,
  lookup: TimelineLookup,
  width: number,
  height: number,
  options: {
    selectedCharacterId?: string | null;
    isPlaying: boolean;
    customImages?: Map<string, HTMLImageElement>;
    showSelectionRings?: boolean;
    renderStyle?: RenderStyle;
  }
) {
  ctx.clearRect(0, 0, width, height);

  const { scene, previousScene, localTime, progress, transitionProgress } = lookup;
  const inTransition = Boolean(previousScene && transitionProgress < 1);

  if (!inTransition || !previousScene) {
    renderSingleScene(ctx, scene, width, height, localTime, progress, options);
    return;
  }

  const t = transitionProgress;
  // Smooth ease
  const ease = t * t * (3 - 2 * t);

  if (scene.transition === 'fade') {
    renderSingleScene(ctx, previousScene, width, height, previousScene.duration, 1, {
      ...options,
      showSelectionRings: false,
    });
    ctx.save();
    ctx.globalAlpha = ease;
    renderSingleScene(ctx, scene, width, height, localTime, progress, options);
    ctx.restore();
  } else if (scene.transition === 'slide') {
    ctx.save();
    ctx.translate(-ease * width, 0);
    renderSingleScene(ctx, previousScene, width, height, previousScene.duration, 1, {
      ...options,
      showSelectionRings: false,
    });
    ctx.restore();

    ctx.save();
    ctx.translate((1 - ease) * width, 0);
    renderSingleScene(ctx, scene, width, height, localTime, progress, options);
    ctx.restore();
  } else if (scene.transition === 'iris') {
    renderSingleScene(ctx, previousScene, width, height, previousScene.duration, 1, {
      ...options,
      showSelectionRings: false,
    });
    const maxR = Math.hypot(width, height) * 0.65;
    ctx.save();
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, maxR * ease, 0, Math.PI * 2);
    ctx.clip();
    renderSingleScene(ctx, scene, width, height, localTime, progress, options);
    ctx.restore();
  } else {
    renderSingleScene(ctx, scene, width, height, localTime, progress, options);
  }
}
