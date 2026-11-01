import { RawParsedData } from '../types';
import { extractPaymentAmount, extractFee, extractBalance } from './amountParser';
import { extractQrPhone } from './phoneParser';
import { extractTransactionId, extractReference } from './transactionParser';
import { extractDateTime } from './dateTimeParser';

/**
 * Parser specifically designed for TallyPay / Bangla QR Payment SMS formats:
 * Example:
 * "Tk 100.00 received from 018***8617 via TallyPay QR payment.
 * A/c balance: Tk 108.12
 * Txn ID: 992SIRNNJ
 * 01 Nov 2026 12:17 AM
 * Helpline 16726"
 */
export function parseQrPayment(rawSms: string): RawParsedData | null {
  const sms = rawSms.trim();

  // Amount (e.g. Tk 100.00 received)
  const amount = extractPaymentAmount(sms);
  if (amount === null || isNaN(amount)) {
    return null;
  }

  // Phone / Masked Number (e.g. 018***8617 -> last3Digits: "617")
  const phoneData = extractQrPhone(sms);
  if (!phoneData) {
    return null;
  }

  // Transaction ID (e.g. Txn ID: 992SIRNNJ)
  const transactionId = extractTransactionId(sms);
  if (!transactionId) {
    return null;
  }

  // Date & Time (e.g. 01 Nov 2026 12:17 AM)
  const dateTime = extractDateTime(sms);
  if (!dateTime) {
    return null;
  }

  const fee = extractFee(sms);
  const balance = extractBalance(sms);
  const reference = extractReference(sms);

  return {
    provider: 'QR Payment',
    type: 'qr_payment',
    amount,
    phoneNumber: phoneData.phoneNumber,
    last3Digits: phoneData.last3Digits,
    transactionId,
    reference,
    date: dateTime.date,
    time: dateTime.time,
    fee,
    balance,
  };
}
