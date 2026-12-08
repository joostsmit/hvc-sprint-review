import type { Metadata } from "next";
import { unstable_cache } from "next/cache";
import { getPeriodStats, recentQuarters, todayInAmsterdam, yearsOf } from "@/lib/stats";
import StatsDashboard from "@/components/StatsDashboard";
import { BUSINESS_UNITS } from "@/lib/bu-config";

export const metadata: Metadata = { title: "Installaties & Onderhoud: Statistieken" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const getCachedStats = unstable_cache(getPeriodStats, ["period-stats-v6", JSON.stringify(BUSINESS_UNITS)], {
  revalidate: 900,
});

export default async function StatistiekenPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const today = todayInAmsterdam();
  const quarters = recentQuarters(today, 4);
  const years = yearsOf(quarters);
  const { q } = await searchParams;
  const selected = [...quarters, ...years].find((period) => period.id === q) ?? quarters[0];
  const isYear = years.some((year) => year.id === selected.id);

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
              <div className="sprint-tag">
                {isYear ? "Jaarcijfers" : "Kwartaalcijfers"}
                {stats?.running ? ` · lopend ${isYear ? "jaar" : "kwartaal"}` : ""}
              </div>
              <div className="hero-title">{selected.label}</div>
              <div className="hero-subtitle">Wat het team heeft verwerkt, en voor welke Business Unit</div>
            </div>
            <nav className="segmented" aria-label="Periode">
              {[...[...quarters].reverse(), ...years].map((period) => (
                <a
                  key={period.id}
                  href={`/statistieken?q=${period.id}`}
                  className={period.id === selected.id ? "active" : ""}
                  aria-current={period.id === selected.id ? "page" : undefined}
                >
                  {period.id.length === 4 ? `Heel ${period.label}` : period.label}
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
