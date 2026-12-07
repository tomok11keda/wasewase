import { QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode } from 'react';

import { queryClient } from '@/src/api/queryClient';
import { AuthProvider } from '@/src/auth/AuthProvider';
import { PushNotificationBootstrap } from '@/src/push/PushNotificationBootstrap';

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <PushNotificationBootstrap />
        {children}
      </AuthProvider>
    </QueryClientProvider>
  );
}
