'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, Field, inputClass, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { useCan } from '@/app/(console)/me-context';
import { EventPrivacyButton, FeatureEventButton } from './EventActions';

export type FeePayer = 'ORGANIZER' | 'BUYER';

const SHORT: Record<FeePayer, string> = { ORGANIZER: 'Organizer', BUYER: 'Buyer (client)' };
const LABEL: Record<FeePayer, string> = {
  ORGANIZER: 'Organizer pays: Sinc’s commission comes out of the ticket price',
  BUYER: 'Buyer pays: Sinc’s commission is added on top of the ticket price at checkout',
};

export type ProviderFeePayer = 'SINC' | 'BUYER';
type ProviderChoice = ProviderFeePayer | 'DEFAULT';
const PROVIDER_SHORT: Record<ProviderFeePayer, string> = { SINC: 'Sinc', BUYER: 'Buyer (client)' };
const PROVIDER_LABEL: Record<ProviderChoice, string> = {
  DEFAULT: 'Follow the platform setting (Settings, Fees)',
  SINC: 'Sinc pays: the provider’s fee comes out of Sinc’s commission',
  BUYER: 'Buyer pays: the provider’s fee is added to the service fee at checkout',
};

/** The platform-wide default (Settings, Fees). Only staff who can read money settings see it; others see "platform setting". */
export function useProviderFeeDefault() {
  const canRead = useCan('money.read');
  return useQuery({
    queryKey: ['provider-fee-payer'],
    queryFn: () => api<{ value: ProviderFeePayer; updatedAt: string | null }>('/finance/provider-fee-payer'),
    enabled: canRead,
    staleTime: 60_000,
  });
}

function Row({ label, value, note, action }: { label: string; value: React.ReactNode; note?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line py-4 first:pt-0 last:border-b-0 last:pb-0">
      <div className="min-w-0">
        <p className="text-[12px] font-medium text-ink-secondary">{label}</p>
        <p className="mt-0.5 text-[14px] text-ink">{value}</p>
        {note && <p className="mt-0.5 text-[12px] text-ink-muted">{note}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/**
 * Event settings staff can change on the organizer's behalf (events.manage): who pays Sinc's commission,
 * visibility, and whether the app features it. Every change asks for a reason and is audited.
 */
export function EventSettingsPanel({
  eventId,
  feePayer,
  providerFeePayer = null,
  privacy,
  featured,
}: {
  eventId: number;
  feePayer: FeePayer;
  providerFeePayer?: ProviderFeePayer | null;
  privacy: string | null;
  featured: boolean;
}) {
  const canManage = useCan('events.manage');
  const qc = useQueryClient();
  const platform = useProviderFeeDefault();
  const [editing, setEditing] = useState<null | 'commission' | 'provider'>(null);
  const [f, setF] = useState<{ feePayer: FeePayer; providerFeePayer: ProviderChoice; reason: string }>({
    feePayer,
    providerFeePayer: providerFeePayer ?? 'DEFAULT',
    reason: '',
  });
  const save = useMutation({
    meta: { success: 'Event setting updated' },
    mutationFn: () =>
      api(`/events/${eventId}/fee-payer`, {
        method: 'PATCH',
        json: editing === 'provider' ? { providerFeePayer: f.providerFeePayer, reason: f.reason } : { feePayer: f.feePayer, reason: f.reason },
      }),
    onSuccess: () => {
      setEditing(null);
      setF((x) => ({ ...x, reason: '' }));
      qc.invalidateQueries({ queryKey: ['event'] });
    },
  });
  const start = (which: 'commission' | 'provider') => {
    setF({ feePayer, providerFeePayer: providerFeePayer ?? 'DEFAULT', reason: '' });
    setEditing(which);
  };
  const platformName = platform.data ? PROVIDER_SHORT[platform.data.value] : null;
  const providerValue = providerFeePayer ? PROVIDER_SHORT[providerFeePayer] : `Platform setting${platformName ? ` (${platformName})` : ''}`;
  const unchanged = editing === 'provider' ? f.providerFeePayer === (providerFeePayer ?? 'DEFAULT') : f.feePayer === feePayer;

  const form = editing && (
    <form
      className="mb-4 flex flex-col gap-4 border border-line-strong p-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      {editing === 'commission' ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-[12px] font-medium text-ink-secondary">Who pays Sinc’s commission</legend>
          {(['ORGANIZER', 'BUYER'] as FeePayer[]).map((k) => (
            <label key={k} className="flex cursor-pointer items-center gap-2 text-[14px]">
              <input type="radio" name={`fee-payer-${eventId}`} checked={f.feePayer === k} onChange={() => setF({ ...f, feePayer: k })} /> {LABEL[k]}
            </label>
          ))}
        </fieldset>
      ) : (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-[12px] font-medium text-ink-secondary">Who pays the payment provider’s fee</legend>
          {(['DEFAULT', 'SINC', 'BUYER'] as ProviderChoice[]).map((k) => (
            <label key={k} className="flex cursor-pointer items-center gap-2 text-[14px]">
              <input type="radio" name={`provider-fee-payer-${eventId}`} checked={f.providerFeePayer === k} onChange={() => setF({ ...f, providerFeePayer: k })} />
              {PROVIDER_LABEL[k]}
              {k === 'DEFAULT' && platformName ? ` (now: ${platformName})` : ''}
            </label>
          ))}
        </fieldset>
      )}
      <Field label="Reason (recorded in the audit log)" htmlFor={`fp-reason-${eventId}`}>
        <input
          id={`fp-reason-${eventId}`}
          required
          minLength={5}
          className={inputClass}
          value={f.reason}
          onChange={(e) => setF({ ...f, reason: e.target.value })}
          placeholder={editing === 'provider' ? 'e.g. Testing buyer-paid fees on this event' : 'e.g. Organizer asked for all-in pricing'}
        />
      </Field>
      {save.error && <p className="text-[12px] text-ember-ink">{(save.error as Error).message}</p>}
      <div className="flex gap-2">
        <Button type="submit" loading={save.isPending} disabled={unchanged || f.reason.trim().length < 5}>
          Save
        </Button>
        <Button type="button" variant="secondary" onClick={() => setEditing(null)}>
          Cancel
        </Button>
      </div>
    </form>
  );

  return (
    <Panel title="Event settings" info="Changes made here apply right away and are recorded in the audit log with your reason.">
      <div>
        <Row
          label="Commission paid by"
          value={SHORT[feePayer]}
          note={`${LABEL[feePayer]}. Applies to tickets reserved from now on; tickets already paid keep their split.`}
          action={
            canManage && !editing ? (
              <Button variant="secondary" onClick={() => start('commission')}>
                Change
              </Button>
            ) : undefined
          }
        />
        {editing === 'commission' && form}
        <Row
          label="Payment provider fee paid by"
          value={providerValue}
          note="When the buyer pays it, the provider’s fee joins the service fee at checkout (one line with any buyer-paid commission). Applies to payments started from now on."
          action={
            canManage && !editing ? (
              <Button variant="secondary" onClick={() => start('provider')}>
                Change
              </Button>
            ) : undefined
          }
        />
        {editing === 'provider' && form}
        <Row
          label="Visibility"
          value={privacy === 'PRIVATE' ? 'Private' : 'Public'}
          note={privacy === 'PRIVATE' ? 'Hidden from the feed and search. People with the link and ticket holders keep access.' : 'Shown in the feed and search. Anyone can find it and buy tickets.'}
          action={<EventPrivacyButton eventId={eventId} privacy={privacy} />}
        />
        <Row
          label="Featured in the app"
          value={featured ? 'Yes' : 'No'}
          note={featured ? 'Shown in the app’s featured list.' : 'Not in the featured list. Private events are never featured.'}
          action={<FeatureEventButton eventId={eventId} featured={featured} />}
        />
      </div>
    </Panel>
  );
}
