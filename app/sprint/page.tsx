import type { Metadata } from "next";
import { getCurrentSprintData, getVelocityData } from "@/lib/azure-devops";
import { processItems } from "@/lib/filters";
import { generateSprintSummary } from "@/lib/claude";
import { getSprintGoal, saveDraft } from "@/lib/blob-store";
import SprintReport from "@/components/SprintReport";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { sprint } = await getCurrentSprintData();
  return { title: `Installaties & Onderhoud: ${sprint.name}` };
}

export default async function SprintPage() {
  const [sprintData, velocityData] = await Promise.all([
    getCurrentSprintData(),
    getVelocityData(),
  ]);

  const processed = processItems(sprintData.items);

  // Tijdelijk: log alle unieke work item types voor debugging
  const uniqueTypes = [...new Set(sprintData.items.map(i => i.type))];
  console.log("[DEBUG] Work item types deze sprint:", uniqueTypes);
  console.log("[DEBUG] Spikes gevonden:", processed.spikes.length);

  const [aiSummary, sprintGoal] = await Promise.all([
    generateSprintSummary({
      sprintName: sprintData.sprint.name,
      pbis: processed.pbis,
      spikes: processed.spikes,
      bugs: processed.bugs,
      totalEffort: processed.totalEffort,
      completedEffort: processed.completedEffort,
    }),
    getSprintGoal(sprintData.sprint.id),
  ]);

  // Sla draft op zodat beheer-pagina kan finaliseren zonder alles opnieuw te genereren
  await saveDraft({
    sprint: sprintData.sprint,
    processedData: processed,
    velocityData,
    aiSummary,
    generatedAt: new Date().toISOString(),
  });

  return (
    <SprintReport
      sprint={sprintData.sprint}
      data={processed}
      aiSummary={aiSummary}
      velocity={velocityData}
      savedSprintGoal={sprintGoal ?? undefined}
    />
  );
}
