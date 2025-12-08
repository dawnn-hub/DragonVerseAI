import React, { useState, useCallback, useMemo, useEffect, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import { getCharacter } from "@/lib/api";
import {
  ArrowLeft,
  Map,
  Hammer,
  ShoppingCart,
  ScrollText,
  Pickaxe,
  Sparkles,
  Package,
  ChevronRight,
  TreePine,
  Droplets,
  Mountain,
  Flower2,
  Leaf,
  Shell,
  Tent,
  Diamond,
  Coins,
  Check,
  X,
  XCircle,
  Loader2,
  Sun,
  Cloud,
  CloudRain,
  Wind,
  CloudFog,
  Moon,
  Clock,
  Zap,
  Compass,
  Search,
  ArrowUpDown,
  Filter,
  RefreshCw,
  Star,
  type LucideIcon
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { BUNNY_BERRY_HILLS, BUNNY_BERRY_REGIONS, type TradeRegionData } from "@shared/tradeZones";
import { CRAFTING_PROFESSIONS, getProfessionBySlug, getRecipesForProfession, CRAFTING_RECIPES, getRankForXp, type CraftingProfessionData, type CraftingRecipe } from "@shared/craftingProfessions";
import { CRAFTING_MATERIALS, getMaterialsForRegion, getMaterialBySlug, type CraftingMaterialData } from "@shared/craftingMaterials";
import grinkPortrait from "@assets/generated_images/gnarly_goblin_vendor_portrait.png";
import bunnyHillsBackground from "@assets/generated_images/bunny_hills_with_blacksmith.png";
import berryMeadowsImg from "@assets/generated_images/berry_meadows_rolling_hills.png";
import bunnyWarrensImg from "@assets/generated_images/bunny_warrens_underground_burrows.png";
import timberThicketsImg from "@assets/generated_images/timber_thickets_magical_forest.png";
import crystalCavesImg from "@assets/generated_images/crystal_caves_glowing_cavern.png";
import potteryPitsImg from "@assets/generated_images/pottery_pits_clay_wetlands.png";
import forgeFoothillsImg from "@assets/generated_images/forge_foothills_volcanic_slopes.png";
import weaversWealdImg from "@assets/generated_images/weavers_weald_enchanted_forest.png";
import tinkersTarnsImg from "@assets/generated_images/tinkers_tarns_lakeside_ruins.png";
import { GRINK_THE_HAGGLER, VENDOR_ITEM_POOL, UNIQUE_VENDOR_ITEMS } from "@shared/tradeVendors";
import { QUEST_TEMPLATES, type QuestTemplateData, type QuestReward } from "@shared/tradeQuests";
import { REGION_ENCOUNTERS, rollEncounter, getBossLair, getAmbientDescription, type EncounterEntry, type BossLair } from "@shared/tradeEncounters";
import { calculateTravelTime, getRegionForQR, getBorderBleedRegions, type TravelResult } from "@shared/tradeTravel";
import { getGameTimeFromReal, formatGameTime, getTimeRemaining, type GameTime, TIME_OF_DAY_ICONS } from "@shared/gameTime";

function getRegionBySlug(slug: string): TradeRegionData | undefined {
  return BUNNY_BERRY_REGIONS.find(r => r.slug === slug);
}

const REGION_ICONS: Record<string, LucideIcon> = {
  "berry-burrows": Tent,
  "berry-meadows": Flower2,
  "bunny-warrens": Shell,
  "timber-thickets": TreePine,
  "crystal-caves": Diamond,
  "pottery-pits": Droplets,
  "forge-foothills": Mountain,
  "weavers-weald": Leaf,
  "tinkers-tarns": Droplets
};


const REGION_COLORS_NEW: Record<string, string> = {
  "berry-burrows": "#8B4513",
  "berry-meadows": "#90EE90",
  "bunny-warrens": "#DEB887",
  "timber-thickets": "#228B22",
  "crystal-caves": "#87CEEB",
  "pottery-pits": "#CD853F",
  "forge-foothills": "#B22222",
  "weavers-weald": "#DDA0DD",
  "tinkers-tarns": "#4682B4"
};

const RARITY_COLORS: Record<string, string> = {
  common: "bg-gray-100 text-gray-700 border-gray-300",
  uncommon: "bg-green-100 text-green-700 border-green-300",
  rare: "bg-blue-100 text-blue-700 border-blue-300",
  legendary: "bg-purple-100 text-purple-700 border-purple-300"
};

const PROFESSION_ICONS: Record<string, string> = {
  "alchemist": "🧪",
  "brewer": "🍺",
  "calligrapher": "✒️",
  "carpenter": "🪚",
  "cartographer": "🗺️",
  "cobbler": "👢",
  "cook": "🍳",
  "glassblower": "🔮",
  "jeweler": "💎",
  "leatherworker": "🐄",
  "mason": "🧱",
  "painter": "🎨",
  "potter": "🏺",
  "smith": "⚒️",
  "tailor": "🧵",
  "tinker": "⚙️",
  "weaver": "🕸️",
  "woodcarver": "🪵",
  "herbalist": "🌿"
};

interface BiomeCardData {
  slug: string;
  name: string;
  description: string;
  levelRange: string;
  image: string;
  primaryMaterials: string[];
  color: string;
  icon: string;
}

const BIOME_CARDS: BiomeCardData[] = [
  {
    slug: "berry-meadows",
    name: "Berry Meadows",
    description: "Rolling hills covered with colorful berry bushes and wildflowers. A peaceful starting area rich in gathering opportunities.",
    levelRange: "1-5",
    image: berryMeadowsImg,
    primaryMaterials: ["berries", "herbs", "dyes", "honey", "fey-berries"],
    color: "#7cb342",
    icon: "🍓"
  },
  {
    slug: "bunny-warrens",
    name: "Bunny Warrens",
    description: "Underground burrows and cozy tunnels where bunnies make their homes. Rich with pelts, bones, and rare mushrooms.",
    levelRange: "1-5",
    image: bunnyWarrensImg,
    primaryMaterials: ["pelts", "bones", "mushrooms", "bunny-horns", "king-pelt"],
    color: "#8d6e63",
    icon: "🐰"
  },
  {
    slug: "timber-thickets",
    name: "Timber Thickets",
    description: "Dense magical forest with towering ancient trees. Prime source of wood, bark, and natural resins.",
    levelRange: "2-6",
    image: timberThicketsImg,
    primaryMaterials: ["logs", "bark", "resins", "vines", "heartwood"],
    color: "#2e7d32",
    icon: "🌲"
  },
  {
    slug: "crystal-caves",
    name: "Crystal Caves",
    description: "Sparkling underground caverns with glowing crystal formations. Rich in ores, gems, and prismatic shards.",
    levelRange: "3-8",
    image: crystalCavesImg,
    primaryMaterials: ["iron-ore", "gems", "crystals", "stone", "prismatic-shards"],
    color: "#5c6bc0",
    icon: "💎"
  },
  {
    slug: "pottery-pits",
    name: "Pottery Pits",
    description: "Clay wetlands with earthy terracotta banks. Perfect for gathering clay, pigments, and volcanic ash.",
    levelRange: "2-6",
    image: potteryPitsImg,
    primaryMaterials: ["clay", "pigments", "reeds", "fossils", "volcanic-ash"],
    color: "#bf360c",
    icon: "🏺"
  },
  {
    slug: "forge-foothills",
    name: "Forge Foothills",
    description: "Volcanic mountain slopes with glowing lava streams. Source of rare metal ores and dragonfire essence.",
    levelRange: "4-9",
    image: forgeFoothillsImg,
    primaryMaterials: ["metal-ore", "coal", "sulfur", "lava-rocks", "dragonfire-ore"],
    color: "#d32f2f",
    icon: "🔥"
  },
  {
    slug: "weavers-weald",
    name: "Weaver's Weald",
    description: "Enchanted forest with glowing vines and bioluminescent plants. A mystical source of magical fibers and silk.",
    levelRange: "3-7",
    image: weaversWealdImg,
    primaryMaterials: ["fibers", "spider-silk", "dye-plants", "enchanted-vines", "sparkdust"],
    color: "#7b1fa2",
    icon: "✨"
  },
  {
    slug: "tinkers-tarns",
    name: "Tinker's Tarns",
    description: "Peaceful lakeside with sunken mechanical relics. A treasure trove for tinkers and glassblowers.",
    levelRange: "3-8",
    image: tinkersTarnsImg,
    primaryMaterials: ["scraps", "glass-sand", "fish-scales", "aquatic-herbs", "sunken-relics"],
    color: "#0288d1",
    icon: "⚙️"
  }
];

interface CharacterProgress {
  professionId?: string;
  profession_id?: string;
  profession_slug?: string; // This is the slug we need for comparison
  rank?: string;
  currentXp?: number;
  current_xp?: number;
  totalCrafted?: number;
  total_crafted?: number;
  professionDetails?: {
    slug: string;
    name: string;
    governingAbility: string;
  };
}

interface CraftingProject {
  id: string;
  professionId: string;
  recipeName?: string;
  recipe_name?: string;
  currentProgress: number;
  progressPercent: number;
  status: string;
  startedAt?: string;
  createdAt?: string;
  started_at?: string;
  created_at?: string;
  craftingDays?: number;
  crafting_days?: number;
  recipe_slug?: string;
  recipeSlug?: string;
}

interface QuestProgress {
  id: string;
  templateId: string;
  status: string;
  objectives: Array<{
    type: string;
    current: number;
    target: number;
    completed: boolean;
  }>;
}

interface MaterialInventory {
  materialId: string;
  quantity: number;
}

interface TimeState {
  current_hour?: number;
  currentHour?: number;
  current_day?: number;
  currentDay?: number;
  weather?: string;
  moon_phase?: string;
  moonPhase?: string;
}

interface HaggleSession {
  id: string;
  item_name?: string;
  itemName?: string;
  base_price?: number;
  basePrice?: number;
  current_price?: number;
  currentPrice?: number;
  price_percent?: number;
  pricePercent?: number;
  is_buying?: boolean;
  isBuying?: boolean;
  current_round?: number;
  currentRound?: number;
  max_rounds?: number;
  maxRounds?: number;
  rounds: any[];
  status: string;
}

interface VendorLoyalty {
  loyalty_points?: number;
  loyaltyPoints?: number;
  tier?: string;
  bonuses?: { priceDiscount?: number; freeAppraisal?: boolean; marginBonus?: number };
}

interface ProfessionAction {
  id: string;
  name: string;
  description: string;
  effect: string;
}

const WEATHER_ICONS: Record<string, LucideIcon> = {
  clear: Sun,
  rainy: CloudRain,
  foggy: CloudFog,
  windy: Wind,
  stormy: Zap
};

const WEATHER_DESCRIPTIONS: Record<string, string> = {
  clear: "Clear skies",
  rainy: "Light rain",
  foggy: "Dense fog",
  windy: "Strong winds",
  stormy: "Thunderstorm"
};

const MOON_ICONS: Record<string, string> = {
  new: "🌑",
  waxing: "🌓",
  full: "🌕",
  waning: "🌗"
};

interface VendorRecipe extends CraftingRecipe {
  isPurchased: boolean;
}

function VendorRecipesTab({ 
  characterId, 
  character,
  professionProgress,
  coins,
  onPurchase 
}: { 
  characterId: string;
  character: any;
  professionProgress: any[];
  coins: { gp: number };
  onPurchase: () => void;
}) {
  const { toast } = useToast();
  const [selectedProfession, setSelectedProfession] = useState<string | null>(null);
  const [selectedRecipe, setSelectedRecipe] = useState<VendorRecipe | null>(null);

  const learnedProfessions = useMemo(() => {
    if (!professionProgress) return [];
    return professionProgress.map((p: any) => ({
      slug: p.profession_slug || p.professionDetails?.slug,
      name: p.professionDetails?.name || p.name,
      purchasedRecipes: (p.purchased_recipes || []) as string[]
    })).filter((p: any) => p.slug);
  }, [professionProgress]);

  const { data: vendorRecipes, isLoading } = useQuery({
    queryKey: [`/api/trade/vendor/recipes/${selectedProfession}`, characterId],
    queryFn: async () => {
      if (!selectedProfession) return [];
      const res = await fetch(`/api/trade/vendor/recipes/${selectedProfession}?characterId=${characterId}`, { credentials: 'include' });
      if (!res.ok) return [];
      return res.json() as Promise<VendorRecipe[]>;
    },
    enabled: !!selectedProfession && !!characterId
  });

  const buyRecipeMutation = useMutation({
    mutationFn: async ({ recipeSlug, professionSlug }: { recipeSlug: string; professionSlug: string }) => {
      const res = await fetch('/api/trade/vendor/buy-recipe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ characterId, recipeSlug, professionSlug })
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to purchase recipe');
      }
      return res.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Recipe Purchased!",
        description: `${data.recipeName} added to your recipes. "${data.grinkQuote}"`
      });
      setSelectedRecipe(null);
      onPurchase();
      queryClient.invalidateQueries({ queryKey: [`/api/trade/vendor/recipes/${selectedProfession}`] });
    },
    onError: (error: Error) => {
      toast({
        title: "Purchase Failed",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  return (
    <div className="space-y-4">
      <div className="text-sm text-amber-700 mb-2">
        Grink sells secret recipes not available through normal leveling. Select a profession to see available recipes.
      </div>
      
      {learnedProfessions.length === 0 ? (
        <div className="text-center py-8 text-amber-600">
          Learn a profession first to unlock recipe purchasing!
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 mb-4">
            {learnedProfessions.map((prof: any) => (
              <Button
                key={prof.slug}
                variant={selectedProfession === prof.slug ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  setSelectedProfession(prof.slug);
                  setSelectedRecipe(null);
                }}
                className={selectedProfession === prof.slug ? "bg-amber-600 hover:bg-amber-700" : ""}
              >
                {PROFESSION_ICONS[prof.slug] || "🔧"} {prof.name}
              </Button>
            ))}
          </div>

          {selectedProfession && (
            <div className="space-y-3">
              {isLoading ? (
                <div className="text-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto text-amber-600" />
                </div>
              ) : vendorRecipes && vendorRecipes.length > 0 ? (
                <ScrollArea className="h-[300px]">
                  <div className="space-y-2 pr-4">
                    {vendorRecipes.map((recipe) => (
                      <Card
                        key={recipe.slug}
                        className={`cursor-pointer transition-all ${
                          recipe.isPurchased 
                            ? 'opacity-60 bg-green-50 border-green-300' 
                            : 'hover:ring-2 hover:ring-amber-500'
                        } ${selectedRecipe?.slug === recipe.slug ? 'ring-2 ring-amber-500 bg-amber-50' : ''}`}
                        onClick={() => !recipe.isPurchased && setSelectedRecipe(recipe)}
                      >
                        <CardContent className="p-3">
                          <div className="flex items-center justify-between">
                            <div>
                              <span className="font-bold text-amber-900">{recipe.name}</span>
                              <Badge className={`ml-2 ${RARITY_COLORS[recipe.rarity]}`}>
                                {recipe.rarity}
                              </Badge>
                              {recipe.isPurchased && (
                                <Badge className="ml-2 bg-green-600 text-white">Owned</Badge>
                              )}
                            </div>
                            <div className="flex items-center gap-1 text-yellow-700">
                              <Coins className="w-4 h-4" />
                              <span className="font-bold">{recipe.vendorPrice} gp</span>
                            </div>
                          </div>
                          <p className="text-xs text-amber-700 mt-1">{recipe.description}</p>
                          <div className="text-xs text-amber-600 mt-1">
                            Creates: {recipe.outputItem.name} ({recipe.craftingDays} days, DC {recipe.baseDC})
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </ScrollArea>
              ) : (
                <div className="text-center py-8 text-amber-600">
                  No vendor recipes available for this profession.
                </div>
              )}

              {selectedRecipe && !selectedRecipe.isPurchased && (
                <div className="p-4 bg-amber-100 rounded-lg border-2 border-amber-300 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-bold text-amber-900">{selectedRecipe.name}</span>
                      <span className="text-amber-700 ml-2">({selectedRecipe.vendorPrice} gp)</span>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedRecipe(null)}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                  <div className="text-sm text-amber-700">
                    <strong>Materials needed:</strong>{' '}
                    {selectedRecipe.materials.map(m => `${m.quantity}x ${m.materialSlug}`).join(', ')}
                  </div>
                  <Button
                    className="w-full bg-green-600 hover:bg-green-700"
                    onClick={() => {
                      if (selectedProfession) {
                        buyRecipeMutation.mutate({ 
                          recipeSlug: selectedRecipe.slug, 
                          professionSlug: selectedProfession 
                        });
                      }
                    }}
                    disabled={buyRecipeMutation.isPending || coins.gp < (selectedRecipe.vendorPrice || 0)}
                  >
                    {buyRecipeMutation.isPending ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Check className="w-4 h-4 mr-2" />
                    )}
                    Purchase Recipe ({selectedRecipe.vendorPrice} gp)
                  </Button>
                  {coins.gp < (selectedRecipe.vendorPrice || 0) && (
                    <div className="text-xs text-red-600 text-center">
                      Not enough gold! You have {coins.gp} gp.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function TradeSkills() {
  const { id: characterId } = useParams<{ id: string }>();
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("map");
  const [selectedProfession, setSelectedProfession] = useState<CraftingProfessionData | null>(null);
  const [selectedRecipe, setSelectedRecipe] = useState<CraftingRecipe | null>(null);
  const [haggleResult, setHaggleResult] = useState<any>(null);
  const [showVendorDialog, setShowVendorDialog] = useState(false);
  const [showRecipeDialog, setShowRecipeDialog] = useState(false);
  const [vendorMode, setVendorMode] = useState<"buy" | "sell" | "recipes">("buy");
  const [showHaggleDialog, setShowHaggleDialog] = useState(false);
  const [activeHaggleSession, setActiveHaggleSession] = useState<HaggleSession | null>(null);
  const [haggleItemForSale, setHaggleItemForSale] = useState<any>(null);
  const [professionActions, setProfessionActions] = useState<ProfessionAction[]>([]);
  const [selectedBuyItem, setSelectedBuyItem] = useState<{ index: number; item: any; haggled?: boolean; hagglePrice?: number } | null>(null);
  const [selectedSellItem, setSelectedSellItem] = useState<{ index: number; item: any; type: 'inventory' | 'material'; haggled?: boolean; hagglePrice?: number } | null>(null);
  const [lastTransactionResult, setLastTransactionResult] = useState<{ success: boolean; message: string; goldChange?: number; rollDetails?: string; grinkQuote?: string; haggleSuccess?: boolean; bonusSources?: string[]; usedLuckyCoin?: boolean } | null>(null);
  const isHaggleTransactionRef = useRef(false);
  const [currentESTTime, setCurrentESTTime] = useState<Date>(new Date());
  const [gameTime, setGameTime] = useState<GameTime>(() => getGameTimeFromReal());
  const [showCraftingSummary, setShowCraftingSummary] = useState(false);
  const [craftingSummaryData, setCraftingSummaryData] = useState<any>(null);
  const [recipeSearchQuery, setRecipeSearchQuery] = useState("");
  const [recipeSortBy, setRecipeSortBy] = useState<"name" | "rarity" | "craftingDays" | "baseGpValue">("name");
  const [recipeSortOrder, setRecipeSortOrder] = useState<"asc" | "desc">("asc");
  const [recipeRarityFilter, setRecipeRarityFilter] = useState<string>("all");
  const [recipeTypeFilter, setRecipeTypeFilter] = useState<string>("all");
  const [showQuestCompleteDialog, setShowQuestCompleteDialog] = useState(false);
  const [completingQuest, setCompletingQuest] = useState<any>(null);
  const [selectedXpDestination, setSelectedXpDestination] = useState<string>("adventure");
  const [isCompletingQuest, setIsCompletingQuest] = useState(false);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentESTTime(now);
      setGameTime(getGameTimeFromReal(now.getTime()));
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const formatESTTime = (date: Date) => {
    return date.toLocaleTimeString('en-US', {
      timeZone: 'America/New_York',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
  };

  const getVendorRefreshTime = () => {
    const now = new Date();
    const estNow = new Date(now.toLocaleString('en-US', { timeZone: 'America/New_York' }));
    const minutesUntilNextHour = 60 - estNow.getMinutes();
    const secondsUntilNextHour = 60 - estNow.getSeconds();
    return `${minutesUntilNextHour - 1}:${secondsUntilNextHour.toString().padStart(2, '0')}`;
  };

  const getBiomeResetTime = () => {
    const now = Date.now();
    const nextHour = (Math.floor(now / (1000 * 60 * 60)) + 1) * (1000 * 60 * 60);
    const msUntilReset = nextHour - now;
    const minutes = Math.floor(msUntilReset / 60000);
    const seconds = Math.floor((msUntilReset % 60000) / 1000);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const [biomeResetTimer, setBiomeResetTimer] = useState(getBiomeResetTime());

  const getQuestResetTime = useCallback((resetAt?: number) => {
    if (!resetAt) return getBiomeResetTime();
    const msUntilReset = resetAt - Date.now();
    if (msUntilReset <= 0) return "0:00";
    const minutes = Math.floor(msUntilReset / 60000);
    const seconds = Math.floor((msUntilReset % 60000) / 1000);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }, []);

  const [questResetTimer, setQuestResetTimer] = useState(getBiomeResetTime());

  useEffect(() => {
    const interval = setInterval(() => {
      setBiomeResetTimer(getBiomeResetTime());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (selectedProfession) {
      fetch(`/api/trade/professions/${selectedProfession.slug}/actions`, { credentials: 'include' })
        .then(res => res.ok ? res.json() : [])
        .then(actions => setProfessionActions(actions))
        .catch(() => setProfessionActions([]));
    } else {
      setProfessionActions([]);
    }
  }, [selectedProfession]);

  const { data: character, isLoading: characterLoading } = useQuery({
    queryKey: [`/api/characters/${characterId}`],
    queryFn: () => getCharacter(characterId!),
    enabled: !!characterId
  });

  const { data: zoneData, isLoading: zoneLoading } = useQuery({
    queryKey: [`/api/trade/zones/bunny-berry-hills`],
    queryFn: async () => {
      const res = await fetch(`/api/trade/zones/bunny-berry-hills`, { credentials: 'include' });
      if (!res.ok) return null;
      return res.json();
    },
    enabled: !!characterId
  });

  const { data: hexMap, isLoading: hexLoading } = useQuery({
    queryKey: [`/api/trade/characters/${characterId}/hexes`],
    queryFn: async () => {
      const res = await fetch(`/api/trade/characters/${characterId}/hexes`, { credentials: 'include' });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!characterId
  });

  const { data: materialInventory, isLoading: materialsLoading } = useQuery({
    queryKey: [`/api/trade/characters/${characterId}/materials`],
    queryFn: async () => {
      const res = await fetch(`/api/trade/characters/${characterId}/materials`, { credentials: 'include' });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!characterId
  });

  const { data: professionProgress, isLoading: professionsLoading } = useQuery({
    queryKey: [`/api/trade/characters/${characterId}/professions`],
    queryFn: async () => {
      const res = await fetch(`/api/trade/characters/${characterId}/professions`, { credentials: 'include' });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!characterId
  });

  const { data: activeProjects, isLoading: projectsLoading } = useQuery({
    queryKey: [`/api/trade/characters/${characterId}/projects`],
    queryFn: async () => {
      const res = await fetch(`/api/trade/characters/${characterId}/projects`, { credentials: 'include' });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!characterId
  });

  const { data: vendorData, isLoading: vendorLoading } = useQuery({
    queryKey: [`/api/trade/vendor`],
    queryFn: async () => {
      const res = await fetch(`/api/trade/vendor`, { credentials: 'include' });
      if (!res.ok) return { vendor: null, inventory: [], greeting: '' };
      return res.json();
    },
    enabled: !!characterId
  });

  const { data: activeQuests, isLoading: questsLoading } = useQuery({
    queryKey: [`/api/trade/characters/${characterId}/quests`],
    queryFn: async () => {
      const res = await fetch(`/api/trade/characters/${characterId}/quests`, { credentials: 'include' });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!characterId,
    staleTime: 0
  });

  const { data: questBoard, isLoading: questBoardLoading } = useQuery({
    queryKey: [`/api/trade/characters/${characterId}/quest-board`],
    queryFn: async () => {
      const res = await fetch(`/api/trade/characters/${characterId}/quest-board`, { credentials: 'include' });
      if (!res.ok) return { quests: [], hourEpoch: 0, resetAt: 0 };
      return res.json();
    },
    enabled: !!characterId
  });

  useEffect(() => {
    if (!questBoard?.resetAt) return;
    const interval = setInterval(() => {
      setQuestResetTimer(getQuestResetTime(questBoard.resetAt));
    }, 1000);
    return () => clearInterval(interval);
  }, [questBoard?.resetAt, getQuestResetTime]);

  const { data: timeState } = useQuery({
    queryKey: [`/api/trade/characters/${characterId}/time-state`],
    queryFn: async () => {
      const res = await fetch(`/api/trade/characters/${characterId}/time-state`, { credentials: 'include' });
      if (!res.ok) return { current_hour: 8, current_day: 1, weather: 'clear', moon_phase: 'new' };
      return res.json();
    },
    enabled: !!characterId
  });

  const { data: vendorLoyalty } = useQuery({
    queryKey: [`/api/trade/characters/${characterId}/vendor-loyalty/grink`],
    queryFn: async () => {
      const res = await fetch(`/api/trade/characters/${characterId}/vendor-loyalty/grink`, { credentials: 'include' });
      if (!res.ok) return { loyalty_points: 0, tier: 'stranger', bonuses: {} };
      return res.json();
    },
    enabled: !!characterId
  });

  const isAnyLoading = zoneLoading || hexLoading || materialsLoading || professionsLoading || projectsLoading || vendorLoading || questsLoading;

  const buyMutation = useMutation({
    mutationFn: async ({ itemIndex, finalPrice }: { itemIndex: number; finalPrice: number }) => {
      const res = await fetch(`/api/trade/vendor/buy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ characterId, itemIndex, finalPrice })
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Failed to buy item');
      }
      return res.json();
    },
    onSuccess: (data) => {
      setHaggleResult(data);
      setSelectedBuyItem(null);
      const itemName = data.itemName || 'Item';
      const price = data.finalPrice || data.price || 0;
      if (!isHaggleTransactionRef.current) {
        setLastTransactionResult({
          success: true,
          message: `Purchased ${itemName} for ${price} gp`,
          goldChange: -price
        });
      }
      isHaggleTransactionRef.current = false;
      toast({
        title: "Purchase Complete!",
        description: `${itemName} added to your inventory`
      });
      queryClient.invalidateQueries({ queryKey: [`/api/trade/vendor`] });
      queryClient.invalidateQueries({ queryKey: [`/api/characters/${characterId}`] });
    },
    onError: (error: Error) => {
      isHaggleTransactionRef.current = false;
      setLastTransactionResult({
        success: false,
        message: error.message || 'Purchase failed - not enough gold?'
      });
      toast({
        title: "Purchase Failed",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  const sellMutation = useMutation({
    mutationFn: async ({ materialSlug, quantity, overridePrice }: { materialSlug: string; quantity: number; overridePrice?: number }) => {
      const res = await fetch(`/api/trade/vendor/sell`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ characterId, materialSlug, quantity, overridePrice })
      });
      return res.json();
    },
    onSuccess: (data) => {
      setHaggleResult(data);
      setSelectedSellItem(null);
      const materialName = data.material?.name || data.materialName || 'Material';
      const goldReceived = data.finalPrice || data.goldReceived || 0;
      if (!isHaggleTransactionRef.current) {
        setLastTransactionResult({
          success: true,
          message: `Sold ${materialName} for ${goldReceived} gp`,
          goldChange: goldReceived
        });
      }
      isHaggleTransactionRef.current = false;
      queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/materials`] });
      queryClient.invalidateQueries({ queryKey: [`/api/characters/${characterId}`] });
    },
    onError: (error: Error) => {
      isHaggleTransactionRef.current = false;
      setLastTransactionResult({
        success: false,
        message: error.message || 'Sale failed'
      });
    }
  });

  const sellInventoryItemMutation = useMutation({
    mutationFn: async ({ itemIndex }: { itemIndex: number }) => {
      const res = await fetch(`/api/trade/vendor/sell-item`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ characterId, itemIndex })
      });
      return res.json();
    },
    onSuccess: (data) => {
      setSelectedSellItem(null);
      const goldReceived = data.goldReceived || 0;
      if (!isHaggleTransactionRef.current) {
        setLastTransactionResult({
          success: true,
          message: `Sold ${data.itemName} for ${goldReceived} gp`,
          goldChange: goldReceived
        });
      }
      isHaggleTransactionRef.current = false;
      toast({
        title: "Item Sold!",
        description: `Sold ${data.itemName} for ${goldReceived} gp`
      });
      queryClient.invalidateQueries({ queryKey: [`/api/characters/${characterId}`] });
    },
    onError: (error: Error) => {
      isHaggleTransactionRef.current = false;
      setLastTransactionResult({
        success: false,
        message: error.message || 'Sale failed'
      });
      toast({
        title: "Sale Failed",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  const getCharacterChaModifier = () => {
    const cha = character?.cha || 10;
    return Math.floor((cha - 10) / 2);
  };

  const getHaggleBonusDetails = () => {
    const chaModifier = getCharacterChaModifier();
    const proficiencyBonus = character?.level ? Math.ceil((character.level + 4) / 4) + 1 : 2;
    const skills = character?.skills as Record<string, { proficient?: boolean; expertise?: boolean }> || {};
    const hasPersuasion = skills.persuasion?.proficient;
    const hasExpertise = skills.persuasion?.expertise;
    
    const inventory = (character?.inventory || []) as any[];
    
    const hasLuckyCoin = inventory.some((item: any) => {
      const itemName = item.name?.toLowerCase() || '';
      return itemName.includes("grink's lucky coin") || 
             itemName.includes("lucky coin") ||
             itemName.includes("grink") && itemName.includes("coin");
    });
    
    let itemBonus = 0;
    const itemBonusSources: string[] = [];
    
    inventory.forEach((item: any) => {
      if (!item.equipped && !item.attuned) return;
      
      if (item.modifiers?.skillBonuses?.persuasion) {
        itemBonus += item.modifiers.skillBonuses.persuasion;
        itemBonusSources.push(`${item.name} (+${item.modifiers.skillBonuses.persuasion})`);
      }
      
      if (item.name?.toLowerCase().includes('diplomat') || 
          item.name?.toLowerCase().includes('charm') ||
          item.description?.toLowerCase().includes('persuasion')) {
        const bonusMatch = item.description?.match(/\+(\d+) (?:bonus )?to (?:persuasion|charisma)/i);
        if (bonusMatch) {
          const bonus = parseInt(bonusMatch[1]);
          itemBonus += bonus;
          itemBonusSources.push(`${item.name} (+${bonus})`);
        }
      }
    });
    
    let bonus = chaModifier;
    const sources: string[] = [`CHA ${chaModifier >= 0 ? '+' : ''}${chaModifier}`];
    
    if (hasPersuasion) {
      bonus += proficiencyBonus;
      sources.push(`Persuasion +${proficiencyBonus}`);
    }
    if (hasExpertise) {
      bonus += proficiencyBonus;
      sources.push(`Expertise +${proficiencyBonus}`);
    }
    if (itemBonus > 0) {
      bonus += itemBonus;
      sources.push(...itemBonusSources);
    }
    
    return { 
      bonus, 
      sources, 
      hasLuckyCoin,
      chaModifier,
      hasPersuasion,
      hasExpertise
    };
  };

  const getHaggleBonus = () => {
    return getHaggleBonusDetails().bonus;
  };

  const checkAlreadyOwnsUniqueItem = (itemName: string): boolean => {
    if (!UNIQUE_VENDOR_ITEMS.includes(itemName)) return false;
    const inventory = (character?.inventory || []) as Array<{ name?: string }>;
    const checkName = itemName.toLowerCase();
    return inventory.some((item) => {
      const ownedName = item.name?.toLowerCase() || '';
      if (checkName === "grink's lucky coin") {
        return ownedName.includes("lucky coin") || ownedName.includes("grink");
      }
      if (checkName === "berry compass") {
        return ownedName.includes("berry compass") || ownedName.includes("compass");
      }
      return ownedName === checkName;
    });
  };

  const performHaggle = (basePrice: number, isBuying: boolean) => {
    const haggleDetails = getHaggleBonusDetails();
    const playerRoll = Math.floor(Math.random() * 20) + 1;
    const haggleBonus = haggleDetails.bonus;
    let playerTotal = playerRoll + haggleBonus;
    
    const grinkRoll1 = Math.floor(Math.random() * 20) + 1;
    const grinkRoll2 = Math.floor(Math.random() * 20) + 1;
    const grinkRoll = Math.max(grinkRoll1, grinkRoll2);
    const grinkMod = 6;
    const grinkTotal = grinkRoll + grinkMod;
    
    let usedLuckyCoin = false;
    let rerollDetails = '';
    const originalPlayerTotal = playerTotal;
    
    let displayedPlayerRoll = playerRoll;
    if (haggleDetails.hasLuckyCoin) {
      if (playerTotal < grinkTotal) {
        const reroll = Math.floor(Math.random() * 20) + 1;
        const rerollTotal = reroll + haggleBonus;
        usedLuckyCoin = true;
        
        if (rerollTotal > originalPlayerTotal) {
          rerollDetails = ` | 🪙 Lucky Coin Reroll: ${reroll} + ${haggleBonus} = ${rerollTotal} (kept!)`;
          playerTotal = rerollTotal;
          displayedPlayerRoll = reroll;
        } else {
          rerollDetails = ` | 🪙 Lucky Coin Reroll: ${reroll} + ${haggleBonus} = ${rerollTotal} (kept original)`;
        }
      } else {
        rerollDetails = ` | 🪙 Lucky Coin: Not needed (you're winning!)`;
      }
    }
    
    const margin = playerTotal - grinkTotal;
    
    let priceAdjustment = 0;
    let success = false;
    let resultMessage = '';
    
    if (margin >= 10) {
      priceAdjustment = isBuying ? -25 : 25;
      success = true;
      resultMessage = "Critical Success! Grink is impressed!";
    } else if (margin >= 5) {
      priceAdjustment = isBuying ? -15 : 15;
      success = true;
      resultMessage = "Success! You drive a hard bargain!";
    } else if (margin >= 1) {
      priceAdjustment = isBuying ? -10 : 10;
      success = true;
      resultMessage = "Success! A fair deal for both.";
    } else if (margin >= -4) {
      priceAdjustment = 0;
      resultMessage = "Stalemate. No change in price.";
    } else if (margin >= -9) {
      priceAdjustment = isBuying ? 10 : -10;
      resultMessage = "Failure! Grink drives UP the price!";
    } else {
      priceAdjustment = isBuying ? 15 : -15;
      resultMessage = "Critical Failure! You insulted Grink!";
    }
    
    const adjustedPrice = Math.max(1, Math.round(basePrice * (100 + priceAdjustment) / 100));
    
    return {
      playerRoll,
      haggleBonus,
      playerTotal,
      grinkRoll,
      grinkTotal,
      margin,
      priceAdjustment,
      adjustedPrice,
      success,
      resultMessage,
      rollDetails: `You rolled ${displayedPlayerRoll} + ${haggleBonus} = ${playerTotal} vs Grink's ${grinkRoll} + ${grinkMod} = ${grinkTotal}${rerollDetails}`,
      bonusSources: haggleDetails.sources,
      usedLuckyCoin
    };
  };

  const learnProfessionMutation = useMutation({
    mutationFn: async (professionSlug: string) => {
      console.log("[learnProfession] Calling API with slug:", professionSlug);
      const res = await fetch(`/api/trade/characters/${characterId}/professions/${professionSlug}/learn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include'
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Failed to learn profession');
      }
      return res.json();
    },
    onSuccess: (data) => {
      console.log("[learnProfession] Success:", data);
      toast({
        title: "Profession Learned!",
        description: data.message
      });
      queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/professions`] });
      setSelectedProfession(null);
    },
    onError: (error: Error) => {
      console.error("[learnProfession] Error:", error);
      toast({
        title: "Failed to Learn Profession",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  const craftRollMutation = useMutation({
    mutationFn: async (projectId: string) => {
      const res = await fetch(`/api/trade/characters/${characterId}/projects/${projectId}/roll`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include'
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to complete crafting");
      }
      return data;
    },
    onSuccess: (data) => {
      if (data.completed && data.summary) {
        setCraftingSummaryData(data.summary);
        setShowCraftingSummary(true);
      } else {
        toast({
          title: data.isOverallSuccess ? "Crafting Complete!" : "Crafting Failed",
          description: data.narrativeText
        });
      }
      queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/projects`] });
      queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/materials`] });
      if (data.completed) {
        queryClient.invalidateQueries({ queryKey: [`/api/characters/${characterId}`] });
        queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/progress`] });
      }
    },
    onError: (error: Error) => {
      toast({
        title: "Cannot Complete Yet",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  const startProjectMutation = useMutation({
    mutationFn: async (recipe: CraftingRecipe) => {
      const res = await fetch(`/api/trade/characters/${characterId}/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          professionSlug: recipe.professionSlug,
          recipeSlug: recipe.slug,
          recipeName: recipe.name,
          targetGpValue: recipe.baseGpValue,
          requiredMaterials: recipe.materials,
          outputItem: recipe.outputItem,
          craftingDays: recipe.craftingDays,
          baseDC: recipe.baseDC
        })
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to start project");
      }
      return res.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Project Started!",
        description: data.message
      });
      setShowRecipeDialog(false);
      setSelectedRecipe(null);
      queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/projects`] });
      queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/materials`] });
    },
    onError: (error: Error) => {
      toast({
        title: "Cannot Start Project",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  const acceptQuestMutation = useMutation({
    mutationFn: async (questSlug: string) => {
      const res = await fetch(`/api/trade/characters/${characterId}/quests/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ questSlug })
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to accept quest");
      }
      return res.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Quest Accepted!",
        description: `You've accepted: ${data.quest?.title || 'New Quest'}`
      });
      queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/quests`] });
      queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/quest-board`] });
    },
    onError: (error: Error) => {
      toast({
        title: "Cannot Accept Quest",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  const confirmCompleteQuest = async () => {
    if (!completingQuest || !characterId) return;
    
    setIsCompletingQuest(true);
    try {
      const res = await fetch(`/api/trade/characters/${characterId}/quests/${completingQuest.id}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ 
          xpDestination: selectedXpDestination,
          professionId: selectedXpDestination !== 'adventure' ? selectedXpDestination : undefined
        })
      });
      
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to complete quest");
      }
      
      const data = await res.json();
      
      toast({
        title: "Quest Complete!",
        description: `${completingQuest.title} completed! Rewards collected.`
      });
      
      queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/quests`] });
      queryClient.invalidateQueries({ queryKey: [`/api/characters/${characterId}`] });
      queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/professions`] });
      queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/quest-board`] });
      
      setShowQuestCompleteDialog(false);
      setCompletingQuest(null);
      setSelectedXpDestination("adventure");
    } catch (err: any) {
      toast({
        title: "Completion Failed",
        description: err.message || "Could not complete quest",
        variant: "destructive"
      });
    } finally {
      setIsCompletingQuest(false);
    }
  };

  const startHaggleMutation = useMutation({
    mutationFn: async ({ itemName, basePrice, isBuying }: { itemName: string; basePrice: number; isBuying: boolean }) => {
      const res = await fetch(`/api/trade/characters/${characterId}/haggle/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ itemName, basePrice, isBuying })
      });
      return res.json();
    },
    onSuccess: (data) => {
      if (data.success) {
        setActiveHaggleSession(data.session);
        setShowHaggleDialog(true);
        toast({
          title: "Haggling Started!",
          description: data.grinkGreeting
        });
      }
    }
  });

  const haggleRollMutation = useMutation({
    mutationFn: async ({ sessionId, skill }: { sessionId: string; skill: string }) => {
      const res = await fetch(`/api/trade/characters/${characterId}/haggle/${sessionId}/roll`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ skill })
      });
      return res.json();
    },
    onSuccess: (data) => {
      if (data.success) {
        setActiveHaggleSession(prev => prev ? {
          ...prev,
          currentRound: data.round,
          pricePercent: data.newPricePercent,
          currentPrice: data.newPrice,
          rounds: [...(prev.rounds || []), {
            playerRoll: data.playerRoll,
            playerTotal: data.playerTotal,
            grinkRoll: data.grinkRoll,
            grinkTotal: data.grinkTotal,
            margin: data.margin,
            priceAdjustment: data.priceAdjustment
          }]
        } : null);
        toast({
          title: data.responseType === 'crit_success' ? "Critical Success!" :
                 data.responseType === 'success' ? "Success!" :
                 data.responseType === 'stalemate' ? "Stalemate" :
                 data.responseType === 'crit_failure' ? "Critical Failure!" : "Failure",
          description: data.grinkResponse
        });
      }
    }
  });

  const acceptHaggleMutation = useMutation({
    mutationFn: async (sessionId: string) => {
      const res = await fetch(`/api/trade/characters/${characterId}/haggle/${sessionId}/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include'
      });
      return res.json();
    },
    onSuccess: (data) => {
      setShowHaggleDialog(false);
      setActiveHaggleSession(null);
      queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/vendor-loyalty/grink`] });
      queryClient.invalidateQueries({ queryKey: [`/api/characters/${characterId}`] });
      toast({
        title: "Deal Accepted!",
        description: data.grinkQuote
      });
    }
  });

  const advanceTimeMutation = useMutation({
    mutationFn: async (hours: number) => {
      const res = await fetch(`/api/trade/characters/${characterId}/advance-time`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ hours })
      });
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/time-state`] });
      if (data.dayChanged) {
        toast({
          title: `Day ${data.currentDay}`,
          description: `Weather: ${WEATHER_DESCRIPTIONS[data.weather] || data.weather}`
        });
      }
    }
  });

  function getRegionForHex(q: number, r: number): string {
    const dist = Math.max(Math.abs(q), Math.abs(r), Math.abs(-q - r));
    if (dist <= 1) return "berry-burrows";
    
    const angle = Math.atan2(r, q);
    const normalizedAngle = ((angle * 180 / Math.PI) + 360) % 360;
    
    if (normalizedAngle >= 337.5 || normalizedAngle < 22.5) return "weavers-weald";
    if (normalizedAngle >= 22.5 && normalizedAngle < 67.5) return "bunny-warrens";
    if (normalizedAngle >= 67.5 && normalizedAngle < 112.5) return "pottery-pits";
    if (normalizedAngle >= 112.5 && normalizedAngle < 157.5) return "crystal-caves";
    if (normalizedAngle >= 157.5 && normalizedAngle < 202.5) return "forge-foothills";
    if (normalizedAngle >= 202.5 && normalizedAngle < 247.5) return "timber-thickets";
    if (normalizedAngle >= 247.5 && normalizedAngle < 292.5) return "tinkers-tarns";
    if (normalizedAngle >= 292.5 && normalizedAngle < 337.5) return "berry-meadows";
    
    return "berry-meadows";
  }

  function getRegionColor(regionSlug: string): string {
    return REGION_COLORS_NEW[regionSlug] || "#CCCCCC";
  }

  // Check if character has special items that affect the map
  const hasSpecialItem = (itemName: string): boolean => {
    if (!character?.inventory) return false;
    const inv = character.inventory as Array<{ name?: string }>;
    if (!Array.isArray(inv)) return false;
    return inv.some((item) => 
      item.name?.toLowerCase().includes(itemName.toLowerCase())
    );
  };

  // Berry Compass reveals all hexes with zones/colors visible (but not explored for gathering)
  const hasBerryCompass = hasSpecialItem('berry compass');
  
  // Other special items could be checked here
  const hasGatheringGloves = hasSpecialItem('gathering gloves'); // +1 to gather rolls
  const hasProspectorsPick = hasSpecialItem("prospector's pick"); // reveals ore nodes
  const hasHerbalistSatchel = hasSpecialItem("herbalist's satchel"); // +1 herb yield

  if (characterLoading || isAnyLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center parchment-bg">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin text-amber-600 mx-auto mb-4" />
          <p className="text-amber-700">Loading Trade Skills...</p>
        </div>
      </div>
    );
  }

  if (!character) {
    return (
      <div className="min-h-screen flex items-center justify-center parchment-bg">
        <div className="text-amber-800">Character not found</div>
      </div>
    );
  }

  const coins = character.coins as { cp: number; sp: number; ep: number; gp: number; pp: number } || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };

  return (
    <div className="min-h-screen relative">
      <div 
        className="fixed inset-0 z-0"
        style={{
          backgroundImage: `url(${bunnyHillsBackground})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center bottom',
          backgroundRepeat: 'no-repeat'
        }}
      />
      <div className="relative z-10 p-4 min-h-screen">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => navigate(`/characters/${characterId}/edit`)}
                className="text-amber-700 hover:bg-amber-200 bg-amber-100 border border-amber-300"
                data-testid="button-back"
              >
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <div className="parchment-light px-4 py-2 rounded-lg border-2 border-amber-300 shadow-md">
                <h1 className="text-3xl font-display text-amber-900">Bunny Berry Hills</h1>
                <p className="text-amber-700">{character.name} - Trade Skills Zone</p>
              </div>
            </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 px-4 py-2 bg-purple-100 rounded-lg border border-purple-300" data-testid="est-clock">
              <Clock className="w-4 h-4 text-purple-600" />
              <div className="text-center">
                <span className="text-sm font-bold text-purple-800">{formatESTTime(currentESTTime)}</span>
                <span className="text-xs text-purple-600 ml-1">EST</span>
              </div>
            </div>
            <div className="flex items-center gap-2 px-4 py-2 bg-blue-50 rounded-lg border border-blue-200" data-testid="game-time-display">
              <span className="text-lg">{TIME_OF_DAY_ICONS[gameTime.timeOfDay]}</span>
              <div className="text-center">
                <span className="text-sm font-bold text-blue-800">{formatGameTime(gameTime)}</span>
                <span className="text-xs text-blue-600 ml-1">Game Time</span>
              </div>
              {timeState && timeState.weather && timeState.weather !== 'clear' && WEATHER_ICONS[timeState.weather] && (
                <div className="flex items-center" title={WEATHER_DESCRIPTIONS[timeState.weather] || 'Weather'}>
                  {(() => {
                    const WeatherIcon = WEATHER_ICONS[timeState.weather];
                    return <WeatherIcon className="w-4 h-4 text-blue-600" />;
                  })()}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 px-4 py-2 bg-amber-100 rounded-lg border border-amber-300">
              <Coins className="w-5 h-5 text-yellow-600" />
              <span className="font-bold text-amber-900">{coins.gp} gp</span>
            </div>
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-4 mb-6 bg-amber-100 border border-amber-300">
            <TabsTrigger value="map" className="data-[state=active]:bg-amber-200 font-display" data-testid="tab-map">
              <Map className="w-4 h-4 mr-2" />
              Explore
            </TabsTrigger>
            <TabsTrigger value="camp" className="data-[state=active]:bg-amber-200 font-display" data-testid="tab-camp">
              <Hammer className="w-4 h-4 mr-2" />
              Camp
            </TabsTrigger>
            <TabsTrigger value="vendor" className="data-[state=active]:bg-amber-200 font-display" data-testid="tab-vendor">
              <ShoppingCart className="w-4 h-4 mr-2" />
              Vendor
            </TabsTrigger>
            <TabsTrigger value="quests" className="data-[state=active]:bg-amber-200 font-display" data-testid="tab-quests">
              <ScrollText className="w-4 h-4 mr-2" />
              Quests
            </TabsTrigger>
          </TabsList>

          <TabsContent value="map" className="space-y-4">
            <div className="mb-4 p-5 bg-gradient-to-r from-amber-100 to-amber-200 rounded-lg border-2 border-amber-300 shadow-lg">
              <div className="flex items-start gap-4">
                <div className="text-4xl">🐰</div>
                <div className="flex-1">
                  <h3 className="font-display text-xl text-amber-900 mb-2">Welcome to Bunny Berry Hills!</h3>
                  <p className="text-amber-800 text-sm mb-3">
                    This peaceful yet adventurous zone is perfect for honing your crafting skills. Each biome offers unique materials, encounters, and secrets to discover.
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <div className="flex items-start gap-2 bg-amber-50 p-2 rounded border border-amber-200">
                      <Compass className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                      <div>
                        <span className="font-semibold text-amber-900">Explore Biomes</span>
                        <p className="text-amber-700">Click any biome card below to enter and start gathering materials.</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2 bg-amber-50 p-2 rounded border border-amber-200">
                      <Pickaxe className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                      <div>
                        <span className="font-semibold text-amber-900">Gather Resources</span>
                        <p className="text-amber-700">Each biome has different materials - some common, some rare and valuable.</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2 bg-amber-50 p-2 rounded border border-amber-200">
                      <Hammer className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                      <div>
                        <span className="font-semibold text-amber-900">Craft Items</span>
                        <p className="text-amber-700">Visit the Camp tab to learn professions and craft gear from your materials.</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Biome Selection Grid */}
              <div className="lg:col-span-3">
                <Card className="parchment-light border-2 border-amber-200">
                  <CardHeader>
                    <CardTitle className="font-display text-amber-800 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Map className="w-5 h-5" />
                        Choose Your Destination
                      </div>
                      <Badge className="bg-amber-100 text-amber-800 border-amber-300 font-mono text-sm">
                        <Clock className="w-3 h-3 mr-1" />
                        Resets in {biomeResetTimer}
                      </Badge>
                    </CardTitle>
                    <CardDescription className="flex items-center gap-2">
                      Select a biome to explore and gather materials. Biomes reset hourly with new terrain and cleared progress.
                      {hasBerryCompass && (
                        <Badge className="bg-purple-100 text-purple-700 border-purple-300">
                          <Compass className="w-3 h-3 mr-1" />
                          Berry Compass Active
                        </Badge>
                      )}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
                      {BIOME_CARDS.map((biome) => (
                        <div
                          key={biome.slug}
                          className="group relative overflow-hidden rounded-xl border-2 border-amber-300 bg-white shadow-lg hover:shadow-xl transition-all duration-300 hover:scale-[1.02] hover:border-amber-500 cursor-pointer flex flex-col h-full"
                          onClick={() => navigate(`/trade/${characterId}/explore/${biome.slug}`)}
                          data-testid={`biome-card-${biome.slug}`}
                        >
                          {/* Biome Artwork */}
                          <div className="relative h-32 overflow-hidden shrink-0">
                            <img
                              src={biome.image}
                              alt={biome.name}
                              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                            
                            {/* Level Badge */}
                            <div className="absolute top-2 right-2">
                              <Badge className="bg-black/50 text-white border-0 backdrop-blur-sm text-xs">
                                Lv. {biome.levelRange}
                              </Badge>
                            </div>
                            
                            {/* Biome Icon */}
                            <div className="absolute top-2 left-2 text-2xl drop-shadow-lg">
                              {biome.icon}
                            </div>
                            
                            {/* Biome Name Overlay */}
                            <div className="absolute bottom-0 left-0 right-0 p-3">
                              <h3 className="font-display text-white text-lg font-bold drop-shadow-lg">
                                {biome.name}
                              </h3>
                            </div>
                          </div>
                          
                          {/* Biome Info - flex-1 to fill remaining space */}
                          <div className="p-3 bg-gradient-to-b from-amber-50 to-white flex-1 flex flex-col">
                            <p className="text-xs text-amber-700 mb-3 line-clamp-2">
                              {biome.description}
                            </p>
                            
                            {/* Materials Section - Only show if Berry Compass is owned */}
                            <div className="space-y-1 flex-1">
                              <div className="flex items-center gap-1 text-xs font-medium text-amber-800">
                                <Package className="w-3 h-3" />
                                Materials:
                              </div>
                              {hasBerryCompass ? (
                                <div className="flex flex-wrap gap-1">
                                  {biome.primaryMaterials.map((mat) => {
                                    const material = getMaterialBySlug(mat);
                                    return (
                                      <Badge
                                        key={mat}
                                        variant="outline"
                                        className="text-[10px] py-0 bg-amber-50 border-amber-200 text-amber-700"
                                      >
                                        {material?.name || mat.replace(/-/g, ' ')}
                                      </Badge>
                                    );
                                  })}
                                </div>
                              ) : (
                                <div className="flex items-center gap-2 text-xs text-amber-500 italic">
                                  <Compass className="w-3 h-3" />
                                  Find the Berry Compass to reveal
                                </div>
                              )}
                            </div>
                            
                            {/* Explore Button - pushed to bottom with mt-auto */}
                            <Button
                              size="sm"
                              className="w-full mt-3 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white font-display text-xs"
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/trade/${characterId}/explore/${biome.slug}`);
                              }}
                              data-testid={`button-explore-${biome.slug}`}
                            >
                              <Compass className="w-3 h-3 mr-1" />
                              Explore
                            </Button>
                          </div>
                          
                          {/* Colored accent bar at bottom */}
                          <div
                            className="h-1 w-full shrink-0"
                            style={{ backgroundColor: biome.color }}
                          />
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>

            </div>

            {/* Material Inventory - Collapsible Summary */}
            <Card className="parchment-light border-2 border-amber-200 mt-4">
              <CardHeader className="pb-2">
                <CardTitle className="font-display text-amber-800 text-lg flex items-center gap-2">
                  <Package className="w-5 h-5 text-amber-700" />
                  Your Materials
                  {materialInventory && materialInventory.length > 0 && (
                    <Badge className="bg-amber-200 text-amber-800 ml-2">
                      {materialInventory.reduce((sum: number, item: MaterialInventory) => sum + item.quantity, 0)} items
                    </Badge>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {materialInventory && materialInventory.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {materialInventory.map((item: MaterialInventory) => {
                      const material = getMaterialBySlug(item.materialId);
                      const materialData = (item as any).materialDetails;
                      const displayName = material?.name || materialData?.name || item.materialId;
                      return (
                        <Badge
                          key={item.materialId}
                          variant="outline"
                          className="bg-amber-50 border-amber-300 text-amber-800 py-1 px-2"
                        >
                          {displayName} x{item.quantity}
                        </Badge>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm italic text-amber-700">
                    No materials gathered yet. Explore biomes to collect resources!
                  </p>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="camp" className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2">
                <Card className="parchment-light border-2 border-amber-200">
                  <CardHeader>
                    <CardTitle className="font-display text-amber-800 flex items-center gap-2">
                      <Tent className="w-5 h-5" />
                      Berry Burrows Camp
                    </CardTitle>
                    <CardDescription>
                      Learn crafting professions and work on projects at the central camp.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                      {CRAFTING_PROFESSIONS.map((profession) => {
                        const progress = professionProgress?.find((p: CharacterProgress) => 
                          p.profession_slug === profession.slug || 
                          p.professionDetails?.slug === profession.slug ||
                          p.professionId === profession.slug
                        );
                        const isLearned = !!progress;
                        return (
                          <Card
                            key={profession.slug}
                            className={`cursor-pointer transition-all hover:scale-105 ${
                              selectedProfession?.slug === profession.slug
                                ? 'ring-2 ring-amber-500'
                                : ''
                            } ${isLearned ? 'bg-green-50' : 'bg-gray-50'}`}
                            onClick={() => setSelectedProfession(profession)}
                            data-testid={`profession-${profession.slug}`}
                          >
                            <CardContent className="p-3 text-center">
                              <div className="text-2xl mb-1">{PROFESSION_ICONS[profession.slug] || "🔧"}</div>
                              <div className="font-display text-sm text-amber-900">{profession.name}</div>
                              {isLearned && (
                                <Badge className="mt-1 bg-green-600">
                                  {progress.rank}
                                </Badge>
                              )}
                            </CardContent>
                          </Card>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              </div>

              <div className="space-y-4">
                {selectedProfession && (
                  <Card className="parchment-light border-2 border-amber-200">
                    <CardHeader className="pb-2">
                      <CardTitle className="font-display text-amber-800 flex items-center gap-2">
                        <span className="text-xl">{PROFESSION_ICONS[selectedProfession.slug] || "🔧"}</span>
                        {selectedProfession.name}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <p className="text-sm text-amber-700">{selectedProfession.description}</p>
                      <div className="text-xs text-amber-600">
                        <div>Station: {selectedProfession.stationName}</div>
                        <div>Ability: {selectedProfession.governingAbility.toUpperCase()}</div>
                      </div>

                      {(() => {
                        const learnedProgress = professionProgress?.find((p: CharacterProgress) => 
                          p.profession_slug === selectedProfession.slug || 
                          p.professionDetails?.slug === selectedProfession.slug ||
                          p.professionId === selectedProfession.slug
                        );
                        return learnedProgress;
                      })() ? (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-sm">
                            <span className="text-amber-700">Progress</span>
                            <Badge className="bg-amber-600">
                              {(() => {
                                const p = professionProgress?.find((p: CharacterProgress) => 
                                  p.profession_slug === selectedProfession.slug || 
                                  p.professionDetails?.slug === selectedProfession.slug ||
                                  p.professionId === selectedProfession.slug
                                );
                                return p?.rank || 'Novice';
                              })()}
                            </Badge>
                          </div>
                          <Progress
                            value={(() => {
                              const p = professionProgress?.find((p: CharacterProgress) => 
                                p.profession_slug === selectedProfession.slug || 
                                p.professionDetails?.slug === selectedProfession.slug ||
                                p.professionId === selectedProfession.slug
                              );
                              return ((p?.current_xp || p?.currentXp || 0) % 100);
                            })()}
                            className="h-2"
                          />
                          <Button
                            className="w-full bg-amber-600 hover:bg-amber-700 mt-2"
                            onClick={() => setShowRecipeDialog(true)}
                            data-testid="button-open-workstation"
                          >
                            Open Workstation
                          </Button>
                          
                          {professionActions.length > 0 && (
                            <div className="mt-3 pt-3 border-t border-amber-200">
                              <div className="text-xs font-medium text-amber-800 mb-2">Station Actions:</div>
                              <div className="grid grid-cols-1 gap-2">
                                {professionActions.map((action) => (
                                  <Button
                                    key={action.id}
                                    variant="outline"
                                    size="sm"
                                    className="w-full justify-start text-left h-auto py-2"
                                    onClick={() => {
                                      toast({
                                        title: action.name,
                                        description: `${action.description} - ${action.effect}`
                                      });
                                      advanceTimeMutation.mutate(1);
                                    }}
                                    data-testid={`profession-action-${action.id}`}
                                  >
                                    <div>
                                      <div className="font-medium text-amber-900">{action.name}</div>
                                      <div className="text-xs text-amber-600">{action.effect}</div>
                                    </div>
                                  </Button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <Button
                          className="w-full bg-green-600 hover:bg-green-700"
                          onClick={() => learnProfessionMutation.mutate(selectedProfession.slug)}
                          disabled={learnProfessionMutation.isPending}
                          data-testid="button-learn-profession"
                        >
                          <Sparkles className="w-4 h-4 mr-2" />
                          Learn This Profession
                        </Button>
                      )}
                    </CardContent>
                  </Card>
                )}

                <Card className="parchment-light border-2 border-amber-200">
                  <CardHeader className="pb-2">
                    <CardTitle className="font-display text-amber-800 text-lg flex items-center gap-2">
                      <Hammer className="w-5 h-5" />
                      Active Projects
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ScrollArea className="h-48">
                      {activeProjects && activeProjects.length > 0 ? (
                        <div className="space-y-3">
                          {activeProjects.filter((p: CraftingProject) => p.status === 'in_progress').map((project: CraftingProject) => {
                            const startTimeStr = project.startedAt || project.started_at || project.createdAt || project.created_at;
                            const startTime = startTimeStr ? new Date(startTimeStr.replace(' ', 'T') + 'Z').getTime() : null;
                            const craftDays = project.craftingDays || project.crafting_days || 1;
                            const timeProgress = startTime 
                              ? getTimeRemaining(startTime, craftDays)
                              : null;
                            const displayPercent = timeProgress 
                              ? Math.max(0, Math.min(100, Math.floor(timeProgress.percentComplete)))
                              : Math.max(0, Math.min(100, project.progressPercent || 0));
                            const isReady = timeProgress?.isComplete ?? false;
                            const existingRolls = (project as any).crafting_rolls || (project as any).craftingRolls || [];
                            
                            return (
                              <TooltipProvider key={project.id}>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <div
                                      className={`p-3 rounded-lg border cursor-pointer ${isReady ? 'bg-green-50 border-green-300' : 'bg-amber-50 border-amber-200'}`}
                                    >
                                      <div className="flex items-center justify-between mb-2">
                                        <span className="font-bold text-amber-900">{project.recipeName || project.recipe_name || 'Unknown Recipe'}</span>
                                        <span className={`text-sm ${isReady ? 'text-green-600 font-bold' : 'text-amber-600'}`}>
                                          {isReady ? 'Ready!' : `${displayPercent}%`}
                                        </span>
                                      </div>
                                      <Progress 
                                        value={displayPercent} 
                                        className={`h-2 mb-2 ${isReady ? '[&>div]:bg-green-500' : ''}`}
                                      />
                                      {timeProgress && !isReady && (
                                        <div className="text-xs text-amber-600 mb-2 flex items-center gap-1">
                                          <Clock className="w-3 h-3" />
                                          <span>
                                            {timeProgress.gameDaysRemaining > 0 && `${timeProgress.gameDaysRemaining}d `}
                                            {timeProgress.gameHoursRemaining}h {timeProgress.gameMinutesRemaining}m game time remaining
                                          </span>
                                        </div>
                                      )}
                                      <Button
                                        size="sm"
                                        className={`w-full ${isReady ? 'bg-green-600 hover:bg-green-700' : 'bg-amber-600 hover:bg-amber-700'}`}
                                        onClick={() => craftRollMutation.mutate(project.id)}
                                        disabled={craftRollMutation.isPending || !isReady}
                                        data-testid={`button-craft-roll-${project.id}`}
                                      >
                                        {isReady ? (
                                          <>
                                            <Check className="w-4 h-4 mr-2" />
                                            Complete Crafting
                                          </>
                                        ) : (
                                          <>
                                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                            Crafting in Progress...
                                          </>
                                        )}
                                      </Button>
                                    </div>
                                  </TooltipTrigger>
                                  <TooltipContent side="left" className="max-w-xs p-3 bg-amber-50 border-amber-300">
                                    <div className="space-y-2">
                                      <div className="font-bold text-amber-900 border-b border-amber-200 pb-1">
                                        {project.recipeName || project.recipe_name}
                                      </div>
                                      <div className="text-xs text-amber-700 space-y-1">
                                        <div>Status: <span className={isReady ? 'text-green-600 font-bold' : 'text-amber-600'}>{isReady ? 'Ready to Complete!' : 'In Progress'}</span></div>
                                        <div>Crafting Days: {craftDays}</div>
                                        <div>DC: {(project as any).base_dc || (project as any).baseDC || 10}</div>
                                        <div>Progress: {displayPercent}%</div>
                                      </div>
                                      {existingRolls.length > 0 && (
                                        <div className="pt-2 border-t border-amber-200">
                                          <div className="text-xs font-semibold text-amber-800 mb-1">Roll History:</div>
                                          <div className="space-y-1">
                                            {existingRolls.map((roll: any, idx: number) => (
                                              <div key={idx} className={`text-xs px-2 py-1 rounded ${
                                                roll.outcome === 'critical_success' ? 'bg-yellow-100 text-yellow-800' :
                                                roll.outcome === 'success' ? 'bg-green-100 text-green-800' :
                                                roll.outcome === 'critical_failure' ? 'bg-red-100 text-red-800' :
                                                'bg-orange-100 text-orange-800'
                                              }`}>
                                                Day {roll.day}: {roll.d20} + bonus = {roll.total} ({roll.outcome})
                                              </div>
                                            ))}
                                          </div>
                                        </div>
                                      )}
                                      {existingRolls.length === 0 && (
                                        <div className="text-xs text-amber-500 italic pt-1">
                                          No rolls yet - rolls happen when crafting completes
                                        </div>
                                      )}
                                    </div>
                                  </TooltipContent>
                                </Tooltip>
                              </TooltipProvider>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-amber-600 text-sm italic text-center py-4">
                          No active projects. Start one at a workstation!
                        </p>
                      )}
                    </ScrollArea>
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="vendor" className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2">
                <Card className="parchment-light border-2 border-amber-200">
                  <CardHeader>
                    <CardTitle className="font-display text-amber-800 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <ShoppingCart className="w-5 h-5" />
                        {GRINK_THE_HAGGLER.name}
                      </div>
                      <div className="flex items-center gap-2 text-sm font-normal px-3 py-1 bg-green-100 rounded-lg border border-green-300">
                        <Clock className="w-4 h-4 text-green-600" />
                        <span className="text-green-700">Restocks in: <span className="font-bold">{getVendorRefreshTime()}</span></span>
                      </div>
                    </CardTitle>
                    <CardDescription className="italic">
                      "{GRINK_THE_HAGGLER.quotes[0]}"
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Tabs value={vendorMode} onValueChange={(v) => setVendorMode(v as "buy" | "sell" | "recipes")}>
                      <TabsList className="grid w-full grid-cols-3 mb-4">
                        <TabsTrigger value="buy" data-testid="tab-buy">Buy</TabsTrigger>
                        <TabsTrigger value="sell" data-testid="tab-sell">Sell</TabsTrigger>
                        <TabsTrigger value="recipes" data-testid="tab-recipes">Recipes</TabsTrigger>
                      </TabsList>

                      <TabsContent value="buy">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                          {vendorData?.inventory && vendorData.inventory.length > 0 ? (
                            vendorData.inventory.map((item: any, index: number) => {
                              const alreadyOwned = checkAlreadyOwnsUniqueItem(item.name);
                              const isUnavailable = item.sold || alreadyOwned;
                              return (
                                <Card
                                  key={index}
                                  className={`cursor-pointer transition-all ${
                                    isUnavailable ? 'opacity-50 cursor-not-allowed' : 'hover:ring-2 hover:ring-amber-500'
                                  } ${selectedBuyItem?.index === index ? 'ring-4 ring-green-500 bg-green-50' : ''}`}
                                  onClick={() => {
                                    if (!isUnavailable) {
                                      setSelectedBuyItem({ index, item });
                                    }
                                  }}
                                  data-testid={`vendor-slot-${index}`}
                                >
                                  <CardContent className="p-3 text-center">
                                    <div className="text-sm font-bold text-amber-900">{item.name}</div>
                                    <Badge className={RARITY_COLORS[item.rarity || 'common']}>
                                      {item.rarity}
                                    </Badge>
                                    <div className="text-xs text-amber-600 mt-1">{item.type}</div>
                                    <div className="mt-2 flex items-center justify-center gap-1">
                                      <Coins className="w-4 h-4 text-yellow-600" />
                                      <span className="font-bold">{item.basePrice} gp</span>
                                    </div>
                                    {alreadyOwned ? (
                                      <Badge className="mt-2 bg-blue-500 text-white">Already Owned</Badge>
                                    ) : item.sold ? (
                                      <Badge variant="destructive" className="mt-2">SOLD</Badge>
                                    ) : null}
                                  </CardContent>
                                </Card>
                              );
                            })
                          ) : (
                            <div className="col-span-4 text-center py-8 text-amber-600">
                              Grink is restocking...
                            </div>
                          )}
                        </div>
                        {selectedBuyItem && (
                          <div className="p-4 bg-amber-100 rounded-lg border-2 border-amber-300 space-y-3">
                            <div className="flex items-center justify-between">
                              <div>
                                <span className="font-bold text-amber-900">{selectedBuyItem.item.name}</span>
                                <span className="text-amber-700 ml-2">({selectedBuyItem.item.basePrice} gp)</span>
                              </div>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setSelectedBuyItem(null)}
                              >
                                <X className="w-4 h-4" />
                              </Button>
                            </div>
                            <div className="flex gap-2">
                              <Button
                                className="flex-1 bg-green-600 hover:bg-green-700"
                                onClick={() => {
                                  const finalPrice = selectedBuyItem.haggled ? selectedBuyItem.hagglePrice! : selectedBuyItem.item.basePrice;
                                  buyMutation.mutate({ itemIndex: selectedBuyItem.index, finalPrice });
                                }}
                                disabled={buyMutation.isPending || coins.gp < (selectedBuyItem.haggled ? selectedBuyItem.hagglePrice! : selectedBuyItem.item.basePrice)}
                                data-testid="button-confirm-buy"
                              >
                                <Check className="w-4 h-4 mr-2" />
                                Buy ({selectedBuyItem.haggled ? selectedBuyItem.hagglePrice : selectedBuyItem.item.basePrice} gp)
                              </Button>
                              <Button
                                className="flex-1 bg-purple-600 hover:bg-purple-700"
                                onClick={() => {
                                  const result = performHaggle(selectedBuyItem.item.basePrice, true);
                                  const baseBuyPrice = selectedBuyItem.item.basePrice;
                                  const grinkQuotes = result.success 
                                    ? ["Ooh, you drive hard bargain! Grink respect!", "Fine, fine! Take at discount, but don't tell others!", "Grink's heart breaks, but deal is deal!"]
                                    : ["Hah! Grink know value of goods!", "Nice try, but Grink not born yesterday!", "Pay full price, friend!"];
                                  const grinkQuote = grinkQuotes[Math.floor(Math.random() * grinkQuotes.length)];
                                  const goldSaved = baseBuyPrice - result.adjustedPrice;
                                  
                                  isHaggleTransactionRef.current = true;
                                  setLastTransactionResult({
                                    success: true,
                                    message: `Purchased ${selectedBuyItem.item.name} for ${result.adjustedPrice} gp`,
                                    rollDetails: result.rollDetails,
                                    goldChange: goldSaved > 0 ? goldSaved : undefined,
                                    grinkQuote,
                                    haggleSuccess: result.success,
                                    bonusSources: result.bonusSources,
                                    usedLuckyCoin: result.usedLuckyCoin
                                  });
                                  toast({
                                    title: result.success ? "Haggle Success!" : "Haggle Failed!",
                                    description: result.rollDetails
                                  });
                                  if (coins.gp >= result.adjustedPrice) {
                                    buyMutation.mutate({ 
                                      itemIndex: selectedBuyItem.index, 
                                      finalPrice: result.adjustedPrice 
                                    });
                                  } else {
                                    isHaggleTransactionRef.current = false;
                                    toast({
                                      title: "Not Enough Gold!",
                                      description: `You need ${result.adjustedPrice} gp but only have ${coins.gp} gp`,
                                      variant: "destructive"
                                    });
                                    setSelectedBuyItem(null);
                                  }
                                }}
                                disabled={buyMutation.isPending || coins.gp < selectedBuyItem.item.basePrice * 0.75}
                                data-testid="button-haggle-buy"
                              >
                                <Zap className="w-4 h-4 mr-2" />
                                Haggle & Buy (+{getHaggleBonus()})
                              </Button>
                            </div>
                            <div className="text-xs text-amber-600 text-center">
                              Haggling may get you a lower price using Persuasion - but commits you to buy!
                            </div>
                          </div>
                        )}
                      </TabsContent>

                      <TabsContent value="sell">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                          {(character?.inventory as any[] || []).map((item: any, index: number) => {
                            const sellPrice = Math.floor((item.price || item.basePrice || 10) * 0.5);
                            return (
                              <Card
                                key={`inv-${index}`}
                                className={`cursor-pointer transition-all hover:ring-2 hover:ring-amber-500 ${
                                  selectedSellItem?.index === index && selectedSellItem?.type === 'inventory' 
                                    ? 'ring-4 ring-red-500 bg-red-50' : ''
                                }`}
                                onClick={() => setSelectedSellItem({ index, item: { ...item, sellPrice }, type: 'inventory' })}
                                data-testid={`sell-inv-${index}`}
                              >
                                <CardContent className="p-3 text-center">
                                  <div className="text-sm font-bold text-amber-900">{item.name}</div>
                                  <Badge className={RARITY_COLORS[item.rarity || 'common']}>
                                    {item.rarity || 'common'}
                                  </Badge>
                                  <div className="mt-2 flex items-center justify-center gap-1">
                                    <Coins className="w-4 h-4 text-yellow-600" />
                                    <span className="text-sm">{sellPrice} gp</span>
                                  </div>
                                </CardContent>
                              </Card>
                            );
                          })}
                          {materialInventory?.map((item: MaterialInventory, index: number) => {
                            const matId = item.materialId || (item as any).material_id;
                            const material = getMaterialBySlug(matId);
                            const materialData = (item as any).materialDetails;
                            const displayName = material?.name || materialData?.name || matId;
                            const displayRarity = (material?.rarity || materialData?.rarity || 'common') as 'common' | 'uncommon' | 'rare' | 'epic';
                            const baseValue = material?.baseValueGp || materialData?.baseValueGp || 1;
                            const rarityMultipliers: Record<string, number> = { common: 1, uncommon: 3, rare: 6, epic: 12 };
                            const rarityMultiplier = rarityMultipliers[displayRarity] || 1;
                            const sellPrice = Math.max(1, Math.floor(baseValue * rarityMultiplier * 0.5));
                            return (
                              <Card
                                key={matId}
                                className={`cursor-pointer transition-all hover:ring-2 hover:ring-green-500 bg-green-100 border-green-300 ${
                                  selectedSellItem?.item?.materialId === matId && selectedSellItem?.type === 'material'
                                    ? 'ring-4 ring-red-500' : ''
                                }`}
                                onClick={() => setSelectedSellItem({ 
                                  index, 
                                  item: { ...item, name: displayName, sellPrice, materialSlug: matId }, 
                                  type: 'material' 
                                })}
                                data-testid={`sell-${matId}`}
                              >
                                <CardContent className="p-3 text-center">
                                  <div className="text-sm font-bold text-green-900">{displayName}</div>
                                  <Badge className={RARITY_COLORS[displayRarity]}>
                                    {displayRarity}
                                  </Badge>
                                  <Badge variant="outline" className="ml-1 border-green-400 text-green-800">x{item.quantity}</Badge>
                                  <div className="mt-2 flex items-center justify-center gap-1">
                                    <Coins className="w-4 h-4 text-yellow-600" />
                                    <span className="text-sm font-medium text-green-800">{sellPrice} gp</span>
                                  </div>
                                </CardContent>
                              </Card>
                            );
                          })}
                          {(!character?.inventory || (character.inventory as any[]).length === 0) && (!materialInventory || materialInventory.length === 0) && (
                            <div className="col-span-4 text-center py-8 text-amber-600">
                              No items to sell.
                            </div>
                          )}
                        </div>
                        {selectedSellItem && (
                          <div className="p-4 bg-red-50 rounded-lg border-2 border-red-300 space-y-3">
                            <div className="flex items-center justify-between">
                              <div>
                                <span className="font-bold text-red-900">{selectedSellItem.item.name}</span>
                                <span className="text-red-700 ml-2">(+{selectedSellItem.item.sellPrice} gp)</span>
                              </div>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setSelectedSellItem(null)}
                              >
                                <X className="w-4 h-4" />
                              </Button>
                            </div>
                            <div className="flex gap-2">
                              <Button
                                className="flex-1 bg-red-600 hover:bg-red-700"
                                onClick={() => {
                                  if (selectedSellItem.type === 'inventory') {
                                    sellInventoryItemMutation.mutate({ itemIndex: selectedSellItem.index });
                                  } else {
                                    const priceToUse = selectedSellItem.haggled ? selectedSellItem.hagglePrice : undefined;
                                    sellMutation.mutate({ materialSlug: selectedSellItem.item.materialSlug, quantity: 1, overridePrice: priceToUse });
                                  }
                                }}
                                disabled={sellMutation.isPending || sellInventoryItemMutation.isPending}
                                data-testid="button-confirm-sell"
                              >
                                <Check className="w-4 h-4 mr-2" />
                                Sell (+{selectedSellItem.haggled ? selectedSellItem.hagglePrice : selectedSellItem.item.sellPrice} gp)
                              </Button>
                              <Button
                                className="flex-1 bg-purple-600 hover:bg-purple-700"
                                onClick={() => {
                                  const result = performHaggle(selectedSellItem.item.sellPrice, false);
                                  const baseSellPrice = selectedSellItem.item.sellPrice;
                                  const grinkQuotes = result.success 
                                    ? ["Grink respect good haggler! Take shiny coins!", "Ooh, you clever one! Fair deal!", "Grink's pockets hurt, but Grink respect skill!"]
                                    : ["Heh-heh, Grink win this round!", "You try hard, but Grink try harder!", "Better luck next time, friend!"];
                                  const grinkQuote = grinkQuotes[Math.floor(Math.random() * grinkQuotes.length)];
                                  const goldDifference = result.adjustedPrice - baseSellPrice;
                                  
                                  isHaggleTransactionRef.current = true;
                                  setLastTransactionResult({
                                    success: true,
                                    message: `Sold ${selectedSellItem.item.name} for ${result.adjustedPrice} gp`,
                                    rollDetails: result.rollDetails,
                                    goldChange: result.adjustedPrice,
                                    grinkQuote,
                                    haggleSuccess: result.success,
                                    bonusSources: result.bonusSources,
                                    usedLuckyCoin: result.usedLuckyCoin
                                  });
                                  toast({
                                    title: result.success ? "Haggle Success!" : "Haggle Failed!",
                                    description: result.rollDetails
                                  });
                                  if (selectedSellItem.type === 'inventory') {
                                    sellInventoryItemMutation.mutate({ itemIndex: selectedSellItem.index });
                                  } else {
                                    sellMutation.mutate({ materialSlug: selectedSellItem.item.materialSlug, quantity: 1, overridePrice: result.adjustedPrice });
                                  }
                                }}
                                disabled={sellMutation.isPending || sellInventoryItemMutation.isPending}
                                data-testid="button-haggle-sell"
                              >
                                <Zap className="w-4 h-4 mr-2" />
                                Haggle & Sell (+{getHaggleBonus()})
                              </Button>
                            </div>
                            <div className="text-xs text-red-600 text-center">
                              Haggling may get you a better price using Persuasion - but commits you to the sale!
                            </div>
                          </div>
                        )}
                      </TabsContent>

                      <TabsContent value="recipes">
                        <VendorRecipesTab 
                          characterId={characterId!}
                          character={character!}
                          professionProgress={professionProgress}
                          coins={coins}
                          onPurchase={() => {
                            queryClient.invalidateQueries({ queryKey: [`/api/characters/${characterId}`] });
                            queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/professions`] });
                          }}
                        />
                      </TabsContent>
                    </Tabs>
                  </CardContent>
                </Card>
              </div>

              <div className="space-y-4">
                <Card className="parchment-light border-2 border-amber-200">
                  <CardHeader className="pb-2">
                    <CardTitle className="font-display text-amber-800 text-lg">
                      Grink's Mood
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-center">
                      <img 
                        src={grinkPortrait} 
                        alt="Grink the Haggler" 
                        className="w-24 h-24 mx-auto rounded-full border-4 border-amber-300 shadow-lg mb-2 object-cover"
                      />
                      <p className="text-sm text-amber-700">
                        {GRINK_THE_HAGGLER.personality[0]}
                      </p>
                      <div className="mt-3 p-2 bg-amber-100 rounded-lg">
                        <div className="text-xs text-amber-600">Haggling Bonus</div>
                        <div className="text-lg font-bold text-amber-900">
                          CHA modifier applies
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {(lastTransactionResult || haggleResult) && (
                  <Card className="parchment-light border-2 border-amber-200">
                    <CardHeader className="pb-2">
                      <CardTitle className="font-display text-amber-800 text-lg flex items-center justify-between">
                        Transaction Result
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setLastTransactionResult(null);
                            setHaggleResult(null);
                          }}
                        >
                          <X className="w-4 h-4" />
                        </Button>
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      {lastTransactionResult && (
                        <div className={`p-4 rounded-lg ${
                          lastTransactionResult.success
                            ? (lastTransactionResult.haggleSuccess ? 'bg-green-100 border-green-400' : 'bg-amber-100 border-amber-400')
                            : 'bg-red-100 border-red-400'
                        } border-2 mb-3`}>
                          <div className="flex items-center gap-2 mb-2">
                            {lastTransactionResult.success ? (
                              <Check className="w-5 h-5 text-amber-600" />
                            ) : (
                              <X className="w-5 h-5 text-red-600" />
                            )}
                            <span className={`font-bold ${
                              lastTransactionResult.success ? 'text-amber-800' : 'text-red-800'
                            }`}>
                              {lastTransactionResult.success ? 'Transaction Complete' : 'Failed'}
                            </span>
                          </div>
                          <p className={`text-sm font-medium ${
                            lastTransactionResult.success ? 'text-amber-700' : 'text-red-700'
                          }`}>
                            {lastTransactionResult.message}
                          </p>
                          {lastTransactionResult.rollDetails && (
                            <div className="mt-2 p-2 bg-white/50 rounded text-xs text-gray-700 font-mono">
                              🎲 {lastTransactionResult.rollDetails}
                            </div>
                          )}
                          {lastTransactionResult.bonusSources && lastTransactionResult.bonusSources.length > 0 && (
                            <div className="mt-2 p-2 bg-blue-50 rounded text-xs text-blue-700">
                              <span className="font-bold">Your Modifiers:</span> {lastTransactionResult.bonusSources.join(', ')}
                            </div>
                          )}
                          {lastTransactionResult.usedLuckyCoin && (
                            <div className="mt-2 p-2 bg-yellow-100 rounded text-xs text-yellow-800 flex items-center gap-2">
                              <span>🪙</span>
                              <span className="font-bold">Grink's Lucky Coin activated!</span> Rerolled for a better result!
                            </div>
                          )}
                          {lastTransactionResult.haggleSuccess !== undefined && (
                            <div className={`mt-3 p-3 rounded-lg font-bold text-center text-lg border-2 ${
                              lastTransactionResult.haggleSuccess 
                                ? 'bg-green-100 text-green-800 border-green-400' 
                                : 'bg-red-100 text-red-800 border-red-400'
                            }`}>
                              {lastTransactionResult.haggleSuccess ? '✨ Haggle Won!' : '💀 Haggle Lost!'}
                            </div>
                          )}
                          {lastTransactionResult.grinkQuote && (
                            <div className="mt-2 p-2 bg-amber-50 rounded border border-amber-200">
                              <div className="text-xs text-amber-600 mb-1">Grink says:</div>
                              <div className="text-sm italic text-amber-800">"{lastTransactionResult.grinkQuote}"</div>
                            </div>
                          )}
                          {lastTransactionResult.goldChange !== undefined && lastTransactionResult.goldChange !== 0 && (
                            <div className="mt-2 flex items-center gap-1 font-bold">
                              <Coins className="w-4 h-4 text-yellow-600" />
                              <span className={lastTransactionResult.goldChange > 0 ? 'text-green-700' : 'text-red-700'}>
                                {lastTransactionResult.goldChange > 0 ? '+' : ''}{lastTransactionResult.goldChange} gp
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                      {haggleResult?.haggleResult && (
                        <div className={`p-3 rounded-lg ${
                          haggleResult.haggleResult?.success
                            ? 'bg-purple-100 border-purple-400'
                            : 'bg-amber-100 border-amber-400'
                        } border-2`}>
                          <div className="text-sm mb-2 text-gray-700">
                            <span className="font-bold">Haggle Roll:</span> {haggleResult.haggleResult?.roll} vs DC {haggleResult.haggleResult?.dc}
                          </div>
                          <div className="font-bold text-lg text-gray-900 flex items-center gap-2">
                            <Coins className="w-5 h-5 text-yellow-600" />
                            Final Price: {haggleResult.haggleResult?.finalPrice} gp
                          </div>
                          {haggleResult.haggleResult?.success && (
                            <div className="text-purple-700 text-sm mt-1 font-medium">
                              You saved {haggleResult.haggleResult?.discount} gp through haggling!
                            </div>
                          )}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="quests" className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2">
                <Card className="parchment-light border-2 border-amber-200">
                  <CardHeader>
                    <CardTitle className="font-display text-amber-800 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <ScrollText className="w-5 h-5" />
                        Quest Board
                      </div>
                      <div className="flex items-center gap-2 text-sm font-normal">
                        <RefreshCw className="w-4 h-4 text-amber-600" />
                        <span className="text-amber-600">New quests in {questResetTimer}</span>
                      </div>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {questBoardLoading ? (
                      <div className="text-center py-8 text-amber-600">Loading quests...</div>
                    ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {(questBoard?.quests || []).map((quest: any) => {
                        const matchingQuest = activeQuests?.find((q: any) => q.catalog_slug === quest.slug);
                        const questStatus = matchingQuest?.status;
                        const rarity = quest.rarity || 'common';
                        const rewardGold = quest.rewardGold || quest.rewards?.find((r: QuestReward) => r.type === 'gold')?.value || 0;
                        const rewardXp = quest.rewardXp || quest.rewards?.find((r: QuestReward) => r.type === 'professionXp')?.value || 0;
                        const rarityColors: Record<string, { bg: string; border: string; text: string; badge: string }> = {
                          common: { bg: 'bg-gray-50', border: 'border-gray-300', text: 'text-gray-700', badge: 'bg-gray-500' },
                          uncommon: { bg: 'bg-green-50', border: 'border-green-300', text: 'text-green-700', badge: 'bg-green-500' },
                          rare: { bg: 'bg-blue-50', border: 'border-blue-300', text: 'text-blue-700', badge: 'bg-blue-500' },
                          epic: { bg: 'bg-purple-50', border: 'border-purple-300', text: 'text-purple-700', badge: 'bg-purple-500' },
                        };
                        const colors = rarityColors[rarity] || rarityColors.common;
                        const cardClass = questStatus === 'completed' 
                          ? 'bg-emerald-50 border-emerald-400 opacity-75' 
                          : questStatus === 'active'
                          ? 'bg-amber-50 border-amber-400'
                          : colors.bg + ' ' + colors.border;
                        return (
                          <Card
                            key={quest.slug}
                            className={`${cardClass} border-2`}
                          >
                            <CardContent className="p-4">
                              <div className="flex items-start justify-between mb-2">
                                <h4 className="font-display text-amber-900 text-base">{quest.title}</h4>
                                <Badge className={colors.badge + ' text-xs capitalize'}>
                                  {rarity}
                                </Badge>
                              </div>
                              <p className="text-sm text-amber-700 mb-3">{quest.synopsis}</p>
                              <div className="text-xs text-amber-800 mb-3 bg-amber-100/50 p-2 rounded">
                                <div className="font-semibold mb-1">Objectives:</div>
                                {quest.objectives.map((obj: any, i: number) => (
                                  <div key={i} className="flex items-center gap-1">
                                    <span className="text-amber-600">•</span>
                                    <span>{obj.description || `${obj.type}: ${obj.quantity} ${obj.target}`}</span>
                                  </div>
                                ))}
                              </div>
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                  <div className="flex items-center gap-1">
                                    <Coins className="w-4 h-4 text-yellow-600" />
                                    <span className="text-sm font-bold text-amber-900">{rewardGold} gp</span>
                                  </div>
                                  <div className="flex items-center gap-1">
                                    <Star className="w-4 h-4 text-purple-500" />
                                    <span className="text-sm font-bold text-purple-700">{rewardXp} XP</span>
                                  </div>
                                </div>
                                {(() => {
                                  const matchingQuest = activeQuests?.find((q: any) => q.catalog_slug === quest.slug);
                                  const isCompleted = matchingQuest?.status === 'completed';
                                  const isInProgress = matchingQuest?.status === 'active';
                                  const allObjectivesComplete = matchingQuest?.objectives?.every((obj: any) => obj.completed);
                                  
                                  if (isCompleted) {
                                    return <Badge className="bg-emerald-600">Completed</Badge>;
                                  } else if (isInProgress && allObjectivesComplete) {
                                    return <Badge className="bg-emerald-600">Ready to Turn In</Badge>;
                                  } else if (isInProgress) {
                                    return <Badge className="bg-amber-500">In Progress</Badge>;
                                  } else {
                                    return (
                                      <Button
                                        size="sm"
                                        onClick={() => acceptQuestMutation.mutate(quest.slug)}
                                        disabled={acceptQuestMutation.isPending}
                                        className="bg-amber-600 hover:bg-amber-700"
                                        data-testid={`accept-quest-${quest.slug}`}
                                      >
                                        Accept
                                      </Button>
                                    );
                                  }
                                })()}
                              </div>
                            </CardContent>
                          </Card>
                        );
                      })}
                    </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              <div className="space-y-4">
                <Card className="parchment-light border-2 border-amber-200">
                  <CardHeader className="pb-2">
                    <CardTitle className="font-display text-amber-800 text-lg flex items-center gap-2">
                      <ScrollText className="w-5 h-5" />
                      Active Quests
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ScrollArea className="h-48">
                      {(() => {
                        const inProgressQuests = (activeQuests || []).filter((q: any) => q.status === 'active');
                        return inProgressQuests.length > 0 ? (
                        <div className="space-y-3">
                          {inProgressQuests.map((quest: any) => {
                            const rarity = quest.rarity || 'common';
                            const rarityColors: Record<string, string> = {
                              common: 'border-gray-300',
                              uncommon: 'border-green-400',
                              rare: 'border-blue-400',
                              epic: 'border-purple-400',
                            };
                            return (
                              <div
                                key={quest.id}
                                className={`p-3 bg-amber-50 rounded-lg border-2 ${rarityColors[rarity] || rarityColors.common}`}
                              >
                                <div className="flex items-center justify-between mb-2">
                                  <div className="font-bold text-amber-900">
                                    {quest.title}
                                  </div>
                                  <Badge className={`text-xs capitalize ${
                                    rarity === 'epic' ? 'bg-purple-500' :
                                    rarity === 'rare' ? 'bg-blue-500' :
                                    rarity === 'uncommon' ? 'bg-green-500' : 'bg-gray-500'
                                  }`}>
                                    {rarity}
                                  </Badge>
                                </div>
                                {quest.objectives?.map((obj: any, i: number) => {
                                  const current = obj.currentProgress ?? obj.current ?? 0;
                                  const target = obj.quantity ?? (typeof obj.target === 'number' ? obj.target : 1);
                                  return (
                                    <div key={i} className="mb-1">
                                      <div className="flex items-center justify-between text-sm">
                                        <span className={obj.completed ? 'line-through text-amber-500' : 'text-amber-700'}>
                                          {obj.description || `${obj.type}: ${target}`}
                                        </span>
                                        <span className="text-amber-600 font-medium">
                                          {current}/{target}
                                        </span>
                                      </div>
                                      <Progress
                                        value={Math.min(100, (current / target) * 100)}
                                        className="h-1"
                                      />
                                    </div>
                                  );
                                })}
                                <div className="flex items-center justify-between gap-3 mt-2 pt-2 border-t border-amber-200">
                                  <div className="flex items-center gap-3">
                                    <div className="flex items-center gap-1 text-xs">
                                      <Coins className="w-3 h-3 text-yellow-600" />
                                      <span className="font-medium text-amber-800">{quest.rewardGold || 0} gp</span>
                                    </div>
                                    <div className="flex items-center gap-1 text-xs">
                                      <Star className="w-3 h-3 text-purple-500" />
                                      <span className="font-medium text-purple-700">{quest.rewardXp || 0} XP</span>
                                    </div>
                                  </div>
                                  {quest.objectives?.every((obj: any) => {
                                    const current = obj.currentProgress ?? obj.current ?? 0;
                                    const target = obj.quantity ?? (typeof obj.target === 'number' ? obj.target : 1);
                                    return current >= target || obj.completed;
                                  }) && (
                                    <Button
                                      size="sm"
                                      onClick={() => {
                                        setCompletingQuest(quest);
                                        setSelectedXpDestination("adventure");
                                        setShowQuestCompleteDialog(true);
                                      }}
                                      className="bg-emerald-600 hover:bg-emerald-500 text-xs h-7"
                                      data-testid={`complete-quest-${quest.id}`}
                                    >
                                      <Check className="w-3 h-3 mr-1" />
                                      Complete
                                    </Button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-amber-600 text-sm italic text-center py-4">
                          No active quests. Accept one from the Quest Board!
                        </p>
                      );
                      })()}
                    </ScrollArea>
                  </CardContent>
                </Card>

                <Card className="parchment-light border-2 border-emerald-200">
                  <CardHeader className="pb-2">
                    <CardTitle className="font-display text-emerald-800 text-lg flex items-center gap-2">
                      <Check className="w-5 h-5" />
                      Completed This Hour
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ScrollArea className="h-32">
                      {(() => {
                        const completedQuests = (activeQuests || []).filter((q: any) => q.status === 'completed');
                        return completedQuests.length > 0 ? (
                        <div className="space-y-2">
                          {completedQuests.map((quest: any) => {
                            const rarity = quest.rarity || 'common';
                            return (
                              <div
                                key={quest.id}
                                className="p-2 bg-emerald-50 rounded-lg border border-emerald-300 opacity-80"
                              >
                                <div className="flex items-center justify-between">
                                  <div className="font-medium text-emerald-900 text-sm">
                                    {quest.title}
                                  </div>
                                  <Badge className="bg-emerald-600 text-xs">
                                    Completed
                                  </Badge>
                                </div>
                                <div className="flex items-center gap-3 mt-1 text-xs text-emerald-700">
                                  <span className="flex items-center gap-1">
                                    <Coins className="w-3 h-3 text-yellow-600" />
                                    +{quest.rewardGold || 0} gp
                                  </span>
                                  <span className="flex items-center gap-1">
                                    <Star className="w-3 h-3 text-purple-500" />
                                    +{quest.rewardXp || 0} XP
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-emerald-600 text-sm italic text-center py-2">
                          No quests completed this hour yet.
                        </p>
                      );
                      })()}
                    </ScrollArea>
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>

      {/* Recipe Browser Dialog */}
      <Dialog open={showRecipeDialog} onOpenChange={setShowRecipeDialog}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-amber-800 flex items-center gap-2">
              <span className="text-xl">{selectedProfession ? PROFESSION_ICONS[selectedProfession.slug] : "🔧"}</span>
              {selectedProfession?.name} - Recipe Book
            </DialogTitle>
            <DialogDescription>
              Select a recipe to craft. You'll need the required materials to begin.
            </DialogDescription>
          </DialogHeader>

          {selectedProfession && (
            <div className="space-y-4">
              {/* Material Inventory Summary - Only show materials used in this profession's recipes */}
              <Card className="bg-amber-50 border-amber-200">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-display text-amber-800 flex items-center gap-2">
                    <Package className="w-4 h-4" />
                    Your Materials
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  {(() => {
                    const professionRecipes = getRecipesForProfession(selectedProfession.slug);
                    const neededMaterialSlugs = new Set<string>();
                    professionRecipes.forEach(recipe => {
                      recipe.materials.forEach(m => neededMaterialSlugs.add(m.materialSlug));
                    });
                    
                    const relevantMaterials = materialInventory?.filter((inv: MaterialInventory) => {
                      const matId = inv.materialId || (inv as any).material_id;
                      return neededMaterialSlugs.has(matId);
                    }) || [];
                    
                    if (relevantMaterials.length === 0) {
                      return <p className="text-sm text-amber-600 italic">No relevant materials for this profession yet.</p>;
                    }
                    
                    return (
                      <div className="flex flex-wrap gap-2">
                        {relevantMaterials.map((inv: MaterialInventory) => {
                          const matId = inv.materialId || (inv as any).material_id;
                          const mat = getMaterialBySlug(matId);
                          const materialData = (inv as any).materialDetails;
                          const displayName = mat?.name || materialData?.name || matId;
                          return (
                            <Badge key={matId} variant="outline" className="text-amber-700 bg-amber-100">
                              {displayName}: {inv.quantity}
                            </Badge>
                          );
                        })}
                      </div>
                    );
                  })()}
                </CardContent>
              </Card>

              {/* Recipe Search, Sort, and Filter Controls */}
              <Card className="parchment-light border-2 border-amber-700/40 mb-4">
                <CardContent className="p-3 space-y-3">
                  {/* Search Bar */}
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-amber-700" />
                    <Input
                      placeholder="Search recipes..."
                      value={recipeSearchQuery}
                      onChange={(e) => setRecipeSearchQuery(e.target.value)}
                      className="pl-9 parchment-light border-2 border-amber-600/50 focus:border-amber-600 text-amber-900 placeholder:text-amber-600/60"
                      data-testid="recipe-search-input"
                    />
                  </div>
                  
                  {/* Sort and Filter Row */}
                  <div className="flex flex-wrap gap-2">
                    {/* Sort By */}
                    <div className="flex items-center gap-1">
                      <ArrowUpDown className="w-4 h-4 text-amber-800" />
                      <Select value={recipeSortBy} onValueChange={(v) => setRecipeSortBy(v as typeof recipeSortBy)}>
                        <SelectTrigger className="w-[120px] h-8 parchment-light border-2 border-amber-600/50 text-xs text-amber-900" data-testid="recipe-sort-select">
                          <SelectValue placeholder="Sort by" />
                        </SelectTrigger>
                        <SelectContent className="parchment-light border-2 border-amber-600/50">
                          <SelectItem value="name" className="text-amber-900">Name</SelectItem>
                          <SelectItem value="rarity" className="text-amber-900">Rarity</SelectItem>
                          <SelectItem value="craftingDays" className="text-amber-900">Craft Time</SelectItem>
                          <SelectItem value="baseGpValue" className="text-amber-900">Value</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2 text-amber-900 hover:bg-amber-200/50"
                        onClick={() => setRecipeSortOrder(recipeSortOrder === "asc" ? "desc" : "asc")}
                        data-testid="recipe-sort-order-toggle"
                      >
                        {recipeSortOrder === "asc" ? "↑" : "↓"}
                      </Button>
                    </div>
                    
                    {/* Rarity Filter */}
                    <div className="flex items-center gap-1">
                      <Filter className="w-4 h-4 text-amber-800" />
                      <Select value={recipeRarityFilter} onValueChange={setRecipeRarityFilter}>
                        <SelectTrigger className="w-[110px] h-8 parchment-light border-2 border-amber-600/50 text-xs text-amber-900" data-testid="recipe-rarity-filter">
                          <SelectValue placeholder="Rarity" />
                        </SelectTrigger>
                        <SelectContent className="parchment-light border-2 border-amber-600/50">
                          <SelectItem value="all" className="text-amber-900">All Rarities</SelectItem>
                          <SelectItem value="common" className="text-amber-900">Common</SelectItem>
                          <SelectItem value="uncommon" className="text-amber-900">Uncommon</SelectItem>
                          <SelectItem value="rare" className="text-amber-900">Rare</SelectItem>
                          <SelectItem value="epic" className="text-amber-900">Epic</SelectItem>
                          <SelectItem value="legendary" className="text-amber-900">Legendary</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    
                    {/* Item Type Filter */}
                    <Select value={recipeTypeFilter} onValueChange={setRecipeTypeFilter}>
                      <SelectTrigger className="w-[120px] h-8 parchment-light border-2 border-amber-600/50 text-xs text-amber-900" data-testid="recipe-type-filter">
                        <SelectValue placeholder="Type" />
                      </SelectTrigger>
                      <SelectContent className="parchment-light border-2 border-amber-600/50">
                        <SelectItem value="all" className="text-amber-900">All Types</SelectItem>
                        <SelectItem value="weapon" className="text-amber-900">Weapons</SelectItem>
                        <SelectItem value="armor" className="text-amber-900">Armor</SelectItem>
                        <SelectItem value="potion" className="text-amber-900">Potions</SelectItem>
                        <SelectItem value="consumable" className="text-amber-900">Consumables</SelectItem>
                        <SelectItem value="gear" className="text-amber-900">Gear</SelectItem>
                        <SelectItem value="crafting tool" className="text-amber-900">Crafting Tools</SelectItem>
                        <SelectItem value="crafting material" className="text-amber-900">Crafting Materials</SelectItem>
                        <SelectItem value="focus" className="text-amber-900">Focus</SelectItem>
                        <SelectItem value="jewelry" className="text-amber-900">Jewelry</SelectItem>
                        <SelectItem value="trinket" className="text-amber-900">Trinkets</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </CardContent>
              </Card>

              {/* Recipe List */}
              <TooltipProvider delayDuration={300}>
              <ScrollArea className="h-[400px] pr-4">
              <div className="space-y-3">
                {(() => {
                  const progress = professionProgress?.find((p: CharacterProgress) => 
                    p.profession_slug === selectedProfession.slug || 
                    p.professionDetails?.slug === selectedProfession.slug ||
                    p.professionId === selectedProfession.slug
                  );
                  const currentXp = progress?.current_xp || 0;
                  const currentRank = getRankForXp(currentXp);
                  const unlockedRarities = currentRank.recipeUnlocks;
                  const purchasedRecipes = ((progress as any)?.purchased_recipes || []) as string[];
                  
                  // Rarity order for sorting
                  const rarityOrder = { common: 1, uncommon: 2, rare: 3, epic: 4, legendary: 5 };
                  
                  let availableRecipes = getRecipesForProfession(selectedProfession.slug)
                    .filter(recipe => {
                      if (recipe.source === 'vendor') {
                        return purchasedRecipes.includes(recipe.slug);
                      }
                      return unlockedRarities.includes(recipe.rarity);
                    })
                    // Apply search filter
                    .filter(recipe => {
                      if (!recipeSearchQuery) return true;
                      const query = recipeSearchQuery.toLowerCase();
                      return recipe.name.toLowerCase().includes(query) ||
                             recipe.description.toLowerCase().includes(query) ||
                             recipe.outputItem.name.toLowerCase().includes(query);
                    })
                    // Apply rarity filter
                    .filter(recipe => {
                      if (recipeRarityFilter === "all") return true;
                      return recipe.rarity === recipeRarityFilter;
                    })
                    // Apply type filter
                    .filter(recipe => {
                      if (recipeTypeFilter === "all") return true;
                      return recipe.outputItem.type.toLowerCase() === recipeTypeFilter.toLowerCase();
                    })
                    // Apply sorting
                    .sort((a, b) => {
                      let comparison = 0;
                      switch (recipeSortBy) {
                        case "name":
                          comparison = a.name.localeCompare(b.name);
                          break;
                        case "rarity":
                          comparison = (rarityOrder[a.rarity as keyof typeof rarityOrder] || 0) - (rarityOrder[b.rarity as keyof typeof rarityOrder] || 0);
                          break;
                        case "craftingDays":
                          comparison = a.craftingDays - b.craftingDays;
                          break;
                        case "baseGpValue":
                          comparison = a.baseGpValue - b.baseGpValue;
                          break;
                      }
                      return recipeSortOrder === "asc" ? comparison : -comparison;
                    });
                  
                  if (availableRecipes.length === 0) {
                    return (
                      <p className="text-center text-amber-600 italic py-4">
                        {recipeSearchQuery || recipeRarityFilter !== "all" || recipeTypeFilter !== "all" 
                          ? "No recipes match your filters. Try adjusting your search criteria."
                          : "No recipes available yet. Gain more experience or purchase recipes from Grink!"}
                      </p>
                    );
                  }
                  
                  return availableRecipes.map((recipe) => {
                    const canCraft = recipe.materials.every((mat) => {
                      const inv = materialInventory?.find((i: MaterialInventory) => i.materialId === mat.materialSlug);
                      return inv && inv.quantity >= mat.quantity;
                    });
                    return (
                      <Tooltip key={recipe.slug}>
                        <TooltipTrigger asChild>
                          <Card
                          className={`cursor-pointer transition-all ${
                            selectedRecipe?.slug === recipe.slug ? 'ring-2 ring-amber-500' : ''
                          } ${canCraft ? 'bg-green-50 hover:bg-green-100' : 'bg-gray-50 opacity-75'}`}
                          onClick={() => setSelectedRecipe(recipe)}
                          data-testid={`recipe-${recipe.slug}`}
                        >
                          <CardContent className="p-4">
                            <div className="flex items-start justify-between">
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-1">
                                  <span className="font-bold text-amber-900">{recipe.name}</span>
                                  <Badge className={RARITY_COLORS[recipe.rarity]}>{recipe.rarity}</Badge>
                                  {recipe.source === 'vendor' && (
                                    <Badge className="bg-purple-100 text-purple-700 border-purple-300 text-xs">
                                      <ShoppingCart className="w-3 h-3 mr-1" />
                                      Vendor
                                    </Badge>
                                  )}
                                </div>
                                <p className="text-sm text-amber-700 mb-2">{recipe.description}</p>
                                <div className="flex flex-wrap gap-2 text-xs">
                                  <Badge variant="outline" className="text-amber-600">DC {recipe.baseDC}</Badge>
                                  <Badge variant="outline" className="text-amber-600">{recipe.craftingDays} days</Badge>
                                  <Badge variant="outline" className="text-yellow-600">
                                    <Coins className="w-3 h-3 mr-1" />
                                    {recipe.baseGpValue} gp
                                  </Badge>
                                </div>
                              </div>
                              {canCraft ? (
                                <Check className="w-5 h-5 text-green-600 flex-shrink-0" />
                              ) : (
                                <X className="w-5 h-5 text-red-400 flex-shrink-0" />
                              )}
                            </div>

                            {/* Materials Required */}
                            <div className="mt-3 pt-3 border-t border-amber-200">
                              <div className="text-xs font-medium text-amber-800 mb-1">Materials Required:</div>
                              <div className="flex flex-wrap gap-2">
                                {recipe.materials.map((mat) => {
                                  const material = getMaterialBySlug(mat.materialSlug);
                                  const inv = materialInventory?.find((i: MaterialInventory) => i.materialId === mat.materialSlug);
                                  const hasEnough = inv && inv.quantity >= mat.quantity;
                                  return (
                                    <Badge
                                      key={mat.materialSlug}
                                      variant="outline"
                                      className={hasEnough ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}
                                    >
                                      {material?.name || mat.materialSlug}: {inv?.quantity || 0}/{mat.quantity}
                                    </Badge>
                                  );
                                })}
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                        </TooltipTrigger>
                        <TooltipContent side="right" className="p-0 border-0 bg-transparent shadow-none">
                          <div className="parchment-light rounded-lg p-4 min-w-[280px] max-w-[320px] shadow-xl border-2 border-amber-700/40">
                            {/* Item Header with rarity glow */}
                            <div className={`text-center pb-2 mb-3 border-b-2 ${
                              recipe.rarity === 'legendary' ? 'border-orange-400' :
                              recipe.rarity === 'epic' ? 'border-purple-400' :
                              recipe.rarity === 'rare' ? 'border-blue-400' :
                              recipe.rarity === 'uncommon' ? 'border-green-400' :
                              'border-amber-600/50'
                            }`}>
                              <h3 className={`font-display text-lg font-bold ${
                                recipe.rarity === 'legendary' ? 'text-orange-700' :
                                recipe.rarity === 'epic' ? 'text-purple-700' :
                                recipe.rarity === 'rare' ? 'text-blue-700' :
                                recipe.rarity === 'uncommon' ? 'text-green-700' :
                                'text-amber-900'
                              }`}>
                                {recipe.outputItem.name}
                              </h3>
                              <p className="text-xs italic text-amber-700 capitalize">
                                {recipe.rarity} {recipe.outputItem.type}
                              </p>
                            </div>
                            
                            {/* Item Description - the main flavor text */}
                            <p className="text-sm text-amber-800 italic mb-3 leading-relaxed">
                              "{recipe.outputItem.description}"
                            </p>
                            
                            {/* Item Stats/Properties in D&D style */}
                            {recipe.outputItem.properties && Object.keys(recipe.outputItem.properties).length > 0 && (
                              <div className="space-y-1 text-sm border-t border-amber-600/30 pt-2 mb-2">
                                {(() => {
                                  const props = recipe.outputItem.properties;
                                  const entries: React.ReactNode[] = [];
                                  
                                  if (props.ac) entries.push(
                                    <div key="ac" className="flex justify-between">
                                      <span className="text-amber-700">Armor Class</span>
                                      <span className="font-semibold text-amber-900">{props.ac}{props.maxDex ? ` + DEX (max ${props.maxDex})` : props.armorType === 'light' ? ' + DEX' : ''}</span>
                                    </div>
                                  );
                                  if (props.damage) entries.push(
                                    <div key="dmg" className="flex justify-between">
                                      <span className="text-amber-700">Damage</span>
                                      <span className="font-semibold text-amber-900">{props.damage} {props.damageType || ''}</span>
                                    </div>
                                  );
                                  if (props.attackBonus) entries.push(
                                    <div key="atk" className="flex justify-between">
                                      <span className="text-amber-700">Attack Bonus</span>
                                      <span className="font-semibold text-amber-900">+{props.attackBonus}</span>
                                    </div>
                                  );
                                  if (props.damageBonus) entries.push(
                                    <div key="dmgb" className="flex justify-between">
                                      <span className="text-amber-700">Damage Bonus</span>
                                      <span className="font-semibold text-amber-900">+{props.damageBonus}</span>
                                    </div>
                                  );
                                  if (props.acBonus) entries.push(
                                    <div key="acb" className="flex justify-between">
                                      <span className="text-amber-700">AC Bonus</span>
                                      <span className="font-semibold text-amber-900">+{props.acBonus}</span>
                                    </div>
                                  );
                                  if (props.saveBonus) entries.push(
                                    <div key="save" className="flex justify-between">
                                      <span className="text-amber-700">Save Bonus</span>
                                      <span className="font-semibold text-amber-900">+{props.saveBonus}</span>
                                    </div>
                                  );
                                  if (props.healing) entries.push(
                                    <div key="heal" className="flex justify-between">
                                      <span className="text-amber-700">Healing</span>
                                      <span className="font-semibold text-amber-900">{props.healing}</span>
                                    </div>
                                  );
                                  if (props.tempHp) entries.push(
                                    <div key="temp" className="flex justify-between">
                                      <span className="text-amber-700">Temp HP</span>
                                      <span className="font-semibold text-amber-900">{props.tempHp}</span>
                                    </div>
                                  );
                                  if (props.capacity) entries.push(
                                    <div key="cap" className="flex justify-between">
                                      <span className="text-amber-700">Capacity</span>
                                      <span className="font-semibold text-amber-900">{props.capacity}</span>
                                    </div>
                                  );
                                  
                                  return entries.length > 0 ? entries : Object.entries(props).map(([k, v]) => (
                                    <div key={k} className="flex justify-between">
                                      <span className="text-amber-700 capitalize">{k.replace(/([A-Z])/g, ' $1').trim()}</span>
                                      <span className="font-semibold text-amber-900">{String(v)}</span>
                                    </div>
                                  ));
                                })()}
                              </div>
                            )}
                            
                            {/* Value */}
                            <div className="flex justify-between items-center text-xs pt-2 border-t border-amber-600/30">
                              <span className="text-amber-600">Value</span>
                              <span className="font-semibold text-yellow-700 flex items-center gap-1">
                                <Coins className="w-3 h-3" />
                                {recipe.baseGpValue} gp
                              </span>
                            </div>
                            
                            {/* Critical bonus */}
                            {recipe.criticalBonus && (
                              <div className="mt-2 pt-2 border-t border-amber-600/30 text-xs text-purple-700 italic flex items-start gap-1">
                                <Zap className="w-3 h-3 mt-0.5 flex-shrink-0" />
                                <span>On critical success: {recipe.criticalBonus}</span>
                              </div>
                            )}
                          </div>
                        </TooltipContent>
                      </Tooltip>
                    );
                  });
                })()}
              </div>
              </ScrollArea>
              </TooltipProvider>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowRecipeDialog(false)}>
              Cancel
            </Button>
            <Button
              className="bg-amber-600 hover:bg-amber-700"
              disabled={!selectedRecipe || startProjectMutation.isPending || !selectedRecipe.materials.every((mat) => {
                const inv = materialInventory?.find((i: MaterialInventory) => i.materialId === mat.materialSlug);
                return inv && inv.quantity >= mat.quantity;
              })}
              onClick={() => selectedRecipe && startProjectMutation.mutate(selectedRecipe)}
              data-testid="button-start-crafting"
            >
              {startProjectMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Starting...
                </>
              ) : (
                <>
                  <Hammer className="w-4 h-4 mr-2" />
                  Start Crafting
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Haggling Contest Dialog */}
      <Dialog open={showHaggleDialog} onOpenChange={setShowHaggleDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-amber-800 flex items-center gap-2">
              <span className="text-2xl">🐸</span>
              Haggling with Grink
            </DialogTitle>
            <DialogDescription>
              Choose a skill and roll against Grink to negotiate the price!
            </DialogDescription>
          </DialogHeader>

          {activeHaggleSession && (
            <div className="space-y-4">
              <div className="p-4 bg-amber-50 rounded-lg border border-amber-200">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-amber-900">{activeHaggleSession.item_name || activeHaggleSession.itemName}</span>
                  <Badge className={activeHaggleSession.is_buying || activeHaggleSession.isBuying ? 'bg-blue-600' : 'bg-green-600'}>
                    {activeHaggleSession.is_buying || activeHaggleSession.isBuying ? 'Buying' : 'Selling'}
                  </Badge>
                </div>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <span className="text-amber-600">Base Price:</span>
                    <span className="ml-2 font-bold">{activeHaggleSession.base_price || activeHaggleSession.basePrice} gp</span>
                  </div>
                  <div>
                    <span className="text-amber-600">Current Price:</span>
                    <span className="ml-2 font-bold text-green-700">{activeHaggleSession.current_price || activeHaggleSession.currentPrice} gp</span>
                  </div>
                </div>
                <div className="mt-2">
                  <span className="text-amber-600 text-sm">Price: </span>
                  <span className="font-bold text-lg">{activeHaggleSession.price_percent || activeHaggleSession.pricePercent}%</span>
                </div>
              </div>

              <div className="flex items-center justify-between text-sm text-amber-700">
                <span>Round {(activeHaggleSession.current_round || activeHaggleSession.currentRound || 0) + 1} of {activeHaggleSession.max_rounds || activeHaggleSession.maxRounds || 3}</span>
                <div className="flex gap-1">
                  {[...Array(activeHaggleSession.max_rounds || activeHaggleSession.maxRounds || 3)].map((_, i) => (
                    <div
                      key={i}
                      className={`w-4 h-4 rounded-full ${
                        i < (activeHaggleSession.current_round || activeHaggleSession.currentRound || 0)
                          ? 'bg-amber-600'
                          : 'bg-amber-200'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {(activeHaggleSession.rounds?.length || 0) > 0 && (
                <div className="space-y-2">
                  <div className="text-sm font-medium text-amber-800">Previous Rounds:</div>
                  {(activeHaggleSession.rounds || []).map((round: any, idx: number) => (
                    <div key={idx} className="p-2 bg-gray-50 rounded border text-xs">
                      <div className="flex justify-between">
                        <span>You: {round.playerRoll} + mod = {round.playerTotal}</span>
                        <span>Grink: {round.grinkRoll} + 6 = {round.grinkTotal}</span>
                      </div>
                      <div className={`font-bold ${round.margin > 0 ? 'text-green-600' : round.margin < 0 ? 'text-red-600' : 'text-amber-600'}`}>
                        {round.margin > 0 ? `Won by ${round.margin}!` : round.margin < 0 ? `Lost by ${Math.abs(round.margin)}` : 'Tie!'}
                        {round.priceAdjustment !== 0 && (
                          <span className="ml-2">({round.priceAdjustment > 0 ? '+' : ''}{round.priceAdjustment}%)</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {(activeHaggleSession.current_round || activeHaggleSession.currentRound || 0) < (activeHaggleSession.max_rounds || activeHaggleSession.maxRounds || 3) ? (
                <div className="space-y-2">
                  <div className="text-sm font-medium text-amber-800">Choose your approach:</div>
                  <div className="grid grid-cols-3 gap-2">
                    <Button
                      onClick={() => haggleRollMutation.mutate({ sessionId: activeHaggleSession.id, skill: 'persuasion' })}
                      disabled={haggleRollMutation.isPending}
                      className="bg-blue-600 hover:bg-blue-700"
                      data-testid="haggle-persuasion"
                    >
                      Persuasion
                    </Button>
                    <Button
                      onClick={() => haggleRollMutation.mutate({ sessionId: activeHaggleSession.id, skill: 'deception' })}
                      disabled={haggleRollMutation.isPending}
                      className="bg-purple-600 hover:bg-purple-700"
                      data-testid="haggle-deception"
                    >
                      Deception
                    </Button>
                    <Button
                      onClick={() => haggleRollMutation.mutate({ sessionId: activeHaggleSession.id, skill: 'intimidation' })}
                      disabled={haggleRollMutation.isPending}
                      className="bg-red-600 hover:bg-red-700"
                      data-testid="haggle-intimidation"
                    >
                      Intimidation
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="text-center py-4 text-amber-700">
                  All rounds complete! Accept the deal or walk away.
                </div>
              )}

              {vendorLoyalty && (
                <div className="p-2 bg-amber-100 rounded-lg text-sm text-center">
                  <span className="text-amber-600">Grink's Favor: </span>
                  <span className="font-bold text-amber-900">{vendorLoyalty.loyalty_points || 0} points</span>
                  <span className="text-amber-600 ml-2">({vendorLoyalty.tier || 'Stranger'})</span>
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => {
                setShowHaggleDialog(false);
                setActiveHaggleSession(null);
              }}
            >
              Walk Away
            </Button>
            <Button
              className="bg-green-600 hover:bg-green-700"
              onClick={() => activeHaggleSession && acceptHaggleMutation.mutate(activeHaggleSession.id)}
              disabled={acceptHaggleMutation.isPending}
              data-testid="button-accept-haggle"
            >
              {acceptHaggleMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Finalizing...
                </>
              ) : (
                <>
                  <Check className="w-4 h-4 mr-2" />
                  Accept Deal ({activeHaggleSession?.current_price || activeHaggleSession?.currentPrice || 0} gp)
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Crafting Completion Summary Dialog */}
      <Dialog open={showCraftingSummary} onOpenChange={setShowCraftingSummary}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-amber-800 flex items-center gap-2">
              {craftingSummaryData?.isOverallSuccess ? (
                <>
                  <Sparkles className="w-5 h-5 text-yellow-500" />
                  Crafting Complete!
                </>
              ) : (
                <>
                  <XCircle className="w-5 h-5 text-red-500" />
                  Crafting Failed
                </>
              )}
            </DialogTitle>
            <DialogDescription>
              {craftingSummaryData?.recipeName} - {craftingSummaryData?.craftingDays} day{craftingSummaryData?.craftingDays !== 1 ? 's' : ''} of crafting
            </DialogDescription>
          </DialogHeader>
          
          {craftingSummaryData && (
            <div className="space-y-4">
              {/* Bonuses Summary */}
              <Card className="bg-amber-50 border-amber-200">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold text-amber-800">Crafting Bonuses</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                  <div className="text-center p-2 bg-white rounded-lg border border-amber-200">
                    <div className="text-xs text-amber-600">{craftingSummaryData.bonuses?.abilityName}</div>
                    <div className="font-bold text-lg text-amber-900">
                      {craftingSummaryData.bonuses?.abilityMod >= 0 ? '+' : ''}{craftingSummaryData.bonuses?.abilityMod}
                    </div>
                  </div>
                  <div className="text-center p-2 bg-white rounded-lg border border-amber-200">
                    <div className="text-xs text-amber-600">Proficiency</div>
                    <div className="font-bold text-lg text-amber-900">+{craftingSummaryData.bonuses?.profBonus}</div>
                  </div>
                  <div className="text-center p-2 bg-white rounded-lg border border-amber-200">
                    <div className="text-xs text-amber-600">{craftingSummaryData.bonuses?.rankLabel} Rank</div>
                    <div className="font-bold text-lg text-amber-900">+{craftingSummaryData.bonuses?.rankBonus}</div>
                  </div>
                  <div className="text-center p-2 bg-green-100 rounded-lg border border-green-300">
                    <div className="text-xs text-green-600">Total Bonus</div>
                    <div className="font-bold text-lg text-green-700">+{craftingSummaryData.bonuses?.totalBonus}</div>
                  </div>
                </CardContent>
              </Card>

              {/* Daily Rolls */}
              <Card className="bg-white border-amber-200">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold text-amber-800 flex items-center justify-between">
                    <span>Daily Progress Checks (DC {craftingSummaryData.dc})</span>
                    <span className="text-xs font-normal">
                      {craftingSummaryData.successCount}/{craftingSummaryData.requiredSuccesses} required
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {craftingSummaryData.rolls?.map((roll: any) => (
                      <div 
                        key={roll.day}
                        className={`flex items-center justify-between p-2 rounded-lg ${
                          roll.outcome === 'critical_success' ? 'bg-yellow-100 border border-yellow-300' :
                          roll.outcome === 'success' ? 'bg-green-50 border border-green-200' :
                          roll.outcome === 'critical_failure' ? 'bg-red-100 border border-red-300' :
                          'bg-orange-50 border border-orange-200'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-medium text-amber-700">Day {roll.day}</span>
                          <div className="flex items-center gap-1">
                            <span className={`font-mono font-bold ${
                              roll.d20 === 20 ? 'text-yellow-600' : 
                              roll.d20 === 1 ? 'text-red-600' : 'text-amber-900'
                            }`}>
                              {roll.d20}
                            </span>
                            <span className="text-amber-600">+{craftingSummaryData.bonuses?.totalBonus}</span>
                            <span className="text-amber-500">=</span>
                            <span className="font-bold text-amber-900">{roll.total}</span>
                          </div>
                        </div>
                        <Badge className={
                          roll.outcome === 'critical_success' ? 'bg-yellow-500' :
                          roll.outcome === 'success' ? 'bg-green-500' :
                          roll.outcome === 'critical_failure' ? 'bg-red-500' :
                          'bg-orange-500'
                        }>
                          {roll.outcome === 'critical_success' ? 'CRIT!' :
                           roll.outcome === 'success' ? 'Success' :
                           roll.outcome === 'critical_failure' ? 'FUMBLE!' :
                           'Failed'}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Result Summary */}
              <Card className={craftingSummaryData.isOverallSuccess ? 'bg-green-50 border-green-300' : 'bg-red-50 border-red-300'}>
                <CardContent className="pt-4">
                  <div className="text-center space-y-2">
                    <div className={`text-lg font-bold ${craftingSummaryData.isOverallSuccess ? 'text-green-700' : 'text-red-700'}`}>
                      {craftingSummaryData.finalOutcome === 'masterwork' ? 'Masterwork Quality!' :
                       craftingSummaryData.finalOutcome === 'success' ? 'Successfully Crafted!' :
                       craftingSummaryData.finalOutcome === 'catastrophic_failure' ? 'Catastrophic Failure!' :
                       'Crafting Failed'}
                    </div>
                    
                    {craftingSummaryData.isOverallSuccess && craftingSummaryData.createdItem && (
                      <div className="p-3 bg-white rounded-lg border border-green-200 mt-3">
                        <div className="font-bold text-amber-900">{craftingSummaryData.createdItem.name}</div>
                        {craftingSummaryData.createdItem.description && (
                          <div className="text-sm text-amber-600 italic">{craftingSummaryData.createdItem.description}</div>
                        )}
                        <div className="flex items-center justify-center gap-4 mt-2 text-sm">
                          <Badge className={RARITY_COLORS[craftingSummaryData.createdItem.rarity || 'common']}>
                            {craftingSummaryData.createdItem.rarity}
                          </Badge>
                          {craftingSummaryData.createdItem.quality === 'masterwork' && (
                            <Badge className="bg-yellow-500">Masterwork</Badge>
                          )}
                        </div>
                      </div>
                    )}
                    
                    {craftingSummaryData.isOverallSuccess && craftingSummaryData.xpGain > 0 && (
                      <div className="text-sm text-green-600 flex items-center justify-center gap-1">
                        <Sparkles className="w-4 h-4" />
                        +{craftingSummaryData.xpGain} Profession XP
                      </div>
                    )}
                    
                    {!craftingSummaryData.isOverallSuccess && craftingSummaryData.materialsReturned && (
                      <div className="text-sm text-amber-600">
                        {craftingSummaryData.materialsReturned} of materials salvaged
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
          
          <DialogFooter>
            <Button 
              className="bg-amber-600 hover:bg-amber-700"
              onClick={() => {
                setShowCraftingSummary(false);
                setCraftingSummaryData(null);
              }}
            >
              <Check className="w-4 h-4 mr-2" />
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showQuestCompleteDialog} onOpenChange={setShowQuestCompleteDialog}>
        <DialogContent className="bg-amber-50 border-2 border-amber-300 max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-amber-800 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-yellow-500" />
              Complete Quest
            </DialogTitle>
            <DialogDescription className="text-amber-700">
              {completingQuest?.title}
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="p-3 bg-amber-100 rounded-lg border border-amber-200">
              <h4 className="text-sm font-semibold text-amber-800 mb-2">Rewards</h4>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <Coins className="w-5 h-5 text-yellow-600" />
                  <span className="text-amber-900 font-medium">{completingQuest?.rewardGold || 0} gold</span>
                </div>
                <div className="flex items-center gap-2">
                  <Star className="w-5 h-5 text-purple-500" />
                  <span className="text-purple-700 font-medium">{completingQuest?.rewardXp || 0} XP</span>
                </div>
              </div>
            </div>
            
            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-amber-800">Where should the XP go?</h4>
              
              <button
                onClick={() => setSelectedXpDestination('adventure')}
                className={`w-full text-left p-3 rounded-lg border transition-all ${
                  selectedXpDestination === 'adventure' 
                    ? 'bg-blue-100 border-blue-400' 
                    : 'bg-white border-amber-200 hover:border-blue-300'
                }`}
                data-testid="button-xp-adventure"
              >
                <div className="flex items-center justify-between">
                  <span className="text-amber-900 font-medium">Adventure XP</span>
                  {selectedXpDestination === 'adventure' && (
                    <Badge className="bg-blue-500 text-xs">Selected</Badge>
                  )}
                </div>
                <p className="text-xs text-amber-600 mt-1">Add to your character's level progression</p>
              </button>
              
              {professionProgress && (professionProgress as any[]).map((prof: any) => {
                const profId = prof.profession_id || prof.id;
                const profName = prof.professionDetails?.name || prof.name || 'Unknown';
                const profRank = prof.rank || 'Novice';
                const profXp = prof.current_xp || 0;
                
                return (
                  <button
                    key={profId}
                    onClick={() => setSelectedXpDestination(profId)}
                    className={`w-full text-left p-3 rounded-lg border transition-all ${
                      selectedXpDestination === profId 
                        ? 'bg-emerald-100 border-emerald-400' 
                        : 'bg-white border-amber-200 hover:border-emerald-300'
                    }`}
                    data-testid={`button-xp-profession-${profId}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-amber-900 font-medium">{profName}</span>
                      {selectedXpDestination === profId && (
                        <Badge className="bg-emerald-500 text-xs">Selected</Badge>
                      )}
                    </div>
                    <p className="text-xs text-amber-600 mt-1">{profRank} - {profXp} XP</p>
                  </button>
                );
              })}
            </div>
          </div>
          
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setShowQuestCompleteDialog(false);
                setCompletingQuest(null);
              }}
              className="border-amber-300 text-amber-700"
            >
              Cancel
            </Button>
            <Button
              onClick={confirmCompleteQuest}
              disabled={isCompletingQuest}
              className="bg-emerald-600 hover:bg-emerald-500"
              data-testid="button-confirm-complete"
            >
              {isCompletingQuest ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Completing...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 mr-2" />
                  Complete & Claim
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </div>
    </div>
  );
}
