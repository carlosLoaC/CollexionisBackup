/**
 * Consent Management Dashboard
 * GDPR Art. 7 - Consent Tracking & Management
 * Monitor user consents, audit trails, and revocation history
 */

import React, { useState, useEffect } from 'react';

interface ConsentRecord {
  id: string;
  authUserId: string;
  consentType: 'TERMS' | 'PRIVACY' | 'MARKETING' | 'COOKIES';
  given: boolean;
  givenAt?: string | null;
  revokedAt?: string;
  version?: string | null;
  ipHash?: string | null;
}

interface ConsentAuditTrail {
  id: string;
  consentType: string;
  action: 'GIVEN' | 'REVOKED';
  timestamp: string;
  ipHash?: string | null;
  metadata?: Record<string, unknown>;
}

const formatDateTime = (value?: string | null) => {
  if (!value) return '-';

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '-' : parsed.toLocaleString();
};

export const ConsentDashboard: React.FC = () => {
  const [consents, setConsents] = useState<ConsentRecord[]>([]);
  const [auditTrail, setAuditTrail] = useState<ConsentAuditTrail[]>([]);
  const [selectedUserAuth, setSelectedUserAuth] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [stats, setStats] = useState({
    totalUsers: 0,
    fullyConsented: 0,
    partiallyConsented: 0,
    nonConsented: 0,
  });

  const fetchUserConsents = async () => {
    if (!selectedUserAuth) return;

    setLoading(true);
    setError(null);
    setHasSearched(true);
    try {
      const response = await fetch(`/api/auth/individual/auth/admin/compliance/consents/${selectedUserAuth}`, {
        credentials: 'include',
      });

      if (!response.ok) throw new Error('Failed to fetch consents');
      const data = await response.json();
      setConsents(Array.isArray(data.consents) ? data.consents : []);
      setAuditTrail(Array.isArray(data.auditTrail) ? data.auditTrail : []);
    } catch (error) {
      console.error('Error fetching consents:', error);
      setError(error instanceof Error ? error.message : 'Failed to fetch consents');
      setConsents([]);
      setAuditTrail([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchConsentStats = async () => {
    try {
      const response = await fetch('/api/auth/individual/auth/admin/compliance/consent-stats', {
        credentials: 'include',
      });

      if (!response.ok) throw new Error('Failed to fetch stats');
      setStats(await response.json());
    } catch (error) {
      console.error('Error fetching consent stats:', error);
      setError(error instanceof Error ? error.message : 'Failed to fetch stats');
    }
  };

  useEffect(() => {
    fetchConsentStats();
  }, []);

  const getConsentStatus = (consent: ConsentRecord) => {
    if (consent.given && !consent.revokedAt) return 'Active';
    if (consent.revokedAt) return 'Revoked';
    return 'Denied';
  };

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-3xl font-bold">Consent Management (GDPR Art. 7)</h1>

      {/* Consent Statistics */}
      <div className="grid grid-cols-4 gap-4">
        <StatCard label="Total Users" value={stats.totalUsers} color="blue" />
        <StatCard label="Fully Consented" value={stats.fullyConsented} color="green" />
        <StatCard label="Partially Consented" value={stats.partiallyConsented} color="yellow" />
        <StatCard label="Non-Consented" value={stats.nonConsented} color="red" />
      </div>

      {/* User Consent Lookup */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold mb-4">Search User Consents</h2>
        <div className="flex gap-4 mb-4">
          <input
            type="text"
            placeholder="Enter Auth User ID"
            value={selectedUserAuth}
            onChange={(e) => setSelectedUserAuth(e.target.value)}
            className="flex-1 px-4 py-2 border border-gray-300 rounded"
          />
          <button
            onClick={fetchUserConsents}
            disabled={loading || !selectedUserAuth.trim()}
            className="px-6 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
          >
            Search
          </button>
        </div>

        {loading && <p className="text-gray-500">Loading...</p>}
        {error && <p className="mb-4 text-sm text-red-600">{error}</p>}
        {hasSearched && !loading && !error && consents.length === 0 && (
          <p className="text-sm text-gray-500">No consent records found for this auth user.</p>
        )}

        {consents.length > 0 && (
          <>
            {/* Consents Table */}
            <div className="mb-6">
              <h3 className="text-lg font-medium mb-3">Consent Records</h3>
              <table className="w-full text-sm">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="px-4 py-2 text-left">Type</th>
                    <th className="px-4 py-2 text-left">Status</th>
                    <th className="px-4 py-2 text-left">Given At</th>
                    <th className="px-4 py-2 text-left">Revoked At</th>
                    <th className="px-4 py-2 text-left">Version</th>
                  </tr>
                </thead>
                <tbody>
                  {consents.map((consent) => (
                    <tr key={consent.id} className="border-b hover:bg-gray-50">
                      <td className="px-4 py-2 font-medium">{consent.consentType}</td>
                      <td className="px-4 py-2">
                        <span
                          className={`px-2 py-1 rounded text-xs font-medium ${
                            getConsentStatus(consent) === 'Active'
                              ? 'bg-green-100 text-green-700'
                              : getConsentStatus(consent) === 'Revoked'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-gray-100 text-gray-700'
                          }`}
                        >
                          {getConsentStatus(consent)}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-xs">{formatDateTime(consent.givenAt)}</td>
                      <td className="px-4 py-2 text-xs">
                        {formatDateTime(consent.revokedAt)}
                      </td>
                      <td className="px-4 py-2">{consent.version ? `v${consent.version}` : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Audit Trail */}
            {auditTrail.length > 0 && (
              <div>
                <h3 className="text-lg font-medium mb-3">Consent Audit Trail</h3>
                <table className="w-full text-sm">
                  <thead className="bg-gray-100">
                    <tr>
                      <th className="px-4 py-2 text-left">Type</th>
                      <th className="px-4 py-2 text-left">Action</th>
                      <th className="px-4 py-2 text-left">Timestamp</th>
                      <th className="px-4 py-2 text-left">IP (hashed)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditTrail.map((trail) => (
                      <tr key={trail.id} className="border-b hover:bg-gray-50">
                        <td className="px-4 py-2 font-medium">{trail.consentType}</td>
                        <td className="px-4 py-2">
                          <span
                            className={`px-2 py-1 rounded text-xs font-medium ${
                              trail.action === 'GIVEN'
                                ? 'bg-green-100 text-green-700'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {trail.action}
                          </span>
                        </td>
                        <td className="px-4 py-2 text-xs">{formatDateTime(trail.timestamp)}</td>
                        <td className="px-4 py-2 font-mono text-xs text-gray-500">
                            {trail.ipHash ? `${trail.ipHash.substring(0, 16)}...` : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

interface StatCardProps {
  label: string;
  value: string | number;
  color: string;
}

const StatCard: React.FC<StatCardProps> = ({ label, value, color }) => {
  const colorMap: Record<string, string> = {
    blue: 'bg-blue-50 text-blue-700 border-blue-200',
    green: 'bg-green-50 text-green-700 border-green-200',
    yellow: 'bg-yellow-50 text-yellow-700 border-yellow-200',
    red: 'bg-red-50 text-red-700 border-red-200',
  };

  return (
    <div className={`p-4 rounded-lg border ${colorMap[color]}`}>
      <p className="text-sm opacity-75">{label}</p>
      <p className="text-2xl font-bold">{value}</p>
    </div>
  );
};
