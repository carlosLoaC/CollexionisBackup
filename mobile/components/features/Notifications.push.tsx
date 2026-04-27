import { GovernanceNotification } from '@collexionis/lib';
import { MaterialIcons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

function getNotificationIconForPush(type: string) {
  const upperType = String(type || '').toUpperCase();

  if (upperType.includes('SUGGESTION_MOVED')) return { icon: 'edit-note', color: '#FFD700' };
  if (upperType.includes('VOTE')) return { icon: 'how-to-vote', color: '#FFD700' };
  if (upperType.includes('APPROVED')) return { icon: 'check-circle', color: '#4CAF50' };
  if (upperType.includes('REJECTED')) return { icon: 'cancel', color: '#F44336' };
  if (upperType.includes('CLOSED')) return { icon: 'lock', color: '#FF9800' };
  if (upperType.includes('RECEIVED')) return { icon: 'mail', color: '#FFD700' };
  if (upperType.includes('OFFER')) return { icon: 'local-offer', color: '#FFD700' };
  return { icon: 'notifications', color: '#999999' };
}

type NotificationPushIconSize = 'small' | 'medium' | 'large';

interface NotificationsPushProps {
  notification: GovernanceNotification;
  size?: NotificationPushIconSize;
}

export function NotificationsPush({ notification, size = 'medium' }: NotificationsPushProps) {
  const { icon, color } = getNotificationIconForPush(notification.type);

  const sizeConfig = {
    small: { iconSize: 20, boxSize: 36 },
    medium: { iconSize: 28, boxSize: 48 },
    large: { iconSize: 40, boxSize: 64 },
  };

  const { iconSize, boxSize } = sizeConfig[size];

  return (
    <View
      style={[
        styles.container,
        {
          width: boxSize,
          height: boxSize,
          backgroundColor: `${color}22`,
        },
      ]}
    >
      <MaterialIcons name={icon as any} size={iconSize} color={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
