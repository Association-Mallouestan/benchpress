import { spawn } from "node:child_process";

const commands = [
  {
    name: "style watcher",
    command: "npm",
    args: ["run", "styles:watch"],
  },
  {
    name: "script watcher",
    command: "npm",
    args: ["run", "scripts:watch"],
  },
  {
    name: "Eleventy dev server",
    command: "npx",
    args: [
      "eleventy",
      "--serve",
      "--port=8080",
      `--pathprefix=${process.env.SITE_BASE_PATH || "/"}`,
    ],
  },
];

const children = commands.map(({ command, args }) =>
  spawn(command, args, { stdio: "inherit" })
);
let stopping = false;
let exitCode = 0;

function stop(code) {
  if (stopping) return;

  stopping = true;
  exitCode = code;
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill("SIGTERM");
    }
  }
}

for (const [index, child] of children.entries()) {
  child.on("error", (error) => {
    console.error(`Failed to start ${commands[index].name}:`, error);
    stop(1);
  });

  child.on("exit", (code, signal) => {
    if (!stopping) {
      console.error(
        `${commands[index].name} exited unexpectedly (code ${code}, signal ${signal}).`
      );
      stop(code === 0 ? 1 : code ?? 1);
    }

    if (children.every((process) => process.exitCode !== null || process.signalCode !== null)) {
      process.exitCode = exitCode;
    }
  });
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
