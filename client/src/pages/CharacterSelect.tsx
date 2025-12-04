import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { queryClient } from "@/lib/queryClient";
import { getCharacters, deleteCharacter, generateCharacterPortrait } from "@/lib/api";
import type { Character } from "@shared/schema";
import { 
  Plus, 
  Trash2, 
  Play, 
  User, 
  Shield, 
  Sword, 
  Heart,
  Sparkles,
  ArrowLeft,
  Loader2,
  Crown,
  Wand2,
  BookOpen,
  ImagePlus
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const CLASS_ICONS: Record<string, React.ReactNode> = {
  Barbarian: <Sword className="w-5 h-5" />,
  Bard: <Sparkles className="w-5 h-5" />,
  Cleric: <Heart className="w-5 h-5" />,
  Druid: <Sparkles className="w-5 h-5" />,
  Fighter: <Shield className="w-5 h-5" />,
  Monk: <User className="w-5 h-5" />,
  Paladin: <Crown className="w-5 h-5" />,
  Ranger: <Sword className="w-5 h-5" />,
  Rogue: <Sword className="w-5 h-5" />,
  Sorcerer: <Wand2 className="w-5 h-5" />,
  Warlock: <Wand2 className="w-5 h-5" />,
  Wizard: <BookOpen className="w-5 h-5" />,
};

const CLASS_COLORS: Record<string, string> = {
  Barbarian: "from-red-600 to-red-800",
  Bard: "from-pink-500 to-purple-600",
  Cleric: "from-yellow-400 to-amber-600",
  Druid: "from-green-500 to-emerald-700",
  Fighter: "from-orange-500 to-red-600",
  Monk: "from-cyan-400 to-blue-600",
  Paladin: "from-yellow-300 to-amber-500",
  Ranger: "from-green-600 to-teal-700",
  Rogue: "from-gray-600 to-gray-800",
  Sorcerer: "from-red-500 to-purple-600",
  Warlock: "from-purple-600 to-indigo-800",
  Wizard: "from-blue-500 to-indigo-700",
};

function getModifier(score: number): string {
  const mod = Math.floor((score - 10) / 2);
  return mod >= 0 ? `+${mod}` : `${mod}`;
}

function CharacterCard({ 
  character, 
  onDelete, 
  onSelect,
  onGeneratePortrait,
  isDeleting,
  isGeneratingPortrait
}: { 
  character: Character; 
  onDelete: () => void;
  onSelect: () => void;
  onGeneratePortrait: () => void;
  isDeleting: boolean;
  isGeneratingPortrait: boolean;
}) {
  const classColor = CLASS_COLORS[character.class] || "from-gray-500 to-gray-700";
  const classIcon = CLASS_ICONS[character.class] || <User className="w-5 h-5" />;

  return (
    <Card 
      className="parchment group relative overflow-hidden hover:shadow-xl transition-all duration-300 hover:-translate-y-1"
      data-testid={`card-character-${character.id}`}
    >
      <div className={`absolute top-0 left-0 right-0 h-2 bg-gradient-to-r ${classColor}`} />
      
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className={`w-14 h-14 rounded-full bg-gradient-to-br ${classColor} flex items-center justify-center text-white shadow-lg relative group/avatar`}>
              {character.portraitUrl ? (
                <img 
                  src={character.portraitUrl} 
                  alt={character.name}
                  className="w-full h-full rounded-full object-cover"
                />
              ) : (
                <span className="text-xl font-bold font-display">
                  {character.name.charAt(0).toUpperCase()}
                </span>
              )}
              <button
                onClick={(e) => { e.stopPropagation(); onGeneratePortrait(); }}
                disabled={isGeneratingPortrait}
                className="absolute inset-0 rounded-full bg-black/60 flex items-center justify-center opacity-0 group-hover/avatar:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                data-testid={`button-generate-portrait-${character.id}`}
                aria-label={`Generate AI portrait for ${character.name}`}
                title="Generate AI Portrait"
              >
                {isGeneratingPortrait ? (
                  <Loader2 className="w-5 h-5 text-white animate-spin" />
                ) : (
                  <ImagePlus className="w-5 h-5 text-white" />
                )}
              </button>
            </div>
            <div>
              <CardTitle className="text-xl font-display text-foreground">
                {character.name}
              </CardTitle>
              <div className="flex items-center gap-2 mt-1">
                <Badge variant="secondary" className="text-xs">
                  Level {character.level || 1}
                </Badge>
                <span className="text-sm text-muted-foreground">
                  {character.race}{character.subrace ? ` (${character.subrace})` : ''}
                </span>
              </div>
            </div>
          </div>
          <div className={`p-2 rounded-full bg-gradient-to-br ${classColor} text-white shadow`}>
            {classIcon}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="flex items-center gap-2">
          <Badge className={`bg-gradient-to-r ${classColor} text-white border-0`}>
            {character.class}
          </Badge>
          {character.subclass && (
            <Badge variant="outline" className="text-xs">
              {character.subclass}
            </Badge>
          )}
          {character.background && (
            <Badge variant="outline" className="text-xs">
              {character.background}
            </Badge>
          )}
        </div>

        <div className="grid grid-cols-6 gap-1 text-center">
          {[
            { label: 'STR', value: character.str },
            { label: 'DEX', value: character.dex },
            { label: 'CON', value: character.con },
            { label: 'INT', value: character.int },
            { label: 'WIS', value: character.wis },
            { label: 'CHA', value: character.cha },
          ].map(stat => (
            <div key={stat.label} className="bg-card/50 rounded p-1.5 border border-primary/10">
              <div className="text-[10px] text-muted-foreground font-medium">{stat.label}</div>
              <div className="text-sm font-bold text-foreground">{stat.value}</div>
              <div className="text-[10px] text-primary font-medium">{getModifier(stat.value)}</div>
            </div>
          ))}
        </div>

        <div className="flex gap-2 pt-2">
          <Button 
            onClick={onSelect}
            className="flex-1 gap-2"
            data-testid={`button-select-${character.id}`}
          >
            <Play className="w-4 h-4" />
            Play
          </Button>
          <Button 
            variant="destructive" 
            size="icon"
            onClick={onDelete}
            disabled={isDeleting}
            data-testid={`button-delete-${character.id}`}
          >
            {isDeleting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Trash2 className="w-4 h-4" />
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function CharacterSelect() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [generatingPortraitId, setGeneratingPortraitId] = useState<string | null>(null);

  const { data: characters = [], isLoading, error } = useQuery({
    queryKey: ['characters'],
    queryFn: getCharacters,
    enabled: isAuthenticated,
  });

  const deleteMutation = useMutation({
    mutationFn: deleteCharacter,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['characters'] });
      toast({
        title: "Character Deleted",
        description: "Your character has been removed.",
      });
      setDeleteId(null);
    },
    onError: () => {
      toast({
        title: "Delete Failed",
        description: "Could not delete the character. Please try again.",
        variant: "destructive",
      });
    },
  });

  const portraitMutation = useMutation({
    mutationFn: generateCharacterPortrait,
    onSuccess: (data) => {
      queryClient.setQueryData(['characters'], (old: Character[] | undefined) => {
        if (!old) return old;
        return old.map((char) => 
          char.id === data.character.id ? data.character : char
        );
      });
      toast({
        title: "Portrait Generated!",
        description: "Your character's portrait has been created.",
      });
      setGeneratingPortraitId(null);
    },
    onError: () => {
      toast({
        title: "Portrait Failed",
        description: "Could not generate portrait. Please try again.",
        variant: "destructive",
      });
      setGeneratingPortraitId(null);
    },
  });

  const handleDelete = (id: string) => {
    setDeleteId(id);
  };

  const confirmDelete = () => {
    if (deleteId) {
      deleteMutation.mutate(deleteId);
    }
  };

  const handleGeneratePortrait = (id: string) => {
    setGeneratingPortraitId(id);
    portraitMutation.mutate(id);
  };

  const handleSelect = (character: Character) => {
    sessionStorage.setItem('selectedCharacter', JSON.stringify(character));
    setLocation('/game');
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4">
        <Card className="parchment max-w-md w-full text-center p-8">
          <Shield className="w-16 h-16 mx-auto mb-4 text-primary" />
          <h2 className="text-2xl font-display mb-2">Sign In Required</h2>
          <p className="text-muted-foreground mb-6">
            Please sign in to view your characters.
          </p>
          <Link href="/auth">
            <Button className="gap-2">
              <User className="w-4 h-4" />
              Sign In
            </Button>
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-4 md:p-8">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary/5 rounded-full blur-3xl animate-pulse" />
        <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-accent/5 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '1s' }} />
      </div>

      <div className="relative z-10 max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <Link href="/">
              <Button variant="ghost" size="icon" data-testid="button-back">
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>
            <div>
              <h1 className="text-3xl md:text-4xl font-display gradient-text">
                Your Heroes
              </h1>
              <p className="text-muted-foreground mt-1">
                {characters.length} of 5 characters
              </p>
            </div>
          </div>
          
          {characters.length < 5 && (
            <Link href="/create-character">
              <Button className="gap-2 glow-gold-sm" data-testid="button-create-character">
                <Plus className="w-4 h-4" />
                Create Character
              </Button>
            </Link>
          )}
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : error ? (
          <Card className="parchment text-center p-8">
            <p className="text-destructive">Failed to load characters. Please try again.</p>
          </Card>
        ) : characters.length === 0 ? (
          <Card className="parchment text-center p-12">
            <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-primary/10 flex items-center justify-center">
              <Sword className="w-10 h-10 text-primary" />
            </div>
            <h2 className="text-2xl font-display mb-2">No Characters Yet</h2>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">
              Begin your adventure by creating your first hero. Choose a race, class, and abilities to forge your legend.
            </p>
            <Link href="/create-character">
              <Button className="gap-2 glow-gold-sm" data-testid="button-create-first">
                <Plus className="w-4 h-4" />
                Create Your First Character
              </Button>
            </Link>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {characters.map((character) => (
              <CharacterCard
                key={character.id}
                character={character}
                onDelete={() => handleDelete(character.id)}
                onSelect={() => handleSelect(character)}
                onGeneratePortrait={() => handleGeneratePortrait(character.id)}
                isDeleting={deleteMutation.isPending && deleteId === character.id}
                isGeneratingPortrait={portraitMutation.isPending && generatingPortraitId === character.id}
              />
            ))}
            
            {characters.length < 5 && (
              <Link href="/create-character" className="block">
                <Card 
                  className="parchment h-full min-h-[280px] flex flex-col items-center justify-center border-2 border-dashed border-primary/30 hover:border-primary/60 hover:bg-primary/5 transition-all cursor-pointer group"
                  data-testid="card-create-new"
                >
                  <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-4 group-hover:bg-primary/20 transition-colors">
                    <Plus className="w-8 h-8 text-primary" />
                  </div>
                  <p className="text-lg font-display text-muted-foreground group-hover:text-foreground transition-colors">
                    Create New Character
                  </p>
                </Card>
              </Link>
            )}
          </div>
        )}
      </div>

      <AlertDialog open={deleteId !== null} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent className="parchment">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Delete Character?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This character and all their progress will be permanently deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete">Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={confirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="button-confirm-delete"
            >
              {deleteMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                "Delete"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
