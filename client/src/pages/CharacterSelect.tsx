import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { queryClient } from "@/lib/queryClient";
import { getCharacters, deleteCharacter, generateCharacterPortrait } from "@/lib/api";
import type { Character } from "@shared/schema";
import fantasyBackground from "@assets/generated_images/fantasy_tavern_adventurer_guild.png";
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
  ImagePlus,
  Pencil,
  Swords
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
  barbarian: <Sword className="w-5 h-5" />,
  bard: <Sparkles className="w-5 h-5" />,
  cleric: <Heart className="w-5 h-5" />,
  druid: <Sparkles className="w-5 h-5" />,
  fighter: <Shield className="w-5 h-5" />,
  monk: <User className="w-5 h-5" />,
  paladin: <Crown className="w-5 h-5" />,
  ranger: <Sword className="w-5 h-5" />,
  rogue: <Sword className="w-5 h-5" />,
  sorcerer: <Wand2 className="w-5 h-5" />,
  warlock: <Wand2 className="w-5 h-5" />,
  wizard: <BookOpen className="w-5 h-5" />,
};

const CLASS_COLORS: Record<string, string> = {
  barbarian: "from-red-600 to-red-800",
  bard: "from-pink-500 to-purple-600",
  cleric: "from-yellow-400 to-amber-600",
  druid: "from-green-500 to-emerald-700",
  fighter: "from-orange-500 to-red-600",
  monk: "from-cyan-400 to-blue-600",
  paladin: "from-yellow-300 to-amber-500",
  ranger: "from-green-600 to-teal-700",
  rogue: "from-gray-600 to-gray-800",
  sorcerer: "from-red-500 to-purple-600",
  warlock: "from-purple-600 to-indigo-800",
  wizard: "from-blue-500 to-indigo-700",
};

function getModifier(score: number): string {
  const mod = Math.floor((score - 10) / 2);
  return mod >= 0 ? `+${mod}` : `${mod}`;
}

function formatRaceName(race: string, subrace?: string | null): string {
  const formattedRace = race.split('-').map(word => 
    word.charAt(0).toUpperCase() + word.slice(1)
  ).join(' ');
  
  if (subrace) {
    const formattedSubrace = subrace.split('-').map(word => 
      word.charAt(0).toUpperCase() + word.slice(1)
    ).join(' ');
    return `${formattedSubrace}`;
  }
  return formattedRace;
}

function formatClassName(className: string): string {
  return className.charAt(0).toUpperCase() + className.slice(1);
}

function CharacterCard({ 
  character, 
  onDelete, 
  onSelect,
  onSoloPlay,
  onEdit,
  onGeneratePortrait,
  isDeleting,
  isGeneratingPortrait,
  isStartingSolo
}: { 
  character: Character; 
  onDelete: () => void;
  onSelect: () => void;
  onSoloPlay: () => void;
  onEdit: () => void;
  onGeneratePortrait: () => void;
  isDeleting: boolean;
  isGeneratingPortrait: boolean;
  isStartingSolo: boolean;
}) {
  const classKey = character.class.toLowerCase();
  const classColor = CLASS_COLORS[classKey] || "from-gray-500 to-gray-700";
  const classIcon = CLASS_ICONS[classKey] || <User className="w-5 h-5" />;

  const stats = [
    { label: 'STR', value: character.str },
    { label: 'DEX', value: character.dex },
    { label: 'CON', value: character.con },
    { label: 'INT', value: character.int },
    { label: 'WIS', value: character.wis },
    { label: 'CHA', value: character.cha },
  ];

  return (
    <Card 
      className="parchment-light group relative overflow-hidden hover:shadow-2xl transition-all duration-300 border-2 border-amber-200/50"
      data-testid={`card-character-${character.id}`}
    >
      <div className={`absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r ${classColor}`} />
      
      <CardContent className="p-6">
        <div className="flex gap-6">
          {/* Large Portrait Section */}
          <div className="flex-shrink-0">
            <div className={`w-32 h-32 rounded-xl bg-gradient-to-br ${classColor} flex items-center justify-center text-white shadow-lg relative group/avatar overflow-hidden border-4 border-amber-100`}>
              {character.portraitUrl ? (
                <img 
                  src={character.portraitUrl} 
                  alt={character.name}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                    e.currentTarget.nextElementSibling?.classList.remove('hidden');
                  }}
                />
              ) : null}
              <span className={`text-4xl font-bold font-display ${character.portraitUrl ? 'hidden' : ''}`}>
                {character.name.charAt(0).toUpperCase()}
              </span>
              <button
                onClick={(e) => { e.stopPropagation(); onGeneratePortrait(); }}
                disabled={isGeneratingPortrait}
                className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center opacity-0 group-hover/avatar:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                data-testid={`button-generate-portrait-${character.id}`}
                aria-label={`Generate AI portrait for ${character.name}`}
                title="Generate AI Portrait"
              >
                {isGeneratingPortrait ? (
                  <>
                    <Loader2 className="w-8 h-8 text-white animate-spin" />
                    <span className="text-white text-xs mt-2">Generating...</span>
                  </>
                ) : (
                  <>
                    <ImagePlus className="w-8 h-8 text-white" />
                    <span className="text-white text-xs mt-2">Generate Portrait</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Character Info Section */}
          <div className="flex-1 min-w-0">
            {/* Header with name and class icon */}
            <div className="flex items-start justify-between mb-3">
              <div>
                <h3 className="text-2xl font-display text-amber-900 font-bold">
                  {character.name}
                </h3>
                <div className="flex items-center gap-2 mt-1">
                  <Badge 
                    className={`bg-gradient-to-r ${classColor} text-white border-0 shadow-sm`}
                  >
                    {formatClassName(character.class)} {character.level || 1}
                  </Badge>
                  {character.subclass && (
                    <Badge variant="outline" className="text-amber-700 border-amber-300 bg-amber-50">
                      {character.subclass}
                    </Badge>
                  )}
                </div>
              </div>
              <div className={`p-3 rounded-xl bg-gradient-to-br ${classColor} text-white shadow-lg`}>
                {classIcon}
              </div>
            </div>

            {/* Race and Background */}
            <div className="text-sm text-amber-800 mb-4 space-y-1">
              <p>
                <span className="font-semibold">Race:</span>{' '}
                {formatRaceName(character.race, character.subrace)}
                {character.draconicAncestry && ` (${character.draconicAncestry} Ancestry)`}
              </p>
              {character.background && (
                <p>
                  <span className="font-semibold">Background:</span>{' '}
                  {character.background}
                </p>
              )}
            </div>

            {/* Ability Scores */}
            <div className="grid grid-cols-6 gap-2 mb-4">
              {stats.map(stat => (
                <div 
                  key={stat.label} 
                  className="bg-amber-50 rounded-lg p-2 text-center border border-amber-200 shadow-sm"
                >
                  <div className="text-[10px] text-amber-600 font-bold uppercase tracking-wide">{stat.label}</div>
                  <div className="text-lg font-bold text-amber-900">{stat.value}</div>
                  <div className="text-xs text-amber-700 font-semibold">{getModifier(stat.value)}</div>
                </div>
              ))}
            </div>

            {/* Action Buttons */}
            <div className="flex gap-2">
              <Button 
                onClick={onSoloPlay}
                disabled={isStartingSolo}
                className="flex-1 gap-2 bg-gradient-to-r from-purple-500 to-purple-600 hover:from-purple-600 hover:to-purple-700 text-white shadow-md"
                data-testid={`button-solo-${character.id}`}
              >
                {isStartingSolo ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Swords className="w-4 h-4" />
                )}
                Solo Play
              </Button>
              <Button 
                onClick={onSelect}
                className="flex-1 gap-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white shadow-md"
                data-testid={`button-select-${character.id}`}
              >
                <Play className="w-4 h-4" />
                Multiplayer
              </Button>
              <Button 
                variant="outline"
                className="gap-2 border-amber-300 text-amber-700 hover:bg-amber-50"
                onClick={onEdit}
                data-testid={`button-edit-${character.id}`}
              >
                <Pencil className="w-4 h-4" />
              </Button>
              <Button 
                variant="outline" 
                size="icon"
                className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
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
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

async function createSoloSession(characterId: string): Promise<{ session: any; map: any; character: any }> {
  const res = await fetch("/api/solo-sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ characterId }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Failed to create solo session");
  }
  return res.json();
}

export default function CharacterSelect() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [generatingPortraitId, setGeneratingPortraitId] = useState<string | null>(null);
  const [startingSoloId, setStartingSoloId] = useState<string | null>(null);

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

  const soloMutation = useMutation({
    mutationFn: createSoloSession,
    onSuccess: (data) => {
      sessionStorage.setItem('soloSession', JSON.stringify(data));
      setLocation(`/solo/${data.session.id}`);
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Start",
        description: error.message || "Could not create solo session. Please try again.",
        variant: "destructive",
      });
      setStartingSoloId(null);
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

  const handleSoloPlay = (character: Character) => {
    setStartingSoloId(character.id);
    soloMutation.mutate(character.id);
  };

  const handleEdit = (character: Character) => {
    toast({
      title: "Edit Coming Soon",
      description: "Character editing will be available in a future update.",
    });
  };

  if (authLoading) {
    return (
      <div className="min-h-screen parchment-light flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-amber-600" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen parchment-light flex flex-col items-center justify-center p-4">
        <Card className="parchment-light max-w-md w-full text-center p-8 border-2 border-amber-200">
          <Shield className="w-16 h-16 mx-auto mb-4 text-amber-600" />
          <h2 className="text-2xl font-display text-amber-900 mb-2">Sign In Required</h2>
          <p className="text-amber-700 mb-6">
            Please sign in to view your characters.
          </p>
          <Link href="/auth">
            <Button className="gap-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700">
              <User className="w-4 h-4" />
              Sign In
            </Button>
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div 
      className="min-h-screen p-4 md:p-8 relative"
      style={{
        backgroundImage: `url(${fantasyBackground})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed'
      }}
    >
      {/* Dark overlay for better readability */}
      <div className="absolute inset-0 bg-black/40" />
      <div className="max-w-5xl mx-auto relative z-10">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <Link href="/">
              <Button 
                variant="outline" 
                size="icon" 
                className="border-amber-400/50 bg-amber-900/50 text-amber-100 hover:bg-amber-800/70 hover:text-white"
                data-testid="button-back"
              >
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>
            <div>
              <h1 className="text-3xl md:text-4xl font-display text-amber-100 drop-shadow-lg">
                Your Heroes
              </h1>
              <p className="text-amber-200/80 mt-1">
                {characters.length} of 5 characters
              </p>
            </div>
          </div>
          {characters.length < 5 && (
            <Link href="/create-character">
              <Button 
                className="gap-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 shadow-lg" 
                data-testid="button-create-character"
              >
                <Plus className="w-4 h-4" />
                Create Character
              </Button>
            </Link>
          )}
        </div>

        {/* Content */}
        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-amber-300" />
          </div>
        ) : error ? (
          <Card className="parchment-light text-center p-8 border-2 border-amber-200">
            <p className="text-red-600">Failed to load characters. Please try again.</p>
          </Card>
        ) : characters.length === 0 ? (
          <Card className="parchment-light text-center p-12 border-2 border-amber-200">
            <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-amber-100 flex items-center justify-center">
              <Sword className="w-10 h-10 text-amber-600" />
            </div>
            <h2 className="text-2xl font-display text-amber-900 mb-2">No Characters Yet</h2>
            <p className="text-amber-700 mb-6 max-w-md mx-auto">
              Begin your adventure by creating your first hero. Choose a race, class, and abilities to forge your legend.
            </p>
            <Link href="/create-character">
              <Button 
                className="gap-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 shadow-lg" 
                data-testid="button-create-first"
              >
                <Plus className="w-4 h-4" />
                Create Your First Character
              </Button>
            </Link>
          </Card>
        ) : (
          <div className="space-y-6">
            {characters.map((character) => (
              <CharacterCard
                key={character.id}
                character={character}
                onDelete={() => handleDelete(character.id)}
                onSelect={() => handleSelect(character)}
                onSoloPlay={() => handleSoloPlay(character)}
                onEdit={() => handleEdit(character)}
                onGeneratePortrait={() => handleGeneratePortrait(character.id)}
                isDeleting={deleteMutation.isPending && deleteId === character.id}
                isGeneratingPortrait={portraitMutation.isPending && generatingPortraitId === character.id}
                isStartingSolo={soloMutation.isPending && startingSoloId === character.id}
              />
            ))}
            
            {characters.length < 5 && (
              <Link href="/create-character" className="block">
                <Card 
                  className="parchment-light h-32 flex items-center justify-center border-2 border-dashed border-amber-300 hover:border-amber-500 hover:bg-amber-50/50 transition-all cursor-pointer group"
                  data-testid="card-create-new"
                >
                  <div className="flex items-center gap-4 text-amber-600 group-hover:text-amber-700 transition-colors">
                    <div className="w-12 h-12 rounded-full bg-amber-100 flex items-center justify-center group-hover:bg-amber-200 transition-colors">
                      <Plus className="w-6 h-6" />
                    </div>
                    <span className="text-lg font-display">Create New Character</span>
                  </div>
                </Card>
              </Link>
            )}
          </div>
        )}
      </div>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteId !== null} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent className="parchment-light border-2 border-amber-200">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-amber-900">Delete Character?</AlertDialogTitle>
            <AlertDialogDescription className="text-amber-700">
              This action cannot be undone. This character and all their progress will be permanently deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel 
              className="border-amber-300 text-amber-700 hover:bg-amber-50"
              data-testid="button-cancel-delete"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction 
              onClick={confirmDelete}
              className="bg-red-600 text-white hover:bg-red-700"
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
