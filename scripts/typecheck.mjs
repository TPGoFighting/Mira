import fs from "node:fs";
import path from "node:path";

const requiredFiles = [
  "src/types/index.js",
  "src/services/tasks/index.js",
  "src/services/schedule/index.js",
  "src/services/settings/index.js",
  "src/services/agentConfig/index.js",
  "src/services/conversations/index.js",
  "src/services/messages/index.js",
  "src/services/chat/index.js",
  "src/services/memory/index.js",
  "src/components/tasks/TasksPage.jsx",
  "src/components/schedule/SchedulePage.jsx",
  "src/components/settings/SettingsPage.jsx",
  "src/components/settings/AgentSettingsPage.jsx",
  "src/components/memory/MemoryPage.jsx",
];

const missing = requiredFiles.filter((file) => !fs.existsSync(path.resolve(file)));

if (missing.length) {
  console.error(`Missing required files:\n${missing.join("\n")}`);
  process.exit(1);
}

console.log("JS structure check passed. This project does not use TypeScript.");
