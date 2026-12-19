import { getTranslations, setRequestLocale } from "next-intl/server";
import { Header } from "@/src/components/header/main";
import { Footer } from "@/src/components/footer/main";
import PlansClient from "./PlansClient";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "plans" });

  return { title: t("metaTitle"), description: t("metaDescription") };
}

export default async function PlansPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <>
      <Header />
      <main>
        <PlansClient />
      </main>
      <Footer />
    </>
  );
}
