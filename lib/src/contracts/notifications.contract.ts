export type NotificationStatus = 'UNREAD' | 'READ' | 'ARCHIVED';

export type GovernanceNotification = {
  id: string;
  suggestionId: string;
  recipientId: string;
  type: string;
  status: NotificationStatus;
  title: string;
  body?: string;
  actionUrl?: string;
  createdAt: string;
  readAt?: string;
  archivedAt?: string;
};

export type GovernanceNotificationListResponse = {
  data: GovernanceNotification[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
};

export type RegisterPushTokenRequest = {
  token: string;
  platform: 'ios' | 'android' | 'web';
};

export type DeregisterPushTokenRequest = {
  token: string;
};
