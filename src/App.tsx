import React, { useState, useEffect, useRef, useCallback } from "react";
import { Mic, MicOff, Loader2, Volume2, VolumeX, Keyboard, Send, Trash2, Download, Check } from "lucide-react";
import { getZoyaResponse, getZoyaAudio, resetZoyaSession } from "./services/geminiService";
import { processCommand } from "./services/commandService";
import { LiveSessionManager } from "./services/liveService";
import Visualizer from "./components/Visualizer";
import PermissionModal from "./components/PermissionModal";
import PersonaSelector from "./components/PersonaSelector";
import { playPCM } from "./utils/audioUtils";
import { downloadChatLog } from "./utils/exportUtils";
import { getPersonaById, getSavedPersonaId } from "./config/personas";
import { motion, AnimatePresence } from "motion/react";

type AppState = "idle" | "listening" | "processing" | "speaking";

interface ChatMessage {
  id: string;
  sender: "user" | "zoya";
  text: string;
}

declare global {
  interface Window {
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
  }
}

export default function App() {
  const [appState, setAppState] = useState<AppState>("idle");
  const [userName, setUserName] = useState<string>(() => {
    return localStorage.getItem("zoya_username") || "Arbaz";
  });
  const [personaId, setPersonaId] = useState<string>(() => getSavedPersonaId());
  const [personaToast, setPersonaToast] = useState<string | null>(null);
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(userName);

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const saved = localStorage.getItem("zoya_chat_history");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error("Failed to parse chat history", e);
      }
    }
    return [];
  });
  const messagesRef = useRef(messages);

  useEffect(() => {
    messagesRef.current = messages;
    localStorage.setItem("zoya_chat_history", JSON.stringify(messages));
  }, [messages]);

  const [isMuted, setIsMuted] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);

  const handleDownloadLog = useCallback(() => {
    if (messagesRef.current.length === 0) return;
    const success = downloadChatLog(messagesRef.current, userName);
    if (success) {
      setDownloadSuccess(true);
      setTimeout(() => setDownloadSuccess(false), 2500);
    }
  }, [userName]);

  useEffect(() => {
    if (liveSessionRef.current) {
      liveSessionRef.current.isMuted = isMuted;
    }
  }, [isMuted]);

  const [showTextInput, setShowTextInput] = useState(false);
  const [textInput, setTextInput] = useState("");
  const [showPermissionModal, setShowPermissionModal] = useState(false);
  const [isSessionActive, setIsSessionActive] = useState(false);

  const liveSessionRef = useRef<LiveSessionManager | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, appState]);

  const handleSelectPersona = useCallback(async (newPersonaId: string) => {
    if (newPersonaId === personaId) return;
    setPersonaId(newPersonaId);
    localStorage.setItem("zoya_persona_id", newPersonaId);
    resetZoyaSession();

    const selected = getPersonaById(newPersonaId);
    setPersonaToast(`${selected.name} (Voice: ${selected.voiceName})`);
    setTimeout(() => setPersonaToast(null), 3000);

    if (isSessionActive && liveSessionRef.current) {
      try {
        liveSessionRef.current.stop();
        const session = new LiveSessionManager(newPersonaId);
        session.isMuted = isMuted;
        liveSessionRef.current = session;
        
        session.onStateChange = (state) => setAppState(state);
        session.onMessage = (sender, text) => {
          setMessages((prev) => [...prev, { id: Date.now().toString() + "-" + sender, sender, text }]);
        };
        session.onCommand = (url) => {
          setTimeout(() => window.open(url, "_blank"), 1000);
        };
        session.onDownload = () => handleDownloadLog();
        await session.start();
      } catch (err) {
        console.error("Failed to reinitialize live session with new persona", err);
      }
    }
  }, [personaId, isSessionActive, isMuted, handleDownloadLog]);

  const handleTextCommand = useCallback(async (finalTranscript: string) => {
    if (!finalTranscript.trim()) {
      setAppState("idle");
      return;
    }

    setMessages((prev) => [...prev, { id: Date.now().toString(), sender: "user", text: finalTranscript }]);
    
    // If live session is active, send text through it
    if (isSessionActive && liveSessionRef.current) {
      liveSessionRef.current.sendText(finalTranscript);
      return;
    }

    setAppState("processing");

    // 1. Check for browser commands
    const commandResult = processCommand(finalTranscript, userName);

    let responseText = "";

    if (commandResult.isBrowserAction) {
      if (commandResult.isDownloadAction) {
        handleDownloadLog();
      }
      responseText = commandResult.action;
      setMessages((prev) => [...prev, { id: Date.now().toString() + "-z", sender: "zoya", text: responseText }]);
      
      if (!isMuted) {
        setAppState("speaking");
        const audioBase64 = await getZoyaAudio(responseText, personaId);
        if (audioBase64) {
          await playPCM(audioBase64);
        }
      }

      setAppState("idle");

      if (commandResult.url) {
        setTimeout(() => {
          window.open(commandResult.url, "_blank");
        }, 1500);
      }
    } else {
      // 2. General Chit-Chat via Gemini
      responseText = await getZoyaResponse(finalTranscript, messagesRef.current, personaId);
      setMessages((prev) => [...prev, { id: Date.now().toString() + "-z", sender: "zoya", text: responseText }]);
      
      if (!isMuted) {
        setAppState("speaking");
        const audioBase64 = await getZoyaAudio(responseText, personaId);
        if (audioBase64) {
          await playPCM(audioBase64);
        }
      }
      setAppState("idle");
    }
  }, [isMuted, isSessionActive, userName, personaId, handleDownloadLog]);

  useEffect(() => {
    return () => {
      if (liveSessionRef.current) {
        liveSessionRef.current.stop();
      }
    };
  }, []);

  const toggleListening = async () => {
    if (isSessionActive) {
      setIsSessionActive(false);
      if (liveSessionRef.current) {
        liveSessionRef.current.stop();
        liveSessionRef.current = null;
      }
      setAppState("idle");
      resetZoyaSession();
    } else {
      try {
        setIsSessionActive(true);
        resetZoyaSession();
        
        const session = new LiveSessionManager(personaId);
        session.isMuted = isMuted;
        liveSessionRef.current = session;
        
        session.onStateChange = (state) => {
          setAppState(state);
        };
        
        session.onMessage = (sender, text) => {
          setMessages((prev) => [...prev, { id: Date.now().toString() + "-" + sender, sender, text }]);
        };
        
        session.onCommand = (url) => {
          setTimeout(() => {
            window.open(url, "_blank");
          }, 1000);
        };

        session.onDownload = () => {
          handleDownloadLog();
        };

        await session.start();
      } catch (e) {
        console.error("Failed to start session", e);
        setShowPermissionModal(true);
        setIsSessionActive(false);
        setAppState("idle");
      }
    }
  };

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim()) return;
    
    handleTextCommand(textInput);
    setTextInput("");
    setShowTextInput(false);
  };

  const activePersona = getPersonaById(personaId);

  return (
    <div className="h-[100dvh] w-screen bg-[#050505] text-white flex flex-col items-center justify-between font-sans relative overflow-hidden m-0 p-0">
      {showPermissionModal && (
        <PermissionModal 
          onClose={() => setShowPermissionModal(false)} 
        />
      )}

      {/* Cinematic Background Gradients */}
      <div className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none transition-all duration-700">
        <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-violet-900/20 blur-[120px] rounded-full" />
        <div className="absolute bottom-[-20%] right-[-10%] w-[50%] h-[50%] bg-pink-900/20 blur-[120px] rounded-full" />
      </div>

      {/* Header */}
      <header className="absolute top-0 left-0 w-full flex justify-between items-center z-20 shrink-0 px-4 md:px-12 py-3 md:py-5 gap-2">
        <div className="flex items-center gap-3">
          <div className={`w-8 h-8 rounded-full bg-gradient-to-tr ${activePersona.color} flex items-center justify-center font-bold text-sm select-none transition-all duration-300 shadow-md`}>
            Z
          </div>
          <div className="flex flex-col">
            <h1 className="text-xl font-serif font-medium tracking-wide opacity-90 leading-tight">Zoya</h1>
            {isEditingName ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (nameInput.trim()) {
                    setUserName(nameInput.trim());
                    localStorage.setItem("zoya_username", nameInput.trim());
                    resetZoyaSession();
                    setIsEditingName(false);
                  }
                }}
                className="flex items-center gap-1 mt-0.5 pointer-events-auto"
              >
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="bg-white/10 border border-white/20 text-xs rounded px-1.5 py-0.5 outline-none max-w-[100px] text-white"
                  autoFocus
                  maxLength={15}
                />
                <button type="submit" className="text-[10px] text-pink-400 hover:text-pink-300 font-medium px-1 cursor-pointer">
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNameInput(userName);
                    setIsEditingName(false);
                  }}
                  className="text-[10px] text-white/40 hover:text-white/60 font-medium px-1 cursor-pointer"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-white/40 font-mono">
                  Chatting with <span className="text-pink-400 font-medium">{userName}</span>
                </span>
                <button
                  onClick={() => {
                    setNameInput(userName);
                    setIsEditingName(true);
                  }}
                  className="text-[10px] text-white/30 hover:text-pink-400 transition-colors pointer-events-auto cursor-pointer font-mono"
                >
                  (Edit)
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Header Center / Right Controls */}
        <div className="flex items-center gap-2">
          {/* Persona Style / Voice Selection Dropdown */}
          <PersonaSelector
            currentPersonaId={personaId}
            onSelectPersona={handleSelectPersona}
          />

          {messages.length > 0 && (
            <>
              <button
                onClick={handleDownloadLog}
                className={`p-2 rounded-full transition-all border ${
                  downloadSuccess
                    ? "bg-emerald-500/25 text-emerald-400 border-emerald-500/40"
                    : "bg-white/5 hover:bg-emerald-500/20 hover:text-emerald-400 text-white/80 border-white/10"
                }`}
                title="Download Chat Log (.txt)"
                aria-label="Download Chat Log"
              >
                {downloadSuccess ? (
                  <Check size={18} className="text-emerald-400" />
                ) : (
                  <Download size={18} className="opacity-70 hover:opacity-100" />
                )}
              </button>
              <button
                onClick={() => {
                  if (confirm("Are you sure you want to clear the chat history?")) {
                    setMessages([]);
                    resetZoyaSession();
                  }
                }}
                className="p-2 rounded-full bg-white/5 hover:bg-red-500/20 hover:text-red-400 transition-colors border border-white/10"
                title="Clear Chat History"
              >
                <Trash2 size={18} className="opacity-70" />
              </button>
            </>
          )}
          <button
            onClick={() => setIsMuted(!isMuted)}
            className="p-2 rounded-full bg-white/5 hover:bg-white/10 transition-colors border border-white/10"
            title={isMuted ? "Unmute" : "Mute"}
          >
            {isMuted ? (
              <VolumeX size={18} className="opacity-70" />
            ) : (
              <Volume2 size={18} className="opacity-70" />
            )}
          </button>
        </div>
      </header>

      {/* Notifications: Download & Persona Toasts */}
      <AnimatePresence>
        {downloadSuccess && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-emerald-950/90 border border-emerald-500/40 text-emerald-300 rounded-full text-xs font-mono backdrop-blur-md shadow-xl flex items-center gap-2 pointer-events-none"
          >
            <Check size={14} className="text-emerald-400" />
            <span>Chat log saved to your downloads (.txt)</span>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {personaToast && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-[#161426]/95 border border-pink-500/40 text-pink-200 rounded-full text-xs font-mono backdrop-blur-md shadow-xl flex items-center gap-2 pointer-events-none"
          >
            <span className="w-2 h-2 rounded-full bg-pink-400 animate-pulse" />
            <span>Persona changed: <strong>{personaToast}</strong></span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content - Visualizer & Chat */}
      <main className="absolute inset-0 flex flex-row items-center justify-between w-full h-full z-10 overflow-hidden pt-20 pb-24 px-4 md:px-12 pointer-events-none">
        
        {/* Left Column: Zoya Status */}
        <div className="flex w-[30%] lg:w-[25%] h-full flex-col justify-center gap-4 z-10">
          <div className="h-6">
            <AnimatePresence>
              {appState === "processing" && (
                <motion.div
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="flex items-center gap-2 text-cyan-300/80 text-sm md:text-base italic font-serif"
                >
                  <Loader2 size={16} className="animate-spin" />
                  Replying...
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Center Visualizer (Fixed Full Screen Background) */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0">
          <Visualizer state={appState} />
        </div>

        {/* Right Column: User Status */}
        <div className="flex w-[30%] lg:w-[25%] h-full flex-col justify-center gap-4 z-10">
          <div className="h-6 flex justify-end">
            <AnimatePresence>
              {appState === "listening" && (
                <motion.div
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  className="flex items-center gap-2 text-violet-300/80 text-sm md:text-base italic"
                >
                  <div className="w-2 h-2 rounded-full bg-violet-400 animate-pulse" />
                  Listening...
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

      </main>

      {/* Dynamic Chat Log Feed */}
      <div className="absolute bottom-32 md:bottom-36 left-1/2 -translate-x-1/2 w-full max-w-lg max-h-[35vh] overflow-y-auto px-4 z-10 pointer-events-auto scrollbar-hide flex flex-col gap-3">
        <AnimatePresence initial={false}>
          {messages.map((msg) => (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className={`flex flex-col max-w-[85%] ${
                msg.sender === "user" ? "self-end items-end" : "self-start items-start"
              }`}
            >
              <span className="text-[10px] tracking-wider uppercase opacity-30 px-2 mb-0.5 font-mono">
                {msg.sender === "user" ? userName : "Zoya"}
              </span>
              <div
                className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed backdrop-blur-md border ${
                  msg.sender === "user"
                    ? "bg-violet-500/15 border-violet-500/20 text-violet-200 rounded-tr-none shadow-[0_0_15px_rgba(139,92,246,0.1)]"
                    : "bg-pink-500/15 border-pink-500/20 text-pink-200 rounded-tl-none shadow-[0_0_15px_rgba(236,72,153,0.1)]"
                }`}
              >
                {msg.text}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
        <div ref={messagesEndRef} />
      </div>

      {/* Controls */}
      <footer className="absolute bottom-0 left-0 w-full flex flex-col items-center justify-center pb-6 md:pb-8 z-20 shrink-0 gap-4">
        <AnimatePresence>
          {showTextInput && (
            <motion.form 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              onSubmit={handleTextSubmit}
              className="w-full max-w-md flex items-center gap-2 bg-white/5 border border-white/10 rounded-full p-1 pl-4 backdrop-blur-md shadow-2xl"
            >
              <input 
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="Type a message to Zoya..."
                className="flex-1 bg-transparent border-none outline-none text-white placeholder:text-white/30 text-sm"
                autoFocus
              />
              <button 
                type="submit"
                disabled={!textInput.trim()}
                className="p-2 rounded-full bg-violet-500 hover:bg-violet-600 disabled:opacity-50 disabled:hover:bg-violet-500 transition-colors"
              >
                <Send size={16} />
              </button>
            </motion.form>
          )}
        </AnimatePresence>

        <div className="flex items-center gap-4">
          <button
            onClick={toggleListening}
            className={`
              group relative flex items-center gap-3 px-8 py-4 rounded-full font-medium tracking-wide transition-all duration-300 shadow-2xl
              ${
                isSessionActive
                  ? "bg-red-500/20 text-red-400 border border-red-500/50 hover:bg-red-500/30"
                  : "bg-white/10 text-white border border-white/20 hover:bg-white/20 hover:scale-105"
              }
            `}
          >
            {isSessionActive ? (
              <>
                <MicOff size={20} />
                <span>End Session</span>
              </>
            ) : (
              <>
                <Mic size={20} className="group-hover:animate-bounce" />
                <span>Start Session</span>
              </>
            )}
          </button>
          
          {!isSessionActive && (
            <button
              onClick={() => setShowTextInput(!showTextInput)}
              className="p-4 rounded-full bg-white/5 border border-white/10 hover:bg-white/10 transition-colors shadow-2xl"
              title="Type instead"
            >
              <Keyboard size={20} className="opacity-70" />
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
