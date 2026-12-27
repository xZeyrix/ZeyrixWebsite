import { SetStateAction } from "react";

export type StepStatus =
  | "in_progress"
  | "done"
  | "error"
  | "awaiting_approval"
  | "denied"
  | "expired"
  | "forbidden"
  | "cancelled";
/**
 * `retracted_text`: a streamed text block the backend withdrew (e.g. audit found
 * a false claim). Same payload shape as `reasoning` (withdrawn text in `label`),
 * but shown collapsed and never part of the answer.
 */
export type StepKind =
  | "tool_call"
  | "reasoning"
  | "file_transcribe"
  | "retracted_text";

export type ToolDetails = {
  auditLogId?: string;
  tableName?: string;
  rowsAffected?: number;
  arguments?: string;
};

export type FailedGeneration = {
  name?: string;
  arguments?: string;
};

export interface AgentStep {
  id: string;
  kind: StepKind;
  label: string;
  status: StepStatus;
  approvalDetails?: ApprovalDetails;
  toolName?: string;
  toolDetails?: ToolDetails;
  failedGeneration?: FailedGeneration;
  isLast?: boolean;
  isNextReasoning?: boolean;
  /**
   * UI only, `retracted_text`: the withdrawn text was being streamed on screen
   * when the step arrived, so it should fold away with an animation. Not set
   * when the step is replayed (page reload / resubscribe) or loaded from history.
   */
  animateRetract?: boolean;
}

export type StreamEvent =
  | {
      type: "step_start";
      id: string;
      kind: StepKind;
      label: string;
      status: StepStatus;
      toolName?: string;
      approvalDetails?: ApprovalDetails;
      toolDetails?: ToolDetails;
      failedGeneration?: FailedGeneration;
    }
  | {
      type: "step_update";
      id: string;
      status: StepStatus;
      approvalDetails?: ApprovalDetails;
      toolDetails?: ToolDetails;
      failedGeneration?: FailedGeneration;
    }
  | { type: "text_delta"; delta: string }
  | {
      type: "done";
      status: "completed" | "approval_required";
      content: string;
      steps: AgentStep[];
      processingSeconds: number;
      generatedFiles?: GeneratedFile[];
    }
  | { type: "error"; message: string };

/** What the user decided about one approval. */
export type ApprovalDecision = {
  requestId: string;
  action: "confirm" | "reject";
  feedback?: string;
};

export type ApprovalDetails = {
  approvalId: string;
  approvalExpiresAt: string;
  toolName: string;
  riskLevel: "low" | "medium" | "high" | "critical";
  actionSummary: string;
  affectRows: number;
  reversible: boolean;
  paramsPreview: unknown;
  status:
    | "pending"
    | "approved"
    | "rejected"
    | "expired"
    | "executed"
    | "failed";
  appliedAt: string | null;
};

export type Message = {
  id: string;
  role: "user" | "assistant" | "live_agent";
  status: "completed" | "pending" | "error" | "approval_required" | "cancelled";
  text: string;
  attachments?: Attachment[];
  createdAt: string;
  /** Last server-side change of the object (ISO). */
  updatedAt?: string;
  /** Agent work time accumulated by finished phases (approval waits excluded). */
  processingSeconds?: number;
  /** Client only: epoch ms when the currently running phase started. */
  phaseStartedAt?: number;
  steps?: AgentStep[];
  streamingReasoning?: string;
  notSent?: boolean;
  /**
   * Show empty-pending skeleton only while reconnecting to an in-flight task
   * (page reload / resubscribe), not on a fresh user send.
   */
  pendingSkeleton?: boolean;
  /** Present when loaded from ConversationObjectUnion */
  kind?: "message";
  /** Sends the decisions about every approval the message waits for, at once. */
  applyToolUse: (decisions: ApprovalDecision[]) => Promise<void>;
  retrySendMessage?: (
    id: string,
    prompt: string,
    attachments: Attachment[],
    deleteFromLocal: boolean,
  ) => void;
  setShouldScroll?: (value: SetStateAction<boolean>) => void;
  /** Task executions: show the run start time above the message. */
  showRunTime?: boolean;
};

export type LiveSessionStatus =
  | "active"
  | "ended"
  | "error"
  | "interrupted"
  | "cancelled";

export type LiveSessionTranscriptionRole = "user" | "agent";

export type LiveSessionTranscription = {
  role: LiveSessionTranscriptionRole;
  text: string;
};

/** Live voice session card in the conversation timeline */
export type LiveSessionObject = {
  id: string;
  kind: "live_session";
  status: LiveSessionStatus;
  /** Internal live-agent ↔ main-agent dialogue (same shape as messages) */
  conversation: Message[];
  /** User ↔ live-agent speech transcript */
  transcription: LiveSessionTranscription[];
  durationSeconds: number;
  createdAt: string;
  /**
   * UI only: the card was created locally right after the call ended and the
   * server state (transcript, agent work) has not been fetched yet. Such a card
   * is shown with a loading indicator and cannot be expanded.
   */
  pending?: boolean;
};

export type ConversationObjectUnion = (Message & { kind?: "message" }) | LiveSessionObject;

export type TimelineItem = ConversationObjectUnion;

export type Attachment = {
  fileId: string;
  filename: string;
  mimeType: string;
  size: number;
  generated?: boolean;
};

export type GeneratedFile = {
  type: "document" | "image";
  id: string;
  mimeType: string;
  filename: string;
  sizeBytes: number;
};

/** Unified conversation item (chat or scheduled task) */
export type ConversationKind = "chat" | "task";

export type ScheduleType = "once" | "recurring";

export type Conversation = {
  id: string;
  title: string;
  updatedAt: string;
  isTaskRunning: boolean;
  /** Present for scheduled tasks */
  scheduleType?: ScheduleType;
  /** UTC ISO datetime of the next planned run (scheduled tasks) */
  nextRunAt?: string | null;
  /**
   * Scheduled tasks only: false when the task will never run again
   * (one-time task already executed, or deactivated). Defaults to true.
   */
  isActive?: boolean;
};

/** @deprecated Use Conversation */
export type Chat = Conversation;

export type ChatsAndScheduledTasks = {
  chats: Conversation[];
  tasks: Conversation[];
};

export interface PendingAttachment {
  localId: string;
  file: File;
  status: "uploading" | "done" | "error";
  fileId: string | null;
  error: string | null;
}

export interface PresignResponse {
  uploadUrl: string;
  fileId: string;
}

export function mapAttachments(attachment: PendingAttachment): Attachment {
  if (!attachment.fileId) {
    throw new Error("Attachment has no fileId");
  }

  return {
    fileId: attachment.fileId ?? crypto.randomUUID(),
    mimeType: attachment.file.type,
    filename: attachment.file.name,
    size: attachment.file.size,
  };
}

export type AccessInvite = {
  status:
    | "pending"
    | "activated"
    | "expired"
    | "exhausted"
    | "revoked"
    | "notFound";
  activationExpiresAt?: string;
  activatedAt?: string;
  accessExpiresAt?: string;
};
