const express = require("express");
const app = express();
app.use(express.json());

const PORT = process.env.PORT || 10000;
const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN;
const WORKER_SECRET = process.env.WORKER_SECRET;
const MAX_IMAGE_SIZE = parseInt(process.env.MAX_IMAGE_SIZE || "10485760", 10);

app.get("/", (req, res) => {
  res.send("Telegram Image Bridge is running!");
});

app.post("/telegram-image", async (req, res) => {
  try {
    const authHeader = req.headers["x-worker-secret"];
    if (WORKER_SECRET && authHeader !== WORKER_SECRET) {
      return res.status(401).json({ success: false, error: "Unauthorized" });
    }

    const { file_id } = req.body;
    if (!file_id) {
      return res.status(400).json({ success: false, error: "Missing file_id" });
    }

    if (!TELEGRAM_TOKEN) {
      return res.status(500).json({ success: false, error: "Missing TELEGRAM_TOKEN" });
    }

    const tgBase = "https://" + ["api", "telegram", "org"].join(".");
    const fileRes = await fetch(`${tgBase}/bot${TELEGRAM_TOKEN}/getFile?file_id=${file_id}`);
    const fileData = await fileRes.json();

    if (!fileData.ok) {
      return res.status(400).json({ success: false, error: "Telegram getFile failed" });
    }

    if (fileData.result.file_size && fileData.result.file_size > MAX_IMAGE_SIZE) {
      return res.status(413).json({ success: false, error: "Image too large" });
    }

    const rawTgUrl = `${tgBase}/file/bot${TELEGRAM_TOKEN}/${fileData.result.file_path}`;
    const wsrvBase = "https://" + ["wsrv", "nl"].join(".");
    const imgUrl = `${wsrvBase}/?url=${encodeURIComponent(rawTgUrl)}&w=512&output=jpg&q=65`;
    const imgRes = await fetch(imgUrl);
    
    const imgRes = await fetch(imgUrl);

    if (!imgRes.ok) {
      return res.status(400).json({ success: false, error: "Failed to download image" });
    }

    const arrayBuffer = await imgRes.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const base64 = buffer.toString("base64");

    return res.json({
      success: true,
      mimeType: imgRes.headers.get("content-type") || "image/jpeg",
      base64: base64,
      size: buffer.length
    });

  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}`);
});
