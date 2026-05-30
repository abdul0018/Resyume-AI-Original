import express from "express";
import path from "path";

const PORT = 3000;
const TELEGRAM_TOKEN = "8539634953:AAFtSSC4r_pyYApe_rPAuORe4A-5jsTKq6k";
const MINI_APP_URL = "https://ais-pre-3wpmdsco3kbcf6ihrxdc6r-204805763053.asia-southeast1.run.app";

let botUsername = "resyume_ai_bot";

async function startServer() {
  const app = express();
  app.use(express.json());

  // API Route: Bot info for the frontend
  app.get("/api/bot-info", (req, res) => {
    res.json({
      username: botUsername,
      appUrl: MINI_APP_URL
    });
  });

  // Serve static UI
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*all", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

// Telegram Bot Verification and Setup on startup
async function setupTelegramBot() {
  try {
    const res = await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/getMe`);
    if (res.ok) {
      const data = await res.json() as any;
      if (data.ok && data.result) {
        botUsername = data.result.username;
        console.log(`Telegram Bot verified: @${botUsername}`);
      }
    }
  } catch (err) {
    console.error("Error setting up Telegram Bot:", err);
  }

  // Set the chat menu button so they have the permanent bottom-left Open App action in the bot chat
  try {
    const menuButtonRes = await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/setChatMenuButton`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        menu_button: {
          type: "web_app",
          text: "Open Rezyume AI",
          web_app: {
            url: MINI_APP_URL
          }
        }
      })
    });
    const menuData = await menuButtonRes.json();
    console.log("Menu button setup response:", menuData);
  } catch (err) {
    console.error("Error setting up chat menu button:", err);
  }
}

// High performance, robust long polling service for bot events to handle /start interactions instantly
async function startTelegramPolling() {
  let offset = 0;
  console.log("Starting Telegram Bot long polling...");
  while (true) {
    try {
      const response = await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/getUpdates?offset=${offset}&timeout=30`);
      if (!response.ok) {
        throw new Error(`Failed to fetch updates from Telegram: ${response.statusText}`);
      }
      const data = await response.json() as { ok: boolean, result: any[] };
      if (data.ok && data.result.length > 0) {
        for (const update of data.result) {
          offset = update.update_id + 1;
          if (update.message && update.message.text) {
            const chatId = update.message.chat.id;
            const text = update.message.text.trim();
            const fromUser = update.message.from;
            const langCode = fromUser?.language_code || "uz";
            
            if (text.startsWith("/start")) {
              const userName = fromUser?.first_name || "do'st";
              const welcomeMessage = `👋 Assalomu alaykum, ${userName}!\n\nRezyume AI ga xush kelibsiz!\n\nBir necha daqiqa ichida o‘zbek, rus yoki ingliz tilida zamonaviy va professional rezyume yarating.\n\nBoshlash uchun quyidagi tugmani bosing. 🚀`;
              const buttonText = "Boshlash 🚀";
              
              const inlineKeyboard = {
                inline_keyboard: [
                  [
                    {
                      text: buttonText,
                      web_app: {
                        url: MINI_APP_URL
                      }
                    }
                  ]
                ]
              };
              
              await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  chat_id: chatId,
                  text: welcomeMessage,
                  reply_markup: inlineKeyboard
                })
              });
            }
          }
        }
      }
    } catch (error) {
      console.error("Error in Telegram polling loop:", error);
      // Wait 5 seconds before retrying to prevent aggressive loops if network/server issue
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
  }
}

async function boot() {
  await startServer();
  await setupTelegramBot();
  // We run polling in background without blocking server boot
  startTelegramPolling();
}

boot();
