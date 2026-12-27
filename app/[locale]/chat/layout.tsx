"use client";

import { ReactNode, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { useChats } from "@/src/hooks/useChats";
import { ChatHeader } from "@/src/components/chat/ChatHeader";
import { SidebarDesktop } from "@/src/components/sidebar/SidebarDesktop";
import { SidebarConversations } from "@/src/components/sidebar/SidebarConversations";
import ChatClient from "./ChatClient";
import ChatNotFound from "./ChatNotFound";
import { useConnection } from "@/src/components/auth/ConnectionContext";
import ConnectionErrorScreen from "@/src/components/auth/ConnectionErrorScreen";
import ConnectionCheckingScreen from "@/src/components/auth/ConnectionCheckingScreen";
import LockIcon from "@/src/icons/lock.svg";
import { GetAccessModal } from "@/src/components/modals/getAccess";
import { useTranslations } from "next-intl";
import { useChatRoute } from "@/src/hooks/useChatRoute";
import { ConversationKind } from "@/src/types/chat";
import { localePath } from "@/src/lib/localePath";

export default function ChatLayout({ children }: { children: ReactNode }) {
  const t = useTranslations("accessDisabled");

  const {
    chats,
    tasks,
    createChat,
    createCallChat,
    renameConversation,
    deleteConversation,
    loading,
    creating,
    refreshTasks,
  } = useChats();
  const [isGetAccessModalOpen, setIsGetAccessModalOpen] = useState(false);
  const [sidebarView, setSidebarView] = useState<ConversationKind>("chat");

  const { state, access, accessReason, auth, anonymous, setLinkOpen } = useConnection();
  const guestsOff = accessReason === "GUEST_ACCESS_DISABLED";
  const banner = guestsOff ? "guest" : accessReason === "FREE_TIER_DISABLED" ? "free" : "notActivated";
  const router = useRouter();
  const pathname = usePathname();
  const locale = useLocale();
  const isLoading = state !== "ready" || loading;

  useEffect(() => {
    if (auth !== "needs_auth") return;
    const next = encodeURIComponent(pathname);
    router.replace(`/login?next=${next}`);
  }, [auth, locale, pathname, router]);

  const route = useChatRoute(pathname);

  // Sync the sidebar tab with the kind of the current route (adjusted while rendering, not in an effect)
  const routeKind = route?.kind;
  const [syncedRouteKind, setSyncedRouteKind] = useState<ConversationKind | undefined>(undefined);
  if (routeKind !== syncedRouteKind) {
    setSyncedRouteKind(routeKind);
    if (routeKind) setSidebarView(routeKind);
  }

  const isConversationExist = route
    ? route.kind === "chat"
      ? chats.some((c) => c.id === route.id)
      : tasks.some((c) => c.id === route.id)
    : true;

  const currentList = route?.kind === "task" ? tasks : chats;
  const currentConversation = route
    ? currentList.find((c) => c.id === route.id)
    : undefined;

  if (auth === "error") {
    return <ConnectionErrorScreen />;
  }

  if (auth !== "authenticated") {
    return <ConnectionCheckingScreen />;
  }

  return (
    <>
      {!isConversationExist && !isLoading ? (
        <ChatNotFound />
      ) : (
        <div className="flex flex-col h-dvh w-full">
          {access === "disabled" && (
            <div className="bg-warning text-on-warning h-fit flex flex-col sm:flex-row sm:h-12 justify-between items-center shrink-0 px-6 py-1 gap-1">
              <div className="flex flex-row gap-3 items-center min-w-0 max-w-full">
                <LockIcon className="w-fit shrink-0" />
                <p className="lg:hidden truncate w-full">
                  {t(`${banner}Short`)}
                </p>
                <p className="hidden lg:inline truncate w-full">
                  {t(`${banner}Long`)}
                </p>
              </div>

              <div className="flex shrink-0 flex-row gap-2">
                <Link
                  href={localePath(locale, "/plans/")}
                  className="border shrink-0 border-on-warning text-on-warning text-btn py-1.5 px-3 rounded-lg hover:bg-border/20"
                >
                  {t("viewPlans")}
                </Link>
                <button
                  className="border shrink-0 border-on-warning text-on-warning text-btn py-1.5 px-3 rounded-lg hover:cursor-pointer hover:bg-border/20"
                  onClick={() => (guestsOff && anonymous ? setLinkOpen(true) : setIsGetAccessModalOpen(true))}
                >
                  {guestsOff && anonymous ? t("signIn") : t("getAccess")}
                </button>
              </div>
            </div>
          )}

          {isGetAccessModalOpen && (
            <GetAccessModal
              onClose={() => setIsGetAccessModalOpen(false)}
            />
          )}

          <div className="flex flex-row flex-1 min-h-0 min-w-0">
            <div className="hidden lg:flex">
              <SidebarDesktop>
                <SidebarConversations
                  view={sidebarView}
                  onViewChange={setSidebarView}
                  chats={chats}
                  tasks={tasks}
                  loading={loading}
                  renameConversation={renameConversation}
                  deleteConversation={deleteConversation}
                />
              </SidebarDesktop>
            </div>

            <div className="w-full h-full flex flex-col bg-background min-w-0">
              <ChatHeader
                chats={chats}
                tasks={tasks}
                loading={loading}
                renameConversation={renameConversation}
                deleteConversation={deleteConversation}
                sidebarView={sidebarView}
                onSidebarViewChange={setSidebarView}
              />

              <div className="flex flex-1 min-h-0 flex-col">
                <ChatClient
                  conversationId={route?.id}
                  conversationKind={route?.kind ?? "chat"}
                  isTaskRunning={currentConversation?.isTaskRunning}
                  nextRunAt={currentConversation?.nextRunAt}
                  scheduleType={currentConversation?.scheduleType}
                  isActive={currentConversation?.isActive}
                  onTaskStreamEnded={() => {
                    void refreshTasks();
                  }}
                  createChat={createChat}
                  createCallChat={createCallChat}
                  creatingChat={creating}
                  openContactModal={() => setIsGetAccessModalOpen(true)}
                />
              </div>
            </div>

            {children}
          </div>
        </div>
      )}
    </>
  );
}
