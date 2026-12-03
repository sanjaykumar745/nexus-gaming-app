import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildApprovalEmail,
  isApprovalEmailClaimable,
} from '../src/server/squadApproval';

test('approval email congratulates the squad and states its status', () => {
  const email = buildApprovalEmail('Nexus Raiders');

  assert.match(email.subject, /Congratulations/);
  assert.match(email.text, /Nexus Raiders/);
  assert.match(email.text, /Approved/);
  assert.match(email.html, /Congratulations/);
});

test('approval email safely escapes squad names in HTML', () => {
  const email = buildApprovalEmail('<Raiders & Friends>');

  assert.match(email.html, /&lt;Raiders &amp; Friends&gt;/);
  assert.doesNotMatch(email.html, /<Raiders/);
});

test('only an unclaimed pending registration can trigger an approval email', () => {
  assert.equal(isApprovalEmailClaimable({ status: 'pending' }), true);
  assert.equal(
    isApprovalEmailClaimable({
      status: 'pending',
      approvalEmailStatus: 'failed',
    }),
    false
  );
  assert.equal(isApprovalEmailClaimable({ status: 'approved' }), false);
});
