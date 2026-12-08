import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const packageUrl = new URL("../node_modules/@opennextjs/cloudflare/package.json", import.meta.url);
const { bin } = JSON.parse(readFileSync(packageUrl, "utf8"));
const cli = fileURLToPath(new URL(bin["opennextjs-cloudflare"], packageUrl));
const env = { ...process.env };
delete env.ZIPDROP_BUILD_DIR;
env.NEXT_PUBLIC_ZIPDROP_CLOUDFLARE = "1";
env.NEXT_PUBLIC_API_URL = "https://api.getzipdrop.com";

const result = spawnSync(process.execPath, [cli, "build", ...process.argv.slice(2)], {
  cwd: fileURLToPath(new URL("..", import.meta.url)),
  env,
  stdio: "inherit",
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
