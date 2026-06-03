import { AppStyle, Message } from "../types";

let currentStyle: AppStyle = 'PROFESSIONAL';
let currentSuperMission: string = "משימה כללית";
let currentHistory: Message[] = [];

export const startChatSession = async (style: AppStyle, startingLevel: number = 1, history: Message[] = [], superMission: string = "משימה כללית"): Promise<string> => {
  currentStyle = style;
  currentSuperMission = superMission;
  currentHistory = [...history];

  const geminiHistoryHasModel = history.some(h => h.role === 'model');
  if (history.length > 0 && geminiHistoryHasModel) {
     // Just update context silently if we already have history
     return ""; 
  }

  try {
    const res = await fetch("/api/gemini/start-session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        style,
        startingLevel,
        history,
        superMission
      })
    });
    
    if (!res.ok) {
      throw new Error("Failed to start session on backend");
    }

    const data = await res.json();
    if (data.text) {
      currentHistory.push({ id: Date.now().toString(), role: 'model', text: data.text, level: startingLevel });
    }
    return data.text || "";
  } catch (error) {
    console.error("Failed to start chat:", error);
    return "חלה שגיאה בחיבור למאמן. אנא נסה שוב.";
  }
};

export const sendMessageToGemini = async (userMessage: string): Promise<{ text: string; isLevelUp: boolean }> => {
  try {
    // 1. Add user message
    currentHistory.push({ id: Date.now().toString(), role: 'user', text: userMessage, level: 0 });

    const res = await fetch("/api/gemini/message", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        style: currentStyle,
        superMission: currentSuperMission,
        history: currentHistory.slice(0, -1), // pass previous history
        message: userMessage
      })
    });

    if (!res.ok) {
      throw new Error("Failed to process message on backend");
    }

    const data = await res.json();
    
    // 2. Add model response to history
    if (data.text) {
      currentHistory.push({ id: Date.now().toString(), role: 'model', text: data.text, level: 0 });
    }

    return { text: data.text || "", isLevelUp: !!data.isLevelUp };
  } catch (error) {
    console.error("Error sending message:", error);
    return { text: "אני מתקשה לעבד את המידע כרגע. נסה שוב.", isLevelUp: false };
  }
};
