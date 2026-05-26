export type TrebuchetConfig = {
  url: string;
  secret: string;
  home: string;
  stateDir: string;
};

export type ConfigOptions = {
  home?: string;
  url?: string;
};

type ConfigFile = {
  url: string;
  secret: string;
};

export async function initConfig(options: ConfigOptions = {}): Promise<TrebuchetConfig> {
  const home = resolveHome(options.home);
  await Deno.mkdir(home, { recursive: true });
  const path = configPath(home);
  const existing = await readConfigFile(path);
  const file: ConfigFile = existing ?? {
    url: options.url ?? "http://localhost:8787",
    secret: crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", ""),
  };
  if (options.url) file.url = options.url;
  await Deno.writeTextFile(path, `${JSON.stringify(file, null, 2)}\n`);
  return finalizeConfig(home, file);
}

export async function loadConfig(options: ConfigOptions = {}): Promise<TrebuchetConfig> {
  const home = resolveHome(options.home);
  const file = await readConfigFile(configPath(home));
  if (!file) throw new Error(`missing_config:${configPath(home)}`);
  return finalizeConfig(home, file);
}

export function resolveHome(home = Deno.env.get("TREBUCHET_HOME")): string {
  if (home) return home;
  const userHome = Deno.env.get("HOME");
  if (!userHome) throw new Error("missing_HOME");
  return `${userHome}/.trebuchet`;
}

function finalizeConfig(home: string, file: ConfigFile): TrebuchetConfig {
  const url = Deno.env.get("TREBUCHET_URL") ?? file.url;
  const secret = Deno.env.get("TREBUCHET_SECRET") ?? file.secret;
  return {
    url,
    secret,
    home,
    stateDir: `${home}/state`,
  };
}

async function readConfigFile(path: string): Promise<ConfigFile | undefined> {
  try {
    return JSON.parse(await Deno.readTextFile(path)) as ConfigFile;
  } catch (error) {
    if (error instanceof Deno.errors.NotFound) return undefined;
    throw error;
  }
}

function configPath(home: string): string {
  return `${home}/config.json`;
}
