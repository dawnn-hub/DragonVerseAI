import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Scroll, Sword, Users, Crown } from "lucide-react";
import mapBg from "@assets/generated_images/a_top-down_fantasy_world_map_on_old_parchment..png";

export default function Home() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 relative overflow-hidden">
      {/* Background Map Overlay */}
      <div 
        className="absolute inset-0 opacity-20 pointer-events-none z-0"
        style={{
          backgroundImage: `url(${mapBg})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center'
        }}
      />

      <div className="relative z-10 max-w-4xl w-full text-center space-y-12">
        <div className="space-y-4 animate-in fade-in slide-in-from-top-8 duration-1000">
          <h1 className="text-6xl md:text-8xl font-display text-primary drop-shadow-[0_4px_4px_rgba(0,0,0,0.8)]">
            Realms & AI
          </h1>
          <p className="text-xl md:text-2xl text-muted-foreground font-serif italic max-w-2xl mx-auto">
            "Where artificial intelligence weaves tales of ancient magic."
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full">
          {/* Host Game */}
          <Link href="/game">
            <div className="group cursor-pointer">
              <Card className="parchment h-64 flex flex-col items-center justify-center p-6 transition-all duration-300 transform group-hover:-translate-y-2 group-hover:shadow-[0_0_30px_rgba(212,175,55,0.3)] border-primary/20 group-hover:border-primary">
                <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-4 group-hover:bg-primary/20 transition-colors">
                  <Crown className="w-8 h-8 text-primary" />
                </div>
                <h2 className="text-2xl font-serif font-bold mb-2 text-primary-foreground">Host Campaign</h2>
                <p className="text-center text-sm text-muted-foreground">
                  Lead adventurers as the Dungeon Master, aided by AI.
                </p>
              </Card>
            </div>
          </Link>

          {/* Character Creator */}
          <Link href="/create-character">
            <div className="group cursor-pointer">
              <Card className="parchment h-64 flex flex-col items-center justify-center p-6 transition-all duration-300 transform group-hover:-translate-y-2 group-hover:shadow-[0_0_30px_rgba(212,175,55,0.3)] border-primary/20 group-hover:border-primary">
                <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-4 group-hover:bg-primary/20 transition-colors">
                  <Scroll className="w-8 h-8 text-primary" />
                </div>
                <h2 className="text-2xl font-serif font-bold mb-2 text-primary-foreground">Create Character</h2>
                <p className="text-center text-sm text-muted-foreground">
                  Forge a new legend using standard 5th Edition rules.
                </p>
              </Card>
            </div>
          </Link>

          {/* Join Game */}
          <Link href="/game">
            <div className="group cursor-pointer">
              <Card className="parchment h-64 flex flex-col items-center justify-center p-6 transition-all duration-300 transform group-hover:-translate-y-2 group-hover:shadow-[0_0_30px_rgba(212,175,55,0.3)] border-primary/20 group-hover:border-primary">
                <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-4 group-hover:bg-primary/20 transition-colors">
                  <Users className="w-8 h-8 text-primary" />
                </div>
                <h2 className="text-2xl font-serif font-bold mb-2 text-primary-foreground">Join Party</h2>
                <p className="text-center text-sm text-muted-foreground">
                  Connect to a local lobby and join the adventure.
                </p>
              </Card>
            </div>
          </Link>
        </div>
      </div>
      
      <div className="absolute bottom-4 text-xs text-muted-foreground/50">
        Powered by OpenAI & Grok • 5th Edition SRD Compatible
      </div>
    </div>
  );
}
