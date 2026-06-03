import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Content } from "@google/genai";
import { getSystemInstruction } from "./constants";

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Gemini Client
const getAiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY environment variable is required");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      }
    }
  });
};

const LEVEL_UP_TOKEN = "||LEVEL_COMPLETE||";

// API: Start Session
app.post("/api/gemini/start-session", async (req, res) => {
  try {
    const { style, startingLevel, history = [], superMission } = req.body;
    const ai = getAiClient();

    const geminiHistory: Content[] = history.map((msg: any) => ({
      role: msg.role === 'user' ? 'user' : 'model',
      parts: [{ text: msg.text }]
    }));

    const chatSession = ai.chats.create({
      model: 'gemini-3.5-flash',
      config: {
        systemInstruction: getSystemInstruction(style, superMission),
        temperature: 0.7,
      },
      history: geminiHistory
    });

    let message = `שלום! התחל את האימון עבור משימת העל: ${superMission}. הסבר בקצרה את שלב 1 (זהות) ותן את המשימה הראשונה.`;
    if (startingLevel > 1) {
      message = `דלג על ההקדמה. התחל ישירות בשלב ${startingLevel} עבור משימת העל: ${superMission}.`;
    }

    const result = await chatSession.sendMessage({ message });
    res.json({ text: result.text || "" });
  } catch (error: any) {
    console.error("Failed to start chat session on server:", error);
    res.status(500).json({ error: error.message || "Failed to start chat session" });
  }
});

// API: Message
app.post("/api/gemini/message", async (req, res) => {
  try {
    const { style, superMission, history = [], message } = req.body;
    const ai = getAiClient();

    // Mapping history to exclude the final user message since we pass it in sendMessageStream
    const geminiHistory: Content[] = history.map((msg: any) => ({
      role: msg.role === 'user' ? 'user' : 'model',
      parts: [{ text: msg.text }]
    }));

    const chatSession = ai.chats.create({
      model: 'gemini-3.5-flash',
      config: {
        systemInstruction: getSystemInstruction(style, superMission),
        temperature: 0.7,
      },
      history: geminiHistory
    });

    const result = await chatSession.sendMessageStream({ message });
    let fullText = "";
    for await (const chunk of result) {
      fullText += chunk.text || "";
    }
    const isLevelUp = fullText.includes(LEVEL_UP_TOKEN);

    res.json({ text: fullText, isLevelUp });
  } catch (error: any) {
    console.error("Failed to process message on server:", error);
    res.status(500).json({ error: error.message || "Failed to process message" });
  }
});

// Vite Integration
async function main() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

main().catch(err => {
  console.error("Error setting up server:", err);
});
