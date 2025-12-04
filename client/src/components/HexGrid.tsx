import React, { useState, useEffect, useRef } from 'react';

interface Token {
  id: string;
  x: number;
  y: number;
  type: 'player' | 'enemy' | 'npc';
  name: string;
  color: string;
  initiative?: number;
}

interface HexGridProps {
  tokens: Token[];
  onMoveToken: (id: string, q: number, r: number) => void;
}

export default function HexGrid({ tokens, onMoveToken }: HexGridProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hoverHex, setHoverHex] = useState<{q: number, r: number} | null>(null);
  const [selectedToken, setSelectedToken] = useState<string | null>(null);

  const HEX_SIZE = 40;
  const HEX_WIDTH = Math.sqrt(3) * HEX_SIZE;
  const HEX_HEIGHT = 2 * HEX_SIZE;
  
  // Convert axial (q, r) to pixel (x, y)
  const hexToPixel = (q: number, r: number) => {
    const x = HEX_SIZE * (Math.sqrt(3) * q + Math.sqrt(3)/2 * r);
    const y = HEX_SIZE * (3./2 * r);
    return { x: x + 400, y: y + 300 }; // Center offset
  };

  // Convert pixel (x, y) to axial (q, r)
  const pixelToHex = (x: number, y: number) => {
    const xOffset = x - 400;
    const yOffset = y - 300;
    const q = (Math.sqrt(3)/3 * xOffset - 1./3 * yOffset) / HEX_SIZE;
    const r = (2./3 * yOffset) / HEX_SIZE;
    return roundHex(q, r);
  };

  const roundHex = (q: number, r: number) => {
    let s = -q - r;
    let rq = Math.round(q);
    let rr = Math.round(r);
    let rs = Math.round(s);

    const q_diff = Math.abs(rq - q);
    const r_diff = Math.abs(rr - r);
    const s_diff = Math.abs(rs - s);

    if (q_diff > r_diff && q_diff > s_diff) {
      rq = -rr - rs;
    } else if (r_diff > s_diff) {
      rr = -rq - rs;
    }
    
    return { q: rq, r: rr };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw Grid
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.2)';
    ctx.lineWidth = 1;

    // Simple render loop for a radius around 0,0
    const radius = 8;
    for (let q = -radius; q <= radius; q++) {
      for (let r = -radius; r <= radius; r++) {
        if (Math.abs(q + r) <= radius) { // Hex constraint
          const { x, y } = hexToPixel(q, r);
          
          // Draw Hex
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const angle = 2 * Math.PI / 6 * (i + 0.5);
            const px = x + HEX_SIZE * Math.cos(angle);
            const py = y + HEX_SIZE * Math.sin(angle);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();

          // Highlight Hover
          if (hoverHex && hoverHex.q === q && hoverHex.r === r) {
             ctx.fillStyle = 'rgba(255, 215, 0, 0.2)';
             ctx.fill();
          }
        }
      }
    }

    // Draw Tokens
    tokens.forEach(token => {
      const { x, y } = hexToPixel(token.x, token.y);
      
      // Draw Token Circle
      ctx.beginPath();
      ctx.arc(x, y, HEX_SIZE * 0.7, 0, 2 * Math.PI);
      ctx.fillStyle = token.color;
      ctx.fill();
      ctx.strokeStyle = selectedToken === token.id ? '#FFF' : '#000';
      ctx.lineWidth = selectedToken === token.id ? 3 : 1;
      ctx.stroke();

      // Draw Name Initial
      ctx.fillStyle = '#FFF';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(token.name.substring(0, 2), x, y);
    });

  }, [tokens, hoverHex, selectedToken]);

  const handleMouseMove = (e: React.MouseEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setHoverHex(pixelToHex(x, y));
  };

  const handleClick = (e: React.MouseEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const hex = pixelToHex(x, y);

    // Check if clicked on a token
    const clickedToken = tokens.find(t => t.x === hex.q && t.y === hex.r);
    
    if (clickedToken) {
      setSelectedToken(clickedToken.id);
    } else if (selectedToken) {
      // Move selected token
      onMoveToken(selectedToken, hex.q, hex.r);
      setSelectedToken(null);
    }
  };

  return (
    <canvas
      ref={canvasRef}
      width={800}
      height={600}
      className="cursor-crosshair w-full h-full"
      onMouseMove={handleMouseMove}
      onClick={handleClick}
    />
  );
}
