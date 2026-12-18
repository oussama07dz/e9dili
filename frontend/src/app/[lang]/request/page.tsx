'use client';

import React, { Suspense } from 'react';
import RoleGuard from '@/components/RoleGuard';
import ServiceRequestWizard from '@/components/ServiceRequestWizard';

export default function NewServiceRequestPage() {
  return (
    <RoleGuard allowedRoles={['CUSTOMER']} allowGuest={true}>
      <Suspense
        fallback={
          <div className="min-h-[60vh] flex items-center justify-center">
            <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
          </div>
        }
      >
        <ServiceRequestWizard />
      </Suspense>
    </RoleGuard>
  );
}
