import React from 'react';
import HRDashboard from './HRDashboard';

// DepartmentDashboard reuses HRDashboard logic which already filters
// complaints by currentUser.department and updates headers accordingly.
export default function DepartmentDashboard() {
  return <HRDashboard />;
}


