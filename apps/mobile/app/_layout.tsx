import "../global.css";

import { Stack } from "expo-router";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { asyncStoragePersister, queryClient } from "@/lib/query-client";

export default function RootLayout() {
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister: asyncStoragePersister,
        maxAge: 1000 * 60 * 60 * 24
      }}
    >
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "fade"
        }}
      />
    </PersistQueryClientProvider>
  );
}
