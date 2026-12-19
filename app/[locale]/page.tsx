import { getTranslations, setRequestLocale } from "next-intl/server";
import { Header } from "@/src/components/header/main";
import { Footer } from "@/src/components/footer/main";
import { Hero } from "@/src/components/home/Hero";
import { Features } from "@/src/components/home/Features";
import { Steps } from "@/src/components/home/Steps";
import { PrivacyStrip } from "@/src/components/home/PrivacyStrip";
import { PlansTeaser } from "@/src/components/home/PlansTeaser";
import { FinalCta } from "@/src/components/home/FinalCta";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "home" });

  return { title: t("metaTitle"), description: t("metaDescription") };
}

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <>
      <Header />
      <main>
        <Hero />
        <Features />
        <Steps />
        <PrivacyStrip />
        <PlansTeaser />
        <FinalCta />
      </main>
      <Footer />
    </>
  );
}
