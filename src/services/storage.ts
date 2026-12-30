import {
  UniversalPayment,
  DuplicateAttemptLog,
  UnknownSmsLog,
  ParseResult,
  AppSettings,
  TeamLeader,
  SubmittedNumberRecord,
  MemberAccount,
  MemberRole,
} from '../types';
import { parseMfsSms } from '../parsers';
import {
  normalizeLoginPhone,
  generateSalt,
  hashPassword,
  verifyPassword,
} from '../utils/crypto';
import {
  subscribeToFirestorePayments,
  savePaymentToFirestore,
  deletePaymentFromFirestore,
  clearAllFirestorePayments,
  db,
  saveRawSmsToFirestore,
  subscribeToMemberAccounts,
  saveMemberAccountToFirestore,
  deleteMemberAccountFromFirestore,
  subscribeToAppSettings,
  saveAppSettingsToFirestore,
  subscribeToTeamLeaders,
  saveTeamLeaderToFirestore,
  deleteTeamLeaderFromFirestore,
  subscribeToSubmittedNumbers,
  saveSubmittedNumberToFirestore,
  deleteSubmittedNumberFromFirestore,
  clearAllSubmittedNumbersFromFirestore,
} from './firebase';
import { collection, onSnapshot, setDoc, query, where, limit } from 'firebase/firestore';

const STORAGE_KEYS = {
  PAYMENTS: 'mfs_parsed_payments',
  DUPLICATES: 'mfs_duplicate_logs',
  RAW_LOGS: 'mfs_raw_sms_logs',
  INITIALIZED: 'mfs_seeded_v3',
  SETTINGS: 'mfs_app_settings',
  TEAM_LEADERS: 'mfs_team_leaders',
  SUBMITTED_NUMBERS: 'mfs_submitted_numbers',
};

const DEFAULT_SETTINGS: AppSettings = {
  numberSubmissionEnabled: true,
  activeTeamLeader: '',
  activeTeamLeaderId: '',
  activeTrainer: '',
  activeTrainerId: '',
  updatedAt: new Date(0).toISOString(),
};

function formatLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDisplayDate(date: Date): string {
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatDisplayTime(date: Date): string {
  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

// Default sample SMS items
export const SAMPLE_PROMPT_SMS = [
  {
    id: 'sample-bkash-recv',
    title: 'bKash Received (Tk 500)',
    sms: 'You have received Tk 500.00 from 01871146049. Fee Tk 0.00. Balance Tk 15,708.79. TrxID DI5276PLJY at 05/09/2026 21:01',
    expectedLast3: '049',
    expectedAmount: 500.0,
  },
  {
    id: 'sample-bkash-cashin',
    title: 'bKash Cash In (Tk 499)',
    sms: 'Cash In Tk 499.00 from 01897379152 successful. Fee Tk 0.00. Balance Tk 16,207.79. TrxID DI5876R1VG at 05/09/2026 21:02. Download App: https://bKa.sh/8app',
    expectedLast3: '152',
    expectedAmount: 499.0,
  },
  {
    id: 'sample-nagad-recv',
    title: 'Nagad Money Received (Tk 499)',
    sms: `Money Received.
Amount: Tk 499.00
Sender: 01816926823
Ref: 2
TxnID: 75XVTPVI
Balance: Tk 8781.58
05/09/2026 20:29`,
    expectedLast3: '823',
    expectedAmount: 499.0,
  },
  {
    id: 'sample-nagad-cashin',
    title: 'Nagad Cash In (Tk 599 Uddokta)',
    sms: `Cash In Received.
Amount: Tk 599.00
Uddokta: 01960080062
TxnID: 75X3V7DE
Balance: 2957.58
01/09/2026 22:12`,
    expectedLast3: '062',
    expectedAmount: 599.0,
  },
  {
    id: 'sample-rocket-recv',
    title: 'Rocket / NexusPay (***759)',
    sms: 'Tk499.00 received from A/C:***759 Fee:Tk0, Your A/C Balance: Tk1,015.79 TxnId:6910652291 Date:04-SEP-26 04:15:53 pm. Download https://bit.ly/nexuspay',
    expectedLast3: '759',
    expectedAmount: 499.0,
  },
  {
    id: 'sample-multi-1',
    title: 'Multi-Match Test: bKash (Tk 500, ends 123)',
    sms: 'You have received Tk 500.00 from 01711111123. Fee Tk 0.00. Balance Tk 18,208.79. TrxID MULTI_A123 at 05/09/2026 23:10',
    expectedLast3: '123',
    expectedAmount: 500.0,
  },
  {
    id: 'sample-tallypay-qr',
    title: 'TallyPay QR Payment (018***8617)',
    sms: `Tk 100.00 received from 018***8617 via TallyPay QR payment.

A/c balance: Tk 108.12

Txn ID: 992SIRNNJ

01 Nov 2026 12:17 AM

Helpline 16726`,
    expectedLast3: '617',
    expectedAmount: 100.0,
  },
  {
    id: 'sample-multi-2',
    title: 'Multi-Match Test: Nagad (Tk 499, ends 123)',
    sms: `Money Received.
Amount: Tk 499.00
Sender: 01922222123
Ref: 99
TxnID: MULTI_B123
Balance: Tk 9100.00
05/09/2026 22:58`,
    expectedLast3: '123',
    expectedAmount: 499.0,
  },
];

class MfsStorageService {
  private payments: UniversalPayment[] = [];
  private duplicateLogs: DuplicateAttemptLog[] = [];
  private rawSmsLogs: UnknownSmsLog[] = [];
  private appSettings: AppSettings = { ...DEFAULT_SETTINGS };
  private teamLeaders: TeamLeader[] = [];
  private memberAccounts: MemberAccount[] = []; // kept strictly in memory + Firestore
  private submittedNumbers: SubmittedNumberRecord[] = [];
  private submittedNumbersSynced: boolean = false;
  private listeners: (() => void)[] = [];
  private isFirebaseConnected: boolean = false;
  private processingRawSmsIds: Set<string> = new Set();

  constructor() {
    this.loadFromStorage();
    this.initFirebaseRealtimeSync();
  }

  private loadFromStorage() {
    try {
      const storedPayments = localStorage.getItem(STORAGE_KEYS.PAYMENTS);
      const storedDuplicates = localStorage.getItem(STORAGE_KEYS.DUPLICATES);
      const storedRawLogs = localStorage.getItem(STORAGE_KEYS.RAW_LOGS);
      const storedSettings = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      const storedLeaders = localStorage.getItem(STORAGE_KEYS.TEAM_LEADERS);
      const storedSubmissions = localStorage.getItem(STORAGE_KEYS.SUBMITTED_NUMBERS);

      this.payments = storedPayments ? JSON.parse(storedPayments) || [] : [];
      this.duplicateLogs = storedDuplicates ? JSON.parse(storedDuplicates) || [] : [];
      this.rawSmsLogs = storedRawLogs ? JSON.parse(storedRawLogs) || [] : [];
      this.appSettings = storedSettings
        ? { ...DEFAULT_SETTINGS, ...JSON.parse(storedSettings) }
        : { ...DEFAULT_SETTINGS };
      this.teamLeaders = storedLeaders ? JSON.parse(storedLeaders) || [] : [];
      this.submittedNumbers = storedSubmissions ? JSON.parse(storedSubmissions) || [] : [];
    } catch (e) {
      console.error('Failed to load local database', e);
      this.payments = [];
      this.duplicateLogs = [];
      this.rawSmsLogs = [];
      this.appSettings = { ...DEFAULT_SETTINGS };
      this.teamLeaders = [];
      this.submittedNumbers = [];
    }
  }

  /**
   * Initializes real-time two-way synchronization with Firebase Firestore
   */
  private initFirebaseRealtimeSync() {
    try {
      // 1. Listen for real-time payments collection
      subscribeToFirestorePayments(
        (remotePayments) => {
          this.isFirebaseConnected = true;
          this.payments = (remotePayments || []).sort((a, b) => {
            const ta = a.timestamp || Date.parse(a.receivedAt || '') || 0;
            const tb = b.timestamp || Date.parse(b.receivedAt || '') || 0;
            return tb - ta;
          });
          this.saveToStorage(false);
          this.notifyListeners();
        },
        (err) => {
          console.warn('Firestore subscription error (will use offline local storage):', err);
        }
      );

      // 2. Listen ONLY for unprocessed SMS from Android SMS Forwarder.
      // Without where('processed', '==', false), limit(100) only reads the first 100 doc IDs
      // and silently misses new incoming payment SMS once raw_sms exceeds 100 docs.
      try {
        const rawSmsQuery = query(
          collection(db, 'raw_sms'),
          where('processed', '==', false),
          limit(100)
        );
        onSnapshot(
          rawSmsQuery,
          (snap) => {
            this.isFirebaseConnected = true;
            snap.docChanges().forEach((change) => {
              if (change.type !== 'added' && change.type !== 'modified') return;

              const docId = change.doc.id;
              if (this.processingRawSmsIds.has(docId)) return;

              const data = change.doc.data();
              const rawVal = data.sms || data.body || data.text || data.message;
              const smsText =
                typeof rawVal === 'string'
                  ? rawVal
                  : typeof rawVal?.stringValue === 'string'
                  ? rawVal.stringValue
                  : '';
              const isProcessed =
                data.processed === true || data.processed?.booleanValue === true;

              if (!smsText || isProcessed) return;

              this.processingRawSmsIds.add(docId);
              const result = this.processIncomingSms(smsText, {
                skipCloudRawLog: true,
                skipCloudPaymentWrite: true,
              });

              const finalizeProcessed = () => {
                setDoc(
                  change.doc.ref,
                  { processed: true, processedAt: new Date().toISOString() },
                  { merge: true }
                )
                  .catch((err) => {
                    console.warn('Failed to mark raw_sms as processed:', docId, err);
                  })
                  .finally(() => {
                    this.processingRawSmsIds.delete(docId);
                  });
              };

              if (result.success && result.payment) {
                savePaymentToFirestore(result.payment)
                  .then(() => {
                    finalizeProcessed();
                  })
                  .catch((err) => {
                    console.error('Failed to persist incoming SMS payment to Firestore:', err);
                    this.processingRawSmsIds.delete(docId);
                  });
              } else {
                // Unknown/promo SMS or duplicate TrxID: mark processed so it isn't retried forever
                finalizeProcessed();
              }
            });
          },
          (err) => {
            console.warn('Raw SMS subscription warning:', err);
          }
        );
      } catch (err) {
        console.warn('Raw SMS listener warning:', err);
      }

      // 3. Listen for app_settings (number submission toggle & active team leader)
      subscribeToAppSettings(
        (remoteSettings) => {
          this.isFirebaseConnected = true;
          this.appSettings = remoteSettings;
          this.saveToStorage(false);
          this.notifyListeners();
        },
        (err) => {
          console.warn('Firestore settings subscription warning:', err);
        }
      );

      // 4. Listen for saved team leaders
      subscribeToTeamLeaders(
        (remoteLeaders) => {
          this.isFirebaseConnected = true;
          this.teamLeaders = remoteLeaders || [];
          this.saveToStorage(false);
          this.notifyListeners();
        },
        (err) => {
          console.warn('Firestore team leaders subscription warning:', err);
        }
      );

      // 5. Listen for submitted numbers
      subscribeToSubmittedNumbers(
        (remoteSubmissions) => {
          this.isFirebaseConnected = true;
          this.submittedNumbers = remoteSubmissions || [];
          this.submittedNumbersSynced = true;
          this.saveToStorage(false);
          this.notifyListeners();
        },
        (err) => {
          console.warn('Firestore submitted numbers subscription warning:', err);
        }
      );

      // 6. Listen for member accounts (Team Leaders & Trainers)
      subscribeToMemberAccounts(
        (remoteAccounts) => {
          this.isFirebaseConnected = true;
          this.memberAccounts = remoteAccounts || [];
          this.notifyListeners();
        },
        (err) => {
          console.warn('Firestore member accounts subscription warning:', err);
        }
      );
    } catch (e) {
      console.warn('Firebase setup deferred / offline:', e);
    }
  }

  private saveToStorage(notify = true) {
    try {
      if (this.duplicateLogs.length > 200) {
        this.duplicateLogs = this.duplicateLogs.slice(0, 200);
      }
      if (this.rawSmsLogs.length > 200) {
        this.rawSmsLogs = this.rawSmsLogs.slice(0, 200);
      }
      localStorage.setItem(STORAGE_KEYS.PAYMENTS, JSON.stringify(this.payments));
      localStorage.setItem(STORAGE_KEYS.DUPLICATES, JSON.stringify(this.duplicateLogs));
      localStorage.setItem(STORAGE_KEYS.RAW_LOGS, JSON.stringify(this.rawSmsLogs));
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(this.appSettings));
      localStorage.setItem(STORAGE_KEYS.TEAM_LEADERS, JSON.stringify(this.teamLeaders));
      localStorage.setItem(STORAGE_KEYS.SUBMITTED_NUMBERS, JSON.stringify(this.submittedNumbers));
    } catch (e) {
      console.error('Failed to save to local storage', e);
    }
    if (notify) {
      this.notifyListeners();
    }
  }

  public getIsFirebaseConnected(): boolean {
    return this.isFirebaseConnected;
  }

  public subscribe(listener: () => void) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notifyListeners() {
    this.listeners.forEach((l) => l());
  }

  public getPayments(): UniversalPayment[] {
    return [...this.payments];
  }

  public getDuplicateLogs(): DuplicateAttemptLog[] {
    return [...this.duplicateLogs];
  }

  public getRawSmsLogs(): UnknownSmsLog[] {
    return [...this.rawSmsLogs];
  }

  public getAppSettings(): AppSettings {
    return { ...this.appSettings };
  }

  public getTeamLeaders(): TeamLeader[] {
    return [...this.teamLeaders];
  }

  public getMemberAccounts(): MemberAccount[] {
    return [...this.memberAccounts];
  }

  public getSubmittedNumbers(): SubmittedNumberRecord[] {
    return [...this.submittedNumbers];
  }

  public hasSyncedSubmittedNumbers(): boolean {
    return this.submittedNumbersSynced;
  }

  /**
   * Process incoming SMS through the full pipeline:
   * Parse -> Validate -> Duplicate Check -> Store in LocalStorage & Firestore
   */
  public processIncomingSms(
    rawSms: string,
    options?: { skipCloudRawLog?: boolean; skipCloudPaymentWrite?: boolean }
  ): ParseResult {
    const parseResult = parseMfsSms(rawSms);

    if (!parseResult.success) {
      // Log unknown or failed parse to raw_sms_logs
      if (parseResult.rawLog) {
        this.rawSmsLogs.unshift(parseResult.rawLog);
        this.saveToStorage();
        if (!options?.skipCloudRawLog) {
          saveRawSmsToFirestore(parseResult.rawLog).catch(() => {});
        }
      }
      return parseResult;
    }

    const newPayment = parseResult.payment!;

    // Duplicate Protection: Transaction ID must be treated as primary unique identifier
    const existingIndex = this.payments.findIndex(
      (p) => p.transactionId.toLowerCase() === newPayment.transactionId.toLowerCase()
    );

    if (existingIndex !== -1) {
      const duplicateLog: DuplicateAttemptLog = {
        id: `DUP-${Date.now()}`,
        transactionId: newPayment.transactionId,
        provider: newPayment.provider,
        amount: newPayment.amount,
        rawSms,
        attemptedAt: new Date().toISOString(),
        reason: `Transaction ID '${newPayment.transactionId}' already recorded in payments on ${this.payments[existingIndex].receivedAt}.`,
      };

      this.duplicateLogs.unshift(duplicateLog);
      this.saveToStorage();

      return {
        ...parseResult,
        success: false,
        duplicate: true,
        error: `DUPLICATE PAYMENT REJECTED: Transaction ID ${newPayment.transactionId} already exists in the database. Logged to duplicate attempts.`,
      };
    }

    // Step 6. Passed duplicate check, insert new payment locally and in Firestore
    this.payments.unshift(newPayment);
    this.saveToStorage();

    // Persist directly to Firebase Firestore (listener handles its own awaited write)
    if (!options?.skipCloudPaymentWrite) {
      savePaymentToFirestore(newPayment).catch((err) => {
        console.warn('Failed to push payment to Firestore (saved in localStorage):', err);
      });
    }

    return {
      ...parseResult,
      pipelineSteps: [
        ...(parseResult.pipelineSteps || []),
        {
          step: '6. Duplicate Protection Check (PASSED)',
          detail: `Transaction ID '${newPayment.transactionId}' is unique. No prior records found.`,
          data: { transactionId: newPayment.transactionId, isUnique: true },
        },
        {
          step: '7. Cloud Database Persistence',
          detail: 'Payment securely synced to Firebase Firestore & local storage.',
          data: newPayment,
        },
      ],
    };
  }

  /**
   * Search for payments matching the given last 3 digits.
   * String comparison: "049" === "049", preserves leading zeroes!
   */
  public searchByLast3Digits(last3Digits: string, expectedAmount?: number): UniversalPayment[] {
    const query = String(last3Digits).trim();
    if (!query) return [];

    let matches = this.payments.filter((p) => String(p.last3Digits || '').trim() === query);

    if (expectedAmount !== undefined && !isNaN(expectedAmount) && expectedAmount > 0) {
      const amountMatches = matches.filter((p) => Math.abs(p.amount - expectedAmount) < 0.01);
      if (amountMatches.length > 0) {
        const otherMatches = matches.filter((p) => Math.abs(p.amount - expectedAmount) >= 0.01);
        matches = [...amountMatches, ...otherMatches];
      }
    }

    // Sort newest first
    return matches.sort((a, b) => {
      const dateA = a.timestamp || new Date(a.receivedAt).getTime();
      const dateB = b.timestamp || new Date(b.receivedAt).getTime();
      return dateB - dateA;
    });
  }

  public deletePayment(id: string) {
    this.payments = this.payments.filter((p) => p.id !== id && p.transactionId !== id);
    this.saveToStorage();
    deletePaymentFromFirestore(id).catch((err) => {
      console.warn('Failed to delete from Firestore:', err);
    });
  }

  public clearAll() {
    this.payments = [];
    this.duplicateLogs = [];
    this.rawSmsLogs = [];
    try {
      localStorage.removeItem(STORAGE_KEYS.PAYMENTS);
      localStorage.removeItem(STORAGE_KEYS.DUPLICATES);
      localStorage.removeItem(STORAGE_KEYS.RAW_LOGS);
    } catch {
      // ignore
    }
    this.saveToStorage(true);
    clearAllFirestorePayments().catch((err) => {
      console.warn('Failed to clear Firestore:', err);
    });
  }

  // --- Number Submission & Team Leader Management ---

  public async updateNumberSubmissionEnabled(enabled: boolean): Promise<void> {
    const nextSettings: AppSettings = {
      ...this.appSettings,
      numberSubmissionEnabled: enabled,
      updatedAt: new Date().toISOString(),
    };
    this.appSettings = nextSettings;
    this.saveToStorage(true);
    try {
      await saveAppSettingsToFirestore(nextSettings);
    } catch (err) {
      console.warn('Failed to sync submission setting to Firestore:', err);
    }
  }

  public async addTeamLeader(name: string): Promise<TeamLeader | null> {
    const cleaned = name.trim().slice(0, 100);
    if (!cleaned) return null;

    const leader: TeamLeader = {
      id: `TL-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleaned,
      createdAt: new Date().toISOString(),
      timestamp: Date.now(),
    };

    this.teamLeaders.unshift(leader);
    this.saveToStorage(true);
    try {
      await saveTeamLeaderToFirestore(leader);
    } catch (err) {
      console.warn('Failed to sync team leader to Firestore:', err);
    }
    return leader;
  }

  public async deleteTeamLeader(id: string): Promise<void> {
    this.teamLeaders = this.teamLeaders.filter((l) => l.id !== id);
    if (this.appSettings.activeTeamLeaderId === id) {
      this.appSettings = {
        ...this.appSettings,
        activeTeamLeader: '',
        activeTeamLeaderId: '',
        updatedAt: new Date().toISOString(),
      };
      saveAppSettingsToFirestore(this.appSettings).catch(() => {});
    }
    this.saveToStorage(true);
    try {
      await deleteTeamLeaderFromFirestore(id);
    } catch (err) {
      console.warn('Failed to delete team leader from Firestore:', err);
    }
  }

  public async confirmActiveTeamLeader(leader: TeamLeader | null): Promise<void> {
    const nextSettings: AppSettings = {
      ...this.appSettings,
      activeTeamLeader: leader ? leader.name.trim().slice(0, 100) : '',
      activeTeamLeaderId: leader ? leader.id : '',
      updatedAt: new Date().toISOString(),
    };
    this.appSettings = nextSettings;
    this.saveToStorage(true);
    try {
      await saveAppSettingsToFirestore(nextSettings);
    } catch (err) {
      console.warn('Failed to confirm active team leader in Firestore:', err);
    }
  }

  // --- Member Accounts (Team Leader & Trainer) ---

  public async createMemberAccount(input: {
    name: string;
    phoneNumber: string;
    role: MemberRole;
    password: string;
  }): Promise<{ success: boolean; account?: MemberAccount; error?: string }> {
    const name = input.name.trim().slice(0, 100);
    const phoneNumber = normalizeLoginPhone(input.phoneNumber).slice(0, 40);
    const password = input.password;

    if (!name) return { success: false, error: 'অনুগ্রহ করে নাম লিখুন।' };
    if (!phoneNumber || phoneNumber.length < 3) {
      return { success: false, error: 'অনুগ্রহ করে সঠিক নাম্বার লিখুন।' };
    }
    if (!password || password.length < 4) {
      return { success: false, error: 'পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।' };
    }

    const exists = this.memberAccounts.some(
      (acc) => normalizeLoginPhone(acc.phoneNumber) === phoneNumber
    );
    if (exists) {
      return { success: false, error: 'এই নাম্বার দিয়ে আগেই একটি অ্যাকাউন্ট তৈরি করা আছে।' };
    }

    const salt = generateSalt(16);
    const passwordHash = await hashPassword(password, salt);

    const account: MemberAccount = {
      id: `ACC-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      phoneNumber,
      role: input.role,
      passwordHash,
      passwordSalt: salt,
      createdAt: new Date().toISOString(),
      timestamp: Date.now(),
    };

    this.memberAccounts.unshift(account);
    this.notifyListeners();
    try {
      await saveMemberAccountToFirestore(account);
      return { success: true, account };
    } catch (err) {
      this.memberAccounts = this.memberAccounts.filter((a) => a.id !== account.id);
      this.notifyListeners();
      console.warn('Failed to save member account to Firestore:', err);
      return { success: false, error: 'ক্লাউডে অ্যাকাউন্ট সেভ করা যায়নি। আবার চেষ্টা করুন।' };
    }
  }

  public async resetMemberAccountPassword(
    accountId: string,
    newPassword: string
  ): Promise<{ success: boolean; error?: string }> {
    if (!newPassword || newPassword.length < 4) {
      return { success: false, error: 'নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।' };
    }
    const target = this.memberAccounts.find((a) => a.id === accountId);
    if (!target) {
      return { success: false, error: 'অ্যাকাউন্ট পাওয়া যায়নি।' };
    }

    const salt = generateSalt(16);
    const passwordHash = await hashPassword(newPassword, salt);
    const updated: MemberAccount = {
      ...target,
      passwordHash,
      passwordSalt: salt,
    };

    this.memberAccounts = this.memberAccounts.map((a) => (a.id === accountId ? updated : a));
    this.notifyListeners();
    try {
      await saveMemberAccountToFirestore(updated);
      return { success: true };
    } catch (err) {
      console.warn('Failed to update password in Firestore:', err);
      return { success: false, error: 'পাসওয়ার্ড আপডেট করা যায়নি।' };
    }
  }

  public async deleteMemberAccount(accountId: string): Promise<void> {
    this.memberAccounts = this.memberAccounts.filter((a) => a.id !== accountId);
    let settingsChanged = false;
    const nextSettings: AppSettings = { ...this.appSettings };

    if (nextSettings.activeTeamLeaderId === accountId) {
      nextSettings.activeTeamLeaderId = '';
      nextSettings.activeTeamLeader = '';
      settingsChanged = true;
    }
    if (nextSettings.activeTrainerId === accountId) {
      nextSettings.activeTrainerId = '';
      nextSettings.activeTrainer = '';
      settingsChanged = true;
    }

    if (settingsChanged) {
      nextSettings.updatedAt = new Date().toISOString();
      this.appSettings = nextSettings;
      this.saveToStorage(false);
      saveAppSettingsToFirestore(nextSettings).catch(() => {});
    }

    this.notifyListeners();
    try {
      await deleteMemberAccountFromFirestore(accountId);
    } catch (err) {
      console.warn('Failed to delete member account from Firestore:', err);
    }
  }

  public async authenticateMember(
    phoneNumber: string,
    password: string
  ): Promise<{ success: boolean; account?: MemberAccount; error?: string }> {
    const cleanedPhone = normalizeLoginPhone(phoneNumber);
    if (!cleanedPhone || !password) {
      return { success: false, error: 'নাম্বার এবং পাসওয়ার্ড দিন।' };
    }

    const account = this.memberAccounts.find(
      (a) => normalizeLoginPhone(a.phoneNumber) === cleanedPhone
    );
    if (!account) {
      return { success: false, error: 'ভুল নাম্বার বা পাসওয়ার্ড!' };
    }

    const isMatch = await verifyPassword(password, account.passwordSalt, account.passwordHash);
    if (!isMatch) {
      return { success: false, error: 'ভুল নাম্বার বা পাসওয়ার্ড!' };
    }

    return { success: true, account };
  }

  public async confirmPickingAssignees(
    leader: MemberAccount | null,
    trainer: MemberAccount | null
  ): Promise<void> {
    const nextSettings: AppSettings = {
      ...this.appSettings,
      activeTeamLeaderId: leader ? leader.id : '',
      activeTeamLeader: leader ? leader.name.trim().slice(0, 100) : '',
      activeTrainerId: trainer ? trainer.id : '',
      activeTrainer: trainer ? trainer.name.trim().slice(0, 100) : '',
      updatedAt: new Date().toISOString(),
    };
    this.appSettings = nextSettings;
    this.saveToStorage(true);
    try {
      await saveAppSettingsToFirestore(nextSettings);
    } catch (err) {
      console.warn('Failed to confirm picking assignees in Firestore:', err);
    }
  }

  public getSubmissionsForPayment(payment: UniversalPayment): SubmittedNumberRecord[] {
    const txn = (payment.transactionId || '').trim().toLowerCase();
    const pid = (payment.id || '').trim();
    const last3 = (payment.last3Digits || '').trim();
    return this.submittedNumbers
      .filter((r) => {
        const rTxn = (r.transactionId || '').trim().toLowerCase();
        const rPid = (r.paymentId || '').trim();
        const rLast3 = (r.last3Digits || '').trim();
        if (txn && rTxn && rTxn === txn) return true;
        if (pid && rPid && rPid === pid) return true;
        if (last3 && rLast3 && rLast3 === last3) return true;
        return false;
      })
      .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  }

  public async submitNumberForPayment(
    payment: UniversalPayment,
    submittedNumber: string
  ): Promise<SubmittedNumberRecord | null> {
    const cleaned = submittedNumber.trim().slice(0, 60);
    if (!cleaned) return null;

    const leaderId = this.appSettings.activeTeamLeaderId || '';
    const leaderName = (this.appSettings.activeTeamLeader || '').trim();
    const trainerId = this.appSettings.activeTrainerId || '';
    const trainerName = (this.appSettings.activeTrainer || '').trim();

    const now = new Date();
    const record: SubmittedNumberRecord = {
      id: `SUB-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      submittedNumber: cleaned,
      teamLeaderName: leaderName,
      assignedLeaderId: leaderId,
      assignedLeaderName: leaderName,
      assignedTrainerId: trainerId,
      assignedTrainerName: trainerName,
      dateKey: formatLocalDateKey(now),
      displayDate: formatDisplayDate(now),
      displayTime: formatDisplayTime(now),
      timestamp: now.getTime(),
      createdAt: now.toISOString(),
      paymentId: payment.id || payment.transactionId,
      transactionId: payment.transactionId,
      provider: payment.provider,
      amount: payment.amount,
      senderPhone: payment.phoneNumber,
      last3Digits: payment.last3Digits,
    };

    this.submittedNumbers.unshift(record);
    this.saveToStorage(true);
    try {
      await saveSubmittedNumberToFirestore(record);
    } catch (err) {
      console.warn('Failed to sync submitted number to Firestore:', err);
    }
    return record;
  }

  public async deleteSubmittedNumber(id: string): Promise<void> {
    this.submittedNumbers = this.submittedNumbers.filter((r) => r.id !== id);
    this.saveToStorage(true);
    try {
      await deleteSubmittedNumberFromFirestore(id);
    } catch (err) {
      console.warn('Failed to delete submitted number from Firestore:', err);
    }
  }

  public async clearAllSubmittedNumbers(): Promise<void> {
    this.submittedNumbers = [];
    this.saveToStorage(true);
    try {
      await clearAllSubmittedNumbersFromFirestore();
    } catch (err) {
      console.warn('Failed to clear submitted numbers in Firestore:', err);
    }
  }
}

export const mfsStorage = new MfsStorageService();
