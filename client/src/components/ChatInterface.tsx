import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Send, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";

interface Message {
  id: string;
  sender: "user" | "ai" | "system";
  text: string;
  timestamp: Date;
}

export default function ChatInterface() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "1",
      sender: "ai",
      text: "Welcome, adventurers. I am the Dungeon Master. The air is cold and damp as you enter the ancient crypts. What do you wish to do?",
      timestamp: new Date(),
    }
  ]);
  const [input, setInput] = useState("");
  const scrollAnchorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollAnchorRef.current) {
      scrollAnchorRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  const handleSend = () => {
    if (!input.trim()) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      sender: "user",
      text: input,
      timestamp: new Date(),
    };
    setMessages(prev => [...prev, userMsg]);
    setInput("");

    // Mock AI Response
    setTimeout(() => {
      const aiMsg: Message = {
        id: (Date.now() + 1).toString(),
        sender: "ai",
        text: "The shadows shift as you speak. You hear a low growl emanating from the darkness ahead. Roll for initiative!",
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, aiMsg]);
    }, 1000);
  };

  return (
    <Card className="h-full flex flex-col bg-background/80 border-l border-[#8B4513]/30 backdrop-blur-sm">
      <div className="p-4 border-b border-[#8B4513]/20 bg-primary/5 flex items-center gap-2">
        <Sparkles className="w-4 h-4 text-primary" />
        <h3 className="font-serif font-bold text-foreground">DM AI (Grok)</h3>
      </div>
      
      <ScrollArea className="flex-1 p-4">
        <div className="space-y-4">
          {messages.map(msg => (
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
              >
                {msg.text}
              </div>
            </div>
          ))}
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
          />
          <Button onClick={handleSend} size="icon" className="bg-primary text-primary-foreground hover:bg-primary/90">
            <Send className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </Card>
  );
}
