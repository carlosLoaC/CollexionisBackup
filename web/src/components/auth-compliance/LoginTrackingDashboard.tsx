/**
 * Login Tracking & Fraud Detection Dashboard
 * Real-time monitoring of login attempts, brute-force attacks, and suspicious activity
 */

import React, { useState, useEffect } from 'react';

interface LoginAttempt {
  id: string;
  email: string;
  authUserId: string | null;
  ipHash: string;
  success: boolean;
  failureReason?: string;
  attemptedAt: string;
}

interface FraudAlert {
  id: string;
  type: 'USER_LOCKOUT' | 'IP_BAN' | 'SUSPICIOUS_PATTERN' | 'BREACH_DETECTED';
  email: string;
  ipHashPrefix: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  message: string;
  detectedAt: string;
  resolved: boolean;
}

export const LoginTrackingDashboard: React.FC = () => {
  const [recentAttempts, setRecentAttempts] = useState<LoginAttempt[]>([]);
  const [alerts, setAlerts] = useState<FraudAlert[]>([]);
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState({
    totalLoginAttempts: 0,
    successRate: 0,
    failedAttempts: 0,
    activeAlerts: 0,
    lockedAccounts: 0,
    bannedIPs: 0,
  });
  const [selectedEmail, setSelectedEmail] = useState('');
  const [selectedIP, setSelectedIP] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'failures' | 'alerts'>('all');

  useEffect(() => {
    fetchDashboardData();
    // Poll every 30 seconds
    const interval = setInterval(fetchDashboardData, 30000);
    return () => clearInterval(interval);
  }, []);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const [attemptsRes, alertsRes, statsRes] = await Promise.all([
        fetch('/api/auth/individual/auth/admin/compliance/login-attempts?limit=50', {
          credentials: 'include',
        }),
        fetch('/api/auth/individual/auth/admin/compliance/fraud-alerts?limit=20', {
          credentials: 'include',
        }),
        fetch('/api/auth/individual/auth/admin/compliance/login-stats', {
          credentials: 'include',
        }),
      ]);

      if (attemptsRes.ok) {
        const data = await attemptsRes.json();
        setRecentAttempts(
          activeFilter === 'failures'
            ? data.attempts.filter((a: LoginAttempt) => !a.success)
            : data.attempts
        );
      }

      if (alertsRes.ok) {
        const data = await alertsRes.json();
        setAlerts(
          activeFilter === 'alerts'
            ? data.alerts
            : data.alerts.filter((a: FraudAlert) => !a.resolved)
        );
      }

      if (statsRes.ok) {
        setStats(await statsRes.json());
      }
    } catch (error) {
      console.error('Error fetching login tracking data:', error);
    } finally {
      setLoading(false);
    }
  };

  const getSeverityColor = (severity: string) => {
    const colors: Record<string, string> = {
      CRITICAL: 'bg-red-100 text-red-700',
      HIGH: 'bg-orange-100 text-orange-700',
      MEDIUM: 'bg-yellow-100 text-yellow-700',
    };
    return colors[severity] || colors.MEDIUM;
  };

  const getAlertIcon = (type: string) => {
    const icons: Record<string, string> = {
      USER_LOCKOUT: '🔒',
      IP_BAN: '⛔',
      SUSPICIOUS_PATTERN: '⚠️',
      BREACH_DETECTED: '🚨',
    };
    return icons[type] || '❓';
  };

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-3xl font-bold">Login Tracking & Fraud Detection</h1>

      {/* Live Statistics */}
      <div className="grid grid-cols-3 gap-4">
        <StatCard label="Success Rate" value={`${stats.successRate.toFixed(1)}%`} color="green" />
        <StatCard label="Active Alerts" value={stats.activeAlerts} color="red" />
        <StatCard label="Locked Accounts / Banned IPs" value={`${stats.lockedAccounts} / ${stats.bannedIPs}`} color="orange" />
      </div>

      {/* Fraud Alerts */}
      {alerts.length > 0 && (
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold mb-4">⚠️ Active Fraud Alerts</h2>
          <div className="space-y-3">
            {alerts.slice(0, 10).map((alert) => (
              <div key={alert.id} className={`p-4 rounded-lg border-l-4 ${getSeverityColor(alert.severity)}`}>
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <p className="font-semibold">
                      {getAlertIcon(alert.type)} {alert.type.replace('_', ' ')}
                    </p>
                    <p className="text-sm mt-1">{alert.message}</p>
                    <p className="text-xs mt-2 opacity-75">
                      Email: {alert.email} | IP: {alert.ipHashPrefix}... | {new Date(alert.detectedAt).toLocaleString()}
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setSelectedEmail(alert.email);
                      fetchDashboardData();
                    }}
                    className="ml-4 px-3 py-1 bg-blue-600 text-white rounded text-sm hover:bg-blue-700"
                  >
                    View
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex gap-2 bg-white p-4 rounded-lg shadow">
        {(['all', 'failures', 'alerts'] as const).map((filter) => (
          <button
            key={filter}
            onClick={() => setActiveFilter(filter)}
            className={`px-4 py-2 rounded font-medium transition ${
              activeFilter === filter
                ? 'bg-blue-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {filter.charAt(0).toUpperCase() + filter.slice(1)}
            {filter === 'all'
              ? ` (${recentAttempts.length})`
              : filter === 'failures'
              ? ` (${recentAttempts.filter((a) => !a.success).length})`
              : ` (${alerts.length})`}
          </button>
        ))}
      </div>

      {/* Login Attempts Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-100 border-b">
            <tr>
              <th className="px-4 py-2 text-left">Timestamp</th>
              <th className="px-4 py-2 text-left">Email</th>
              <th className="px-4 py-2 text-left">IP (hashed)</th>
              <th className="px-4 py-2 text-left">Status</th>
              <th className="px-4 py-2 text-left">Failure Reason</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-4 text-center">Loading...</td>
              </tr>
            ) : recentAttempts.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-4 text-center text-gray-500">No login attempts found</td>
              </tr>
            ) : (
              recentAttempts.map((attempt) => (
                <tr key={attempt.id} className="border-b hover:bg-gray-50">
                  <td className="px-4 py-2">{new Date(attempt.attemptedAt).toLocaleString()}</td>
                  <td className="px-4 py-2">{attempt.email}</td>
                  <td className="px-4 py-2 font-mono text-xs text-gray-500">
                    {attempt.ipHash.substring(0, 16)}...
                  </td>
                  <td className="px-4 py-2">
                    <span
                      className={`px-2 py-1 rounded text-xs font-medium ${
                        attempt.success
                          ? 'bg-green-100 text-green-700'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {attempt.success ? 'SUCCESS' : 'FAILED'}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-xs text-gray-600">
                    {attempt.failureReason || '-'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

interface StatCardProps {
  label: string;
  value: string | number;
  color: 'green' | 'red' | 'orange';
}

const StatCard: React.FC<StatCardProps> = ({ label, value, color }) => {
  const colorMap: Record<string, string> = {
    green: 'bg-green-50 text-green-700 border-green-200',
    red: 'bg-red-50 text-red-700 border-red-200',
    orange: 'bg-orange-50 text-orange-700 border-orange-200',
  };

  return (
    <div className={`p-4 rounded-lg border ${colorMap[color]}`}>
      <p className="text-sm opacity-75">{label}</p>
      <p className="text-2xl font-bold">{value}</p>
    </div>
  );
};
