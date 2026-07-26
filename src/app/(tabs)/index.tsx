import {
  View, Text, StyleSheet, SafeAreaView, ScrollView,
  TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../stores/authStore';
import type { Client, FollowUp } from '../../types/client';
import { STAGE_LABELS, STAGE_COLORS } from '../../types/client';

// ── Helpers ───────────────────────────────────────────────────

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return '早晨';
  if (h < 18) return '下午好';
  return '晚上好';
}

function relativeTime(iso?: string): string {
  if (!iso) return '未有聯絡';
  const diff = Date.now() - new Date(iso).getTime();
  const days = Math.floor(diff / 86_400_000);
  if (days === 0) return '今日';
  if (days === 1) return '昨日';
  if (days < 7) return `${days} 日前`;
  return `${Math.floor(days / 7)} 週前`;
}

function formatDueAt(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(d);
  due.setHours(0, 0, 0, 0);
  const diff = Math.round((due.getTime() - today.getTime()) / 86_400_000);
  if (diff < 0) return `逾期 ${Math.abs(diff)} 日`;
  if (diff === 0) return '今日';
  if (diff === 1) return '明日';
  return `${diff} 日後`;
}

function scoreColor(score?: number): string {
  if (!score) return '#94A3B8';
  if (score >= 80) return '#10B981';
  if (score >= 60) return '#F59E0B';
  return '#94A3B8';
}

// ── Sub-components ────────────────────────────────────────────

function MetricCard({
  label, value, note, color,
}: {
  label: string; value: string | number; note?: string; color: string;
}) {
  return (
    <View style={[styles.metricCard, { borderTopColor: color }]}>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
      {note ? <Text style={[styles.metricNote, { color }]}>{note}</Text> : null}
    </View>
  );
}

function ClientRow({
  client, onPress,
}: {
  client: Client; onPress: () => void;
}) {
  const initial = client.full_name?.[0] ?? '?';
  const stageColor = STAGE_COLORS[client.stage] ?? '#94A3B8';
  return (
    <TouchableOpacity style={styles.clientRow} onPress={onPress} activeOpacity={0.7}>
      <View style={styles.clientAvatar}>
        <Text style={styles.clientAvatarText}>{initial}</Text>
      </View>
      <View style={styles.clientInfo}>
        <Text style={styles.clientName}>{client.full_name}</Text>
        <View style={styles.clientMeta}>
          <View style={[styles.stageDot, { backgroundColor: stageColor }]} />
          <Text style={styles.clientSub}>
            {STAGE_LABELS[client.stage]} · {relativeTime(client.last_contacted_at)}
          </Text>
        </View>
      </View>
      {client.ai_score != null && (
        <View style={[styles.scoreBadge, { backgroundColor: scoreColor(client.ai_score) + '22' }]}>
          <Text style={[styles.scoreText, { color: scoreColor(client.ai_score) }]}>
            {client.ai_score}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

function FollowUpRow({ followUp, clientName }: { followUp: FollowUp; clientName?: string }) {
  const due = formatDueAt(followUp.due_at);
  const isOverdue = new Date(followUp.due_at) < new Date();
  return (
    <View style={styles.followUpRow}>
      <View style={[styles.followUpDot, { backgroundColor: isOverdue ? '#EF4444' : '#2563EB' }]} />
      <View style={styles.followUpInfo}>
        <Text style={styles.followUpTitle} numberOfLines={1}>{followUp.title}</Text>
        <Text style={styles.followUpMeta}>
          {clientName ? `${clientName} · ` : ''}{due}
        </Text>
      </View>
      <Text style={[styles.dueTag, { color: isOverdue ? '#EF4444' : '#64748B' }]}>{due}</Text>
    </View>
  );
}

// ── Main Screen ───────────────────────────────────────────────

export default function DashboardScreen() {
  const router = useRouter();
  const session = useAuthStore((s) => s.session);
  const profile = useAuthStore((s) => s.profile);
  const signOut = useAuthStore((s) => s.signOut);

  const [loading, setLoading] = useState(true);
  const [priorityClients, setPriorityClients] = useState<Client[]>([]);
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [clientMap, setClientMap] = useState<Record<string, string>>({});
  const [metrics, setMetrics] = useState({
    totalClients: 0,
    highScore: 0,
    pendingFollowUps: 0,
  });

  const fetchData = useCallback(async () => {
    if (!session?.user?.id) return;
    setLoading(true);

    const uid = session.user.id;

    const [clientsRes, followRes] = await Promise.all([
      supabase
        .from('clients')
        .select('id, full_name, stage, ai_score, ai_summary, last_contacted_at')
        .eq('user_id', uid)
        .order('ai_score', { ascending: false, nullsFirst: false })
        .limit(20),
      supabase
        .from('follow_ups')
        .select('id, client_id, title, ai_suggestion, due_at, is_completed')
        .eq('user_id', uid)
        .eq('is_completed', false)
        .order('due_at', { ascending: true })
        .limit(10),
    ]);

    const allClients = (clientsRes.data ?? []) as Client[];
    const allFollowUps = (followRes.data ?? []) as FollowUp[];

    // Build client name map for follow-up display
    const nameMap: Record<string, string> = {};
    allClients.forEach((c) => { nameMap[c.id] = c.full_name; });
    // Fetch any missing client names referenced in follow-ups
    const missingIds = allFollowUps
      .map((f) => f.client_id)
      .filter((id) => !nameMap[id]);
    if (missingIds.length > 0) {
      const { data: extras } = await supabase
        .from('clients')
        .select('id, full_name')
        .in('id', missingIds)
        .eq('user_id', uid);
      (extras ?? []).forEach((c: { id: string; full_name: string }) => { nameMap[c.id] = c.full_name; });
    }

    setPriorityClients(allClients.slice(0, 3));
    setFollowUps(allFollowUps.slice(0, 5));
    setClientMap(nameMap);
    setMetrics({
      totalClients: allClients.length,
      highScore: allClients.filter((c) => (c.ai_score ?? 0) >= 80).length,
      pendingFollowUps: allFollowUps.length,
    });
    setLoading(false);
  }, [session]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const topClient = priorityClients[0];

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greetingText}>{greeting()}，</Text>
            <Text style={styles.nameText}>
              {profile?.full_name ?? '經紀'} {greeting() === '早晨' ? '☀️' : '👋'}
            </Text>
          </View>
          <TouchableOpacity style={styles.signOutBtn} onPress={signOut}>
            <Text style={styles.signOutText}>登出</Text>
          </TouchableOpacity>
        </View>

        {loading ? (
          <View style={styles.loadingCenter}>
            <ActivityIndicator size="large" color="#2563EB" />
          </View>
        ) : (
          <>
            {/* Metrics */}
            <View style={styles.metricsRow}>
              <MetricCard
                label="待跟進"
                value={metrics.pendingFollowUps}
                color="#EF4444"
                note={metrics.pendingFollowUps > 0 ? '需要行動' : undefined}
              />
              <MetricCard
                label="活躍客戶"
                value={metrics.totalClients}
                color="#2563EB"
              />
              <MetricCard
                label="高意向"
                value={metrics.highScore}
                color="#10B981"
                note={metrics.highScore > 0 ? '評分 ≥ 80' : undefined}
              />
            </View>

            {/* AI Insight card (dark) */}
            {topClient ? (
              <View style={styles.insightCard}>
                <View style={styles.insightHeader}>
                  <Ionicons name="sparkles" size={16} color="#93C5FD" />
                  <Text style={styles.insightTitle}>AI 今日建議</Text>
                </View>
                <Text style={styles.insightClientName}>{topClient.full_name}</Text>
                <Text style={styles.insightSummary} numberOfLines={3}>
                  {topClient.ai_summary ?? '尚未有 AI 分析。完成錄音後 AI 將自動生成建議。'}
                </Text>
                <TouchableOpacity
                  style={styles.insightBtn}
                  onPress={() => router.push(`/clients/${topClient.id}`)}
                >
                  <Text style={styles.insightBtnText}>查看完整客戶資料 →</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.insightCard}>
                <View style={styles.insightHeader}>
                  <Ionicons name="sparkles" size={16} color="#93C5FD" />
                  <Text style={styles.insightTitle}>AI 今日建議</Text>
                </View>
                <Text style={styles.insightSummary}>
                  暫時未有客戶資料。在「記錄」頁面錄音或上傳截圖，AI 將自動建立客戶檔案並提供建議。
                </Text>
              </View>
            )}

            {/* Today's follow-ups */}
            {followUps.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>待跟進事項</Text>
                  <TouchableOpacity onPress={() => router.push('/(tabs)/clients')}>
                    <Text style={styles.sectionLink}>查看全部 →</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.card}>
                  {followUps.map((f) => (
                    <FollowUpRow
                      key={f.id}
                      followUp={f}
                      clientName={clientMap[f.client_id]}
                    />
                  ))}
                </View>
              </View>
            )}

            {/* Priority clients */}
            {priorityClients.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>優先跟進客戶</Text>
                  <TouchableOpacity onPress={() => router.push('/(tabs)/clients')}>
                    <Text style={styles.sectionLink}>查看全部 →</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.card}>
                  {priorityClients.map((c, i) => (
                    <View key={c.id}>
                      <ClientRow
                        client={c}
                        onPress={() => router.push(`/clients/${c.id}`)}
                      />
                      {i < priorityClients.length - 1 && <View style={styles.divider} />}
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Empty state */}
            {metrics.totalClients === 0 && (
              <View style={styles.emptyState}>
                <Text style={styles.emptyIcon}>🎯</Text>
                <Text style={styles.emptyTitle}>開始建立你的客戶網絡</Text>
                <Text style={styles.emptySub}>
                  前往「記錄」頁面，錄音或上傳 WhatsApp 截圖，AI 將自動分析並建立客戶檔案。
                </Text>
                <TouchableOpacity
                  style={styles.emptyBtn}
                  onPress={() => router.push('/(tabs)/record')}
                >
                  <Ionicons name="mic" size={16} color="#fff" />
                  <Text style={styles.emptyBtnText}>去錄音</Text>
                </TouchableOpacity>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F8FAFC' },
  scroll: { flex: 1 },
  container: { padding: 20, paddingBottom: 48 },

  header: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'flex-start', marginBottom: 24,
  },
  greetingText: { fontSize: 14, color: '#64748B' },
  nameText: { fontSize: 24, fontWeight: '700', color: '#0F172A', marginTop: 2 },
  signOutBtn: {
    backgroundColor: '#FEE2E2', borderRadius: 8,
    paddingHorizontal: 14, paddingVertical: 7,
  },
  signOutText: { fontSize: 13, color: '#EF4444', fontWeight: '600' },

  loadingCenter: { flex: 1, alignItems: 'center', paddingTop: 80 },

  metricsRow: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  metricCard: {
    flex: 1, backgroundColor: '#fff', borderRadius: 14,
    padding: 14, borderTopWidth: 3,
    shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6, elevation: 2,
  },
  metricValue: { fontSize: 26, fontWeight: '800', color: '#0F172A' },
  metricLabel: { fontSize: 11, color: '#64748B', marginTop: 2 },
  metricNote: { fontSize: 11, fontWeight: '600', marginTop: 4 },

  insightCard: {
    backgroundColor: '#1E3A5F', borderRadius: 18, padding: 20, marginBottom: 24,
    shadowColor: '#1E3A5F', shadowOpacity: 0.3, shadowRadius: 12, elevation: 6,
  },
  insightHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  insightTitle: { fontSize: 13, fontWeight: '700', color: '#93C5FD' },
  insightClientName: { fontSize: 17, fontWeight: '700', color: '#fff', marginBottom: 6 },
  insightSummary: { fontSize: 14, color: '#CBD5E1', lineHeight: 21 },
  insightBtn: {
    marginTop: 14, alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 8,
    paddingHorizontal: 14, paddingVertical: 8,
  },
  insightBtnText: { color: '#fff', fontSize: 13, fontWeight: '600' },

  section: { marginBottom: 24 },
  sectionHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  sectionLink: { fontSize: 13, fontWeight: '600', color: '#2563EB' },
  card: {
    backgroundColor: '#fff', borderRadius: 16,
    paddingHorizontal: 16, paddingVertical: 4,
    borderWidth: 1, borderColor: '#F1F5F9',
    shadowColor: '#000', shadowOpacity: 0.03, shadowRadius: 6, elevation: 1,
  },
  divider: { height: 1, backgroundColor: '#F1F5F9' },

  followUpRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 12,
  },
  followUpDot: { width: 8, height: 8, borderRadius: 4, marginTop: 2 },
  followUpInfo: { flex: 1 },
  followUpTitle: { fontSize: 14, fontWeight: '600', color: '#0F172A' },
  followUpMeta: { fontSize: 12, color: '#64748B', marginTop: 2 },
  dueTag: { fontSize: 12, fontWeight: '600' },

  clientRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 12,
  },
  clientAvatar: {
    width: 42, height: 42, borderRadius: 21,
    backgroundColor: '#DBEAFE', alignItems: 'center', justifyContent: 'center',
  },
  clientAvatarText: { fontSize: 16, fontWeight: '700', color: '#2563EB' },
  clientInfo: { flex: 1 },
  clientName: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  clientMeta: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  stageDot: { width: 6, height: 6, borderRadius: 3 },
  clientSub: { fontSize: 12, color: '#64748B' },
  scoreBadge: {
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8,
    minWidth: 40, alignItems: 'center',
  },
  scoreText: { fontSize: 13, fontWeight: '800' },

  emptyState: {
    alignItems: 'center', paddingTop: 32, paddingHorizontal: 32,
  },
  emptyIcon: { fontSize: 52, marginBottom: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: '#0F172A', marginBottom: 8 },
  emptySub: { fontSize: 14, color: '#64748B', textAlign: 'center', lineHeight: 22, marginBottom: 24 },
  emptyBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#2563EB', borderRadius: 12,
    paddingHorizontal: 24, paddingVertical: 12,
  },
  emptyBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
