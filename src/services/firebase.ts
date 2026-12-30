import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  deleteDoc,
  getDocs,
  onSnapshot,
  writeBatch,
  query,
  orderBy,
  limit,
  Firestore,
} from 'firebase/firestore';
import {
  UniversalPayment,
  RawSmsLog,
  AppSettings,
  TeamLeader,
  SubmittedNumberRecord,
  MemberAccount,
} from '../types';
import defaultConfig from '../../firebase-applet-config.json';

// Build Firebase config using environment variables with fallback to firebase-applet-config.json
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || defaultConfig.apiKey,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || defaultConfig.authDomain,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || defaultConfig.projectId,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || defaultConfig.storageBucket,
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || defaultConfig.messagingSenderId,
  appId: import.meta.env.VITE_FIREBASE_APP_ID || defaultConfig.appId,
};

const databaseId =
  import.meta.env.VITE_FIREBASE_DATABASE_ID ||
  (defaultConfig as any).firestoreDatabaseId ||
  undefined;

let app: FirebaseApp;
let db: Firestore;

try {
  app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  db = databaseId ? getFirestore(app, databaseId) : getFirestore(app);
} catch (err) {
  console.warn('Firebase initialization warning:', err);
  app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  db = getFirestore(app);
}

export { app, db, firebaseConfig, databaseId };

// Firestore collection references
const PAYMENTS_COLLECTION = 'payments';
const RAW_SMS_COLLECTION = 'raw_sms';
const MEMBER_ACCOUNTS_COLLECTION = 'member_accounts';
const APP_SETTINGS_COLLECTION = 'app_settings';
const APP_SETTINGS_DOC_ID = 'config';
const TEAM_LEADERS_COLLECTION = 'team_leaders';
const SUBMITTED_NUMBERS_COLLECTION = 'submitted_numbers';

function getPaymentSortTime(p: UniversalPayment): number {
  if (typeof p.timestamp === 'number' && Number.isFinite(p.timestamp) && p.timestamp > 0) {
    return p.timestamp;
  }
  const parsed = Date.parse(p.receivedAt || '');
  return Number.isFinite(parsed) ? parsed : 0;
}

async function deleteAllDocsInBatches(collectionName: string): Promise<void> {
  const snap = await getDocs(collection(db, collectionName));
  const docs = snap.docs;
  const BATCH_LIMIT = 450;
  for (let i = 0; i < docs.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    docs.slice(i, i + BATCH_LIMIT).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
}

/**
 * Subscribe to real-time payments from Firestore
 */
export function subscribeToFirestorePayments(
  callback: (payments: UniversalPayment[]) => void,
  onError?: (err: any) => void
) {
  try {
    const q = query(collection(db, PAYMENTS_COLLECTION), orderBy('timestamp', 'desc'), limit(500));
    return onSnapshot(
      q,
      (snapshot) => {
        const paymentsList: UniversalPayment[] = [];
        snapshot.forEach((docSnap) => {
          paymentsList.push(docSnap.data() as UniversalPayment);
        });
        paymentsList.sort((a, b) => getPaymentSortTime(b) - getPaymentSortTime(a));
        callback(paymentsList);
      },
      (error) => {
        console.error('Firestore payments subscription error:', error);
        onError?.(error);
      }
    );
  } catch (err) {
    console.error('Error attaching Firestore payments listener:', err);
    onError?.(err);
    return () => {};
  }
}

export async function savePaymentToFirestore(payment: UniversalPayment): Promise<void> {
  const docId = String(payment.id || payment.transactionId || '').trim().slice(0, 120);
  if (!docId) return;
  try {
    const paymentRef = doc(db, PAYMENTS_COLLECTION, docId);
    const payload = {
      id: docId,
      provider: String(payment.provider || 'Unknown').slice(0, 40),
      paymentType: String(payment.paymentType || 'unknown').slice(0, 40),
      amount: Number(payment.amount) || 0,
      phoneNumber: String(payment.phoneNumber || '').slice(0, 40),
      last3Digits: String(payment.last3Digits || '').slice(0, 10),
      transactionId: String(payment.transactionId || docId).slice(0, 120),
      reference: payment.reference ? String(payment.reference).slice(0, 200) : null,
      date: String(payment.date || '').slice(0, 40),
      time: String(payment.time || '').slice(0, 40),
      rawSms: String(payment.rawSms || '').slice(0, 2000),
      receivedAt: String(payment.receivedAt || new Date().toISOString()).slice(0, 60),
      timestamp: getPaymentSortTime(payment) || Date.now(),
      status: 'received' as const,
      fee: typeof payment.fee === 'number' && Number.isFinite(payment.fee) ? payment.fee : null,
      balance:
        typeof payment.balance === 'number' && Number.isFinite(payment.balance)
          ? payment.balance
          : null,
    };
    await setDoc(paymentRef, payload, { merge: true });
  } catch (err) {
    console.error('Failed to save payment to Firestore:', err);
    throw err;
  }
}

export async function deletePaymentFromFirestore(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, PAYMENTS_COLLECTION, id));
  } catch (err) {
    console.error('Failed to delete payment from Firestore:', err);
    throw err;
  }
}

export async function clearAllFirestorePayments(): Promise<void> {
  try {
    await deleteAllDocsInBatches(PAYMENTS_COLLECTION);
  } catch (err) {
    console.error('Failed to clear payments in Firestore:', err);
    throw err;
  }
}

export async function saveRawSmsToFirestore(rawLog: RawSmsLog): Promise<void> {
  try {
    const docId = String(rawLog.id || `UNK-${Date.now()}`).slice(0, 120);
    const docRef = doc(db, RAW_SMS_COLLECTION, docId);
    await setDoc(
      docRef,
      {
        id: docId,
        parseStatus: 'unknown',
        rawSms: String(rawLog.rawSms || '').slice(0, 2000),
        receivedAt: String(rawLog.receivedAt || new Date().toISOString()).slice(0, 60),
        detectedHint: String(rawLog.detectedHint || '').slice(0, 240),
        processed: true,
      },
      { merge: true }
    );
  } catch (err) {
    console.error('Failed to save raw SMS to Firestore:', err);
    throw err;
  }
}

/**
 * Subscribe to member accounts (Team Leaders & Trainers)
 */
export function subscribeToMemberAccounts(
  callback: (accounts: MemberAccount[]) => void,
  onError?: (err: any) => void
) {
  try {
    const q = query(collection(db, MEMBER_ACCOUNTS_COLLECTION), orderBy('timestamp', 'desc'), limit(300));
    return onSnapshot(
      q,
      (snapshot) => {
        const list: MemberAccount[] = [];
        snapshot.forEach((docSnap) => {
          list.push(docSnap.data() as MemberAccount);
        });
        list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        callback(list);
      },
      (error) => {
        console.error('Firestore member accounts subscription error:', error);
        onError?.(error);
      }
    );
  } catch (err) {
    console.error('Error attaching member accounts listener:', err);
    onError?.(err);
    return () => {};
  }
}

export async function saveMemberAccountToFirestore(account: MemberAccount): Promise<void> {
  try {
    const docRef = doc(db, MEMBER_ACCOUNTS_COLLECTION, account.id);
    await setDoc(
      docRef,
      {
        id: account.id.slice(0, 100),
        name: account.name.trim().slice(0, 100),
        phoneNumber: account.phoneNumber.trim().slice(0, 40),
        role: account.role,
        passwordHash: account.passwordHash.slice(0, 128),
        passwordSalt: account.passwordSalt.slice(0, 64),
        createdAt: account.createdAt.slice(0, 60),
        timestamp: account.timestamp,
      },
      { merge: true }
    );
  } catch (err) {
    console.error('Failed to save member account to Firestore:', err);
    throw err;
  }
}

export async function deleteMemberAccountFromFirestore(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, MEMBER_ACCOUNTS_COLLECTION, id));
  } catch (err) {
    console.error('Failed to delete member account from Firestore:', err);
    throw err;
  }
}

/**
 * Subscribe to global app settings (number submission toggle & active leader/trainer for picking)
 */
export function subscribeToAppSettings(
  callback: (settings: AppSettings) => void,
  onError?: (err: any) => void
) {
  try {
    const docRef = doc(db, APP_SETTINGS_COLLECTION, APP_SETTINGS_DOC_ID);
    return onSnapshot(
      docRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          callback({
            numberSubmissionEnabled:
              typeof data.numberSubmissionEnabled === 'boolean'
                ? data.numberSubmissionEnabled
                : true,
            activeTeamLeader: typeof data.activeTeamLeader === 'string' ? data.activeTeamLeader : '',
            activeTeamLeaderId:
              typeof data.activeTeamLeaderId === 'string' ? data.activeTeamLeaderId : '',
            activeTrainer: typeof data.activeTrainer === 'string' ? data.activeTrainer : '',
            activeTrainerId:
              typeof data.activeTrainerId === 'string' ? data.activeTrainerId : '',
            updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
          });
        }
      },
      (error) => {
        console.error('Firestore app settings subscription error:', error);
        onError?.(error);
      }
    );
  } catch (err) {
    console.error('Error attaching app settings listener:', err);
    onError?.(err);
    return () => {};
  }
}

export async function saveAppSettingsToFirestore(settings: AppSettings): Promise<void> {
  try {
    const docRef = doc(db, APP_SETTINGS_COLLECTION, APP_SETTINGS_DOC_ID);
    await setDoc(
      docRef,
      {
        numberSubmissionEnabled: Boolean(settings.numberSubmissionEnabled),
        activeTeamLeader: String(settings.activeTeamLeader || '').slice(0, 100),
        activeTeamLeaderId: String(settings.activeTeamLeaderId || '').slice(0, 100),
        activeTrainer: String(settings.activeTrainer || '').slice(0, 100),
        activeTrainerId: String(settings.activeTrainerId || '').slice(0, 100),
        updatedAt: String(settings.updatedAt || new Date().toISOString()).slice(0, 60),
      },
      { merge: true }
    );
  } catch (err) {
    console.error('Failed to save app settings to Firestore:', err);
    throw err;
  }
}

/**
 * Subscribe to legacy saved team leaders
 */
export function subscribeToTeamLeaders(
  callback: (leaders: TeamLeader[]) => void,
  onError?: (err: any) => void
) {
  try {
    const q = query(collection(db, TEAM_LEADERS_COLLECTION), orderBy('timestamp', 'desc'), limit(200));
    return onSnapshot(
      q,
      (snapshot) => {
        const list: TeamLeader[] = [];
        snapshot.forEach((docSnap) => {
          list.push(docSnap.data() as TeamLeader);
        });
        list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        callback(list);
      },
      (error) => {
        console.error('Firestore team leaders subscription error:', error);
        onError?.(error);
      }
    );
  } catch (err) {
    console.error('Error attaching team leaders listener:', err);
    onError?.(err);
    return () => {};
  }
}

export async function saveTeamLeaderToFirestore(leader: TeamLeader): Promise<void> {
  try {
    const docRef = doc(db, TEAM_LEADERS_COLLECTION, leader.id);
    await setDoc(
      docRef,
      {
        id: leader.id.slice(0, 100),
        name: leader.name.trim().slice(0, 100),
        createdAt: leader.createdAt.slice(0, 60),
        timestamp: leader.timestamp,
      },
      { merge: true }
    );
  } catch (err) {
    console.error('Failed to save team leader to Firestore:', err);
    throw err;
  }
}

export async function deleteTeamLeaderFromFirestore(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, TEAM_LEADERS_COLLECTION, id));
  } catch (err) {
    console.error('Failed to delete team leader from Firestore:', err);
    throw err;
  }
}

/**
 * Subscribe to submitted / picking numbers
 */
export function subscribeToSubmittedNumbers(
  callback: (records: SubmittedNumberRecord[]) => void,
  onError?: (err: any) => void
) {
  try {
    const q = query(collection(db, SUBMITTED_NUMBERS_COLLECTION), orderBy('timestamp', 'desc'), limit(500));
    return onSnapshot(
      q,
      (snapshot) => {
        const list: SubmittedNumberRecord[] = [];
        snapshot.forEach((docSnap) => {
          list.push(docSnap.data() as SubmittedNumberRecord);
        });
        list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        callback(list);
      },
      (error) => {
        console.error('Firestore submitted numbers subscription error:', error);
        onError?.(error);
      }
    );
  } catch (err) {
    console.error('Error attaching submitted numbers listener:', err);
    onError?.(err);
    return () => {};
  }
}

export async function saveSubmittedNumberToFirestore(record: SubmittedNumberRecord): Promise<void> {
  try {
    const docRef = doc(db, SUBMITTED_NUMBERS_COLLECTION, record.id);
    await setDoc(
      docRef,
      {
        id: record.id.slice(0, 120),
        submittedNumber: record.submittedNumber.trim().slice(0, 60),
        teamLeaderName: (record.teamLeaderName || '').trim().slice(0, 100),
        assignedLeaderId: (record.assignedLeaderId || '').slice(0, 100),
        assignedLeaderName: (record.assignedLeaderName || '').trim().slice(0, 100),
        assignedTrainerId: (record.assignedTrainerId || '').slice(0, 100),
        assignedTrainerName: (record.assignedTrainerName || '').trim().slice(0, 100),
        dateKey: record.dateKey.slice(0, 20),
        displayDate: record.displayDate.slice(0, 40),
        displayTime: record.displayTime.slice(0, 40),
        timestamp: record.timestamp,
        createdAt: record.createdAt.slice(0, 60),
        paymentId: (record.paymentId || '').slice(0, 120),
        transactionId: (record.transactionId || '').slice(0, 120),
        provider: String(record.provider || '').slice(0, 40),
        amount: Number(record.amount) || 0,
        senderPhone: (record.senderPhone || '').slice(0, 40),
        last3Digits: (record.last3Digits || '').slice(0, 10),
      },
      { merge: true }
    );
  } catch (err) {
    console.error('Failed to save submitted number to Firestore:', err);
    throw err;
  }
}

export async function deleteSubmittedNumberFromFirestore(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, SUBMITTED_NUMBERS_COLLECTION, id));
  } catch (err) {
    console.error('Failed to delete submitted number from Firestore:', err);
    throw err;
  }
}

export async function clearAllSubmittedNumbersFromFirestore(): Promise<void> {
  try {
    await deleteAllDocsInBatches(SUBMITTED_NUMBERS_COLLECTION);
  } catch (err) {
    console.error('Failed to clear submitted numbers in Firestore:', err);
    throw err;
  }
}
