import { writeFile } from "node:fs/promises";
const origin = "https://yearbook-class-32.yearbook-picker.workers.dev";
const [type, round, version, ...args] = process.argv.slice(2);
if (
  !process.env.MANAGER ||
  !["status", "backup", "unlock", "resolve"].includes(type)
)
  throw Error(
    "Set MANAGER and specify status, backup, advance, unlock or resolve",
  );
const response = await fetch(origin + "/api/manage", {
  method: "POST",
  redirect: "error",
  headers: {
    Origin: origin,
    "Content-Type": "application/json",
    Authorization: "Bearer " + process.env.MANAGER,
  },
  body: JSON.stringify({
    type,
    round: Number(round),
    version: Number(version),
    seat: args[0],
    items: args.map(Number),
  }),
});
if (response.status === 409)
  console.log("Current state", await response.json());
else if (!response.ok) throw Error(String(response.status));
else if (type === "backup")
  await writeFile(
    "private-backup-" + Date.now() + ".json",
    await response.text(),
    { flag: "wx", mode: 0o600 },
  );
else console.log(await response.json());
