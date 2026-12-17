/** Mirrors admin/src/services/eventReport.service.ts (EventReportData). */
export interface ReportParty {
  profileId: number | null;
  name: string;
  logoUrl: string | null;
  percentage: number;
  amount: number;
  pending?: boolean;
}
export interface EventReportData {
  generatedAt: string;
  event: {
    id: number;
    name: string;
    sides: [string, string] | null;
    category: string | null;
    startDate: string;
    endDate: string;
    tz: string;
    locationName: string | null;
    currency: string;
    feePayer: 'ORGANIZER' | 'BUYER';
    ended: boolean;
  };
  organizer: { profileId: number; name: string; logoUrl: string | null };
  preparedFor: ReportParty;
  categories: { ticketId: number; name: string; price: number; available: number; reserved: number; invitations: number; paid: number; scanned: number; amount: number; soldOut: boolean }[];
  totals: { available: number; reserved: number; invitations: number; paid: number; scanned: number; amount: number };
  money: {
    throughSinc: number;
    atVenue: number;
    commissionRate: number | null;
    commissionRateConsumable: number | null;
    commission: number;
    /** Older saved reports don't have it. */
    affiliates?: number;
    feesPaidByBuyers: number;
    organizersShare: number;
    parties: ReportParty[];
    net: number;
  };
  attendance: { scanned: number; noShows: number } | null;
  entry: { bucketMinutes: number; buckets: { at: string; n: number }[]; peak: { at: string; n: number } } | null;
  salesByDay: { day: string; n: number }[];
  channels: { label: string; n: number }[];
  paymentMethods: { label: string; n: number }[];
}
export interface FreeEntranceLine {
  group: string;
  people: number;
  responsibleName: string;
  responsibleRole: string;
}
export interface ReportInputs {
  freeEntrance: FreeEntranceLine[];
  notes?: string | null;
}
