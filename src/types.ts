export type Provider = 'bKash' | 'Nagad' | 'Rocket' | 'Upay' | 'QR Payment' | 'Unknown';

export type PaymentType =
  | 'received'
  | 'cash_in'
  | 'money_received'
  | 'cash_in_received'
  | 'qr_payment'
  | 'unknown';

export interface RawParsedData {
  provider: Provider;
  type: PaymentType;
  amount: number;
  phoneNumber: string;
  last3Digits: string;
  transactionId: string;
  reference?: string | null;
  date: string;
  time: string;
  fee?: number | null;
  balance?: number | null;
}

export interface UniversalPayment {
  id: string;
  provider: Provider;
  paymentType: PaymentType;
  amount: number;
  phoneNumber: string;
  last3Digits: string;
  transactionId: string;
  reference: string | null;
  date: string;
  time: string;
  rawSms: string;
  receivedAt: string;
  timestamp?: number;
  status: 'received';
  fee?: number | null;
  balance?: number | null;
}

export interface DuplicateAttemptLog {
  id: string;
  transactionId: string;
  provider: Provider;
  amount: number;
  rawSms: string;
  attemptedAt: string;
  reason: string;
}

export interface UnknownSmsLog {
  id: string;
  parseStatus: 'unknown';
  rawSms: string;
  receivedAt: string;
  detectedHint?: string;
}

export type RawSmsLog = UnknownSmsLog;

export interface ParseResult {
  success: boolean;
  error?: string;
  provider?: Provider;
  payment?: UniversalPayment;
  duplicate?: boolean;
  rawLog?: UnknownSmsLog;
  pipelineSteps?: {
    step: string;
    detail: string;
    data?: unknown;
  }[];
}

export type MemberRole = 'team_leader' | 'trainer';

export interface MemberAccount {
  id: string;
  name: string;
  phoneNumber: string; // normalized login phone number
  role: MemberRole;
  passwordHash: string;
  passwordSalt: string;
  createdAt: string;
  timestamp: number;
}

export interface AppSettings {
  numberSubmissionEnabled: boolean;
  activeTeamLeader: string;
  activeTeamLeaderId: string;
  activeTrainer: string;
  activeTrainerId: string;
  updatedAt: string;
}

export interface TeamLeader {
  id: string;
  name: string;
  createdAt: string;
  timestamp: number;
}

export interface SubmittedNumberRecord {
  id: string;
  submittedNumber: string;
  teamLeaderName: string; // kept for backward compatibility (maps to assignedLeaderName)
  assignedLeaderId?: string;
  assignedLeaderName?: string;
  assignedTrainerId?: string;
  assignedTrainerName?: string;
  dateKey: string; // YYYY-MM-DD
  displayDate: string; // e.g., 20 Dec 2026
  displayTime: string; // e.g., 08:26 PM
  timestamp: number;
  createdAt: string;
  paymentId: string;
  transactionId: string;
  provider: Provider;
  amount: number;
  senderPhone: string;
  last3Digits: string;
}


