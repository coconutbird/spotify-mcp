import { createHash, randomBytes } from "node:crypto";
import { resolveSettings } from "../config/settings.ts";
import type { Storage, StoredToken } from "../config/storage.ts";
import { listenForCallback } from "./callback-server.ts";
import { SCOPES } from "./scopes.ts";
import { requestToken } from "./token-client.ts";

const AUTHORIZE_URL = "https://accounts.spotify.com/authorize";
/** How long a started login keeps listening for the browser redirect. */
const LOGIN_WINDOW_MS = 10 * 60_000;
const LOOPBACK_HOSTS: Record<string, true> = { "127.0.0.1": true, "[::1]": true };

export interface PendingLogin {
  /** The URL the user must open to approve access. */
  url: string;
  done: Promise<StoredToken>;
}

/** Runs the PKCE authorization-code flow; a login already in progress is reused. */
export class LoginFlow {
  private readonly storage: Storage;
  private pending: PendingLogin | undefined;

  constructor(storage: Storage) {
    this.storage = storage;
  }

  async start(): Promise<PendingLogin> {
    if (this.pending) return this.pending;

    const { clientId, redirectUri } = await resolveSettings(this.storage);
    if (clientId === undefined) {
      throw new Error(
        "No Spotify Client ID configured. Pass `client_id` to `authenticate`, set SPOTIFY_CLIENT_ID, or run `spotify-mcp auth --client-id <id>`.",
      );
    }
    const redirect = parseLoopbackRedirect(redirectUri);
    const verifier = randomBytes(64).toString("base64url");
    const state = randomBytes(16).toString("base64url");
    const { code } = listenForCallback(redirect, state, LOGIN_WINDOW_MS);

    const done = code
      .then((received) =>
        requestToken(clientId, {
          grant_type: "authorization_code",
          code: received,
          redirect_uri: redirectUri,
          code_verifier: verifier,
        }),
      )
      .then(async (token) => {
        await this.storage.token.write(token);
        return token;
      })
      .finally(() => {
        this.pending = undefined;
      });
    // A caller that stops waiting must not crash the process with an unhandled rejection.
    done.catch(() => undefined);

    this.pending = { url: authorizeUrl(clientId, redirectUri, verifier, state), done };
    return this.pending;
  }
}

function authorizeUrl(clientId: string, redirectUri: string, verifier: string, state: string): string {
  const url = new URL(AUTHORIZE_URL);
  url.search = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: redirectUri,
    code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    state,
    scope: SCOPES.join(" "),
  }).toString();
  return url.toString();
}

/** Spotify only accepts http redirects to a loopback IP literal, not `localhost`. */
function parseLoopbackRedirect(redirectUri: string): URL {
  const redirect = new URL(redirectUri);
  if (redirect.protocol !== "http:" || !LOOPBACK_HOSTS[redirect.hostname]) {
    throw new Error(
      `Redirect URI must be a loopback http URL such as http://127.0.0.1:8888/callback, got ${redirectUri}`,
    );
  }
  return redirect;
}
