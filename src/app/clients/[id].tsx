import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter, useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import type { Client } from '../../types/client';
import { STAGE_LABELS, STAGE_COLORS } from '../../types/client';

export default function ClientDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const navigation = useNavigation();
  const [client, setClient] = useState<Client | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Set header with back button and client name
  useEffect(() => {
    navigation.setOptions({
      headerShown: true,
      headerTitle: client?.full_name ?? '客戶詳情',
      headerBackTitle: '返回',
      headerLeft: () => (
        <TouchableOpacity
          onPress={() => router.back()}
          style={{ marginLeft: 4, padding: 8 }}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="chevron-back" size={24} color="#2563EB" />
        </TouchableOpacity>
      ),
    });
  }, [client, navigation]);

  useEffect(() => {
    if (!id || id === 'demo-client-id') {
      // Demo mode — show placeholder
      setIsLoading(false);
      return;
    }

    const fetchClient = async () => {
      try {
        const { data, error: fetchError } = await supabase
          .from('clients')
          .select('*')
          .eq('id', id)
          .single();

        if (fetchError) throw fetchError;
        setClient(data as Client);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : '無法載入客戶資料');
      } finally {
        setIsLoading(false);
      }
    };

    fetchClient();
  }, [id]);

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#2563EB" />
        </View>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.errorText}>⚠️ {error}</Text>
        </View>
      </SafeAreaView>
    );
  }

  // Demo / placeholder state
  if (!client) {
    return (
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.placeholder}>
          <Text style={styles.placeholderIcon}>👤</Text>
          <Text style={styles.placeholderTitle}>客戶詳情 — Sprint 2</Text>
          <Text style={styles.placeholderSub}>
            將顯示：{'\n'}
            • 客戶基本資料 &amp; AI 摘要{'\n'}
            • 預算 / 地區偏好{'\n'}
            • 互動記錄時間線{'\n'}
            • AI 生成跟進建議{'\n'}
            • 一鍵 WhatsApp 訊息
          </Text>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // Real client data
  const stageColor = STAGE_COLORS[client.stage];

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* Header */}
        <View style={styles.profileHeader}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{client.full_name.charAt(0)}</Text>
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.clientName}>{client.full_name}</Text>
            <Text style={styles.clientPhone}>{client.phone ?? '未有電話'}</Text>
          </View>
          <View style={[styles.stageBadge, { backgroundColor: stageColor + '22' }]}>
            <Text style={[styles.stageText, { color: stageColor }]}>
              {STAGE_LABELS[client.stage]}
            </Text>
          </View>
        </View>

        {/* AI Score */}
        {client.ai_score !== undefined && client.ai_score !== null && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>AI 評分</Text>
            <Text style={styles.aiScore}>{client.ai_score}</Text>
            {client.ai_summary && (
              <Text style={styles.aiSummary}>{client.ai_summary}</Text>
            )}
          </View>
        )}

        {/* Budget */}
        {(client.budget_min || client.budget_max) && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>預算</Text>
            <Text style={styles.cardValue}>
              HK${formatHKD(client.budget_min)} – HK${formatHKD(client.budget_max)}
            </Text>
          </View>
        )}

        {/* Placeholder for interactions timeline */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>互動記錄</Text>
          <Text style={styles.cardSubtle}>Sprint 2 — 錄音 &amp; AI 摘要</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function formatHKD(val?: number | null): string {
  if (!val) return '—';
  return val >= 1_000_000
    ? `${(val / 1_000_000).toFixed(0)}M`
    : `${(val / 1_000).toFixed(0)}K`;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F8FAFC' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  errorText: { fontSize: 15, color: '#EF4444' },
  content: { padding: 20, gap: 12 },
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  placeholderIcon: { fontSize: 56, marginBottom: 16 },
  placeholderTitle: { fontSize: 18, fontWeight: '700', color: '#0F172A', marginBottom: 8 },
  placeholderSub: { fontSize: 14, color: '#64748B', textAlign: 'center', lineHeight: 24 },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    gap: 12,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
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
  profileInfo: { flex: 1 },
  clientName: { fontSize: 18, fontWeight: '700', color: '#0F172A' },
  clientPhone: { fontSize: 13, color: '#64748B', marginTop: 2 },
  stageBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  stageText: { fontSize: 12, fontWeight: '600' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  cardTitle: { fontSize: 12, fontWeight: '600', color: '#94A3B8', textTransform: 'uppercase', marginBottom: 6 },
  cardValue: { fontSize: 17, fontWeight: '600', color: '#0F172A' },
  cardSubtle: { fontSize: 14, color: '#94A3B8' },
  aiScore: { fontSize: 40, fontWeight: '800', color: '#2563EB' },
  aiSummary: { fontSize: 14, color: '#475569', marginTop: 6, lineHeight: 20 },
});
