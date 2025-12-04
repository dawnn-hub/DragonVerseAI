import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Book, Search, Sparkles, Skull, Sword, Wand2 } from "lucide-react";
import { getSpells, getMonsters, getMagicItems, type DndSpell, type DndMonster, type DndEquipment } from "@/lib/api";

interface CompendiumProps {
  trigger?: React.ReactNode;
}

export default function Compendium({ trigger }: CompendiumProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedSpell, setSelectedSpell] = useState<DndSpell | null>(null);
  const [selectedMonster, setSelectedMonster] = useState<DndMonster | null>(null);
  const [selectedItem, setSelectedItem] = useState<DndEquipment | null>(null);

  const { data: spells = [], isLoading: loadingSpells } = useQuery({
    queryKey: ['spells', searchTerm],
    queryFn: () => getSpells(searchTerm || undefined, 100),
  });

  const { data: monsters = [], isLoading: loadingMonsters } = useQuery({
    queryKey: ['monsters', searchTerm],
    queryFn: () => getMonsters(searchTerm || undefined, 100),
  });

  const { data: magicItems = [], isLoading: loadingItems } = useQuery({
    queryKey: ['magicItems', searchTerm],
    queryFn: () => getMagicItems(searchTerm || undefined, 100),
  });

  const getSpellLevelText = (level: number | string) => {
    const lvl = typeof level === 'string' ? parseInt(level) : level;
    if (lvl === 0) return "Cantrip";
    return `Level ${lvl}`;
  };

  const formatDescription = (desc: string | string[]) => {
    return Array.isArray(desc) ? desc.join('\n\n') : desc;
  };

  const getAC = (ac: number | { value: number }[]): number => {
    if (typeof ac === 'number') return ac;
    return ac?.[0]?.value || 0;
  };

  return (
    <Dialog>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="outline" size="sm" className="border-[#8B4513]/30 hover:bg-[#8B4513]/10" data-testid="button-open-compendium">
            <Book className="w-4 h-4 mr-2" />
            Compendium
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-4xl h-[80vh] flex flex-col bg-background/95 backdrop-blur border-[#8B4513]/30">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl flex items-center gap-2">
            <Book className="w-6 h-6 text-primary" />
            D&D 5e Compendium
          </DialogTitle>
        </DialogHeader>

        <div className="relative mb-4">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search spells, monsters, items..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10 bg-background/50 border-[#8B4513]/30"
            data-testid="input-compendium-search"
          />
        </div>

        <Tabs defaultValue="spells" className="flex-1 flex flex-col overflow-hidden">
          <TabsList className="grid w-full grid-cols-3 bg-background/50">
            <TabsTrigger value="spells" className="flex items-center gap-2" data-testid="tab-spells">
              <Wand2 className="w-4 h-4" />
              Spells ({spells.length})
            </TabsTrigger>
            <TabsTrigger value="monsters" className="flex items-center gap-2" data-testid="tab-monsters">
              <Skull className="w-4 h-4" />
              Monsters ({monsters.length})
            </TabsTrigger>
            <TabsTrigger value="items" className="flex items-center gap-2" data-testid="tab-items">
              <Sparkles className="w-4 h-4" />
              Magic Items ({magicItems.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="spells" className="flex-1 overflow-hidden mt-4">
            <div className="grid grid-cols-2 gap-4 h-full">
              <ScrollArea className="h-[50vh] pr-4">
                {loadingSpells ? (
                  <div className="text-center text-muted-foreground py-8">Loading spells...</div>
                ) : spells.length === 0 ? (
                  <div className="text-center text-muted-foreground py-8">No spells found</div>
                ) : (
                  <div className="space-y-2">
                    {spells.map((spell) => (
                      <Card
                        key={spell.slug || spell.index || spell.name}
                        className={`p-3 cursor-pointer transition-all hover:bg-primary/10 ${
                          selectedSpell?.name === spell.name ? 'ring-2 ring-primary bg-primary/5' : ''
                        }`}
                        onClick={() => setSelectedSpell(spell)}
                        data-testid={`spell-card-${spell.slug || spell.index}`}
                      >
                        <div className="flex justify-between items-start">
                          <div>
                            <h4 className="font-serif font-bold">{spell.name}</h4>
                            <p className="text-xs text-muted-foreground">{spell.school}</p>
                          </div>
                          <Badge variant="outline" className="text-xs">
                            {getSpellLevelText(spell.level)}
                          </Badge>
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </ScrollArea>

              <ScrollArea className="h-[50vh] pr-4 border-l border-[#8B4513]/20 pl-4">
                {selectedSpell ? (
                  <div className="space-y-4">
                    <div>
                      <h3 className="font-display text-xl">{selectedSpell.name}</h3>
                      <p className="text-sm text-muted-foreground italic">
                        {getSpellLevelText(selectedSpell.level)} {selectedSpell.school}
                        {selectedSpell.ritual && " (Ritual)"}
                      </p>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <div><strong>Casting Time:</strong> {selectedSpell.casting_time}</div>
                      <div><strong>Range:</strong> {selectedSpell.range}</div>
                      <div><strong>Components:</strong> {Array.isArray(selectedSpell.components) ? selectedSpell.components.join(', ') : selectedSpell.components}</div>
                      <div><strong>Duration:</strong> {selectedSpell.duration}{selectedSpell.concentration && ' (C)'}</div>
                    </div>

                    <div className="text-sm leading-relaxed whitespace-pre-wrap">
                      {formatDescription(selectedSpell.desc)}
                    </div>

                    {selectedSpell.higher_level && (
                      <div className="text-sm">
                        <strong>At Higher Levels:</strong> {formatDescription(selectedSpell.higher_level)}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center text-muted-foreground py-8">
                    Select a spell to view details
                  </div>
                )}
              </ScrollArea>
            </div>
          </TabsContent>

          <TabsContent value="monsters" className="flex-1 overflow-hidden mt-4">
            <div className="grid grid-cols-2 gap-4 h-full">
              <ScrollArea className="h-[50vh] pr-4">
                {loadingMonsters ? (
                  <div className="text-center text-muted-foreground py-8">Loading monsters...</div>
                ) : monsters.length === 0 ? (
                  <div className="text-center text-muted-foreground py-8">No monsters found</div>
                ) : (
                  <div className="space-y-2">
                    {monsters.map((monster) => (
                      <Card
                        key={monster.slug || monster.index || monster.name}
                        className={`p-3 cursor-pointer transition-all hover:bg-primary/10 ${
                          selectedMonster?.name === monster.name ? 'ring-2 ring-primary bg-primary/5' : ''
                        }`}
                        onClick={() => setSelectedMonster(monster)}
                        data-testid={`monster-card-${monster.slug || monster.index}`}
                      >
                        <div className="flex justify-between items-start">
                          <div>
                            <h4 className="font-serif font-bold">{monster.name}</h4>
                            <p className="text-xs text-muted-foreground">{monster.size} {monster.type}</p>
                          </div>
                          <Badge variant="outline" className="text-xs">
                            CR {monster.challenge_rating}
                          </Badge>
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </ScrollArea>

              <ScrollArea className="h-[50vh] pr-4 border-l border-[#8B4513]/20 pl-4">
                {selectedMonster ? (
                  <div className="space-y-4">
                    <div>
                      <h3 className="font-display text-xl">{selectedMonster.name}</h3>
                      <p className="text-sm text-muted-foreground italic">
                        {selectedMonster.size} {selectedMonster.type}, {selectedMonster.alignment}
                      </p>
                    </div>
                    
                    <div className="grid grid-cols-3 gap-2 text-sm">
                      <div><strong>AC:</strong> {getAC(selectedMonster.armor_class)}</div>
                      <div><strong>HP:</strong> {selectedMonster.hit_points}</div>
                      <div><strong>CR:</strong> {selectedMonster.challenge_rating}</div>
                    </div>

                    <div className="grid grid-cols-6 gap-1 text-center text-sm bg-background/50 p-2 rounded">
                      <div><div className="font-bold">STR</div><div>{selectedMonster.strength}</div></div>
                      <div><div className="font-bold">DEX</div><div>{selectedMonster.dexterity}</div></div>
                      <div><div className="font-bold">CON</div><div>{selectedMonster.constitution}</div></div>
                      <div><div className="font-bold">INT</div><div>{selectedMonster.intelligence}</div></div>
                      <div><div className="font-bold">WIS</div><div>{selectedMonster.wisdom}</div></div>
                      <div><div className="font-bold">CHA</div><div>{selectedMonster.charisma}</div></div>
                    </div>

                    {selectedMonster.special_abilities && selectedMonster.special_abilities.length > 0 && (
                      <div>
                        <h4 className="font-bold text-sm mb-2">Special Abilities</h4>
                        <div className="space-y-2 text-sm">
                          {selectedMonster.special_abilities.map((ability: any, i: number) => (
                            <div key={i}>
                              <strong>{ability.name}.</strong> {ability.desc}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {selectedMonster.actions && selectedMonster.actions.length > 0 && (
                      <div>
                        <h4 className="font-bold text-sm mb-2">Actions</h4>
                        <div className="space-y-2 text-sm">
                          {selectedMonster.actions.map((action: any, i: number) => (
                            <div key={i}>
                              <strong>{action.name}.</strong> {action.desc}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center text-muted-foreground py-8">
                    Select a monster to view details
                  </div>
                )}
              </ScrollArea>
            </div>
          </TabsContent>

          <TabsContent value="items" className="flex-1 overflow-hidden mt-4">
            <div className="grid grid-cols-2 gap-4 h-full">
              <ScrollArea className="h-[50vh] pr-4">
                {loadingItems ? (
                  <div className="text-center text-muted-foreground py-8">Loading magic items...</div>
                ) : magicItems.length === 0 ? (
                  <div className="text-center text-muted-foreground py-8">No magic items found</div>
                ) : (
                  <div className="space-y-2">
                    {magicItems.map((item) => (
                      <Card
                        key={item.slug || item.index || item.name}
                        className={`p-3 cursor-pointer transition-all hover:bg-primary/10 ${
                          selectedItem?.name === item.name ? 'ring-2 ring-primary bg-primary/5' : ''
                        }`}
                        onClick={() => setSelectedItem(item)}
                        data-testid={`item-card-${item.slug || item.index}`}
                      >
                        <h4 className="font-serif font-bold">{item.name}</h4>
                      </Card>
                    ))}
                  </div>
                )}
              </ScrollArea>

              <ScrollArea className="h-[50vh] pr-4 border-l border-[#8B4513]/20 pl-4">
                {selectedItem ? (
                  <div className="space-y-4">
                    <h3 className="font-display text-xl">{selectedItem.name}</h3>
                    
                    {selectedItem.desc && (
                      <div className="text-sm leading-relaxed whitespace-pre-wrap">
                        {formatDescription(selectedItem.desc)}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center text-muted-foreground py-8">
                    Select an item to view details
                  </div>
                )}
              </ScrollArea>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
