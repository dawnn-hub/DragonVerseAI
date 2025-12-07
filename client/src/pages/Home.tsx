import { useState, useEffect } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Scroll, Sword, Users, Crown, Sparkles, Zap, LogIn, LogOut, User, Shield, Swords, X, Info, Hammer } from "lucide-react";
import mapBg from "@assets/generated_images/a_top-down_fantasy_world_map_on_old_parchment..png";
import { useAuth } from "@/hooks/useAuth";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";

type OnlineUser = {
  id: string;
  firstName: string | null;
  email: string;
  lastActiveAt: string | null;
};

async function getOnlineUsers(): Promise<OnlineUser[]> {
  const res = await fetch("/api/users/online");
  if (!res.ok) return [];
  return res.json();
}

async function logoutUser(): Promise<void> {
  const res = await fetch("/api/auth/logout", { method: "POST" });
  if (!res.ok) throw new Error("Logout failed");
}

export default function Home() {
  const { user, isLoading, isAuthenticated } = useAuth();
  const [showNotice, setShowNotice] = useState(true);

  const logoutMutation = useMutation({
    mutationFn: logoutUser,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
    },
  });

  const { data: onlineUsers = [] } = useQuery({
    queryKey: ['online-users'],
    queryFn: getOnlineUsers,
    refetchInterval: 30000,
  });

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 relative overflow-hidden">
      {/* Solo Mode Notice Popup */}
      {showNotice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-card border-2 border-primary/40 rounded-xl p-6 max-w-md mx-4 shadow-2xl relative">
            <button
              onClick={() => setShowNotice(false)}
              className="absolute top-3 right-3 p-1 hover:bg-muted rounded-full transition-colors"
              data-testid="button-close-notice"
            >
              <X className="w-5 h-5 text-muted-foreground" />
            </button>
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0">
                <Info className="w-6 h-6 text-primary" />
              </div>
              <div>
                <h3 className="text-xl font-serif font-bold text-primary mb-2">Welcome, Adventurer!</h3>
                <p className="text-muted-foreground leading-relaxed mb-3">
                  <span className="text-accent font-semibold">Solo Mode</span> is now available with AI-powered adventures and tactical combat!
                </p>
                <p className="text-muted-foreground leading-relaxed">
                  <span className="text-green-500 font-semibold">NEW: Trade Skills</span> - Explore Bunny Berry Hills! Gather materials across 8 unique biomes, learn crafting professions, and trade with Grink the goblin merchant.
                </p>
              </div>
            </div>
            <div className="mt-6 flex justify-end">
              <Button 
                onClick={() => setShowNotice(false)} 
                className="glow-gold-sm"
                data-testid="button-got-it"
              >
                Got it!
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Online Users - Top Left */}
      <div className="absolute top-4 left-4 z-20">
        <div className="flex items-center gap-2 px-3 py-2 bg-card/80 backdrop-blur rounded-lg border border-primary/20">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
            <span className="text-xs text-muted-foreground font-medium">Online</span>
          </div>
          <div className="flex -space-x-2">
            {onlineUsers.slice(0, 5).map((onlineUser) => (
              <div
                key={onlineUser.id}
                className="w-7 h-7 rounded-full bg-primary/20 border-2 border-card flex items-center justify-center"
                title={onlineUser.firstName || onlineUser.email?.split('@')[0] || 'User'}
              >
                <span className="text-[10px] font-bold text-primary">
                  {(onlineUser.firstName || onlineUser.email?.charAt(0) || 'U').charAt(0).toUpperCase()}
                </span>
              </div>
            ))}
            {onlineUsers.length > 5 && (
              <div className="w-7 h-7 rounded-full bg-muted border-2 border-card flex items-center justify-center">
                <span className="text-[10px] font-bold text-muted-foreground">+{onlineUsers.length - 5}</span>
              </div>
            )}
          </div>
          {onlineUsers.length > 0 && (
            <span className="text-xs text-muted-foreground ml-1">{onlineUsers.length}</span>
          )}
        </div>
      </div>

      {/* User Auth Header */}
      <div className="absolute top-4 right-4 z-20">
        {isLoading ? (
          <div className="h-10 w-24 bg-card/50 rounded-lg animate-pulse" />
        ) : isAuthenticated && user ? (
          <div className="flex items-center gap-3">
            <Link href="/characters">
              <Button variant="outline" size="sm" className="gap-2" data-testid="button-characters">
                <Shield className="w-4 h-4" />
                Characters
              </Button>
            </Link>
            <div className="flex items-center gap-2 px-3 py-2 bg-card/80 backdrop-blur rounded-lg border border-primary/20">
              <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                <User className="w-4 h-4 text-primary" />
              </div>
              <span className="text-sm font-medium text-foreground" data-testid="text-username">
                {user.firstName || user.email?.split('@')[0] || 'Adventurer'}
              </span>
            </div>
            <Button 
              variant="outline" 
              size="sm" 
              className="gap-2" 
              onClick={() => logoutMutation.mutate()}
              disabled={logoutMutation.isPending}
              data-testid="button-logout"
            >
              <LogOut className="w-4 h-4" />
              {logoutMutation.isPending ? "..." : "Sign Out"}
            </Button>
          </div>
        ) : (
          <Link href="/auth">
            <Button className="gap-2 glow-gold-sm" data-testid="button-login">
              <LogIn className="w-4 h-4" />
              Sign In
            </Button>
          </Link>
        )}
      </div>

      {/* Animated Background Effects */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary/5 rounded-full blur-3xl animate-pulse" />
        <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-accent/5 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '1s' }} />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-secondary/3 rounded-full blur-3xl" />
      </div>

      {/* Background Map */}
      <div 
        className="absolute inset-0 opacity-15 pointer-events-none z-0"
        style={{
          backgroundImage: `url(${mapBg})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          filter: 'sepia(30%)'
        }}
      />

      <div className="relative z-10 max-w-5xl w-full text-center space-y-16">
        {/* Hero Section */}
        <div className="space-y-6 animate-in fade-in slide-in-from-top-8 duration-1000">
          <div className="flex items-center justify-center gap-3 mb-4">
            <Sparkles className="w-6 h-6 text-primary animate-pulse" />
            <span className="text-sm uppercase tracking-[0.3em] text-primary/80 font-medium">AI-Powered Adventure</span>
            <Sparkles className="w-6 h-6 text-primary animate-pulse" />
          </div>
          
          <h1 className="text-7xl md:text-9xl font-display gradient-text text-glow leading-none">
            Realms & AI
          </h1>
          
          <p className="text-xl md:text-2xl text-muted-foreground font-serif italic max-w-2xl mx-auto leading-relaxed">
            "Where artificial intelligence weaves tales of ancient magic 
            <br className="hidden md:block" />
            and legendary heroes."
          </p>

          <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground/60">
            <Zap className="w-4 h-4 text-accent" />
            <span>Powered by GPT-4</span>
            <span className="text-primary">•</span>
            <span>D&D 5th Edition SRD</span>
            <span className="text-primary">•</span>
            <span>Real-time Multiplayer</span>
          </div>
        </div>

        {/* Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 w-full animate-in fade-in slide-in-from-bottom-8 duration-1000" style={{ animationDelay: '200ms' }}>
          {/* Character Creator - Featured */}
          <Link href="/create-character">
            <div className="group cursor-pointer">
              <Card className="parchment h-72 flex flex-col items-center justify-center p-6 card-hover relative overflow-hidden animate-pulse-glow">
                <div className="absolute -top-1 left-1/2 -translate-x-1/2 px-3 py-1 bg-primary text-primary-foreground text-xs font-bold rounded-b-lg uppercase tracking-wider">
                  Start Here
                </div>
                
                <div className="absolute inset-0 shimmer opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                
                <div className="relative z-10 flex flex-col items-center">
                  <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-primary/30 to-primary/10 flex items-center justify-center mb-5 group-hover:scale-110 transition-transform duration-300 border-2 border-primary/40 glow-gold">
                    <Scroll className="w-10 h-10 text-primary" />
                  </div>
                  <h2 className="text-2xl font-serif font-bold mb-2 text-primary-foreground group-hover:text-primary transition-colors">
                    Create Character
                  </h2>
                  <p className="text-center text-sm text-muted-foreground leading-relaxed">
                    Forge your legend with D&D 5e races and classes.
                  </p>
                </div>
              </Card>
            </div>
          </Link>

          {/* Solo Play - NEW */}
          <Link href="/characters">
            <div className="group cursor-pointer">
              <Card className="parchment h-72 flex flex-col items-center justify-center p-6 card-hover relative overflow-hidden border-2 border-accent/30">
                <div className="absolute -top-1 left-1/2 -translate-x-1/2 px-3 py-1 bg-accent text-accent-foreground text-xs font-bold rounded-b-lg uppercase tracking-wider">
                  New
                </div>
                
                <div className="absolute inset-0 shimmer opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                
                <div className="relative z-10 flex flex-col items-center">
                  <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-accent/30 to-accent/10 flex items-center justify-center mb-5 group-hover:scale-110 transition-transform duration-300 border-2 border-accent/40">
                    <Swords className="w-10 h-10 text-accent" />
                  </div>
                  <h2 className="text-2xl font-serif font-bold mb-2 text-primary-foreground group-hover:text-accent transition-colors">
                    Solo Play
                  </h2>
                  <p className="text-center text-sm text-muted-foreground leading-relaxed">
                    AI-generated campaigns with tactical combat.
                  </p>
                </div>
              </Card>
            </div>
          </Link>

          {/* Trade Skills - Bunny Berry Hills */}
          <Link href="/characters">
            <div className="group cursor-pointer">
              <Card className="parchment h-72 flex flex-col items-center justify-center p-6 card-hover relative overflow-hidden border-2 border-green-500/30">
                <div className="absolute -top-1 left-1/2 -translate-x-1/2 px-3 py-1 bg-green-600 text-white text-xs font-bold rounded-b-lg uppercase tracking-wider">
                  Crafting
                </div>
                
                <div className="absolute inset-0 shimmer opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                
                <div className="relative z-10 flex flex-col items-center">
                  <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-green-500/30 to-green-500/10 flex items-center justify-center mb-5 group-hover:scale-110 transition-transform duration-300 border-2 border-green-500/40">
                    <Hammer className="w-10 h-10 text-green-500" />
                  </div>
                  <h2 className="text-2xl font-serif font-bold mb-2 text-primary-foreground group-hover:text-green-500 transition-colors">
                    Trade Skills
                  </h2>
                  <p className="text-center text-sm text-muted-foreground leading-relaxed">
                    Gather materials and craft items in Bunny Berry Hills.
                  </p>
                </div>
              </Card>
            </div>
          </Link>

          {/* Join Party - Disabled */}
          <div className="group cursor-not-allowed opacity-60">
            <Card className="parchment h-72 flex flex-col items-center justify-center p-6 relative overflow-hidden">
              <div className="absolute -top-1 left-1/2 -translate-x-1/2 px-3 py-1 bg-muted text-muted-foreground text-xs font-bold rounded-b-lg uppercase tracking-wider">
                Coming Soon
              </div>
              
              <div className="relative z-10 flex flex-col items-center">
                <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-muted/30 to-muted/10 flex items-center justify-center mb-5 border border-muted/30">
                  <Users className="w-10 h-10 text-muted-foreground/50" />
                </div>
                <h2 className="text-2xl font-serif font-bold mb-2 text-muted-foreground">
                  Multiplayer
                </h2>
                <p className="text-center text-sm text-muted-foreground/70 leading-relaxed">
                  Host campaigns or join friends on epic quests.
                </p>
                <p className="text-center text-xs text-muted-foreground/50 mt-2 italic">
                  Under Development
                </p>
              </div>
            </Card>
          </div>
        </div>
      </div>
      
      {/* Footer */}
      <div className="absolute bottom-6 flex flex-col items-center gap-2 text-xs text-muted-foreground/40">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1">
            <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
            Systems Online
          </span>
        </div>
        <span>Open5e API • OpenAI Integration • 5th Edition Compatible</span>
      </div>
    </div>
  );
}
