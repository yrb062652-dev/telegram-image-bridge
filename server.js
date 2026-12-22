const express = require("express");
const app = express();
app.use(express.json({ limit: "20mb" }));

const PORT = process.env.PORT || 10000;
const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN;
const WORKER_SECRET = process.env.WORKER_SECRET;

app.get("/", (req, res) => {
  res.send("Telegram Gemini Bridge is running!");
});

app.post("/telegram-image", async (req, res) => {
  try {
    const authHeader = req.headers["x-worker-secret"];
    if (WORKER_SECRET && authHeader !== WORKER_SECRET) {
      return res.status(401).json({ success: false, error: "Unauthorized" });
    }

    const { file_id, api_key, model, body } = req.body;
    if (!file_id || !api_key || !body) {
      return res.status(400).json({ success: false, error: "Missing fields" });
    }

    const tgBase = "https://" + ["api", "telegram", "org"].join(".");
    const fileRes = await fetch(`${tgBase}/bot${TELEGRAM_TOKEN}/getFile?file_id=${file_id}`);
    const fileData = await fileRes.json();

    if (!fileData.ok) {
      return res.status(400).json({ success: false, error: "Telegram getFile failed" });
    }

    const imgUrl = `${tgBase}/file/bot${TELEGRAM_TOKEN}/${fileData.result.file_path}`;
    const imgRes = await fetch(imgUrl);
    const buffer = Buffer.from(await imgRes.arrayBuffer());
    const base64 = buffer.toString("base64");

    if (body.contents && body.contents.length > 0) {
      const lastMsg = body.contents[body.contents.length - 1];
      lastMsg.parts.push({
        inlineData: {
          mimeType: "image/jpeg",
          data: base64
        }
      });
    }

    const primaryModel = model || "gemini-3.5-flash-lite";
    const modelsList = [primaryModel, "gemini-3.5-flash", "gemini-3.8-flash"];
    const gemBase = "https://" + ["generativelanguage", "googleapis", "com"].join(".");

    let lastGemData = null;

    for (const currentModel of modelsList) {
      const gemUrl = `${gemBase}/v1beta/models/${currentModel}:generateContent?key=${api_key}`;
      const gemRes = await fetch(gemUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });

      const gemData = await gemRes.json();
      lastGemData = gemData;

      if (gemData.candidates && gemData.candidates[0] && gemData.candidates[0].content) {
        return res.json(gemData);
      }
    }

    return res.json(lastGemData);

  } catch (err) {
    return res.status(500).json({ error: { message: err.message } });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}`);
});
