# 🛡️ Auth Compliance & Audit Dashboards

Complete system administration dashboard for GDPR/CCPA/LGPD compliance monitoring, audit trails, and data protection management in Collexionis.

## Components

### 1. **ComplianceOverview** (Main Dashboard)
High-level view of all compliance metrics with quick access to specific dashboards.

**Features:**
- Real-time compliance metrics
- Status of GDPR, CCPA, LGPD frameworks
- Quick navigation to all dashboard views
- Compliance checklist

**Import:**
```tsx
import { ComplianceOverview } from '@collexionis/web/components/auth-compliance';
```

### 2. **AuditDashboard**
Real-time audit logs and system event monitoring.

**Features:**
- Filter by severity, action, date range
- View all system events (logins, signups, deletions, consents)
- Critical alert tracking
- Success/failure rates

**Metrics:**
- Total audit events
- Critical alerts count
- Failed operations
- Success rate %

### 3. **ConsentDashboard** (GDPR Art. 7)
Consent tracking and management with audit trails.

**Features:**
- Search users by Auth ID
- View all consent records (TERMS, PRIVACY, MARKETING, COOKIES)
- Edit consent history with timestamps
- Track revocations
- Consent statistics

**Consent Types:**
- `TERMS`: Terms of Service
- `PRIVACY`: Privacy Policy
- `MARKETING`: Marketing communications
- `COOKIES`: Cookie tracking

### 4. **LoginTrackingDashboard**
Real-time login monitoring and fraud detection.

**Features:**
- Live login attempt tracking
- Fraud alert monitoring
- Brute-force attack detection
- IP ban management
- Account lockout tracking

**Alert Types:**
- `USER_LOCKOUT`: 10+ failed attempts in 15 minutes
- `IP_BAN`: 50+ failed attempts from same IP in 15 minutes
- `SUSPICIOUS_PATTERN`: Unusual login patterns detected
- `BREACH_DETECTED`: Password found in breach databases

### 5. **DeletionRequestsDashboard** (GDPR Art. 17)
Account deletion requests with 30-day grace period management.

**Features:**
- View all deletion requests
- Grace period countdown with visual progress
- Ability to restore accounts within grace period
- Deletion reason tracking
- Status: PENDING, SCHEDULED, COMPLETED, FAILED, CANCELLED

**Statistics:**
- Total requests
- Pending deletions
- Scheduled deletions
- Completed deletions
- Cancelled deletions

## API Endpoints Required

The dashboards expect the following API endpoints to be available:

```
GET  /api/admin/compliance/overview
GET  /api/admin/compliance/audit-logs
GET  /api/admin/compliance/user-consents/{authUserId}
GET  /api/admin/compliance/consent-stats
GET  /api/admin/compliance/login-attempts
GET  /api/admin/compliance/fraud-alerts
GET  /api/admin/compliance/login-stats
GET  /api/admin/compliance/deletion-requests

POST /api/individual/account/deletion/{requestId}/cancel
```

## Implementation Notes

### Authentication
All components require a valid JWT token in `localStorage.authToken`.

```tsx
headers: { 'Authorization': `Bearer ${localStorage.getItem('authToken')}` }
```

### Data Privacy
- All personal identifiers are hashed (IP addresses, user emails)
- No raw passwords or sensitive data displayed
- Audit logs include severity levels for filtering

### Real-time Updates
- ComplianceOverview: refreshes every 5 minutes
- LoginTrackingDashboard: refreshes every 30 seconds
- Auto-refresh on component mount

### Compliance Frameworks

#### GDPR (EU)
- Art. 7: Consent tracking
- Art. 15: Data export endpoint
- Art. 17: Right to be Forgotten (30-day grace)
- Art. 32: Security measures
- Art. 33: Breach notification (72-hour)

#### CCPA (California)
- Data access/export
- Data deletion
- Opt-out of marketing
- Non-discrimination
- Disclosure requirements

#### LGPD (Brazil)
- Art. 6: Consent requirements
- Art. 16: Data deletion
- Art. 18: Data export
- Art. 52: Audit trails

## Usage Example

```tsx
import React from 'react';
import { ComplianceOverview } from '@collexionis/web/components/auth-compliance';

export default function AdminPanel() {
  return (
    <div>
      <ComplianceOverview />
    </div>
  );
}
```

## Styling

All components use Tailwind CSS. Ensure your project has Tailwind configured:

```tsx
// tailwind.config.js
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {},
  },
  plugins: [],
};
```

## Data Residency & Retention

**Audit Logs:** 7 years retention (GDPR Art. 32)
**Login Attempts:** 30 days (automatic cleanup)
**Consent Records:** 10 years (user consent proof)
**Deletion Requests:** 1 year (audit trail)
**Compliance Events:** 10 years (regulatory requirement)

## Security Considerations

✓ All IPs are SHA-256 hashed with AUDIT_SALT
✓ No raw sensitive data in frontend
✓ User-agent truncated to 100 chars
✓ Passwords never displayed
✓ Timestamps in ISO-8601 format
✓ All actions require authentication

## Next Steps

1. Create admin API controller in auth service with endpoints above
2. Add role-based access control (ADMIN only)
3. Integrate with email service for critical alerts
4. Setup metrics/observability dashboard
5. Configure automated compliance reports
6. Add export functionality (PDF/CSV)

## Support

For issues or questions, refer to the main Auth Service documentation in `/services/domains/auth/README.md`
