/**
 * Contineo Attendance Collector - Content Script
 * Extracts student attendance data from BITM Contineo Proctor SIMS portal.
 */

(function () {
  'use strict';

  // Regular expressions for strict data validation
  // Matches both standard VTU USNs (e.g. 3BR23CS001) and 1st-year BITM temporary USNs (e.g. 22BI26CS007-T)
  const USN_REGEX = /\b(\d{1,2}[A-Z]{2}\d{2}[A-Z]{2,3}\d{2,3}(?:-[A-Z0-9]+)?)\b/i;
  // Matches both 1-digit prefix codes (e.g. 1BMCS301) and 3-digit prefix codes (e.g. 261BENG106, 261BPS01)
  const COURSE_CODE_REGEX = /\b([0-9]{1,3}[A-Z]{2,5}[0-9]{2,3}[A-Z0-9]*)\b/i;

  // Known UI keywords to exclude when searching for student names
  const EXCLUDED_NAME_KEYWORDS = [
    'BALLARI', 'INSTITUTE', 'TECHNOLOGY', 'MANAGEMENT',
    'HOME', 'STUDENT', 'COUNSELLING', 'USER', 'MANUAL', 'LOGOUT',
    'COURSE', 'CODE', 'CIE', 'ATTENDANCE', 'SL.NO', 'COMMENTS',
    'DETAILS', 'CURRENT', 'SEM', 'DATA', 'STATUS', 'ACTIVE',
    'COPYRIGHT', 'POWERED', 'CONTINEO', 'TERMS', 'SERVICE', 'PRIVACY'
  ];

  function getNodeText(node) {
    if (!node) return '';
    return (node.innerText !== undefined ? node.innerText : node.textContent) || '';
  }

  /**
   * Main extraction engine with Diagnostic Logging & Strict Verification
   */
  function extractAllStudents(doc = document) {
    const report = {
      timestamp: new Date().toISOString(),
      pageTitle: doc.title || '',
      url: typeof window !== 'undefined' ? window.location?.href || '' : (doc.defaultView?.location?.href || ''),
      totalDetected: 0,
      successfulRecords: 0,
      failedRecords: 0,
      duplicatesHandled: 0,
      students: [],
      errors: [],
      warnings: [],
      diagnostics: {
        totalSectionsDetected: 0,
        validStudents: 0,
        failedSections: [],
        subjectCounts: {},
        courseCodesDetected: new Set(),
        attendancePercentagesRange: { min: 100, max: 0 },
        summary: []
      }
    };

    try {
      // Find all candidate attendance tables on the page
      const allTables = Array.from(doc.querySelectorAll('table'));
      const attendanceTables = allTables.filter(table => isAttendanceTable(table));
      report.diagnostics.totalSectionsDetected = attendanceTables.length;

      if (attendanceTables.length === 0) {
        // Fallback: Check if there are container sections marked as student-section or similar
        const studentSections = Array.from(doc.querySelectorAll('.student-section, [data-usn], .counselling-student-card'));
        report.diagnostics.totalSectionsDetected = studentSections.length;

        if (studentSections.length > 0) {
          studentSections.forEach((section, index) => {
            const student = extractFromStudentContainer(section, index + 1);
            if (student && student.usn && student.subjects && student.subjects.length > 0) {
              report.students.push(student);
            } else {
              const reason = student?.error || 'Invalid student container or missing subjects';
              report.errors.push({ index: index + 1, error: reason });
              report.diagnostics.failedSections.push({ index: index + 1, reason });
            }
          });
        } else {
          report.warnings.push('No attendance tables or student containers found on page.');
        }
      } else {
        // Primary strategy: Process each attendance table with strictly bounded DOM scope
        attendanceTables.forEach((table, index) => {
          try {
            const previousTable = index > 0 ? attendanceTables[index - 1] : null;
            const studentData = parseStudentFromTableContext(table, previousTable, doc, index + 1);

            if (studentData && !studentData.error && studentData.usn && studentData.subjects && studentData.subjects.length > 0) {
              report.students.push(studentData);
            } else {
              const reason = studentData?.error || 'Could not associate attendance table with valid USN or subjects';
              report.errors.push({
                index: index + 1,
                error: reason
              });
              report.diagnostics.failedSections.push({
                index: index + 1,
                reason,
                elementTag: table.tagName
              });
            }
          } catch (err) {
            const reason = `Table parse error on section ${index + 1}: ${err.message}`;
            report.errors.push({ index: index + 1, error: reason });
            report.diagnostics.failedSections.push({ index: index + 1, reason });
          }
        });
      }

      // Deduplicate students by USN
      const seenUSNs = new Set();
      const uniqueStudents = [];
      const duplicateUSNs = [];

      report.students.forEach(s => {
        if (seenUSNs.has(s.usn)) {
          duplicateUSNs.push(s.usn);
        } else {
          seenUSNs.add(s.usn);
          uniqueStudents.push(s);
        }
      });

      if (duplicateUSNs.length > 0) {
        report.warnings.push(`Deduplicated ${duplicateUSNs.length} repeated student record(s): ${duplicateUSNs.join(', ')}`);
        report.duplicatesHandled = duplicateUSNs.length;
      }

      // Strict verification of each student
      uniqueStudents.forEach(st => {
        // Track subject counts (dynamic: 8, 9, 10, etc.)
        const count = st.subjects.length;
        report.diagnostics.subjectCounts[count] = (report.diagnostics.subjectCounts[count] || 0) + 1;

        if (count < 4) {
          report.warnings.push(`Student ${st.usn} has unusually low subject count (${count}). Flagged for review.`);
        }

        st.subjects.forEach(sub => {
          report.diagnostics.courseCodesDetected.add(sub.course_code);
          const p = sub.attendance_percentage;
          if (p < report.diagnostics.attendancePercentagesRange.min) report.diagnostics.attendancePercentagesRange.min = p;
          if (p > report.diagnostics.attendancePercentagesRange.max) report.diagnostics.attendancePercentagesRange.max = p;
        });

        report.diagnostics.summary.push({
          usn: st.usn,
          name: st.name,
          subjectCount: st.subjects.length,
          overallPercentage: `${st.overallPercentage}%`,
          courseCodes: st.subjects.map(sub => sub.course_code).join(', ')
        });
      });

      report.students = uniqueStudents;
      report.totalDetected = uniqueStudents.length;
      report.successfulRecords = uniqueStudents.length;
      report.failedRecords = report.errors.length;
      report.diagnostics.validStudents = uniqueStudents.length;
      report.diagnostics.courseCodesDetected = Array.from(report.diagnostics.courseCodesDetected);

      // Safe Diagnostic Console Logging (Never logs cookies, tokens, or passwords)
      outputSafeDiagnosticLogs(report);

    } catch (globalErr) {
      report.errors.push({
        index: 0,
        error: `Extraction aborted: ${globalErr.message}`
      });
      report.failedRecords++;
    }

    return report;
  }

  /**
   * Safe Diagnostic Logger for Browser Console
   */
  function outputSafeDiagnosticLogs(report) {
    if (typeof console === 'undefined') return;

    try {
      console.groupCollapsed(
        `%c[Contineo Diagnostics] Attendance Extraction Audit (%c${report.successfulRecords} Extracted%c, %c${report.failedRecords} Failed%c)`,
        'color: #0284c7; font-weight: bold;',
        'color: #10b981; font-weight: bold;',
        'color: #0284c7;',
        report.failedRecords > 0 ? 'color: #ef4444; font-weight: bold;' : 'color: #64748b;',
        'color: #0284c7;'
      );

      console.log('📌 Total Sections Detected:', report.diagnostics.totalSectionsDetected);
      console.log('✅ Successfully Parsed Students:', report.successfulRecords);
      console.log('⚠️ Failed / Incomplete Sections:', report.failedRecords);
      console.log('📚 Course Codes Detected:', report.diagnostics.courseCodesDetected);
      console.log('📊 Attendance Percentage Range:', `${report.diagnostics.attendancePercentagesRange.min}% to ${report.diagnostics.attendancePercentagesRange.max}%`);
      console.log('📈 Subject Count Distribution:', report.diagnostics.subjectCounts);

      if (report.diagnostics.summary.length > 0) {
        console.table(report.diagnostics.summary);
      }

      if (report.diagnostics.failedSections.length > 0) {
        console.warn('❌ Failed Sections Breakdown (Zero credentials logged):', report.diagnostics.failedSections);
      }

      console.groupEnd();
    } catch (e) {
      // Ignore console logging errors in constrained sandboxes
    }
  }

  /**
   * Determine if a <table> is an attendance table
   */
  function isAttendanceTable(table) {
    if (table.getAttribute('data-type') === 'attendance-table') return true;
    const headerEl = table.querySelector('thead') || table.rows[0] || table;
    const headerText = getNodeText(headerEl);
    const upper = headerText.toUpperCase();
    return upper.includes('ATTENDANCE') && (upper.includes('COURSE') || upper.includes('CODE') || upper.includes('CIE'));
  }

  /**
   * Parse a student section given its attendance table and previous table boundary
   */
  function parseStudentFromTableContext(table, previousTable, doc, index) {
    let usn = '';
    let name = '';
    let semester = 'SEM03';

    // Strategy 1: Check if inside an enclosing container (e.g. .student-section, [data-usn])
    const container = table.closest('.student-section, [data-usn], .panel, .card, .box, fieldset');
    if (container) {
      usn = container.getAttribute('data-usn') || '';
      const containerText = getNodeText(container);
      
      if (!usn) {
        const match = containerText.match(/USN\s*[:\-]?\s*(\d{1,2}[A-Z]{2}\d{2}[A-Z]{2,3}\d{2,3}(?:-[A-Z0-9]+)?)/i) || containerText.match(USN_REGEX);
        if (match) usn = match[1].toUpperCase();
      }

      const nameEl = container.querySelector('.student-name, h3, h4, .name');
      if (nameEl) {
        name = getNodeText(nameEl).trim();
      }

      const semMatch = containerText.match(/Semester\s*[:\-]?\s*(SEM\d+|\d+(?:st|nd|rd|th)?\s*Sem)/i);
      if (semMatch) semester = normalizeSemester(semMatch[1]);
    }

    // Strategy 2: Bounded DOM Slice between previousTable and current table
    // Guarantees we NEVER mix students even on completely flat pages!
    if (!usn || !name) {
      const sliceNodes = getNodesBetween(previousTable, table, doc);
      let sliceText = '';
      const candidateNames = [];

      sliceNodes.forEach(node => {
        const text = getNodeText(node).trim();
        if (text) {
          sliceText += ' ' + text;
          
          const tag = node.tagName?.toLowerCase();
          if (['h2', 'h3', 'h4', 'strong', 'b', 'span'].includes(tag) || (node.classList && (node.classList.contains('name') || node.classList.contains('student-name')))) {
            const clean = text.replace(/USN.*$/i, '').trim();
            if (clean.length >= 3 && clean.length <= 40 && !isExcludedKeyword(clean)) {
              candidateNames.push(clean);
            }
          }
        }
      });

      if (!usn) {
        const usnMatch = sliceText.match(/USN\s*[:\-]?\s*(\d{1,2}[A-Z]{2}\d{2}[A-Z]{2,3}\d{2,3}(?:-[A-Z0-9]+)?)/i) || sliceText.match(USN_REGEX);
        if (usnMatch) {
          usn = usnMatch[1].toUpperCase();
        }
      }

      if (!name && candidateNames.length > 0) {
        // Filter out lines that are just the USN or semester text, and pick the name closest to the student table
        const cleanNames = candidateNames.filter(n => !USN_REGEX.test(n) && !/^SEM\d+$/i.test(n));
        if (cleanNames.length > 0) {
          name = cleanNames[cleanNames.length - 1];
        } else {
          name = candidateNames[candidateNames.length - 1];
        }
      }

      const semMatch = sliceText.match(/(SEM\d+|\d+(?:st|nd|rd|th)?\s*Sem)/i);
      if (semMatch) {
        semester = normalizeSemester(semMatch[1]);
      }
    }

    // Validation checks
    if (!usn) {
      return {
        error: `Could not identify valid USN in student section ${index}`
      };
    }

    if (!name) {
      name = `Student (${usn})`;
    }

    // Parse rows of the table
    const subjects = parseAttendanceRows(table);

    if (subjects.length === 0) {
      return {
        error: `No subject attendance rows found for student ${usn}`
      };
    }

    // Compute student aggregate
    const overallPercentage = Math.round((subjects.reduce((sum, s) => sum + s.attendance_percentage, 0) / subjects.length) * 10) / 10;

    return {
      usn,
      name,
      semester,
      totalSubjects: subjects.length,
      overallPercentage,
      subjects
    };
  }

  /**
   * Collect all DOM element nodes strictly occurring after startNode and before endNode
   */
  function getNodesBetween(startNode, endNode, doc) {
    const nodes = [];
    let collecting = !startNode; // If no startNode, collect from beginning

    const iterator = doc.createNodeIterator(
      doc.body || doc.documentElement,
      doc.defaultView?.NodeFilter?.SHOW_ELEMENT || 1
    );

    let curr;
    while ((curr = iterator.nextNode())) {
      if (!collecting) {
        if (curr === startNode) {
          collecting = true;
        }
        continue;
      }

      if (curr === endNode) {
        break; // Reached end boundary
      }

      nodes.push(curr);
    }

    return nodes;
  }

  function isExcludedKeyword(text) {
    const upper = text.toUpperCase();
    return EXCLUDED_NAME_KEYWORDS.some(kw => upper.includes(kw));
  }

  function normalizeSemester(semStr) {
    const numMatch = semStr.match(/(\d+)/);
    if (numMatch) {
      const num = parseInt(numMatch[1], 10);
      return `SEM0${num}`;
    }
    return semStr.toUpperCase().replace(/\s+/g, '');
  }

  /**
   * Extract rows from the attendance table
   */
  function parseAttendanceRows(table) {
    const subjects = [];
    const rows = Array.from(table.querySelectorAll('tr'));
    if (rows.length === 0) return subjects;

    // Detect column indices
    let codeCol = 0;
    let cieCol = 1;
    let attCol = 2;

    const headerRow = table.querySelector('thead tr') || rows[0];
    const headerCells = Array.from(headerRow.querySelectorAll('th, td'));

    if (headerCells.length >= 2) {
      headerCells.forEach((cell, idx) => {
        const text = getNodeText(cell).toUpperCase();
        if (text.includes('COURSE') || text.includes('CODE') || text.includes('SUBJECT')) {
          codeCol = idx;
        } else if (text.includes('CIE') || text.includes('INTERNAL') || text.includes('MARKS')) {
          cieCol = idx;
        } else if (text.includes('ATTENDANCE') || text.includes('%') || text.includes('PRESENCE')) {
          attCol = idx;
        }
      });
    }

    // Parse data rows (skipping header row)
    const dataRows = rows.filter(r => r !== headerRow && !r.closest('thead'));

    dataRows.forEach(row => {
      const cells = Array.from(row.querySelectorAll('td'));
      if (cells.length <= Math.max(codeCol, attCol)) return;

      const codeRaw = getNodeText(cells[codeCol]).trim();
      const cieRaw = getNodeText(cells[cieCol]).trim();
      const attRaw = getNodeText(cells[attCol]).trim();

      // Clean course code
      const codeMatch = codeRaw.match(COURSE_CODE_REGEX);
      const courseCode = codeMatch ? codeMatch[1].toUpperCase() : codeRaw.replace(/[^A-Za-z0-9]/g, '').toUpperCase();

      // Clean attendance percentage (handles "94%", "94% (47/50)", and "Theory : 96%, Practical : 100")
      let percentage = null;
      const sanitizedAtt = attRaw.replace(/\d+\s*\/\s*\d+/g, ' ');
      const pctMatches = Array.from(sanitizedAtt.matchAll(/(\d+(?:\.\d+)?)\s*%/g))
        .map(m => parseFloat(m[1]))
        .filter(n => !Number.isNaN(n) && n >= 0 && n <= 100);
      const labelledMatches = Array.from(sanitizedAtt.matchAll(/(?:theory|practical|lab|tut(?:orial)?)\s*[:\-]\s*(\d+(?:\.\d+)?)/gi))
        .map(m => parseFloat(m[1]))
        .filter(n => !Number.isNaN(n) && n >= 0 && n <= 100);

      let candidates = [];
      if (labelledMatches.length > 0 && pctMatches.length > 0) {
        candidates = labelledMatches.length >= pctMatches.length ? labelledMatches : pctMatches;
      } else if (labelledMatches.length > 0) {
        candidates = labelledMatches;
      } else if (pctMatches.length > 0) {
        candidates = pctMatches;
      } else {
        candidates = Array.from(sanitizedAtt.matchAll(/(\d+(?:\.\d+)?)/g))
          .map(m => parseFloat(m[1]))
          .filter(n => !Number.isNaN(n) && n >= 0 && n <= 100);
      }

      if (candidates.length > 0) {
        // For split Theory/Practical rows, use the stricter (lower) value so shortages are never hidden
        const value = candidates.length > 1 ? Math.min(...candidates) : candidates[0];
        percentage = Math.round(value * 10) / 10;
      }

      if (courseCode && percentage !== null) {
        subjects.push({
          course_code: courseCode,
          cie: cieRaw || 'N/A',
          attendance_percentage: percentage
        });
      }
    });

    return subjects;
  }

  /**
   * Helper to parse directly from a student container
   */
  function extractFromStudentContainer(container, index) {
    let usn = container.getAttribute('data-usn') || '';
    const text = getNodeText(container);
    if (!usn) {
      const match = text.match(/USN\s*[:\-]?\s*(\d{1,2}[A-Z]{2}\d{2}[A-Z]{2,3}\d{2,3}(?:-[A-Z0-9]+)?)/i) || text.match(USN_REGEX);
      if (match) usn = match[1].toUpperCase();
    }

    if (!usn) return null;

    const nameEl = container.querySelector('.student-name, h3, h4, .name');
    const name = nameEl ? getNodeText(nameEl).trim() : `Student (${usn})`;

    let semester = 'SEM03';
    const semMatch = text.match(/(SEM\d+|\d+(?:st|nd|rd|th)?\s*Sem)/i);
    if (semMatch) semester = normalizeSemester(semMatch[1]);

    const table = container.querySelector('table');
    const subjects = table ? parseAttendanceRows(table) : [];

    if (subjects.length === 0) return null;

    const overallPercentage = Math.round((subjects.reduce((sum, s) => sum + s.attendance_percentage, 0) / subjects.length) * 10) / 10;

    return {
      usn,
      name,
      semester,
      totalSubjects: subjects.length,
      overallPercentage,
      subjects
    };
  }

  // Chrome Extension Messaging Interface
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (message.action === 'PING') {
        sendResponse({ status: 'PONG', ready: true });
        return true;
      }

      if (message.action === 'DETECT_STUDENTS') {
        const result = extractAllStudents(document);
        sendResponse({
          success: true,
          count: result.students.length,
          pageTitle: result.pageTitle,
          diagnostics: {
            sectionsDetected: result.diagnostics.totalSectionsDetected,
            failedCount: result.diagnostics.failedSections.length
          },
          warning: result.warnings.length > 0 ? result.warnings[0] : null
        });
        return true;
      }

      if (message.action === 'EXTRACT_ATTENDANCE') {
        const result = extractAllStudents(document);
        sendResponse({
          success: result.students.length > 0,
          report: result
        });
        return true;
      }

      if (message.action === 'HIGHLIGHT_STUDENT') {
        const usn = message.usn;
        const target = document.querySelector(`[data-usn="${usn}"], #student-${usn}`) ||
          Array.from(document.querySelectorAll('*')).find(el => getNodeText(el).includes(usn));
        
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
          target.style.outline = '3px solid #10b981';
          setTimeout(() => {
            target.style.outline = '';
          }, 3000);
          sendResponse({ highlighted: true });
        } else {
          sendResponse({ highlighted: false });
        }
        return true;
      }

      return false;
    });
  }

  /**
   * Display a non-intrusive floating toast notification on the Contineo webpage
   */
  function showInPageToast(count, queuedOffline = false, errorMsg = null, customSuccessMsg = null) {
    if (typeof document === 'undefined') return;

    const existing = document.getElementById('contineo-autosync-toast');
    if (existing) existing.remove();

    const isError = Boolean(errorMsg);
    const borderColor = isError ? '#ef4444' : (queuedOffline ? '#f59e0b' : '#10b981');
    const titleColor = isError ? '#f87171' : (queuedOffline ? '#fbbf24' : '#34d399');

    const toast = document.createElement('div');
    toast.id = 'contineo-autosync-toast';
    toast.style.cssText = `
      position: fixed;
      top: 18px;
      right: 18px;
      z-index: 2147483647;
      display: flex;
      align-items: center;
      gap: 12px;
      background: #0f172a;
      color: #f8fafc;
      border: 1px solid ${borderColor};
      border-radius: 10px;
      padding: 11px 16px;
      box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.4), 0 8px 10px -6px rgba(0, 0, 0, 0.3);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 13px;
      line-height: 1.4;
      transform: translateX(120%);
      transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.3s ease;
      opacity: 0;
      pointer-events: auto;
    `;

    const icon = isError ? '⚠️' : (queuedOffline ? '⏳' : '⚡');
    const title = isError
      ? 'Auto-Sync Failed'
      : (customSuccessMsg ? 'Extension Connected' : (queuedOffline ? 'Attendance Queued Offline' : 'Attendance Auto-Synced'));
    const subtext = isError
      ? errorMsg
      : (customSuccessMsg
        ? customSuccessMsg
        : (queuedOffline
          ? `${count} students stored locally. Will upload when back online.`
          : `${count} students updated on BITM Attendance Tracker.`));

    toast.innerHTML = `
      <div style="font-size: 18px; line-height: 1;">${icon}</div>
      <div style="display: flex; flex-direction: column; gap: 2px;">
        <div style="font-weight: 700; color: ${titleColor}; font-size: 12px; letter-spacing: 0.3px;">${title}</div>
        <div style="color: #94a3b8; font-size: 11px;">${subtext}</div>
      </div>
      <button id="contineo-autosync-close" style="
        background: transparent;
        border: none;
        color: #64748b;
        cursor: pointer;
        font-size: 16px;
        padding: 0 4px;
        margin-left: 6px;
        line-height: 1;
      ">&times;</button>
    `;

    document.body.appendChild(toast);

    requestAnimationFrame(() => {
      toast.style.transform = 'translateX(0)';
      toast.style.opacity = '1';
    });

    function dismissToast(el) {
      if (!el) return;
      el.style.transform = 'translateX(120%)';
      el.style.opacity = '0';
      setTimeout(() => {
        if (el && el.parentNode) el.parentNode.removeChild(el);
      }, 350);
    }

    const closeBtn = toast.querySelector('#contineo-autosync-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => dismissToast(toast));
    }

    setTimeout(() => dismissToast(toast), 4500);
  }

  /**
   * Display a non-intrusive floating manual sync button on the Contineo webpage
   * when automatic sync is disabled, allowing the proctor to click-to-sync directly on-page.
   */
  function showManualFloatingSyncButton(count) {
    if (typeof document === 'undefined') return;
    const existing = document.getElementById('contineo-floating-manual-btn');
    if (existing) return;

    const btn = document.createElement('div');
    btn.id = 'contineo-floating-manual-btn';
    btn.style.cssText = `
      position: fixed;
      bottom: 24px;
      right: 24px;
      z-index: 2147483646;
      display: flex;
      align-items: center;
      gap: 8px;
      background: #0f172a;
      color: #f8fafc;
      border: 1px solid #3b82f6;
      border-radius: 9999px;
      padding: 10px 18px;
      box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(59, 130, 246, 0.2);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      user-select: none;
    `;
    btn.innerHTML = `
      <span style="font-size: 15px; color: #60a5fa;">⚡</span>
      <span>Manual Sync (${count} students)</span>
      <span style="font-size: 10px; background: rgba(59, 130, 246, 0.2); color: #93c5fd; padding: 2px 6px; border-radius: 4px; font-weight: 700; margin-left: 2px;">CLICK TO PUSH</span>
    `;

    btn.addEventListener('mouseenter', () => {
      btn.style.background = '#1e293b';
      btn.style.borderColor = '#60a5fa';
      btn.style.transform = 'translateY(-2px)';
      btn.style.boxShadow = '0 12px 28px -5px rgba(37, 99, 235, 0.3)';
    });

    btn.addEventListener('mouseleave', () => {
      btn.style.background = '#0f172a';
      btn.style.borderColor = '#3b82f6';
      btn.style.transform = 'translateY(0)';
      btn.style.boxShadow = '0 10px 25px -5px rgba(0, 0, 0, 0.4)';
    });

    btn.addEventListener('click', () => {
      btn.innerHTML = `<span style="font-size: 15px;">⏳</span><span>Syncing attendance...</span>`;
      btn.style.pointerEvents = 'none';
      const report = extractAllStudents(document);
      chrome.runtime.sendMessage({
        action: 'AUTO_DETECTED_PAGE_SYNC',
        report
      }, (res) => {
        btn.remove();
        if (chrome.runtime.lastError) {
          showInPageToast(0, false, chrome.runtime.lastError.message);
          return;
        }
        if (res && res.success) {
          showInPageToast(res.count, res.queuedOffline);
        } else {
          showInPageToast(0, false, (res && res.error) || 'Failed to sync attendance');
        }
      });
    });

    document.body.appendChild(btn);
  }

  /**
   * Only auto-sync on Contineo portals, test fixtures, or local HTML files
   * (avoid re-scraping the attendance tracker web dashboard itself).
   */
  function isContineoSyncEligiblePage() {
    if (typeof window === 'undefined' || !window.location) return false;
    const href = window.location.href || '';
    const protocol = window.location.protocol || '';
    return (
      href.includes('contineo.in') ||
      href.includes('contineo-sims-fixture') ||
      href.includes('/fixture') ||
      protocol === 'file:'
    );
  }

  /**
   * Determine if the current page is likely an authenticated Contineo page
   * (not a login screen).
   */
  function isLikelyLoggedInPortalPage() {
    if (typeof window === 'undefined' || !window.location) return false;
    const href = (window.location.href || '').toLowerCase();
    if (href.includes('login') || href.includes('signin') || href.includes('auth')) return false;
    const passwordInput = document.querySelector('input[type="password"]');
    if (passwordInput && passwordInput.offsetParent !== null) return false;
    return true;
  }

  /**
   * Locate the Counselling / Attendance page URL from saved storage or top navigation links.
   */
  function findAttendancePageUrl(rememberedUrl) {
    try {
      const origin = window.location.origin;

      // Prefer an explicit saved/configured same-origin URL if valid
      if (rememberedUrl) {
        try {
          const parsed = new URL(rememberedUrl, window.location.href);
          if (parsed.origin === origin && parsed.href !== window.location.href) {
            return parsed.href;
          }
        } catch (e) {}
      }

      // Scan page links for Counselling / Attendance tab (top nav / header links prioritized)
      const links = Array.from(document.querySelectorAll('a[href]'));
      const candidates = [];

      for (const link of links) {
        const rawHref = (link.getAttribute('href') || '').trim();
        if (!rawHref || rawHref.startsWith('#') || rawHref.toLowerCase().startsWith('javascript:')) continue;

        let resolvedUrl;
        try {
          resolvedUrl = new URL(rawHref, window.location.href);
        } catch (e) {
          continue;
        }

        if (resolvedUrl.origin !== origin) continue;
        if (resolvedUrl.href === window.location.href) continue;

        const lowerHref = resolvedUrl.href.toLowerCase();
        const lowerText = (getNodeText(link) || '').toLowerCase().trim();
        if (lowerHref.includes('logout') || lowerText.includes('logout') || lowerText.includes('sign out')) continue;

        let score = 0;
        if (lowerText.includes('counselling') || lowerText.includes('counseling')) score += 10;
        if (lowerHref.includes('counselling') || lowerHref.includes('counseling')) score += 8;
        if (lowerText.includes('attendance')) score += 6;
        if (lowerHref.includes('attendance')) score += 5;
        if (lowerText.includes('mentee') || lowerText.includes('proctor')) score += 3;

        if (score > 0) {
          if (link.closest('header, nav, .navbar, .nav, .top-header, .menu')) {
            score += 4;
          }
          candidates.push({ url: resolvedUrl.href, score });
        }
      }

      candidates.sort((a, b) => b.score - a.score);
      return candidates.length > 0 ? candidates[0].url : null;
    } catch (e) {
      return null;
    }
  }

  let isBackgroundFetching = false;
  const PORTAL_FETCH_COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes

  /**
   * Automatically fetch the Counselling / Attendance page in the background when the
   * proctor opens their Contineo dashboard (no need to click into Counselling manually).
   */
  async function tryBackgroundPortalSync(stored) {
    if (isBackgroundFetching) return;
    if (typeof window === 'undefined' || window.self !== window.top) return;
    if (window.location.protocol === 'file:') return;
    if (!isLikelyLoggedInPortalPage()) return;

    const now = Date.now();
    const lastFetch = Number(stored.lastPortalFetchTimestamp || 0);
    if (now - lastFetch < PORTAL_FETCH_COOLDOWN_MS) return;

    const targetUrl = findAttendancePageUrl(stored.rememberedAttendanceUrl);
    if (!targetUrl) return;

    isBackgroundFetching = true;
    try {
      console.log(`[Contineo Extension] Portal dashboard detected. Background-fetching Counselling page: ${targetUrl}`);
      const res = await fetch(targetUrl, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store'
      });

      if (!res.ok) {
        console.warn(`[Contineo Extension] Background fetch returned HTTP ${res.status}`);
        return;
      }

      // Abort if server redirected back to login page
      const finalUrl = (res.url || '').toLowerCase();
      if (finalUrl.includes('login') || finalUrl.includes('signin')) {
        console.log('[Contineo Extension] Background fetch redirected to login; waiting for proctor sign-in.');
        return;
      }

      const html = await res.text();
      if (typeof DOMParser === 'undefined') return;
      const parsedDoc = new DOMParser().parseFromString(html, 'text/html');
      const report = extractAllStudents(parsedDoc);
      report.url = res.url || targetUrl;

      await chrome.storage.local.set({ lastPortalFetchTimestamp: now });

      if (!report.students || report.students.length === 0) {
        console.log('[Contineo Extension] Background HTML fetch found 0 student tables.');
        if (stored.backgroundTabFallbackEnabled) {
          chrome.runtime.sendMessage({
            action: 'REQUEST_BACKGROUND_TAB_SYNC',
            targetUrl: res.url || targetUrl
          }, (tabRes) => {
            if (chrome.runtime.lastError) return;
            if (tabRes && tabRes.success) {
              showInPageToast(tabRes.count, tabRes.queuedOffline);
            }
          });
        }
        return;
      }

      await chrome.storage.local.set({ rememberedAttendanceUrl: res.url || targetUrl });

      isAutoSyncing = true;
      chrome.runtime.sendMessage({
        action: 'AUTO_DETECTED_PAGE_SYNC',
        report
      }, (syncRes) => {
        isAutoSyncing = false;
        if (chrome.runtime.lastError) {
          console.warn('[Contineo Extension] Background auto-sync message error:', chrome.runtime.lastError.message);
          return;
        }
        if (syncRes && syncRes.success) {
          showInPageToast(syncRes.count, syncRes.queuedOffline);
        } else if (syncRes && syncRes.error) {
          showInPageToast(0, false, syncRes.error);
        }
      });
    } catch (err) {
      console.warn('[Contineo Extension] Background Counselling fetch skipped:', err.message);
    } finally {
      isBackgroundFetching = false;
    }
  }

  /**
   * Automatic Detection & Auto-Sync Engine
   * Fires on page load / DOM mutation when student attendance tables are present,
   * or silently fetches the Counselling page when on any logged-in Contineo dashboard.
   */
  let isAutoSyncing = false;

  async function checkAndAutoSync() {
    if (isAutoSyncing) return;
    if (!isContineoSyncEligiblePage()) return;
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;

    try {
      const stored = await chrome.storage.local.get([
        'pageAutoSyncEnabled',
        'rememberedAttendanceUrl',
        'lastPortalFetchTimestamp',
        'backgroundTabFallbackEnabled'
      ]);
      
      // If Auto-Sync is OFF, offer the in-page Manual Sync button instead
      if (stored.pageAutoSyncEnabled === false) {
        const report = extractAllStudents(document);
        if (report.students && report.students.length > 0) {
          showManualFloatingSyncButton(report.students.length);
        }
        return;
      }

      // If Auto-Sync is ON, remove any manual floating button
      const existingManualBtn = document.getElementById('contineo-floating-manual-btn');
      if (existingManualBtn) existingManualBtn.remove();

      const report = extractAllStudents(document);
      if (!report.students || report.students.length === 0) {
        // Not directly on the Counselling attendance page — silently fetch it in background
        await tryBackgroundPortalSync(stored);
        return;
      }

      // Save this URL so future dashboard visits know exactly where to fetch from
      if (typeof window !== 'undefined' && window.location?.href && window.location.protocol !== 'file:') {
        if (stored.rememberedAttendanceUrl !== window.location.href) {
          await chrome.storage.local.set({ rememberedAttendanceUrl: window.location.href });
        }
      }

      // Fingerprint based on student count, USNs, and attendance values
      const signature = `${report.students.length}_` + 
        report.students.slice(0, 10).map(s => `${s.usn}:${s.overallPercentage}:${s.subjects?.length}`).join(';');
      
      let lastSignature = null;
      let lastTime = 0;
      try {
        lastSignature = sessionStorage.getItem('contineo_autosync_sig');
        lastTime = parseInt(sessionStorage.getItem('contineo_autosync_time') || '0', 10);
      } catch (e) {
        // sessionStorage restricted in some frames
      }

      const now = Date.now();
      // Skip if identical data was synced within the last 3 minutes
      if (lastSignature === signature && (now - lastTime) < 180000) {
        return;
      }

      isAutoSyncing = true;
      console.log(`[Contineo Extension] Auto-detected attendance page with ${report.students.length} students. Syncing...`);

      chrome.runtime.sendMessage({
        action: 'AUTO_DETECTED_PAGE_SYNC',
        report
      }, (res) => {
        isAutoSyncing = false;
        if (chrome.runtime.lastError) {
          console.warn('[Contineo Extension] Auto-sync message error:', chrome.runtime.lastError.message);
          return;
        }

        if (res && res.success) {
          if (!res.queuedOffline) {
            try {
              sessionStorage.setItem('contineo_autosync_sig', signature);
              sessionStorage.setItem('contineo_autosync_time', now.toString());
            } catch (e) {}
          }
          showInPageToast(res.count, res.queuedOffline);
        } else if (res && res.error) {
          console.warn('[Contineo Extension] Auto-sync rejected:', res.error);
          showInPageToast(0, false, res.error);
        }
      });
    } catch (err) {
      isAutoSyncing = false;
      console.warn('[Contineo Extension] Auto-detect error:', err);
    }
  }

  // React immediately when Auto-Sync toggle is changed in popup
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes.pageAutoSyncEnabled) {
        if (changes.pageAutoSyncEnabled.newValue !== false) {
          try {
            sessionStorage.removeItem('contineo_autosync_sig');
            sessionStorage.removeItem('contineo_autosync_time');
          } catch (e) {}
          chrome.storage.local.remove(['lastPortalFetchTimestamp']).catch(() => {});
        }
        checkAndAutoSync();
      }
    });
  }

  // Trigger auto-detection on page load and SPA DOM mutations
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => setTimeout(checkAndAutoSync, 800));
    } else {
      setTimeout(checkAndAutoSync, 800);
    }

    let mutationDebounce = null;
    const observer = new MutationObserver(() => {
      if (mutationDebounce) clearTimeout(mutationDebounce);
      mutationDebounce = setTimeout(() => {
        checkAndAutoSync();
      }, 1500);
    });

    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    } else {
      document.addEventListener('DOMContentLoaded', () => {
        if (document.body) observer.observe(document.body, { childList: true, subtree: true });
      });
    }
  }

  // Auto-Connect Bridge: receive personal sync key automatically from the web portal
  if (typeof window !== 'undefined' && typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    window.addEventListener('message', async (event) => {
      if (event.source !== window) return;
      const data = event.data;
      if (!data || data.type !== 'CONTINEO_EXTENSION_AUTOCONNECT' || !data.syncKey) return;

      const trustedOrigins = new Set([
        'https://conti-attnd.vercel.app',
        'http://localhost:5173',
        'http://localhost:10000',
        'http://127.0.0.1:5173',
        'http://127.0.0.1:10000'
      ]);

      try {
        const stored = await chrome.storage.local.get(['backendUrl']);
        if (stored.backendUrl) {
          trustedOrigins.add(new URL(stored.backendUrl).origin);
        }
      } catch (e) {}

      if (!trustedOrigins.has(event.origin)) {
        console.warn('[Contineo Extension] Ignored Auto-Connect message from untrusted origin:', event.origin);
        return;
      }

      chrome.runtime.sendMessage(
        {
          action: 'AUTO_CONNECT_PROCTOR',
          backendUrl: data.backendUrl || event.origin,
          syncKey: data.syncKey,
          proctorName: data.proctorName || ''
        },
        (res) => {
          if (chrome.runtime.lastError) return;
          if (res && res.success) {
            showInPageToast(0, false, null, `Connected as ${res.name || res.proctorId}`);
          } else if (res && res.error) {
            showInPageToast(0, false, res.error);
          }
        }
      );
    });
  }

  // Node.js test environment export
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      extractAllStudents,
      isAttendanceTable,
      parseStudentFromTableContext,
      parseAttendanceRows
    };
  }
})();
