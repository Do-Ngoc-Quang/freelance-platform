import type { ReactNode } from 'react';
import { AppShell } from './AppShell';
import type { NavItem } from './types';

interface Props { children: ReactNode; nav: NavItem[]; current?: string; userLabel: ReactNode; alert?: ReactNode }

/** Khung quản trị: như AppShell nhưng mật độ cao và có dải cảnh báo hệ thống. */
export function AdminShell({ alert, ...rest }: Props) {
  return <AppShell {...rest} banner={alert} density="compact" />;
}
