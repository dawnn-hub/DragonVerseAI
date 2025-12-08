import { useRef, useEffect, useCallback } from 'react';
import { SceneLayerManager, SceneState } from '../lib/SceneLayerManager';
import { VisualSceneComposer } from '../lib/VisualSceneComposer';

interface SceneRendererProps {
  sceneManager?: SceneLayerManager;
  visualComposer?: VisualSceneComposer;
  width: number;
  height: number;
  className?: string;
}

export function SceneRenderer({ sceneManager, visualComposer, width, height, className }: SceneRendererProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number | null>(null);

  const getState = useCallback((): SceneState | null => {
    if (visualComposer) {
      return visualComposer.getState();
    }
    if (sceneManager) {
      return sceneManager.getState();
    }
    return null;
  }, [sceneManager, visualComposer]);

  const getManager = useCallback((): SceneLayerManager | null => {
    if (visualComposer) {
      return visualComposer.getSceneManager();
    }
    return sceneManager || null;
  }, [sceneManager, visualComposer]);

  const renderScene = useCallback((ctx: CanvasRenderingContext2D, state: SceneState, manager: SceneLayerManager) => {
    ctx.save();
    ctx.translate(-state.viewOffset.x, -state.viewOffset.y);

    renderGroundLayer(ctx, state, manager);
    renderDecorationLayer(ctx, state, manager);
    renderLightingLayer(ctx, state);
    renderWeatherLayer(ctx, state);
    renderFogLayer(ctx, state);

    ctx.restore();
  }, []);

  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const state = getState();
    const manager = getManager();
    if (!state || !manager) return;

    ctx.clearRect(0, 0, width, height);
    renderScene(ctx, state, manager);

    animationRef.current = requestAnimationFrame(render);
  }, [width, height, renderScene, getState, getManager]);

  useEffect(() => {
    animationRef.current = requestAnimationFrame(render);

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [render]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className={className}
      style={{ position: 'absolute', top: 0, left: 0, pointerEvents: 'none' }}
      data-testid="scene-renderer-canvas"
    />
  );
}

function renderGroundLayer(ctx: CanvasRenderingContext2D, state: SceneState, sceneManager: SceneLayerManager): void {
  for (const tile of state.groundLayer) {
    const color = sceneManager.getGroundTileColor(tile.tileType, tile.variant);
    
    ctx.save();
    ctx.translate(tile.x, tile.y);
    ctx.rotate((tile.rotation * Math.PI) / 180);

    ctx.beginPath();
    const size = 40;
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 3) * i - Math.PI / 6;
      const x = size * Math.cos(angle);
      const y = size * Math.sin(angle);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();

    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, size);
    gradient.addColorStop(0, lightenColor(color, 10));
    gradient.addColorStop(0.7, color);
    gradient.addColorStop(1, darkenColor(color, 15));
    ctx.fillStyle = gradient;
    ctx.fill();

    ctx.strokeStyle = darkenColor(color, 30);
    ctx.lineWidth = 0.5;
    ctx.stroke();

    ctx.restore();
  }
}

function renderDecorationLayer(ctx: CanvasRenderingContext2D, state: SceneState, sceneManager: SceneLayerManager): void {
  const time = Date.now();

  for (const obj of state.objectLayer) {
    const config = sceneManager.getDecorationConfig(obj.objectType);
    if (!config) continue;

    ctx.save();
    ctx.translate(obj.x, obj.y);
    ctx.scale(obj.scale, obj.scale);

    const animOffset = config.animated ? Math.sin(time * 0.002 + obj.x * 0.01) * 3 : 0;
    ctx.translate(0, animOffset);

    if (config.glowColor) {
      const glowIntensity = config.animated 
        ? 0.3 + Math.sin(time * 0.003 + obj.y * 0.01) * 0.2 
        : 0.4;
      
      ctx.shadowColor = config.glowColor;
      ctx.shadowBlur = 20 * glowIntensity;
    }

    renderDecoration(ctx, obj.objectType, config.baseColor, config.accentColor);

    ctx.restore();
  }
}

function renderDecoration(ctx: CanvasRenderingContext2D, type: string, baseColor: string, accentColor: string): void {
  switch (type) {
    case 'gnarled_tree':
    case 'dead_tree':
      ctx.fillStyle = baseColor;
      ctx.fillRect(-8, -60, 16, 60);
      ctx.beginPath();
      ctx.moveTo(-30, -60);
      ctx.lineTo(0, -100);
      ctx.lineTo(30, -60);
      ctx.closePath();
      ctx.fillStyle = accentColor;
      ctx.fill();
      break;

    case 'mushroom_cluster':
      for (let i = 0; i < 3; i++) {
        const ox = (i - 1) * 12;
        const h = 15 + i * 5;
        ctx.fillStyle = baseColor;
        ctx.fillRect(ox - 3, -h, 6, h);
        ctx.beginPath();
        ctx.arc(ox, -h, 10, Math.PI, 0);
        ctx.fillStyle = accentColor;
        ctx.fill();
      }
      break;

    case 'tombstone':
      ctx.fillStyle = baseColor;
      ctx.fillRect(-15, -40, 30, 40);
      ctx.beginPath();
      ctx.arc(0, -40, 15, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(-10, -30, 20, 20);
      break;

    case 'ice_pillar':
    case 'crystal_cluster':
      ctx.fillStyle = baseColor;
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.moveTo(0, -80);
      ctx.lineTo(15, 0);
      ctx.lineTo(-15, 0);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-10, -50);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-20, 0);
      ctx.closePath();
      ctx.fillStyle = accentColor;
      ctx.fill();
      ctx.globalAlpha = 1;
      break;

    case 'glowing_fungi':
      for (let i = 0; i < 4; i++) {
        const ox = (i - 1.5) * 10;
        const h = 8 + Math.random() * 8;
        ctx.fillStyle = baseColor;
        ctx.fillRect(ox - 2, -h, 4, h);
        ctx.beginPath();
        ctx.arc(ox, -h, 6, 0, Math.PI * 2);
        ctx.fillStyle = accentColor;
        ctx.fill();
      }
      break;

    case 'torch_sconce':
      ctx.fillStyle = baseColor;
      ctx.fillRect(-5, -30, 10, 30);
      ctx.beginPath();
      ctx.moveTo(-8, -30);
      ctx.quadraticCurveTo(0, -50, 8, -30);
      ctx.fillStyle = accentColor;
      ctx.fill();
      break;

    case 'altar':
    case 'ritual_circle':
      ctx.fillStyle = baseColor;
      ctx.fillRect(-25, -15, 50, 15);
      ctx.fillRect(-20, -25, 40, 10);
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -20, 12, 0, Math.PI * 2);
      ctx.stroke();
      break;

    case 'portal_frame':
      ctx.strokeStyle = baseColor;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.ellipse(0, -40, 25, 40, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = accentColor;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.ellipse(0, -40, 20, 35, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      break;

    case 'floating_crystal':
      ctx.fillStyle = baseColor;
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      ctx.moveTo(0, -60);
      ctx.lineTo(12, -35);
      ctx.lineTo(0, -10);
      ctx.lineTo(-12, -35);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      break;

    default:
      ctx.fillStyle = baseColor;
      ctx.fillRect(-10, -20, 20, 20);
  }
}

function renderLightingLayer(ctx: CanvasRenderingContext2D, state: SceneState): void {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  for (const light of state.lightSources) {
    const gradient = ctx.createRadialGradient(
      light.x, light.y, 0,
      light.x, light.y, light.radius
    );
    
    const alpha = light.intensity * 0.6;
    gradient.addColorStop(0, hexToRgba(light.color, alpha));
    gradient.addColorStop(0.5, hexToRgba(light.color, alpha * 0.4));
    gradient.addColorStop(1, hexToRgba(light.color, 0));

    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(light.x, light.y, light.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function renderWeatherLayer(ctx: CanvasRenderingContext2D, state: SceneState): void {
  for (const particle of state.weatherParticles) {
    ctx.save();
    ctx.globalAlpha = particle.opacity;

    switch (particle.type) {
      case 'snow':
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        ctx.fill();
        break;

      case 'rain':
        ctx.strokeStyle = '#8ab4d4';
        ctx.lineWidth = particle.size * 0.5;
        ctx.beginPath();
        ctx.moveTo(particle.x, particle.y);
        ctx.lineTo(particle.x - 2, particle.y + particle.size * 6);
        ctx.stroke();
        break;

      case 'fog':
        const fogGradient = ctx.createRadialGradient(
          particle.x, particle.y, 0,
          particle.x, particle.y, particle.size
        );
        fogGradient.addColorStop(0, hexToRgba(state.fogColor, particle.opacity));
        fogGradient.addColorStop(1, hexToRgba(state.fogColor, 0));
        ctx.fillStyle = fogGradient;
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        ctx.fill();
        break;

      case 'dust':
        ctx.fillStyle = '#c8b89a';
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        ctx.fill();
        break;

      case 'ember':
        ctx.fillStyle = '#ff6622';
        ctx.shadowColor = '#ff4400';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        ctx.fill();
        break;

      case 'leaf':
        ctx.fillStyle = '#8a6a4a';
        ctx.save();
        ctx.translate(particle.x, particle.y);
        ctx.rotate(particle.lifetime * 0.005);
        ctx.beginPath();
        ctx.ellipse(0, 0, particle.size * 2, particle.size, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        break;
    }

    ctx.restore();
  }
}

function renderFogLayer(ctx: CanvasRenderingContext2D, state: SceneState): void {
  if (state.fogDensity <= 0) return;

  ctx.save();
  ctx.fillStyle = hexToRgba(state.fogColor, state.fogDensity * 0.3);
  ctx.fillRect(
    state.viewOffset.x, 
    state.viewOffset.y, 
    ctx.canvas.width, 
    ctx.canvas.height
  );
  ctx.restore();
}

function lightenColor(hex: string, percent: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  const amt = Math.round(2.55 * percent);
  const R = Math.min(255, (num >> 16) + amt);
  const G = Math.min(255, ((num >> 8) & 0x00FF) + amt);
  const B = Math.min(255, (num & 0x0000FF) + amt);
  return `#${(0x1000000 + R * 0x10000 + G * 0x100 + B).toString(16).slice(1)}`;
}

function darkenColor(hex: string, percent: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  const amt = Math.round(2.55 * percent);
  const R = Math.max(0, (num >> 16) - amt);
  const G = Math.max(0, ((num >> 8) & 0x00FF) - amt);
  const B = Math.max(0, (num & 0x0000FF) - amt);
  return `#${(0x1000000 + R * 0x10000 + G * 0x100 + B).toString(16).slice(1)}`;
}

function hexToRgba(hex: string, alpha: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export default SceneRenderer;
