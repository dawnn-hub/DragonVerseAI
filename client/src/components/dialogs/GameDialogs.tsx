import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Coins, Skull, Home } from "lucide-react";

export interface LootItem {
  name: string;
  type: string;
  quantity: number;
  rarity?: string;
}

export interface LootDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  loot: LootItem[];
  onCollect: () => void;
}

export function LootDialog({ open, onOpenChange, loot, onCollect }: LootDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-gradient-to-b from-amber-950 to-stone-950 border-amber-700 max-w-md">
        <DialogHeader>
          <DialogTitle className="text-amber-100 text-xl flex items-center gap-2" style={{ fontFamily: "Cinzel, serif" }}>
            <Coins className="w-5 h-5 text-yellow-400" />
            Treasure Found!
          </DialogTitle>
          <DialogDescription className="text-amber-200/70">
            You open the chest and discover the following:
          </DialogDescription>
        </DialogHeader>
        
        <div className="mt-4 space-y-2">
          {loot.map((item, idx) => (
            <div 
              key={idx}
              data-testid={`loot-item-${idx}`}
              className={`p-3 rounded-lg border flex items-center justify-between ${
                item.rarity === 'rare' ? 'bg-blue-900/30 border-blue-700/50' :
                item.rarity === 'uncommon' ? 'bg-green-900/30 border-green-700/50' :
                item.type === 'currency' ? 'bg-yellow-900/30 border-yellow-700/50' :
                'bg-stone-800/50 border-stone-700/50'
              }`}
            >
              <div>
                <div className={`font-medium ${
                  item.rarity === 'rare' ? 'text-blue-200' :
                  item.rarity === 'uncommon' ? 'text-green-200' :
                  item.type === 'currency' ? 'text-yellow-200' :
                  'text-stone-200'
                }`}>
                  {item.name}
                </div>
                {item.rarity && (
                  <div className="text-xs text-stone-400 capitalize">{item.rarity}</div>
                )}
              </div>
              <div className="text-lg font-bold text-amber-300" data-testid={`loot-quantity-${idx}`}>
                x{item.quantity}
              </div>
            </div>
          ))}
        </div>
        
        <DialogFooter className="gap-2 mt-4">
          <Button 
            variant="outline" 
            className="border-stone-700 text-stone-300"
            onClick={() => onOpenChange(false)}
            data-testid="button-leave-loot"
          >
            Leave It
          </Button>
          <Button 
            className="bg-amber-600 hover:bg-amber-500 text-white"
            onClick={onCollect}
            data-testid="button-collect-loot"
          >
            <Coins className="w-4 h-4 mr-2" />
            Take All
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export interface DefeatDialogProps {
  open: boolean;
  onReturnToInn: () => void;
}

export function DefeatDialog({ open, onReturnToInn }: DefeatDialogProps) {
  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent className="bg-gradient-to-b from-red-950 to-stone-950 border-red-800 max-w-md">
        <DialogHeader>
          <DialogTitle className="text-red-100 text-2xl flex items-center gap-2" style={{ fontFamily: "Cinzel, serif" }}>
            <Skull className="w-6 h-6 text-red-400" />
            Party Defeated
          </DialogTitle>
          <DialogDescription className="text-red-200/70">
            Your party has been vanquished. The darkness claims another group of adventurers...
          </DialogDescription>
        </DialogHeader>
        
        <div className="mt-4 space-y-3">
          <div className="p-4 rounded-lg bg-red-900/30 border border-red-700/50 text-center">
            <p className="text-red-200 text-sm" data-testid="text-defeat-message">
              All party members have fallen in battle. You may return to the Wayward Inn to rest and try again.
            </p>
          </div>
        </div>
        
        <DialogFooter className="gap-2 mt-4">
          <Button 
            className="bg-amber-700 hover:bg-amber-600 text-white w-full"
            onClick={onReturnToInn}
            data-testid="button-return-to-inn-defeat"
          >
            <Home className="w-4 h-4 mr-2" />
            Return to the Wayward Inn
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
