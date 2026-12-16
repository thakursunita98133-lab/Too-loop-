import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUpiPaymentUri,
  computeEarningsSummary,
  DEFAULT_MONETIZATION_CONFIG,
  DEFAULT_PLANS,
  evaluateExportEligibility,
  hasConfiguredPayoutAccount,
  normalizeIndianPhoneNumber,
  sanitizeExternalPaymentUrl,
  validateBankAccountNumber,
  validateEmailInput,
  validateIfscCode,
  validateUpiId,
  validateUtrReference,
} from './monetization';
import type { PaymentOrder, UserAccount } from '../types/monetization';

test('DEFAULT_PLANS contains the exact 5 requested INR tiers (99, 199, 299, 350, 849)', () => {
  assert.deepEqual(
    DEFAULT_PLANS.map((p) => p.priceInr),
    [99, 199, 299, 350, 849]
  );
});

test('evaluateExportEligibility grants free videos up to freeVideoLimit then locks until subscribed', () => {
  const now = 1_750_000_000_000;
  const freeUser: UserAccount = {
    uid: 'u1',
    email: 'creator@example.com',
    phoneNumber: '',
    displayName: 'Creator',
    planId: 'free',
    freeExportsUsed: 0,
    paidExportsRemaining: 0,
    totalExports: 0,
    subscriptionExpiresAt: 0,
  };

  const first = evaluateExportEligibility(freeUser, DEFAULT_MONETIZATION_CONFIG, now);
  assert.equal(first.allowed, true);
  assert.equal(first.mode, 'free');
  assert.equal(first.remainingFree, 3);

  const afterThree = evaluateExportEligibility(
    { ...freeUser, freeExportsUsed: 3 },
    DEFAULT_MONETIZATION_CONFIG,
    now
  );
  assert.equal(afterThree.allowed, false);
  assert.equal(afterThree.mode, 'locked');
  assert.equal(afterThree.remainingFree, 0);
});

test('evaluateExportEligibility unlocks paid credit plans and unlimited plans and enforces expiry', () => {
  const now = 1_750_000_000_000;
  const paidCreditUser: UserAccount = {
    uid: 'u2',
    email: '',
    phoneNumber: '+919876543210',
    displayName: 'Starter',
    planId: 'plan_99',
    freeExportsUsed: 3,
    paidExportsRemaining: 15,
    totalExports: 3,
    subscriptionExpiresAt: now + 86_400_000 * 30,
  };

  const creditCheck = evaluateExportEligibility(paidCreditUser, DEFAULT_MONETIZATION_CONFIG, now);
  assert.equal(creditCheck.allowed, true);
  assert.equal(creditCheck.mode, 'paid');
  assert.equal(creditCheck.remainingPaid, 15);

  const unlimitedCheck = evaluateExportEligibility(
    { ...paidCreditUser, planId: 'plan_299', paidExportsRemaining: -1 },
    DEFAULT_MONETIZATION_CONFIG,
    now
  );
  assert.equal(unlimitedCheck.allowed, true);
  assert.equal(unlimitedCheck.mode, 'unlimited');

  const expiredCheck = evaluateExportEligibility(
    { ...paidCreditUser, planId: 'plan_849', paidExportsRemaining: -1, subscriptionExpiresAt: now - 1000 },
    DEFAULT_MONETIZATION_CONFIG,
    now
  );
  assert.equal(expiredCheck.allowed, false);
  assert.equal(expiredCheck.mode, 'locked');
  assert.equal(expiredCheck.isExpiredPaid, true);
});

test('computeEarningsSummary aggregates confirmed and pending INR revenue accurately', () => {
  const now = 1_750_000_000_000;
  const orders: PaymentOrder[] = [
    {
      id: 'o1',
      uid: 'u1',
      userEmail: 'a@test.com',
      userPhone: '',
      userName: 'A',
      planId: 'plan_299',
      planName: 'Pro Studio',
      amountInr: 299,
      utrReference: 'UTR123456',
      paymentMethod: 'upi',
      status: 'approved',
      adminNote: '',
      createdAtMs: now - 1000,
      updatedAtMs: now,
    },
    {
      id: 'o2',
      uid: 'u2',
      userEmail: '',
      userPhone: '+919876543210',
      userName: 'B',
      planId: 'plan_849',
      planName: 'Annual Empire',
      amountInr: 849,
      utrReference: 'UTR789012',
      paymentMethod: 'bank_transfer',
      status: 'pending',
      adminNote: '',
      createdAtMs: now - 500,
      updatedAtMs: now,
    },
    {
      id: 'o3',
      uid: 'u3',
      userEmail: 'c@test.com',
      userPhone: '',
      userName: 'C',
      planId: 'plan_99',
      planName: 'Starter Pack',
      amountInr: 99,
      utrReference: 'UTR000111',
      paymentMethod: 'upi',
      status: 'rejected',
      adminNote: 'Invalid UTR',
      createdAtMs: now - 200,
      updatedAtMs: now,
    },
  ];
  const users: UserAccount[] = [
    {
      uid: 'u1',
      email: 'a@test.com',
      phoneNumber: '',
      displayName: 'A',
      planId: 'plan_299',
      freeExportsUsed: 3,
      paidExportsRemaining: -1,
      totalExports: 9,
      subscriptionExpiresAt: now + 86_400_000,
    },
  ];

  const summary = computeEarningsSummary(orders, users, now);
  assert.equal(summary.confirmedRevenueInr, 299);
  assert.equal(summary.pendingRevenueInr, 849);
  assert.equal(summary.approvedOrders, 1);
  assert.equal(summary.pendingOrders, 1);
  assert.equal(summary.activeSubscribers, 1);
  assert.equal(summary.totalVideosExported, 9);
  assert.equal(summary.revenueByPlan.plan_299, 299);
});

test('UTR, UPI, Bank, IFSC, Phone, Email, and payment link validators reject unsafe inputs', () => {
  assert.equal(validateUtrReference('412398765432').valid, true);
  assert.equal(validateUtrReference('ab').valid, false);
  assert.equal(validateUtrReference('bad utr with spaces!').valid, false);

  assert.equal(validateUpiId('studio@okaxis'), true);
  assert.equal(validateUpiId('not-a-upi'), false);

  assert.equal(validateBankAccountNumber('123456789012'), true);
  assert.equal(validateBankAccountNumber('123'), false);
  assert.equal(validateBankAccountNumber('1234-ABCD'), false);

  assert.equal(validateIfscCode('SBIN0001234'), true);
  assert.equal(validateIfscCode('hdfc0000123'), true);
  assert.equal(validateIfscCode('INVALID123'), false);

  assert.equal(validateEmailInput('creator@gmail.com'), true);
  assert.equal(validateEmailInput('bad-email'), false);

  assert.deepEqual(normalizeIndianPhoneNumber('9876543210'), {
    valid: true,
    e164: '+919876543210',
  });
  assert.deepEqual(normalizeIndianPhoneNumber('+91 98765-43210'), {
    valid: true,
    e164: '+919876543210',
  });
  assert.equal(normalizeIndianPhoneNumber('12345').valid, false);

  const uri = buildUpiPaymentUri('studio@okaxis', 'ToonCraft', 350, 'Super Creator');
  assert.ok(uri?.startsWith('upi://pay?'));
  assert.ok(uri?.includes('am=350'));

  assert.equal(sanitizeExternalPaymentUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalPaymentUrl('http://insecure.example.com'), null);
  assert.equal(
    sanitizeExternalPaymentUrl('https://rzp.io/l/tooncraft'),
    'https://rzp.io/l/tooncraft'
  );

  assert.equal(hasConfiguredPayoutAccount(DEFAULT_MONETIZATION_CONFIG), false);
  assert.equal(
    hasConfiguredPayoutAccount({ ...DEFAULT_MONETIZATION_CONFIG, upiId: 'sunita@okaxis' }),
    true
  );
  assert.equal(
    hasConfiguredPayoutAccount({
      ...DEFAULT_MONETIZATION_CONFIG,
      bankAccountHolder: 'Sunita Thakur',
      bankAccountNumber: '123456789012',
      bankIfscCode: 'SBIN0001234',
    }),
    true
  );
});
