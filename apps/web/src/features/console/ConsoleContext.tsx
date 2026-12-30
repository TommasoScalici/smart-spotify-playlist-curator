import * as React from 'react';

import { ConsoleContext, type ConsoleContextValue } from '@/features/console/use-console-shell';

export function ConsoleProvider({
  children,
  value
}: {
  children: React.ReactNode;
  value: ConsoleContextValue;
}) {
  return <ConsoleContext.Provider value={value}>{children}</ConsoleContext.Provider>;
}
