import { useState, useEffect } from "react";
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from "@/components/ui/resizable";
import { useMutation, useQuery } from "@tanstack/react-query";
import HexGrid from "@/components/HexGrid";
import ChatInterface from "@/components/ChatInterface";
import InitiativeTracker from "@/components/InitiativeTracker";
import mapBg from "@assets/generated_images/a_top-down_fantasy_world_map_on_old_parchment..png";
import { createGameSession, updateGameState, getGameState } from "@/lib/api";
import Compendium from "@/components/Compendium";

interface Token {
  id: string;
  x: number;
  y: number;
  type: 'player' | 'enemy' | 'npc';
  name: string;
  color: string;
  initiative?: number;
}

export default function GameTable() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [tokens, setTokens] = useState<Token[]>([
    { id: "p1", x: 0, y: 0, type: "player", name: "Aragorn", color: "#2563eb", initiative: 18 },
    { id: "p2", x: 1, y: -1, type: "player", name: "Legolas", color: "#16a34a", initiative: 22 },
    { id: "e1", x: 2, y: 2, type: "enemy", name: "Goblin 1", color: "#dc2626", initiative: 12 },
    { id: "e2", x: 3, y: 1, type: "enemy", name: "Goblin 2", color: "#dc2626", initiative: 8 },
  ]);

  const createSessionMutation = useMutation({
    mutationFn: createGameSession,
    onSuccess: (session) => {
      setSessionId(session.id);
      localStorage.setItem('currentSessionId', session.id);
    },
  });

  const updateStateMutation = useMutation({
    mutationFn: updateGameState,
  });

  const { data: gameState } = useQuery({
    queryKey: ['gameState', sessionId],
    queryFn: () => getGameState(sessionId!),
    enabled: !!sessionId,
  });

  useEffect(() => {
    const storedSessionId = localStorage.getItem('currentSessionId');
    if (storedSessionId) {
      setSessionId(storedSessionId);
    } else {
      createSessionMutation.mutate({
        name: "New Adventure",
        dmUserId: null,
        isActive: true,
      });
    }
  }, []);

  useEffect(() => {
    if (gameState?.tokens) {
      setTokens(gameState.tokens as Token[]);
    }
  }, [gameState]);

  const handleMoveToken = (id: string, q: number, r: number) => {
    const newTokens = tokens.map(t => t.id === id ? { ...t, x: q, y: r } : t);
    setTokens(newTokens);
    
    if (sessionId) {
      updateStateMutation.mutate({
        sessionId,
        tokens: newTokens as any,
        round: gameState?.round || 1,
        currentTurn: gameState?.currentTurn || 0,
      });
    }
  };

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-background">
      <InitiativeTracker tokens={tokens} />
      
      <ResizablePanelGroup direction="horizontal" className="flex-1">
        <ResizablePanel defaultSize={75}>
          <div className="h-full w-full relative overflow-hidden bg-[#1a1a1a]">
            <div 
              className="absolute inset-0 z-0 opacity-50"
              style={{
                backgroundImage: `url(${mapBg})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center'
              }}
            />
            
            <div className="absolute inset-0 z-10">
              <HexGrid tokens={tokens} onMoveToken={handleMoveToken} />
            </div>

            <div className="absolute bottom-4 left-4 z-20 flex gap-2">
              <div className="bg-background/80 backdrop-blur p-2 rounded border border-[#8B4513]/30 text-xs text-muted-foreground">
                Click token to select • Click hex to move
              </div>
              <Compendium />
            </div>
          </div>
        </ResizablePanel>
        
        <ResizableHandle withHandle className="bg-[#8B4513]/30" />
        
        <ResizablePanel defaultSize={25} minSize={20} maxSize={40}>
          {sessionId && <ChatInterface sessionId={sessionId} />}
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
}
