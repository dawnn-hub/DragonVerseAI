import { useState } from "react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Sword } from "lucide-react";

interface Token {
  id: string;
  name: string;
  initiative?: number;
  color: string;
}

export default function InitiativeTracker({ tokens }: { tokens: Token[] }) {
  const sortedTokens = [...tokens].sort((a, b) => (b.initiative || 0) - (a.initiative || 0));

  return (
    <div className="bg-background/90 border-b border-[#8B4513]/30 p-2 flex items-center gap-4 overflow-x-auto">
      <div className="flex items-center gap-2 px-2 border-r border-[#8B4513]/20 text-primary font-bold font-serif">
        <Sword className="w-4 h-4" />
        <span>Round 1</span>
      </div>
      
      {sortedTokens.map((token, idx) => (
        <div 
          key={token.id}
          className={`
            flex items-center gap-2 p-1 pr-3 rounded-full border transition-all
            ${idx === 0 ? 'border-primary bg-primary/20 scale-105 shadow-[0_0_10px_rgba(212,175,55,0.2)]' : 'border-transparent opacity-70'}
          `}
        >
          <div 
            className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white"
            style={{ backgroundColor: token.color }}
          >
            {token.name.substring(0, 2)}
          </div>
          <div className="flex flex-col">
            <span className="text-xs font-bold leading-none">{token.name}</span>
            <span className="text-[10px] text-muted-foreground leading-none">Init: {token.initiative}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
