import React, { useState, useRef, useEffect } from "react";
import { ChevronDown, Sparkles, Volume2, Check } from "lucide-react";
import { PERSONAS, Persona, getPersonaById } from "../config/personas";
import { motion, AnimatePresence } from "motion/react";

interface PersonaSelectorProps {
  currentPersonaId: string;
  onSelectPersona: (personaId: string) => void;
  disabled?: boolean;
}

export default function PersonaSelector({
  currentPersonaId,
  onSelectPersona,
  disabled = false,
}: PersonaSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const currentPersona = getPersonaById(currentPersonaId);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  // Handle escape key
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && isOpen) {
        setIsOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      {/* Trigger Button */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen(!isOpen)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label="Select Zoya voice persona"
        className={`flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/10 border ${
          isOpen ? "border-pink-500/50 bg-white/10" : "border-white/10"
        } transition-all duration-200 cursor-pointer text-xs group pointer-events-auto select-none ${
          disabled ? "opacity-50 cursor-not-allowed" : ""
        }`}
      >
        <span className={`w-2 h-2 rounded-full bg-gradient-to-r ${currentPersona.color} animate-pulse`} />
        
        <div className="flex items-center gap-1.5">
          <span className="font-medium text-white/90 group-hover:text-white whitespace-nowrap">
            {currentPersona.name}
          </span>
          <span className="text-[10px] px-1.5 py-0.2 rounded bg-white/10 text-pink-300 font-mono hidden sm:inline-block">
            {currentPersona.voiceName}
          </span>
        </div>

        <ChevronDown
          size={13}
          className={`text-white/50 group-hover:text-white/90 transition-transform duration-200 ${
            isOpen ? "rotate-180 text-pink-400" : ""
          }`}
        />
      </button>

      {/* Dropdown Menu */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            role="listbox"
            className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-72 sm:w-80 rounded-2xl bg-[#0d0d12]/95 border border-white/15 backdrop-blur-xl shadow-[0_12px_40px_rgba(0,0,0,0.8)] z-50 p-2 overflow-hidden flex flex-col gap-1"
          >
            <div className="px-3 py-2 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-mono text-white/60">
                <Sparkles size={12} className="text-pink-400" />
                <span>Voice Persona & Style</span>
              </div>
              <span className="text-[10px] text-white/40 font-mono">Gemini Live Voice</span>
            </div>

            <div className="flex flex-col gap-1 max-h-[60vh] overflow-y-auto scrollbar-hide py-1">
              {PERSONAS.map((persona) => {
                const isSelected = persona.id === currentPersonaId;
                return (
                  <button
                    key={persona.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onSelectPersona(persona.id);
                      setIsOpen(false);
                    }}
                    className={`flex items-start gap-3 p-2.5 rounded-xl transition-all text-left cursor-pointer ${
                      isSelected
                        ? "bg-white/10 border border-white/15 shadow-sm"
                        : "hover:bg-white/5 border border-transparent"
                    }`}
                  >
                    {/* Persona Color Dot / Icon */}
                    <div
                      className={`w-7 h-7 rounded-lg bg-gradient-to-tr ${persona.color} flex items-center justify-center shrink-0 mt-0.5 shadow-md`}
                    >
                      <Volume2 size={13} className="text-white drop-shadow" />
                    </div>

                    {/* Persona Details */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <span className={`text-xs font-medium ${isSelected ? "text-white" : "text-white/90"}`}>
                          {persona.name}
                        </span>
                        <div className="flex items-center gap-1">
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-white/10 text-white/70 font-mono">
                            {persona.voiceName}
                          </span>
                          {isSelected && <Check size={13} className="text-pink-400" />}
                        </div>
                      </div>
                      <p className="text-[11px] text-white/50 leading-snug line-clamp-2">
                        {persona.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="px-3 py-1.5 border-t border-white/10 text-[10px] text-white/40 font-mono text-center">
              Changes apply instantly to voice, tone & personality
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
