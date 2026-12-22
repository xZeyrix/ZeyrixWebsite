"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

export default function ChatNotFound() {
  const router = useRouter();
  const t = useTranslations("notFoundChat");

  return (
    <main
      className="
      min-h-screen
      flex items-center justify-center
    "
    >
      <section
        className="
        text-center
        max-w-sm
      "
      >
        <div className="font-display-en text-display">404</div>

        <h2 className="mt-4 text-h2">{t("title")}</h2>

        <p className="mt-2 text-body text-foreground-secondary">
          {t("description")}
        </p>

        <button
          className="
            inline-block mt-6
            rounded-lg
            px-5 py-3
            bg-primary
            text-on-primary
            hover:cursor-pointer
          "
          onClick={() => router.push("/chat")}
        >
          {t("button")}
        </button>
      </section>
    </main>
  );
}
