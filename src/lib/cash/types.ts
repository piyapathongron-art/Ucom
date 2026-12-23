import type { DigestData } from "@/lib/line/digestFlex";
import type { Json } from "@/lib/types/database";

export type CashFund = "drawer" | "pending";
export type CashPaymentFund = CashFund | "transfer";
export type CashStaffMember = { id: string; displayName: string; role?: "owner" | "staff" };
export type CashDayLine = { key: string; receiptDay: string | null; kind: "date" | "opening" | "reconciliation"; available: string; reserved: string };
export type CashSelectedLine = { key: string; receiptDay: string | null; kind: CashDayLine["kind"]; amount: string };
export type CashDayPage = { epoch: string; version: number; asOf: string; available: string; reserved: string; pending: string; lines: CashDayLine[]; nextCursor: Json | null };

export type CashMeta = {
  enabled: boolean;
  epoch: string | null;
  version: number;
  isReceivingPaused: boolean;
  ackVersion: number | null;
  receivingDevice: string | null;
  pendingBalance: string;
  drawerBalance: string;
  availableBalance?: string;
  reservedBalance?: string;
  asOf?: string;
};

export type CashIntakeState = {
  epoch: string | null;
  version: number;
  isReceivingPaused: boolean;
  ackVersion: number | null;
  receivingDevice: string | null;
};

export type RebindDevicePayload = {
  deviceId: string;
  deviceToken: string;
  reason: string;
  confirmNoPendingBills: true;
};

export type CashSnapshot = {
  id: string; date?: string; revision?: number; event?: string; asOf: string; version: number;
  drawer: string; pending: string; reserved: string; available: string;
  drawerCount?: string; pendingCount?: string; drawerVariance?: string; pendingVariance?: string; note?: string;
  daily?: DigestData | null;
  deposit?: { bank: string; drawer: string; returned: string; custodian: string; depositedAt: string };
  selectedLines?: CashSelectedLine[]; selectedTotal?: string; drawerBeforeDeparture?: string; bankBound?: string;
  custodian?: string; custodianId?: string | null; reporter?: string; reporterName?: string;
  receivingDevice?: string;
  eventOperationId?: string; handoverId?: string; state?: string;
};

export type CashHandover = {
  id: string; amount: string; custodian: string;
  custodianId?: string | null;
  custodianName?: string;
  reporter?: string;
  reporterId?: string;
  reporterName?: string | null;
  canSettle?: boolean;
  state: "handed_over" | "reported" | "confirmed" | "disputed" | "returned";
  createdAt: string; bank: string | null; drawer: string | null; returned: string | null;
  depositedAt: string | null; evidencePath: string | null; reviewNote: string | null;
  snapshot: CashSnapshot | null;
  selectedLines?: CashSelectedLine[]; selectedTotal?: string; drawerBeforeDeparture?: string; bankBound?: string;
};

export type CashMovement = {
  id: string; operationId: string; fund: CashFund; amount: string;
  sourceOperationId?: string | null;
  kind: string; reason: string | null; createdAt: string;
};

export type CashSource = {
  id: string;
  table: "sales" | "expenses" | "shop_income" | "repair_jobs" | "consignments";
  operationId: string;
  label: string;
  amount: string;
  fund: CashPaymentFund;
  movedAt: string;
};

export type CashStatus = {
  epoch: string | null; version: number; drawer: string; pending: string;
  reserved: string; available: string; asOf: string; isOwner: boolean;
  receivingDevice: string | null; ackVersion: number | null;
  ackAt: string | null;
  isReceivingPaused: boolean;
  dayAllocationsEnabled?: boolean;
  activationReady: boolean;
  openedAt: string | null;
  staffMembers?: CashStaffMember[];
  reminder?: { enabled: boolean; weekday: number; time: string; minimum: string; overdueHours: number };
  handovers: CashHandover[]; closings: CashSnapshot[]; movements: CashMovement[];
  sources?: CashSource[];
};

export type CashExecuteResult = { id: string; snapshot?: CashSnapshot | null };
