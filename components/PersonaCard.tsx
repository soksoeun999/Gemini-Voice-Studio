
import React from 'react';
import { VoicePersona } from '../types';
import { User, Users, Baby, BookUser, LucideIcon, PersonStanding, UserCheck, Smile, BookOpen, Mic } from 'lucide-react';

interface PersonaCardProps {
  persona: VoicePersona;
  label?: string;
  description?: string;
  isSelected: boolean;
  onClick: (persona: VoicePersona) => void;
}

export const PersonaIcons: Record<VoicePersona, LucideIcon> = {
  [VoicePersona.Man]: User,
  [VoicePersona.Woman]: PersonStanding,
  [VoicePersona.YoungMan]: Smile,
  [VoicePersona.YoungWoman]: Smile,
  [VoicePersona.OldMan]: BookUser,
  [VoicePersona.OldWoman]: Users,
  [VoicePersona.Boy]: Baby,
  [VoicePersona.Girl]: UserCheck, 
  [VoicePersona.Storyteller]: BookOpen,
  [VoicePersona.NewsAnchor]: Mic,
};

const PersonaCard: React.FC<PersonaCardProps> = ({ persona, label, description, isSelected, onClick }) => {
  const Icon = PersonaIcons[persona];

  return (
    <div className="relative group/card h-full">
      <button
        onClick={() => onClick(persona)}
        className={`
          w-full h-full relative flex flex-col items-center justify-center p-3 rounded-xl border-2 transition-all duration-300 ease-out min-h-[100px]
          transform active:scale-95
          ${isSelected 
            ? 'border-indigo-500 bg-indigo-500/10 text-indigo-400 shadow-[0_0_20px_rgba(99,102,241,0.3)] scale-[1.02] hover:shadow-indigo-500/40' 
            : 'border-zinc-800 bg-zinc-900/50 text-zinc-400 hover:border-zinc-600 hover:bg-zinc-800 hover:scale-[1.02] hover:shadow-lg hover:shadow-zinc-900/50'
          }
        `}
      >
        <div className={`
            mb-2 p-2.5 rounded-full transition-all duration-300 
            ${isSelected 
                ? 'bg-indigo-500/20 scale-110' 
                : 'bg-zinc-800 group-hover/card:bg-zinc-700 group-hover/card:scale-110 group-hover/card:rotate-3'
            }
        `}>
          <Icon className={`w-5 h-5 transition-colors duration-300 ${isSelected ? 'text-indigo-400' : 'text-zinc-400 group-hover/card:text-zinc-200'}`} />
        </div>
        <span className={`text-xs font-medium text-center leading-tight transition-colors duration-300 ${isSelected ? 'text-indigo-300' : 'text-zinc-400 group-hover/card:text-zinc-200'}`}>
            {label || persona}
        </span>
        
        {/* Selection Indicator */}
        <div className={`absolute top-2 right-2 transition-all duration-300 transform ${isSelected ? 'opacity-100 scale-100' : 'opacity-0 scale-0'}`}>
            <div className="w-2 h-2 rounded-full bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.8)] animate-pulse" />
        </div>
      </button>

      {/* Tooltip */}
      {description && (
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-40 p-2 bg-zinc-950 border border-zinc-800 rounded-lg shadow-xl 
            opacity-0 translate-y-2 group-hover/card:opacity-100 group-hover/card:translate-y-0 transition-all duration-300 pointer-events-none z-20">
            <p className="text-[10px] text-zinc-300 text-center leading-snug">{description}</p>
            {/* Arrow */}
            <div className="absolute bottom-[-5px] left-1/2 -translate-x-1/2 w-2.5 h-2.5 bg-zinc-950 border-r border-b border-zinc-800 rotate-45"></div>
        </div>
      )}
    </div>
  );
};

export default PersonaCard;
