import { useRef, useEffect } from 'react';
import {
  Sword,
  Sparkles,
  Target,
  Heart,
  MapPin,
  ChevronRight,
  Coins,
  Scroll,
  Shield,
  Skull,
  Zap,
  AlertTriangle
} from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';

interface LogEntry {
  id: string;
  message: string;
  type: 'combat' | 'discovery' | 'quest' | 'loot' | 'rest' | 'exploration' | 'system' | 'damage' | 'heal' | 'death';
  timestamp: number;
  details?: {
    damage?: number;
    healing?: number;
    attacker?: string;
    defender?: string;
    isCritical?: boolean;
    isMiss?: boolean;
  };
}

interface CombatLogPanelProps {
  entries: LogEntry[];
  maxVisible?: number;
  expanded?: boolean;
  onToggleExpand?: () => void;
}

const LOG_ICONS: Record<string, React.ElementType> = {
  combat: Sword,
  discovery: Sparkles,
  quest: Target,
  loot: Coins,
  rest: Heart,
  exploration: MapPin,
  system: Scroll,
  damage: Zap,
  heal: Heart,
  death: Skull
};

const LOG_STYLES: Record<string, { bg: string; border: string; text: string; icon: string }> = {
  combat: {
    bg: 'from-red-950/80 to-red-900/60',
    border: 'border-red-700/40',
    text: 'text-red-200',
    icon: 'text-red-400'
  },
  damage: {
    bg: 'from-orange-950/80 to-orange-900/60',
    border: 'border-orange-700/40',
    text: 'text-orange-200',
    icon: 'text-orange-400'
  },
  heal: {
    bg: 'from-emerald-950/80 to-emerald-900/60',
    border: 'border-emerald-700/40',
    text: 'text-emerald-200',
    icon: 'text-emerald-400'
  },
  death: {
    bg: 'from-gray-950/90 to-gray-900/70',
    border: 'border-gray-600/50',
    text: 'text-gray-300',
    icon: 'text-gray-400'
  },
  discovery: {
    bg: 'from-amber-950/80 to-amber-900/60',
    border: 'border-amber-700/40',
    text: 'text-amber-200',
    icon: 'text-amber-400'
  },
  quest: {
    bg: 'from-purple-950/80 to-purple-900/60',
    border: 'border-purple-700/40',
    text: 'text-purple-200',
    icon: 'text-purple-400'
  },
  loot: {
    bg: 'from-yellow-950/80 to-yellow-900/60',
    border: 'border-yellow-700/40',
    text: 'text-yellow-200',
    icon: 'text-yellow-400'
  },
  rest: {
    bg: 'from-blue-950/80 to-blue-900/60',
    border: 'border-blue-700/40',
    text: 'text-blue-200',
    icon: 'text-blue-400'
  },
  exploration: {
    bg: 'from-green-950/80 to-green-900/60',
    border: 'border-green-700/40',
    text: 'text-green-200',
    icon: 'text-green-400'
  },
  system: {
    bg: 'from-stone-900/80 to-stone-800/60',
    border: 'border-stone-600/40',
    text: 'text-stone-300',
    icon: 'text-stone-400'
  }
};

function LogEntryItem({ entry, index, total }: { entry: LogEntry; index: number; total: number }) {
  const style = LOG_STYLES[entry.type] || LOG_STYLES.system;
  const Icon = LOG_ICONS[entry.type] || ChevronRight;
  const opacity = Math.max(0.5, 1 - (index / total) * 0.4);
  
  return (
    <div
      className={`group flex items-start gap-2 px-3 py-2 rounded-lg bg-gradient-to-r ${style.bg} border ${style.border} backdrop-blur-sm transition-all duration-300 hover:scale-[1.02] hover:shadow-lg`}
      style={{ opacity }}
      data-testid={`log-entry-${entry.id}`}
    >
      <div className={`mt-0.5 w-5 h-5 rounded-full bg-black/30 flex items-center justify-center flex-shrink-0`}>
        <Icon className={`w-3 h-3 ${style.icon}`} />
      </div>
      
      <div className="flex-1 min-w-0">
        <p className={`text-sm ${style.text} leading-relaxed`}>
          {entry.details?.isCritical && (
            <span className="text-yellow-400 font-bold mr-1">CRITICAL!</span>
          )}
          {entry.details?.isMiss && (
            <span className="text-gray-400 italic mr-1">Miss!</span>
          )}
          {entry.message}
        </p>
        
        {entry.details?.damage !== undefined && entry.details.damage > 0 && (
          <div className="flex items-center gap-1 mt-0.5">
            <Zap className="w-3 h-3 text-orange-400" />
            <span className="text-xs text-orange-300 font-bold">{entry.details.damage} damage</span>
          </div>
        )}
        
        {entry.details?.healing !== undefined && entry.details.healing > 0 && (
          <div className="flex items-center gap-1 mt-0.5">
            <Heart className="w-3 h-3 text-emerald-400" />
            <span className="text-xs text-emerald-300 font-bold">+{entry.details.healing} HP</span>
          </div>
        )}
      </div>
      
      <div className="text-[10px] text-gray-500 font-mono flex-shrink-0">
        {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      </div>
    </div>
  );
}

export function CombatLogPanel({ entries, maxVisible = 6, expanded = false, onToggleExpand }: CombatLogPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const visibleEntries = expanded ? entries.slice(-20) : entries.slice(-maxVisible);
  
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [entries.length]);
  
  if (entries.length === 0) return null;
  
  return (
    <div 
      className={`absolute ${expanded ? 'bottom-24 left-4 right-1/2 max-w-lg' : 'bottom-24 left-4 max-w-sm'} z-30 pointer-events-auto`}
      data-testid="combat-log-panel"
    >
      <div className="relative">
        <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-stone-900/80 to-black/70 rounded-xl backdrop-blur-md" />
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI2MCIgaGVpZ2h0PSI2MCI+CjxwYXR0ZXJuIGlkPSJwIiB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHBhdHRlcm5Vbml0cz0idXNlclNwYWNlT25Vc2UiPgo8cGF0aCBkPSJNMzAgMCBMNjAgMzAgTDMwIDYwIEwwIDMwIFoiIGZpbGw9Im5vbmUiIHN0cm9rZT0icmdiYSgyNTUsMjU1LDI1NSwwLjAyKSIgc3Ryb2tlLXdpZHRoPSIxIi8+CjwvcGF0dGVybj4KPHJlY3Qgd2lkdGg9IjEwMCUiIGhlaWdodD0iMTAwJSIgZmlsbD0idXJsKCNwKSIvPgo8L3N2Zz4=')] opacity-50 rounded-xl" />
        <div className="absolute inset-[1px] rounded-xl border border-amber-700/20" />
        
        <div className="absolute top-0 left-0 w-6 h-6">
          <svg viewBox="0 0 24 24" className="w-full h-full text-amber-600/40">
            <path d="M0 0 L24 0 L24 4 L4 4 L4 24 L0 24 Z" fill="currentColor" />
          </svg>
        </div>
        <div className="absolute top-0 right-0 w-6 h-6">
          <svg viewBox="0 0 24 24" className="w-full h-full text-amber-600/40">
            <path d="M24 0 L0 0 L0 4 L20 4 L20 24 L24 24 Z" fill="currentColor" />
          </svg>
        </div>
        <div className="absolute bottom-0 left-0 w-6 h-6">
          <svg viewBox="0 0 24 24" className="w-full h-full text-amber-600/40">
            <path d="M0 24 L24 24 L24 20 L4 20 L4 0 L0 0 Z" fill="currentColor" />
          </svg>
        </div>
        <div className="absolute bottom-0 right-0 w-6 h-6">
          <svg viewBox="0 0 24 24" className="w-full h-full text-amber-600/40">
            <path d="M24 24 L0 24 L0 20 L20 20 L20 0 L24 0 Z" fill="currentColor" />
          </svg>
        </div>
        
        <div className="relative p-3">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Scroll className="w-4 h-4 text-amber-400" />
              <span className="text-xs font-medium text-amber-300 uppercase tracking-wider">Adventure Log</span>
            </div>
            {onToggleExpand && (
              <button 
                className="text-[10px] text-amber-400/70 hover:text-amber-300 transition-colors"
                onClick={onToggleExpand}
              >
                {expanded ? 'Collapse' : 'Expand'}
              </button>
            )}
          </div>
          
          <div 
            ref={scrollRef}
            className={`space-y-1.5 ${expanded ? 'max-h-80' : 'max-h-48'} overflow-y-auto scrollbar-thin scrollbar-thumb-amber-800/50 scrollbar-track-transparent`}
          >
            {visibleEntries.map((entry, idx) => (
              <LogEntryItem 
                key={entry.id} 
                entry={entry} 
                index={idx} 
                total={visibleEntries.length} 
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default CombatLogPanel;
