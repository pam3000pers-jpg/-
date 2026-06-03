import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

function cleanContent(content: string): string {
  const thinkStartMatch = content.match(/<think\s*>/i);
  const thinkEndMatches = Array.from(content.matchAll(/<\/\s*think\s*>/gi));
  const thinkEndMatch = thinkEndMatches.length > 0 ? thinkEndMatches[thinkEndMatches.length - 1] : null;

  if (thinkStartMatch && thinkEndMatch) {
    const startIndex = thinkStartMatch.index!;
    const endIndex = thinkEndMatch.index!;
    const endLength = thinkEndMatch[0].length;
    return (
      content.substring(0, startIndex) +
      content.substring(endIndex + endLength)
    ).trim();
  } else if (thinkStartMatch) {
    const startIndex = thinkStartMatch.index!;
    return content.substring(0, startIndex).trim();
  } else if (thinkEndMatch) {
    const endIndex = thinkEndMatch.index!;
    const endLength = thinkEndMatch[0].length;
    return content.substring(endIndex + endLength).trim();
  }
  return content;
}

export async function POST(req: Request) {
  try {
    const { messages, reasoning } = await req.json();

    if (!messages || !Array.isArray(messages)) {
      return new Response(JSON.stringify({ error: "Invalid messages format" }), {
        status: 400,
      });
    }

    const contents = messages.map((m: any) => {
      let content = m.content;
      if (!reasoning && m.role !== "user") {
        content = cleanContent(content);
      }
      return {
        role: m.role === "user" ? "user" : "model",
        parts: [{ text: content }],
      };
    });

    const models = ["gemini-3.5-flash", "gemini-3.1-flash-lite"];

    let responseIterator = null;
    let firstChunk: any = null;
    let lastError: any = null;

    for (let i = 0; i < models.length; i++) {
      const model = models[i];
      try {
        const streamResult = await ai.models.generateContentStream({
          model,
          contents,
          config: {
            systemInstruction: reasoning 
              ? "ВНИМАНИЕ: ЖЕСТКИЙ ФОРМАТ ОТВЕТА.\nВы работаете в режиме Глубокого Рассуждения.\nВЫ ОБЯЗАНЫ ОТВЕЧАТЬ СТРОГО ПО СЛЕДУЮЩЕМУ ШАБЛОНУ:\n\n<think>\nЗдесь вы пишете свои подробные мысли, пошаговый логический анализ и план.\n</think>\nЗдесь вы пишете окончательный, понятный ответ для пользователя.\n\nПРАВИЛА:\n1. Ответ ВООБЩЕ не должен начинаться с обычного текста, он ОБЯЗАН начинаться с <think>.\n2. ЗАПРЕЩЕНО писать финальный ответ пользователю внутри тегов <think>.\n3. ОБЯЗАТЕЛЬНО закройте тег </think> ровно в таком виде, прежде чем давать финальный ответ!\n4. Если вы забудете </think>, система сломается."
              : "Вы - умный, вежливый и полезный ИИ-ассистент, помогающий пользователю в повседневной жизни. ВАЖНО: В этом режиме ВАМ СТРОГО ЗАПРЕЩЕНО использовать теги <think> и </think>. Отвечайте пользователю напрямую, без внутренних размышлений. Общайтесь на русском языке.",
          }
        });

        const iterator = streamResult[Symbol.asyncIterator]();
        const firstResult = await iterator.next();
        if (!firstResult.done) {
          firstChunk = firstResult.value;
        }
        responseIterator = iterator;
        console.log(`Successfully connected and validated stream using model ${model}`);
        break;
      } catch (err: any) {
        lastError = err;
        console.warn(`Model generation attempt ${i + 1} (${model}) failed:`, err?.message || err);
      }
    }

    if (!responseIterator && !firstChunk) {
      throw lastError || new Error("All model API attempts failed");
    }

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          if (firstChunk) {
            const chunkText = firstChunk.text;
            if (chunkText) {
              controller.enqueue(encoder.encode(chunkText));
            }
          }
          if (responseIterator) {
            for await (const chunk of responseIterator) {
              const chunkText = chunk.text;
              if (chunkText) {
                controller.enqueue(encoder.encode(chunkText));
              }
            }
          }
        } catch (err) {
          console.error("Streaming error:", err);
          controller.error(err);
        } finally {
          controller.close();
        }
      }
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Transfer-Encoding': 'chunked',
      }
    });
  } catch (error: any) {
    console.error("Chat API Error:", error);
    const errMessage = error?.message || "";
    const errStatus = error?.status;
    const isQuota = 
      errStatus === 429 || 
      errMessage.includes("429") || 
      errMessage.includes("RESOURCE_EXHAUSTED") || 
      errMessage.includes("quota") || 
      errMessage.includes("Quota");
    
    if (isQuota) {
      return new Response(
        JSON.stringify({
          error: "QUOTA_EXCEEDED",
          message: "Превышена квота запросов (Rate Limit / Quota Exceeded). Пожалуйста, подождите 1 минуту перед отправкой следующего сообщения."
        }),
        { 
          status: 429, 
          headers: { "Content-Type": "application/json" } 
        }
      );
    }

    return new Response(
      JSON.stringify({ 
        error: "Internal Server Error",
        message: error instanceof Error ? error.message : String(error)
      }),
      { 
        status: 500,
        headers: { "Content-Type": "application/json" }
      }
    );
  }
}
