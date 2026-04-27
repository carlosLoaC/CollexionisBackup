/**
 * Audit Dashboard - System Administration
 * GDPR/CCPA/LGPD Compliance Monitoring
 * Real-time audit logs, compliance events, and system metrics
 */

import React, { useState, useEffect } from 'react';

interface AuditLogEntry {
  id: string;
  timestamp: string;
  authUserId: string;
  action: string;
  entity: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
  ipHash: string;
  reason: string;
  result: 'SUCCESS' | 'FAILURE';
  errorCode?: string;
  metadata?: Record<string, unknown>;
}

interface AuditFilterOptions {
  severity?: string;
  action?: string;
  dateRange?: { from: string; to: string };
}

export const AuditDashboard: React.FC = () => {
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState<AuditFilterOptions>({});
  const [totalEvents, setTotalEvents] = useState(0);

  useEffect(() => {
    fetchAuditLogs();
  }, [filters]);

  const fetchAuditLogs = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.severity) params.append('severity', filters.severity);
      if (filters.action) params.append('action', filters.action);
      if (filters.dateRange) {
        params.append('from', filters.dateRange.from);
        params.append('to', filters.dateRange.to);
      }

      const response = await fetch(`/api/auth/individual/auth/admin/compliance/audit-logs?${params}`, {
        credentials: 'include',
      });

      if (!response.ok) throw new Error('Failed to fetch audit logs');
      const data = await response.json();
      setAuditLogs(Array.isArray(data.logs) ? data.logs : []);
      setTotalEvents(data.total ?? 0);
    } catch (error) {
      console.error('Error fetching audit logs:', error);
    } finally {
      setLoading(false);
    }
  };

  const getSeverityColor = (severity: string) => {
    const colors: Record<string, string> = {
      CRITICAL: 'text-red-600 bg-red-50',
      HIGH: 'text-orange-600 bg-orange-50',
      MEDIUM: 'text-yellow-600 bg-yellow-50',
      LOW: 'text-blue-600 bg-blue-50',
      INFO: 'text-gray-600 bg-gray-50',
    };
    return colors[severity] || colors.INFO;
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold">Audit & Compliance Dashboard</h1>
        <button
          onClick={() => fetchAuditLogs()}
          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
        >
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-3 gap-4 p-4 bg-white rounded-lg shadow">
        <div>
          <label className="block text-sm font-medium mb-1">Severity</label>
          <select
            value={filters.severity || ''}
            onChange={(e) => setFilters({ ...filters, severity: e.target.value || undefined })}
            className="w-full px-3 py-2 border border-gray-300 rounded"
          >
            <option value="">All Severities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
            <option value="INFO">Info</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Action</label>
          <input
            type="text"
            placeholder="login_success, signup, etc"
            value={filters.action || ''}
            onChange={(e) => setFilters({ ...filters, action: e.target.value || undefined })}
            className="w-full px-3 py-2 border border-gray-300 rounded"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Date Range</label>
          <input
            type="date"
            className="w-full px-3 py-2 border border-gray-300 rounded"
            onChange={(e) =>
              setFilters({
                ...filters,
                dateRange: { ...filters.dateRange, from: e.target.value } as any,
              })
            }
          />
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-4">
        <StatCard label="Total Events" value={totalEvents} color="blue" />
        <StatCard label="Critical Alerts" value={auditLogs.filter(l => l.severity === 'CRITICAL').length} color="red" />
        <StatCard label="Failures" value={auditLogs.filter(l => l.result === 'FAILURE').length} color="orange" />
        <StatCard label="Success Rate" value={`${(100 - ((auditLogs.filter(l => l.result === 'FAILURE').length / auditLogs.length) * 100)).toFixed(1)}%`} color="green" />
      </div>

      {/* Audit Logs Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-100 border-b">
            <tr>
              <th className="px-4 py-2 text-left">Timestamp</th>
              <th className="px-4 py-2 text-left">Action</th>
              <th className="px-4 py-2 text-left">Entity</th>
              <th className="px-4 py-2 text-left">Severity</th>
              <th className="px-4 py-2 text-left">Result</th>
              <th className="px-4 py-2 text-left">IP (hashed)</th>
              <th className="px-4 py-2 text-left">Reason</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-4 text-center">Loading...</td>
              </tr>
            ) : auditLogs.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-4 text-center text-gray-500">No audit logs found</td>
              </tr>
            ) : (
              auditLogs.map((log) => (
                <tr key={log.id} className="border-b hover:bg-gray-50">
                  <td className="px-4 py-2 text-sm">{new Date(log.timestamp).toLocaleString()}</td>
                  <td className="px-4 py-2 text-sm font-medium">{log.action}</td>
                  <td className="px-4 py-2 text-sm">{log.entity}</td>
                  <td className="px-4 py-2">
                    <span className={`px-2 py-1 rounded text-xs font-medium ${getSeverityColor(log.severity)}`}>
                      {log.severity}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-sm">
                    <span className={log.result === 'SUCCESS' ? 'text-green-600' : 'text-red-600'}>
                      {log.result}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-sm font-mono text-gray-500">{log.ipHash.substring(0, 16)}...</td>
                  <td className="px-4 py-2 text-sm text-gray-600">{log.reason}</td>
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
  color: 'blue' | 'red' | 'orange' | 'green';
}

const StatCard: React.FC<StatCardProps> = ({ label, value, color }) => {
  const bgColors: Record<string, string> = {
    blue: 'bg-blue-50 border-blue-200',
    red: 'bg-red-50 border-red-200',
    orange: 'bg-orange-50 border-orange-200',
    green: 'bg-green-50 border-green-200',
  };

  const textColors: Record<string, string> = {
    blue: 'text-blue-700',
    red: 'text-red-700',
    orange: 'text-orange-700',
    green: 'text-green-700',
  };

  return (
    <div className={`p-4 rounded-lg border ${bgColors[color]}`}>
      <p className="text-sm text-gray-600">{label}</p>
      <p className={`text-2xl font-bold ${textColors[color]}`}>{value}</p>
    </div>
  );
};
