import type { Metadata } from "next";
import { unstable_cache } from "next/cache";
import { getQuarterStats, recentQuarters, todayInAmsterdam } from "@/lib/stats";
import StatsDashboard from "@/components/StatsDashboard";
import { BUSINESS_UNITS } from "@/lib/bu-config";

export const metadata: Metadata = { title: "Installaties & Onderhoud: Statistieken" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const getCachedStats = unstable_cache(getQuarterStats, ["quarter-stats-v2", JSON.stringify(BUSINESS_UNITS)], {
  revalidate: 900,
});

export default async function StatistiekenPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const today = todayInAmsterdam();
  const quarters = recentQuarters(today, 4);
  const { q } = await searchParams;
  const selected = quarters.find((quarter) => quarter.id === q) ?? quarters[0];

  const stats = await getCachedStats(selected.id, today).catch((e) => {
    console.error("Statistieken ophalen mislukt:", e);
    return null;
  });

  return (
    <>
      <div className="topbar">
        <div className="topbar-brand">
          <div className="topbar-logo">H</div>
          <span>HVC</span>
          <span className="topbar-sep">·</span>
          <span className="topbar-sub">Installaties &amp; Onderhoud</span>
        </div>
        <div className="topbar-right">
          <a href="/sprint" className="topbar-link">← Sprint review</a>
        </div>
      </div>

      <div className="page">
        <div className="header-card">
          <div className="hero stats-hero">
            <div className="hero-left">
              <div className="sprint-tag">Kwartaalcijfers{stats?.running ? " · lopend kwartaal" : ""}</div>
              <div className="hero-title">{selected.label}</div>
              <div className="hero-subtitle">Wat het team heeft verwerkt, en voor welke Business Unit</div>
            </div>
            <nav className="segmented" aria-label="Kwartaal">
              {[...quarters].reverse().map((quarter) => (
                <a
                  key={quarter.id}
                  href={`/statistieken?q=${quarter.id}`}
                  className={quarter.id === selected.id ? "active" : ""}
                  aria-current={quarter.id === selected.id ? "page" : undefined}
                >
                  {quarter.label}
                </a>
              ))}
            </nav>
          </div>
        </div>

        {stats ? (
          <StatsDashboard key={selected.id} stats={stats} />
        ) : (
          <div className="header-card stats-empty">
            De cijfers konden niet uit Azure DevOps worden opgehaald. Controleer of het toegangstoken
            (AZURE_DEVOPS_PAT) nog geldig is; de details staan in de Vercel-logs.
          </div>
        )}
      </div>
    </>
  );
}
