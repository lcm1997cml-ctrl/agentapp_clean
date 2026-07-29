import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../stores/authStore';

interface SettingsRow {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  value?: string;
  onPress?: () => void;
  destructive?: boolean;
  disabled?: boolean;
}

export default function SettingsScreen() {
  const profile = useAuthStore((s) => s.profile);
  const signOut = useAuthStore((s) => s.signOut);

  const handleSignOut = () => {
    Alert.alert('確認登出', '你確定要登出嗎？', [
      { text: '取消', style: 'cancel' },
      { text: '登出', style: 'destructive', onPress: signOut },
    ]);
  };

  const rows: SettingsRow[] = [
    {
      icon: 'person-outline',
      label: '帳號資料',
      value: profile?.email,
      disabled: true,
    },
    {
      icon: 'business-outline',
      label: '公司名稱',
      value: profile?.company_name ?? '未設定',
      disabled: true,
    },
    {
      icon: 'star-outline',
      label: '訂閱計劃',
      value: profile?.subscription_tier ?? 'free',
      disabled: true,
    },
    {
      icon: 'notifications-outline',
      label: '推送通知',
      disabled: true,
    },
    {
      icon: 'language-outline',
      label: '語言',
      value: '繁體中文',
      disabled: true,
    },
    {
      icon: 'log-out-outline',
      label: '登出',
      destructive: true,
      onPress: handleSignOut,
    },
  ];

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>設定</Text>
        </View>

        {/* Profile card */}
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {profile?.full_name?.charAt(0) ?? '?'}
            </Text>
          </View>
          <View>
            <Text style={styles.profileName}>{profile?.full_name ?? '—'}</Text>
            <Text style={styles.profileEmail}>{profile?.email ?? '—'}</Text>
          </View>
        </View>

        {/* Settings list */}
        <View style={styles.section}>
          {rows.map((row, i) => (
            <TouchableOpacity
              key={row.label}
              style={[
                styles.row,
                i === rows.length - 1 && styles.rowLast,
                row.disabled && styles.rowDisabled,
              ]}
              onPress={row.onPress}
              disabled={row.disabled}
            >
              <View style={styles.rowLeft}>
                <Ionicons
                  name={row.icon}
                  size={20}
                  color={row.destructive ? C.danger : C.primary}
                  style={styles.rowIcon}
                />
                <Text style={[styles.rowLabel, row.destructive && styles.destructiveText]}>
                  {row.label}
                </Text>
              </View>
              {row.value && (
                <Text style={styles.rowValue} numberOfLines={1}>
                  {row.value}
                </Text>
              )}
              {!row.disabled && !row.destructive && (
                <Ionicons name="chevron-forward" size={16} color={C.border} />
              )}
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.version}>AI Property CRM · v1.0.0 · Sprint 1</Text>
      </View>
    </SafeAreaView>
  );
}

const C = {
  bg: '#F5F0E8',
  paper: '#FFFFFF',
  border: '#E2DDD5',
  ink: '#172228',
  muted: '#6F7C7D',
  primary: '#1B3A2D',
  mint: '#C8E6C9',
  lime: '#D4E157',
  dark: '#123D37',
  danger: '#EF4444',
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 16 },
  header: { marginBottom: 20 },
  title: { fontSize: 24, fontWeight: '700', color: C.ink },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.dark,
    borderRadius: 14,
    padding: 18,
    marginBottom: 20,
    gap: 14,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: C.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: C.ink, fontSize: 22, fontWeight: '700' },
  profileName: { fontSize: 17, fontWeight: '700', color: '#f5f8f1' },
  profileEmail: { fontSize: 13, color: '#c5d8d0', marginTop: 2 },
  section: {
    backgroundColor: C.paper,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: C.border,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border,
  },
  rowLast: { borderBottomWidth: 0 },
  rowDisabled: { opacity: 0.6 },
  rowLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  rowIcon: { marginRight: 12 },
  rowLabel: { fontSize: 15, color: C.ink },
  rowValue: { fontSize: 13, color: C.muted, marginRight: 4, maxWidth: 120 },
  destructiveText: { color: C.danger },
  version: {
    textAlign: 'center',
    color: C.muted,
    fontSize: 12,
    marginTop: 24,
  },
});
