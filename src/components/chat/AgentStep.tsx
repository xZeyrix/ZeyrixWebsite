import ToolIcon from "@/src/icons/tool.svg";
import WarningIcon from "@/src/icons/warning.svg";
import SearchIcon from "@/src/icons/search.svg";
import GetAllTablesIcon from "@/src/icons/database/get_all_tables.svg";
import GetTableStructureIcon from "@/src/icons/database/get_table_structure.svg";
import SelectIcon from "@/src/icons/database/select.svg";
import InsertIcon from "@/src/icons/database/insert.svg";
import UpdateIcon from "@/src/icons/database/update.svg";
import DeleteIcon from "@/src/icons/database/delete.svg";
import CreateDatabaseIcon from "@/src/icons/database/create_database.svg";
import DropDatabaseIcon from "@/src/icons/database/drop_database.svg";
import CreateTableIcon from "@/src/icons/database/create_table.svg";
import DropTableIcon from "@/src/icons/database/drop_table.svg";
import AlterTableIcon from "@/src/icons/database/alter_table.svg";
import GenImageIcon from "@/src/icons/gen_image.svg";
import GenDocxIcon from "@/src/icons/gen_docx.svg";
import GenExcelIcon from "@/src/icons/gen_excel.svg";
import SendPrivateAlertIcon from "@/src/icons/message.svg";
import SendGlobalAlertIcon from "@/src/icons/megaphone.svg";
import RunOnceTaskIcon from "@/src/icons/calendar-clock.svg";
import RunRecurringTaskIcon from "@/src/icons/repeat.svg";
import ExecuteCodeIcon from "@/src/icons/terminal.svg";
import GetFilesIcon from "@/src/icons/files.svg";
import HttpClientIcon from "@/src/icons/globus.svg";
import GetToolsIcon from "@/src/icons/blocks.svg";

import { AgentStep } from "@/src/types/chat";
import { useStep } from "@/src/hooks/useStep";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { MarkdownMessage } from "./MarkdownMessage";
import { RetractedStep } from "./RetractedStep";
import { StepFrame } from "./StepFrame";

function formatArguments(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

const UNDOABLE_TOOLS = ["delete", "update", "insert"];

/** Same icon for a tool everywhere (single step and group of steps). */
export function ToolStepIcon({ toolName }: { toolName?: string }) {
  switch (toolName) {
    case "web_search":
    case "fetch_webpage":
      return <SearchIcon className="size-4" />;
    case "get_all_tables":
      return <GetAllTablesIcon className="size-4" />;
    case "get_table_structure":
      return <GetTableStructureIcon className="size-4" />;
    case "select":
      return <SelectIcon className="size-4" />;
    case "insert":
      return <InsertIcon className="size-4" />;
    case "update":
      return <UpdateIcon className="size-4" />;
    case "delete":
      return <DeleteIcon className="size-4" />;
    case "create_database":
      return <CreateDatabaseIcon className="size-4" />;
    case "drop_database":
      return <DropDatabaseIcon className="size-4" />;
    case "create_table":
      return <CreateTableIcon className="size-4" />;
    case "drop_table":
      return <DropTableIcon className="size-4" />;
    case "alter_table":
      return <AlterTableIcon className="size-4" />;
    case "generate_image":
      return <GenImageIcon className="size-4" />;
    case "generate_docx":
      return <GenDocxIcon className="size-4" />;
    case "generate_excel":
      return <GenExcelIcon className="size-4" />;
    case "send_private_alert":
      return <SendPrivateAlertIcon className="size-4" />;
    case "send_global_alert":
      return <SendGlobalAlertIcon className="size-4" />;
    case "run_once_task":
      return <RunOnceTaskIcon className="size-4" />;
    case "run_recurring_task":
      return <RunRecurringTaskIcon className="size-4" />;
    case "execute_code":
      return <ExecuteCodeIcon className="size-4" />;
    case "get_files_by_id":
      return <GetFilesIcon className="size-4" />;
    case "http_client":
      return <HttpClientIcon className="size-4" />;
    case "get_tools":
      return <GetToolsIcon className="size-4" />;
    default:
      return <ToolIcon className="size-3" />;
  }
}

/** Status and arguments the agent generated, shown when a tool step is expanded. */
function ToolStepDetails({
  status,
  toolName,
  toolDetails,
  failedGeneration,
}: Pick<AgentStep, "status" | "toolName" | "toolDetails" | "failedGeneration">) {
  const t = useTranslations("stepOverlay");
  const { error, undoTool } = useStep();
  const [isUndone, setIsUndone] = useState(false);
  const [isUndoing, setIsUndoing] = useState(false);

  const args = formatArguments(
    toolDetails?.arguments ?? failedGeneration?.arguments,
  );
  const canUndo =
    UNDOABLE_TOOLS.includes(toolName ?? "") && Boolean(toolDetails?.auditLogId);

  const statusColor =
    status === "in_progress"
      ? "text-foreground-secondary"
      : status === "done"
        ? "text-success"
        : status === "awaiting_approval"
          ? "text-warning"
          : "text-error";

  return (
    <div className="flex flex-col gap-3 border-l-2 border-border pl-3 text-caption">
      <div className="flex items-baseline gap-2">
        <span className="text-foreground-muted">{t("statusLabel")}</span>
        <span className={statusColor}>
          {t.has(status) ? t(status) : status}
        </span>
        {typeof toolDetails?.rowsAffected === "number" && (
          <span className="text-foreground-muted">
            · {t("rowsAffected", { rows: toolDetails.rowsAffected })}
          </span>
        )}
      </div>

      {failedGeneration && (
        <div className="flex items-start gap-2 rounded-md border border-error/30 bg-error/10 p-2">
          <WarningIcon className="mt-0.5 size-3.5 shrink-0 text-error" />
          <p className="text-error">
            {t("failedGenerationNotice")}
            {failedGeneration.name ? ` (${failedGeneration.name})` : ""}
          </p>
        </div>
      )}

      {(args || status !== "in_progress") && (
        <div className="flex flex-col gap-1">
          <span className="text-foreground-muted">{t("arguments")}</span>
          {args ? (
            <pre className="m-0 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-md bg-background p-2 font-mono text-foreground-secondary">
              {args}
            </pre>
          ) : (
            <span className="text-foreground-muted">{t("noParams")}</span>
          )}
        </div>
      )}

      {canUndo && (
        <div className="flex flex-col items-start gap-1">
          <button
            type="button"
            disabled={isUndone || isUndoing}
            onClick={async () => {
              if (!toolDetails?.auditLogId) return;
              try {
                setIsUndoing(true);
                await undoTool(toolDetails.auditLogId, setIsUndone);
              } catch {
                // error text is exposed by useStep
              } finally {
                setIsUndoing(false);
              }
            }}
            className="rounded-lg border border-border px-3 py-1.5 text-foreground-secondary transition-colors hover:bg-elevated hover:cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isUndone
              ? t("buttonUndone")
              : isUndoing
                ? t("buttonUndoing")
                : t("buttonUndo")}
          </button>
          {error && <span className="text-error">{error}</span>}
        </div>
      )}
    </div>
  );
}

export function Step({
  id,
  kind,
  status,
  toolName,
  isLast,
  toolDetails,
  failedGeneration,
  label,
  isNextReasoning,
  animateRetract,
}: AgentStep) {
  const t = useTranslations("agentSteps");
  const [open, setOpen] = useState(false);

  if (kind === "retracted_text") {
    return (
      <RetractedStep
        id={id}
        label={label}
        isLast={isLast}
        isNextReasoning={isNextReasoning}
        animate={animateRetract}
      />
    );
  }

  if (kind === "reasoning") {
    return (
      <div className="pb-3 text-foreground">
        <MarkdownMessage
          text={label}
          streaming={status === "in_progress"}
        />
      </div>
    );
  }

  const colorClass =
    status === "in_progress" || status === "awaiting_approval"
      ? "text-foreground-secondary"
      : status === "done"
        ? "text-foreground-muted"
        : "text-[#ff8686]";

  const localizedLabel = () => {
    const personalizedKey = `${toolName}_${status}`;
    const fallbackKey = `${kind}_${status}`;

    if (t.has(personalizedKey)) {
      return t(personalizedKey, {
        rows: toolDetails?.rowsAffected ?? "",
        table: toolDetails?.tableName ?? "",
      });
    }

    return t(fallbackKey, {
      toolName: toolName ?? t("unknown_tool"),
    });
  };

  // The approval card already carries the details while a decision is pending.
  const expandable = kind === "tool_call" && status !== "awaiting_approval";

  return (
    <StepFrame
      icon={<ToolStepIcon toolName={toolName} />}
      showLine={!isLast && !isNextReasoning}
      label={localizedLabel()}
      className={colorClass}
      pulse={status === "in_progress"}
      expandable={expandable}
      open={open}
      onToggle={() => setOpen((prev) => !prev)}
    >
      <ToolStepDetails
        status={status}
        toolName={toolName}
        toolDetails={toolDetails}
        failedGeneration={failedGeneration}
      />
    </StepFrame>
  );
}
