import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { formatDate } from "@/src/lib/formatDate";
import { localePath } from "@/src/lib/localePath";
import { useConnection } from "../auth/ConnectionContext";

// What stopped the request: the credits of the plan are spent, no model could answer (busy, unavailable or not
// allowed by the settings of the plan), the service is busy, too many requests or running tasks, or a limit that
// guests share is spent.
export type AccessInfoModalStatus =
    | { code: "CREDITS_EXHAUSTED"; resetsAt: string | null }
    | { code: "NO_AVAILABLE_MODEL" }
    | { code: "SERVICE_OVERLOADED" }
    | { code: "RATE_LIMIT" }
    | { code: "SIGN_IN_REQUIRED" }
    | { code: "GUEST_ACCESS_DISABLED" }
    | { code: "FREE_TIER_DISABLED" }
    | { code: "AGENT_CONFLICT" };

type AccessInfoModalProps = {
    status: AccessInfoModalStatus,
    onClose: () => void;
}

// Codes that the modal explains; the `detail` of CREDITS_EXHAUSTED is the moment the credits come back (ISO 8601).
export function accessModalFor(code: unknown, detail: unknown): AccessInfoModalStatus | null {
    switch (code) {
        case "CREDITS_EXHAUSTED": {
            const resetsAt = typeof detail === "string" && !Number.isNaN(Date.parse(detail)) ? detail : null;
            return { code, resetsAt };
        }
        case "NO_AVAILABLE_MODEL":
        case "SERVICE_OVERLOADED":
        case "RATE_LIMIT":
        case "SIGN_IN_REQUIRED":
        case "GUEST_ACCESS_DISABLED":
        case "FREE_TIER_DISABLED":
        case "AGENT_CONFLICT":
            return { code };
        default:
            return null;
    }
}

// An error in the middle of a stream carries `error_code` and `detail` in its payload (a JSON string or an object).
export function accessModalFromStreamError(message: unknown): AccessInfoModalStatus | null {
    let payload: unknown = message;
    if (typeof message === "string") {
        try {
            payload = JSON.parse(message);
        } catch {
            return null;
        }
    }
    if (typeof payload !== "object" || payload === null) return null;

    const { error_code: code, detail } = payload as { error_code?: unknown; detail?: unknown };
    return accessModalFor(code, detail);
}

export function AccessInfoModal({ status, onClose }: AccessInfoModalProps) {
    const t = useTranslations("accessDisabled");
    const locale = useLocale();
    const { anonymous, setLinkOpen } = useConnection();

    const needsSignIn = status.code === "SIGN_IN_REQUIRED" || status.code === "GUEST_ACCESS_DISABLED";
    const description = status.code === "CREDITS_EXHAUSTED" && status.resetsAt
        ? t("CREDITS_EXHAUSTED_DESCRIPTION_WITH_DATE", {
            date: formatDate(status.resetsAt, locale, { time: true }),
        })
        : t(`${status.code}_DESCRIPTION`);

    return (
        <div className="fixed inset-0 z-999 bg-black/90 w-full h-full flex items-center justify-center px-6">
            <div className="bg-surface border border-border rounded-2xl flex flex-col p-6 gap-6 justify-center items-center max-w-100">
                <h2 className="text-h2 text-center">{t(status.code)}</h2>
                <p className="text-body text-center text-foreground-secondary">{description}</p>
                <div className="flex w-full flex-col gap-2">
                    {/* A guest is already signed in: the login page would send them back. Linking keeps their chats. */}
                    {needsSignIn && anonymous && (
                        <button
                            type="button"
                            onClick={() => {
                                onClose();
                                setLinkOpen(true);
                            }}
                            className="w-full rounded-lg border border-border px-6 py-3 text-center text-btn text-foreground hover:border-foreground-muted hover:cursor-pointer"
                        >
                            {t("signIn")}
                        </button>
                    )}
                    {needsSignIn && !anonymous && (
                        <Link
                            href={localePath(locale, "/login/")}
                            className="w-full rounded-lg border border-border px-6 py-3 text-center text-btn text-foreground hover:border-foreground-muted"
                        >
                            {t("signIn")}
                        </Link>
                    )}
                    <button 
                        className="bg-primary text-on-primary text-btn py-3 px-6 rounded-lg hover:bg-primary-hover hover:cursor-pointer w-full"
                        onClick={onClose}
                    >
                        {t("gotIt")}
                    </button>
                    {(status.code === "CREDITS_EXHAUSTED" || status.code === "FREE_TIER_DISABLED") && (
                        <Link
                            href={localePath(locale, "/plans/")}
                            className="w-full rounded-lg border border-border px-6 py-3 text-center text-btn text-foreground hover:border-foreground-muted"
                        >
                            {t("viewPlans")}
                        </Link>
                    )}
                </div>
            </div>
        </div>
    );
}