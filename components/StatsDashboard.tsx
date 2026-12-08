"use client";

import { useState } from "react";
import type { Measure, PeriodStats, StatRecord } from "@/lib/stats";
import { BUSINESS_UNITS, NO_BU } from "@/lib/bu-config";

const MEASURES: Array<{ id: Measure; label: string; hint: string }> = [
  { id: "wijzigingen", label: "Wijzigingen", hint: "PBI's zonder W-nummer" },
  { id: "topdesk", label: "Topdesk-wijzigingen", hint: "PBI's met W-nummer" },
  { id: "uploads", label: "Uploads", hint: "afgeronde upload-taken" },
  { id: "meldingen", label: "Meldingen", hint: "unieke M-nummers" },
  { id: "bugs", label: "Bugs opgelost", hint: "afgeronde bugs" },
];

const MONTHS = ["Januari", "Februari", "Maart", "April", "Mei", "Juni", "Juli", "Augustus", "September", "Oktober", "November", "December"];

const SHORT_MONTHS = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];

const inBu = (r: StatRecord, bu: string | null) =>
  bu === null || (bu === NO_BU ? r.bus.length === 0 : r.bus.includes(bu));

const formatDate = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("nl-NL", { day: "numeric", month: "short" });

export default function StatsDashboard({ stats }: { stats: PeriodStats }) {
  const [measure, setMeasure] = useState<Measure>("wijzigingen");
  const [bu, setBu] = useState<string | null>(null);
  const [month, setMonth] = useState<number | null>(null);

  const { records, previousRecords, period, isYear, previous, running } = stats;
  const current = MEASURES.find((m) => m.id === measure)!;
  const bus = [...BUSINESS_UNITS.map((b) => b.name), NO_BU];
  const firstMonth = Number(period.from.slice(5, 7)) - 1;
  const months = Array.from({ length: isYear ? 12 : 3 }, (_, i) => MONTHS[firstMonth + i]);

  const count = (list: StatRecord[], m: Measure, b: string | null, mo: number | null = null) =>
    list.filter((r) => r.measure === m && inBu(r, b) && (mo === null || r.month === mo)).length;

  const perMonth = months.map((_, i) => count(records, measure, bu, i));
  const perBu = bus.map((name) => ({ name, value: count(records, measure, name, month) }));
  const maxMonth = Math.max(...perMonth, 1);
  const maxBu = Math.max(...perBu.map((b) => b.value), 1);
  const detail = records.filter((r) => r.measure === measure && inBu(r, bu) && (month === null || r.month === month));
  const withoutBu = new Set(records.filter((r) => r.bus.length === 0).map((r) => r.url)).size;
  // Aandeel Topdesk per sprint, daarna gemiddeld; sprints zonder wijzigingen tellen niet mee
  const bySprint = new Map<string, { topdesk: number; total: number }>();
  for (const r of records) {
    if ((r.measure !== "topdesk" && r.measure !== "wijzigingen") || !inBu(r, bu)) continue;
    const sprint = bySprint.get(r.sprint) ?? { topdesk: 0, total: 0 };
    sprint.total++;
    if (r.measure === "topdesk") sprint.topdesk++;
    bySprint.set(r.sprint, sprint);
  }
  const topdeskShare = bySprint.size
    ? Math.round(([...bySprint.values()].reduce((sum, s) => sum + s.topdesk / s.total, 0) / bySprint.size) * 100)
    : null;
  const comparison = previous && `t.o.v. ${previous.label}${running ? " (zelfde periode)" : ""}`;

  return (
    <>
      <div className="chips" role="group" aria-label="Business Unit">
        {[null, ...bus].map((name) => (
          <button key={name ?? "alle"} className={`chip${bu === name ? " active" : ""}`}
            aria-pressed={bu === name} onClick={() => setBu(name)}>
            {name ?? "Alle Business Units"}
          </button>
        ))}
      </div>

      <div className="stat-tiles">
        {MEASURES.map((m) => {
          const value = count(records, m.id, bu);
          const delta = value - count(previousRecords, m.id, bu);
          return (
            <button key={m.id} className={`stat-tile${measure === m.id ? " active" : ""}`}
              aria-pressed={measure === m.id} onClick={() => setMeasure(m.id)}>
              <span className="stat-label">{m.label}</span>
              <span className="stat-value">{value}</span>
              {comparison && (
                <span className="stat-delta">
                  {delta === 0 ? "gelijk" : `${delta > 0 ? "▲" : "▼"} ${Math.abs(delta)}`} {comparison}
                </span>
              )}
              {m.id === "topdesk" && topdeskShare !== null && (
                <span className="stat-average">
                  gem. <strong>{topdeskShare}%</strong> van de wijzigingen per sprint
                </span>
              )}
              <span className="stat-hint">
                {m.hint}{m.id === "topdesk" && bySprint.size > 0 ? `; over ${bySprint.size} ${bySprint.size === 1 ? "sprint" : "sprints"}` : ""}
              </span>
            </button>
          );
        })}
      </div>

      <div className={`chart-grid${isYear ? " year" : ""}`}>
        <section className="header-card chart-card">
          <h2 className="block-label">{current.label} per maand</h2>
          <div className="columns">
            {months.map((name, i) => (
              <button key={name} className={`column${month !== null && month !== i ? " dimmed" : ""}`}
                aria-pressed={month === i} title={`${name}: ${perMonth[i]} ${current.label.toLowerCase()}`}
                onClick={() => setMonth(month === i ? null : i)}>
                <span className="column-plot">
                  <span className="column-value">{perMonth[i]}</span>
                  <span className="column-bar" style={{ height: `${(perMonth[i] / maxMonth) * 80}%` }} />
                </span>
                <span className="column-label">{isYear ? SHORT_MONTHS[i] : name}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="header-card chart-card">
          <h2 className="block-label">
            {current.label} per Business Unit{month !== null ? ` · ${months[month].toLowerCase()}` : ""}
          </h2>
          {perBu.map((row) => (
            <button key={row.name} className={`hbar${bu !== null && bu !== row.name ? " dimmed" : ""}`}
              aria-pressed={bu === row.name} title={`${row.name}: ${row.value} ${current.label.toLowerCase()}`}
              onClick={() => setBu(bu === row.name ? null : row.name)}>
              <span className="hbar-label">{row.name}</span>
              <span className="hbar-track">
                <span className={`hbar-fill${row.name === NO_BU ? " none" : ""}`} style={{ width: `${(row.value / maxBu) * 100}%` }} />
              </span>
              <span className="hbar-value">{row.value}</span>
            </button>
          ))}
        </section>
      </div>

      <section className="header-card">
        <h2 className="block-label matrix-title">Het hele {isYear ? "jaar" : "kwartaal"} in één overzicht</h2>
        <div className="table-scroll">
          <table className="matrix">
            <thead>
              <tr>
                <th scope="col">Business Unit</th>
                {MEASURES.map((m) => <th key={m.id} scope="col">{m.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {bus.map((name) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  {MEASURES.map((m) => {
                    const value = count(records, m.id, name);
                    const max = Math.max(...bus.map((b) => count(records, m.id, b)), 1);
                    return (
                      <td key={m.id}>
                        <button className={measure === m.id && bu === name ? "active" : ""}
                          style={{ background: `rgba(37, 99, 235, ${(value / max) * 0.22})` }}
                          aria-label={`${m.label} voor ${name}: ${value}`}
                          onClick={() => { setMeasure(m.id); setBu(name); setMonth(null); }}>
                          {value}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr className="total">
                <th scope="row">Totaal (uniek)</th>
                {MEASURES.map((m) => <td key={m.id}>{count(records, m.id, null)}</td>)}
              </tr>
            </tbody>
          </table>
        </div>
        <p className="footnote">
          Een item met meerdere BU-tags telt bij elke BU mee, dus de kolommen kunnen hoger optellen dan het totaal.
        </p>
      </section>

      <section className="detail-panel">
        <div className="detail-header">
          <span className="detail-dot blue" />
          <h2 className="detail-title">
            {current.label} · {bu ?? "alle BU's"} · {month === null ? period.label : months[month].toLowerCase()} ({detail.length})
          </h2>
          {(bu !== null || month !== null) && (
            <button className="btn-secondary reset" onClick={() => { setBu(null); setMonth(null); }}>Filters wissen</button>
          )}
        </div>
        <div className="detail-scroll">
          {detail.length === 0 && <div className="list-item"><span className="item-name">Geen items voor deze selectie.</span></div>}
          {detail.map((r) => (
            <div key={r.key} className="list-item">
              <a className="item-name" href={r.url} target="_blank" rel="noreferrer">{r.title}</a>
              <div className="item-badges">
                {r.bus.length === 0
                  ? <span className="badge gray">{NO_BU}</span>
                  : r.bus.map((name) => <span key={name} className="badge blue">{name}</span>)}
                <span className="badge gray">{formatDate(r.date)}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <details className="header-card tags-card">
        <summary>
          Tagcontrole: {withoutBu} afgeronde {withoutBu === 1 ? "item" : "items"} zonder Business Unit
        </summary>
        <p className="footnote">
          Alle tags op afgeronde items in {period.label}. Een tag zonder koppeling die wel een BU aanduidt,
          voeg je toe in <code>lib/bu-config.ts</code>.
        </p>
        <div className="tag-list">
          {stats.tags.length === 0 && <span className="footnote">Geen tags gevonden.</span>}
          {stats.tags.map((t) => (
            <span key={t.tag} className={`badge ${t.bu ? "blue" : "gray"}`}>
              {t.tag} · {t.count}{t.bu ? ` → ${t.bu}` : ""}
            </span>
          ))}
        </div>
      </details>

      <p className="footnote">
        Bijgewerkt om {new Date(stats.generatedAt).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Amsterdam" })}
        {" "}uit Azure DevOps; ververst hooguit elk kwartier.
      </p>
    </>
  );
}
