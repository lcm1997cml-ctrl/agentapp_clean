import { View, Text, StyleSheet, SafeAreaView, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';

export default function ClientsScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>客戶列表</Text>
          <TouchableOpacity style={styles.addBtn} disabled>
            <Text style={styles.addBtnText}>＋ 新客戶</Text>
          </TouchableOpacity>
        </View>

        {/* Placeholder */}
        <View style={styles.placeholder}>
          <Text style={styles.placeholderIcon}>👥</Text>
          <Text style={styles.placeholderTitle}>客戶列表 — Sprint 2</Text>
          <Text style={styles.placeholderSub}>
            將顯示：客戶卡片、AI 評分、跟進狀態、快速搜尋
          </Text>

          {/* Demo navigation to detail page */}
          <TouchableOpacity
            style={styles.demoBtn}
            onPress={() => router.push('/clients/demo-client-id')}
          >
            <Text style={styles.demoBtnText}>預覽客戶詳情頁 →</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F8FAFC' },
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 16 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  title: { fontSize: 22, fontWeight: '700', color: '#0F172A' },
  addBtn: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
    opacity: 0.4,
  },
  addBtnText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  placeholderIcon: { fontSize: 48, marginBottom: 12 },
  placeholderTitle: { fontSize: 18, fontWeight: '700', color: '#0F172A', marginBottom: 8 },
  placeholderSub: { fontSize: 14, color: '#64748B', textAlign: 'center', lineHeight: 22 },
  demoBtn: {
    marginTop: 24,
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: '#EFF6FF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  demoBtnText: { color: '#2563EB', fontWeight: '600', fontSize: 14 },
});
