"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { CHAT_EVENT, ORDERS_EVENT } from "@/components/organisms/NotificationBell";

/**
 * Global React Query cache provider.
 * Data stays cached in memory (staleTime 60s) so switching tabs/pages is instant without re-hitting the API;
 * when new order/chat events arrive (realtime/polling) or mutations run, matching queries are invalidated automatically.
 */
export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            gcTime: 10 * 60_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      }),
  );

  useEffect(() => {
    const onOrders = () => {
      client.invalidateQueries({ queryKey: ["orders"] });
      client.invalidateQueries({ queryKey: ["marketplace-orders"] });
      client.invalidateQueries({ queryKey: ["dashboard"] });
      client.invalidateQueries({ queryKey: ["reports"] });
      client.invalidateQueries({ queryKey: ["customers"] });
      client.invalidateQueries({ queryKey: ["products"] });
    };
    const onChat = () => {
      client.invalidateQueries({ queryKey: ["chat"] });
    };
    window.addEventListener(ORDERS_EVENT, onOrders);
    window.addEventListener(CHAT_EVENT, onChat);
    return () => {
      window.removeEventListener(ORDERS_EVENT, onOrders);
      window.removeEventListener(CHAT_EVENT, onChat);
    };
  }, [client]);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
