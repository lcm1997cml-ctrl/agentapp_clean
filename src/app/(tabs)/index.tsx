import { View, Text, StyleSheet, SafeAreaView, TouchableOpacity } from 'react-native';
import { useAuthStore } from '../../stores/authStore';

export default function DashboardScreen() {
  const profile = useAuthStore((s) => s.profile);
  const signOut = useAuthStore((s) => s.signOut);

  const greeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return '早晨';
    if (hour < 18) return '下午好';
    return '晚上好';
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>{greeting()}，</Text>
            <Text style={styles.name}>{profile?.full_name ?? '經紀'} 👋</Text>
          </View>
          <TouchableOpacity style={styles.signOutBtn} onPress={signOut}>
            <Text style={styles.signOutText}>登出</Text>
          </TouchableOpacity>
        </View>

        {/* Placeholder summary cards — Sprint 2+ will populate real data */}
        <View style={styles.cardRow}>
          <SummaryCard label="今日跟進" value="—" color="#2563EB" />
          <SummaryCard label="活躍客戶" value="—" color="#10B981" />
        </View>
        <View style={styles.cardRow}>
          <SummaryCard label="本月成交" value="—" color="#F59E0B" />
          <SummaryCard label="AI 評分 ≥ 80" value="—" color="#8B5CF6" />
        </View>

        <View style={styles.placeholder}>
          <Text style={styles.placeholderIcon}>🚧</Text>
          <Text style={styles.placeholderTitle}>Dashboard — Sprint 2</Text>
          <Text style={styles.placeholderSub}>
            下一個 Sprint 將顯示：今日待跟進清單、AI 評分排行、錄音快捷入口
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

function SummaryCard({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) {
  return (
    <View style={[styles.card, { borderLeftColor: color }]}>
      <Text style={styles.cardValue}>{value}</Text>
      <Text style={styles.cardLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F8FAFC' },
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 16 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: 24,
  },
  greeting: { fontSize: 14, color: '#64748B' },
  name: { fontSize: 22, fontWeight: '700', color: '#0F172A' },
  signOutBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FEE2E2',
  },
  signOutText: { fontSize: 13, color: '#EF4444', fontWeight: '600' },
  cardRow: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  card: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    borderLeftWidth: 4,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  cardValue: { fontSize: 28, fontWeight: '700', color: '#0F172A' },
  cardLabel: { fontSize: 12, color: '#64748B', marginTop: 2 },
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  placeholderIcon: { fontSize: 48, marginBottom: 12 },
  placeholderTitle: { fontSize: 18, fontWeight: '700', color: '#0F172A', marginBottom: 8 },
  placeholderSub: { fontSize: 14, color: '#64748B', textAlign: 'center', lineHeight: 22 },
});
