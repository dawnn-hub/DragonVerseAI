import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Link, useParams } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import type { Character } from "@shared/schema";
import { 
  ArrowLeft, 
  Scroll,
  Users,
  ShoppingBag,
  Music,
  Sword,
  MapPin,
  Trophy,
  Skull,
  Star,
  Coins,
  MessageSquare,
  X
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

import tavernBg from "@assets/generated_images/cozy_medieval_tavern_interior.png";
import eldricPortrait from "@assets/generated_images/grizzled_ranger_eldric_portrait.png";
import liraelPortrait from "@assets/generated_images/elf_scholar_lirael_portrait.png";
import pipPortrait from "@assets/generated_images/halfling_thief_pip_portrait.png";
import thrainPortrait from "@assets/generated_images/dwarf_miner_thrain_portrait.png";
import gromPortrait from "@assets/generated_images/half-orc_barkeep_grom_portrait.png";
import silasPortrait from "@assets/generated_images/shady_merchant_silas_portrait.png";

import spiderQueenBoss from "@assets/generated_images/echo_spider_queen_boss.png";
import orcWarlordBoss from "@assets/generated_images/ironclad_orc_warlord_boss.png";
import vampireSpawnBoss from "@assets/generated_images/vampire_spawn_boss.png";
import stormElementalBoss from "@assets/generated_images/storm_elemental_boss.png";

interface QuestTemplate {
  id: string;
  name: string;
  description: string;
  patronId: string;
  difficulty: "starter" | "intermediate" | "advanced" | "boss";
  zones: ZoneTemplate[];
  objectives: QuestObjective[];
  rewards: QuestReward;
  bossId?: string;
  bossImage?: string;
  unlockRequirement?: { bossesSlain: number };
}

interface ZoneTemplate {
  name: string;
  theme: "forest" | "cave" | "ruins" | "mountain" | "swamp" | "crypt";
  size: "small" | "medium" | "large";
  encounterDensity: "low" | "medium" | "high";
  portalGateItem?: string;
}

interface QuestObjective {
  id: string;
  type: "kill" | "collect" | "explore" | "escort" | "boss";
  target: string;
  count: number;
  current?: number;
}

interface QuestReward {
  gold: number;
  xp: number;
  items?: string[];
  innBuff?: string;
}

interface NPC {
  id: string;
  name: string;
  title: string;
  portrait: string;
  role: "patron" | "barkeep" | "merchant" | "bard";
  greeting: string;
  questIds?: string[];
  inventory?: MerchantItem[];
}

interface MerchantItem {
  name: string;
  type: string;
  price: number;
  description: string;
  rarity: "common" | "uncommon" | "rare";
}

const QUEST_TEMPLATES: QuestTemplate[] = [
  {
    id: "spider-den",
    name: "The Webbed Hollow",
    description: "Giant spiders have infested the old mine shaft. Clear them out before they spread to the village.",
    patronId: "eldric",
    difficulty: "starter",
    zones: [
      { name: "Forest Path", theme: "forest", size: "small", encounterDensity: "low" },
      { name: "Mine Entrance", theme: "cave", size: "medium", encounterDensity: "medium", portalGateItem: "Spider Silk Bundle" },
      { name: "Spider Nest", theme: "cave", size: "medium", encounterDensity: "high" }
    ],
    objectives: [
      { id: "kill-spiders", type: "kill", target: "Giant Spider", count: 8, current: 0 },
      { id: "collect-silk", type: "collect", target: "Spider Silk Bundle", count: 3, current: 0 },
      { id: "clear-nest", type: "explore", target: "Spider Nest", count: 1, current: 0 }
    ],
    rewards: { gold: 50, xp: 150 }
  },
  {
    id: "lost-tome",
    name: "The Scholar's Pursuit",
    description: "An ancient tome of considerable power was lost in the ruins. Recover it before darker forces do.",
    patronId: "lirael",
    difficulty: "starter",
    zones: [
      { name: "Overgrown Road", theme: "forest", size: "small", encounterDensity: "low" },
      { name: "Crumbling Library", theme: "ruins", size: "medium", encounterDensity: "medium" }
    ],
    objectives: [
      { id: "find-tome", type: "collect", target: "Ancient Tome", count: 1, current: 0 },
      { id: "kill-guardians", type: "kill", target: "Animated Armor", count: 4, current: 0 }
    ],
    rewards: { gold: 40, xp: 120, items: ["Scroll of Identify"] }
  },
  {
    id: "stolen-gems",
    name: "The Glittering Trail",
    description: "A shipment of gems was stolen by goblins. Track them to their hideout and recover what you can.",
    patronId: "pip",
    difficulty: "starter",
    zones: [
      { name: "Rocky Hills", theme: "mountain", size: "small", encounterDensity: "low" },
      { name: "Goblin Warren", theme: "cave", size: "medium", encounterDensity: "high" }
    ],
    objectives: [
      { id: "recover-gems", type: "collect", target: "Stolen Gems", count: 5, current: 0 },
      { id: "kill-goblins", type: "kill", target: "Goblin", count: 10, current: 0 }
    ],
    rewards: { gold: 75, xp: 130 }
  },
  {
    id: "cave-collapse",
    name: "The Hollow Deep",
    description: "Strange tremors have been felt in the old dwarven tunnels. Investigate and stabilize the passages.",
    patronId: "thrain",
    difficulty: "starter",
    zones: [
      { name: "Mountain Pass", theme: "mountain", size: "small", encounterDensity: "low" },
      { name: "Dwarven Tunnels", theme: "cave", size: "large", encounterDensity: "medium" }
    ],
    objectives: [
      { id: "explore-tunnels", type: "explore", target: "Unstable Chamber", count: 3, current: 0 },
      { id: "kill-creatures", type: "kill", target: "Cave Creature", count: 6, current: 0 }
    ],
    rewards: { gold: 60, xp: 140, items: ["Dwarven Mining Pick"] }
  },
  {
    id: "spider-queen",
    name: "The Echo Spider Queen",
    description: "The source of the spider infestation has been found - a massive Echo-corrupted Spider Queen lurks in the deepest cavern.",
    patronId: "eldric",
    difficulty: "boss",
    bossId: "echo-spider-queen",
    bossImage: spiderQueenBoss,
    unlockRequirement: { bossesSlain: 0 },
    zones: [
      { name: "Darkened Tunnels", theme: "cave", size: "medium", encounterDensity: "medium" },
      { name: "Web-Choked Cavern", theme: "cave", size: "medium", encounterDensity: "high", portalGateItem: "Queen's Egg Sac" },
      { name: "The Queen's Lair", theme: "cave", size: "large", encounterDensity: "low" }
    ],
    objectives: [
      { id: "reach-lair", type: "explore", target: "Queen's Lair", count: 1, current: 0 },
      { id: "slay-queen", type: "boss", target: "Echo Spider Queen", count: 1, current: 0 }
    ],
    rewards: { gold: 200, xp: 500, items: ["Spider Queen's Fang", "Cloak of Arachnida"] }
  },
  {
    id: "orc-warlord",
    name: "The Ironclad Tyrant",
    description: "An orc warlord touched by the Echo has united the scattered tribes. End his reign before his army marches.",
    patronId: "thrain",
    difficulty: "boss",
    bossId: "ironclad-warlord",
    bossImage: orcWarlordBoss,
    unlockRequirement: { bossesSlain: 1 },
    zones: [
      { name: "Scorched Foothills", theme: "mountain", size: "medium", encounterDensity: "medium" },
      { name: "War Camp", theme: "ruins", size: "large", encounterDensity: "high", portalGateItem: "Warlord's Banner" },
      { name: "Iron Throne", theme: "ruins", size: "medium", encounterDensity: "low" }
    ],
    objectives: [
      { id: "breach-camp", type: "explore", target: "War Camp", count: 1, current: 0 },
      { id: "slay-warlord", type: "boss", target: "Ironclad Warlord", count: 1, current: 0 }
    ],
    rewards: { gold: 300, xp: 750, items: ["Ironclad Greataxe", "Warlord's Helm"] }
  },
  {
    id: "vampire-spawn",
    name: "The Crimson Hunger",
    description: "A vampire spawn has taken residence in the old crypt, creating more undead each night.",
    patronId: "lirael",
    difficulty: "boss",
    bossId: "vampire-spawn",
    bossImage: vampireSpawnBoss,
    unlockRequirement: { bossesSlain: 2 },
    zones: [
      { name: "Haunted Road", theme: "swamp", size: "small", encounterDensity: "medium" },
      { name: "Forgotten Cemetery", theme: "ruins", size: "medium", encounterDensity: "high", portalGateItem: "Crypt Key" },
      { name: "Vampire's Sanctum", theme: "crypt", size: "medium", encounterDensity: "low" }
    ],
    objectives: [
      { id: "find-sanctum", type: "explore", target: "Vampire's Sanctum", count: 1, current: 0 },
      { id: "slay-vampire", type: "boss", target: "Vampire Spawn", count: 1, current: 0 }
    ],
    rewards: { gold: 350, xp: 900, items: ["Blooddrinker Blade", "Amulet of Night"] }
  },
  {
    id: "storm-elemental",
    name: "The Tempest's Heart",
    description: "A storm elemental myrmidon has claimed the mountain peak. The eternal storm threatens all below.",
    patronId: "pip",
    difficulty: "boss",
    bossId: "storm-myrmidon",
    bossImage: stormElementalBoss,
    unlockRequirement: { bossesSlain: 3 },
    zones: [
      { name: "Thunder Path", theme: "mountain", size: "medium", encounterDensity: "medium" },
      { name: "Lightning Spire", theme: "mountain", size: "medium", encounterDensity: "high", portalGateItem: "Storm Crystal" },
      { name: "Eye of the Storm", theme: "mountain", size: "large", encounterDensity: "low" }
    ],
    objectives: [
      { id: "reach-eye", type: "explore", target: "Eye of the Storm", count: 1, current: 0 },
      { id: "slay-elemental", type: "boss", target: "Storm Myrmidon", count: 1, current: 0 }
    ],
    rewards: { gold: 400, xp: 1100, items: ["Stormcaller Staff", "Boots of Lightning"] }
  }
];

const NPCS: NPC[] = [
  {
    id: "eldric",
    name: "Eldric Thornwood",
    title: "Veteran Ranger",
    portrait: eldricPortrait,
    role: "patron",
    greeting: "The wilds grow darker each day. If you've steel in your spine and wits about you, I've work that needs doing.",
    questIds: ["spider-den", "spider-queen"]
  },
  {
    id: "lirael",
    name: "Lirael Moonwhisper",
    title: "Scholar of the Arcane",
    portrait: liraelPortrait,
    role: "patron",
    greeting: "Ah, a curious soul! The Threshold holds many secrets... and I would see them uncovered before less scrupulous hands claim them.",
    questIds: ["lost-tome", "vampire-spawn"]
  },
  {
    id: "pip",
    name: "Pip Quickfingers",
    title: "Acquisitions Specialist",
    portrait: pipPortrait,
    role: "patron",
    greeting: "*grins* Don't let the size fool you - I know every shadow in this realm. Got a job that needs... discretion?",
    questIds: ["stolen-gems", "storm-elemental"]
  },
  {
    id: "thrain",
    name: "Thrain Irondelve",
    title: "Mining Guildmaster",
    portrait: thrainPortrait,
    role: "patron",
    greeting: "*wipes soot from brow* The deep places call, adventurer. There's ore to be found and creatures to be cleared.",
    questIds: ["cave-collapse", "orc-warlord"]
  },
  {
    id: "grom",
    name: "Grom",
    title: "Barkeep of The Hearth",
    portrait: gromPortrait,
    role: "barkeep",
    greeting: "Welcome to The Hearth's Whisper. Ale's cold, fire's warm, and I don't ask questions. What'll it be?"
  },
  {
    id: "silas",
    name: "Silas Shadowmere",
    title: "Purveyor of Curiosities",
    portrait: silasPortrait,
    role: "merchant",
    greeting: "*glances around* You look like someone who appreciates... special merchandise. Step closer, friend.",
    inventory: [
      { name: "Potion of Healing", type: "consumable", price: 50, description: "Heals 2d4+2 HP", rarity: "common" },
      { name: "Potion of Greater Healing", type: "consumable", price: 150, description: "Heals 4d4+4 HP", rarity: "uncommon" },
      { name: "Antidote", type: "consumable", price: 25, description: "Cures poison condition", rarity: "common" },
      { name: "Oil of Sharpness", type: "consumable", price: 100, description: "+1 to attack rolls for 1 hour", rarity: "uncommon" },
      { name: "Scroll of Protection", type: "consumable", price: 75, description: "Protection from evil and good", rarity: "uncommon" },
      { name: "Bag of Holding", type: "wondrous", price: 500, description: "Holds up to 500 lbs", rarity: "rare" }
    ]
  }
];

interface ThresholdSessionData {
  session: {
    id: string;
    characterId: string;
    bossesSlain: string[];
    activeQuestId: string | null;
    questProgress: Record<string, QuestObjective[]>;
    gold: number;
    innBuffs: string[];
    purchasedItems: string[];
    completedQuests: string[];
  };
  character: Character;
}

async function getThresholdSession(characterId: string): Promise<ThresholdSessionData> {
  const res = await fetch(`/api/threshold/${characterId}`);
  if (!res.ok) throw new Error("Failed to fetch threshold session");
  return res.json();
}

async function acceptQuest(characterId: string, questId: string, objectives: QuestObjective[]): Promise<any> {
  const res = await fetch(`/api/threshold/${characterId}/accept-quest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ questId, objectives }),
  });
  if (!res.ok) throw new Error("Failed to accept quest");
  return res.json();
}

async function purchaseItem(characterId: string, itemName: string, price: number): Promise<any> {
  const res = await fetch(`/api/threshold/${characterId}/purchase`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ itemName, price }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Failed to purchase");
  }
  return res.json();
}

export default function EchoingThreshold() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  
  const [selectedNpc, setSelectedNpc] = useState<NPC | null>(null);
  const [showQuestDialog, setShowQuestDialog] = useState(false);
  const [selectedQuest, setSelectedQuest] = useState<QuestTemplate | null>(null);
  const [showMerchantDialog, setShowMerchantDialog] = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["threshold-session", id],
    queryFn: () => getThresholdSession(id!),
    enabled: !!id,
  });

  const session = data?.session;
  const character = data?.character;

  const acceptQuestMutation = useMutation({
    mutationFn: ({ questId, objectives }: { questId: string; objectives: QuestObjective[] }) => 
      acceptQuest(id!, questId, objectives),
    onSuccess: () => {
      refetch();
      queryClient.invalidateQueries({ queryKey: ["threshold-session", id] });
    },
  });

  const purchaseMutation = useMutation({
    mutationFn: ({ itemName, price }: { itemName: string; price: number }) => 
      purchaseItem(id!, itemName, price),
    onSuccess: () => {
      refetch();
      queryClient.invalidateQueries({ queryKey: ["threshold-session", id] });
    },
  });

  const handleNpcClick = (npc: NPC) => {
    setSelectedNpc(npc);
    if (npc.role === "merchant") {
      setShowMerchantDialog(true);
    }
  };

  const handleAcceptQuest = (quest: QuestTemplate) => {
    const objectives = quest.objectives.map(obj => ({ ...obj, current: 0 }));
    acceptQuestMutation.mutate(
      { questId: quest.id, objectives },
      {
        onSuccess: () => {
          setShowQuestDialog(false);
          setSelectedNpc(null);
          toast({
            title: "Quest Accepted!",
            description: `You have accepted "${quest.name}"`,
          });
        },
        onError: (error) => {
          toast({
            title: "Failed to Accept Quest",
            description: error.message,
            variant: "destructive",
          });
        },
      }
    );
  };

  const handlePurchase = (item: MerchantItem) => {
    if (!session || session.gold < item.price) {
      toast({
        title: "Not Enough Gold",
        description: `You need ${item.price} gold to purchase ${item.name}`,
        variant: "destructive"
      });
      return;
    }
    purchaseMutation.mutate(
      { itemName: item.name, price: item.price },
      {
        onSuccess: () => {
          toast({
            title: "Purchase Complete",
            description: `You bought ${item.name} for ${item.price} gold`,
          });
        },
        onError: (error) => {
          toast({
            title: "Purchase Failed",
            description: error.message,
            variant: "destructive",
          });
        },
      }
    );
  };

  const getAvailableQuests = (npc: NPC): QuestTemplate[] => {
    if (!npc.questIds || !session) return [];
    const bossesSlainCount = (session.bossesSlain || []).length;
    const completedQuests = session.completedQuests || [];
    
    return QUEST_TEMPLATES.filter(quest => {
      if (!npc.questIds?.includes(quest.id)) return false;
      if (quest.unlockRequirement && bossesSlainCount < quest.unlockRequirement.bossesSlain) {
        return false;
      }
      if (session.activeQuestId === quest.id) return false;
      if (completedQuests.includes(quest.id)) return false;
      return true;
    });
  };

  const activeQuest = session?.activeQuestId 
    ? QUEST_TEMPLATES.find(q => q.id === session.activeQuestId)
    : null;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-amber-950 to-stone-950 flex items-center justify-center">
        <div className="text-amber-200 text-xl animate-pulse">Entering The Threshold...</div>
      </div>
    );
  }

  if (!character) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-amber-950 to-stone-950 flex items-center justify-center">
        <div className="text-red-400">Character not found</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen relative overflow-hidden">
      <div 
        className="absolute inset-0 bg-cover bg-center"
        style={{ 
          backgroundImage: `url(${tavernBg})`,
          filter: "brightness(0.7)"
        }}
      />
      
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent" />
      
      <div className="relative z-10 min-h-screen flex flex-col">
        <header className="p-4 flex items-center justify-between border-b border-amber-900/50 bg-black/50 backdrop-blur-sm">
          <div className="flex items-center gap-4">
            <Link href={`/characters/${id}/edit`}>
              <Button variant="ghost" size="sm" className="text-amber-200 hover:text-amber-100">
                <ArrowLeft className="w-4 h-4 mr-2" />
                Character Sheet
              </Button>
            </Link>
            <div className="h-6 w-px bg-amber-700" />
            <h1 className="text-2xl font-bold text-amber-100 tracking-wide" style={{ fontFamily: "Cinzel, serif" }}>
              The Hearth's Whisper
            </h1>
          </div>
          
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2 text-amber-200">
              <Coins className="w-5 h-5 text-yellow-500" />
              <span className="font-bold">{session?.gold ?? 100}</span>
            </div>
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-400" />
              <span className="text-amber-200">
                Bosses Slain: <span className="font-bold text-amber-100">{(session?.bossesSlain || []).length}/4</span>
              </span>
            </div>
            <div className="flex items-center gap-2 px-3 py-1 bg-amber-900/50 rounded-lg">
              <span className="text-amber-200">{character.name}</span>
              <Badge variant="outline" className="border-amber-600 text-amber-300">
                Lvl {character.level} {character.class}
              </Badge>
            </div>
          </div>
        </header>

        {activeQuest && (
          <div className="mx-4 mt-4 p-3 bg-amber-950/80 border border-amber-700 rounded-lg backdrop-blur-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Scroll className="w-5 h-5 text-amber-400" />
                <div>
                  <h3 className="text-amber-100 font-semibold">{activeQuest.name}</h3>
                  <p className="text-amber-300/70 text-sm">{activeQuest.description}</p>
                </div>
              </div>
              <Button 
                className="bg-amber-700 hover:bg-amber-600 text-white"
                data-testid="button-embark"
              >
                <MapPin className="w-4 h-4 mr-2" />
                Embark on Quest
              </Button>
            </div>
            <div className="mt-3 flex flex-wrap gap-3">
              {(session?.questProgress as Record<string, QuestObjective[]>)?.[activeQuest.id]?.map((obj, idx) => (
                <div key={idx} className="flex items-center gap-2 text-sm">
                  <div className={`w-2 h-2 rounded-full ${(obj.current || 0) >= obj.count ? 'bg-green-500' : 'bg-amber-600'}`} />
                  <span className="text-amber-200">
                    {obj.target}: {obj.current || 0}/{obj.count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex-1 flex items-end justify-center pb-8">
          <div className="flex gap-6 items-end">
            {NPCS.map((npc) => (
              <div
                key={npc.id}
                className="group cursor-pointer transform transition-all duration-300 hover:scale-105 hover:-translate-y-2"
                onClick={() => handleNpcClick(npc)}
                data-testid={`npc-${npc.id}`}
              >
                <div className="relative">
                  <div className="absolute -inset-2 bg-amber-500/20 rounded-full blur-xl opacity-0 group-hover:opacity-100 transition-opacity" />
                  <div className="relative w-24 h-24 rounded-full overflow-hidden border-3 border-amber-700 group-hover:border-amber-400 transition-colors shadow-lg shadow-black/50">
                    <img 
                      src={npc.portrait} 
                      alt={npc.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  {npc.role === "patron" && getAvailableQuests(npc).length > 0 && (
                    <div className="absolute -top-1 -right-1 w-6 h-6 bg-amber-500 rounded-full flex items-center justify-center animate-bounce">
                      <Scroll className="w-3 h-3 text-amber-950" />
                    </div>
                  )}
                  {npc.role === "merchant" && (
                    <div className="absolute -top-1 -right-1 w-6 h-6 bg-emerald-500 rounded-full flex items-center justify-center">
                      <ShoppingBag className="w-3 h-3 text-emerald-950" />
                    </div>
                  )}
                </div>
                <div className="mt-2 text-center">
                  <p className="text-amber-100 font-semibold text-sm">{npc.name.split(' ')[0]}</p>
                  <p className="text-amber-400/70 text-xs">{npc.title}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="absolute bottom-4 right-4 flex flex-col gap-2">
          <Button
            variant="outline"
            className="border-amber-700 text-amber-200 hover:bg-amber-900/50"
            data-testid="button-rest"
          >
            <Moon className="w-4 h-4 mr-2" />
            Rest at Inn
          </Button>
        </div>
      </div>

      <Dialog open={selectedNpc !== null && !showMerchantDialog} onOpenChange={(open) => !open && setSelectedNpc(null)}>
        <DialogContent className="bg-gradient-to-b from-amber-950 to-stone-950 border-amber-700 max-w-lg">
          {selectedNpc && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-4">
                  <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-amber-600">
                    <img src={selectedNpc.portrait} alt={selectedNpc.name} className="w-full h-full object-cover" />
                  </div>
                  <div>
                    <DialogTitle className="text-amber-100 text-xl" style={{ fontFamily: "Cinzel, serif" }}>
                      {selectedNpc.name}
                    </DialogTitle>
                    <p className="text-amber-400">{selectedNpc.title}</p>
                  </div>
                </div>
              </DialogHeader>
              
              <div className="mt-4 p-4 bg-amber-900/30 rounded-lg border border-amber-800/50">
                <p className="text-amber-200 italic">"{selectedNpc.greeting}"</p>
              </div>

              {selectedNpc.role === "patron" && (
                <div className="mt-4 space-y-3">
                  <h4 className="text-amber-300 font-semibold flex items-center gap-2">
                    <Scroll className="w-4 h-4" />
                    Available Quests
                  </h4>
                  {getAvailableQuests(selectedNpc).length === 0 ? (
                    <p className="text-amber-400/60 text-sm">No quests available at this time.</p>
                  ) : (
                    getAvailableQuests(selectedNpc).map((quest) => (
                      <Card 
                        key={quest.id}
                        className="bg-amber-900/40 border-amber-700 hover:border-amber-500 cursor-pointer transition-colors"
                        onClick={() => {
                          setSelectedQuest(quest);
                          setShowQuestDialog(true);
                        }}
                        data-testid={`quest-card-${quest.id}`}
                      >
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between">
                            <div>
                              <h5 className="text-amber-100 font-semibold">{quest.name}</h5>
                              <p className="text-amber-300/70 text-sm mt-1">{quest.description}</p>
                            </div>
                            {quest.bossImage && (
                              <div className="w-12 h-12 rounded overflow-hidden border border-amber-600">
                                <img src={quest.bossImage} alt="Boss" className="w-full h-full object-cover" />
                              </div>
                            )}
                          </div>
                          <div className="mt-3 flex items-center gap-4 text-xs">
                            <Badge 
                              variant="outline" 
                              className={`
                                ${quest.difficulty === 'starter' ? 'border-green-600 text-green-400' : ''}
                                ${quest.difficulty === 'intermediate' ? 'border-yellow-600 text-yellow-400' : ''}
                                ${quest.difficulty === 'advanced' ? 'border-orange-600 text-orange-400' : ''}
                                ${quest.difficulty === 'boss' ? 'border-red-600 text-red-400' : ''}
                              `}
                            >
                              {quest.difficulty === 'boss' ? (
                                <><Skull className="w-3 h-3 mr-1" /> Boss Fight</>
                              ) : quest.difficulty}
                            </Badge>
                            <span className="text-amber-400 flex items-center gap-1">
                              <Coins className="w-3 h-3" /> {quest.rewards.gold}
                            </span>
                            <span className="text-purple-400 flex items-center gap-1">
                              <Star className="w-3 h-3" /> {quest.rewards.xp} XP
                            </span>
                          </div>
                        </CardContent>
                      </Card>
                    ))
                  )}
                </div>
              )}

              {selectedNpc.role === "barkeep" && (
                <div className="mt-4 space-y-3">
                  <p className="text-amber-300 text-sm">Grom tends the bar with a watchful eye. You can rest here to recover.</p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button className="bg-amber-800 hover:bg-amber-700 text-amber-100">
                      <MessageSquare className="w-4 h-4 mr-2" />
                      Hear Rumors
                    </Button>
                    <Button className="bg-emerald-800 hover:bg-emerald-700 text-emerald-100">
                      <Moon className="w-4 h-4 mr-2" />
                      Rent a Room (10g)
                    </Button>
                  </div>
                </div>
              )}

              <DialogFooter>
                <Button 
                  variant="outline" 
                  className="border-amber-700 text-amber-300"
                  onClick={() => setSelectedNpc(null)}
                >
                  Farewell
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={showQuestDialog} onOpenChange={setShowQuestDialog}>
        <DialogContent className="bg-gradient-to-b from-amber-950 to-stone-950 border-amber-700 max-w-xl">
          {selectedQuest && (
            <>
              <DialogHeader>
                <DialogTitle className="text-amber-100 text-2xl flex items-center gap-3" style={{ fontFamily: "Cinzel, serif" }}>
                  {selectedQuest.bossImage && (
                    <div className="w-16 h-16 rounded overflow-hidden border-2 border-red-600">
                      <img src={selectedQuest.bossImage} alt="Boss" className="w-full h-full object-cover" />
                    </div>
                  )}
                  {selectedQuest.name}
                </DialogTitle>
                <DialogDescription className="text-amber-300">
                  {selectedQuest.description}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 mt-4">
                <div>
                  <h4 className="text-amber-400 font-semibold mb-2">Journey</h4>
                  <div className="flex items-center gap-2">
                    {selectedQuest.zones.map((zone, idx) => (
                      <div key={idx} className="flex items-center">
                        <div className="px-3 py-1 bg-amber-900/50 rounded border border-amber-700 text-amber-200 text-sm">
                          {zone.name}
                        </div>
                        {idx < selectedQuest.zones.length - 1 && (
                          <div className="w-4 h-px bg-amber-600 mx-1" />
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="text-amber-400 font-semibold mb-2">Objectives</h4>
                  <ul className="space-y-1">
                    {selectedQuest.objectives.map((obj, idx) => (
                      <li key={idx} className="flex items-center gap-2 text-amber-200 text-sm">
                        <div className="w-2 h-2 rounded-full bg-amber-600" />
                        {obj.type === 'kill' && <Sword className="w-4 h-4 text-red-400" />}
                        {obj.type === 'collect' && <Package className="w-4 h-4 text-blue-400" />}
                        {obj.type === 'explore' && <MapPin className="w-4 h-4 text-green-400" />}
                        {obj.type === 'boss' && <Skull className="w-4 h-4 text-purple-400" />}
                        {obj.target} × {obj.count}
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="text-amber-400 font-semibold mb-2">Rewards</h4>
                  <div className="flex items-center gap-4">
                    <span className="text-yellow-400 flex items-center gap-1">
                      <Coins className="w-4 h-4" /> {selectedQuest.rewards.gold} gold
                    </span>
                    <span className="text-purple-400 flex items-center gap-1">
                      <Star className="w-4 h-4" /> {selectedQuest.rewards.xp} XP
                    </span>
                    {selectedQuest.rewards.items?.map((item, idx) => (
                      <Badge key={idx} variant="outline" className="border-amber-600 text-amber-300">
                        {item}
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>

              <DialogFooter className="mt-6">
                <Button 
                  variant="outline" 
                  className="border-amber-700 text-amber-300"
                  onClick={() => setShowQuestDialog(false)}
                >
                  Decline
                </Button>
                <Button 
                  className="bg-amber-600 hover:bg-amber-500 text-white"
                  onClick={() => handleAcceptQuest(selectedQuest)}
                  data-testid="button-accept-quest"
                >
                  <Scroll className="w-4 h-4 mr-2" />
                  Accept Quest
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={showMerchantDialog} onOpenChange={(open) => {
        setShowMerchantDialog(open);
        if (!open) setSelectedNpc(null);
      }}>
        <DialogContent className="bg-gradient-to-b from-amber-950 to-stone-950 border-amber-700 max-w-2xl">
          {selectedNpc?.role === "merchant" && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-emerald-600">
                    <img src={selectedNpc.portrait} alt={selectedNpc.name} className="w-full h-full object-cover" />
                  </div>
                  <div>
                    <DialogTitle className="text-amber-100 text-xl" style={{ fontFamily: "Cinzel, serif" }}>
                      {selectedNpc.name}
                    </DialogTitle>
                    <p className="text-emerald-400">{selectedNpc.title}</p>
                  </div>
                  <div className="ml-auto flex items-center gap-2 px-3 py-1 bg-amber-900/50 rounded">
                    <Coins className="w-4 h-4 text-yellow-500" />
                    <span className="text-amber-200 font-bold">{session?.gold ?? 100}</span>
                  </div>
                </div>
              </DialogHeader>

              <div className="mt-4 p-3 bg-amber-900/30 rounded-lg border border-amber-800/50">
                <p className="text-amber-200 italic text-sm">"{selectedNpc.greeting}"</p>
              </div>

              <ScrollArea className="h-64 mt-4">
                <div className="grid grid-cols-2 gap-3">
                  {selectedNpc.inventory?.map((item, idx) => (
                    <Card 
                      key={idx}
                      className={`bg-amber-900/40 border-amber-700 hover:border-amber-500 cursor-pointer transition-colors ${
                        (session?.gold ?? 100) < item.price ? 'opacity-50' : ''
                      }`}
                      onClick={() => handlePurchase(item)}
                      data-testid={`merchant-item-${idx}`}
                    >
                      <CardContent className="p-3">
                        <div className="flex justify-between items-start">
                          <div>
                            <h5 className={`font-semibold ${
                              item.rarity === 'common' ? 'text-gray-300' :
                              item.rarity === 'uncommon' ? 'text-green-400' :
                              'text-blue-400'
                            }`}>{item.name}</h5>
                            <p className="text-amber-400/70 text-xs mt-1">{item.description}</p>
                          </div>
                          <Badge variant="outline" className="border-yellow-600 text-yellow-400 shrink-0">
                            {item.price}g
                          </Badge>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </ScrollArea>

              <DialogFooter>
                <Button 
                  variant="outline" 
                  className="border-amber-700 text-amber-300"
                  onClick={() => {
                    setShowMerchantDialog(false);
                    setSelectedNpc(null);
                  }}
                >
                  Done Shopping
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

const Moon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
  </svg>
);

const Package = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="m7.5 4.27 9 5.15" />
    <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
    <path d="m3.3 7 8.7 5 8.7-5" />
    <path d="M12 22V12" />
  </svg>
);
