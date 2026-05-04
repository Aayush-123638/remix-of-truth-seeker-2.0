import { supabase } from "@/integrations/supabase/client";

export async function invokeFn<T = any>(name: string, body: unknown): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body: body as any });
  if (error) throw new Error(error.message || `Failed to call ${name}`);
  if (data && typeof data === "object" && "error" in data && (data as any).error) {
    throw new Error((data as any).error);
  }
  return data as T;
}

/**
 * News analyzer + AI assistant chat share this one Edge Function (`analyze-news`) and the same
 * server secret (`GROQ_API_KEY`). The handler branches on the body shape (see `supabase/functions/analyze-news`).
 */

export function analyzeNewsArticle<T = unknown>(body: { content: string; source?: string }) {
  return invokeFn<T>("analyze-news", body);
}

export function analyzeNewsAssistantChat(body: { messages: Array<{ role: string; content: string }> }) {
  return invokeFn<{ reply?: string }>("analyze-news", body);
}
