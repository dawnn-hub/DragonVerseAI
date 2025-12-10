import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface TurnProgressWheelProps {
  isVisible: boolean;
  currentTurn: {
    name: string;
    type: 'enemy' | 'companion' | 'player';
    portraitUrl?: string;
  } | null;
  actionMessage?: string;
  progress?: number;
  onComplete?: () => void;
}

export function TurnProgressWheel({
  isVisible,
  currentTurn,
  actionMessage,
  progress = 0,
  onComplete
}: TurnProgressWheelProps) {
  const [displayProgress, setDisplayProgress] = useState(0);

  useEffect(() => {
    if (progress > displayProgress) {
      const interval = setInterval(() => {
        setDisplayProgress(prev => {
          if (prev >= progress) {
            clearInterval(interval);
            return progress;
          }
          return prev + 2;
        });
      }, 30);
      return () => clearInterval(interval);
    } else if (progress < displayProgress) {
      setDisplayProgress(progress);
    }
  }, [progress, displayProgress]);

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'enemy': return '#dc2626';
      case 'companion': return '#22c55e';
      case 'player': return '#3b82f6';
      default: return '#6b7280';
    }
  };

  const getTypeLabel = (type: string) => {
    switch (type) {
      case 'enemy': return 'Enemy Turn';
      case 'companion': return 'Ally Turn';
      case 'player': return 'Your Turn';
      default: return 'Turn';
    }
  };

  const circumference = 2 * Math.PI * 45;
  const strokeDashoffset = circumference - (displayProgress / 100) * circumference;

  return (
    <AnimatePresence>
      {isVisible && currentTurn && (
        <motion.div
          initial={{ opacity: 0, scale: 0.8, y: -20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.8, y: -20 }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50"
          data-testid="turn-progress-wheel"
        >
          <div 
            className="relative bg-gray-900/95 backdrop-blur-sm rounded-2xl p-4 shadow-2xl border-2"
            style={{ borderColor: getTypeColor(currentTurn.type) }}
          >
            <div className="flex items-center gap-4">
              <div className="relative w-24 h-24">
                <svg className="w-24 h-24 -rotate-90" viewBox="0 0 100 100">
                  <circle
                    cx="50"
                    cy="50"
                    r="45"
                    fill="none"
                    stroke="#374151"
                    strokeWidth="6"
                  />
                  <motion.circle
                    cx="50"
                    cy="50"
                    r="45"
                    fill="none"
                    stroke={getTypeColor(currentTurn.type)}
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    initial={{ strokeDashoffset: circumference }}
                    animate={{ strokeDashoffset }}
                    transition={{ duration: 0.3 }}
                  />
                </svg>
                
                <div className="absolute inset-0 flex items-center justify-center">
                  {currentTurn.portraitUrl ? (
                    <img 
                      src={currentTurn.portraitUrl} 
                      alt={currentTurn.name}
                      className="w-16 h-16 rounded-full object-cover border-2"
                      style={{ borderColor: getTypeColor(currentTurn.type) }}
                    />
                  ) : (
                    <div 
                      className="w-16 h-16 rounded-full flex items-center justify-center text-2xl font-bold text-white"
                      style={{ backgroundColor: getTypeColor(currentTurn.type) }}
                    >
                      {currentTurn.name.charAt(0).toUpperCase()}
                    </div>
                  )}
                </div>

                <motion.div
                  className="absolute inset-0"
                  animate={{ rotate: 360 }}
                  transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
                >
                  <div 
                    className="absolute top-0 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full"
                    style={{ backgroundColor: getTypeColor(currentTurn.type) }}
                  />
                </motion.div>
              </div>

              <div className="flex flex-col min-w-[200px]">
                <span 
                  className="text-xs uppercase tracking-wider font-semibold"
                  style={{ color: getTypeColor(currentTurn.type) }}
                >
                  {getTypeLabel(currentTurn.type)}
                </span>
                <span className="text-white text-xl font-bold truncate max-w-[200px]">
                  {currentTurn.name}
                </span>
                {actionMessage && (
                  <motion.span 
                    key={actionMessage}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="text-gray-300 text-sm mt-1 truncate max-w-[200px]"
                  >
                    {actionMessage}
                  </motion.span>
                )}
              </div>
            </div>

            <div 
              className="absolute bottom-0 left-0 right-0 h-1 rounded-b-2xl overflow-hidden"
              style={{ backgroundColor: '#374151' }}
            >
              <motion.div
                className="h-full"
                style={{ 
                  backgroundColor: getTypeColor(currentTurn.type),
                  width: `${displayProgress}%`
                }}
                transition={{ duration: 0.1 }}
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface TurnOrderDisplayProps {
  turnOrder: { id: string; type: 'player' | 'enemy' | 'companion'; initiative: number; name?: string }[];
  currentTurnIndex: number;
}

export function TurnOrderDisplay({ turnOrder, currentTurnIndex }: TurnOrderDisplayProps) {
  const getTypeColor = (type: string) => {
    switch (type) {
      case 'enemy': return 'bg-red-600 border-red-400';
      case 'companion': return 'bg-green-600 border-green-400';
      case 'player': return 'bg-blue-600 border-blue-400';
      default: return 'bg-gray-600 border-gray-400';
    }
  };

  return (
    <div 
      className="fixed left-4 top-1/2 -translate-y-1/2 z-40 bg-gray-900/90 backdrop-blur-sm rounded-xl p-3 shadow-xl border border-gray-700"
      data-testid="turn-order-display"
    >
      <h3 className="text-xs uppercase tracking-wider text-gray-400 mb-2 font-semibold">
        Initiative Order
      </h3>
      <div className="flex flex-col gap-2">
        {turnOrder.map((turn, index) => (
          <motion.div
            key={turn.id}
            initial={{ opacity: 0, x: -10 }}
            animate={{ 
              opacity: 1, 
              x: 0,
              scale: index === currentTurnIndex ? 1.1 : 1
            }}
            className={`
              flex items-center gap-2 px-2 py-1.5 rounded-lg transition-all
              ${index === currentTurnIndex ? 'ring-2 ring-white ring-offset-2 ring-offset-gray-900' : ''}
            `}
          >
            <div 
              className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white border-2 ${getTypeColor(turn.type)}`}
            >
              {turn.initiative}
            </div>
            <span className={`text-sm ${index === currentTurnIndex ? 'text-white font-bold' : 'text-gray-400'}`}>
              {turn.name || (turn.type === 'player' ? 'You' : turn.id)}
            </span>
            {index === currentTurnIndex && (
              <motion.div
                animate={{ opacity: [1, 0.5, 1] }}
                transition={{ duration: 1, repeat: Infinity }}
                className="ml-auto"
              >
                <svg className="w-4 h-4 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M10 18l-6-6h4V4h4v8h4l-6 6z" />
                </svg>
              </motion.div>
            )}
          </motion.div>
        ))}
      </div>
    </div>
  );
}

export function CombatActionFeed({ messages }: { messages: string[] }) {
  return (
    <div 
      className="fixed right-4 bottom-20 z-40 w-80 max-h-60 overflow-hidden"
      data-testid="combat-action-feed"
    >
      <div className="bg-gray-900/90 backdrop-blur-sm rounded-xl p-3 shadow-xl border border-gray-700">
        <h3 className="text-xs uppercase tracking-wider text-gray-400 mb-2 font-semibold">
          Combat Log
        </h3>
        <div className="flex flex-col gap-1 overflow-y-auto max-h-48">
          <AnimatePresence mode="popLayout">
            {messages.slice(-8).map((msg, index) => (
              <motion.div
                key={`${msg}-${index}`}
                initial={{ opacity: 0, x: 20, height: 0 }}
                animate={{ opacity: 1, x: 0, height: 'auto' }}
                exit={{ opacity: 0, x: -20, height: 0 }}
                className="text-sm text-gray-300 py-1 border-l-2 border-gray-600 pl-2"
              >
                {msg}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
