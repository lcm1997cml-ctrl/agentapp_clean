import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  Alert,
} from 'react-native';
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
                  color={row.destructive ? '#EF4444' : '#475569'}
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
                <Ionicons name="chevron-forward" size={16} color="#CBD5E1" />
              )}
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.version}>AI Property CRM · v1.0.0 · Sprint 1</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F8FAFC' },
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 16 },
  header: { marginBottom: 20 },
  title: { fontSize: 22, fontWeight: '700', color: '#0F172A' },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    gap: 14,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#fff', fontSize: 22, fontWeight: '700' },
  profileName: { fontSize: 17, fontWeight: '700', color: '#0F172A' },
  profileEmail: { fontSize: 13, color: '#64748B', marginTop: 2 },
  section: {
    backgroundColor: '#fff',
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E2E8F0',
  },
  rowLast: { borderBottomWidth: 0 },
  rowDisabled: { opacity: 0.6 },
  rowLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  rowIcon: { marginRight: 12 },
  rowLabel: { fontSize: 15, color: '#0F172A' },
  rowValue: { fontSize: 13, color: '#94A3B8', marginRight: 4, maxWidth: 120 },
  destructiveText: { color: '#EF4444' },
  version: {
    textAlign: 'center',
    color: '#CBD5E1',
    fontSize: 12,
    marginTop: 24,
  },
});
