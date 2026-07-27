
import React, { useState, useEffect, useRef } from 'react';
import { Message, GameStatus, AppStyle, StudentProfile } from './types';
import { LEVELS, LEVEL_UP_TOKEN, SUPER_MISSIONS } from './constants';
import { startChatSessionStream, sendMessageToGeminiStream } from './services/geminiService';
import ChatBubble from './components/ChatBubble';
import InputArea from './components/InputArea';
import LevelIndicator from './components/LevelIndicator';

const DB_KEY = 'prompt_academy_db_v7';
const SESSION_KEY = 'prompt_academy_last_user_id';

const App: React.FC = () => {
  const [profiles, setProfiles] = useState<Record<string, StudentProfile>>({});
  const [activeProfile, setActiveProfile] = useState<StudentProfile | null>(null);
  
  const [status, setStatus] = useState<GameStatus>(GameStatus.LOGIN);
  const [inputName, setInputName] = useState('');
  const [inputClass, setInputClass] = useState('');
  const [inputSchool, setInputSchool] = useState('');
  
  const [viewingLevel, setViewingLevel] = useState(1);
  const [isAiTyping, setIsAiTyping] = useState(false);
  const [streamingText, setStreamingText] = useState<string>('');
  const [showLevelUp, setShowLevelUp] = useState(false);
  const [pendingNextLevelInfo, setPendingNextLevelInfo] = useState<string | null>(null);
  const [lastScore, setLastScore] = useState<number>(0);
  const [showHistory, setShowHistory] = useState(false);
  const [profileToDelete, setProfileToDelete] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const triggerToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
  };

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [toast?.message, toast?.type]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 1. Initial Load
  useEffect(() => {
    const savedDb = localStorage.getItem(DB_KEY);
    const lastUserId = localStorage.getItem(SESSION_KEY);
    
    let loadedProfiles: Record<string, StudentProfile> = {};
    if (savedDb) {
      try {
        loadedProfiles = JSON.parse(savedDb);
        setProfiles(loadedProfiles);
      } catch (e) { console.error("Failed to load DB", e); }
    }

    if (lastUserId && loadedProfiles[lastUserId]) {
      const profile = loadedProfiles[lastUserId] as StudentProfile;
      setActiveProfile(profile);
      setViewingLevel(profile.currentLevel);
      setStatus(GameStatus.IDLE);
    }
  }, []);

  // 2. Persistent Background Saving
  useEffect(() => {
    if (activeProfile) {
      setProfiles(prev => {
        const updated = { ...prev, [activeProfile.id]: activeProfile };
        localStorage.setItem(DB_KEY, JSON.stringify(updated));
        return updated;
      });
      localStorage.setItem(SESSION_KEY, activeProfile.id);
    }
  }, [activeProfile]);

  const handleLogin = () => {
    const name = inputName.trim();
    if (!name) return;
    const existing = (Object.values(profiles) as StudentProfile[]).find(p => p.name.toLowerCase() === name.toLowerCase());
    
    if (existing) {
      setActiveProfile(existing);
      setViewingLevel(existing.currentLevel);
      setStatus(GameStatus.IDLE);
    } else {
      setStatus(GameStatus.SETUP_NEW);
    }
  };

  const finalizeProfile = (missionTitle: string) => {
    const id = `${inputName.trim().replace(/\s+/g, '_')}_${Date.now()}`;
    const newProfile: StudentProfile = {
      id,
      name: inputName.trim(),
      className: inputClass.trim(),
      schoolName: inputSchool.trim(),
      superMission: missionTitle,
      messages: [],
      currentLevel: 1,
      levelScores: {},
      style: 'PROFESSIONAL',
      updatedAt: Date.now(),
      attemptedLevels: []
    };
    setActiveProfile(newProfile);
    setStatus(GameStatus.IDLE);
  };

  const logout = () => {
    localStorage.removeItem(SESSION_KEY);
    setActiveProfile(null);
    setStatus(GameStatus.LOGIN);
    setInputName('');
    setInputClass('');
    setInputSchool('');
  };

  const confirmDeleteProfile = (profileId: string) => {
    setProfiles(prev => {
      const { [profileId]: removed, ...rest } = prev;
      localStorage.setItem(DB_KEY, JSON.stringify(rest));
      return rest;
    });

    if (activeProfile?.id === profileId) {
      logout();
    }
    setProfileToDelete(null);
    triggerToast("הפרופיל נמחק בהצלחה!", "success");
  };

  const exportAllData = () => {
    const dataStr = JSON.stringify(profiles, null, 2);
    const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
    const exportFileDefaultName = `prompt_academy_backup_${new Date().toLocaleDateString().replace(/\//g, '-')}.json`;

    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileDefaultName);
    linkElement.click();
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const importData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileReader = new FileReader();
    const files = e.target.files;
    if (!files || files.length === 0) return;

    fileReader.onload = (event) => {
      try {
        const importedProfiles = JSON.parse(event.target?.result as string);
        const mergedProfiles = { ...profiles, ...importedProfiles };
        setProfiles(mergedProfiles);
        localStorage.setItem(DB_KEY, JSON.stringify(mergedProfiles));
        triggerToast("הנתונים יובאו בהצלחה!", "success");
      } catch (err) {
        triggerToast("שגיאה בקריאת הקובץ. וודא שזהו קובץ גיבוי תקין.", "error");
      }
    };
    fileReader.readAsText(files[0]);
  };

  const startLevel = async (levelId: number) => {
    if (!activeProfile) return;
    setStatus(GameStatus.PLAYING);
    setViewingLevel(levelId);
    setPendingNextLevelInfo(null);

    // Filter messages belonging ONLY to this specific level series
    const levelMessages = activeProfile.messages.filter(m => m.level === levelId);
    const hasModelWelcome = levelMessages.some(m => m.role === 'model');

    if (hasModelWelcome) {
      // If welcoming messages already exist for this level series, just switch view
      return;
    }

    setIsAiTyping(true);
    setStreamingText('');

    const responseText = await startChatSessionStream(
      activeProfile.style,
      levelId,
      levelMessages,
      activeProfile.superMission,
      (_chunk, fullTextSoFar) => {
        setStreamingText(fullTextSoFar);
      }
    );
    
    if (responseText) {
      setActiveProfile(prev => prev ? ({
        ...prev,
        currentLevel: levelId,
        attemptedLevels: prev.attemptedLevels.includes(levelId) ? prev.attemptedLevels : [...prev.attemptedLevels, levelId],
        messages: [...prev.messages, { id: Date.now().toString(), role: 'model', text: responseText, level: levelId }]
      }) : null);
    }

    setStreamingText('');
    setIsAiTyping(false);
  };

  const handleSendMessage = async (text: string) => {
    if (!activeProfile) return;
    const currentLvl = activeProfile.currentLevel;
    const userMsg: Message = { id: Date.now().toString(), role: 'user', text, level: currentLvl };

    // Get current level history ONLY (uncontaminated by other levels/sessions)
    const levelHistory = activeProfile.messages.filter(m => m.level === currentLvl);

    setActiveProfile(prev => prev ? ({ ...prev, messages: [...prev.messages, userMsg] }) : null);

    setIsAiTyping(true);
    setStreamingText('');

    const response = await sendMessageToGeminiStream(
      activeProfile.style,
      activeProfile.superMission,
      levelHistory,
      text,
      (_chunk, fullTextSoFar) => {
        setStreamingText(fullTextSoFar);
      }
    );

    const scoreMatch = response.text.match(/ציון:\s*(\d+)/i);
    const score = scoreMatch ? parseInt(scoreMatch[1]) : 0;
    setLastScore(score);

    if (response.isLevelUp) {
      const parts = response.text.split(LEVEL_UP_TOKEN);
      setActiveProfile(prev => prev ? ({
        ...prev,
        levelScores: { ...prev.levelScores, [prev.currentLevel]: score },
        messages: [...prev.messages, { id: Date.now().toString(), role: 'model', text: parts[0].trim(), level: prev.currentLevel }]
      }) : null);
      setPendingNextLevelInfo(parts[1]?.trim() || "");
    } else {
      setActiveProfile(prev => prev ? ({
        ...prev,
        messages: [...prev.messages, { id: Date.now().toString(), role: 'model', text: response.text, level: prev.currentLevel }]
      }) : null);
    }

    setStreamingText('');
    setIsAiTyping(false);
  };

  const proceedToNextLevel = () => {
    if (!pendingNextLevelInfo || !activeProfile) return;
    setShowLevelUp(true);
    setTimeout(() => {
      setShowLevelUp(false);
      const nextLvl = activeProfile.currentLevel + 1;
      if (nextLvl <= LEVELS.length) {
        setViewingLevel(nextLvl);
        setActiveProfile(prev => prev ? ({
          ...prev,
          currentLevel: nextLvl,
          attemptedLevels: prev.attemptedLevels.includes(nextLvl) ? prev.attemptedLevels : [...prev.attemptedLevels, nextLvl],
          messages: [...prev.messages, { id: Date.now().toString(), role: 'model', text: pendingNextLevelInfo, level: nextLvl }]
        }) : null);
      } else {
        setStatus(GameStatus.COMPLETED);
      }
      setPendingNextLevelInfo(null);
    }, 2000);
  };

  const calculateResults = () => {
    if (!activeProfile) return { total: 0, percentage: 0, count: 0 };
    const sum = activeProfile.attemptedLevels.reduce((acc, lvl) => acc + (activeProfile.levelScores[lvl] || 0), 0);
    const count = activeProfile.attemptedLevels.length;
    return { total: sum, percentage: count > 0 ? Math.round((sum / (count * 10)) * 100) : 0, count };
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeProfile?.messages, isAiTyping]);

  return (
    <div className="flex h-screen bg-slate-900 text-slate-100 font-sans overflow-hidden" dir="rtl">
      
      <input type="file" ref={fileInputRef} onChange={importData} accept=".json" className="hidden" />

      {/* LOGIN */}
      {status === GameStatus.LOGIN && (
        <div className="fixed inset-0 z-[200] bg-slate-950 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-slate-900 border-2 border-purple-500 p-10 rounded-[40px] shadow-2xl text-center">
            <div className="text-6xl mb-6">🚀</div>
            <h2 className="text-4xl font-black mb-6">ברוכים השבים</h2>
            <input 
              type="text" placeholder="הכנס שם מלא" value={inputName}
              onChange={e => setInputName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleLogin()}
              className="w-full bg-slate-800 border-2 border-slate-700 rounded-2xl px-6 py-4 focus:border-purple-500 outline-none text-white text-center text-xl mb-4"
            />
            <button onClick={handleLogin} className="w-full bg-purple-600 hover:bg-purple-500 py-4 rounded-2xl font-bold text-lg shadow-lg transition-all active:scale-95">כניסה לאקדמיה</button>
            <p className="mt-6 text-slate-500 text-sm italic">הנתונים נשמרים בדפדפן. למעבר מחשב - השתמש בגיבוי בסרגל הצד.</p>
          </div>
        </div>
      )}

      {/* SETUP NEW PROFILE */}
      {status === GameStatus.SETUP_NEW && (
        <div className="fixed inset-0 z-[200] bg-slate-950 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-slate-900 border-2 border-blue-500 p-10 rounded-[40px] shadow-2xl text-center">
            <h2 className="text-3xl font-black mb-4">שלום {inputName}!</h2>
            <p className="text-slate-400 mb-6 italic">אנא השלם את פרטי הלימודים שלך</p>
            <div className="space-y-4">
              <input 
                type="text" placeholder="שם בית הספר" value={inputSchool}
                onChange={e => setInputSchool(e.target.value)}
                className="w-full bg-slate-800 border-2 border-slate-700 rounded-2xl px-6 py-4 focus:border-blue-500 outline-none text-white text-center text-xl"
              />
              <input 
                type="text" placeholder="כיתה (למשל: יא' 4)" value={inputClass}
                onChange={e => setInputClass(e.target.value)}
                className="w-full bg-slate-800 border-2 border-slate-700 rounded-2xl px-6 py-4 focus:border-blue-500 outline-none text-white text-center text-xl"
              />
              <button 
                onClick={() => (inputClass && inputSchool) && setStatus(GameStatus.CHOOSE_MISSION)} 
                disabled={!inputClass || !inputSchool}
                className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-50 py-4 rounded-2xl font-bold text-lg shadow-lg transition-all active:scale-95"
              >
                המשך לבחירת משימה
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CHOOSE MISSION */}
      {status === GameStatus.CHOOSE_MISSION && (
        <div className="fixed inset-0 z-[200] bg-slate-950 flex items-center justify-center p-6 overflow-y-auto">
          <div className="max-w-4xl w-full bg-slate-900 border-2 border-green-500 p-10 rounded-[40px] shadow-2xl text-center my-8">
            <h2 className="text-4xl font-black mb-2">המשימה הגדולה שלך 🛡️</h2>
            <p className="text-slate-400 mb-10">בחר נושא שילווה אותך לאורך כל מסלול ההכשרה</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
               {SUPER_MISSIONS.map(m => (
                 <button key={m.id} onClick={() => finalizeProfile(m.title)} className="bg-slate-800 p-8 rounded-3xl border-2 border-transparent hover:border-green-500 transition-all text-right group shadow-lg">
                    <div className="text-2xl font-black text-white group-hover:text-green-400 mb-2">{m.title}</div>
                    <div className="text-sm text-slate-400 leading-relaxed font-medium">{m.description}</div>
                 </button>
               ))}
            </div>
          </div>
        </div>
      )}

      {showLevelUp && (
        <div className="fixed inset-0 flex items-center justify-center z-[250] bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-green-600 text-white px-12 py-8 rounded-[40px] shadow-[0_0_50px_rgba(22,163,74,0.5)] animate-bounce text-4xl font-black border-4 border-green-400">עלית שלב! 🔥</div>
        </div>
      )}

      {/* SIDEBAR */}
      <aside className={`fixed inset-y-0 right-0 z-40 w-80 bg-slate-800 border-l border-slate-700 transform transition-transform duration-300 lg:relative lg:translate-x-0 ${showHistory ? 'translate-x-0' : 'translate-x-full'} flex flex-col shadow-2xl`}>
        <div className="p-6 border-b border-slate-700 bg-slate-800/50 sticky top-0">
           <div className="flex justify-between items-center mb-2">
              <h2 className="font-black text-xl text-white">ארכיון תלמידים</h2>
              <button onClick={() => setShowHistory(false)} className="lg:hidden text-slate-400 text-2xl">✕</button>
           </div>
           
           <div className="grid grid-cols-2 gap-2 mt-4">
              <button onClick={exportAllData} className="bg-slate-700 hover:bg-slate-600 text-white p-3 rounded-xl text-[10px] font-black uppercase flex flex-col items-center gap-1 transition-all border border-slate-600 shadow-sm">
                <span className="text-lg">📤</span>
                גיבוי נתונים
              </button>
              <button onClick={handleImportClick} className="bg-slate-700 hover:bg-slate-600 text-white p-3 rounded-xl text-[10px] font-black uppercase flex flex-col items-center gap-1 transition-all border border-slate-600 shadow-sm">
                <span className="text-lg">📥</span>
                טעינת גיבוי
              </button>
           </div>
        </div>
        
        <div className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-hide">
           {(Object.values(profiles) as StudentProfile[]).map(p => (
             <div 
               key={p.id} 
               onClick={() => { setActiveProfile(p); setStatus(GameStatus.IDLE); setShowHistory(false); }} 
               className={`w-full text-right p-4 rounded-2xl border-2 transition-all cursor-pointer flex justify-between items-center group ${activeProfile?.id === p.id ? 'bg-purple-600/20 border-purple-500' : 'bg-slate-700/30 border-transparent hover:border-slate-600'}`}
             >
               <div>
                  <div className="font-black text-slate-100 group-hover:text-purple-300 transition-colors">{p.name}</div>
                  <div className="text-[10px] text-slate-400 font-bold mt-1 uppercase">
                    {p.schoolName} | כיתה {p.className}
                  </div>
                  <div className="text-[9px] text-purple-400 font-black mt-0.5">רמה {p.currentLevel}</div>
               </div>
               <button 
                 onClick={(e) => {
                   e.stopPropagation();
                   setProfileToDelete(p.id);
                 }} 
                 className="opacity-0 group-hover:opacity-100 p-2 text-red-400 hover:bg-red-500/20 rounded-xl transition-all"
               >
                 🗑️
               </button>
             </div>
           ))}
        </div>

        <div className="p-6 border-t border-slate-700 bg-slate-800/50">
           <button onClick={logout} className="w-full py-3 bg-slate-700 hover:bg-slate-600 rounded-xl text-sm font-black transition-all text-slate-300 shadow-md">החלף משתמש / יציאה</button>
        </div>
      </aside>

      {/* MAIN */}
      <div className="flex-1 flex flex-col overflow-hidden relative">
        <header className="bg-slate-900/90 backdrop-blur-md border-b border-slate-800 p-5 flex items-center justify-between z-30 shadow-lg">
          <div className="flex items-center gap-4">
             <button onClick={() => setShowHistory(true)} className="lg:hidden p-3 bg-slate-800 rounded-2xl text-white shadow-lg">📁</button>
             {activeProfile && (
               <div>
                 <h1 className="font-black text-xl text-white">אקדמיית הפרומפטים</h1>
                 <p className="text-[10px] text-purple-400 font-bold uppercase tracking-[0.2em]">{activeProfile.superMission}</p>
               </div>
             )}
          </div>
          {activeProfile && (
             <div className="flex items-center gap-3">
                <div className="text-right hidden sm:block">
                   <div className="text-xs font-black text-white">{activeProfile.name}</div>
                   <div className="text-[9px] text-slate-500 font-bold uppercase">{activeProfile.schoolName} | {activeProfile.className}</div>
                </div>
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-purple-600 to-blue-500 p-0.5 shadow-xl overflow-hidden">
                   <img src={`https://api.dicebear.com/9.x/bottts-neutral/svg?seed=${activeProfile.name}`} alt="avatar" />
                </div>
             </div>
          )}
        </header>

        {status === GameStatus.IDLE && activeProfile && (
          <div className="flex-1 overflow-y-auto p-6 md:p-12 bg-slate-900 scrollbar-hide">
            <div className="max-w-6xl mx-auto space-y-12">
              <div className="flex flex-col md:flex-row justify-between items-end gap-8 border-b border-slate-800 pb-10">
                <div>
                   <h2 className="text-5xl font-black text-white mb-3">מפת הלמידה שלי</h2>
                   <p className="text-slate-400 text-lg">
                     תלמיד/ה: <span className="text-white font-bold">{activeProfile.name}</span> | 
                     בית ספר: <span className="text-white font-bold">{activeProfile.schoolName}</span> | 
                     כיתה: <span className="text-white font-bold">{activeProfile.className}</span>
                   </p>
                </div>
                <div className="flex gap-5">
                   <div className="bg-slate-800/80 p-6 rounded-[32px] border border-slate-700 text-center w-36 shadow-2xl">
                      <div className="text-[10px] text-slate-500 font-black mb-1 uppercase tracking-widest">ממוצע</div>
                      <div className="text-4xl font-black text-green-400">{calculateResults().percentage}%</div>
                   </div>
                   <div className="bg-slate-800/80 p-6 rounded-[32px] border border-slate-700 text-center w-36 shadow-2xl">
                      <div className="text-[10px] text-slate-500 font-black mb-1 uppercase tracking-widest">התקדמות</div>
                      <div className="text-4xl font-black text-blue-400">{calculateResults().count}/7</div>
                   </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
                 {LEVELS.map(l => {
                   const score = activeProfile.levelScores[l.id];
                   const isStarted = activeProfile.attemptedLevels.includes(l.id);
                   return (
                     <button key={l.id} onClick={() => startLevel(l.id)} className={`relative flex flex-col p-8 rounded-[48px] border-4 transition-all group overflow-hidden text-right ${isStarted ? 'bg-slate-800/40 border-purple-500/30 shadow-2xl' : 'bg-slate-900 border-slate-800 hover:border-purple-500 hover:bg-slate-800/30'}`}>
                       <div className="text-6xl mb-6 transform group-hover:scale-110 transition-transform">{l.icon}</div>
                       <div className="font-black text-white text-2xl mb-1">שלב {l.id}</div>
                       <div className="text-xs text-slate-500 font-bold uppercase leading-tight mb-8 h-8">{l.title}</div>
                       {isStarted ? (
                         <div className="mt-auto flex justify-between items-center bg-slate-900/50 p-3 rounded-2xl border border-slate-700/50">
                           <span className="text-[10px] text-slate-500 font-black uppercase">ציון:</span>
                           <span className={`text-lg font-black ${score >= 8 ? 'text-green-400' : 'text-yellow-400'}`}>{score || 0}/10</span>
                         </div>
                       ) : (
                         <div className="mt-auto py-3 bg-slate-800/80 rounded-2xl text-[10px] text-slate-600 font-black uppercase tracking-[0.2em] text-center border border-slate-700">התחל משימה</div>
                       )}
                       <div className="absolute -bottom-6 -right-4 text-9xl font-black text-white/[0.03] pointer-events-none italic">{l.id}</div>
                     </button>
                   );
                 })}
              </div>
            </div>
          </div>
        )}

        {status === GameStatus.PLAYING && activeProfile && (
          <>
            <LevelIndicator currentLevel={activeProfile.currentLevel} viewingLevel={viewingLevel} onSelectLevel={setViewingLevel} />
            <main className="flex-1 overflow-y-auto p-4 md:p-10 bg-slate-900 scrollbar-hide">
              <div className="max-w-4xl mx-auto pb-32">
                <div className="flex justify-center mb-10">
                   <div className="bg-slate-800/80 border border-slate-700 px-6 py-2 rounded-full text-xs font-black text-slate-300 uppercase tracking-widest shadow-lg">משימת על: {activeProfile.superMission}</div>
                </div>
                {activeProfile.messages.filter(m => m.level === viewingLevel).map(m => <ChatBubble key={m.id} message={m} />)}
                
                {isAiTyping && (
                  <ChatBubble message={{ id: 'typing', role: 'model', text: streamingText, level: viewingLevel, isTyping: !streamingText }} />
                )}

                {pendingNextLevelInfo && (
                  <div className="my-12 p-12 bg-slate-800 border-4 border-purple-500/30 rounded-[60px] text-center shadow-2xl animate-in slide-in-from-bottom-10">
                    <div className="text-7xl mb-8">✨</div>
                    <h3 className="text-5xl font-black text-white mb-3">ניצחון! ציון: {lastScore}/10</h3>
                    <div className="flex flex-col sm:flex-row gap-6 justify-center mt-12">
                       <button onClick={proceedToNextLevel} className="flex-1 bg-green-600 hover:bg-green-500 text-white font-black py-6 rounded-[30px] text-xl shadow-xl transition-all active:scale-95">עבור לשלב הבא 🚀</button>
                       <button onClick={() => { setPendingNextLevelInfo(null); startLevel(activeProfile.currentLevel); }} className="flex-1 bg-slate-700 hover:bg-slate-600 text-white font-black py-6 rounded-[30px] text-xl shadow-lg transition-all active:scale-95">נסה לשפר ציון 💎</button>
                    </div>
                  </div>
                )}
                
                <div ref={messagesEndRef} />
              </div>
            </main>
            <InputArea onSend={handleSendMessage} disabled={isAiTyping || !!pendingNextLevelInfo || viewingLevel !== activeProfile.currentLevel} />
          </>
        )}

        {status === GameStatus.COMPLETED && activeProfile && (
          <div className="flex-1 flex flex-col items-center justify-center p-8 bg-slate-950">
             <div className="max-w-2xl w-full bg-slate-900 border-4 border-yellow-500 p-16 rounded-[70px] text-center shadow-2xl relative overflow-hidden">
                <div className="text-9xl mb-10">👑</div>
                <h2 className="text-6xl font-black mb-4 text-white">מאסטר מוחלט!</h2>
                <p className="text-slate-400 mb-12 text-2xl italic">השלמת את מסלול ההכשרה עבור {activeProfile.superMission}.</p>
                <div className="grid grid-cols-2 gap-8 mb-14">
                   <div className="bg-slate-800 p-8 rounded-[40px] border border-slate-700 shadow-inner">
                      <span className="text-slate-500 text-xs font-black block mb-2 uppercase">ניקוד מצטבר</span>
                      <span className="text-5xl font-black text-yellow-400">{calculateResults().total} / 70</span>
                   </div>
                   <div className="bg-slate-800 p-8 rounded-[40px] border border-slate-700 shadow-inner">
                      <span className="text-slate-500 text-xs font-black block mb-2 uppercase">אחוז דיוק</span>
                      <span className="text-5xl font-black text-green-400">{calculateResults().percentage}%</span>
                   </div>
                </div>
                <button onClick={() => setStatus(GameStatus.IDLE)} className="w-full bg-blue-600 hover:bg-blue-500 py-6 rounded-[35px] font-black text-white text-2xl shadow-xl transition-all active:scale-95">חזרה לספרייה</button>
             </div>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {profileToDelete && (
        <div className="fixed inset-0 z-[300] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-6" dir="rtl">
          <div className="max-w-md w-full bg-slate-900 border border-slate-700/50 p-8 rounded-[30px] shadow-2xl text-center">
            <div className="text-5xl mb-4">⚠️</div>
            <h3 className="text-2xl font-black text-white mb-2 font-sans">מחיקת תלמיד</h3>
            <p className="text-slate-300 mb-6 leading-relaxed font-sans">
              האם אתה בטוח שברצונך למחוק את היסטוריית הלמידה של <span className="text-red-400 font-bold">{profiles[profileToDelete]?.name}</span>?
              <br />
              <span className="text-sm text-slate-400">פעולה זו תמחק את הציונים והשיחות שלו לצמיתות ואינה הפיכה.</span>
            </p>
            <div className="flex gap-4">
              <button 
                onClick={() => confirmDeleteProfile(profileToDelete)} 
                className="flex-1 bg-red-600 hover:bg-red-500 py-3 rounded-xl font-bold transition-all text-white font-sans cursor-pointer active:scale-95"
              >
                כן, מחק
              </button>
              <button 
                onClick={() => setProfileToDelete(null)} 
                className="flex-1 bg-slate-800 hover:bg-slate-700 py-3 rounded-xl font-bold transition-all text-slate-300 border border-slate-700 font-sans cursor-pointer active:scale-95"
              >
                ביטול
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Toast Notification */}
      {toast && (
        <div className={`fixed bottom-6 left-6 z-[350] px-6 py-4 rounded-2xl shadow-2xl flex items-center gap-3 animate-bounce border text-sm font-bold font-sans ${toast.type === 'success' ? 'bg-emerald-950/95 text-emerald-300 border-emerald-550' : 'bg-rose-950/95 text-rose-300 border-rose-550'}`}>
          <span className="text-lg">{toast.type === 'success' ? '✅' : '❌'}</span>
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
};

export default App;
