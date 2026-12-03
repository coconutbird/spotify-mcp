import axios from "axios";
import { z } from "zod";

import type { StoredToken } from "../config/storage.ts";

const TOKEN_URL = "https://accounts.spotify.com/api/token";

const tokenResponseSchema = z.object({
  access_token: z.string(),
  refresh_token: z.string().optional(),
  expires_in: z.number(),
  scope: z.string().optional(),
});

const tokenErrorSchema = z.object({
  error: z.string().optional(),
  error_description: z.string().optional(),
});

export type Grant =
  | { grant_type: "authorization_code"; code: string; redirect_uri: string; code_verifier: string }
  | { grant_type: "refresh_token"; refresh_token: string };

/**
 * Trades a grant for tokens at the accounts service (PKCE: no client secret).
 * `previous` supplies the refresh token and scope when Spotify does not rotate them.
 */
export async function requestToken(
  clientId: string,
  grant: Grant,
  previous?: StoredToken,
): Promise<StoredToken> {
  let data: unknown;
  try {
    ({ data } = await axios.post<unknown>(TOKEN_URL, new URLSearchParams({ ...grant, client_id: clientId })));
  } catch (error) {
    if (!axios.isAxiosError(error) || !error.response) throw error;
    const body = tokenErrorSchema.safeParse(error.response.data).data;
    const detail = body?.error_description ?? body?.error ?? error.message;
    throw new Error(`Spotify token request failed (${error.response.status}): ${detail}`, { cause: error });
  }

  const body = tokenResponseSchema.parse(data);
  const refreshToken = body.refresh_token ?? previous?.refreshToken;
  if (refreshToken === undefined) throw new Error("Spotify returned no refresh token");
  return {
    clientId,
    accessToken: body.access_token,
    refreshToken,
    expiresAt: Date.now() + body.expires_in * 1000,
    scope: body.scope ?? previous?.scope ?? "",
  };
}
