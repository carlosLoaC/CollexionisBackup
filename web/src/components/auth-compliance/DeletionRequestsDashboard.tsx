/**
 * Account Deletion Requests Dashboard
 * GDPR Art. 17 - Right to be Forgotten
 * Manage 30-day grace period deletion requests with cancellation option
 */

import React, { useState, useEffect } from 'react';

interface DeletionRequest {
  id: string;
  authUserId: string;
  actorId: string;
  requestedAt: string;
  status: 'PENDING' | 'SCHEDULED' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  gracePeriodEnd: string;
  deletedAt?: string;
  deletionReason?: string;
  canCancel: boolean;
  daysRemaining: number;
}

export const DeletionRequestsDashboard: React.FC = () => {
  const [requests, setRequests] = useState<DeletionRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState({
    totalRequests: 0,
    pending: 0,
    scheduled: 0,
    completed: 0,
    cancelled: 0,
  });
  const [expandedRequest, setExpandedRequest] = useState<string | null>(null);
  const [showCancelConfirm, setShowCancelConfirm] = useState<string | null>(null);

  useEffect(() => {
    fetchDeletionRequests();
    // Refresh every minute to update grace period countdown
    const interval = setInterval(fetchDeletionRequests, 60000);
    return () => clearInterval(interval);
  }, []);

  const fetchDeletionRequests = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/auth/individual/auth/admin/compliance/deletion-requests', {
        credentials: 'include',
      });

      if (!response.ok) throw new Error('Failed to fetch deletion requests');
      const data = await response.json();
      setRequests(Array.isArray(data.requests) ? data.requests : []);
      setStats(data.stats ?? stats);
    } catch (error) {
      console.error('Error fetching deletion requests:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCancelDeletion = async (requestId: string) => {
    try {
      const response = await fetch(`/api/auth/individual/auth/gdpr/delete/${requestId}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({}),
      });

      if (!response.ok) throw new Error('Failed to cancel deletion request');
      setShowCancelConfirm(null);
      fetchDeletionRequests();
    } catch (error) {
      console.error('Error cancelling deletion:', error);
    }
  };

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      PENDING: 'bg-yellow-100 text-yellow-700',
      SCHEDULED: 'bg-orange-100 text-orange-700',
      COMPLETED: 'bg-red-100 text-red-700',
      FAILED: 'bg-gray-100 text-gray-700',
      CANCELLED: 'bg-blue-100 text-blue-700',
    };
    return colors[status] || colors.PENDING;
  };

  const getGraceProgressPercent = (request: DeletionRequest) => {
    const total = new Date(request.gracePeriodEnd).getTime() - new Date(request.requestedAt).getTime();
    const remaining =
      new Date(request.gracePeriodEnd).getTime() - new Date().getTime();
    return Math.max(0, Math.min(100, (remaining / total) * 100));
  };

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-3xl font-bold">Account Deletion Requests (GDPR Art. 17)</h1>

      {/* Statistics */}
      <div className="grid grid-cols-5 gap-4">
        <StatCard label="Total Requests" value={stats.totalRequests} color="blue" />
        <StatCard label="Pending" value={stats.pending} color="yellow" />
        <StatCard label="Scheduled" value={stats.scheduled} color="orange" />
        <StatCard label="Completed" value={stats.completed} color="red" />
        <StatCard label="Cancelled" value={stats.cancelled} color="green" />
      </div>

      {/* Deletion Requests Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        {loading ? (
          <div className="p-6 text-center text-gray-500">Loading...</div>
        ) : requests.length === 0 ? (
          <div className="p-6 text-center text-gray-500">No deletion requests found</div>
        ) : (
          <table className="w-full">
            <thead className="bg-gray-100 border-b">
              <tr>
                <th className="px-4 py-2 text-left">Requested At</th>
                <th className="px-4 py-2 text-left">User ID</th>
                <th className="px-4 py-2 text-left">Status</th>
                <th className="px-4 py-2 text-left">Grace Period</th>
                <th className="px-4 py-2 text-left">Days Remaining</th>
                <th className="px-4 py-2 text-left">Actions</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((request) => (
                <React.Fragment key={request.id}>
                  <tr className="border-b hover:bg-gray-50">
                    <td className="px-4 py-3">
                      {new Date(request.requestedAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 font-mono text-sm">
                      {request.authUserId.substring(0, 8)}...
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 rounded text-xs font-medium ${getStatusColor(request.status)}`}>
                        {request.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className="bg-blue-600 h-2 rounded-full transition-all"
                          style={{ width: `${getGraceProgressPercent(request)}%` }}
                        />
                      </div>
                      <p className="text-xs text-gray-500 mt-1">
                        {new Date(request.gracePeriodEnd).toLocaleDateString()}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      <span className={request.daysRemaining <= 3 ? 'text-red-600' : ''}>
                        {request.daysRemaining} days
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <button
                          onClick={() =>
                            setExpandedRequest(expandedRequest === request.id ? null : request.id)
                          }
                          className="px-3 py-1 bg-gray-200 rounded text-sm hover:bg-gray-300"
                        >
                          {expandedRequest === request.id ? 'Hide' : 'Details'}
                        </button>
                        {request.canCancel && (
                          <button
                            onClick={() => setShowCancelConfirm(request.id)}
                            className="px-3 py-1 bg-blue-600 text-white rounded text-sm hover:bg-blue-700"
                          >
                            Restore
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>

                  {/* Expanded Details */}
                  {expandedRequest === request.id && (
                    <tr className="bg-gray-50">
                      <td colSpan={6} className="px-4 py-4">
                        <div className="space-y-2">
                          <p>
                            <span className="font-semibold">Auth User ID:</span> {request.authUserId}
                          </p>
                          <p>
                            <span className="font-semibold">Actor ID:</span> {request.actorId}
                          </p>
                          {request.deletionReason && (
                            <p>
                              <span className="font-semibold">Reason:</span> {request.deletionReason}
                            </p>
                          )}
                          {request.status === 'COMPLETED' && request.deletedAt && (
                            <p>
                              <span className="font-semibold">Deleted At:</span>{' '}
                              {new Date(request.deletedAt).toLocaleString()}
                            </p>
                          )}

                          {/* Cancel Confirmation */}
                          {showCancelConfirm === request.id && (
                            <div className="mt-4 p-3 bg-blue-50 rounded border border-blue-200">
                              <p className="text-sm mb-3">
                                Are you sure you want to restore this account? The user will be able
                                to log in again.
                              </p>
                              <div className="flex gap-2">
                                <button
                                  onClick={() => handleCancelDeletion(request.id)}
                                  className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
                                >
                                  Yes, Restore
                                </button>
                                <button
                                  onClick={() => setShowCancelConfirm(null)}
                                  className="px-4 py-2 bg-gray-300 rounded hover:bg-gray-400"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Grace Period Information */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
        <h3 className="font-semibold text-blue-900 mb-2">✓ GDPR Art. 17 Right to be Forgotten</h3>
        <ul className="text-sm text-blue-800 space-y-1 ml-4 list-disc">
          <li>Users have 30 days grace period to cancel deletion request</li>
          <li>Account is soft-deleted immediately (marked as DISABLED)</li>
          <li>After 30 days, account data is permanently purged</li>
          <li>All related data (inventory, social, preferences) is anonymized or deleted</li>
          <li>Audit logs are retained for 7 years (GDPR compliance)</li>
        </ul>
      </div>
    </div>
  );
};

interface StatCardProps {
  label: string;
  value: number;
  color: 'blue' | 'yellow' | 'orange' | 'red' | 'green';
}

const StatCard: React.FC<StatCardProps> = ({ label, value, color }) => {
  const colorMap: Record<string, string> = {
    blue: 'bg-blue-50 text-blue-700 border-blue-200',
    yellow: 'bg-yellow-50 text-yellow-700 border-yellow-200',
    orange: 'bg-orange-50 text-orange-700 border-orange-200',
    red: 'bg-red-50 text-red-700 border-red-200',
    green: 'bg-green-50 text-green-700 border-green-200',
  };

  return (
    <div className={`p-4 rounded-lg border ${colorMap[color]}`}>
      <p className="text-sm opacity-75">{label}</p>
      <p className="text-2xl font-bold">{value}</p>
    </div>
  );
};
