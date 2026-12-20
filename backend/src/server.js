require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const crypto = require('crypto');
const repo = require('./db/repository');

const app = express();
const PORT = process.env.PORT || 10000;
const PROCTOR_SECRET_KEY = process.env.PROCTOR_SECRET_KEY || 'demo-proctor-secret-key-bitm';
const SESSION_SECRET = process.env.SESSION_SECRET || PROCTOR_SECRET_KEY;

function verifyInviteCode(provided) {
  const configured = process.env.PROCTOR_INVITE_CODE || (process.env.VERCEL ? '' : 'BITM-CSE-2026');
  if (!configured) {
    return { configured: false, valid: false };
  }
  const a = Buffer.from(String(provided || '').trim());
  const b = Buffer.from(configured.trim());
  if (a.length !== b.length) return { configured: true, valid: false };
  return { configured: true, valid: crypto.timingSafeEqual(a, b) };
}

function signProctorToken(proctor) {
  const expiresAt = Date.now() + 8 * 3600 * 1000;
  const payloadObj = {
    proctorId: proctor.id,
    name: proctor.name,
    role: proctor.role || 'PROCTOR',
    exp: expiresAt
  };
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
  return {
    token: `proc_${payloadB64}.${sig}`,
    expiresAt: new Date(expiresAt).toISOString()
  };
}

function verifyProctorToken(rawToken) {
  if (!rawToken || !rawToken.startsWith('proc_')) return null;
  const body = rawToken.slice(5);
  const dotIdx = body.lastIndexOf('.');
  if (dotIdx <= 0) return null;

  const payloadB64 = body.slice(0, dotIdx);
  const providedSig = body.slice(dotIdx + 1);
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!parsed.proctorId || !parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch (e) {
    return null;
  }
}

// Process crash guards
process.on('uncaughtExceptionMonitor', (err) => {
  console.error('[Process Safety] Uncaught Exception:', err);
});
process.on('unhandledRejection', (reason, promise) => {
  console.error('[Process Safety] Unhandled Rejection at:', promise, 'reason:', reason);
});

// Middlewares
app.use((req, res, next) => {
  console.log(`[HTTP] ${req.method} ${req.path}`);
  next();
});
app.use(cors({
  origin: '*', // Allow extension popups, localhost frontend, etc.
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json({ limit: '10mb' }));

// Serve static test fixture for easy local testing
app.use('/test-fixtures', express.static(path.join(__dirname, '..', '..', 'test-fixtures')));
app.get('/fixture', (req, res) => {
  res.sendFile(path.join(__dirname, '..', '..', 'test-fixtures', 'contineo-sims-fixture.html'));
});

// Self-Hosted Extension Auto-Update Manifest (Option B)
app.get('/updates.xml', (req, res) => {
  let version = '1.5.1';
  try {
    const manifestPath = path.join(__dirname, '..', '..', 'extension', 'manifest.json');
    const manifest = JSON.parse(require('fs').readFileSync(manifestPath, 'utf8'));
    if (manifest.version) version = manifest.version;
  } catch (e) {}
  const protocol = req.headers['x-forwarded-proto'] || req.protocol;
  const host = req.get('host');
  const baseUrl = `${protocol}://${host}`;

  res.set('Content-Type', 'application/xml');
  res.send(`<?xml version='1.0' encoding='UTF-8'?>
<gupdate xmlns='http://www.google.com/update2/response' protocol='2.0'>
  <app appid='contineo-attendance-collector'>
    <updatecheck codebase='${baseUrl}/download/contineo-attendance-collector.zip' version='${version}' />
  </app>
</gupdate>`);
});

// Download endpoint for the packaged extension update
app.get('/download/contineo-attendance-collector.zip', (req, res) => {
  const zipPath = path.join(__dirname, '..', '..', 'contineo-attendance-collector.zip');
  if (require('fs').existsSync(zipPath)) {
    res.download(zipPath, 'contineo-attendance-collector.zip');
  } else {
    res.status(404).json({ error: 'Package not found' });
  }
});

// Optionally serve production frontend build if dist exists
const frontendDist = path.join(__dirname, '..', '..', 'frontend', 'dist');
if (require('fs').existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
}

// -----------------------------------------------------------------------------
// PROCTOR LOGIN & SIGNED EPHEMERAL SESSION ISSUANCE
// -----------------------------------------------------------------------------
app.post('/api/auth/proctor-login', async (req, res) => {
  try {
    const { secretKey, proctorId = '' } = req.body || {};
    if (!secretKey) {
      return res.status(400).json({ error: 'Missing proctor key' });
    }

    const proctor = await repo.authenticateProctor(proctorId, secretKey);
    if (!proctor) {
      return res.status(401).json({ error: 'Invalid proctor credentials' });
    }

    const { token, expiresAt } = signProctorToken(proctor);

    res.json({
      success: true,
      token,
      proctorId: proctor.id,
      name: proctor.name,
      email: proctor.email,
      department: proctor.department,
      role: proctor.role,
      expiresAt
    });
  } catch (err) {
    console.error('[API Error /proctor-login]:', err);
    res.status(500).json({ error: 'Login failed', message: err.message });
  }
});

app.post('/api/auth/proctor-register', async (req, res) => {
  try {
    const { name, email, passkey, inviteCode, department } = req.body || {};
    if (!name || !email || !passkey || !inviteCode) {
      return res.status(400).json({ error: 'Name, email, password, and invite code are required.' });
    }
    if (String(passkey).trim().length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const inviteCheck = verifyInviteCode(inviteCode);
    if (!inviteCheck.configured) {
      return res.status(503).json({
        error: 'Proctor registration is not configured. Set PROCTOR_INVITE_CODE in Vercel environment variables.'
      });
    }
    if (!inviteCheck.valid) {
      return res.status(403).json({ error: 'Invalid department invite code.' });
    }

    const { proctor, syncKey } = await repo.createProctor({
      name,
      email,
      department: department || 'Computer Science & Engineering',
      passkey
    });

    const { token, expiresAt } = signProctorToken(proctor);

    res.status(201).json({
      success: true,
      token,
      proctorId: proctor.id,
      name: proctor.name,
      email: proctor.email,
      department: proctor.department,
      role: proctor.role,
      syncKey,
      expiresAt
    });
  } catch (err) {
    if (err.code === 'DUPLICATE_EMAIL') {
      return res.status(409).json({ error: err.message });
    }
    if (err.code === 'INVALID_INPUT') {
      return res.status(400).json({ error: err.message });
    }
    console.error('[API Error /proctor-register]:', err);
    res.status(500).json({ error: 'Registration failed', message: err.message });
  }
});

// Middleware for Proctor Authentication (signed session token OR unique personal sync key)
async function requireProctorAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return res.status(401).json({ error: 'Unauthorized: Missing Authorization header' });
  }

  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Empty Authorization token' });
  }

  if (token.startsWith('proc_')) {
    const verified = verifyProctorToken(token);
    if (!verified) {
      return res.status(403).json({ error: 'Forbidden: Invalid or expired proctor session' });
    }
    req.proctorId = verified.proctorId;
    req.proctorName = verified.name;
    req.proctorRole = verified.role || 'PROCTOR';
    return next();
  }

  // Personal extension sync key authentication
  try {
    const proctor = await repo.authenticateBySyncKey(token);
    if (proctor) {
      req.proctorId = proctor.id;
      req.proctorName = proctor.name;
      req.proctorRole = proctor.role || 'PROCTOR';
      return next();
    }
  } catch (err) {
    console.error('[Auth Error]:', err);
    return res.status(500).json({ error: 'Authentication verification failed' });
  }

  return res.status(403).json({ error: 'Forbidden: Invalid proctor security key' });
}

// -----------------------------------------------------------------------------
// Ultra-Lightweight Keep-Alive Ping (0 overhead, 2-byte response for cron-job)
// -----------------------------------------------------------------------------
app.get(['/ping', '/api/ping'], (req, res) => {
  res.status(200).type('text/plain').send('OK');
});

// -----------------------------------------------------------------------------
// Health Check
// -----------------------------------------------------------------------------
app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'Contineo Attendance API',
    databaseMode: repo.useSupabase ? 'supabase-postgresql' : 'local-json-store',
    timestamp: new Date().toISOString()
  });
});

// -----------------------------------------------------------------------------
// ONE-CLICK ATTENDANCE PUBLISH (Invoked by Chrome Extension)
// -----------------------------------------------------------------------------
app.post('/api/attendance/publish', requireProctorAuth, async (req, res) => {
  try {
    const proctorId = req.proctorId;
    const { semester = 'SEM03', academicPeriod = '2026-27 ODD', students } = req.body;

    if (!students || !Array.isArray(students) || students.length === 0) {
      return res.status(400).json({
        error: 'Invalid Payload',
        message: 'No student attendance records provided in request payload.'
      });
    }

    // Server-side strict data validation
    const validatedStudents = [];
    const validationErrors = [];

    students.forEach((st, idx) => {
      if (!st.usn || typeof st.usn !== 'string') {
        validationErrors.push({ index: idx, error: 'Student missing USN' });
        return;
      }

      const cleanUSN = st.usn.trim().toUpperCase();
      if (!st.subjects || !Array.isArray(st.subjects) || st.subjects.length === 0) {
        validationErrors.push({ usn: cleanUSN, error: 'No subjects listed for student' });
        return;
      }

      // Validate each subject
      const validSubjects = [];
      for (const sub of st.subjects) {
        if (!sub.course_code) continue;
        const pct = parseFloat(sub.attendance_percentage);
        if (isNaN(pct) || pct < 0 || pct > 100) {
          validationErrors.push({ usn: cleanUSN, error: `Invalid percentage (${sub.attendance_percentage}) for course ${sub.course_code}` });
          continue;
        }
        validSubjects.push({
          course_code: sub.course_code.trim().toUpperCase(),
          cie: sub.cie || 'N/A',
          attendance_percentage: Math.round(pct * 10) / 10
        });
      }

      if (validSubjects.length > 0) {
        validatedStudents.push({
          usn: cleanUSN,
          name: st.name?.trim() || `Student ${cleanUSN}`,
          semester: st.semester || semester,
          subjects: validSubjects
        });
      }
    });

    if (validatedStudents.length === 0) {
      return res.status(422).json({
        error: 'Validation Failed',
        message: 'All student records failed validation criteria.',
        errors: validationErrors
      });
    }

    // Save batch to database / repository
    const result = await repo.saveAttendanceBatch({
      proctorId,
      semester,
      academicPeriod,
      students: validatedStudents
    });

    return res.json({
      success: true,
      message: `Successfully processed ${result.successfulRecords} student attendance records.`,
      ...result,
      validationWarnings: validationErrors
    });

  } catch (err) {
    console.error('[API Error /publish]:', err);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: err.message
    });
  }
});

// -----------------------------------------------------------------------------
// STUDENT ATTENDANCE LOOKUP
// -----------------------------------------------------------------------------
app.get('/api/attendance/student/:usn', async (req, res) => {
  try {
    const { usn } = req.params;
    if (!usn) {
      return res.status(400).json({ error: 'USN parameter is required' });
    }

    const data = await repo.getStudentAttendance(usn);
    if (!data) {
      return res.status(404).json({
        error: 'Not Found',
        message: `No attendance records found for USN: ${usn.toUpperCase()}`
      });
    }

    res.json(data);
  } catch (err) {
    console.error('[API Error /student]:', err);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

// -----------------------------------------------------------------------------
// STUDENT LOGIN AUTHENTICATION (USN + verification)
// -----------------------------------------------------------------------------
app.post('/api/auth/student-login', async (req, res) => {
  try {
    const { usn } = req.body;
    if (!usn) {
      return res.status(400).json({ error: 'USN is required for login' });
    }

    const cleanUSN = usn.trim().toUpperCase();
    const data = await repo.getStudentAttendance(cleanUSN);

    if (!data) {
      return res.status(404).json({
        error: 'Student Not Found',
        message: `No active records found for USN ${cleanUSN}. Please ask your proctor to sync attendance.`
      });
    }

    // Generate authenticated session token
    const studentToken = `stu_${Buffer.from(cleanUSN + ':' + Date.now()).toString('base64')}`;

    res.json({
      success: true,
      token: studentToken,
      student: data.student,
      overallPercentage: data.overall_percentage,
      overallStatus: data.overall_status
    });
  } catch (err) {
    res.status(500).json({ error: 'Login Error', message: err.message });
  }
});

// -----------------------------------------------------------------------------
// PROCTOR / ADMIN ENDPOINTS (Protected & Strictly Scoped to req.proctorId)
// -----------------------------------------------------------------------------
app.get('/api/proctor/me', requireProctorAuth, (req, res) => {
  res.json({
    proctorId: req.proctorId,
    name: req.proctorName || req.proctorId,
    role: req.proctorRole || 'PROCTOR'
  });
});

app.post('/api/proctor/regenerate-sync-key', requireProctorAuth, async (req, res) => {
  try {
    const result = await repo.regenerateSyncKey(req.proctorId);
    res.json({
      success: true,
      proctorId: result.proctorId,
      name: result.name,
      syncKey: result.syncKey
    });
  } catch (err) {
    console.error('[API Error /regenerate-sync-key]:', err);
    res.status(500).json({ error: err.message || 'Could not regenerate sync key' });
  }
});

app.get('/api/proctor/roster', requireProctorAuth, async (req, res) => {
  try {
    const roster = await repo.getProctorRoster(req.proctorId);
    res.json({
      proctorId: req.proctorId,
      proctorName: req.proctorName || req.proctorId,
      count: roster.length,
      roster
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load roster', message: err.message });
  }
});

app.get('/api/proctor/imports', requireProctorAuth, async (req, res) => {
  try {
    const imports = await repo.getImportsHistory(req.proctorId);
    res.json({ count: imports.length, imports });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load imports', message: err.message });
  }
});

// Fallback for SPA routing if dist exists
if (require('fs').existsSync(frontendDist)) {
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/fixture') || req.path.startsWith('/test-fixtures')) {
      return next();
    }
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

// Start Server if executed directly
if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`====================================================`);
    console.log(`  Contineo Attendance API Server running on port ${PORT}`);
    console.log(`  Health Check: http://localhost:${PORT}/api/health`);
    console.log(`  Test Fixture: http://localhost:${PORT}/fixture`);
    console.log(`====================================================`);
  });
}

module.exports = app;
