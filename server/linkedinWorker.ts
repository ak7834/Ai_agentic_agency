// import * as XLSX from 'xlsx';
// import type { LinkedInExtractionJob, LinkedInRecord } from '../src/types';
// import { extractLinkedInBatch } from './gemini';
// import { titanStore } from './store';

// const BATCH_INTERVAL_MS = 14_000;

// class LinkedInContinuousWorker {
//   private timers = new Map<string, ReturnType<typeof setTimeout>>();
//   private inFlight = new Set<string>();

//   /** Resume any jobs that were still Running before a server restart */
//   public bootResumeRunningJobs(): void {
//     const state = titanStore.getRawState();
//     for (const job of state.linkedinJobs || []) {
//       if (job.status === 'Running') {
//         const remaining = new Date(job.endsAt).getTime() - Date.now();
//         if (remaining <= 0) {
//           titanStore.setLinkedInJobStatus(
//             job.assignedToId,
//             job.id,
//             'Completed',
//             'Assigned work duration finished. Final Excel workbook ready for download.'
//           );
//         } else {
//           this.scheduleNext(job.id, 1500);
//         }
//       }
//     }
//   }

//   public startJob(jobId: string): void {
//     this.clearTimer(jobId);
//     // Run the very first batch immediately so the user sees live extracted records quickly
//     void this.executeBatch(jobId, true);
//   }

//   public pauseJob(actorId: string, jobId: string): LinkedInExtractionJob | null {
//     this.clearTimer(jobId);
//     return titanStore.setLinkedInJobStatus(
//       actorId,
//       jobId,
//       'Paused',
//       'Paused continuous extraction. Click Resume to continue remaining work timer.'
//     );
//   }

//   public resumeJob(actorId: string, jobId: string): LinkedInExtractionJob | null {
//     const job = titanStore.setLinkedInJobStatus(
//       actorId,
//       jobId,
//       'Running',
//       'Resumed continuous LinkedIn extraction.'
//     );
//     if (job) {
//       this.startJob(jobId);
//     }
//     return job;
//   }

//   public stopJob(actorId: string, jobId: string): LinkedInExtractionJob | null {
//     this.clearTimer(jobId);
//     return titanStore.setLinkedInJobStatus(
//       actorId,
//       jobId,
//       'Stopped',
//       'Stopped early by user. All collected LinkedIn records are ready in Excel format.'
//     );
//   }

//   public cancelJobTimer(jobId: string): void {
//     this.clearTimer(jobId);
//   }

//   public async triggerImmediateBatch(jobId: string): Promise<{ ok: boolean; error?: string }> {
//     const job = titanStore.getLinkedInJob(jobId);
//     if (!job) return { ok: false, error: 'Job not found.' };
//     if (this.inFlight.has(jobId)) {
//       return { ok: false, error: 'A batch is already running for this employee right now.' };
//     }
//     const err = await this.executeBatch(jobId, false);
//     return err ? { ok: false, error: err } : { ok: true };
//   }

//   private clearTimer(jobId: string): void {
//     const t = this.timers.get(jobId);
//     if (t) {
//       clearTimeout(t);
//       this.timers.delete(jobId);
//     }
//   }

//   private scheduleNext(jobId: string, delayMs: number): void {
//     this.clearTimer(jobId);
//     const timer = setTimeout(() => {
//       this.timers.delete(jobId);
//       void this.executeBatch(jobId, true);
//     }, delayMs);
//     this.timers.set(jobId, timer);
//   }

//   private async executeBatch(jobId: string, continueLoop: boolean): Promise<string | null> {
//     if (this.inFlight.has(jobId)) return null;
//     const job = titanStore.getLinkedInJob(jobId);
//     if (!job) return 'Job not found.';

//     const state = titanStore.getRawState();
//     if (state.automationEmergencyStopped) {
//       this.clearTimer(jobId);
//       titanStore.setLinkedInJobStatus(
//         'OWNER',
//         jobId,
//         'Paused',
//         'Paused automatically because Desktop Automation Emergency Stop is active.'
//       );
//       return 'Emergency stop is active.';
//     }

//     const nowMs = Date.now();
//     const endsAtMs = new Date(job.endsAt).getTime();
//     if (continueLoop && job.status === 'Running' && nowMs >= endsAtMs) {
//       this.clearTimer(jobId);
//       titanStore.setLinkedInJobStatus(
//         job.assignedToId,
//         jobId,
//         'Completed',
//         `Assigned ${job.durationMinutes}-minute work window finished. Collected ${job.records.length} LinkedIn rows into Excel format.`
//       );
//       return null;
//     }

//     const assignee =
//       job.assignedToId === 'OWNER'
//         ? state.owner
//         : state.employees.find((e) => e.id === job.assignedToId);
//     if (!assignee || assignee.onLeave || assignee.accountDisabled) {
//       this.clearTimer(jobId);
//       titanStore.setLinkedInJobStatus(
//         'OWNER',
//         jobId,
//         'Paused',
//         'Paused because assigned employee is unavailable or on leave.'
//       );
//       return 'Assigned employee unavailable.';
//     }

//     this.inFlight.add(jobId);
//     const batchNumber = job.batchesCompleted + 1;
//     const startedBatchMs = Date.now();

//     try {
//       const existingKeys = job.records.map((r) => {
//         if (r.linkedinUrl) return r.linkedinUrl;
//         return Object.values(r.fields).slice(0, 2).join(' — ');
//       });

//       const batch = await extractLinkedInBatch({
//         employeeName: assignee.name,
//         employeeTitle: assignee.title,
//         dataType: job.dataType,
//         targetQuery: job.targetQuery,
//         location: job.location,
//         industry: job.industry,
//         excelColumns: job.excelColumns,
//         batchNumber,
//         existingKeys,
//       });

//       const collectedAt = new Date().toISOString();
//       const normalizedRecords: LinkedInRecord[] = batch.records.map((row, i) => ({
//         id: `REC-${job.id}-${batchNumber}-${i + 1}-${Date.now().toString().slice(-3)}`,
//         dataType: row.dataType,
//         fields: row.fields,
//         linkedinUrl: row.linkedinUrl,
//         sourceUrl: row.sourceUrl,
//         collectedAt,
//       }));

//       const elapsedHours = Math.max(
//         0.02,
//         (Date.now() - startedBatchMs + BATCH_INTERVAL_MS) / 3_600_000
//       );

//       titanStore.appendLinkedInBatch(jobId, {
//         records: normalizedRecords,
//         batchSummary: batch.batchSummary,
//         providerUsed: batch.providerUsed,
//         elapsedBatchHours: elapsedHours,
//       });

//       return null;
//     } catch (err) {
//       const msg = err instanceof Error ? err.message : 'LinkedIn extraction batch error.';
//       titanStore.logLinkedInJobEvent(jobId, `Batch #${batchNumber} error: ${msg}`, 'error');
//       return msg;
//     } finally {
//       this.inFlight.delete(jobId);
//       const refreshed = titanStore.getLinkedInJob(jobId);
//       if (continueLoop && refreshed && refreshed.status === 'Running') {
//         const remainingMs = new Date(refreshed.endsAt).getTime() - Date.now();
//         if (remainingMs <= 0) {
//           titanStore.setLinkedInJobStatus(
//             refreshed.assignedToId,
//             jobId,
//             'Completed',
//             `Assigned ${refreshed.durationMinutes}-minute work window finished. Collected ${refreshed.records.length} LinkedIn rows into Excel format.`
//           );
//         } else {
//           const nextDelay = Math.min(BATCH_INTERVAL_MS, Math.max(3000, remainingMs));
//           this.scheduleNext(jobId, nextDelay);
//         }
//       }
//     }
//   }
// }

// export const linkedinWorker = new LinkedInContinuousWorker();

// /** Generate a real formatted .xlsx Microsoft Excel Workbook buffer matching the user's exact columns */
// export function buildLinkedInWorkbookBuffer(job: LinkedInExtractionJob): Buffer {
//   const wb = XLSX.utils.book_new();

//   // Sheet 1: Primary LinkedIn Data mapped strictly to user's custom excelColumns
//   const rows = job.records.map((rec, idx) => {
//     const rowObj: Record<string, string | number> = { '#': idx + 1 };
//     for (const col of job.excelColumns) {
//       rowObj[col] = rec.fields[col] ?? '—';
//     }
//     if (!job.excelColumns.some((c) => c.toLowerCase().includes('linkedin'))) {
//       rowObj['LinkedIn URL'] = rec.linkedinUrl ?? '—';
//     }
//     if (!job.excelColumns.some((c) => c.toLowerCase().includes('source'))) {
//       rowObj['Verified Source'] = rec.sourceUrl ?? '—';
//     }
//     rowObj['Collected At'] = rec.collectedAt;
//     return rowObj;
//   });

//   const dataSheet =
//     rows.length > 0
//       ? XLSX.utils.json_to_sheet(rows)
//       : XLSX.utils.aoa_to_sheet([['#', ...job.excelColumns, 'Collected At']]);

//   // Set clean readable column widths
//   const headerKeys =
//     rows.length > 0 ? Object.keys(rows[0]) : ['#', ...job.excelColumns, 'Collected At'];
//   dataSheet['!cols'] = headerKeys.map((key) => ({
//     wch: key === '#' ? 5 : Math.min(44, Math.max(16, key.length + 8)),
//   }));
//   XLSX.utils.book_append_sheet(wb, dataSheet, 'LinkedIn Data');

//   // Sheet 2: Job Summary & Attribution
//   const summaryRows = [
//     { Field: 'Job ID', Value: job.id },
//     { Field: 'Job Title', Value: job.title },
//     { Field: 'Assigned Employee', Value: `${job.assignedToName} (${job.assignedToId})` },
//     { Field: 'LinkedIn Data Type', Value: job.dataType },
//     { Field: 'Target Query', Value: job.targetQuery },
//     { Field: 'Location', Value: job.location },
//     { Field: 'Industry', Value: job.industry },
//     { Field: 'Assigned Duration (min)', Value: String(job.durationMinutes) },
//     { Field: 'Status', Value: job.status },
//     { Field: 'Batches Completed', Value: String(job.batchesCompleted) },
//     { Field: 'Total Unique Records', Value: String(job.records.length) },
//     { Field: 'Extraction Provider', Value: job.providerUsed },
//     { Field: 'Started At', Value: job.startedAt },
//     { Field: 'Completed At', Value: job.completedAt ?? 'In Progress' },
//   ];
//   const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
//   summarySheet['!cols'] = [{ wch: 26 }, { wch: 56 }];
//   XLSX.utils.book_append_sheet(wb, summarySheet, 'Job Summary');

//   // Sheet 3: Activity Log
//   const logRows = job.logs.map((l) => ({
//     Timestamp: l.timestamp,
//     Level: l.level.toUpperCase(),
//     Message: l.message,
//   }));
//   const logSheet = XLSX.utils.json_to_sheet(
//     logRows.length > 0 ? logRows : [{ Timestamp: job.startedAt, Level: 'INFO', Message: 'Job initialized' }]
//   );
//   logSheet['!cols'] = [{ wch: 24 }, { wch: 10 }, { wch: 76 }];
//   XLSX.utils.book_append_sheet(wb, logSheet, 'Batch Logs');

//   return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
// }

// /** Generate clean RFC-4180 CSV matching the user's exact Excel columns */
// export function buildLinkedInCsv(job: LinkedInExtractionJob): string {
//   const cols = [...job.excelColumns];
//   if (!cols.some((c) => c.toLowerCase().includes('linkedin'))) cols.push('LinkedIn URL');
//   cols.push('Collected At');

//   const escape = (val: string) => {
//     const s = String(val ?? '');
//     if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
//     return s;
//   };

//   const lines = [cols.map(escape).join(',')];
//   for (const rec of job.records) {
//     const line = cols.map((col) => {
//       if (col === 'Collected At') return escape(rec.collectedAt);
//       if (col === 'LinkedIn URL' && !rec.fields[col]) return escape(rec.linkedinUrl ?? '');
//       return escape(rec.fields[col] ?? '');
//     });
//     lines.push(line.join(','));
//   }
//   return `\uFEFF${lines.join('\r\n')}`;
// }









import * as XLSX from 'xlsx';
import type { LinkedInExtractionJob, LinkedInRecord } from '../src/types';
import { extractLinkedInBatch } from './gemini';
import { titanStore } from './store';

const BATCH_INTERVAL_MS = 20_000;

class LinkedInContinuousWorker {
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private inFlight = new Set<string>();

  /** Resume any jobs that were still Running before a server restart */
  public bootResumeRunningJobs(): void {
    const state = titanStore.getRawState();
    for (const job of state.linkedinJobs || []) {
      if (job.status === 'Running') {
        const remaining = new Date(job.endsAt).getTime() - Date.now();
        if (remaining <= 0) {
          titanStore.setLinkedInJobStatus(
            job.assignedToId,
            job.id,
            'Completed',
            'Assigned work duration finished. Final Excel workbook ready for download.'
          );
        } else {
          this.scheduleNext(job.id, 1500);
        }
      }
    }
  }

  public startJob(jobId: string): void {
    this.clearTimer(jobId);
    void this.executeBatch(jobId, true);
  }

  public pauseJob(actorId: string, jobId: string): LinkedInExtractionJob | null {
    this.clearTimer(jobId);
    return titanStore.setLinkedInJobStatus(
      actorId,
      jobId,
      'Paused',
      'Paused continuous extraction. Click Resume to continue remaining work timer.'
    );
  }

  public resumeJob(actorId: string, jobId: string): LinkedInExtractionJob | null {
    const job = titanStore.setLinkedInJobStatus(
      actorId,
      jobId,
      'Running',
      'Resumed continuous LinkedIn extraction.'
    );
    if (job) {
      this.startJob(jobId);
    }
    return job;
  }

  public stopJob(actorId: string, jobId: string): LinkedInExtractionJob | null {
    this.clearTimer(jobId);
    return titanStore.setLinkedInJobStatus(
      actorId,
      jobId,
      'Stopped',
      'Stopped early by user. All collected LinkedIn records are ready in Excel format.'
    );
  }

  public cancelJobTimer(jobId: string): void {
    this.clearTimer(jobId);
  }

  public async triggerImmediateBatch(jobId: string): Promise<{ ok: boolean; error?: string }> {
    const job = titanStore.getLinkedInJob(jobId);
    if (!job) return { ok: false, error: 'Job not found.' };
    if (this.inFlight.has(jobId)) {
      return { ok: false, error: 'A batch is already running for this employee right now.' };
    }
    const err = await this.executeBatch(jobId, false);
    return err ? { ok: false, error: err } : { ok: true };
  }

  private clearTimer(jobId: string): void {
    const t = this.timers.get(jobId);
    if (t) {
      clearTimeout(t);
      this.timers.delete(jobId);
    }
  }

  private scheduleNext(jobId: string, delayMs: number): void {
    this.clearTimer(jobId);
    const timer = setTimeout(() => {
      this.timers.delete(jobId);
      void this.executeBatch(jobId, true);
    }, delayMs);
    this.timers.set(jobId, timer);
  }

  private async executeBatch(jobId: string, continueLoop: boolean): Promise<string | null> {
    if (this.inFlight.has(jobId)) return null;
    const job = titanStore.getLinkedInJob(jobId);
    if (!job) return 'Job not found.';

    const state = titanStore.getRawState();
    if (state.automationEmergencyStopped) {
      this.clearTimer(jobId);
      titanStore.setLinkedInJobStatus(
        'OWNER',
        jobId,
        'Paused',
        'Paused automatically because Desktop Automation Emergency Stop is active.'
      );
      return 'Emergency stop is active.';
    }

    const nowMs = Date.now();
    const endsAtMs = new Date(job.endsAt).getTime();
    if (continueLoop && job.status === 'Running' && nowMs >= endsAtMs) {
      this.clearTimer(jobId);
      titanStore.setLinkedInJobStatus(
        job.assignedToId,
        jobId,
        'Completed',
        `Assigned ${job.durationMinutes}-minute work window finished. Collected ${job.records.length} LinkedIn rows into Excel format.`
      );
      return null;
    }

    const assignee =
      job.assignedToId === 'OWNER'
        ? state.owner
        : state.employees.find((e) => e.id === job.assignedToId);
    if (!assignee || assignee.onLeave || assignee.accountDisabled) {
      this.clearTimer(jobId);
      titanStore.setLinkedInJobStatus(
        'OWNER',
        jobId,
        'Paused',
        'Paused because assigned employee is unavailable or on leave.'
      );
      return 'Assigned employee unavailable.';
    }

    this.inFlight.add(jobId);
    const batchNumber = job.batchesCompleted + 1;
    const startedBatchMs = Date.now();

    try {
      const existingKeys = job.records.map((r) => {
        if (r.linkedinUrl) return r.linkedinUrl;
        return Object.values(r.fields).slice(0, 2).join(' — ');
      });

      const batch = await extractLinkedInBatch({
        employeeName: assignee.name,
        employeeTitle: assignee.title,
        dataType: job.dataType,
        targetQuery: job.targetQuery,
        location: job.location,
        industry: job.industry,
        excelColumns: job.excelColumns,
        batchNumber,
        existingKeys,
      });

      const collectedAt = new Date().toISOString();
      const normalizedRecords: LinkedInRecord[] = batch.records.map((row, i) => ({
        id: `REC-${job.id}-${batchNumber}-${i + 1}-${Date.now().toString().slice(-3)}`,
        dataType: row.dataType,
        fields: row.fields,
        linkedinUrl: row.linkedinUrl,
        sourceUrl: row.sourceUrl,
        collectedAt,
      }));

      const elapsedHours = Math.max(
        0.02,
        (Date.now() - startedBatchMs + BATCH_INTERVAL_MS) / 3_600_000
      );

      titanStore.appendLinkedInBatch(jobId, {
        records: normalizedRecords,
        batchSummary: batch.batchSummary,
        providerUsed: batch.providerUsed,
        elapsedBatchHours: elapsedHours,
      });

      return null;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'LinkedIn extraction batch error.';
      titanStore.logLinkedInJobEvent(jobId, `Batch #${batchNumber} error: ${msg}`, 'error');
      return msg;
    } finally {
      this.inFlight.delete(jobId);
      const refreshed = titanStore.getLinkedInJob(jobId);
      if (continueLoop && refreshed && refreshed.status === 'Running') {
        const remainingMs = new Date(refreshed.endsAt).getTime() - Date.now();
        if (remainingMs <= 0) {
          titanStore.setLinkedInJobStatus(
            refreshed.assignedToId,
            jobId,
            'Completed',
            `Assigned ${refreshed.durationMinutes}-minute work window finished. Collected ${refreshed.records.length} LinkedIn rows into Excel format.`
          );
        } else {
          const nextDelay = Math.min(BATCH_INTERVAL_MS, Math.max(3000, remainingMs));
          this.scheduleNext(jobId, nextDelay);
        }
      }
    }
  }
}

export const linkedinWorker = new LinkedInContinuousWorker();

/** Generate a real formatted .xlsx Microsoft Excel Workbook buffer matching the user's exact columns */
export function buildLinkedInWorkbookBuffer(job: LinkedInExtractionJob): Buffer {
  const wb = XLSX.utils.book_new();

  const rows = job.records.map((rec, idx) => {
    const rowObj: Record<string, string | number> = { '#': idx + 1 };
    for (const col of job.excelColumns) {
      rowObj[col] = rec.fields[col] ?? '—';
    }
    if (!job.excelColumns.some((c) => c.toLowerCase().includes('linkedin'))) {
      rowObj['LinkedIn URL'] = rec.linkedinUrl ?? '—';
    }
    if (!job.excelColumns.some((c) => c.toLowerCase().includes('source'))) {
      rowObj['Verified Source'] = rec.sourceUrl ?? '—';
    }
    rowObj['Collected At'] = rec.collectedAt;
    return rowObj;
  });

  const dataSheet =
    rows.length > 0
      ? XLSX.utils.json_to_sheet(rows)
      : XLSX.utils.aoa_to_sheet([['#', ...job.excelColumns, 'Collected At']]);

  const headerKeys =
    rows.length > 0 ? Object.keys(rows[0]) : ['#', ...job.excelColumns, 'Collected At'];
  dataSheet['!cols'] = headerKeys.map((key) => ({
    wch: key === '#' ? 5 : Math.min(44, Math.max(16, key.length + 8)),
  }));
  XLSX.utils.book_append_sheet(wb, dataSheet, 'LinkedIn Data');

  const summaryRows = [
    { Field: 'Job ID', Value: job.id },
    { Field: 'Job Title', Value: job.title },
    { Field: 'Assigned Employee', Value: `${job.assignedToName} (${job.assignedToId})` },
    { Field: 'LinkedIn Data Type', Value: job.dataType },
    { Field: 'Target Query', Value: job.targetQuery },
    { Field: 'Location', Value: job.location },
    { Field: 'Industry', Value: job.industry },
    { Field: 'Assigned Duration (min)', Value: String(job.durationMinutes) },
    { Field: 'Status', Value: job.status },
    { Field: 'Batches Completed', Value: String(job.batchesCompleted) },
    { Field: 'Total Unique Records', Value: String(job.records.length) },
    { Field: 'Extraction Provider', Value: job.providerUsed },
    { Field: 'Started At', Value: job.startedAt },
    { Field: 'Completed At', Value: job.completedAt ?? 'In Progress' },
  ];
  const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
  summarySheet['!cols'] = [{ wch: 26 }, { wch: 56 }];
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Job Summary');

  const logRows = job.logs.map((l) => ({
    Timestamp: l.timestamp,
    Level: l.level.toUpperCase(),
    Message: l.message,
  }));
  const logSheet = XLSX.utils.json_to_sheet(
    logRows.length > 0 ? logRows : [{ Timestamp: job.startedAt, Level: 'INFO', Message: 'Job initialized' }]
  );
  logSheet['!cols'] = [{ wch: 24 }, { wch: 10 }, { wch: 76 }];
  XLSX.utils.book_append_sheet(wb, logSheet, 'Batch Logs');

  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

/** Generate clean RFC-4180 CSV matching the user's exact Excel columns */
export function buildLinkedInCsv(job: LinkedInExtractionJob): string {
  const cols = [...job.excelColumns];
  if (!cols.some((c) => c.toLowerCase().includes('linkedin'))) cols.push('LinkedIn URL');
  cols.push('Collected At');

  const escape = (val: string) => {
    const s = String(val ?? '');
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };

  const lines = [cols.map(escape).join(',')];
  for (const rec of job.records) {
    const line = cols.map((col) => {
      if (col === 'Collected At') return escape(rec.collectedAt);
      if (col === 'LinkedIn URL' && !rec.fields[col]) return escape(rec.linkedinUrl ?? '');
      return escape(rec.fields[col] ?? '');
    });
    lines.push(line.join(','));
  }
  return `\uFEFF${lines.join('\r\n')}`;
}
