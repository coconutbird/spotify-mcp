import { LoginFlow } from "./auth/login-flow.ts";
import { TokenProvider } from "./auth/token-provider.ts";
import { Storage } from "./config/storage.ts";
import { SpotifyClient } from "./spotify/spotify-client.ts";

/** The object graph shared by the CLI and the MCP tools. */
export interface AppContext {
  storage: Storage;
  login: LoginFlow;
  spotify: SpotifyClient;
}

export function createAppContext(storage = new Storage()): AppContext {
  return {
    storage,
    login: new LoginFlow(storage),
    spotify: new SpotifyClient(new TokenProvider(storage)),
  };
}
