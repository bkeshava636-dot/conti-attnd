const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

function hashPasskey(passkey) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(passkey), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasskey(passkey, storedHash) {
  if (!passkey || !storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const derived = crypto.scryptSync(String(passkey), salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function hashSyncKey(syncKey) {
  return crypto.createHash('sha256').update(String(syncKey)).digest('hex');
}

function getDefaultLocalProctors() {
  const primaryKey = process.env.PROCTOR_SECRET_KEY || 'demo-proctor-secret-key-bitm';
  return {
    'proctor-bitm-cse-01': {
      id: 'proctor-bitm-cse-01',
      name: 'CSE Proctor 01',
      email: 'proctor01@bitm.edu.in',
      department: 'Computer Science & Engineering',
      role: 'PROCTOR',
      passkey_hash: hashPasskey(primaryKey),
      sync_key_hash: hashSyncKey(primaryKey),
      active: true
    },
    'proctor-bitm-cse-02': {
      id: 'proctor-bitm-cse-02',
      name: 'CSE Proctor 02',
      email: 'proctor02@bitm.edu.in',
      department: 'Computer Science & Engineering',
      role: 'PROCTOR',
      passkey_hash: hashPasskey('demo-proctor-secret-key-bitm-02'),
      sync_key_hash: hashSyncKey('sync-bitm-cse-02-demo'),
      active: true
    }
  };
}

// Known subjects mapping for 3rd Sem BITM CSE
const KNOWN_SUBJECTS = {
  '1BMCS301': 'Graph Theory and Discrete Mathematical Structures',
  '1BCS302': 'Operating System',
  '1BCS303': 'Object Oriented Programming with Java',
  '1BCS304': 'Digital System Design & Computer Organization',
  '1BCS305': 'Data Structures and Applications',
  '1BCS306L': 'Object Oriented Programming Lab',
  '1BCS307L': 'Digital Lab',
  '1BCS308L': 'Data Structures Lab',
  '1BCSCP310': 'Community Project',
  '1BPSW309': 'Professional Skills for Workplace'
};

class DataRepository {
  constructor() {
    this.supabaseUrl = process.env.SUPABASE_URL;
    this.supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
    this.useSupabase = Boolean(this.supabaseUrl && this.supabaseKey && !this.supabaseUrl.includes('your-supabase'));

    if (this.useSupabase) {
      console.log('[Database] Connecting to Supabase PostgreSQL at:', this.supabaseUrl);
      this.supabase = createClient(this.supabaseUrl, this.supabaseKey);
    } else {
      if (process.env.VERCEL) {
        throw new Error(
          '[Vercel Runtime Configuration Error] SUPABASE_URL and SUPABASE_ANON_KEY (or SUPABASE_SERVICE_ROLE_KEY) are required on Vercel. Local file store cannot be written in read-only serverless functions.'
        );
      }
      console.log('[Database] Supabase credentials not set or local fallback active. Using local JSON store.');
      this.initLocalStore();
    }
  }

  initLocalStore() {
    this.storePath = path.join(__dirname, '..', '..', 'data', 'attendance_store.json');
    const dataDir = path.dirname(this.storePath);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    if (!fs.existsSync(this.storePath)) {
      const initialData = {
        proctors: getDefaultLocalProctors(),
        students: {},
        subjects: { ...KNOWN_SUBJECTS },
        attendance: {}, // key: `${student_id}_${subject_code}`
        imports: []
      };
      fs.writeFileSync(this.storePath, JSON.stringify(initialData, null, 2));
    }
  }

  getLocalData() {
    try {
      const raw = fs.readFileSync(this.storePath, 'utf-8');
      const data = JSON.parse(raw);
      if (!data.proctors || Object.keys(data.proctors).length === 0) {
        data.proctors = getDefaultLocalProctors();
        this.saveLocalData(data);
      }
      return data;
    } catch (e) {
      return { proctors: getDefaultLocalProctors(), students: {}, subjects: { ...KNOWN_SUBJECTS }, attendance: {}, imports: [] };
    }
  }

  saveLocalData(data) {
    fs.writeFileSync(this.storePath, JSON.stringify(data, null, 2));
  }

  /**
   * Save an extracted attendance batch (Called by the one-click publisher)
   */
  async saveAttendanceBatch(importData) {
    const { proctorId, semester, academicPeriod = '2026-27 ODD', students } = importData;
    const timestamp = new Date().toISOString();

    let successfulRecords = 0;
    let failedRecords = 0;
    let duplicatesHandled = 0;
    const errors = [];

    if (this.useSupabase) {
      try {
        // 1. Deduplicate and bulk upsert ALL students in 1 round-trip
        const studentMap = new Map();
        for (const st of students) {
          const usn = st.usn.toUpperCase();
          studentMap.set(usn, {
            usn,
            name: st.name,
            semester: st.semester || semester || 'SEM03',
            proctor_id: proctorId,
            updated_at: timestamp
          });
        }
        const uniqueStudentsPayload = Array.from(studentMap.values());

        const { data: upsertedStudents, error: stErr } = await this.supabase
          .from('students')
          .upsert(uniqueStudentsPayload, { onConflict: 'usn' })
          .select('id, usn');

        if (stErr || !upsertedStudents) {
          throw new Error(`Bulk student upsert failed: ${stErr?.message}`);
        }

        const studentIdByUsn = new Map();
        for (const row of upsertedStudents) {
          studentIdByUsn.set(row.usn.toUpperCase(), row.id);
        }

        // 2. Deduplicate and bulk upsert ALL unique subjects in 1 round-trip
        const subjectMap = new Map();
        for (const st of students) {
          for (const sub of st.subjects || []) {
            const courseCode = sub.course_code.toUpperCase();
            if (!subjectMap.has(courseCode)) {
              subjectMap.set(courseCode, {
                course_code: courseCode,
                subject_name: KNOWN_SUBJECTS[courseCode] || `Course ${courseCode}`,
                semester: st.semester || semester || 'SEM03'
              });
            }
          }
        }
        const uniqueSubjectsPayload = Array.from(subjectMap.values());

        const subjectIdByCode = new Map();
        if (uniqueSubjectsPayload.length > 0) {
          const { data: upsertedSubjects, error: subjErr } = await this.supabase
            .from('subjects')
            .upsert(uniqueSubjectsPayload, { onConflict: 'course_code' })
            .select('id, course_code');

          if (subjErr || !upsertedSubjects) {
            throw new Error(`Bulk subject upsert failed: ${subjErr?.message}`);
          }
          for (const row of upsertedSubjects) {
            subjectIdByCode.set(row.course_code.toUpperCase(), row.id);
          }
        }

        // 3. Deduplicate and bulk upsert ALL attendance rows in 1 round-trip
        const attendanceMap = new Map();
        for (const st of students) {
          const usn = st.usn.toUpperCase();
          const studentId = studentIdByUsn.get(usn);
          if (!studentId) {
            failedRecords++;
            errors.push({ usn, error: 'Missing student ID after upsert' });
            continue;
          }

          for (const sub of st.subjects || []) {
            const courseCode = sub.course_code.toUpperCase();
            const subjectId = subjectIdByCode.get(courseCode);
            if (!subjectId) continue;

            const attKey = `${studentId}_${subjectId}_${academicPeriod}`;
            attendanceMap.set(attKey, {
              student_id: studentId,
              subject_id: subjectId,
              attendance_percentage: sub.attendance_percentage,
              cie_info: sub.cie || 'N/A',
              academic_period: academicPeriod,
              updated_at: timestamp
            });
          }

          successfulRecords++;
        }

        const attendancePayload = Array.from(attendanceMap.values());
        if (attendancePayload.length > 0) {
          const { error: attErr } = await this.supabase
            .from('attendance')
            .upsert(attendancePayload, { onConflict: 'student_id,subject_id,academic_period' });

          if (attErr) {
            throw new Error(`Bulk attendance upsert failed: ${attErr.message}`);
          }
        }

        // 4. Write completed import audit record in 1 round-trip
        const { error: importErr } = await this.supabase
          .from('imports')
          .insert({
            proctor_id: proctorId,
            total_students: students.length,
            academic_period: academicPeriod,
            successful_records: successfulRecords,
            failed_records: failedRecords,
            status: failedRecords === 0 ? 'COMPLETED' : 'COMPLETED_WITH_ERRORS',
            logs: { errors }
          });

        if (importErr) {
          console.error('[Supabase Audit Insert Error]:', importErr.message);
        }

        return {
          totalProcessed: students.length,
          successfulRecords,
          failedRecords,
          duplicatesHandled,
          errors,
          ...(importErr ? { auditWarning: `Import audit insert failed: ${importErr.message}` } : {}),
          mode: 'supabase'
        };

      } catch (sbErr) {
        console.error('[Supabase Bulk Sync Error]:', sbErr.message);
        if (process.env.VERCEL) {
          throw sbErr;
        }
        // Fall back to local storage only in local dev
      }
    }

    // Local JSON Store Implementation
    const store = this.getLocalData();

    students.forEach(st => {
      try {
        const usn = st.usn.toUpperCase();
        const studentExists = Boolean(store.students[usn]);

        if (studentExists) {
          duplicatesHandled++;
        }

        store.students[usn] = {
          usn,
          name: st.name,
          semester: st.semester || semester || 'SEM03',
          department: 'Computer Science & Engineering',
          proctor_id: proctorId,
          updated_at: timestamp
        };

        st.subjects.forEach(sub => {
          const courseCode = sub.course_code.toUpperCase();
          if (!store.subjects[courseCode]) {
            store.subjects[courseCode] = KNOWN_SUBJECTS[courseCode] || `Course ${courseCode}`;
          }

          const attKey = `${usn}_${courseCode}_${academicPeriod}`;
          store.attendance[attKey] = {
            usn,
            course_code: courseCode,
            subject_name: store.subjects[courseCode],
            attendance_percentage: sub.attendance_percentage,
            cie_info: sub.cie || 'N/A',
            academic_period: academicPeriod,
            updated_at: timestamp
          };
        });

        successfulRecords++;
      } catch (err) {
        failedRecords++;
        errors.push({ usn: st.usn, error: err.message });
      }
    });

    // Record import audit
    const importRecord = {
      id: `imp_${Date.now()}`,
      proctor_id: proctorId,
      total_students: students.length,
      successful_records: successfulRecords,
      failed_records: failedRecords,
      academic_period: academicPeriod,
      imported_at: timestamp,
      status: failedRecords === 0 ? 'COMPLETED' : 'COMPLETED_WITH_ERRORS',
      logs: { errors }
    };
    store.imports.unshift(importRecord);
    if (store.imports.length > 50) store.imports.pop();

    this.saveLocalData(store);

    return {
      totalProcessed: students.length,
      successfulRecords,
      failedRecords,
      duplicatesHandled,
      errors,
      mode: 'local'
    };
  }

  /**
   * Fetch single student attendance details
   */
  async getStudentAttendance(usn) {
    const cleanUsn = usn.toUpperCase().trim();

    if (this.useSupabase) {
      try {
        const { data: student, error: stErr } = await this.supabase
          .from('students')
          .select('*')
          .eq('usn', cleanUsn)
          .maybeSingle();

        if (stErr || !student) {
          return null;
        }

        const { data: attList, error: attErr } = await this.supabase
          .from('attendance')
          .select(`
            attendance_percentage,
            cie_info,
            academic_period,
            updated_at,
            subjects ( course_code, subject_name, semester )
          `)
          .eq('student_id', student.id)
          .order('updated_at', { ascending: false });

        if (attErr) throw attErr;

        const subjects = (attList || []).map(item => ({
          course_code: item.subjects?.course_code,
          subject_name: item.subjects?.subject_name,
          semester: item.subjects?.semester,
          attendance_percentage: parseFloat(item.attendance_percentage),
          cie_info: item.cie_info,
          status: getAttendanceStatus(parseFloat(item.attendance_percentage)),
          updated_at: item.updated_at
        }));

        const shortageCount = subjects.filter(s => s.attendance_percentage < 85).length;
        const allSafe = subjects.length > 0 && shortageCount === 0;
        const overallStatus = subjects.length === 0 ? 'NO_DATA' : (allSafe ? 'SAFE' : 'SHORTAGE');
        const overall = subjects.length > 0
          ? Math.round((subjects.reduce((sum, s) => sum + s.attendance_percentage, 0) / subjects.length) * 10) / 10
          : 0;

        return {
          student: {
            usn: student.usn,
            name: student.name,
            semester: student.semester,
            department: student.department,
            proctor_id: student.proctor_id,
            updated_at: student.updated_at
          },
          overall_percentage: overall,
          overall_status: overallStatus,
          overallStatus,
          total_subjects: subjects.length,
          shortage_subjects_count: shortageCount,
          critical_subjects_count: shortageCount, // Alias for shortage (<85%)
          all_courses_safe: allSafe,
          subjects
        };
      } catch (err) {
        console.error('[Supabase getStudentAttendance error]:', err.message);
      }
    }

    // Local store lookup
    const store = this.getLocalData();
    const student = store.students[cleanUsn];
    if (!student) return null;

    const subjects = Object.values(store.attendance)
      .filter(a => a.usn === cleanUsn)
      .map(item => ({
        course_code: item.course_code,
        subject_name: item.subject_name,
        semester: student.semester || 'SEM03',
        attendance_percentage: parseFloat(item.attendance_percentage),
        cie_info: item.cie_info,
        status: getAttendanceStatus(parseFloat(item.attendance_percentage)),
        updated_at: item.updated_at
      }))
      .sort((a, b) => a.course_code.localeCompare(b.course_code));

    const shortageCount = subjects.filter(s => s.attendance_percentage < 85).length;
    const allSafe = subjects.length > 0 && shortageCount === 0;
    const overallStatus = subjects.length === 0 ? 'NO_DATA' : (allSafe ? 'SAFE' : 'SHORTAGE');
    const overall = subjects.length > 0
      ? Math.round((subjects.reduce((sum, s) => sum + s.attendance_percentage, 0) / subjects.length) * 10) / 10
      : 0;

    return {
      student,
      overall_percentage: overall,
      overall_status: overallStatus,
      overallStatus,
      total_subjects: subjects.length,
      shortage_subjects_count: shortageCount,
      critical_subjects_count: shortageCount,
      all_courses_safe: allSafe,
      subjects
    };
  }

  /**
   * Authenticate proctor by ID/email + passkey, or unique personal sync key.
   * Returns sanitized proctor profile or null.
   */
  async authenticateProctor(proctorIdOrEmail, secretKey) {
    if (!secretKey) return null;
    const cleanKey = String(secretKey).trim();
    const cleanId = proctorIdOrEmail ? String(proctorIdOrEmail).trim().toLowerCase() : '';

    // Allow direct login via unique personal sync key when no ID is supplied
    if (!cleanId) {
      return this.authenticateBySyncKey(cleanKey);
    }

    if (this.useSupabase) {
      try {
        // Query explicitly by email or id (avoids PostgREST .or() parsing issues with @ / . / special chars)
        let proctor = null;
        if (cleanId.includes('@')) {
          const { data, error } = await this.supabase
            .from('proctors')
            .select('id, name, email, department, role, passkey_hash, sync_key_hash, active')
            .eq('email', cleanId)
            .eq('active', true)
            .maybeSingle();
          if (error) console.error('[Supabase authenticateProctor email error]:', error.message);
          proctor = data;
        } else {
          const { data, error } = await this.supabase
            .from('proctors')
            .select('id, name, email, department, role, passkey_hash, sync_key_hash, active')
            .eq('id', cleanId)
            .eq('active', true)
            .maybeSingle();
          if (error) console.error('[Supabase authenticateProctor id error]:', error.message);
          proctor = data;
        }

        if (proctor) {
          const validPasskey = verifyPasskey(cleanKey, proctor.passkey_hash) || verifyPasskey(String(secretKey), proctor.passkey_hash);
          const validSyncKey = proctor.sync_key_hash && proctor.sync_key_hash === hashSyncKey(cleanKey);
          if (validPasskey || validSyncKey) {
            return {
              id: proctor.id,
              name: proctor.name,
              email: proctor.email,
              department: proctor.department,
              role: proctor.role || 'PROCTOR'
            };
          }
          return null;
        }
      } catch (err) {
        console.warn('[Supabase authenticateProctor fallback]:', err.message);
      }
    } else {
      const store = this.getLocalData();
      const proctor = Object.values(store.proctors || {}).find(
        p => p.active !== false && (p.id.toLowerCase() === cleanId || (p.email || '').toLowerCase() === cleanId)
      );
      if (proctor) {
        const validPasskey = verifyPasskey(cleanKey, proctor.passkey_hash);
        const validSyncKey = proctor.sync_key_hash && proctor.sync_key_hash === hashSyncKey(cleanKey);
        if (validPasskey || validSyncKey) {
          return {
            id: proctor.id,
            name: proctor.name,
            email: proctor.email,
            department: proctor.department,
            role: proctor.role || 'PROCTOR'
          };
        }
        return null;
      }
    }

    // Legacy single-key fallback (keeps existing deployments working before SQL migration)
    const fallbackKeys = [process.env.PROCTOR_SECRET_KEY, 'demo-proctor-secret-key-bitm'].filter(Boolean);
    if (fallbackKeys.includes(cleanKey) && cleanId === 'proctor-bitm-cse-01') {
      return {
        id: 'proctor-bitm-cse-01',
        name: 'CSE Proctor 01',
        email: 'proctor01@bitm.edu.in',
        department: 'Computer Science & Engineering',
        role: 'PROCTOR'
      };
    }

    return null;
  }

  /**
   * Authenticate proctor strictly via their unique personal extension sync key
   */
  async authenticateBySyncKey(syncKey) {
    if (!syncKey) return null;
    const cleanKey = String(syncKey).trim();
    const digest = hashSyncKey(cleanKey);

    if (this.useSupabase) {
      try {
        const { data: proctor, error } = await this.supabase
          .from('proctors')
          .select('id, name, email, department, role, active')
          .eq('sync_key_hash', digest)
          .eq('active', true)
          .maybeSingle();

        if (!error && proctor) {
          return {
            id: proctor.id,
            name: proctor.name,
            email: proctor.email,
            department: proctor.department,
            role: proctor.role || 'PROCTOR'
          };
        }
      } catch (err) {
        console.warn('[Supabase authenticateBySyncKey fallback]:', err.message);
      }
    } else {
      const store = this.getLocalData();
      const proctor = Object.values(store.proctors || {}).find(
        p => p.active !== false && p.sync_key_hash === digest
      );
      if (proctor) {
        return {
          id: proctor.id,
          name: proctor.name,
          email: proctor.email,
          department: proctor.department,
          role: proctor.role || 'PROCTOR'
        };
      }
    }

    // Legacy single-key fallback
    const fallbackKeys = [process.env.PROCTOR_SECRET_KEY, 'demo-proctor-secret-key-bitm'].filter(Boolean);
    if (fallbackKeys.includes(cleanKey)) {
      return {
        id: 'proctor-bitm-cse-01',
        name: 'CSE Proctor 01',
        email: 'proctor01@bitm.edu.in',
        department: 'Computer Science & Engineering',
        role: 'PROCTOR'
      };
    }

    return null;
  }

  /**
   * Create a new proctor account with hashed passkey and unique personal sync key.
   * Returns { proctor, syncKey }.
   */
  async createProctor({ name, email, department = 'Computer Science & Engineering', passkey }) {
    const cleanName = String(name || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPasskey = String(passkey || '').trim();

    if (!cleanName || !cleanEmail || !cleanPasskey) {
      const err = new Error('Name, email, and password are required.');
      err.code = 'INVALID_INPUT';
      throw err;
    }

    const slug = cleanEmail.split('@')[0].replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 12) || 'proctor';
    const shortId = crypto.randomBytes(2).toString('hex');
    const id = `prof-${slug}-${shortId}`;
    const syncKey = `sync_${slug}_${crypto.randomBytes(12).toString('hex')}`;
    const passkeyHash = hashPasskey(cleanPasskey);
    const syncKeyHash = hashSyncKey(syncKey);

    if (this.useSupabase) {
      const { data: existing } = await this.supabase
        .from('proctors')
        .select('id')
        .eq('email', cleanEmail)
        .maybeSingle();

      if (existing) {
        const err = new Error('An account with this email already exists. Please sign in instead.');
        err.code = 'DUPLICATE_EMAIL';
        throw err;
      }

      const { data: inserted, error } = await this.supabase
        .from('proctors')
        .insert({
          id,
          name: cleanName,
          email: cleanEmail,
          department,
          role: 'PROCTOR',
          passkey_hash: passkeyHash,
          sync_key_hash: syncKeyHash,
          active: true
        })
        .select('id, name, email, department, role')
        .single();

      if (error) {
        if (error.code === '23505') {
          const dupErr = new Error('An account with this email already exists. Please sign in instead.');
          dupErr.code = 'DUPLICATE_EMAIL';
          throw dupErr;
        }
        throw new Error(`Failed to create proctor account: ${error.message}`);
      }

      return { proctor: inserted, syncKey };
    }

    // Local store
    const store = this.getLocalData();
    store.proctors = store.proctors || getDefaultLocalProctors();
    const exists = Object.values(store.proctors).find(
      p => (p.email || '').toLowerCase() === cleanEmail
    );
    if (exists) {
      const err = new Error('An account with this email already exists. Please sign in instead.');
      err.code = 'DUPLICATE_EMAIL';
      throw err;
    }

    const record = {
      id,
      name: cleanName,
      email: cleanEmail,
      department,
      role: 'PROCTOR',
      passkey_hash: passkeyHash,
      sync_key_hash: syncKeyHash,
      active: true,
      created_at: new Date().toISOString()
    };
    store.proctors[id] = record;
    this.saveLocalData(store);

    return {
      proctor: {
        id: record.id,
        name: record.name,
        email: record.email,
        department: record.department,
        role: record.role
      },
      syncKey
    };
  }

  /**
   * Rotate a proctor's personal extension sync key (invalidates the old key immediately).
   */
  async regenerateSyncKey(proctorId) {
    const cleanId = String(proctorId || '').trim();
    if (!cleanId) throw new Error('Missing proctor ID');

    const slug = cleanId.replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 14) || 'proctor';
    const syncKey = `sync_${slug}_${crypto.randomBytes(12).toString('hex')}`;
    const syncKeyHash = hashSyncKey(syncKey);

    if (this.useSupabase) {
      const { data, error } = await this.supabase
        .from('proctors')
        .update({ sync_key_hash: syncKeyHash })
        .eq('id', cleanId)
        .eq('active', true)
        .select('id, name')
        .maybeSingle();

      if (error || !data) {
        throw new Error('Could not rotate sync key for this account.');
      }
      return { proctorId: data.id, name: data.name, syncKey };
    }

    const store = this.getLocalData();
    const proctor = store.proctors?.[cleanId];
    if (!proctor || proctor.active === false) {
      throw new Error('Proctor account not found.');
    }
    proctor.sync_key_hash = syncKeyHash;
    this.saveLocalData(store);
    return { proctorId: proctor.id, name: proctor.name, syncKey };
  }

  /**
   * Fetch students summary scoped strictly to the authenticated proctor
   */
  async getProctorRoster(proctorId) {
    const cleanProctorId = proctorId ? String(proctorId).trim() : '';
    if (!cleanProctorId) return [];

    if (this.useSupabase) {
      try {
        const { data: students } = await this.supabase
          .from('students')
          .select(`
            id, usn, name, semester, department, proctor_id, updated_at,
            attendance ( 
              attendance_percentage,
              subjects ( course_code )
            )
          `)
          .eq('proctor_id', cleanProctorId);

        if (students) {
          return students.map(s => {
            const atts = s.attendance || [];
            const shortageSubjects = atts
              .filter(a => parseFloat(a.attendance_percentage) < 85)
              .map(a => ({
                course_code: a.subjects?.course_code || 'N/A',
                percentage: parseFloat(a.attendance_percentage)
              }));
            const allSafe = atts.length > 0 && shortageSubjects.length === 0;
            const status = atts.length === 0 ? 'NO_DATA' : (allSafe ? 'SAFE' : 'SHORTAGE');

            return {
              usn: s.usn,
              name: s.name,
              semester: s.semester,
              department: s.department,
              proctor_id: s.proctor_id,
              total_subjects: atts.length,
              shortage_count: shortageSubjects.length,
              shortage_subjects: shortageSubjects,
              all_courses_safe: allSafe,
              status,
              last_updated: s.updated_at
            };
          });
        }
      } catch (err) {
        console.error('[Supabase getProctorRoster error]:', err.message);
      }
    }

    const store = this.getLocalData();
    return Object.values(store.students)
      .filter(s => s.proctor_id === cleanProctorId)
      .map(s => {
        const studentAtts = Object.values(store.attendance).filter(a => a.usn === s.usn);
        const shortageSubjects = studentAtts
          .filter(a => parseFloat(a.attendance_percentage) < 85)
          .map(a => ({
            course_code: a.course_code,
            percentage: parseFloat(a.attendance_percentage)
          }));
        const allSafe = studentAtts.length > 0 && shortageSubjects.length === 0;
        const status = studentAtts.length === 0 ? 'NO_DATA' : (allSafe ? 'SAFE' : 'SHORTAGE');

        return {
          usn: s.usn,
          name: s.name,
          semester: s.semester,
          department: s.department,
          proctor_id: s.proctor_id,
          total_subjects: studentAtts.length,
          shortage_count: shortageSubjects.length,
          shortage_subjects: shortageSubjects,
          all_courses_safe: allSafe,
          status,
          last_updated: s.updated_at
        };
      });
  }

  /**
   * Fetch import history scoped strictly to the authenticated proctor
   */
  async getImportsHistory(proctorId) {
    const cleanProctorId = proctorId ? String(proctorId).trim() : '';

    if (this.useSupabase) {
      try {
        let query = this.supabase
          .from('imports')
          .select('*')
          .order('imported_at', { ascending: false })
          .limit(20);
        if (cleanProctorId) {
          query = query.eq('proctor_id', cleanProctorId);
        }
        const { data } = await query;
        if (data) return data;
      } catch (e) {}
    }

    const store = this.getLocalData();
    const allImports = store.imports || [];
    return cleanProctorId
      ? allImports.filter(imp => imp.proctor_id === cleanProctorId)
      : allImports;
  }
}

function getAttendanceStatus(pct) {
  if (pct >= 85) return 'GOOD';       // Green
  if (pct >= 75) return 'WARNING';    // Orange
  return 'CRITICAL';                  // Red
}

const repoInstance = new DataRepository();
repoInstance.hashPasskey = hashPasskey;
repoInstance.hashSyncKey = hashSyncKey;
module.exports = repoInstance;
