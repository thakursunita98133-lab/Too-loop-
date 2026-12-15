import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rules = fs.readFileSync('firestore.rules', 'utf8');
const blueprint = JSON.parse(fs.readFileSync('firebase-blueprint.json', 'utf8'));

test('firestore.rules enforces default-deny catch-all and covers every blueprint collection', () => {
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  for (const path of Object.keys(blueprint.firestore)) {
    const collectionName = path.split('/')[1];
    assert.ok(
      rules.includes(`match /${collectionName}/`),
      `Missing match block for collection /${collectionName}/`
    );
  }
});

test('firestore.rules verifies admin email_verified and blocks self-upgrade / order tampering', () => {
  assert.ok(rules.includes("request.auth.token.email_verified == true"));
  assert.ok(rules.includes("request.auth.token.email == 'thakursunita98133@gmail.com'"));
  // User creation forces free tier defaults
  assert.ok(rules.includes("incoming().planId == 'free'"));
  assert.ok(rules.includes("incoming().freeExportsUsed == 0"));
  assert.ok(rules.includes("incoming().paidExportsRemaining == 0"));
  // Payment order creation forces pending status and user ownership
  assert.ok(rules.includes("incoming().status == 'pending'"));
  assert.ok(rules.includes("exists(/databases/$(database)/documents/users/$(request.auth.uid))"));
  // Payment order list enforces owner or admin (no blanket reads)
  assert.ok(
    rules.includes(
      'allow list: if isAdmin() || (isAuthenticatedCreator() && resource.data.uid == request.auth.uid);'
    )
  );
  assert.ok(!rules.includes("allow read: if isSignedIn();"));
  assert.ok(!rules.includes("allow list: if isSignedIn();"));
});

test('firestore.rules enforces strict payload boundaries and schema key allowlists', () => {
  assert.ok(rules.includes('isValidMonetizationConfig(incoming())'));
  assert.ok(rules.includes('isValidUserAccount(incoming(), userId)'));
  assert.ok(rules.includes('isValidPaymentOrder(incoming())'));
  assert.ok(rules.includes("data.utrReference.matches('^[a-zA-Z0-9_\\\\-]+$')"));
  assert.ok(rules.includes("data.bankAccountNumber.matches('^[0-9]{6,24}$')"));
  assert.ok(rules.includes("data.bankIfscCode.matches('^[A-Z]{4}0[A-Z0-9]{6}$')"));
  assert.ok(rules.includes("data.paymentMethod in ['upi', 'bank_transfer', 'payment_link']"));
  assert.ok(rules.includes('incoming().updatedAt == request.time'));
  assert.ok(rules.includes('incoming().createdAt == existing().createdAt'));
});
