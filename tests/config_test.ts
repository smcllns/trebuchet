import { assertEquals } from "std/assert";
import { initConfig, loadConfig } from "../src/config.ts";

Deno.test("initConfig writes stable config and loadConfig reads it", async () => {
  const home = await Deno.makeTempDir();

  const created = await initConfig({ home, url: "http://localhost:8787" });
  const loaded = await loadConfig({ home });

  assertEquals(created.url, "http://localhost:8787");
  assertEquals(created.secret.length > 20, true);
  assertEquals(loaded.secret, created.secret);

  const second = await initConfig({ home, url: "http://localhost:8787" });
  assertEquals(second.secret, created.secret);
});
