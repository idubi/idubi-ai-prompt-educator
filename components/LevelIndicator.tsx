
import React from 'react';
import { LEVELS } from '../constants';

interface LevelIndicatorProps {
  currentLevel: number;
  viewingLevel: number;
  onSelectLevel: (levelId: number) => void;
}

const LevelIndicator: React.FC<LevelIndicatorProps> = ({ currentLevel, viewingLevel, onSelectLevel }) => {
  return (
    <div className="w-full bg-slate-800 border-b border-slate-700 p-4 overflow-x-auto scrollbar-hide">
      <div className="flex items-center justify-between min-w-[600px] md:min-w-0 gap-4 mx-auto max-w-4xl px-2">
        {LEVELS.map((level) => {
          const isCurrentActive = level.id === currentLevel;
          const isCompleted = level.id < currentLevel;
          const isLocked = level.id > currentLevel;
          const isBeingViewed = level.id === viewingLevel;

          return (
            <div key={level.id} className="flex flex-col items-center relative group">
              {/* Connecting Line */}
              {level.id !== LEVELS.length && (
                <div className={`hidden md:block absolute top-5 -left-1/2 w-full h-1 z-0 
                  ${isCompleted ? 'bg-green-500' : 'bg-slate-700'}`} 
                  style={{ left: '50%', width: '100%' }}
                />
              )}
              
              {/* Circle */}
              <button
                disabled={isLocked}
                onClick={() => onSelectLevel(level.id)}
                className={`w-10 h-10 md:w-12 md:h-12 rounded-full flex items-center justify-center z-10 transition-all duration-300 border-2 outline-none
                  ${isBeingViewed 
                    ? 'ring-4 ring-purple-500/30 border-white scale-110' 
                    : ''
                  }
                  ${isCurrentActive 
                    ? 'bg-purple-600 border-purple-400 shadow-[0_0_15px_rgba(168,85,247,0.6)]' 
                    : isCompleted 
                      ? 'bg-green-600 border-green-400 text-white' 
                      : isLocked
                        ? 'bg-slate-900 border-slate-800 text-slate-700 cursor-not-allowed'
                        : 'bg-slate-800 border-slate-600 text-slate-500 hover:border-slate-400'
                  }
                `}
              >
                <span className="text-lg md:text-xl font-bold">
                  {isCompleted && !isBeingViewed ? '✓' : level.id}
                </span>
              </button>

              {/* Label */}
              <div className={`mt-2 text-[10px] md:text-xs font-bold text-center whitespace-nowrap transition-colors uppercase tracking-wider
                ${isBeingViewed ? 'text-white' : isCurrentActive ? 'text-purple-300' : isCompleted ? 'text-green-400' : 'text-slate-600'}
              `}>
                {level.title.split('(')[0]}
              </div>
              
              {/* Tooltip for locked levels */}
              {isLocked && (
                <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-slate-900 text-[10px] px-2 py-1 rounded border border-slate-700 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap">
                  נעול
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default LevelIndicator;
