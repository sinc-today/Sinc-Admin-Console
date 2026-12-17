/* eslint-disable @next/next/no-img-element -- report logos are remote organizer images, printed as-is */
import type { EventReportData, ReportInputs } from './types';

/**
 * The event report as printed (A4, design A "Statement"). The same component renders the live preview on the
 * generate page and the saved report that is printed to PDF. Content flows across pages; sections never split.
 */

const n0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const num = (v: number) => n0.format(Math.round(v || 0));
const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : '–');
const rate = (r: number) => `${Number.isInteger(r) ? r : r.toFixed(1)}%`;

const dateFmt = (iso: string, tz: string) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz }).format(new Date(iso));
const dayLabel = (day: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
/** Bucket keys are local wall-clock times written as YYYY-MM-DDTHH:MM. */
const bucketLabel = (at: string, minutes: number) => (minutes >= 1440 ? dayLabel(at.slice(0, 10)) : minutes >= 240 ? `${dayLabel(at.slice(0, 10))} ${at.slice(11, 16)}` : at.slice(11, 16));

const ticks = <T,>(items: T[], max = 6) => {
  if (items.length <= max) return items.map((_, i) => i);
  const step = (items.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => Math.round(i * step));
};

const SHADES = ['var(--sr-ink)', 'var(--sr-amber)', '#9a988f', '#d6d3cb', '#6b6b66', '#f3cf8e'];

function Stack({ items }: { items: { label: string; n: number }[] }) {
  const total = items.reduce((a, i) => a + i.n, 0);
  if (!total) return null;
  const shown = items.slice(0, 5);
  const rest = items.slice(5).reduce((a, i) => a + i.n, 0);
  const list = rest ? [...shown, { label: 'Other', n: rest }] : shown;
  return (
    <>
      <div className="sr-stack" role="img" aria-label={list.map((i) => `${i.label} ${pct(i.n, total)}`).join(', ')}>
        {list.map((i, k) => (
          <div key={i.label} style={{ width: `${(i.n / total) * 100}%`, background: SHADES[k % SHADES.length] }} />
        ))}
      </div>
      <div className="sr-legend">
        {list.map((i, k) => (
          <span key={i.label} style={{ ['--c' as string]: SHADES[k % SHADES.length] }}>
            {i.label} {pct(i.n, total)}
          </span>
        ))}
      </div>
    </>
  );
}

function Histogram({ values, labels, peakIndex, height }: { values: number[]; labels: string[]; peakIndex?: number; height: string }) {
  const max = Math.max(1, ...values);
  const t = ticks(values);
  return (
    <>
      <div className="sr-hist" style={{ height }}>
        {values.map((v, i) => (
          <div key={i} className={i === peakIndex ? 'pk' : undefined} style={{ height: `${Math.max(v > 0 ? 2 : 0, (v / max) * 100)}%` }} />
        ))}
      </div>
      <div className="sr-hist-axis">
        {t.map((i) => (
          <span key={i}>{labels[i]}</span>
        ))}
      </div>
    </>
  );
}

export function ReportDocument({ data, inputs, code, generatedBy }: { data: EventReportData; inputs: ReportInputs; code?: string | null; generatedBy?: string | null }) {
  const d = data;
  const cur = d.event.currency;
  const free = inputs.freeEntrance.filter((l) => l.group.trim() && l.people > 0);
  const freeTotal = free.reduce((a, l) => a + l.people, 0);
  const others = d.money.parties.filter((p) => p !== d.preparedFor && !(p.profileId && p.profileId === d.preparedFor.profileId) && p.amount > 0);
  const split = d.money.parties.length > 1;
  const netLabel = `Net payable to ${d.preparedFor.name}`;
  const logo = d.organizer.logoUrl ?? d.preparedFor.logoUrl;
  const hasPage2 = !!d.attendance || !!d.entry || d.channels.length > 0 || d.paymentMethods.length > 0 || d.salesByDay.length > 1 || !!inputs.notes?.trim();
  const salesDays = d.salesByDay.slice(-21);
  const bestDay = salesDays.reduce((a, s) => (s.n > a.n ? s : a), salesDays[0] ?? { day: '', n: 0 });
  const footer = `Generated${generatedBy ? ` by ${generatedBy}` : ''} on ${dateFmt(d.generatedAt, d.event.tz)} · ${code ? `Report ${code}` : 'Draft, not saved'}`;
  const affiliates = d.money.affiliates ?? 0;
  const deductions = [
    ...(affiliates > 0 ? ['affiliates on their coupon sales'] : []),
    `Sinc ticketing ${d.event.feePayer === 'BUYER' ? '(paid by buyers on top)' : rate(d.money.commissionRate ?? 0)}`,
    ...others.map((p) => `${p.name} ${rate(p.percentage)} of the organizers' share`),
  ];

  return (
    <div className="sr-doc">
      <style>{CSS}</style>
      <header className="sr-head">
        <img className="sr-sinc" src="/brand/sinc-logo.png" alt="Sinc" />
        <div className="sr-org">
          <div>
            <b>{d.organizer.name}</b>
            {d.event.category ?? 'Event'}
            {code ? ` · ${code}` : ''}
          </div>
          {logo && (
            <img
              className="sr-logo"
              src={logo}
              alt={`${d.organizer.name} logo`}
              // A logo host the console doesn't allow (or a dead link) leaves no broken-image box on the report.
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          )}
        </div>
      </header>

      <div className="sr-title">
        <h1>
          {d.event.sides ? (
            <>
              {d.event.sides[0]} <em>vs</em> {d.event.sides[1]}
            </>
          ) : (
            d.event.name
          )}
        </h1>
        <div className="sr-meta">
          <span>{dateFmt(d.event.startDate, d.event.tz)}</span>
          {d.event.locationName && <span>{d.event.locationName}</span>}
          <span>Ticketing report{d.event.ended ? '' : ' (event not over yet)'}</span>
        </div>
      </div>

      <div className="sr-figs">
        <div>
          <div className="k">Tickets reserved</div>
          <div className="v">{num(d.totals.reserved)}</div>
          <div className="d">{d.totals.available ? `${pct(d.totals.reserved, d.totals.available)} of ${num(d.totals.available)} available` : 'no limit set'}</div>
        </div>
        <div>
          <div className="k">Invitations</div>
          <div className="v">{num(d.totals.invitations)}</div>
          <div className="d">{pct(d.totals.invitations, d.totals.reserved)} of tickets reserved</div>
        </div>
        <div>
          <div className="k">Gross sales, {cur}</div>
          <div className="v">{num(d.totals.amount)}</div>
          <div className="d">{num(d.totals.paid)} paid tickets</div>
        </div>
        <div className="net">
          <div className="k">{split ? `Net to ${d.preparedFor.name}` : 'Net payable to organizer'}, {cur}</div>
          <div className="v">{num(d.money.net)}</div>
          <div className="d">{pct(d.money.net, d.totals.amount)} of gross</div>
        </div>
      </div>

      <section>
        <h2>Ticket sales</h2>
        <p className="sr-sub">Amount covers paid tickets only: (reserved − invitations) × price, after any coupons.</p>
        <table>
          <thead>
            <tr>
              <th>Category</th>
              <th className="n">Price</th>
              <th className="n">Available</th>
              <th className="n">Reserved</th>
              <th className="n">Invitations</th>
              <th className="n">Amount, {cur}</th>
              <th className="n">Share of sales</th>
            </tr>
          </thead>
          <tbody>
            {d.categories.map((c) => {
              const share = d.totals.amount ? (c.amount / d.totals.amount) * 100 : 0;
              return (
                <tr key={c.ticketId}>
                  <td>{c.name}</td>
                  <td className="n">{c.price ? num(c.price) : 'Free'}</td>
                  <td className="n">{c.available ? num(c.available) : '–'}</td>
                  <td className="n">
                    {num(c.reserved)}
                    {c.soldOut && <span className="sr-muted"> sold out</span>}
                  </td>
                  <td className="n">{c.price ? num(c.invitations) : '–'}</td>
                  <td className="n">{num(c.amount)}</td>
                  <td className="n">
                    <span className="sr-bar">
                      <i style={{ width: `${share}%` }} />
                    </span>
                    {Math.round(share)}%
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td>Total</td>
              <td />
              <td className="n">{d.totals.available ? num(d.totals.available) : '–'}</td>
              <td className="n">{num(d.totals.reserved)}</td>
              <td className="n">{num(d.totals.invitations)}</td>
              <td className="n">{num(d.totals.amount)}</td>
              <td className="n">100%</td>
            </tr>
          </tfoot>
        </table>
      </section>

      <section>
        <h2>Where the money goes</h2>
        <p className="sr-sub">Deductions as applied on Sinc: {deductions.join(', ')}.</p>
        <div className="sr-stmt">
          <div className="row">
            <b>Ticket sales through Sinc</b>
            <b>
              {cur} {num(d.money.throughSinc)}
            </b>
          </div>
          {affiliates > 0 && (
            <div className="row">
              <span>
                Affiliates <span className="pct">commission on their coupon sales</span>
              </span>
              <span className="minus">− {num(affiliates)}</span>
            </div>
          )}
          {d.event.feePayer === 'BUYER' ? (
            <div className="row">
              <span>
                Sinc ticketing <span className="pct">paid by buyers on top: {num(d.money.feesPaidByBuyers)}</span>
              </span>
              <span className="minus">− 0</span>
            </div>
          ) : (
            <div className="row">
              <span>
                Sinc ticketing <span className="pct">{rate(d.money.commissionRate ?? 0)}{d.money.commissionRateConsumable !== null ? `, consumables ${rate(d.money.commissionRateConsumable)}` : ''}</span>
              </span>
              <span className="minus">− {num(d.money.commission)}</span>
            </div>
          )}
          {others.map((p) => (
            <div className="row" key={`${p.profileId}-${p.name}`}>
              <span>
                {p.name} <span className="pct">{rate(p.percentage)} of the organizers&apos; share{p.pending ? ', invitation not accepted yet' : ''}</span>
              </span>
              <span className="minus">− {num(p.amount)}</span>
            </div>
          ))}
          <div className="row total">
            <b>{netLabel}</b>
            <span className="v">
              {cur} {num(d.money.net)}
            </span>
          </div>
        </div>
        {d.money.atVenue > 0 && (
          <p className="sr-sub" style={{ marginTop: '2mm' }}>
            Not included above: {cur} {num(d.money.atVenue)} in cash and POS sales, collected at the venue.
          </p>
        )}
      </section>

      {free.length > 0 && (
        <section>
          <h2>Free entrance</h2>
          <p className="sr-sub">People let in without a ticket, entered when this report was generated. Each group is signed off by the person responsible.</p>
          <table>
            <thead>
              <tr>
                <th>Group</th>
                <th>Responsible person</th>
                <th className="n">People</th>
                <th className="n">Sign-off</th>
              </tr>
            </thead>
            <tbody>
              {free.map((l, i) => (
                <tr key={i}>
                  <td>{l.group}</td>
                  <td>
                    {l.responsibleName}
                    {l.responsibleRole && <span className="sr-muted"> · {l.responsibleRole}</span>}
                  </td>
                  <td className="n">{num(l.people)}</td>
                  <td className="n">
                    <span className="sr-sign" />
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>Total</td>
                <td />
                <td className="n">{num(freeTotal)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </section>
      )}

      {hasPage2 && <div className="sr-break" />}

      {(d.attendance || freeTotal > 0) && (
        <section>
          <h2>Attendance</h2>
          <p className="sr-sub">From ticket scans at the gates{freeTotal ? ', plus the free entrance above' : ''}.</p>
          <div className="sr-attend">
            <div>
              <div className="k">Tickets scanned</div>
              <div className="v">{num(d.attendance?.scanned ?? 0)}</div>
              <div className="k">{pct(d.attendance?.scanned ?? 0, d.totals.reserved)} of reserved</div>
            </div>
            <div>
              <div className="k">No-shows</div>
              <div className="v">{num(d.attendance?.noShows ?? 0)}</div>
              <div className="k">reserved, never scanned</div>
            </div>
            <div>
              <div className="k">Free entrance</div>
              <div className="v">{num(freeTotal)}</div>
              <div className="k">
                {free.length} group{free.length === 1 ? '' : 's'}
              </div>
            </div>
            <div>
              <div className="k">People who came in</div>
              <div className="v">{num((d.attendance?.scanned ?? 0) + freeTotal)}</div>
              <div className="k">{d.totals.available ? `${pct((d.attendance?.scanned ?? 0) + freeTotal, d.totals.available)} of tickets available` : ' '}</div>
            </div>
          </div>
        </section>
      )}

      {d.entry && d.entry.buckets.length > 1 && (
        <section>
          <h2>Entry at the gates</h2>
          <p className="sr-sub">
            Scans every {d.entry.bucketMinutes >= 1440 ? 'day' : d.entry.bucketMinutes >= 60 ? `${d.entry.bucketMinutes / 60} hours` : `${d.entry.bucketMinutes} minutes`}. Busiest: {bucketLabel(d.entry.peak.at, d.entry.bucketMinutes)}, {num(d.entry.peak.n)} people.
          </p>
          <Histogram
            values={d.entry.buckets.map((b) => b.n)}
            labels={d.entry.buckets.map((b) => bucketLabel(b.at, d.entry!.bucketMinutes))}
            peakIndex={d.entry.buckets.findIndex((b) => b.at === d.entry!.peak.at)}
            height="20mm"
          />
        </section>
      )}

      {(d.channels.length > 0 || d.paymentMethods.length > 0) && (
        <section className="sr-two">
          {d.channels.length > 0 && (
            <div>
              <h2>How tickets were bought</h2>
              <p className="sr-sub">Paid tickets by channel.</p>
              <Stack items={d.channels} />
            </div>
          )}
          {d.paymentMethods.length > 0 && (
            <div>
              <h2>How tickets were paid</h2>
              <p className="sr-sub">Payments by method.</p>
              <Stack items={d.paymentMethods} />
            </div>
          )}
        </section>
      )}

      {salesDays.length > 1 && (
        <section>
          <h2>When tickets sold</h2>
          <p className="sr-sub">
            Paid tickets per day{d.salesByDay.length > salesDays.length ? ', last 21 days of sales' : ''}. Best day: {dayLabel(bestDay.day)}, {num(bestDay.n)} tickets.
          </p>
          <Histogram values={salesDays.map((s) => s.n)} labels={salesDays.map((s) => dayLabel(s.day))} peakIndex={salesDays.indexOf(bestDay)} height="16mm" />
        </section>
      )}

      {inputs.notes?.trim() && (
        <section>
          <h2>Notes from the event</h2>
          <div className="sr-note">
            {inputs.notes
              .trim()
              .split(/\n{2,}/)
              .map((p, i) => (
                <p key={i}>{p}</p>
              ))}
          </div>
        </section>
      )}

      <footer className="sr-foot">
        <span>{footer}</span>
        <span>Figures from Sinc&apos;s sales and scan records at the time shown.</span>
      </footer>
    </div>
  );
}

const CSS = `
.sr-doc { --sr-ink:#1d1d1b; --sr-ink-2:#4a4a46; --sr-ink-3:#6b6b66; --sr-line:#e4e2dc; --sr-amber:#faa21a; --sr-amber-wash:#fff4e0; --sr-amber-ink:#8a5300; --sr-paper-2:#f7f5f0;
  width:210mm; background:#fff; color:var(--sr-ink); font-family:var(--font-ui), Inter, system-ui, sans-serif; font-size:9pt; line-height:1.45; padding:12mm 16mm 10mm;
  font-variant-numeric:tabular-nums; -webkit-print-color-adjust:exact; print-color-adjust:exact; text-align:left; }
.sr-doc * { box-sizing:border-box; }
.sr-doc h1,.sr-doc h2,.sr-doc p { margin:0; }
.sr-head { display:flex; justify-content:space-between; align-items:center; padding-bottom:4mm; border-bottom:1px solid var(--sr-ink); }
.sr-sinc { height:7.5mm; width:auto; }
.sr-org { display:flex; align-items:center; gap:3mm; text-align:right; font-size:8pt; color:var(--sr-ink-2); }
.sr-org b { display:block; color:var(--sr-ink); font-size:9pt; font-weight:600; }
.sr-logo { width:16mm; height:16mm; object-fit:contain; border-radius:2mm; }
.sr-title { margin-top:6mm; }
.sr-title h1 { font-weight:600; font-size:25pt; line-height:1.05; letter-spacing:-0.03em; text-wrap:balance; }
.sr-title h1 em { font-style:normal; font-weight:400; color:var(--sr-ink-3); }
.sr-meta { margin-top:3mm; display:flex; flex-wrap:wrap; gap:1mm 6mm; font-size:8.5pt; color:var(--sr-ink-2); }
.sr-meta span::before { content:""; display:inline-block; width:4px; height:4px; border-radius:50%; background:var(--sr-amber); margin-right:2mm; vertical-align:2px; }
.sr-figs { margin-top:5.5mm; display:grid; grid-template-columns:1fr 1fr 1fr 1.25fr; border-top:1px solid var(--sr-line); border-bottom:1px solid var(--sr-line); break-inside:avoid; }
.sr-figs > div { padding:3mm 4mm 3mm 0; min-width:0; }
.sr-figs > div + div { padding-left:4mm; border-left:1px solid var(--sr-line); }
.sr-figs .k,.sr-figs .d { font-size:7.5pt; color:var(--sr-ink-3); }
.sr-figs .v { font-size:16pt; font-weight:600; letter-spacing:-0.02em; margin-top:1mm; }
.sr-figs .net { background:var(--sr-amber-wash); margin:-1px 0; border-left:0 !important; box-shadow:inset 0 3px 0 var(--sr-amber); }
.sr-figs .net .k,.sr-figs .net .d { color:var(--sr-amber-ink); }
.sr-doc section { margin-top:5.5mm; break-inside:avoid; }
.sr-doc h2 { font-weight:600; font-size:12pt; letter-spacing:-0.01em; margin-bottom:1mm; }
.sr-sub { color:var(--sr-ink-3); font-size:8.5pt; margin-bottom:2.2mm !important; }
.sr-doc table { width:100%; border-collapse:collapse; }
.sr-doc th { text-align:left; font-weight:500; font-size:7.5pt; color:var(--sr-ink-3); padding:0 2mm 1.6mm; border-bottom:1px solid var(--sr-ink); }
.sr-doc td { padding:1.25mm 2mm; border-bottom:1px solid var(--sr-line); }
.sr-doc .n { text-align:right; white-space:nowrap; }
.sr-doc tfoot td { font-weight:600; border-bottom:0; border-top:1px solid var(--sr-ink); }
.sr-doc tr { break-inside:avoid; }
.sr-muted { color:var(--sr-ink-3); }
.sr-bar { display:inline-block; width:20mm; height:5px; background:var(--sr-line); border-radius:3px; vertical-align:middle; margin-right:2mm; position:relative; overflow:hidden; }
.sr-bar i { position:absolute; inset:0 auto 0 0; background:var(--sr-amber); border-radius:3px; }
.sr-sign { display:inline-block; width:26mm; border-bottom:1px solid var(--sr-ink-3); height:4mm; }
.sr-stmt { border:1px solid var(--sr-line); border-radius:2mm; padding:1mm 5mm; }
.sr-stmt .row { display:flex; justify-content:space-between; align-items:baseline; gap:4mm; padding:1.7mm 0; border-bottom:1px solid var(--sr-line); }
.sr-stmt .row:last-child { border-bottom:0; }
.sr-stmt .pct { color:var(--sr-ink-3); font-size:8pt; margin-left:2mm; }
.sr-stmt .minus { color:var(--sr-ink-2); white-space:nowrap; }
.sr-stmt .total { padding:2.4mm 0 2mm; border-top:1px solid var(--sr-ink); }
.sr-stmt .total .v { font-size:17pt; font-weight:600; letter-spacing:-0.02em; white-space:nowrap; background:linear-gradient(transparent 74%, var(--sr-amber) 74%, var(--sr-amber) 94%, transparent 94%); padding:0 1mm; }
.sr-break { break-after:page; height:0; }
.sr-attend { display:grid; grid-template-columns:repeat(4,1fr); border-top:1px solid var(--sr-line); border-bottom:1px solid var(--sr-line); }
.sr-attend > div { padding:2.2mm 3mm 2.2mm 0; }
.sr-attend > div + div { padding-left:3mm; border-left:1px solid var(--sr-line); }
.sr-attend .v { font-size:14pt; font-weight:600; }
.sr-attend .k { font-size:7.5pt; color:var(--sr-ink-3); }
.sr-hist { display:flex; align-items:flex-end; gap:1px; border-bottom:1px solid var(--sr-ink); padding-top:2mm; }
.sr-hist div { flex:1; background:var(--sr-ink); border-radius:1px 1px 0 0; min-width:0; }
.sr-hist div.pk { background:var(--sr-amber); }
.sr-hist-axis { display:flex; justify-content:space-between; font-size:7pt; color:var(--sr-ink-3); margin-top:1.2mm; }
.sr-two { display:grid; grid-template-columns:1fr 1fr; gap:8mm; }
.sr-stack { display:flex; height:7mm; border-radius:1.5mm; overflow:hidden; margin:1mm 0 2.5mm; }
.sr-legend { display:flex; flex-wrap:wrap; gap:2mm 5mm; font-size:8pt; }
.sr-legend span::before { content:""; display:inline-block; width:8px; height:8px; border-radius:2px; background:var(--c); margin-right:1.5mm; vertical-align:-1px; }
.sr-note { background:var(--sr-paper-2); border-radius:2mm; padding:3mm 4.5mm; white-space:pre-line; }
.sr-note p + p { margin-top:1.5mm; }
.sr-foot { margin-top:8mm; padding-top:3mm; border-top:1px solid var(--sr-line); display:flex; justify-content:space-between; gap:6mm; font-size:7.5pt; color:var(--sr-ink-3); break-inside:avoid; }
`;
