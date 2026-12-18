"use server";

import { confirmByToken, unsubscribeByToken } from "@/lib/insightmail/service";

export async function confirmAction(token: string): Promise<{ ok: boolean; email?: string }> {
  try {
    const s = await confirmByToken(token);
    return s ? { ok: true, email: s.email } : { ok: false };
  } catch {
    return { ok: false };
  }
}

export async function unsubscribeAction(token: string): Promise<{ ok: boolean; email?: string }> {
  try {
    const s = await unsubscribeByToken(token);
    return s ? { ok: true, email: s.email } : { ok: false };
  } catch {
    return { ok: false };
  }
}
