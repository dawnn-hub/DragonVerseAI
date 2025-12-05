import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { queryClient } from "@/lib/queryClient";
import { getCharacters, deleteCharacter, generateCharacterPortrait } from "@/lib/api";
import type { Character, EquipmentSlots, CharacterFeature } from "@shared/schema";
import { calculateAC, calculateMaxHP, getProficiencyBonus, getAbilityMod } from "@shared/combatStats";
import { getXPProgressPercent, getXPForNextLevel, getXPForCurrentLevel, canLevelUp } from "@shared/progression";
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
  Swords,
  Zap,
  Target,
  Move,
  Star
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

function FeaturesDisplay({ character }: { character: Character }) {
  const features = (character.features as CharacterFeature[]) || [];
  
  const racialTraits = features.filter(f => f.source === 'race');
  const classFeatures = features.filter(f => f.source === 'class');
  const subclassFeatures = features.filter(f => f.source === 'subclass');
  const backgroundFeatures = features.filter(f => f.source === 'background');
  const feats = features.filter(f => f.source === 'feat');
  
  const hasFeatures = racialTraits.length > 0 || classFeatures.length > 0 || 
                      subclassFeatures.length > 0 || backgroundFeatures.length > 0 || feats.length > 0;
  
  if (!hasFeatures) return null;
  
  const getSourceColor = (source: string) => {
    switch (source) {
      case 'race': return 'bg-emerald-100 border-emerald-300 text-emerald-800';
      case 'class': return 'bg-blue-100 border-blue-300 text-blue-800';
      case 'subclass': return 'bg-purple-100 border-purple-300 text-purple-800';
      case 'background': return 'bg-orange-100 border-orange-300 text-orange-800';
      case 'feat': return 'bg-red-100 border-red-300 text-red-800';
      default: return 'bg-gray-100 border-gray-300 text-gray-800';
    }
  };
  
  const getSourceIcon = (source: string) => {
    switch (source) {
      case 'race': return '🧬';
      case 'class': return '⚔️';
      case 'subclass': return '✨';
      case 'background': return '📜';
      case 'feat': return '🎯';
      default: return '📋';
    }
  };
  
  return (
    <div className="mb-3 space-y-2">
      {/* Racial Traits */}
      {racialTraits.length > 0 && (
        <div>
          <div className="text-[10px] font-semibold text-emerald-700 uppercase mb-1 flex items-center gap-1">
            <span>{getSourceIcon('race')}</span> Racial Traits
          </div>
          <div className="flex flex-wrap gap-1">
            {racialTraits.slice(0, 3).map((trait, idx) => (
              <Badge 
                key={idx} 
                variant="outline" 
                className={`text-[10px] py-0 px-1.5 ${getSourceColor('race')}`}
                title={trait.description}
              >
                {trait.name}
              </Badge>
            ))}
            {racialTraits.length > 3 && (
              <Badge variant="outline" className="text-[10px] py-0 px-1.5 bg-emerald-50 border-emerald-200 text-emerald-600">
                +{racialTraits.length - 3} more
              </Badge>
            )}
          </div>
        </div>
      )}
      
      {/* Class Features */}
      {classFeatures.length > 0 && (
        <div>
          <div className="text-[10px] font-semibold text-blue-700 uppercase mb-1 flex items-center gap-1">
            <span>{getSourceIcon('class')}</span> Class Features
          </div>
          <div className="flex flex-wrap gap-1">
            {classFeatures.slice(0, 3).map((feat, idx) => (
              <Badge 
                key={idx} 
                variant="outline" 
                className={`text-[10px] py-0 px-1.5 ${getSourceColor('class')}`}
                title={feat.description}
              >
                {feat.name}
              </Badge>
            ))}
            {classFeatures.length > 3 && (
              <Badge variant="outline" className="text-[10px] py-0 px-1.5 bg-blue-50 border-blue-200 text-blue-600">
                +{classFeatures.length - 3} more
              </Badge>
            )}
          </div>
        </div>
      )}
      
      {/* Subclass Features */}
      {subclassFeatures.length > 0 && (
        <div>
          <div className="text-[10px] font-semibold text-purple-700 uppercase mb-1 flex items-center gap-1">
            <span>{getSourceIcon('subclass')}</span> {character.subclass ? formatClassName(character.subclass.replace(/-/g, ' ')) : 'Subclass'}
          </div>
          <div className="flex flex-wrap gap-1">
            {subclassFeatures.slice(0, 3).map((feat, idx) => (
              <Badge 
                key={idx} 
                variant="outline" 
                className={`text-[10px] py-0 px-1.5 ${getSourceColor('subclass')}`}
                title={feat.description}
              >
                {feat.name}
              </Badge>
            ))}
            {subclassFeatures.length > 3 && (
              <Badge variant="outline" className="text-[10px] py-0 px-1.5 bg-purple-50 border-purple-200 text-purple-600">
                +{subclassFeatures.length - 3} more
              </Badge>
            )}
          </div>
        </div>
      )}
      
      {/* Background Feature */}
      {backgroundFeatures.length > 0 && (
        <div>
          <div className="text-[10px] font-semibold text-orange-700 uppercase mb-1 flex items-center gap-1">
            <span>{getSourceIcon('background')}</span> Background
          </div>
          <div className="flex flex-wrap gap-1">
            {backgroundFeatures.map((feat, idx) => (
              <Badge 
                key={idx} 
                variant="outline" 
                className={`text-[10px] py-0 px-1.5 ${getSourceColor('background')}`}
                title={feat.description}
              >
                {feat.name}
              </Badge>
            ))}
          </div>
        </div>
      )}
      
      {/* Feats */}
      {feats.length > 0 && (
        <div>
          <div className="text-[10px] font-semibold text-red-700 uppercase mb-1 flex items-center gap-1">
            <span>{getSourceIcon('feat')}</span> Feats
          </div>
          <div className="flex flex-wrap gap-1">
            {feats.map((feat, idx) => (
              <Badge 
                key={idx} 
                variant="outline" 
                className={`text-[10px] py-0 px-1.5 ${getSourceColor('feat')}`}
                title={feat.description}
              >
                {feat.name}
              </Badge>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const SKILL_NAMES: Record<string, { name: string; ability: string }> = {
  acrobatics: { name: 'Acrobatics', ability: 'DEX' },
  animalHandling: { name: 'Animal Handling', ability: 'WIS' },
  arcana: { name: 'Arcana', ability: 'INT' },
  athletics: { name: 'Athletics', ability: 'STR' },
  deception: { name: 'Deception', ability: 'CHA' },
  history: { name: 'History', ability: 'INT' },
  insight: { name: 'Insight', ability: 'WIS' },
  intimidation: { name: 'Intimidation', ability: 'CHA' },
  investigation: { name: 'Investigation', ability: 'INT' },
  medicine: { name: 'Medicine', ability: 'WIS' },
  nature: { name: 'Nature', ability: 'INT' },
  perception: { name: 'Perception', ability: 'WIS' },
  performance: { name: 'Performance', ability: 'CHA' },
  persuasion: { name: 'Persuasion', ability: 'CHA' },
  religion: { name: 'Religion', ability: 'INT' },
  sleightOfHand: { name: 'Sleight of Hand', ability: 'DEX' },
  stealth: { name: 'Stealth', ability: 'DEX' },
  survival: { name: 'Survival', ability: 'WIS' },
};

function SkillsDisplay({ character }: { character: Character }) {
  const skills = (character.skills as Record<string, { proficient: boolean; expertise: boolean }>) || {};
  const proficientSkills = Object.entries(skills).filter(([, skill]) => skill?.proficient);
  
  if (proficientSkills.length === 0) return null;
  
  const level = character.level || 1;
  const profBonus = getProficiencyBonus(level);
  
  const getAbilityScore = (ability: string): number => {
    switch (ability) {
      case 'STR': return character.str;
      case 'DEX': return character.dex;
      case 'CON': return character.con;
      case 'INT': return character.int;
      case 'WIS': return character.wis;
      case 'CHA': return character.cha;
      default: return 10;
    }
  };
  
  const getSkillBonus = (skillId: string, hasExpertise: boolean): number => {
    const skillInfo = SKILL_NAMES[skillId];
    if (!skillInfo) return 0;
    const abilityMod = getAbilityMod(getAbilityScore(skillInfo.ability));
    const bonus = abilityMod + profBonus * (hasExpertise ? 2 : 1);
    return bonus;
  };
  
  return (
    <div className="mb-3">
      <div className="text-[10px] font-semibold text-teal-700 uppercase mb-1 flex items-center gap-1">
        <Target className="w-3 h-3" /> Skill Proficiencies
      </div>
      <div className="flex flex-wrap gap-1">
        {proficientSkills.slice(0, 6).map(([skillId, skill]) => {
          const skillInfo = SKILL_NAMES[skillId];
          if (!skillInfo) return null;
          const bonus = getSkillBonus(skillId, skill.expertise);
          return (
            <Badge 
              key={skillId} 
              variant="outline" 
              className={`text-[10px] py-0 px-1.5 ${skill.expertise ? 'bg-teal-200 border-teal-400 text-teal-900' : 'bg-teal-100 border-teal-300 text-teal-800'}`}
              title={`${skillInfo.name} (${skillInfo.ability})${skill.expertise ? ' - Expertise' : ''}`}
            >
              {skillInfo.name} +{bonus}
            </Badge>
          );
        })}
        {proficientSkills.length > 6 && (
          <Badge variant="outline" className="text-[10px] py-0 px-1.5 bg-teal-50 border-teal-200 text-teal-600">
            +{proficientSkills.length - 6} more
          </Badge>
        )}
      </div>
    </div>
  );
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
    { label: 'STR', value: character.str, color: 'text-red-600' },
    { label: 'DEX', value: character.dex, color: 'text-green-600' },
    { label: 'CON', value: character.con, color: 'text-orange-600' },
    { label: 'INT', value: character.int, color: 'text-blue-600' },
    { label: 'WIS', value: character.wis, color: 'text-purple-600' },
    { label: 'CHA', value: character.cha, color: 'text-pink-600' },
  ];

  const level = character.level || 1;
  const xp = character.experience || 0;
  const xpProgress = getXPProgressPercent(xp, level);
  const xpForNext = getXPForNextLevel(level);
  const xpForCurrent = getXPForCurrentLevel(level);
  const canLevel = canLevelUp(xp, level);
  
  const ac = calculateAC(character);
  const maxHp = calculateMaxHP(character);
  const profBonus = getProficiencyBonus(level);
  const initiative = getAbilityMod(character.dex);
  const speed = 30;
  
  const equipment = character.equipment as EquipmentSlots | null;
  const inventory = character.inventory as any[] || [];
  
  const equippedItems: { name: string; slot: string; type: string }[] = [];
  if (equipment?.chest) equippedItems.push({ name: equipment.chest.name, slot: 'Armor', type: 'armor' });
  if (equipment?.mainHand) equippedItems.push({ name: equipment.mainHand.name, slot: 'Main Hand', type: 'weapon' });
  if (equipment?.offHand) equippedItems.push({ name: equipment.offHand.name, slot: 'Off Hand', type: 'offhand' });
  if (equipment?.head) equippedItems.push({ name: equipment.head.name, slot: 'Head', type: 'head' });
  if (equipment?.neck) equippedItems.push({ name: equipment.neck.name, slot: 'Neck', type: 'neck' });
  if (equipment?.back) equippedItems.push({ name: equipment.back.name, slot: 'Back', type: 'back' });
  if (equipment?.hands) equippedItems.push({ name: equipment.hands.name, slot: 'Hands', type: 'hands' });
  if (equipment?.feet) equippedItems.push({ name: equipment.feet.name, slot: 'Feet', type: 'feet' });
  if (equipment?.ranged) equippedItems.push({ name: equipment.ranged.name, slot: 'Ranged', type: 'ranged' });
  
  const equippedFromInventory = inventory.filter((item: any) => item.equipped);
  equippedFromInventory.forEach((item: any) => {
    if (!equippedItems.find(e => e.name === item.name)) {
      equippedItems.push({ name: item.name, slot: item.type || 'Item', type: item.type || 'item' });
    }
  });

  return (
    <Card 
      className="parchment-light group relative overflow-hidden hover:shadow-2xl transition-all duration-300 border-2 border-amber-200/50"
      data-testid={`card-character-${character.id}`}
    >
      <div className={`absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r ${classColor}`} />
      
      <CardContent className="p-5">
        <div className="flex gap-5">
          {/* Portrait Section */}
          <div className="flex-shrink-0">
            <div className={`w-28 h-28 rounded-xl bg-gradient-to-br ${classColor} flex items-center justify-center text-white shadow-lg relative group/avatar overflow-hidden border-4 border-amber-100`}>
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
              <span className={`text-3xl font-bold font-display ${character.portraitUrl ? 'hidden' : ''}`}>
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
                    <Loader2 className="w-6 h-6 text-white animate-spin" />
                    <span className="text-white text-[10px] mt-1">Generating...</span>
                  </>
                ) : (
                  <>
                    <ImagePlus className="w-6 h-6 text-white" />
                    <span className="text-white text-[10px] mt-1">Portrait</span>
                  </>
                )}
              </button>
            </div>
            
            {/* Combat Stats under portrait */}
            <div className="mt-3 grid grid-cols-2 gap-1.5">
              <div className="bg-red-100 rounded-lg p-1.5 text-center border border-red-200">
                <div className="flex items-center justify-center gap-1">
                  <Heart className="w-3 h-3 text-red-600" />
                  <span className="text-xs font-bold text-red-700">{maxHp}</span>
                </div>
                <div className="text-[9px] text-red-600">HP</div>
              </div>
              <div className="bg-blue-100 rounded-lg p-1.5 text-center border border-blue-200">
                <div className="flex items-center justify-center gap-1">
                  <Shield className="w-3 h-3 text-blue-600" />
                  <span className="text-xs font-bold text-blue-700">{ac}</span>
                </div>
                <div className="text-[9px] text-blue-600">AC</div>
              </div>
              <div className="bg-amber-100 rounded-lg p-1.5 text-center border border-amber-200">
                <div className="flex items-center justify-center gap-1">
                  <Target className="w-3 h-3 text-amber-600" />
                  <span className="text-xs font-bold text-amber-700">+{profBonus}</span>
                </div>
                <div className="text-[9px] text-amber-600">Prof</div>
              </div>
              <div className="bg-green-100 rounded-lg p-1.5 text-center border border-green-200">
                <div className="flex items-center justify-center gap-1">
                  <Zap className="w-3 h-3 text-green-600" />
                  <span className="text-xs font-bold text-green-700">{initiative >= 0 ? '+' : ''}{initiative}</span>
                </div>
                <div className="text-[9px] text-green-600">Init</div>
              </div>
            </div>
          </div>

          {/* Character Info Section */}
          <div className="flex-1 min-w-0">
            {/* Header */}
            <div className="flex items-start justify-between mb-2">
              <div>
                <h3 className="text-xl font-display text-amber-900 font-bold leading-tight">
                  {character.name}
                </h3>
                <div className="flex items-center gap-2 mt-1">
                  <Badge 
                    className={`bg-gradient-to-r ${classColor} text-white border-0 shadow-sm text-xs`}
                  >
                    {formatClassName(character.class)} {level}
                  </Badge>
                  <span className="text-xs text-amber-700">
                    {formatRaceName(character.race, character.subrace)}
                  </span>
                </div>
              </div>
              <div className={`p-2 rounded-lg bg-gradient-to-br ${classColor} text-white shadow-md`}>
                {classIcon}
              </div>
            </div>

            {/* XP Bar */}
            <div className="mb-3">
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-1">
                  <Star className="w-3 h-3 text-amber-500" />
                  <span className="text-xs font-semibold text-amber-800">
                    {xp.toLocaleString()} / {xpForNext.toLocaleString()} XP
                  </span>
                </div>
                {canLevel && (
                  <Badge className="bg-green-500 text-white text-[10px] animate-pulse">
                    Level Up Available!
                  </Badge>
                )}
              </div>
              <Progress 
                value={xpProgress} 
                className="h-2 bg-amber-200" 
              />
              <div className="text-[10px] text-amber-600 mt-0.5">
                {level < 20 ? `${Math.round(xpProgress)}% to Level ${level + 1}` : 'Max Level'}
              </div>
            </div>

            {/* Ability Scores - Compact */}
            <div className="grid grid-cols-6 gap-1 mb-3">
              {stats.map(stat => (
                <div 
                  key={stat.label} 
                  className="bg-amber-50/80 rounded p-1 text-center border border-amber-200/50"
                >
                  <div className={`text-[9px] font-bold uppercase ${stat.color}`}>{stat.label}</div>
                  <div className="text-sm font-bold text-amber-900">{stat.value || 10}</div>
                  <div className="text-[10px] text-amber-700 font-medium">{getModifier(stat.value || 10)}</div>
                </div>
              ))}
            </div>

            {/* Equipped Items */}
            {equippedItems.length > 0 && (
              <div className="mb-3">
                <div className="text-[10px] font-semibold text-amber-700 uppercase mb-1">Equipped</div>
                <div className="flex flex-wrap gap-1">
                  {equippedItems.slice(0, 4).map((item, idx) => (
                    <Badge 
                      key={idx} 
                      variant="outline" 
                      className="text-[10px] py-0 px-1.5 bg-amber-50 border-amber-300 text-amber-800"
                    >
                      {item.name}
                    </Badge>
                  ))}
                  {equippedItems.length > 4 && (
                    <Badge variant="outline" className="text-[10px] py-0 px-1.5 bg-gray-50 border-gray-300 text-gray-600">
                      +{equippedItems.length - 4} more
                    </Badge>
                  )}
                </div>
              </div>
            )}

            {/* Features Section - Racial, Class, Subclass */}
            <FeaturesDisplay character={character} />
            
            {/* Skills Section */}
            <SkillsDisplay character={character} />

            {/* Action Buttons */}
            <div className="flex gap-2">
              <Button 
                onClick={onSoloPlay}
                disabled={isStartingSolo}
                size="sm"
                className="flex-1 gap-1.5 bg-gradient-to-r from-purple-500 to-purple-600 hover:from-purple-600 hover:to-purple-700 text-white shadow-md text-xs"
                data-testid={`button-solo-${character.id}`}
              >
                {isStartingSolo ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Swords className="w-3.5 h-3.5" />
                )}
                Solo Play
              </Button>
              <Button 
                onClick={onSelect}
                size="sm"
                className="flex-1 gap-1.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white shadow-md text-xs"
                data-testid={`button-select-${character.id}`}
              >
                <Play className="w-3.5 h-3.5" />
                Multiplayer
              </Button>
              <Button 
                variant="outline"
                size="sm"
                className="gap-1 border-amber-300 text-amber-700 hover:bg-amber-50"
                onClick={onEdit}
                data-testid={`button-edit-${character.id}`}
              >
                <Pencil className="w-3.5 h-3.5" />
              </Button>
              <Button 
                variant="outline" 
                size="sm"
                className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                onClick={onDelete}
                disabled={isDeleting}
                data-testid={`button-delete-${character.id}`}
              >
                {isDeleting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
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
    setLocation(`/characters/${character.id}/edit`);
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
