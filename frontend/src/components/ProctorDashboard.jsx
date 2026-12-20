import React, { useState, useEffect } from 'react';
import {
  Users,
  History,
  FileSpreadsheet,
  Search,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Eye,
  ShieldCheck,
  AlertCircle,
  PlugZap,
  Copy,
  Check,
  X
} from 'lucide-react';

export default function ProctorDashboard({ onSelectStudent, proctorToken, proctorProfile, onRequireAuth, onNotify }) {
  const [roster, setRoster] = useState([]);
  const [imports, setImports] = useState([]);
  const [proctorMeta, setProctorMeta] = useState(proctorProfile || null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [activeTab, setActiveTab] = useState('roster');
  const [connectingExt, setConnectingExt] = useState(false);
  const [newSyncKey, setNewSyncKey] = useState(null);
  const [copiedSyncKey, setCopiedSyncKey] = useState(false);

  useEffect(() => {
    loadProctorData();
  }, [proctorToken]);

  async function loadProctorData() {
    setLoading(true);
    try {
      if (!proctorToken) {
        onRequireAuth?.();
        return;
      }

      const authHeaders = {
        Authorization: `Bearer ${proctorToken}`
      };

      const [rosterRes, importsRes] = await Promise.all([
        fetch('/api/proctor/roster', { headers: authHeaders }).then(async (r) => {
          if (r.status === 401 || r.status === 403) throw new Error('AUTH_REQUIRED');
          return r.json();
        }),
        fetch('/api/proctor/imports', { headers: authHeaders }).then(async (r) => {
          if (r.status === 401 || r.status === 403) throw new Error('AUTH_REQUIRED');
          return r.json();
        })
      ]);

      if (rosterRes.roster) setRoster(rosterRes.roster);
      if (rosterRes.proctorId) {
        setProctorMeta({
          proctorId: rosterRes.proctorId,
          name: rosterRes.proctorName || proctorProfile?.name || rosterRes.proctorId
        });
      }
      if (importsRes.imports) setImports(importsRes.imports);
    } catch (err) {
      console.error('Failed to load proctor data:', err);
      if (err.message === 'AUTH_REQUIRED') {
        onRequireAuth?.();
      }
    } finally {
      setLoading(false);
    }
  }

  const filteredRoster = roster.filter((st) => {
    const matchesSearch =
      st.name.toLowerCase().includes(search.toLowerCase()) ||
      st.usn.toLowerCase().includes(search.toLowerCase());
    if (!matchesSearch) return false;
    if (statusFilter === 'SAFE') return st.all_courses_safe;
    if (statusFilter === 'SHORTAGE') return st.status !== 'NO_DATA' && !st.all_courses_safe;
    return true;
  });

  const allSafeCount = roster.filter((s) => s.all_courses_safe).length;
  const shortageCount = roster.filter((s) => s.status !== 'NO_DATA' && !s.all_courses_safe).length;

  const exportCSV = () => {
    const headers = 'USN,Name,Semester,Course_Standing,Shortage_Courses_Count,Shortage_Subjects_List\n';
    const rows = roster
      .map((s) => {
        const shortageList = (s.shortage_subjects || [])
          .map((sub) => `${sub.course_code}: ${sub.percentage}%`)
          .join('; ');
        return `"${s.usn}","${s.name}","${s.semester}","${s.all_courses_safe ? 'ALL_SAFE' : 'HAS_SHORTAGE'}",${s.shortage_count || 0},"${shortageList || 'None'}"`;
      })
      .join('\n');

    const blob = new Blob([headers + rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BITM_Course_Attendance_Report_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    onNotify?.('Exported course attendance roster to CSV');
  };

  const handleConnectExtension = async () => {
    setConnectingExt(true);
    try {
      const res = await fetch('/api/proctor/regenerate-sync-key', {
        method: 'POST',
        headers: { Authorization: `Bearer ${proctorToken}` }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.syncKey) {
        throw new Error(data.error || 'Could not connect extension.');
      }

      window.postMessage(
        {
          type: 'CONTINEO_EXTENSION_AUTOCONNECT',
          backendUrl: window.location.origin,
          syncKey: data.syncKey,
          proctorId: data.proctorId,
          proctorName: data.name
        },
        window.location.origin
      );

      setNewSyncKey(data.syncKey);
      onNotify?.('Extension connect signal sent! Sync key rotated.');
    } catch (err) {
      onNotify?.(err.message, 'error');
    } finally {
      setConnectingExt(false);
    }
  };

  const handleCopySyncKey = () => {
    if (!newSyncKey) return;
    navigator.clipboard.writeText(newSyncKey);
    setCopiedSyncKey(true);
    onNotify?.('Personal sync key copied');
    setTimeout(() => setCopiedSyncKey(false), 2000);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5 pb-10">
      {/* Proctor Pass Header */}
      <section className="rounded-3xl bg-pass text-pass-text border border-white/10 p-5 sm:p-7 shadow-pass flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <span className="font-mono text-[11px] text-white/75 uppercase tracking-wider">
              {proctorMeta?.name || 'Faculty counselling roster'}
            </span>
            {proctorMeta?.proctorId && (
              <>
                <span className="text-white/40">•</span>
                <span className="font-mono text-[11px] text-white/75">{proctorMeta.proctorId}</span>
              </>
            )}
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Proctor Administration Ledger
          </h1>
          <p className="text-xs text-white/75 mt-1">
            Ballari Institute of Technology &amp; Management • Per-Course 85% Compliance
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleConnectExtension}
            disabled={connectingExt}
            className="flex items-center gap-1.5 h-9 px-3.5 bg-white/10 hover:bg-white/20 disabled:opacity-60 text-white text-xs font-medium rounded-full border border-white/15 transition-colors"
          >
            <PlugZap className="size-3.5" aria-hidden="true" />
            <span>{connectingExt ? 'Connecting...' : 'Connect Extension'}</span>
          </button>

          <button
            type="button"
            onClick={exportCSV}
            className="flex items-center gap-2 h-9 px-3.5 bg-white/10 hover:bg-white/20 text-white text-xs font-medium rounded-full border border-white/15 transition-colors"
          >
            <FileSpreadsheet className="size-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </button>

          <a
            href="/fixture"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2 h-9 px-3.5 bg-[#E6F2EC] text-[#18221D] text-xs font-semibold rounded-full hover:opacity-95 transition-opacity"
          >
            <ExternalLink className="size-3.5" aria-hidden="true" />
            <span>Simulator</span>
          </a>
        </div>
      </section>

      {/* Fallback Sync Key Banner after Connect Extension */}
      {newSyncKey && (
        <div className="rounded-2xl bg-paper border border-sage/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-sage">Extension Auto-Connect Sent</p>
            <p className="text-[11px] text-ink-soft mt-0.5">
              If your extension wasn’t open yet, paste this personal sync key in Settings:
            </p>
            <p className="font-mono text-xs text-ink break-all mt-1 select-all">{newSyncKey}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopySyncKey}
              className="h-8 px-3 rounded-full bg-sage-soft text-sage text-xs font-semibold inline-flex items-center gap-1"
            >
              {copiedSyncKey ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              <span>{copiedSyncKey ? 'Copied' : 'Copy Key'}</span>
            </button>
            <button
              type="button"
              onClick={() => setNewSyncKey(null)}
              className="size-8 rounded-full bg-stone text-ink-soft hover:text-ink flex items-center justify-center"
              aria-label="Dismiss sync key banner"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Cohort Stats */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3" aria-label="Cohort statistics">
        <div className="bg-paper border border-hairline p-4 rounded-2xl">
          <div className="flex justify-between items-center text-ink-soft text-xs mb-1">
            <span>Enrolled cohort</span>
            <Users className="size-4 text-ink-soft" aria-hidden="true" />
          </div>
          <div className="font-serif text-2xl font-bold text-ink font-tabular">{roster.length}</div>
          <div className="text-[11px] text-ink-soft mt-0.5">Verified via SIMS</div>
        </div>

        <div className="bg-paper border border-hairline p-4 rounded-2xl">
          <div className="flex justify-between items-center text-ink-soft text-xs mb-1">
            <span>All safe (85%+)</span>
            <CheckCircle2 className="size-4 text-sage" aria-hidden="true" />
          </div>
          <div className="font-serif text-2xl font-bold text-sage font-tabular">{allSafeCount}</div>
          <div className="text-[11px] text-ink-soft mt-0.5">Zero shortage</div>
        </div>

        <div className="bg-ochre-soft border border-ochre/30 p-4 rounded-2xl">
          <div className="flex justify-between items-center text-ochre text-xs mb-1">
            <span>With shortage</span>
            <AlertCircle className="size-4 text-ochre" aria-hidden="true" />
          </div>
          <div className="font-serif text-2xl font-bold text-ochre font-tabular">{shortageCount}</div>
          <div className="text-[11px] text-ochre/80 mt-0.5">At least 1 course &lt;85%</div>
        </div>

        <div className="bg-paper border border-hairline p-4 rounded-2xl">
          <div className="flex justify-between items-center text-ink-soft text-xs mb-1">
            <span>Evaluation rule</span>
            <ShieldCheck className="size-4 text-ink-soft" aria-hidden="true" />
          </div>
          <div className="font-serif text-2xl font-bold text-ink">85% Min</div>
          <div className="text-[11px] text-ink-soft mt-0.5">Per individual course</div>
        </div>
      </section>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 bg-paper p-1 rounded-full border border-hairline w-fit" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'roster'}
          onClick={() => setActiveTab('roster')}
          className={`flex items-center gap-2 px-4 h-8 rounded-full text-xs font-medium transition-colors ${
            activeTab === 'roster' ? 'bg-ink text-paper' : 'text-ink-soft hover:text-ink'
          }`}
        >
          <Users className="size-3.5" aria-hidden="true" />
          <span>Roster ({roster.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'imports'}
          onClick={() => setActiveTab('imports')}
          className={`flex items-center gap-2 px-4 h-8 rounded-full text-xs font-medium transition-colors ${
            activeTab === 'imports' ? 'bg-ink text-paper' : 'text-ink-soft hover:text-ink'
          }`}
        >
          <History className="size-3.5" aria-hidden="true" />
          <span>Audit log ({imports.length})</span>
        </button>
      </div>

      {/* Roster Tab View */}
      {activeTab === 'roster' && (
        <section className="bg-paper border border-hairline rounded-3xl overflow-hidden shadow-card" aria-label="Student roster">
          <div className="p-4 border-b border-hairline flex flex-col sm:flex-row gap-3 justify-between items-center">
            <div className="relative w-full sm:w-80">
              <Search className="size-4 text-ink-soft absolute left-3 top-2.5" aria-hidden="true" />
              <label htmlFor="roster-search" className="sr-only">Search student by name or USN</label>
              <input
                id="roster-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student by name or USN..."
                className="w-full bg-stone border border-hairline rounded-full pl-9 pr-3 h-9 text-xs text-ink placeholder:text-ink-soft/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-ink font-mono"
              />
            </div>

            <div className="flex items-center gap-1 bg-stone p-1 rounded-full border border-hairline w-full sm:w-auto" role="group" aria-label="Roster filters">
              {[
                { id: 'ALL', label: `All (${roster.length})` },
                { id: 'SAFE', label: `Safe (${allSafeCount})` },
                { id: 'SHORTAGE', label: `Shortage (${shortageCount})` }
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStatusFilter(st.id)}
                  className={`flex-1 sm:flex-none h-7 px-3 rounded-full text-xs font-medium transition-colors ${
                    statusFilter === st.id
                      ? 'bg-paper text-ink shadow-sm border border-hairline'
                      : 'text-ink-soft hover:text-ink'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone/70 text-ink-soft font-medium uppercase tracking-wider border-b border-hairline">
                <tr>
                  <th scope="col" className="py-3 px-4">USN</th>
                  <th scope="col" className="py-3 px-4">Student name</th>
                  <th scope="col" className="py-3 px-4">Sem</th>
                  <th scope="col" className="py-3 px-4">Standing</th>
                  <th scope="col" className="py-3 px-4">Shortage (&lt;85%)</th>
                  <th scope="col" className="py-3 px-4 text-right">Dossier</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline font-medium">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-ink-soft">
                      Loading proctor roster...
                    </td>
                  </tr>
                ) : filteredRoster.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-ink-soft">
                      No students match criteria.
                    </td>
                  </tr>
                ) : (
                  filteredRoster.map((st) => (
                    <tr key={st.usn} className="hover:bg-stone/50 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-semibold text-ink">{st.usn}</td>
                      <td className="py-3.5 px-4 text-ink font-medium">{st.name}</td>
                      <td className="py-3.5 px-4 text-ink-soft font-mono">{st.semester}</td>
                      <td className="py-3.5 px-4">
                        {st.status === 'NO_DATA' || st.total_subjects === 0 ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-stone text-ink-soft border border-hairline">
                            No data
                          </span>
                        ) : st.all_courses_safe ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sage-soft text-sage">
                            <CheckCircle2 className="size-3 shrink-0" aria-hidden="true" />
                            <span>All safe</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-ochre-soft text-ochre border border-ochre/20">
                            <AlertTriangle className="size-3 shrink-0" aria-hidden="true" />
                            <span>{st.shortage_count} shortage</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        {st.all_courses_safe ? (
                          <span className="text-xs text-ink-soft font-normal">None</span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5 max-w-sm">
                            {(st.shortage_subjects || []).map((sub, i) => (
                              <span
                                key={i}
                                className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold px-2 py-0.5 rounded-full bg-ochre-soft text-ochre border border-ochre/20"
                              >
                                <span>{sub.course_code}:</span>
                                <span className="font-tabular">{sub.percentage}%</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onSelectStudent(st.usn)}
                          className="size-8 hover:bg-stone text-ink-soft hover:text-ink rounded-full transition-colors inline-flex items-center justify-center"
                          title={`Inspect attendance record for ${st.name}`}
                          aria-label={`Inspect attendance record for ${st.name}`}
                        >
                          <Eye className="size-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Imports Tab View */}
      {activeTab === 'imports' && (
        <section className="bg-paper border border-hairline rounded-3xl p-5 sm:p-6 shadow-card" aria-label="Audit log">
          <h2 className="font-serif text-lg font-semibold text-ink mb-1">Extraction audit trail</h2>
          <p className="text-xs text-ink-soft mb-4">
            Log of sync actions triggered via Contineo Attendance Collector
          </p>

          <div className="space-y-2.5">
            {imports.map((imp, idx) => (
              <div
                key={imp.id || idx}
                className="bg-stone border border-hairline rounded-2xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-ink">{imp.id}</span>
                    <span className="text-[11px] font-semibold bg-sage-soft text-sage px-2 py-0.5 rounded-full">
                      {imp.status}
                    </span>
                  </div>
                  <div className="text-xs text-ink-soft mt-1">
                    Proctor: <strong className="text-ink">{imp.proctor_id}</strong> • Period:{' '}
                    <strong className="text-ink">{imp.academic_period}</strong>
                  </div>
                </div>

                <div className="flex items-center gap-6 text-xs text-right">
                  <div>
                    <div className="text-ink-soft">Records</div>
                    <div className="text-sm font-semibold text-ink font-mono font-tabular">
                      {imp.successful_records} / {imp.total_students}
                    </div>
                  </div>
                  <div>
                    <div className="text-ink-soft">Timestamp</div>
                    <div className="font-mono text-ink-soft">
                      {new Date(imp.imported_at).toLocaleString()}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
