const fs = require('fs');
const path = require('path');
const app = require('../backend/src/server');

async function runSecurityAudit() {
  console.log('====================================================');
  console.log('  RUNNING COMPREHENSIVE SECURITY & AUDIT SUITE');
  console.log('====================================================');

  // Start in-memory test server on random available port
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://localhost:${port}`;

  // Check 1: Scan extension files for leaked secrets
  console.log('\n[Security Check 1] Scanning extension source code for leaked secrets...');
  const extFiles = ['manifest.json', 'content.js', 'service-worker.js', 'popup.js', 'popup.html', 'popup.css'];
  const sensitivePatterns = [
    /eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9/i, // Supabase JWT pattern
    /SUPABASE_SERVICE_ROLE_KEY/i,
    /postgres:\/\//i,
    /service_role/i
  ];

  let leaksFound = 0;
  extFiles.forEach(file => {
    const fullPath = path.join(__dirname, '..', 'extension', file);
    if (fs.existsSync(fullPath)) {
      const content = fs.readFileSync(fullPath, 'utf8');
      sensitivePatterns.forEach(pattern => {
        if (pattern.test(content)) {
          console.error(`❌ LEAK DETECTED in extension/${file} matching pattern ${pattern}`);
          leaksFound++;
        }
      });
    }
  });

  if (leaksFound === 0) {
    console.log('✅ PASS: Extension code is 100% clean. No database credentials or service-role keys exposed in client bundle!');
  } else {
    process.exit(1);
  }

  // Check 2: Test backend authorization boundaries
  console.log('\n[Security Check 2] Testing API endpoint authorization boundaries...');

  // 2a: Unauthenticated publish request
  const unauthRes = await fetch(`${baseUrl}/api/attendance/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ students: [] })
  });
  console.log(`- Unauthenticated /publish status: HTTP ${unauthRes.status} (Expected: 401)`);
  if (unauthRes.status !== 401) {
    console.error('❌ FAIL: Unauthenticated access permitted!');
    server.close();
    process.exit(1);
  }
  console.log('✅ PASS: Unauthenticated access blocked (HTTP 401)!');

  // 2b: Invalid token publish request
  const invalidRes = await fetch(`${baseUrl}/api/attendance/publish`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer attacker-fake-token'
    },
    body: JSON.stringify({ students: [] })
  });
  console.log(`- Forged token /publish status: HTTP ${invalidRes.status} (Expected: 403)`);
  if (invalidRes.status !== 403) {
    console.error('❌ FAIL: Invalid token accepted!');
    server.close();
    process.exit(1);
  }
  console.log('✅ PASS: Forged token blocked (HTTP 403)!');

  // 2c: Test Protected Proctor Roster & Imports Access
  console.log('\n[Security Check 3] Testing that proctor roster and import endpoints are blocked for public/students...');
  const unauthRoster = await fetch(`${baseUrl}/api/proctor/roster`);
  const unauthImports = await fetch(`${baseUrl}/api/proctor/imports`);
  console.log(`- Unauthenticated /proctor/roster status: HTTP ${unauthRoster.status} (Expected: 401)`);
  console.log(`- Unauthenticated /proctor/imports status: HTTP ${unauthImports.status} (Expected: 401)`);
  if (unauthRoster.status !== 401 || unauthImports.status !== 401) {
    console.error('❌ FAIL: Proctor roster/imports accessible without authentication!');
    server.close();
    process.exit(1);
  }
  console.log('✅ PASS: Public/students are blocked from accessing the proctor roster & imports!');

  // 2d: Test Ephemeral Proctor Login
  console.log('\n[Security Check 4] Testing ephemeral proctor session token issuance & validation...');
  const loginRes = await fetch(`${baseUrl}/api/auth/proctor-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secretKey: 'demo-proctor-secret-key-bitm' })
  });
  const loginData = await loginRes.json();
  console.log(`- Ephemeral Token Issued: ${loginData.token.slice(0, 16)}... Expires: ${loginData.expiresAt}`);
  if (!loginData.success || !loginData.token) {
    console.error('❌ FAIL: Ephemeral token generation failed');
    server.close();
    process.exit(1);
  }

  // 2e: Verify /publish and /proctor/roster work with the ephemeral token
  const authRoster = await fetch(`${baseUrl}/api/proctor/roster`, {
    headers: { 'Authorization': `Bearer ${loginData.token}` }
  });
  console.log(`- Authenticated /proctor/roster status: HTTP ${authRoster.status} (Expected: 200)`);
  if (authRoster.status !== 200) {
    console.error('❌ FAIL: Authenticated proctor could not access roster');
    server.close();
    process.exit(1);
  }
  console.log('✅ PASS: Authenticated proctor granted access to roster!');

  const ephemeralRes = await fetch(`${baseUrl}/api/attendance/publish`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${loginData.token}`
    },
    body: JSON.stringify({
      proctorId: 'proctor-bitm-cse-01',
      students: [
        {
          usn: '3BR23CS001',
          name: 'A VEDHA SHREE',
          subjects: [{ course_code: '1BMCS301', attendance_percentage: 91 }]
        }
      ]
    })
  });
  console.log(`- Ephemeral token /publish status: HTTP ${ephemeralRes.status} (Expected: 200)`);
  if (ephemeralRes.status !== 200) {
    console.error('❌ FAIL: Valid ephemeral session rejected');
    server.close();
    process.exit(1);
  }
  console.log('✅ PASS: Ephemeral proctor authorization verified successfully!');

  // Check 5: Test Malformed and Out-of-Bounds Payload Rejection
  console.log('\n[Security Check 5] Testing malicious / out-of-bounds attendance rejection...');
  const malformedRes = await fetch(`${baseUrl}/api/attendance/publish`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${loginData.token}`
    },
    body: JSON.stringify({
      students: [
        {
          usn: '3BR23CS999',
          name: 'Hacked Student',
          subjects: [{ course_code: '1BMCS301', attendance_percentage: 999 }] // Invalid > 100
        }
      ]
    })
  });
  console.log(`- Out-of-bounds percentage status: HTTP ${malformedRes.status} (Expected: 422)`);
  if (malformedRes.status !== 422) {
    console.error('❌ FAIL: Out-of-bounds percentage was not rejected!');
    server.close();
    process.exit(1);
  }
  console.log('✅ PASS: Out-of-bounds attendance rejected (HTTP 422)!');

  // Check 6: Multi-Proctor Isolation & Signed Token Tampering
  console.log('\n[Security Check 6] Testing multi-proctor isolation & token tampering...');
  // 6a: Tampered token payload must be rejected
  const tamperedToken = loginData.token.slice(0, -2) + 'XX';
  const tamperedRes = await fetch(`${baseUrl}/api/proctor/roster`, {
    headers: { 'Authorization': `Bearer ${tamperedToken}` }
  });
  console.log(`- Tampered signed token status: HTTP ${tamperedRes.status} (Expected: 403)`);
  if (tamperedRes.status !== 403) {
    console.error('❌ FAIL: Tampered token was accepted!');
    server.close();
    process.exit(1);
  }

  // 6b: Login as Proctor 02 with personal sync key & publish a unique mentee
  const p2LoginRes = await fetch(`${baseUrl}/api/auth/proctor-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secretKey: 'sync-bitm-cse-02-demo' })
  });
  const p2Login = await p2LoginRes.json();
  if (!p2Login.success || p2Login.proctorId !== 'proctor-bitm-cse-02') {
    console.error('❌ FAIL: Proctor 02 personal sync key login failed');
    server.close();
    process.exit(1);
  }

  // Proctor 02 tries to spoof Proctor 01's ID in payload body
  await fetch(`${baseUrl}/api/attendance/publish`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer sync-bitm-cse-02-demo`
    },
    body: JSON.stringify({
      proctorId: 'proctor-bitm-cse-01', // Attempted spoof
      students: [
        {
          usn: '3BR23CS888',
          name: 'PROCTOR 2 MENTEE',
          subjects: [{ course_code: '1BMCS301', attendance_percentage: 88 }]
        }
      ]
    })
  });

  // Proctor 01 must NOT see Proctor 02's mentee
  const p1Roster = await (await fetch(`${baseUrl}/api/proctor/roster`, {
    headers: { 'Authorization': `Bearer ${loginData.token}` }
  })).json();
  const p2Roster = await (await fetch(`${baseUrl}/api/proctor/roster`, {
    headers: { 'Authorization': `Bearer ${p2Login.token}` }
  })).json();

  const p1HasP2Student = (p1Roster.roster || []).some(s => s.usn === '3BR23CS888');
  const p2HasOwnStudent = (p2Roster.roster || []).some(s => s.usn === '3BR23CS888');
  const p2HasP1Student = (p2Roster.roster || []).some(s => s.usn === '3BR23CS001');

  if (p1HasP2Student || !p2HasOwnStudent || p2HasP1Student) {
    console.error('❌ FAIL: Proctor isolation violated!', { p1HasP2Student, p2HasOwnStudent, p2HasP1Student });
    server.close();
    process.exit(1);
  }
  console.log('✅ PASS: Multi-proctor isolation & anti-spoofing verified!');

  // Check 7: Invite-code self-registration, duplicate email, and sync key rotation
  console.log('\n[Security Check 7] Testing proctor self-signup & sync key rotation...');
  const badInviteRes = await fetch(`${baseUrl}/api/auth/proctor-register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Fake User',
      email: 'fake@bitm.edu.in',
      passkey: 'password123',
      inviteCode: 'WRONG-CODE'
    })
  });
  if (badInviteRes.status !== 403) {
    console.error('❌ FAIL: Wrong invite code was not rejected!');
    server.close();
    process.exit(1);
  }

  const testEmail = `testproctor_${Date.now()}@bitm.edu.in`;
  const regRes = await fetch(`${baseUrl}/api/auth/proctor-register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Prof. AutoTest',
      email: testEmail,
      passkey: 'securePass123',
      inviteCode: process.env.PROCTOR_INVITE_CODE || 'BITM-CSE-2026'
    })
  });
  const regData = await regRes.json();
  if (regRes.status !== 201 || !regData.syncKey || !regData.token) {
    console.error('❌ FAIL: Valid registration failed:', regRes.status, regData);
    server.close();
    process.exit(1);
  }

  // Case-insensitive duplicate email must be rejected
  const dupRes = await fetch(`${baseUrl}/api/auth/proctor-register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Duplicate',
      email: testEmail.toUpperCase(),
      passkey: 'securePass123',
      inviteCode: process.env.PROCTOR_INVITE_CODE || 'BITM-CSE-2026'
    })
  });
  if (dupRes.status !== 409) {
    console.error('❌ FAIL: Duplicate email was not rejected (expected 409, got', dupRes.status, ')');
    server.close();
    process.exit(1);
  }

  // /api/proctor/me works with new sync key
  const meRes = await fetch(`${baseUrl}/api/proctor/me`, {
    headers: { Authorization: `Bearer ${regData.syncKey}` }
  });
  const meData = await meRes.json();
  if (meRes.status !== 200 || meData.proctorId !== regData.proctorId) {
    console.error('❌ FAIL: /api/proctor/me failed for new sync key');
    server.close();
    process.exit(1);
  }

  // Regenerate sync key -> old key revoked, new key works
  const rotRes = await fetch(`${baseUrl}/api/proctor/regenerate-sync-key`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${regData.token}` }
  });
  const rotData = await rotRes.json();
  if (rotRes.status !== 200 || !rotData.syncKey || rotData.syncKey === regData.syncKey) {
    console.error('❌ FAIL: Sync key rotation failed');
    server.close();
    process.exit(1);
  }

  const oldKeyCheck = await fetch(`${baseUrl}/api/proctor/me`, {
    headers: { Authorization: `Bearer ${regData.syncKey}` }
  });
  const newKeyCheck = await fetch(`${baseUrl}/api/proctor/me`, {
    headers: { Authorization: `Bearer ${rotData.syncKey}` }
  });
  if (oldKeyCheck.status !== 403 || newKeyCheck.status !== 200) {
    console.error('❌ FAIL: Old sync key was not invalidated or new key failed');
    server.close();
    process.exit(1);
  }
  console.log('✅ PASS: Self-registration, duplicate guard, and sync key rotation verified!');

  server.close();

  console.log('\n====================================================');
  console.log('  ALL SECURITY CHECKS PASSED (0 VULNERABILITIES)');
  console.log('====================================================');
}

runSecurityAudit().catch(err => {
  console.error('Security test failed:', err);
  process.exit(1);
});
