"use client";

import { useLocale } from "next-intl";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import TelegramLoginButton from "@/src/components/auth/TelegramLoginButton";
import TurnstileWidget from "@/src/components/auth/TurnstileWidget";
import { useConnection } from "@/src/components/auth/ConnectionContext";
import ErrorIcon from "@/src/icons/warning.svg";
import { useTranslations } from "next-intl";
import Link from "next/link";
import MainLogo from "@/public/icons/logoMain.svg";
import { AnimatePresence, MotionConfig, motion } from "motion/react";

const container = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08, delayChildren: 0.05 } },
};

const item = {
  hidden: { opacity: 0, y: 12 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] as const },
  },
};

function getPath(locale: string, path: string) {
  return locale === "en" ? path : `/${locale}${path}`;
}

export default function LoginClient() {
  const { auth, retryAuth } = useConnection();
  const router = useRouter();
  const searchParams = useSearchParams();
  const locale = useLocale();
  const [anonymous, setAnonymous] = useState(false);
  const t = useTranslations("login");
  const connectionErrorT = useTranslations("connectionError");

  useEffect(() => {
    if (auth === "authenticated") {
      const next = searchParams.get("next");
      const destination =
        next && next.startsWith("/") && !next.startsWith("//")
          ? next
          : getPath(locale, "/chat");
      router.replace(destination);
    }
  }, [auth, locale, router, searchParams]);

  function handleSuccess() {
    retryAuth();
  }

  if (auth === "authenticated") return null;

  if (auth === "error") {
    return (
      <div className="flex h-dvh items-center justify-center bg-background px-6">
        <div className="flex max-w-md flex-col items-center gap-4 text-center">
          <div className="flex size-14 items-center justify-center rounded-2xl border border-error/30 bg-error/10 text-2xl text-error">
            <ErrorIcon className="size-5" />
          </div>
          <h1 className="text-h2 text-foreground">
            {connectionErrorT("title")}
          </h1>
          <p className="text-body-sm text-foreground-muted">
            {connectionErrorT("text")}
          </p>
          <button
            type="button"
            onClick={retryAuth}
            className="rounded-xl bg-primary px-5 py-3 text-btn text-background transition hover:bg-primary-hover cursor-pointer"
          >
            {connectionErrorT("button")}
          </button>
        </div>
      </div>
    );
  }

  if (auth === "checking") {
    return (
      <div className="flex h-dvh items-center justify-center bg-background">
        <div className="size-8 animate-spin rounded-full border-2 border-border border-t-primary" />
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <main className="flex min-h-dvh flex-col bg-background px-6">
        <header className="flex h-17 shrink-0 items-center">
          <Link
            href={getPath(locale, "/")}
            className="flex flex-row items-center gap-2"
          >
            <MainLogo className="size-7 text-primary" />
            <span className="font-display-en text-h2 font-light">zeyrix</span>
          </Link>
        </header>

        <div className="flex flex-1 items-center justify-center pb-17">
          <motion.div
            className="flex w-full max-w-sm flex-col gap-7"
            variants={container}
            initial="hidden"
            animate="show"
          >
            <motion.div variants={item} className="flex flex-col gap-2">
              <h1 className="font-display-ru text-display text-foreground-secondary">
                {t("authTitle")}
              </h1>
              <p className="text-body-sm text-foreground-muted">
                {t("authText")}
              </p>
            </motion.div>

            <motion.div
              variants={item}
              className="flex flex-col gap-3 rounded-2xl border border-border bg-background px-4 py-4"
            >
              <TelegramLoginButton onSuccess={handleSuccess} />

              <div className="flex items-center gap-3 text-caption text-foreground-muted">
                <span className="h-px flex-1 bg-border" />
                {t("or")}
                <span className="h-px flex-1 bg-border" />
              </div>

              <AnimatePresence mode="wait" initial={false}>
                {!anonymous ? (
                  <motion.button
                    key="anonymous-button"
                    type="button"
                    onClick={() => setAnonymous(true)}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.15 }}
                    className="flex w-full items-center justify-center rounded-xl border border-border px-5 py-3 text-btn text-foreground-secondary transition-colors hover:bg-elevated hover:text-foreground hover:cursor-pointer"
                  >
                    {t("continueAnonymously")}
                  </motion.button>
                ) : (
                  <motion.div
                    key="anonymous-panel"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="flex flex-col items-start gap-3"
                  >
                    <p className="text-body-sm text-foreground-secondary">
                      {t("wait")}
                    </p>
                    <TurnstileWidget onSuccess={handleSuccess} />
                    <button
                      type="button"
                      onClick={() => setAnonymous(false)}
                      className="text-caption text-foreground-muted underline underline-offset-4 transition-colors hover:text-foreground hover:cursor-pointer"
                    >
                      {t("anotherWay")}
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>

            <motion.p
              variants={item}
              className="text-caption text-foreground-muted"
            >
              {t.rich("legalAgree", {
                privacyPolicy: (chunks) => (
                  <Link
                    href="/legal/privacy-policy"
                    className="text-foreground-secondary underline underline-offset-4 transition-colors hover:text-primary"
                  >
                    {chunks}
                  </Link>
                ),
                termsOfUse: (chunks) => (
                  <Link
                    href="/legal/terms-of-use"
                    className="text-foreground-secondary underline underline-offset-4 transition-colors hover:text-primary"
                  >
                    {chunks}
                  </Link>
                ),
              })}
            </motion.p>
          </motion.div>
        </div>
      </main>
    </MotionConfig>
  );
}
