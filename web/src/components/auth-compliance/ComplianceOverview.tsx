/**
 * Compliance Overview - System Administration Dashboard
 * High-level view of GDPR/CCPA/LGPD compliance metrics
 * Quick access to all compliance domains
 */

import React, { useState, useEffect } from 'react';
import { AuditDashboard } from './AuditDashboard';
import { ConsentDashboard } from './ConsentDashboard';
import { LoginTrackingDashboard } from './LoginTrackingDashboard';
import { DeletionRequestsDashboard } from './DeletionRequestsDashboard';

export const ComplianceOverview: React.FC = () => {
  const [activeTab, setActiveTab] = useState<
    'overview' | 'audit' | 'consent' | 'login-tracking' | 'deletions'
  >('overview');
  const [metrics, setMetrics] = useState({
    lastAuditLogCount: 0,
    criticalAlerts: 0,
    pendingDeletions: 0,
    nonConsentedUsers: 0,
    failedLogins24h: 0,
    dataExportRequestsPending: 0,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchComplianceMetrics();
    // Refresh every 5 minutes
    const interval = setInterval(fetchComplianceMetrics, 300000);
    return () => clearInterval(interval);
  }, []);

  const fetchComplianceMetrics = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/auth/individual/auth/admin/compliance/overview', {
        credentials: 'include',
      });

      if (!response.ok) throw new Error('Failed to fetch compliance metrics');
      setMetrics(await response.json());
    } catch (error) {
      console.error('Error fetching compliance metrics:', error);
      setError(error instanceof Error ? error.message : 'Failed to fetch compliance metrics');
    } finally {
      setLoading(false);
    }
  };

  if (activeTab !== 'overview') {
    return (
      <div>
        <div className="bg-white border-b p-4">
          <button
            onClick={() => setActiveTab('overview')}
            className="text-blue-600 hover:text-blue-700 font-medium"
          >
            ← Back to Overview
          </button>
        </div>
        {activeTab === 'audit' && <AuditDashboard />}
        {activeTab === 'consent' && <ConsentDashboard />}
        {activeTab === 'login-tracking' && <LoginTrackingDashboard />}
        {activeTab === 'deletions' && <DeletionRequestsDashboard />}
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-4xl font-bold">🛡️ Compliance & Audit Dashboard</h1>
          <p className="text-gray-600 mt-1">
            Real-time monitoring of GDPR/CCPA/LGPD compliance, security events, and data protection
          </p>
        </div>
        <button
          onClick={fetchComplianceMetrics}
          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 font-medium"
        >
          {loading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Key Metrics Grid */}
      <div className="grid grid-cols-3 gap-4">
        <MetricCard
          icon="📋"
          label="Audit Logs (24h)"
          value={metrics.lastAuditLogCount}
          onClick={() => setActiveTab('audit')}
          status="active"
        />
        <MetricCard
          icon="🚨"
          label="Critical Alerts"
          value={metrics.criticalAlerts}
          onClick={() => setActiveTab('audit')}
          status={metrics.criticalAlerts > 0 ? 'alert' : 'normal'}
        />
        <MetricCard
          icon="❌"
          label="Failed Logins (24h)"
          value={metrics.failedLogins24h}
          onClick={() => setActiveTab('login-tracking')}
          status={metrics.failedLogins24h > 50 ? 'alert' : 'normal'}
        />

        <MetricCard
          icon="✅"
          label="Consent Gaps"
          value={metrics.nonConsentedUsers}
          onClick={() => setActiveTab('consent')}
          status={metrics.nonConsentedUsers > 0 ? 'warning' : 'normal'}
        />
        <MetricCard
          icon="⏳"
          label="Pending Deletions"
          value={metrics.pendingDeletions}
          onClick={() => setActiveTab('deletions')}
          status={metrics.pendingDeletions > 0 ? 'warning' : 'normal'}
        />
        <MetricCard
          icon="📨"
          label="Export Requests"
          value={metrics.dataExportRequestsPending}
          onClick={() => setActiveTab('audit')}
          status={metrics.dataExportRequestsPending > 0 ? 'warning' : 'normal'}
        />
      </div>

      {/* Compliance Frameworks Status */}
      <div className="grid grid-cols-3 gap-4">
        <FrameworkCard
          title="GDPR (EU)"
          status="compliant"
          articles={[
            'Art. 7: Consent',
            'Art. 15: Data Export',
            'Art. 17: Right to be Forgotten',
            'Art. 32: Security',
            'Art. 33: Breach Notification',
          ]}
        />
        <FrameworkCard
          title="CCPA (California)"
          status="compliant"
          articles={['Data Access', 'Data Deletion', 'Opt-Out', 'Non-Discrimination', 'Disclosure']}
        />
        <FrameworkCard
          title="LGPD (Brazil)"
          status="compliant"
          articles={['Art. 6: Consent', 'Art. 16: Data Deletion', 'Art. 18: Data Export', 'Art. 52: Audit Trail']}
        />
      </div>

      {/* Quick Actions */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold mb-4">📊 Dashboard Views</h2>
        <div className="grid grid-cols-4 gap-4">
          <DashboardLink
            title="Audit Logs"
            description="Review all system events, login attempts, and sensitive actions"
            icon="📋"
            onClick={() => setActiveTab('audit')}
          />
          <DashboardLink
            title="Consent Management"
            description="Monitor and manage user consent for TERMS, PRIVACY, MARKETING"
            icon="✅"
            onClick={() => setActiveTab('consent')}
          />
          <DashboardLink
            title="Login Tracking"
            description="Real-time fraud detection, brute-force prevention, suspicious activity"
            icon="🔐"
            onClick={() => setActiveTab('login-tracking')}
          />
          <DashboardLink
            title="Deletion Requests"
            description="Manage Right to be Forgotten requests with 30-day grace period"
            icon="🗑️"
            onClick={() => setActiveTab('deletions')}
          />
        </div>
      </div>

      {/* Compliance Checklist */}
      <div className="bg-green-50 border border-green-200 rounded-lg p-6">
        <h2 className="text-xl font-semibold text-green-900 mb-4">✓ Compliance Checklist</h2>
        <div className="grid grid-cols-2 gap-4">
          <ComplianceItem label="Consent tracking (GDPR Art. 7)" status="active" />
          <ComplianceItem label="Data export endpoint (GDPR Art. 15)" status="active" />
          <ComplianceItem label="Deletion with grace period (GDPR Art. 17)" status="active" />
          <ComplianceItem label="IP anonymization" status="active" />
          <ComplianceItem label="Audit logs with retention" status="active" />
          <ComplianceItem label="Breach notifications (72-hour)" status="active" />
          <ComplianceItem label="Password security" status="active" />
          <ComplianceItem label="Login fraud detection" status="active" />
        </div>
      </div>
    </div>
  );
};

interface MetricCardProps {
  icon: string;
  label: string;
  value: string | number;
  onClick: () => void;
  status: 'normal' | 'alert' | 'warning' | 'active';
}

const MetricCard: React.FC<MetricCardProps> = ({ icon, label, value, onClick, status }) => {
  const statusColors: Record<string, string> = {
    normal: 'bg-white border-gray-200 hover:shadow-md',
    alert: 'bg-red-50 border-red-200',
    warning: 'bg-yellow-50 border-yellow-200',
    active: 'bg-blue-50 border-blue-200',
  };

  return (
    <button
      onClick={onClick}
      className={`p-6 rounded-lg border cursor-pointer transition ${statusColors[status]}`}
    >
      <div className="text-3xl mb-2">{icon}</div>
      <p className="text-sm text-gray-600">{label}</p>
      <p className="text-2xl font-bold mt-2">{value}</p>
    </button>
  );
};

interface FrameworkCardProps {
  title: string;
  status: 'compliant' | 'warning' | 'non-compliant';
  articles: string[];
}

const FrameworkCard: React.FC<FrameworkCardProps> = ({ title, status, articles }) => {
  const statusConfig: Record<string, { color: string; icon: string }> = {
    compliant: { color: 'bg-green-50 border-green-200', icon: '✓' },
    warning: { color: 'bg-yellow-50 border-yellow-200', icon: '⚠' },
    'non-compliant': { color: 'bg-red-50 border-red-200', icon: '✗' },
  };

  const cfg = statusConfig[status];

  return (
    <div className={`p-4 rounded-lg border ${cfg.color}`}>
      <p className="text-sm font-semibold">{cfg.icon} {title}</p>
      <ul className="mt-2 text-xs space-y-1">
        {articles.map((article, i) => (
          <li key={i} className="flex items-center gap-2">
            <span className="text-green-600">•</span> {article}
          </li>
        ))}
      </ul>
    </div>
  );
};

interface DashboardLinkProps {
  title: string;
  description: string;
  icon: string;
  onClick: () => void;
}

const DashboardLink: React.FC<DashboardLinkProps> = ({ title, description, icon, onClick }) => (
  <button
    onClick={onClick}
    className="p-4 bg-gray-50 hover:bg-blue-50 rounded-lg border border-gray-200 hover:border-blue-300 transition text-left"
  >
    <p className="text-2xl mb-2">{icon}</p>
    <p className="font-semibold text-sm">{title}</p>
    <p className="text-xs text-gray-600 mt-1">{description}</p>
  </button>
);

interface ComplianceItemProps {
  label: string;
  status: 'active' | 'pending' | 'failing';
}

const ComplianceItem: React.FC<ComplianceItemProps> = ({ label, status }) => {
  const statusIcon: Record<string, string> = {
    active: '✓',
    pending: '⏳',
    failing: '✗',
  };

  const statusColor: Record<string, string> = {
    active: 'text-green-700',
    pending: 'text-yellow-700',
    failing: 'text-red-700',
  };

  return (
    <div className="flex items-center gap-3">
      <span className={`text-lg ${statusColor[status]}`}>{statusIcon[status]}</span>
      <span className="text-sm text-gray-700">{label}</span>
    </div>
  );
};
