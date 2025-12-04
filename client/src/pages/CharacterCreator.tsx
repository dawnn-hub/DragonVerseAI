import { useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ChevronRight, ChevronLeft, Save, Shield, Sword, Brain, Hand } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useMutation } from "@tanstack/react-query";
import { createCharacter } from "@/lib/api";

// Generated Assets
import humanImg from "@assets/generated_images/portrait_of_a_human_ranger..png";
import elfImg from "@assets/generated_images/portrait_of_an_elf_wizard..png";
import dwarfImg from "@assets/generated_images/portrait_of_a_dwarf_warrior..png";
import halflingImg from "@assets/generated_images/portrait_of_a_halfling_rogue..png";
import dragonbornImg from "@assets/generated_images/portrait_of_a_dragonborn_paladin..png";
import gnomeImg from "@assets/generated_images/portrait_of_a_gnome_artificer..png";
import tieflingImg from "@assets/generated_images/portrait_of_a_tiefling_warlock..png";
import orcImg from "@assets/generated_images/portrait_of_a_half-orc_barbarian..png";
import goliathImg from "@assets/generated_images/portrait_of_a_goliath_fighter..png";
import aasimarImg from "@assets/generated_images/portrait_of_an_aasimar_cleric..png";

// Mock Data for 5e - Expanded based on D&D Beyond
const RACES = [
  { 
    id: "human", 
    name: "Human", 
    traits: "Resourceful, Skillful, Versatile", 
    details: "+1 to all Ability Scores, Extra Language",
    speed: "30ft",
    image: humanImg
  },
  { 
    id: "elf", 
    name: "Elf", 
    traits: "Darkvision, Fey Ancestry, Keen Senses, Trance", 
    details: "+2 Dex, Perception proficiency",
    speed: "30ft",
    image: elfImg
  },
  { 
    id: "dwarf", 
    name: "Dwarf", 
    traits: "Darkvision, Dwarven Resilience, Stonecunning", 
    details: "+2 Con, Poison Resistance",
    speed: "25ft",
    image: dwarfImg
  },
  { 
    id: "halfling", 
    name: "Halfling", 
    traits: "Lucky, Brave, Halfling Nimbleness", 
    details: "+2 Dex, Reroll 1s on d20",
    speed: "25ft",
    image: halflingImg
  },
  { 
    id: "dragonborn", 
    name: "Dragonborn", 
    traits: "Breath Weapon, Damage Resistance", 
    details: "+2 Str, +1 Cha, Draconic Ancestry",
    speed: "30ft",
    image: dragonbornImg
  },
  { 
    id: "gnome", 
    name: "Gnome", 
    traits: "Darkvision, Gnome Cunning", 
    details: "+2 Int, Adv. on Int/Wis/Cha saves vs Magic",
    speed: "25ft",
    image: gnomeImg
  },
  { 
    id: "tiefling", 
    name: "Tiefling", 
    traits: "Darkvision, Hellish Resistance, Infernal Legacy", 
    details: "+2 Cha, +1 Int, Fire Resistance",
    speed: "30ft",
    image: tieflingImg
  },
  { 
    id: "orc", 
    name: "Orc", 
    traits: "Adrenaline Rush, Darkvision, Relentless Endurance", 
    details: "+2 Str, +1 Con, Powerful Build",
    speed: "30ft",
    image: orcImg
  },
  { 
    id: "goliath", 
    name: "Goliath", 
    traits: "Stone's Endurance, Powerful Build, Mountain Born", 
    details: "+2 Str, +1 Con, Athletics proficiency",
    speed: "30ft",
    image: goliathImg
  },
  { 
    id: "aasimar", 
    name: "Aasimar", 
    traits: "Darkvision, Celestial Resistance, Healing Hands", 
    details: "+2 Cha, Light Bearer",
    speed: "30ft",
    image: aasimarImg
  }
];

const CLASSES = [
  { id: "fighter", name: "Fighter", hitDie: "d10", primary: "Strength or Dexterity" },
  { id: "wizard", name: "Wizard", hitDie: "d6", primary: "Intelligence" },
  { id: "rogue", name: "Rogue", hitDie: "d8", primary: "Dexterity" },
  { id: "cleric", name: "Cleric", hitDie: "d8", primary: "Wisdom" },
];

export default function CharacterCreator() {
  const [step, setStep] = useState(1);
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  
  const [formData, setFormData] = useState({
    name: "",
    race: "",
    class: "",
    str: 10,
    dex: 10,
    con: 10,
    int: 10,
    wis: 10,
    cha: 10,
  });

  const createCharacterMutation = useMutation({
    mutationFn: createCharacter,
    onSuccess: (character) => {
      toast({
        title: "Character Created!",
        description: `${character.name} the ${CLASSES.find(c => c.id === character.class)?.name || 'Adventurer'} is ready.`,
      });
      localStorage.setItem('currentCharacterId', character.id);
      setLocation("/game");
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to create character. Please try again.",
        variant: "destructive",
      });
    },
  });

  const updateField = (field: string, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSave = () => {
    createCharacterMutation.mutate({
      name: formData.name,
      race: formData.race,
      class: formData.class,
      str: formData.str,
      dex: formData.dex,
      con: formData.con,
      int: formData.int,
      wis: formData.wis,
      cha: formData.cha,
      userId: null,
    });
  };

  return (
    <div className="min-h-screen p-8 flex items-center justify-center">
      <Card className="parchment w-full max-w-4xl shadow-2xl min-h-[600px] flex flex-col">
        <CardHeader className="border-b border-[#8B4513]/20 pb-4">
          <div className="flex justify-between items-center">
            <CardTitle className="text-3xl font-display text-primary-foreground">Character Creator</CardTitle>
            <div className="flex items-center gap-2 text-sm text-muted-foreground font-serif">
              <span className={step >= 1 ? "text-primary font-bold" : ""}>1. Origin</span>
              <ChevronRight className="w-4 h-4" />
              <span className={step >= 2 ? "text-primary font-bold" : ""}>2. Class</span>
              <ChevronRight className="w-4 h-4" />
              <span className={step >= 3 ? "text-primary font-bold" : ""}>3. Abilities</span>
              <ChevronRight className="w-4 h-4" />
              <span className={step >= 4 ? "text-primary font-bold" : ""}>4. Review</span>
            </div>
          </div>
        </CardHeader>

        <CardContent className="flex-1 p-8">
          {step === 1 && (
            <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-500">
              <div className="space-y-2">
                <Label htmlFor="name" className="text-lg font-serif">Character Name</Label>
                <Input 
                  id="name" 
                  data-testid="input-character-name"
                  value={formData.name}
                  onChange={(e) => updateField("name", e.target.value)}
                  className="bg-background/50 border-[#8B4513]/30 font-display text-xl h-12"
                  placeholder="e.g. Aragorn II"
                />
              </div>

              <div className="space-y-4">
                <Label className="text-lg font-serif">Choose Race</Label>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 h-[500px] overflow-y-auto pr-4 custom-scrollbar">
                  {RACES.map(race => (
                    <div 
                      key={race.id}
                      data-testid={`select-race-${race.id}`}
                      onClick={() => updateField("race", race.id)}
                      className={`
                        cursor-pointer rounded-xl border-2 transition-all relative overflow-hidden group flex flex-col h-full
                        ${formData.race === race.id 
                          ? "border-primary ring-2 ring-primary/50 bg-card/90" 
                          : "border-[#8B4513]/20 hover:border-[#8B4513]/50 bg-card/60 hover:bg-card/80"}
                      `}
                    >
                      <div className="h-40 w-full overflow-hidden relative bg-neutral-900">
                        <img 
                          src={race.image} 
                          alt={race.name}
                          className="w-full h-full object-cover object-top transition-transform duration-700 group-hover:scale-110 block"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent flex items-end p-4">
                          <div className="w-full flex justify-between items-end">
                            <h3 className="font-bold font-display text-2xl text-white drop-shadow-[0_2px_2px_rgba(0,0,0,0.8)] tracking-wide">
                              {race.name}
                            </h3>
                            <span className="text-xs font-mono bg-black/70 text-white px-2 py-1 rounded border border-white/20 backdrop-blur-sm shadow-sm">
                              {race.speed}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="p-4 space-y-3 flex-1 flex flex-col bg-card/80">
                        <div className="space-y-1">
                           <span className="text-xs uppercase tracking-wider text-black font-extrabold opacity-70">Key Details</span>
                           <p className="text-sm font-bold text-black">{race.details}</p>
                        </div>
                        
                        <div className="space-y-1 flex-1">
                           <span className="text-xs uppercase tracking-wider text-black font-extrabold opacity-70">Racial Traits</span>
                           <p className="text-sm text-black font-medium leading-relaxed">{race.traits}</p>
                        </div>
                      </div>
                      
                      {formData.race === race.id && (
                        <div className="absolute top-2 right-2 bg-primary text-primary-foreground rounded-full p-1 shadow-lg animate-in zoom-in duration-300">
                          <ChevronRight className="w-4 h-4" />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-500">
               <div className="space-y-2">
                <Label className="text-lg font-serif">Choose Class</Label>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {CLASSES.map(cls => (
                    <div 
                      key={cls.id}
                      data-testid={`select-class-${cls.id}`}
                      onClick={() => updateField("class", cls.id)}
                      className={`
                        cursor-pointer p-4 rounded-lg border-2 transition-all flex items-center gap-4
                        ${formData.class === cls.id 
                          ? "border-primary bg-primary/10 shadow-[0_0_15px_rgba(212,175,55,0.2)]" 
                          : "border-[#8B4513]/20 hover:border-[#8B4513]/50 bg-background/30"}
                      `}
                    >
                      <div className="w-12 h-12 rounded-full bg-background/50 flex items-center justify-center border border-[#8B4513]/30">
                        {cls.id === 'fighter' && <Sword className="w-6 h-6 text-muted-foreground" />}
                        {cls.id === 'wizard' && <Brain className="w-6 h-6 text-muted-foreground" />}
                        {cls.id === 'cleric' && <Shield className="w-6 h-6 text-muted-foreground" />}
                        {cls.id === 'rogue' && <Hand className="w-6 h-6 text-muted-foreground" />}
                      </div>
                      <div>
                        <h3 className="font-bold font-serif text-lg">{cls.name}</h3>
                        <p className="text-xs text-muted-foreground">Hit Die: {cls.hitDie} • Primary: {cls.primary}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-500">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="space-y-4">
                  <h3 className="font-serif font-bold text-xl border-b border-[#8B4513]/20 pb-2">Physical</h3>
                  {['str', 'dex', 'con'].map((stat) => (
                    <div key={stat} className="flex items-center justify-between">
                      <Label className="font-serif uppercase w-12">{stat}</Label>
                      <div className="flex items-center gap-4">
                        <Button 
                          variant="outline" size="icon" 
                          data-testid={`decrease-${stat}`}
                          onClick={() => updateField(stat, Math.max(8, formData[stat as keyof typeof formData] as number - 1))}
                          className="h-8 w-8 rounded-full border-[#8B4513]/30"
                        >-</Button>
                        <span data-testid={`stat-${stat}`} className="font-display text-2xl w-8 text-center">{formData[stat as keyof typeof formData]}</span>
                        <Button 
                          variant="outline" size="icon"
                          data-testid={`increase-${stat}`}
                          onClick={() => updateField(stat, Math.min(20, formData[stat as keyof typeof formData] as number + 1))}
                          className="h-8 w-8 rounded-full border-[#8B4513]/30"
                        >+</Button>
                      </div>
                      <span className="w-12 text-right text-sm text-muted-foreground">
                        {Math.floor(((formData[stat as keyof typeof formData] as number) - 10) / 2) > 0 ? '+' : ''}
                        {Math.floor(((formData[stat as keyof typeof formData] as number) - 10) / 2)}
                      </span>
                    </div>
                  ))}
                </div>
                
                <div className="space-y-4">
                  <h3 className="font-serif font-bold text-xl border-b border-[#8B4513]/20 pb-2">Mental</h3>
                  {['int', 'wis', 'cha'].map((stat) => (
                    <div key={stat} className="flex items-center justify-between">
                      <Label className="font-serif uppercase w-12">{stat}</Label>
                      <div className="flex items-center gap-4">
                        <Button 
                          variant="outline" size="icon" 
                          data-testid={`decrease-${stat}`}
                          onClick={() => updateField(stat, Math.max(8, formData[stat as keyof typeof formData] as number - 1))}
                          className="h-8 w-8 rounded-full border-[#8B4513]/30"
                        >-</Button>
                        <span data-testid={`stat-${stat}`} className="font-display text-2xl w-8 text-center">{formData[stat as keyof typeof formData]}</span>
                        <Button 
                          variant="outline" size="icon"
                          data-testid={`increase-${stat}`}
                          onClick={() => updateField(stat, Math.min(20, formData[stat as keyof typeof formData] as number + 1))}
                          className="h-8 w-8 rounded-full border-[#8B4513]/30"
                        >+</Button>
                      </div>
                      <span className="w-12 text-right text-sm text-muted-foreground">
                        {Math.floor(((formData[stat as keyof typeof formData] as number) - 10) / 2) > 0 ? '+' : ''}
                        {Math.floor(((formData[stat as keyof typeof formData] as number) - 10) / 2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-500 text-center">
              <h3 className="text-2xl font-display">Hail, {formData.name}!</h3>
              <p className="text-muted-foreground font-serif">
                You are a {RACES.find(r => r.id === formData.race)?.name} {CLASSES.find(c => c.id === formData.class)?.name}.
              </p>
              
              <div className="bg-background/30 p-6 rounded-lg border border-[#8B4513]/20 max-w-md mx-auto">
                <div className="grid grid-cols-3 gap-4">
                  {['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'].map(stat => (
                    <div key={stat} className="flex flex-col items-center">
                      <span className="text-xs font-serif font-bold text-muted-foreground">{stat}</span>
                      <span data-testid={`final-${stat.toLowerCase()}`} className="text-xl font-display">{formData[stat.toLowerCase() as keyof typeof formData]}</span>
                    </div>
                  ))}
                </div>
              </div>

              <p className="text-sm text-muted-foreground italic">
                "Your adventure is about to begin..."
              </p>
            </div>
          )}
        </CardContent>

        <div className="p-8 pt-0 flex justify-between">
          <Button 
            variant="outline" 
            data-testid="button-back"
            onClick={() => setStep(s => Math.max(1, s - 1))}
            disabled={step === 1}
            className="border-[#8B4513]/30 hover:bg-[#8B4513]/10"
          >
            <ChevronLeft className="w-4 h-4 mr-2" /> Back
          </Button>
          
          {step < 4 ? (
            <Button 
              data-testid="button-next"
              onClick={() => setStep(s => Math.min(4, s + 1))}
              className="bg-primary text-primary-foreground hover:bg-primary/90"
            >
              Next <ChevronRight className="w-4 h-4 ml-2" />
            </Button>
          ) : (
            <Button 
              data-testid="button-save-character"
              onClick={handleSave}
              disabled={createCharacterMutation.isPending}
              className="bg-green-700 text-white hover:bg-green-800"
            >
              {createCharacterMutation.isPending ? "Creating..." : "Start Adventure"} <Save className="w-4 h-4 ml-2" />
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
