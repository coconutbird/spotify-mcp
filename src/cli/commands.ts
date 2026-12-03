import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import type { AppContext } from "../app-context.ts";
import { openBrowser } from "../auth/browser.ts";
import { resolveSettings, storeClientId } from "../config/settings.ts";
import { createMcpServer } from "../server.ts";

export interface CommandOptions {
  clientId?: string | undefined;
}

export type Command = (context: AppContext, options: CommandOptions) => Promise<void>;

/** stdout carries the MCP protocol, so every human-facing message goes to stderr. */
function log(message: string): void {
  process.stderr.write(`${message}\n`);
}

export const COMMANDS: Record<string, Command> = {
  serve: async (context) => {
    await createMcpServer(context).connect(new StdioServerTransport());
  },

  auth: async (context, { clientId }) => {
    if (clientId !== undefined) await storeClientId(context.storage, clientId);
    const { redirectUri } = await resolveSettings(context.storage);
    const pending = await context.login.start();
    log(`Register this Redirect URI in your Spotify app: ${redirectUri}`);
    log(`Opening the browser. If it does not open, visit:\n${pending.url}`);
    openBrowser(pending.url);
    await pending.done;
    const profile = await context.spotify.user.getProfile();
    log(`Logged in as ${profile.display_name ?? profile.id}. Token stored in ${context.storage.dir}`);
  },

  status: async (context) => {
    const [settings, token] = await Promise.all([
      resolveSettings(context.storage),
      context.storage.token.read(),
    ]);
    log(`Data directory: ${context.storage.dir}`);
    log(`Client ID:      ${settings.clientId ?? "(not set)"}`);
    log(`Redirect URI:   ${settings.redirectUri}`);
    log(`Logged in:      ${token ? "yes" : "no"}`);
  },

  logout: async (context) => {
    await context.storage.token.delete();
    log("Removed the stored Spotify token.");
  },

  reset: async (context) => {
    await context.storage.clear();
    log(`Deleted ${context.storage.dir}.`);
  },
};
