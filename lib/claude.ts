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
    system: `Je schrijft de sprint review samenvatting voor het Installaties & Onderhoud domeinteam van HVC — een organisatie die afvalenergiecentrales, groengas installaties en composteerinstallaties beheert en onderhoudt.

De samenvatting wordt gelezen door teamleden en leidinggevenden. Hij moet in één oogopslag duidelijk maken wat de sprint opleverde.

Schrijf 3 tot 4 vloeiende zinnen. Geen opsommingen, geen bullets, geen afvinkstructuur.

Richtlijnen:
- Begin met wat de sprint concreet opleverde voor het systeem of de organisatie — niet met een opsomming.
- Verwerk Spikes en bugfixes vanzelfsprekend in de tekst, niet als aparte categorie.
- Sluit af met wat doorschoof. Benoem items alleen als ze de lezer iets zeggen.
- Schrijf actief en direct. Nooit beginnen met "In [sprint] zijn de volgende items afgerond:".
- Geen superlattieven, aanmoedigingen of waardeoordelen. Geen markdown.
- WV = Werkvergunning. Ticketnummers (M-nummers, W-nummers) alleen als de naam zonder nummer niet begrijpelijk is.

Voorbeeld van gewenste stijl (verzinsel, niet kopiëren):
"De mobiele werkomgeving is deze sprint uitgebreid: de Digital Work app is ingericht en uploadmeldingen naar EAM Beheer zijn geactiveerd. Een bijlagefout in PLATO-taken is opgelost en het autorisatieonderzoek (Spike) is afgerond. Twee items schuiven door, waaronder het zoeken op werkorder en een LOTO-probleem dat het afmelden van werkvergunningen blokkeert."`,
    messages: [{ role: "user", content: userMessage }],
  });

  const block = message.content[0];
  if (block.type !== "text") throw new Error("Unexpected response type from Claude");
  return block.text;
}
