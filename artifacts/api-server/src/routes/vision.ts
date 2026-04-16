import { Router, type Request, type Response } from "express";
import OpenAI from "openai";

const router = Router();

router.post("/vision/ocr", async (req: Request, res: Response) => {
  if (!req.session.userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const { image } = req.body as { image?: string };
  if (!image) {
    res.status(400).json({ error: "image required" });
    return;
  }

  const baseUrl = process.env["AI_INTEGRATIONS_OPENAI_BASE_URL"];
  const apiKey = process.env["AI_INTEGRATIONS_OPENAI_API_KEY"];

  if (!baseUrl || !apiKey) {
    res.status(503).json({ error: "AI integration not configured" });
    return;
  }

  try {
    const client = new OpenAI({ baseURL: baseUrl, apiKey });

    const response = await client.chat.completions.create({
      model: "gpt-4o",
      max_tokens: 100,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Você é um leitor de etiquetas de estoque. Leia o NOME DO PRODUTO visível nesta imagem. Retorne APENAS o nome do produto, sem explicações, sem pontuação extra. Se não houver texto de produto claro, retorne vazio.",
            },
            {
              type: "image_url",
              image_url: { url: `data:image/jpeg;base64,${image}`, detail: "low" },
            },
          ],
        },
      ],
    });

    const text = response.choices[0]?.message?.content?.trim() ?? "";
    res.json({ text });
  } catch (err) {
    console.error("Vision OCR error:", err);
    res.status(500).json({ error: "Erro ao processar imagem" });
  }
});

export default router;
