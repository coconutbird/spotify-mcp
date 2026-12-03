import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import type { AppContext } from "./app-context.ts";
import { registerAuthTools } from "./tools/auth.tools.ts";
import { registerCatalogTools } from "./tools/catalog.tools.ts";
import { registerLibraryTools } from "./tools/library.tools.ts";
import { registerPlayerTools } from "./tools/player.tools.ts";
import { registerPlaylistTools } from "./tools/playlist.tools.ts";
import { registerStatsTools } from "./tools/stats.tools.ts";
import { VERSION } from "./version.ts";

export function createMcpServer(context: AppContext): McpServer {
  const server = new McpServer({ name: "spotify-mcp", version: VERSION });
  for (const register of [
    registerAuthTools,
    registerCatalogTools,
    registerPlayerTools,
    registerLibraryTools,
    registerPlaylistTools,
    registerStatsTools,
  ]) {
    register(server, context);
  }
  return server;
}
