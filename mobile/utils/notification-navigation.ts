import { GovernanceNotification } from '@collexionis/lib';

export type NotificationRoutePath =
  | '/(tabs)/Notifications'
  | '/(tabs)/Votations'
  | '/(tabs)/Wiki'
  | '/(tabs)/MyShowcase'
  | '/(tabs)/Variants'
  | '/(tabs)/[transactionId]';

export type NotificationNavigationTarget = {
  pathname: NotificationRoutePath;
  params?: Record<string, string>;
  reason: string;
};

function normalizeType(type: unknown): string {
  return String(type || '').trim().toUpperCase();
}

function normalizeActionUrl(actionUrl: unknown): string {
  return String(actionUrl || '').trim();
}

function extractSuggestionIdFromActionUrl(actionUrl: string): string | null {
  const match = actionUrl.match(/\/governance\/suggestions\/([^/?#]+)/i);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

function extractSuggestionId(input: {
  suggestionId?: unknown;
  actionUrl?: unknown;
  data?: Record<string, unknown> | undefined;
}): string | null {
  const direct = String(input.suggestionId || '').trim();
  if (direct) return direct;

  const fromData = String(input.data?.suggestionId || '').trim();
  if (fromData) return fromData;

  const actionUrl = normalizeActionUrl(input.actionUrl || input.data?.actionUrl);
  if (!actionUrl) return null;

  return extractSuggestionIdFromActionUrl(actionUrl);
}

function resolveSuggestionTarget(
  suggestionId: string | null,
  reason: string,
): NotificationNavigationTarget {
  return {
    pathname: '/(tabs)/Votations',
    params: suggestionId
      ? {
          suggestionId,
          openInspector: '1',
          source: 'notification',
        }
      : undefined,
    reason,
  };
}

function extractItemIdFromActionUrl(actionUrl: string): string | null {
  // Supported shapes: collexionis://variants?itemId=...  or  /variants?itemId=...
  const match = actionUrl.match(/[?&]itemId=([^&#]+)/i);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

function resolveReclassificationTarget(
  data: { actionUrl?: unknown; data?: Record<string, unknown> | undefined },
  reason: string,
): NotificationNavigationTarget | null {
  const actionUrl = normalizeActionUrl(data.actionUrl || data.data?.actionUrl);
  const fromData = String(data.data?.itemId || '').trim();
  const itemId = fromData || (actionUrl ? extractItemIdFromActionUrl(actionUrl) : null);
  if (!itemId) return null;
  return {
    pathname: '/(tabs)/Variants',
    params: { itemId, source: 'notification' },
    reason,
  };
}

function resolveChatThreadTarget(
  data?: Record<string, unknown>,
): NotificationNavigationTarget | null {
  const transactionId = String(
    data?.transactionId
    || data?.threadId
    || data?.conversationId
    || '',
  ).trim();
  if (!transactionId) return null;

  return {
    pathname: '/(tabs)/[transactionId]',
    params: {
      transactionId,
      source: 'push-chat',
    },
    reason: 'push-chat-thread',
  };
}

export function resolveNotificationNavigation(entry: GovernanceNotification): NotificationNavigationTarget {
  const type = normalizeType(entry.type);
  const actionUrl = normalizeActionUrl(entry.actionUrl);
  const suggestionId = extractSuggestionId({
    suggestionId: entry.suggestionId,
    actionUrl,
  });

  if (
    suggestionId ||
    type.includes('SUGGESTION') ||
    type.includes('VOTE') ||
    type.includes('PUBLISHER_REVIEW') ||
    type.includes('ESCALATED') ||
    actionUrl.includes('/governance/suggestions/')
  ) {
    return resolveSuggestionTarget(suggestionId, 'governance-suggestion');
  }

  if (type.includes('INVENTORY_NEEDS_RECLASSIFICATION') || actionUrl.includes('://variants')) {
    const target = resolveReclassificationTarget(
      { actionUrl: entry.actionUrl, data: (entry as any)?.data },
      'inventory-reclassification',
    );
    if (target) return target;
  }

  if (
    type.includes('OFFER') ||
    type.includes('TRANSACTION') ||
    type.includes('BID') ||
    type.includes('PURCHASE')
  ) {
    return {
      pathname: '/(tabs)/MyShowcase',
      reason: 'market-flow',
    };
  }

  if (actionUrl.includes('/wiki/') || type.includes('WIKI')) {
    return {
      pathname: '/(tabs)/Wiki',
      reason: 'wiki-flow',
    };
  }

  return {
    pathname: '/(tabs)/Notifications',
    reason: 'default-notifications',
  };
}

export function resolvePushNavigation(
  data?: Record<string, unknown>,
): NotificationNavigationTarget {
  const type = normalizeType(data?.type);
  const actionUrl = normalizeActionUrl(data?.actionUrl);
  const chatTarget = resolveChatThreadTarget(data);
  if (
    chatTarget
    && (
      type.includes('CHAT')
      || type.includes('MESSAGE')
      || actionUrl.includes('/chat/')
      || actionUrl.includes('/transactions/')
    )
  ) {
    return chatTarget;
  }

  const suggestionId = extractSuggestionId({
    suggestionId: data?.suggestionId,
    actionUrl,
    data,
  });

  if (
    suggestionId ||
    type.includes('SUGGESTION') ||
    type.includes('VOTE') ||
    type.includes('PUBLISHER_REVIEW') ||
    type.includes('ESCALATED') ||
    actionUrl.includes('/governance/suggestions/')
  ) {
    return resolveSuggestionTarget(suggestionId, 'push-governance-suggestion');
  }

  if (type.includes('INVENTORY_NEEDS_RECLASSIFICATION') || actionUrl.includes('://variants')) {
    const target = resolveReclassificationTarget(
      { actionUrl, data },
      'push-inventory-reclassification',
    );
    if (target) return target;
  }

  if (
    type.includes('OFFER') ||
    type.includes('TRANSACTION') ||
    type.includes('BID') ||
    type.includes('PURCHASE')
  ) {
    return {
      pathname: '/(tabs)/MyShowcase',
      reason: 'push-market-flow',
    };
  }

  if (actionUrl.includes('/wiki/') || type.includes('WIKI')) {
    return {
      pathname: '/(tabs)/Wiki',
      reason: 'push-wiki-flow',
    };
  }

  return {
    pathname: '/(tabs)/Notifications',
    reason: 'push-default-notifications',
  };
}
