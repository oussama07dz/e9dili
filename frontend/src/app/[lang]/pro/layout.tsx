import React from 'react';
import RoleGuard from '@/components/RoleGuard';

export default function ProLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <RoleGuard allowedRoles={['PRO', 'ADMIN']}>
      {children}
    </RoleGuard>
  );
}
