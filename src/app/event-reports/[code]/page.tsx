'use client';

import { useQuery } from '@tanstack/react-query';
import { useParams, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef } from 'react';
import { ReportDocument } from '@/components/report/ReportDocument';
import type { EventReportData, ReportInputs } from '@/components/report/types';
import { Button, ErrorState, Skeleton } from '@/components/ui';
import { api, ApiError } from '@/lib/api';

interface SavedReport {
  code: string;
  createdAt: string;
  createdBy: string | null;
  inputs: ReportInputs;
  data: EventReportData;
}

/**
 * A saved event report on its own page (no console chrome), so the browser prints exactly the report.
 * ?print=1 opens the print dialog once it has loaded; "Save as PDF" there gives the file.
 */
function SavedReportView() {
  const { code } = useParams<{ code: string }>();
  const sp = useSearchParams();
  const market = sp.get('market') === '1';
  const printed = useRef(false);
  const q = useQuery({ queryKey: ['event-report', code], queryFn: () => api<SavedReport>(`${market ? '/market' : ''}/event-reports/${code}`) });

  useEffect(() => {
    if (!q.data || printed.current || sp.get('print') !== '1') return;
    printed.current = true;
    document.title = `${q.data.code} ${q.data.data.event.name}`;
    // Let images (logos) load before the print dialog snapshots the page.
    const imgs = Array.from(document.images).filter((i) => !i.complete);
    const loaded = Promise.all(
      imgs.map(
        (i) =>
          new Promise<void>((done) => {
            i.addEventListener('load', () => done(), { once: true });
            i.addEventListener('error', () => done(), { once: true });
          })
      )
    );
    const timeout = new Promise<void>((done) => setTimeout(done, 4000));
    void Promise.race([loaded, timeout]).then(() => setTimeout(() => window.print(), 150));
  }, [q.data, sp]);

  useEffect(() => {
    if (q.data) document.title = `${q.data.code} ${q.data.data.event.name}`;
  }, [q.data]);

  if (q.isLoading) return <Skeleton className="mx-auto mt-10 h-[800px] w-[210mm]" />;
  if (q.error) return <div className="mx-auto max-w-xl p-10"><ErrorState message={(q.error as Error).message} requestId={(q.error as ApiError).requestId} onRetry={() => q.refetch()} /></div>;
  const r = q.data!;
  return (
    <>
      <style>{`
        @page { size: A4; margin: 10mm 0; }
        @media print {
          .no-print { display: none !important; }
          html, body { background: #fff !important; }
          .sr-sheet { box-shadow: none !important; margin: 0 !important; }
          .sr-doc { padding-top: 2mm !important; padding-bottom: 0 !important; }
        }
      `}</style>
      <div className="no-print sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-canvas px-4 py-3">
        <p className="text-[13px] text-ink-secondary">
          <b className="text-ink">{r.code}</b> · {r.data.event.name} · generated {new Date(r.createdAt).toLocaleString('en-GB')}
          {r.createdBy ? ` by ${r.createdBy}` : ''}
        </p>
        <div className="flex gap-2">
          <Button onClick={() => window.print()}>Print or save as PDF</Button>
        </div>
      </div>
      <main className="min-h-dvh bg-[#e6e4df] py-6 print:bg-white print:py-0">
        <div className="sr-sheet mx-auto w-[210mm] shadow-[0_4px_18px_rgb(0_0_0/0.12)]">
          <ReportDocument data={r.data} inputs={r.inputs} code={r.code} generatedBy={r.createdBy} />
        </div>
      </main>
    </>
  );
}

export default function SavedReportPage() {
  return (
    <Suspense fallback={null}>
      <SavedReportView />
    </Suspense>
  );
}
