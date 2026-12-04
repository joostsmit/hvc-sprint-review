import Anthropic from "@anthropic-ai/sdk";
import type { WorkItem } from "./azure-devops";

const client = new Anthropic(); // reads ANTHROPIC_API_KEY from env

export async function generateSprintSummary(params: {
  sprintName: string;
  pbis: WorkItem[];
  spikes: WorkItem[];
  bugs: WorkItem[];
  totalEffort: number;
  completedEffort: number;
}): Promise<string> {
  const { sprintName, pbis, spikes, bugs, totalEffort, completedEffort } = params;

  const doneStates = new Set(["Done", "Closed", "Resolved"]);
  const backlogItems = [...pbis, ...spikes];
  const doneBacklog = backlogItems.filter((i) => doneStates.has(i.state));
  const openBacklog = backlogItems.filter((i) => !doneStates.has(i.state));
  const doneBugs = bugs.filter((i) => doneStates.has(i.state));

  const backlogList = backlogItems
    .map((i) => `- [${i.state}] ${i.type === "Spike" ? "(Spike) " : ""}${i.title} (${i.effort ?? 0} SP)`)
    .join("\n");
  const bugList = bugs.map((i) => `- [${i.state}] ${i.title}`).join("\n");

  const userMessage = `Sprint: ${sprintName}

Backlog items — PBI's en Spikes (${doneBacklog.length}/${backlogItems.length} afgerond):
${backlogList || "Geen items"}

Bugs (${doneBugs.length}/${bugs.length} opgelost):
${bugList || "Geen bugs"}

Story points gepland: ${totalEffort}
Story points afgerond: ${completedEffort}
Niet afgerond: ${openBacklog.map((i) => i.title).join(", ") || "geen"}`;

  const message = await client.messages.create({
    model: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-6",
    max_tokens: 400,
    system: `Je schrijft de sprint review samenvatting voor het Installaties & Onderhoud domeinteam van HVC — een organisatie die afvalenergiecentrales, groen gas installaties en composteerinstallaties beheert en onderhoudt.

De samenvatting wordt gelezen door teamleden en direct leidinggevenden als onderdeel van het sprint review rapport.

Schrijf precies 3 zinnen in lopende tekst, geen opsommingen of bullets.
Zin 1: wat is er concreet afgerond (benoem 2-3 opvallende items bij naam).
Zin 2: benoem altijd alle Spikes die in de sprint zaten — afgerond én lopend — en alle opgeloste bugs als die er zijn.
Zin 3: wat is doorgeschoven en, indien relevant, waarom dat logisch is.

Schrijf zakelijk en feitelijk. Geen aanmoedigingen, superlattieven of waardeoordelen.
Geen markdown in de output. Geen afkortingen uitleggen tenzij nodig.
WV in een taaknaam staat voor Werkvergunning.`,
    messages: [{ role: "user", content: userMessage }],
  });

  const block = message.content[0];
  if (block.type !== "text") throw new Error("Unexpected response type from Claude");
  return block.text;
}
