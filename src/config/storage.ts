import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { z } from "zod";

export const appConfigSchema = z.object({
  clientId: z.string().min(1).optional(),
  redirectUri: z.url().optional(),
});
export type AppConfig = z.infer<typeof appConfigSchema>;

export const storedTokenSchema = z.object({
  clientId: z.string(),
  accessToken: z.string(),
  refreshToken: z.string(),
  /** Epoch milliseconds. */
  expiresAt: z.number(),
  scope: z.string(),
});
export type StoredToken = z.infer<typeof storedTokenSchema>;

/** A JSON file validated against a schema on every read. */
export class JsonFile<T> {
  private readonly path: string;
  private readonly schema: z.ZodType<T>;

  constructor(path: string, schema: z.ZodType<T>) {
    this.path = path;
    this.schema = schema;
  }

  async read(): Promise<T | undefined> {
    let text: string;
    try {
      text = await readFile(this.path, "utf8");
    } catch (error) {
      if (isNotFound(error)) return undefined;
      throw error;
    }
    return this.schema.parse(JSON.parse(text));
  }

  async write(value: T): Promise<void> {
    await mkdir(dirname(this.path), { recursive: true, mode: 0o700 });
    await writeFile(this.path, JSON.stringify(value, null, 2), { mode: 0o600 });
  }

  async delete(): Promise<void> {
    await rm(this.path, { force: true });
  }
}

/** Everything the server persists lives in one directory; deleting it removes every trace. */
export class Storage {
  readonly dir: string;
  readonly config: JsonFile<AppConfig>;
  readonly token: JsonFile<StoredToken>;

  constructor(dir = defaultDataDir()) {
    this.dir = dir;
    this.config = new JsonFile(join(dir, "config.json"), appConfigSchema);
    this.token = new JsonFile(join(dir, "token.json"), storedTokenSchema);
  }

  async clear(): Promise<void> {
    await rm(this.dir, { recursive: true, force: true });
  }
}

function defaultDataDir(): string {
  return process.env["SPOTIFY_MCP_HOME"] ?? join(homedir(), ".spotify-mcp");
}

function isNotFound(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}
