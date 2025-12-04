import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Send, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getChatMessages, sendChatMessage, getAIDMResponse } from "@/lib/api";
import type { ChatMessage } from "@shared/schema";

interface ChatInterfaceProps {
  sessionId: string;
}

export default function ChatInterface({ sessionId }: ChatInterfaceProps) {
  const [input, setInput] = useState("");
  const scrollAnchorRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();

  const { data: messages = [] } = useQuery({
    queryKey: ['chatMessages', sessionId],
    queryFn: () => getChatMessages(sessionId),
    enabled: !!sessionId,
  });

  const sendMessageMutation = useMutation({
    mutationFn: sendChatMessage,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chatMessages', sessionId] });
    },
  });

  const getAIResponseMutation = useMutation({
    mutationFn: ({ message, context }: { message: string; context?: string }) => 
      getAIDMResponse(sessionId, message, context),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chatMessages', sessionId] });
    },
  });

  useEffect(() => {
    if (scrollAnchorRef.current) {
      scrollAnchorRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  useEffect(() => {
    if (messages.length === 0 && sessionId) {
      sendMessageMutation.mutate({
        sessionId,
        sender: "ai",
        text: "Welcome, adventurers. I am the Dungeon Master. The air is cold and damp as you enter the ancient crypts. What do you wish to do?",
      });
    }
  }, [sessionId, messages.length]);

  const handleSend = async () => {
    if (!input.trim()) return;

    const userMessage = input.trim();
    setInput("");

    await sendMessageMutation.mutateAsync({
      sessionId,
      sender: "user",
      text: userMessage,
    });

    getAIResponseMutation.mutate({
      message: userMessage,
      context: "The party is exploring ancient crypts.",
    });
  };

  return (
    <Card className="h-full flex flex-col bg-background/80 border-l border-[#8B4513]/30 backdrop-blur-sm">
      <div className="p-4 border-b border-[#8B4513]/20 bg-primary/5 flex items-center gap-2">
        <Sparkles className="w-4 h-4 text-primary" />
        <h3 className="font-serif font-bold text-foreground">DM AI (GPT-4o-mini)</h3>
      </div>
      
      <ScrollArea className="flex-1 p-4">
        <div className="space-y-4">
          {messages.map((msg: ChatMessage) => (
            <div 
              key={msg.id} 
              className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div 
                className={`
                  max-w-[80%] p-3 rounded-lg text-sm
                  ${msg.sender === 'user' 
                    ? 'bg-primary text-primary-foreground rounded-br-none' 
                    : msg.sender === 'system'
                    ? 'bg-muted text-muted-foreground text-center w-full italic'
                    : 'bg-card text-card-foreground border border-[#8B4513]/20 rounded-bl-none'
                  }
                `}
                data-testid={`message-${msg.sender}`}
              >
                {msg.text}
              </div>
            </div>
          ))}
          {getAIResponseMutation.isPending && (
            <div className="flex justify-start">
              <div className="max-w-[80%] p-3 rounded-lg text-sm bg-card text-card-foreground border border-[#8B4513]/20 rounded-bl-none italic opacity-70">
                The DM is thinking...
              </div>
            </div>
          )}
          <div ref={scrollAnchorRef} />
        </div>
      </ScrollArea>

      <div className="p-4 border-t border-[#8B4513]/20 bg-background/90">
        <div className="flex gap-2">
          <Input 
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="Describe your action..."
            className="bg-background/50 border-[#8B4513]/30"
            data-testid="input-chat-message"
            disabled={getAIResponseMutation.isPending}
          />
          <Button 
            onClick={handleSend} 
            size="icon" 
            className="bg-primary text-primary-foreground hover:bg-primary/90"
            data-testid="button-send-message"
            disabled={getAIResponseMutation.isPending}
          >
            <Send className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </Card>
  );
}
