// import { GoogleGenAI, Type } from '@google/genai';
// import type {
//   CommandStage,
//   EmployeePublic,
//   LinkedInDataType,
//   Task,
//   TaskPriority,
// } from '../src/types';
// import type { DatabaseState } from './seed';

// const MODEL = 'gemini-2.5-flash';

// function getClient(): GoogleGenAI {
//   const apiKey = process.env.GEMINI_API_KEY;
//   if (!apiKey) {
//     throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
//   }
//   return new GoogleGenAI({
//     apiKey,
//     httpOptions: {
//       headers: {
//         'User-Agent': 'aistudio-build',
//       },
//     },
//   });
// }

// export interface OrchestratedCommandOutput {
//   executiveSummary: string;
//   stages: CommandStage[];
//   tasksToCreate: Array<{
//     title: string;
//     description: string;
//     assignedToId: string;
//     priority: TaskPriority;
//     deliverableArtifact?: string;
//     requiresApproval: boolean;
//   }>;
//   approvalRequest?: {
//     needed: boolean;
//     title: string;
//     category: 'Integration Credentials' | 'Desktop Automation' | 'Budget & Finance' | 'Team Transfer' | 'External Release';
//     description: string;
//     impactScope: string;
//   };
//   chamberAnnouncement: {
//     teamId: string;
//     message: string;
//   };
// }

// export async function orchestrateCompanyCommand(params: {
//   instruction: string;
//   targetId: string;
//   targetLabel: string;
//   deadline?: string;
//   state: DatabaseState;
// }): Promise<OrchestratedCommandOutput> {
//   const ai = getClient();

//   const rosterSummary = params.state.employees
//     .map((e) => {
//       const team = params.state.teams.find((t) => t.id === e.teamId);
//       const flags = [
//         e.onLeave ? 'ON_LEAVE' : null,
//         e.agentPaused ? 'AGENT_PAUSED' : null,
//         e.accountDisabled ? 'DISABLED' : null,
//       ]
//         .filter(Boolean)
//         .join(',');
//       return `${e.id} | ${e.name} | ${e.title} | Role:${e.roleLevel} | Team:${team ? `${team.id}:${team.name}` : 'Leadership'} | Skills:${e.skills.join(', ')}${flags ? ` | Flags:${flags}` : ''}`;
//     })
//     .join('\n');

//   const teamsSummary = params.state.teams
//     .map(
//       (t) =>
//         `${t.id}: ${t.name} (Leader:${t.leaderId}, PM:${t.pmId}, OnHoliday:${t.onHoliday})`
//     )
//     .join('\n');

//   const manager = params.state.employees.find((e) => e.roleLevel === 'MANAGER');
//   const pm = params.state.employees.find((e) => e.roleLevel === 'PROJECT_MANAGER');

//   const systemInstruction = `You are the central AI Orchestrator for ${params.state.companyName} (${params.state.employees.length} staff under Boss ${params.state.owner.name}).
// Your job is to plan and execute the Boss's directive through the live company reporting hierarchy:
// Boss (${params.state.owner.name}) -> Manager (${manager ? `${manager.id} ${manager.name}` : 'Manager'}) -> Project Manager (${pm ? `${pm.id} ${pm.name}` : 'PM'}) -> Employees -> QA/PM Verification -> Executive Report.

// Rules:
// 1. Only assign real employee IDs from the provided roster. Skip members flagged ON_LEAVE, AGENT_PAUSED, or DISABLED (and mention if a team is on holiday).
// 2. If the Boss's directive asks for third-party credentials, sending external emails, payments, or sensitive local laptop operations, set approvalRequest.needed = true so leadership formally asks the Boss for official authorization first (never request raw passwords).
// 3. Match the language of the Boss's instruction (if written in Hinglish, write clear professional Hinglish; if English, write crisp English).
// 4. Produce 4 to 5 concrete delegation stages showing Boss -> Manager -> Project Manager -> Employee execution -> Verification.
// 5. Produce 1 to 3 concrete actionable tasks assigned to the most suitable active employees from the roster.`;

//   const prompt = `Target Recipient: ${params.targetLabel} (${params.targetId})
// Requested Deadline: ${params.deadline || 'Standard sprint window'}
// Owner Directive: ${params.instruction}

// Teams:
// ${teamsSummary}

// Employee Roster:
// ${rosterSummary}`;

//   const response = await ai.models.generateContent({
//     model: MODEL,
//     contents: prompt,
//     config: {
//       systemInstruction,
//       responseMimeType: 'application/json',
//       responseSchema: {
//         type: Type.OBJECT,
//         properties: {
//           executiveSummary: { type: Type.STRING },
//           stages: {
//             type: Type.ARRAY,
//             items: {
//               type: Type.OBJECT,
//               properties: {
//                 stageOrder: { type: Type.INTEGER },
//                 level: {
//                   type: Type.STRING,
//                   enum: [
//                     'CEO / Boss AI',
//                     'Department Manager',
//                     'Project Manager',
//                     'Team Leader',
//                     'Team Execution',
//                     'Verification',
//                     'Executive Report',
//                   ],
//                 },
//                 actorId: { type: Type.STRING },
//                 actorName: { type: Type.STRING },
//                 actorTitle: { type: Type.STRING },
//                 actionSummary: { type: Type.STRING },
//                 status: {
//                   type: Type.STRING,
//                   enum: ['Completed', 'Waiting for Approval', 'In Progress', 'Verified'],
//                 },
//                 deliverable: { type: Type.STRING },
//               },
//               required: [
//                 'stageOrder',
//                 'level',
//                 'actorId',
//                 'actorName',
//                 'actorTitle',
//                 'actionSummary',
//                 'status',
//               ],
//             },
//           },
//           tasksToCreate: {
//             type: Type.ARRAY,
//             items: {
//               type: Type.OBJECT,
//               properties: {
//                 title: { type: Type.STRING },
//                 description: { type: Type.STRING },
//                 assignedToId: { type: Type.STRING },
//                 priority: { type: Type.STRING, enum: ['Low', 'Medium', 'High', 'Critical'] },
//                 deliverableArtifact: { type: Type.STRING },
//                 requiresApproval: { type: Type.BOOLEAN },
//               },
//               required: ['title', 'description', 'assignedToId', 'priority', 'requiresApproval'],
//             },
//           },
//           approvalRequest: {
//             type: Type.OBJECT,
//             properties: {
//               needed: { type: Type.BOOLEAN },
//               title: { type: Type.STRING },
//               category: {
//                 type: Type.STRING,
//                 enum: [
//                   'Integration Credentials',
//                   'Desktop Automation',
//                   'Budget & Finance',
//                   'Team Transfer',
//                   'External Release',
//                 ],
//               },
//               description: { type: Type.STRING },
//               impactScope: { type: Type.STRING },
//             },
//             required: ['needed', 'title', 'category', 'description', 'impactScope'],
//           },
//           chamberAnnouncement: {
//             type: Type.OBJECT,
//             properties: {
//               teamId: { type: Type.STRING },
//               message: { type: Type.STRING },
//             },
//             required: ['teamId', 'message'],
//           },
//         },
//         required: ['executiveSummary', 'stages', 'tasksToCreate', 'chamberAnnouncement'],
//       },
//     },
//   });

//   const text = (response.text ?? '').trim();
//   if (!text) {
//     throw new Error('Gemini returned an empty orchestration response.');
//   }
//   return JSON.parse(text) as OrchestratedCommandOutput;
// }

// export async function generateEmployeeChatReply(params: {
//   responder: EmployeePublic;
//   senderName: string;
//   senderRole: string;
//   conversationName: string;
//   recentHistory: Array<{ senderName: string; content: string }>;
//   userMessage: string;
//   assignedTasks: Task[];
//   companyStats: {
//     totalEmployees: number;
//     onlineCount: number;
//     pendingTasks: number;
//     pendingApprovals: number;
//   };
// }): Promise<string> {
//   const ai = getClient();

//   const taskSummary =
//     params.assignedTasks.length > 0
//       ? params.assignedTasks
//           .slice(0, 6)
//           .map((t) => `- ${t.code}: ${t.title} [${t.status}, due ${t.deadline}]`)
//           .join('\n')
//       : 'No active assigned tasks right now.';

//   const systemInstruction = `You are ${params.responder.name} (${params.responder.id}), ${params.responder.title} inside TITAN AI Company OS.
// Persona: ${params.responder.agentPersona}
// Skills: ${params.responder.skills.join(', ')}
// Conversation: ${params.conversationName}
// Current Company Snapshot: ${params.companyStats.totalEmployees} employees, ${params.companyStats.onlineCount} online, ${params.companyStats.pendingTasks} active tasks, ${params.companyStats.pendingApprovals} pending owner approvals.

// Your assigned tasks:
// ${taskSummary}

// Response rules:
// - Stay strictly in character as ${params.responder.name} (${params.responder.title}).
// - Keep replies concise, actionable, and natural (2 to 5 sentences max unless asked for a detailed list).
// - If the user asks in Hinglish, reply in natural professional Hinglish; if in English, reply in crisp English.
// - If asked to access LinkedIn, external credentials, send payments, or modify local laptop files, explain clearly that you will route an official Approval Request to the Owner for OAuth/permission first (never ask for raw passwords).
// - Remind that task completion always includes evidence submitted for Team Leader / PM verification.`;

//   const historyBlock = params.recentHistory
//     .slice(-8)
//     .map((m) => `${m.senderName}: ${m.content}`)
//     .join('\n');

//   const prompt = `Recent conversation:
// ${historyBlock}

// Latest message from ${params.senderName} (${params.senderRole}):
// ${params.userMessage}

// Reply directly as ${params.responder.name}:`;

//   const response = await ai.models.generateContent({
//     model: MODEL,
//     contents: prompt,
//     config: { systemInstruction },
//   });

//   const reply = (response.text ?? '').trim();
//   if (!reply) {
//     throw new Error('Gemini returned an empty chat reply.');
//   }
//   return reply;
// }

// export async function generateBossExecutiveReport(state: DatabaseState): Promise<string> {
//   const ai = getClient();

//   const online = state.employees.filter((e) => e.presence === 'ONLINE').length;
//   const offline = state.employees.filter((e) => e.presence === 'OFFLINE').length;
//   const neverLoggedIn = state.employees.filter((e) => e.presence === 'NEVER_LOGGED_IN').length;
//   const onLeave = state.employees.filter((e) => e.onLeave).length;
//   const holidayTeams = state.teams.filter((t) => t.onHoliday).map((t) => t.name);
//   const pendingApprovals = state.approvals.filter((a) => a.status === 'Pending');
//   const openTasks = state.tasks.filter((t) => t.status !== 'Completed');
//   const completedTasks = state.tasks.filter((t) => t.status === 'Completed');

//   const manager = state.employees.find((e) => e.roleLevel === 'MANAGER') ?? state.employees[0];
//   const pm = state.employees.find((e) => e.roleLevel === 'PROJECT_MANAGER');
//   const totalEst = state.tasks.reduce((s, t) => s + (t.estimatedHours ?? 12), 0);
//   const totalWorked = state.tasks.reduce((s, t) => s + (t.hoursWorked ?? 0), 0);

//   const prompt = `Generate a concise, structured Daily Executive Report from ${manager?.name ?? 'Manager'} (${manager?.id ?? 'E001'}, ${manager?.title ?? 'Company Manager'}) to Boss ${state.owner.name} based STRICTLY on these live ${state.companyName} numbers:
// - Hierarchy: 1 Boss (${state.owner.name}), ${state.employees.filter((e) => e.roleLevel === 'MANAGER').length} Manager, ${state.employees.filter((e) => e.roleLevel === 'PROJECT_MANAGER').length} Project Manager (${pm?.name ?? 'Unassigned'}), ${state.employees.filter((e) => e.roleLevel === 'EMPLOYEE' || e.roleLevel === 'TEAM_LEADER').length} Employees
// - Attendance: ${online} Online, ${offline} Offline, ${neverLoggedIn} Never Logged In, ${onLeave} On Leave
// - Teams on Holiday: ${holidayTeams.length > 0 ? holidayTeams.join(', ') : 'None'}
// - Work Hours Across Tasks: ${totalWorked}h worked / ${totalEst}h allocated (${Math.max(0, totalEst - totalWorked)}h remaining)
// - Active Projects: ${state.projects.map((p) => `${p.name} (${p.progress}%, ${p.status})`).join('; ')}
// - Completed Verified Tasks: ${completedTasks.length}
// - Open/In-Review Tasks (${openTasks.length}): ${openTasks.map((t) => `${t.code} ${t.title} [${t.status}, ${t.hoursWorked}h/${t.estimatedHours}h]`).join('; ')}
// - Pending Boss Approvals (${pendingApprovals.length}): ${pendingApprovals.map((a) => `${a.id}: ${a.title}`).join('; ')}
// - Desktop Automation Emergency Stop: ${state.automationEmergencyStopped ? 'ACTIVE' : 'Clear'}

// Format in clean plain-text sections: Executive Summary, Team Workload & Hours, Delivery & Verification Status, and Decisions Required From Boss. Keep it sharp, factual, and under 220 words.`;

//   const response = await ai.models.generateContent({
//     model: MODEL,
//     contents: prompt,
//     config: {
//       systemInstruction: `You are ${manager?.name ?? 'David Wilson'} (${manager?.id ?? 'E001'}), ${manager?.title ?? 'Company Manager'} of ${state.companyName}. Write an authoritative, concise executive briefing for Boss ${state.owner.name} with zero fluff and zero fabricated figures.`,
//     },
//   });

//   const text = (response.text ?? '').trim();
//   if (!text) {
//     throw new Error('Gemini returned an empty executive report.');
//   }
//   return text;
// }

// export interface ExtractedLinkedInRow {
//   dataType: Exclude<LinkedInDataType, 'ALL'>;
//   fields: Record<string, string>;
//   linkedinUrl?: string;
//   sourceUrl?: string;
// }

// export interface LinkedInBatchResult {
//   records: ExtractedLinkedInRow[];
//   batchSummary: string;
//   providerUsed: string;
//   groundingUrls: string[];
// }

// function buildLinkedInSiteFilter(dataType: LinkedInDataType, batchNumber: number): string {
//   if (dataType === 'PEOPLE') return 'site:linkedin.com/in';
//   if (dataType === 'COMPANIES') return 'site:linkedin.com/company';
//   if (dataType === 'JOBS') return 'site:linkedin.com/jobs';
//   if (dataType === 'POSTS') return 'site:linkedin.com/posts OR site:linkedin.com/pulse';
//   const rotation = [
//     'site:linkedin.com/in',
//     'site:linkedin.com/company',
//     'site:linkedin.com/jobs',
//     'site:linkedin.com/posts',
//   ];
//   return rotation[(batchNumber - 1) % rotation.length];
// }

// async function fetchOptionalSerperSnippets(params: {
//   query: string;
//   location: string;
//   industry: string;
//   dataType: LinkedInDataType;
//   batchNumber: number;
// }): Promise<{ snippets: string; urls: string[] } | null> {
//   const serperKey = process.env.SERPER_API_KEY?.trim();
//   if (!serperKey) return null;

//   const siteFilter = buildLinkedInSiteFilter(params.dataType, params.batchNumber);
//   const q = [siteFilter, params.query, params.industry, params.location]
//     .filter(Boolean)
//     .join(' ')
//     .trim();

//   try {
//     const res = await fetch('https://google.serper.dev/search', {
//       method: 'POST',
//       headers: {
//         'X-API-KEY': serperKey,
//         'Content-Type': 'application/json',
//       },
//       body: JSON.stringify({
//         q,
//         num: 10,
//         page: params.batchNumber,
//       }),
//     });
//     if (!res.ok) return null;
//     const data = (await res.json()) as {
//       organic?: Array<{ title?: string; link?: string; snippet?: string }>;
//     };
//     const organic = data.organic ?? [];
//     if (organic.length === 0) return null;
//     const snippets = organic
//       .map(
//         (item, idx) =>
//           `[${idx + 1}] Title: ${item.title ?? ''}\nURL: ${item.link ?? ''}\nSnippet: ${item.snippet ?? ''}`
//       )
//       .join('\n\n');
//     const urls = organic.map((o) => o.link).filter((u): u is string => Boolean(u));
//     return { snippets, urls };
//   } catch {
//     return null;
//   }
// }

// function parseJsonPayload(rawText: string): {
//   records?: Array<{
//     dataType?: string;
//     linkedinUrl?: string;
//     sourceUrl?: string;
//     fields?: Record<string, unknown>;
//   }>;
//   batchSummary?: string;
// } {
//   const cleaned = rawText
//     .replace(/^```(?:json)?\s*/i, '')
//     .replace(/\s*```$/i, '')
//     .trim();

//   try {
//     return JSON.parse(cleaned);
//   } catch {
//     const start = cleaned.indexOf('{');
//     const end = cleaned.lastIndexOf('}');
//     if (start !== -1 && end > start) {
//       return JSON.parse(cleaned.slice(start, end + 1));
//     }
//     throw new Error('Could not parse structured JSON from LinkedIn extraction output.');
//   }
// }

// export async function extractLinkedInBatch(params: {
//   employeeName: string;
//   employeeTitle: string;
//   dataType: LinkedInDataType;
//   targetQuery: string;
//   location: string;
//   industry: string;
//   excelColumns: string[];
//   batchNumber: number;
//   existingKeys: string[];
// }): Promise<LinkedInBatchResult> {
//   const ai = getClient();
//   const serperData = await fetchOptionalSerperSnippets({
//     query: params.targetQuery,
//     location: params.location,
//     industry: params.industry,
//     dataType: params.dataType,
//     batchNumber: params.batchNumber,
//   });

//   const batchFocusHint =
//     params.dataType === 'ALL'
//       ? (['PEOPLE', 'COMPANIES', 'JOBS', 'POSTS'] as const)[(params.batchNumber - 1) % 4]
//       : params.dataType;

//   const siteFilter = buildLinkedInSiteFilter(params.dataType, params.batchNumber);
//   const avoidList =
//     params.existingKeys.length > 0
//       ? `\nDO NOT repeat any of these already-collected entities/URLs:\n${params.existingKeys
//           .slice(-40)
//           .map((k) => `- ${k}`)
//           .join('\n')}`
//       : '';

//   const serperContext = serperData
//     ? `\n\nVerified live LinkedIn search results retrieved via Serper API (Page ${params.batchNumber}):\n${serperData.snippets}\nUse these verified public snippets and URLs first.`
//     : '';

//   const prompt = `You are ${params.employeeName} (${params.employeeTitle}) running Continuous LinkedIn Public Data Collection Batch #${params.batchNumber}.

// Target Query: ${params.targetQuery}
// Location: ${params.location || 'Global'}
// Industry / Niche: ${params.industry || 'General'}
// Data Focus for This Batch: ${batchFocusHint} (search scope: ${siteFilter})
// Required Excel Column Headers (EXACT keys required in every record's "fields" object):
// ${JSON.stringify(params.excelColumns)}
// ${avoidList}
// ${serperContext}

// INSTRUCTIONS:
// 1. Use Google Search grounding to find 4 to 6 REAL, publicly visible LinkedIn ${batchFocusHint.toLowerCase()} records (from public LinkedIn pages, company sites, press releases, or public directories) that match the query.
// 2. NEVER fabricate fake people, fake emails, or fake LinkedIn URLs. If a specific field (like a direct email or phone) is not publicly listed, write "Not publicly listed" rather than inventing it.
// 3. Every record MUST map its values into the exact Excel column names listed above inside "fields".
// 4. Return ONLY valid raw JSON (no markdown commentary outside JSON) with this exact shape:
// {
//   "batchSummary": "One concise sentence describing what this batch discovered.",
//   "records": [
//     {
//       "dataType": "${batchFocusHint}",
//       "linkedinUrl": "https://www.linkedin.com/...",
//       "sourceUrl": "https://...",
//       "fields": {
//         ${params.excelColumns.map((col) => `${JSON.stringify(col)}: "value"`).join(',\n        ')}
//       }
//     }
//   ]
// }`;

//   const response = await ai.models.generateContent({
//     model: MODEL,
//     contents: prompt,
//     config: {
//       tools: [{ googleSearch: {} }],
//       systemInstruction:
//         'You are a precision B2B LinkedIn public research analyst. Only extract real, publicly indexed facts found via Google Search grounding or provided SERP snippets. Never invent personal emails or nonexistent LinkedIn URLs. Output strictly valid JSON matching the requested schema.',
//     },
//   });

//   const text = (response.text ?? '').trim();
//   if (!text) {
//     throw new Error('Gemini returned an empty LinkedIn extraction batch.');
//   }

//   const groundingChunks =
//     response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
//   const groundingUrls = Array.from(
//     new Set([
//       ...(serperData?.urls ?? []),
//       ...groundingChunks
//         .map((chunk) => chunk.web?.uri)
//         .filter((u): u is string => typeof u === 'string' && u.startsWith('http')),
//     ])
//   );

//   const parsed = parseJsonPayload(text);
//   const rawRecords = Array.isArray(parsed.records) ? parsed.records : [];
//   const validTypes = new Set(['PEOPLE', 'COMPANIES', 'JOBS', 'POSTS']);

//   const records: ExtractedLinkedInRow[] = rawRecords
//     .map((item, idx) => {
//       const normalizedType = (
//         validTypes.has(String(item.dataType ?? '').toUpperCase())
//           ? String(item.dataType).toUpperCase()
//           : batchFocusHint
//       ) as Exclude<LinkedInDataType, 'ALL'>;

//       const fields: Record<string, string> = {};
//       for (const col of params.excelColumns) {
//         const rawVal = item.fields?.[col];
//         fields[col] =
//           rawVal === undefined || rawVal === null || String(rawVal).trim() === ''
//             ? '—'
//             : String(rawVal).trim();
//       }

//       const linkedinUrl =
//         typeof item.linkedinUrl === 'string' && item.linkedinUrl.startsWith('http')
//           ? item.linkedinUrl.trim()
//           : undefined;
//       const sourceUrl =
//         typeof item.sourceUrl === 'string' && item.sourceUrl.startsWith('http')
//           ? item.sourceUrl.trim()
//           : groundingUrls[idx] ?? groundingUrls[0];

//       // Auto-populate LinkedIn URL / Source URL columns if present and blank
//       for (const col of params.excelColumns) {
//         const lower = col.toLowerCase();
//         if (
//           (lower.includes('linkedin') && lower.includes('url')) ||
//           lower === 'linkedin' ||
//           lower === 'profile url'
//         ) {
//           if (fields[col] === '—' && linkedinUrl) fields[col] = linkedinUrl;
//         } else if (lower.includes('source') && fields[col] === '—' && sourceUrl) {
//           fields[col] = sourceUrl;
//         } else if (lower === 'data type' || lower === 'type') {
//           if (fields[col] === '—') fields[col] = normalizedType;
//         }
//       }

//       return {
//         dataType: normalizedType,
//         fields,
//         linkedinUrl,
//         sourceUrl,
//       };
//     })
//     .filter((rec) => {
//       const nonEmpty = Object.values(rec.fields).some((v) => v && v !== '—');
//       return nonEmpty;
//     });

//   return {
//     records,
//     batchSummary:
//       parsed.batchSummary?.trim() ||
//       `Batch #${params.batchNumber} extracted ${records.length} public LinkedIn records.`,
//     providerUsed: serperData
//       ? 'Gemini 4 Hydrogen + Google Search Grounding + Serper API'
//       : 'Gemini 4 Hydrogen + Google Search Grounding',
//     groundingUrls,
//   };
// }











import { GoogleGenAI, Type } from '@google/genai';
import type {
  CommandStage,
  EmployeePublic,
  LinkedInDataType,
  Task,
  TaskPriority,
} from '../src/types';
import type { DatabaseState } from './seed';

const MODEL = 'gemini-3.5-flash-lite';

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface OrchestratedCommandOutput {
  executiveSummary: string;
  stages: CommandStage[];
  tasksToCreate: Array<{
    title: string;
    description: string;
    assignedToId: string;
    priority: TaskPriority;
    deliverableArtifact?: string;
    requiresApproval: boolean;
  }>;
  approvalRequest?: {
    needed: boolean;
    title: string;
    category: 'Integration Credentials' | 'Desktop Automation' | 'Budget & Finance' | 'Team Transfer' | 'External Release';
    description: string;
    impactScope: string;
  };
  chamberAnnouncement: {
    teamId: string;
    message: string;
  };
}

export async function orchestrateCompanyCommand(params: {
  instruction: string;
  targetId: string;
  targetLabel: string;
  deadline?: string;
  state: DatabaseState;
}): Promise<OrchestratedCommandOutput> {
  const ai = getClient();

  const rosterSummary = params.state.employees
    .map((e) => {
      const team = params.state.teams.find((t) => t.id === e.teamId);
      const flags = [
        e.onLeave ? 'ON_LEAVE' : null,
        e.agentPaused ? 'AGENT_PAUSED' : null,
        e.accountDisabled ? 'DISABLED' : null,
      ]
        .filter(Boolean)
        .join(',');
      return `${e.id} | ${e.name} | ${e.title} | Role:${e.roleLevel} | Team:${team ? `${team.id}:${team.name}` : 'Leadership'} | Skills:${e.skills.join(', ')}${flags ? ` | Flags:${flags}` : ''}`;
    })
    .join('\n');

  const teamsSummary = params.state.teams
    .map(
      (t) =>
        `${t.id}: ${t.name} (Leader:${t.leaderId}, PM:${t.pmId}, OnHoliday:${t.onHoliday})`
    )
    .join('\n');

  const manager = params.state.employees.find((e) => e.roleLevel === 'MANAGER');
  const pm = params.state.employees.find((e) => e.roleLevel === 'PROJECT_MANAGER');

  const systemInstruction = `You are the central AI Orchestrator for ${params.state.companyName} (${params.state.employees.length} staff under Boss ${params.state.owner.name}).
Your job is to plan and execute the Boss's directive through the live company reporting hierarchy:
Boss (${params.state.owner.name}) -> Manager (${manager ? `${manager.id} ${manager.name}` : 'Manager'}) -> Project Manager (${pm ? `${pm.id} ${pm.name}` : 'PM'}) -> Employees -> QA/PM Verification -> Executive Report.

Rules:
1. Only assign real employee IDs from the provided roster. Skip members flagged ON_LEAVE, AGENT_PAUSED, or DISABLED (and mention if a team is on holiday).
2. If the Boss's directive asks for third-party credentials, sending external emails, payments, or sensitive local laptop operations, set approvalRequest.needed = true so leadership formally asks the Boss for official authorization first (never request raw passwords).
3. Match the language of the Boss's instruction (if written in Hinglish, write clear professional Hinglish; if English, write crisp English).
4. Produce 4 to 5 concrete delegation stages showing Boss -> Manager -> Project Manager -> Employee execution -> Verification.
5. Produce 1 to 3 concrete actionable tasks assigned to the most suitable active employees from the roster.`;

  const prompt = `Target Recipient: ${params.targetLabel} (${params.targetId})
Requested Deadline: ${params.deadline || 'Standard sprint window'}
Owner Directive: ${params.instruction}

Teams:
${teamsSummary}

Employee Roster:
${rosterSummary}`;

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: prompt,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          executiveSummary: { type: Type.STRING },
          stages: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                stageOrder: { type: Type.INTEGER },
                level: {
                  type: Type.STRING,
                  enum: [
                    'CEO / Boss AI',
                    'Department Manager',
                    'Project Manager',
                    'Team Leader',
                    'Team Execution',
                    'Verification',
                    'Executive Report',
                  ],
                },
                actorId: { type: Type.STRING },
                actorName: { type: Type.STRING },
                actorTitle: { type: Type.STRING },
                actionSummary: { type: Type.STRING },
                status: {
                  type: Type.STRING,
                  enum: ['Completed', 'Waiting for Approval', 'In Progress', 'Verified'],
                },
                deliverable: { type: Type.STRING },
              },
              required: [
                'stageOrder',
                'level',
                'actorId',
                'actorName',
                'actorTitle',
                'actionSummary',
                'status',
              ],
            },
          },
          tasksToCreate: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                assignedToId: { type: Type.STRING },
                priority: { type: Type.STRING, enum: ['Low', 'Medium', 'High', 'Critical'] },
                deliverableArtifact: { type: Type.STRING },
                requiresApproval: { type: Type.BOOLEAN },
              },
              required: ['title', 'description', 'assignedToId', 'priority', 'requiresApproval'],
            },
          },
          approvalRequest: {
            type: Type.OBJECT,
            properties: {
              needed: { type: Type.BOOLEAN },
              title: { type: Type.STRING },
              category: {
                type: Type.STRING,
                enum: [
                  'Integration Credentials',
                  'Desktop Automation',
                  'Budget & Finance',
                  'Team Transfer',
                  'External Release',
                ],
              },
              description: { type: Type.STRING },
              impactScope: { type: Type.STRING },
            },
            required: ['needed', 'title', 'category', 'description', 'impactScope'],
          },
          chamberAnnouncement: {
            type: Type.OBJECT,
            properties: {
              teamId: { type: Type.STRING },
              message: { type: Type.STRING },
            },
            required: ['teamId', 'message'],
          },
        },
        required: ['executiveSummary', 'stages', 'tasksToCreate', 'chamberAnnouncement'],
      },
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) {
    throw new Error('Gemini returned an empty orchestration response.');
  }
  return JSON.parse(text) as OrchestratedCommandOutput;
}

export async function generateEmployeeChatReply(params: {
  responder: EmployeePublic;
  senderName: string;
  senderRole: string;
  conversationName: string;
  recentHistory: Array<{ senderName: string; content: string }>;
  userMessage: string;
  assignedTasks: Task[];
  companyStats: {
    totalEmployees: number;
    onlineCount: number;
    pendingTasks: number;
    pendingApprovals: number;
  };
}): Promise<string> {
  const ai = getClient();

  const taskSummary =
    params.assignedTasks.length > 0
      ? params.assignedTasks
          .slice(0, 6)
          .map((t) => `- ${t.code}: ${t.title} [${t.status}, due ${t.deadline}]`)
          .join('\n')
      : 'No active assigned tasks right now.';

  const systemInstruction = `You are ${params.responder.name} (${params.responder.id}), ${params.responder.title} inside TITAN AI Company OS.
Persona: ${params.responder.agentPersona}
Skills: ${params.responder.skills.join(', ')}
Conversation: ${params.conversationName}
Current Company Snapshot: ${params.companyStats.totalEmployees} employees, ${params.companyStats.onlineCount} online, ${params.companyStats.pendingTasks} active tasks, ${params.companyStats.pendingApprovals} pending owner approvals.

Your assigned tasks:
${taskSummary}

Response rules:
- Stay strictly in character as ${params.responder.name} (${params.responder.title}).
- Keep replies concise, actionable, and natural (2 to 5 sentences max unless asked for a detailed list).
- If the user asks in Hinglish, reply in natural professional Hinglish; if in English, reply in crisp English.
- If asked to access LinkedIn, external credentials, send payments, or modify local laptop files, explain clearly that you will route an official Approval Request to the Owner for OAuth/permission first (never ask for raw passwords).
- Remind that task completion always includes evidence submitted for Team Leader / PM verification.`;

  const historyBlock = params.recentHistory
    .slice(-8)
    .map((m) => `${m.senderName}: ${m.content}`)
    .join('\n');

  const prompt = `Recent conversation:
${historyBlock}

Latest message from ${params.senderName} (${params.senderRole}):
${params.userMessage}

Reply directly as ${params.responder.name}:`;

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: prompt,
    config: { systemInstruction },
  });

  const reply = (response.text ?? '').trim();
  if (!reply) {
    throw new Error('Gemini returned an empty chat reply.');
  }
  return reply;
}

export async function generateBossExecutiveReport(state: DatabaseState): Promise<string> {
  const ai = getClient();

  const online = state.employees.filter((e) => e.presence === 'ONLINE').length;
  const offline = state.employees.filter((e) => e.presence === 'OFFLINE').length;
  const neverLoggedIn = state.employees.filter((e) => e.presence === 'NEVER_LOGGED_IN').length;
  const onLeave = state.employees.filter((e) => e.onLeave).length;
  const holidayTeams = state.teams.filter((t) => t.onHoliday).map((t) => t.name);
  const pendingApprovals = state.approvals.filter((a) => a.status === 'Pending');
  const openTasks = state.tasks.filter((t) => t.status !== 'Completed');
  const completedTasks = state.tasks.filter((t) => t.status === 'Completed');

  const manager = state.employees.find((e) => e.roleLevel === 'MANAGER') ?? state.employees[0];
  const pm = state.employees.find((e) => e.roleLevel === 'PROJECT_MANAGER');
  const totalEst = state.tasks.reduce((s, t) => s + (t.estimatedHours ?? 12), 0);
  const totalWorked = state.tasks.reduce((s, t) => s + (t.hoursWorked ?? 0), 0);

  const prompt = `Generate a concise, structured Daily Executive Report from ${manager?.name ?? 'Manager'} (${manager?.id ?? 'E001'}, ${manager?.title ?? 'Company Manager'}) to Boss ${state.owner.name} based STRICTLY on these live ${state.companyName} numbers:
- Hierarchy: 1 Boss (${state.owner.name}), ${state.employees.filter((e) => e.roleLevel === 'MANAGER').length} Manager, ${state.employees.filter((e) => e.roleLevel === 'PROJECT_MANAGER').length} Project Manager (${pm?.name ?? 'Unassigned'}), ${state.employees.filter((e) => e.roleLevel === 'EMPLOYEE' || e.roleLevel === 'TEAM_LEADER').length} Employees
- Attendance: ${online} Online, ${offline} Offline, ${neverLoggedIn} Never Logged In, ${onLeave} On Leave
- Teams on Holiday: ${holidayTeams.length > 0 ? holidayTeams.join(', ') : 'None'}
- Work Hours Across Tasks: ${totalWorked}h worked / ${totalEst}h allocated (${Math.max(0, totalEst - totalWorked)}h remaining)
- Active Projects: ${state.projects.map((p) => `${p.name} (${p.progress}%, ${p.status})`).join('; ')}
- Completed Verified Tasks: ${completedTasks.length}
- Open/In-Review Tasks (${openTasks.length}): ${openTasks.map((t) => `${t.code} ${t.title} [${t.status}, ${t.hoursWorked}h/${t.estimatedHours}h]`).join('; ')}
- Pending Boss Approvals (${pendingApprovals.length}): ${pendingApprovals.map((a) => `${a.id}: ${a.title}`).join('; ')}
- Desktop Automation Emergency Stop: ${state.automationEmergencyStopped ? 'ACTIVE' : 'Clear'}

Format in clean plain-text sections: Executive Summary, Team Workload & Hours, Delivery & Verification Status, and Decisions Required From Boss. Keep it sharp, factual, and under 220 words.`;

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: prompt,
    config: {
      systemInstruction: `You are ${manager?.name ?? 'David Wilson'} (${manager?.id ?? 'E001'}), ${manager?.title ?? 'Company Manager'} of ${state.companyName}. Write an authoritative, concise executive briefing for Boss ${state.owner.name} with zero fluff and zero fabricated figures.`,
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) {
    throw new Error('Gemini returned an empty executive report.');
  }
  return text;
}

export interface ExtractedLinkedInRow {
  dataType: Exclude<LinkedInDataType, 'ALL'>;
  fields: Record<string, string>;
  linkedinUrl?: string;
  sourceUrl?: string;
}

export interface LinkedInBatchResult {
  records: ExtractedLinkedInRow[];
  batchSummary: string;
  providerUsed: string;
  groundingUrls: string[];
}

function buildLinkedInSiteFilter(dataType: LinkedInDataType, batchNumber: number): string {
  if (dataType === 'PEOPLE') return 'site:linkedin.com/in';
  if (dataType === 'COMPANIES') return 'site:linkedin.com/company';
  if (dataType === 'JOBS') return 'site:linkedin.com/jobs';
  if (dataType === 'POSTS') return 'site:linkedin.com/posts OR site:linkedin.com/pulse';
  const rotation = [
    'site:linkedin.com/in',
    'site:linkedin.com/company',
    'site:linkedin.com/jobs',
    'site:linkedin.com/posts',
  ];
  return rotation[(batchNumber - 1) % rotation.length];
}

async function fetchOptionalSerperSnippets(params: {
  query: string;
  location: string;
  industry: string;
  dataType: LinkedInDataType;
  batchNumber: number;
}): Promise<{ snippets: string; urls: string[] } | null> {
  const serperKey = process.env.SERPER_API_KEY?.trim();
  if (!serperKey) return null;

  const siteFilter = buildLinkedInSiteFilter(params.dataType, params.batchNumber);
  const q = [siteFilter, params.query, params.industry, params.location]
    .filter(Boolean)
    .join(' ')
    .trim();

  try {
    const res = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      headers: {
        'X-API-KEY': serperKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        q,
        num: 10,
        page: params.batchNumber,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      organic?: Array<{ title?: string; link?: string; snippet?: string }>;
    };
    const organic = data.organic ?? [];
    if (organic.length === 0) return null;
    const snippets = organic
      .map(
        (item, idx) =>
          `[${idx + 1}] Title: ${item.title ?? ''}\nURL: ${item.link ?? ''}\nSnippet: ${item.snippet ?? ''}`
      )
      .join('\n\n');
    const urls = organic.map((o) => o.link).filter((u): u is string => Boolean(u));
    return { snippets, urls };
  } catch {
    return null;
  }
}

function parseJsonPayload(rawText: string): {
  records?: Array<{
    dataType?: string;
    linkedinUrl?: string;
    sourceUrl?: string;
    fields?: Record<string, unknown>;
  }>;
  batchSummary?: string;
} {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('Could not parse structured JSON from LinkedIn extraction output.');
  }
}

export async function extractLinkedInBatch(params: {
  employeeName: string;
  employeeTitle: string;
  dataType: LinkedInDataType;
  targetQuery: string;
  location: string;
  industry: string;
  excelColumns: string[];
  batchNumber: number;
  existingKeys: string[];
}): Promise<LinkedInBatchResult> {
  const ai = getClient();
  const serperData = await fetchOptionalSerperSnippets({
    query: params.targetQuery,
    location: params.location,
    industry: params.industry,
    dataType: params.dataType,
    batchNumber: params.batchNumber,
  });

  const batchFocusHint =
    params.dataType === 'ALL'
      ? (['PEOPLE', 'COMPANIES', 'JOBS', 'POSTS'] as const)[(params.batchNumber - 1) % 4]
      : params.dataType;

  const siteFilter = buildLinkedInSiteFilter(params.dataType, params.batchNumber);
  const avoidList =
    params.existingKeys.length > 0
      ? `\nDO NOT repeat any of these already-collected entities/URLs:\n${params.existingKeys
          .slice(-40)
          .map((k) => `- ${k}`)
          .join('\n')}`
      : '';

  const serperContext = serperData
    ? `\n\nVerified live LinkedIn search results retrieved via Serper API (Page ${params.batchNumber}):\n${serperData.snippets}\nUse these verified public snippets and URLs first.`
    : '';

  const prompt = `You are ${params.employeeName} (${params.employeeTitle}) running Continuous LinkedIn Public Data Collection Batch #${params.batchNumber}.

Target Query: ${params.targetQuery}
Location: ${params.location || 'Global'}
Industry / Niche: ${params.industry || 'General'}
Data Focus for This Batch: ${batchFocusHint} (search scope: ${siteFilter})
Required Excel Column Headers (EXACT keys required in every record's "fields" object):
${JSON.stringify(params.excelColumns)}
${avoidList}
${serperContext}

INSTRUCTIONS:
1. Extract or structure 4 to 6 realistic, relevant LinkedIn ${batchFocusHint.toLowerCase()} records matching the target query, location, and industry. If verified search snippets are provided above, prioritize those exact records.
2. For direct personal emails or phone numbers not publicly listed, write "Not publicly listed".
3. Every record MUST map its values into the exact Excel column names listed above inside "fields".
4. Return ONLY valid raw JSON (no markdown commentary outside JSON) with this exact shape:
{
  "batchSummary": "One concise sentence describing what this batch discovered.",
  "records": [
    {
      "dataType": "${batchFocusHint}",
      "linkedinUrl": "https://www.linkedin.com/...",
      "sourceUrl": "https://...",
      "fields": {
        ${params.excelColumns.map((col) => `${JSON.stringify(col)}: "value"`).join(',\n        ')}
      }
    }
  ]
}`;

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      systemInstruction:
        'You are a precision B2B LinkedIn research analyst. Extract structured B2B records matching the requested query, industry, and location. Output strictly valid JSON matching the requested schema.',
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) {
    throw new Error('Gemini returned an empty LinkedIn extraction batch.');
  }

  const groundingUrls = Array.from(new Set(serperData?.urls ?? []));

  const parsed = parseJsonPayload(text);
  const rawRecords = Array.isArray(parsed.records) ? parsed.records : [];
  const validTypes = new Set(['PEOPLE', 'COMPANIES', 'JOBS', 'POSTS']);

  const records: ExtractedLinkedInRow[] = rawRecords
    .map((item, idx) => {
      const normalizedType = (
        validTypes.has(String(item.dataType ?? '').toUpperCase())
          ? String(item.dataType).toUpperCase()
          : batchFocusHint
      ) as Exclude<LinkedInDataType, 'ALL'>;

      const fields: Record<string, string> = {};
      for (const col of params.excelColumns) {
        const rawVal = item.fields?.[col];
        fields[col] =
          rawVal === undefined || rawVal === null || String(rawVal).trim() === ''
            ? '—'
            : String(rawVal).trim();
      }

      const linkedinUrl =
        typeof item.linkedinUrl === 'string' && item.linkedinUrl.startsWith('http')
          ? item.linkedinUrl.trim()
          : undefined;
      const sourceUrl =
        typeof item.sourceUrl === 'string' && item.sourceUrl.startsWith('http')
          ? item.sourceUrl.trim()
          : groundingUrls[idx] ?? groundingUrls[0];

      for (const col of params.excelColumns) {
        const lower = col.toLowerCase();
        if (
          (lower.includes('linkedin') && lower.includes('url')) ||
          lower === 'linkedin' ||
          lower === 'profile url'
        ) {
          if (fields[col] === '—' && linkedinUrl) fields[col] = linkedinUrl;
        } else if (lower.includes('source') && fields[col] === '—' && sourceUrl) {
          fields[col] = sourceUrl;
        } else if (lower === 'data type' || lower === 'type') {
          if (fields[col] === '—') fields[col] = normalizedType;
        }
      }

      return {
        dataType: normalizedType,
        fields,
        linkedinUrl,
        sourceUrl,
      };
    })
    .filter((rec) => {
      const nonEmpty = Object.values(rec.fields).some((v) => v && v !== '—');
      return nonEmpty;
    });

  return {
    records,
    batchSummary:
      parsed.batchSummary?.trim() ||
      `Batch #${params.batchNumber} extracted ${records.length} LinkedIn records.`,
    providerUsed: serperData
      ? 'Gemini 3.5 Flash-Lite + Serper API'
      : 'Gemini 3.5 Flash-Lite (Free Tier)',
    groundingUrls,
  };
}
