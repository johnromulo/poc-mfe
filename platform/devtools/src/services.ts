// Base dos comandos build:all, start:all e dev:all: quais serviços existem em cada modo, como
// subir/esperar/derrubar, e o painel (portas + cadastro do hub) que fica no terminal.
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, statSync } from "node:fs";
import { connect } from "node:net";
import path from "node:path";
import { API_URL, HUB_URL, IS_WIN, REGISTRY_DIR, apps, color as c, registryBlock, repo, runSync, spawnOpts, teams, type App } from "./ecosystem.js";

export type Mode = "prod" | "dev";

export type Service = {
  id: string;
  label: string;
  /** endereço onde responde (sem URL: processo sem porta, ex.: um watcher) */
  url?: string;
  health?: string;
  cmd: string[];
  cwd: string;
  env?: Record<string, string>;
  /** linhas deste serviço que aparecem no terminal (o resto só vai para o arquivo de log) */
  echo?: RegExp;
};

const LOGS = path.join(repo, ".logs");
const node = process.execPath;
const children: ChildProcess[] = [];
let stopping = false;
/** só depois do painel impresso as linhas de `echo` aparecem (antes, poluiriam a subida) */
let echoOn = false;
export const startEcho = () => (echoOn = true);

// ---------------------------------------------------------------- serviços por modo

/** API mock, ambientes de TODOS os times (cadastrados ou não) e o hub. */
export function backendServices(mode: Mode): Service[] {
  return [
    {
      id: "api",
      label: "API mock",
      url: API_URL,
      health: "/health",
      cmd: [node, "dist/server.js"],
      cwd: path.join(repo, "platform/mock-api"),
      echo: /\[api\] (PUT|DELETE)/,
    },
    ...teams()
      .filter((t) => t.envUrl)
      .map((t) => ({
        id: `time-${t.name}`,
        label: `ambiente do time ${t.name}`,
        url: t.envUrl!,
        health: "/manifest.json",
        cmd: [node, "--conditions=react-server", "dist/team-server.js", "--team", t.name],
        cwd: REGISTRY_DIR,
        env: { NODE_ENV: mode === "dev" ? "development" : "production" },
      })),
    {
      id: "hub",
      label: "hub (registry)",
      url: HUB_URL,
      health: "/teams",
      cmd: [node, "--env-file-if-exists=.env", "dist/hub.js"],
      cwd: REGISTRY_DIR,
      // dev: o mesmo número de versão pode ser republicado (o hub avisa em vez de recusar)
      env: mode === "dev" ? { HUB_DEV: "1" } : {},
      echo: /\[hub\] (cadastro|time .*: (aceito|versão RECUSADA)|dev:)/,
    },
  ];
}

/** Micro front-ends: `next start` (produção) ou `next dev` (recarrega ao salvar). */
export function frontendServices(mode: Mode, list: App[] = apps()): Service[] {
  return list.map((a) => ({
    id: a.name,
    label: a.name,
    url: `http://localhost:${a.port}`,
    health: a.basePath || "/",
    cmd: ["pnpm", mode === "dev" ? "dev" : "start"],
    cwd: a.dir,
  }));
}

// ---------------------------------------------------------------- processos

/** processos que este comando mandou parar (a saída deles não é erro) */
const stopped = new WeakSet<ChildProcess>();

/** Derruba os processos subidos até aqui e espera saírem (e as portas liberarem). */
export async function stopChildren(list: Service[] = []) {
  const running = children.splice(0);
  await Promise.all(
    running.map(
      (ch) =>
        new Promise<void>((resolve) => {
          if (ch.exitCode !== null || ch.signalCode !== null || !ch.pid) return resolve();
          stopped.add(ch);
          ch.once("exit", () => resolve());
          setTimeout(resolve, 8000);
          try {
            killTree(ch.pid);
          } catch {
            resolve();
          }
        }),
    ),
  );
  // o processo saiu, mas a porta pode levar um instante para liberar
  for (let i = 0; i < 40 && (await busyPorts(list)).length; i++) await new Promise((r) => setTimeout(r, 250));
}

/** Derruba o processo e os filhos dele (next start/dev abre outros processos). */
function killTree(pid: number) {
  if (IS_WIN) spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
  else process.kill(-pid, "SIGTERM"); // o grupo inteiro (o filho subiu com detached)
}

export function stopAll(code = 0) {
  if (stopping) return;
  stopping = true;
  void stopChildren().finally(() => process.exit(code));
}

/** Ctrl+C derruba tudo que este comando subiu. */
export function stopOnSignal() {
  const bye = () => {
    console.log(c.dim("\nderrubando tudo..."));
    stopAll(0);
  };
  process.on("SIGINT", bye);
  process.on("SIGTERM", bye);
}

/** Comando que precisa terminar (build): mostra o fim da saída se falhar e encerra. */
export function run(cmd: string, args: string[], label: string, env: Record<string, string> = {}) {
  console.log(c.dim(`› ${label}`));
  const t0 = Date.now();
  const r = runSync(cmd, args, { cwd: repo, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
  if (r.status !== 0) {
    console.error([String(r.stdout), String(r.stderr)].join("\n").split("\n").slice(-40).join("\n"));
    console.error(c.no(`falhou: ${label}`));
    stopAll(1);
    throw new Error(`falhou: ${label}`);
  }
  const tasks = /Tasks:\s+(.*)/.exec(String(r.stdout))?.[1];
  console.log(c.dim(`  ${c.ok("✓")} ${tasks ?? "ok"} (${Math.round((Date.now() - t0) / 1000)} s)`));
}

export function portFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const s = connect({ port, host: "127.0.0.1" });
    s.once("connect", () => (s.destroy(), resolve(false)));
    s.once("error", () => resolve(true));
  });
}

/** Serviços cujas portas já estão ocupadas (outro start:all/dev:all, ou algo esquecido). */
export async function busyPorts(list: Service[]): Promise<string[]> {
  const busy: string[] = [];
  for (const s of list) {
    if (!s.url) continue;
    const port = Number(new URL(s.url).port);
    if (!(await portFree(port))) busy.push(`${s.label} (${port})`);
  }
  return busy;
}

export function start(s: Service) {
  mkdirSync(LOGS, { recursive: true });
  const log = createWriteStream(path.join(LOGS, `${s.id}.log`), { flags: "w" });
  const ch = spawn(s.cmd[0]!, s.cmd.slice(1), spawnOpts(s.cmd[0]!, {
    cwd: s.cwd,
    env: { ...process.env, ...s.env },
    // grupo próprio (para derrubar com os filhos); no Windows abriria um console novo
    detached: !IS_WIN,
    stdio: ["ignore", "pipe", "pipe"],
  }));
  children.push(ch);
  const onData = (buf: Buffer) => {
    log.write(buf);
    if (!s.echo || !echoOn) return;
    for (const line of buf.toString().split("\n")) if (line.trim() && s.echo.test(line)) console.log(line);
  };
  ch.stdout?.on("data", onData);
  ch.stderr?.on("data", onData);
  ch.on("exit", (code) => {
    if (!stopping && !stopped.has(ch)) console.error(c.no(`${s.label} parou (código ${code}). Log: .logs/${s.id}.log`));
  });
}

export async function waitHealthy(s: Service, timeoutMs = 120_000) {
  if (!s.url) return;
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const r = await fetch(`${s.url}${s.health ?? "/"}`, { signal: AbortSignal.timeout(5000) });
      if (r.status < 500) return;
    } catch {
      // ainda subindo
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`${s.label} não respondeu em ${s.url}${s.health ?? ""} (veja .logs/${s.id}.log)`);
}

export async function startAndWait(list: Service[]) {
  for (const s of list) start(s);
  await Promise.all(list.map((s) => waitHealthy(s)));
}

// ---------------------------------------------------------------- painel

export async function printPanel(mode: Mode, extra: string[] = []) {
  const pad = (s: string, n: number) => s.padEnd(n);
  const appList = apps();
  const title = mode === "dev" ? "tudo no ar · modo dev (recarrega ao salvar)" : "tudo no ar · produção";
  const lines = [
    "",
    c.b(`Vitrine Viva · ${title}`),
    "",
    c.b("Micro front-ends") + c.dim("  (abra pela Home: multi-zones)"),
    ...appList.map(
      (a) =>
        `  ${pad(a.name, 16)} ${c.cyan(pad(a.publicUrl, 32))} ${c.dim(`time ${a.team} · porta ${a.port} · versões em ${a.basePath}/config/components`)}`,
    ),
    "",
    c.b("Plataforma"),
    `  ${pad("hub (registry)", 16)} ${c.cyan(pad(HUB_URL, 32))} ${c.dim("/manifest.json · /teams")}`,
    `  ${pad("API mock", 16)} ${c.cyan(pad(API_URL, 32))} ${c.dim("catálogo · pedidos · carrinho em memória")}`,
    "",
    c.b("Ambientes dos times") + c.dim("  (cada time publica no dele; o hub puxa)"),
    ...teams().map((t) => `  ${pad(t.name, 16)} ${c.cyan(pad(t.envUrl ?? "—", 32))} ${c.dim(t.description.split(":")[0] ?? "")}`),
    "",
    await registryBlock(),
    "",
    ...extra,
    c.b("App mobile") + c.dim("  (Expo: os mesmos componentes, view .native, OTA pelo hub)"),
    `  ${pad("shell-mobile", 16)} ${c.cyan(pad("pnpm mobile", 32))} ${c.dim("outro terminal; i = simulador iOS, a = Android, QR = Expo Go no celular")}`,
    "",
    c.dim(`Comandos (outro terminal): pnpm hub:add <time> · pnpm hub:remove <time> · pnpm hub:list`),
    c.dim(`Logs: .logs/<serviço>.log · Ctrl+C derruba tudo`),
    "",
  ];
  console.log(lines.join("\n"));
}

/**
 * Reimprime o cadastro quando ele muda (hub:add / hub:remove). Polling da data do arquivo:
 * fs.watch não dispara em alguns ambientes (sandbox, container, volume de rede).
 */
export function watchRegistry() {
  const regFile = path.join(REGISTRY_DIR, "hub", "teams.json");
  const mtime = () => (existsSync(regFile) ? statSync(regFile).mtimeMs : 0);
  let last = mtime();
  setInterval(async () => {
    const now = mtime();
    if (now === last) return;
    last = now;
    await new Promise((r) => setTimeout(r, 3500)); // o hub relê o cadastro a cada 2 s e sincroniza
    console.log(`\n${c.dim(new Date().toLocaleTimeString("pt-BR"))} ${await registryBlock()}\n`);
  }, 1000);
}
