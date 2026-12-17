'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { AppLink } from '@/components/AppLink';
import { NoAccess } from '@/components/PhasePlaceholder';
import { ReportDocument } from '@/components/report/ReportDocument';
import type { EventReportData, FreeEntranceLine } from '@/components/report/types';
import { Button, ErrorState, Field, inputClass, Panel, Skeleton } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useInMarket } from '@/lib/market';
import { useCan } from '../../../me-context';

interface Draft {
  data: EventReportData;
  reports: { code: string; createdAt: string; createdBy: string | null; preparedForProfileId: number | null }[];
}

const emptyLine = (): FreeEntranceLine => ({ group: '', people: 0, responsibleName: '', responsibleRole: '' });
const n0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/**
 * Events → Generate report. Sales, money and attendance come from Sinc; the person generating it adds the free
 * entrance (optional, each group with its responsible person and their role) and optional notes. Works for every
 * event: match names get the "A vs B" title, collaborations list each collaborator's share.
 */
export default function GenerateEventReportPage() {
  const can = useCan('analytics.read');
  const market = useInMarket();
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const [preparedFor, setPreparedFor] = useState<number | null>(null);
  const [lines, setLines] = useState<FreeEntranceLine[]>([emptyLine()]);
  const [notes, setNotes] = useState('');
  const [tried, setTried] = useState(false);

  const q = useQuery({
    queryKey: ['event-report-draft', id, preparedFor],
    queryFn: () => api<Draft>(`/events/${id}/report-draft${preparedFor ? `?preparedFor=${preparedFor}` : ''}`),
    enabled: can,
    placeholderData: (prev) => prev,
  });

  // A line is "started" once any field has something in it; started lines must be complete.
  const started = lines.filter((l) => l.group.trim() || l.people > 0 || l.responsibleName.trim() || l.responsibleRole.trim());
  const incomplete = started.filter((l) => !l.group.trim() || !(l.people > 0) || !l.responsibleName.trim());
  const freeTotal = started.reduce((a, l) => a + (l.people > 0 ? l.people : 0), 0);
  const inputs = useMemo(() => ({ freeEntrance: started.filter((l) => !incomplete.includes(l)), notes }), [started, incomplete, notes]);

  const generate = useMutation({
    meta: { success: 'Report generated' },
    mutationFn: () =>
      api<{ code: string }>(`/events/${id}/reports`, {
        method: 'POST',
        json: {
          preparedForProfileId: q.data?.data.preparedFor.profileId ?? null,
          freeEntrance: started.map((l) => ({ ...l, group: l.group.trim(), responsibleName: l.responsibleName.trim(), responsibleRole: l.responsibleRole.trim() })),
          notes: notes.trim() || null,
        },
      }),
    onSuccess: ({ code }) => router.push(`/event-reports/${code}?print=1${market ? '&market=1' : ''}`),
  });

  useEffect(() => {
    if (q.data && preparedFor === null) setPreparedFor(q.data.data.preparedFor.profileId);
  }, [q.data, preparedFor]);

  if (!can) return <NoAccess />;
  if (q.isLoading) return <Skeleton className="h-[640px] w-full" />;
  if (q.error) return <ErrorState message={(q.error as Error).message} requestId={(q.error as ApiError).requestId} onRetry={() => q.refetch()} />;
  const d = q.data!.data;
  const parties = d.money.parties.filter((p) => p.profileId);
  const setLine = (i: number, patch: Partial<FreeEntranceLine>) => setLines((ls) => ls.map((l, k) => (k === i ? { ...l, ...patch } : l)));

  return (
    <div className="flex flex-col gap-5">
      <nav aria-label="Breadcrumb" className="text-[13px] text-ink-secondary">
        <AppLink href="/events" className="hover:underline">
          Events
        </AppLink>{' '}
        /{' '}
        <AppLink href={`/events/${d.event.id}`} className="hover:underline">
          {d.event.name}
        </AppLink>{' '}
        / <span className="text-ink">Report</span>
      </nav>
      <div>
        <h1 className="display text-[26px] leading-tight text-ink">Generate event report</h1>
        <p className="mt-1 text-[13px] text-ink-secondary">Sales, payouts and attendance are filled in from Sinc. Add the free entrance if there was any, then generate the PDF.</p>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 2xl:grid-cols-[minmax(420px,560px)_1fr]">
        <form
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            setTried(true);
            if (!incomplete.length) generate.mutate();
          }}
        >
          {parties.length > 1 && (
            <Panel title="Report for" info="Whose payout the report leads with. The other collaborators are listed as deductions.">
              <Field label="Prepared for" htmlFor="rep-for">
                <select id="rep-for" className={inputClass} value={preparedFor ?? ''} onChange={(e) => setPreparedFor(Number(e.target.value))}>
                  {parties.map((p) => (
                    <option key={p.profileId!} value={p.profileId!}>
                      {p.name} · {p.percentage}% of the organizers&apos; share
                    </option>
                  ))}
                </select>
              </Field>
            </Panel>
          )}

          <Panel title="Free entrance" note="Optional" info="People let in without a ticket. Each group needs the person responsible for it; they sign it off on the printed report.">
            <div className="flex flex-col gap-3">
              {lines.map((l, i) => {
                const bad = tried && incomplete.includes(l);
                return (
                  <fieldset key={i} className="grid grid-cols-2 gap-2 border-b border-line pb-3 last:border-b-0 sm:grid-cols-[1.3fr_80px_1.2fr_1.1fr_auto] sm:items-end">
                    <legend className="sr-only">Free entrance group {i + 1}</legend>
                    <Field label="Group" htmlFor={`fe-g-${i}`}>
                      <input id={`fe-g-${i}`} className={inputClass} value={l.group} maxLength={80} placeholder="e.g. Legends" aria-invalid={bad && !l.group.trim()} onChange={(e) => setLine(i, { group: e.target.value })} />
                    </Field>
                    <Field label="People" htmlFor={`fe-n-${i}`}>
                      <input
                        id={`fe-n-${i}`}
                        className={`${inputClass} text-right tabular-nums`}
                        inputMode="numeric"
                        value={l.people || ''}
                        placeholder="0"
                        aria-invalid={bad && !(l.people > 0)}
                        onChange={(e) => setLine(i, { people: Math.min(100000, Number(e.target.value.replace(/\D/g, '')) || 0) })}
                      />
                    </Field>
                    <Field label="Responsible person" htmlFor={`fe-r-${i}`}>
                      <input id={`fe-r-${i}`} className={inputClass} value={l.responsibleName} maxLength={80} placeholder="Full name" aria-invalid={bad && !l.responsibleName.trim()} onChange={(e) => setLine(i, { responsibleName: e.target.value })} />
                    </Field>
                    <Field label="Their role" htmlFor={`fe-o-${i}`}>
                      <input id={`fe-o-${i}`} className={inputClass} value={l.responsibleRole} maxLength={80} placeholder="e.g. Club secretariat" onChange={(e) => setLine(i, { responsibleRole: e.target.value })} />
                    </Field>
                    <Button type="button" variant="quiet" aria-label={`Remove group ${i + 1}`} onClick={() => setLines((ls) => (ls.length === 1 ? [emptyLine()] : ls.filter((_, k) => k !== i)))}>
                      Remove
                    </Button>
                  </fieldset>
                );
              })}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Button type="button" variant="secondary" onClick={() => setLines((ls) => [...ls, emptyLine()])} disabled={lines.length >= 50}>
                  Add group
                </Button>
                <span className="text-[13px] text-ink-secondary">
                  Total free entrance: <b className="tabular-nums text-ink">{n0.format(freeTotal)}</b>
                </span>
              </div>
              {tried && incomplete.length > 0 && <p className="text-[12px] text-ember-ink">Each group needs a name, the number of people and the responsible person. Fill them in or remove the group.</p>}
            </div>
          </Panel>

          <Panel title="Notes" note="Optional" info="What happened on the day and what you recommend. Printed on the second page.">
            <Field label="Notes from the event" htmlFor="rep-notes" helper="Leave an empty line between paragraphs.">
              <textarea id="rep-notes" className={`${inputClass} h-32 py-2 sm:h-32`} maxLength={4000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. The stairs gate opened late, which built a crowd at the entrance." />
            </Field>
          </Panel>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" loading={generate.isPending} loadingText="Generating">
              Generate PDF
            </Button>
            <span className="text-[12px] text-ink-muted">Saves the report with today&apos;s figures and opens it to print or save as PDF.</span>
          </div>
          {generate.error && <p className="text-[12px] text-ember-ink">{(generate.error as Error).message}</p>}

          {q.data!.reports.length > 0 && (
            <Panel title="Earlier reports">
              <ul className="flex flex-col divide-y divide-line text-[13px]">
                {q.data!.reports.map((r) => (
                  <li key={r.code} className="flex items-center justify-between gap-3 py-2">
                    <a className="font-medium text-ink hover:underline" href={`/event-reports/${r.code}${market ? '?market=1' : ''}`} target="_blank" rel="noreferrer">
                      {r.code}
                    </a>
                    <span className="text-ink-secondary">
                      {new Date(r.createdAt).toLocaleString('en-GB')}
                      {r.createdBy ? ` · ${r.createdBy}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </form>

        <section aria-label="Preview" className="min-w-0 rounded-panel bg-[#e6e4df] p-3 sm:p-5">
          <p className="mb-3 text-[12px] text-ink-secondary">
            <b className="text-ink">Preview</b> · updates as you type{q.isFetching ? ' · refreshing figures' : ''}
          </p>
          <div className="overflow-x-auto">
            <div className="mx-auto w-[210mm] shadow-[0_4px_18px_rgb(0_0_0/0.12)]">
              <ReportDocument data={d} inputs={inputs} />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
