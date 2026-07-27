import { AppStyle, Message } from "../types";

/**
 * Starts a level chat session using Server-Sent Events (SSE) streaming.
 * Accepts only the history for the active level/series to ensure a clean context window.
 */
export const startChatSessionStream = async (
  style: AppStyle,
  startingLevel: number = 1,
  levelHistory: Message[] = [],
  superMission: string = "משימה כללית",
  onChunk?: (chunk: string, fullTextSoFar: string) => void
): Promise<string> => {
  const geminiHistoryHasModel = levelHistory.some(h => h.role === 'model');
  if (levelHistory.length > 0 && geminiHistoryHasModel) {
    return ""; 
  }

  try {
    const res = await fetch("/api/gemini/start-session-stream", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        style,
        startingLevel,
        history: levelHistory,
        superMission
      })
    });

    if (!res.ok || !res.body) {
      throw new Error("Failed to start streaming session from backend");
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let accumulatedText = "";
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith("data: ")) {
          try {
            const data = JSON.parse(trimmed.slice(6));
            if (data.error) throw new Error(data.error);
            if (data.chunk) {
              accumulatedText += data.chunk;
              if (onChunk) onChunk(data.chunk, accumulatedText);
            }
            if (data.done && data.fullText) {
              accumulatedText = data.fullText;
            }
          } catch (e) {
            console.error("Error parsing SSE line in startChatSessionStream:", e);
          }
        }
      }
    }

    return accumulatedText;
  } catch (error) {
    console.error("Failed to start chat:", error);
    return "חלה שגיאה בחיבור למאמן. אנא נסה שוב.";
  }
};

/**
 * Sends a message using SSE streaming.
 * Accepts levelHistory strictly scoped to the active level series.
 */
export const sendMessageToGeminiStream = async (
  style: AppStyle,
  superMission: string,
  levelHistory: Message[],
  userMessage: string,
  onChunk?: (chunk: string, fullTextSoFar: string) => void
): Promise<{ text: string; isLevelUp: boolean }> => {
  try {
    const res = await fetch("/api/gemini/message-stream", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        style,
        superMission,
        history: levelHistory,
        message: userMessage
      })
    });

    if (!res.ok || !res.body) {
      throw new Error("Failed to stream message from backend");
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let accumulatedText = "";
    let isLevelUp = false;
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith("data: ")) {
          try {
            const data = JSON.parse(trimmed.slice(6));
            if (data.error) throw new Error(data.error);
            if (data.chunk) {
              accumulatedText += data.chunk;
              if (onChunk) onChunk(data.chunk, accumulatedText);
            }
            if (data.done) {
              isLevelUp = !!data.isLevelUp;
              if (data.fullText) accumulatedText = data.fullText;
            }
          } catch (e) {
            console.error("Error parsing SSE line in sendMessageToGeminiStream:", e);
          }
        }
      }
    }

    return { text: accumulatedText, isLevelUp };
  } catch (error) {
    console.error("Error sending message:", error);
    return { text: "אני מתקשה לעבד את המידע כרגע. נסה שוב.", isLevelUp: false };
  }
};

