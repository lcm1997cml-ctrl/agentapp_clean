import {
  View, Text, StyleSheet, SafeAreaView, FlatList,
  TouchableOpacity, TextInput, ActivityIndicator,
} from 'react-native';
import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../stores/authStore';
import type { Client, ClientStage } from '../../types/client';
import { STAGE_LABELS, STAGE_COLORS } from '../../types/client';

// ── Helpers ───────────────────────────────────────────────────

function relativeTime(iso?: string): string {
  if (!iso) return '未有聯絡';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 60) return mins <= 1 ? '剛才' : `${mins} 分鐘前`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} 小時前`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return '昨日';
  if (days < 30) return `${days} 日前`;
  return `${Math.floor(days / 30)} 個月前`;
}

function scoreColor(score?: number): string {
  if (!score) return '#94A3B8';
  if (score >= 80) return '#10B981';
  if (score >= 60) return '#F59E0B';
  return '#94A3B8';
}

// ── Filter chips ──────────────────────────────────────────────

type Filter = 'all' | 'high' | 'follow' | 'viewing';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'high', label: '高意向' },
  { id: 'follow', label: '待跟進' },
  { id: 'viewing', label: '睇樓中' },
];

// ── Client row ────────────────────────────────────────────────

function ClientRow({ client, onPress }: { client: Client; onPress: () => void }) {
  const initial = client.full_name?.[0] ?? '?';
  const stageColor = STAGE_COLORS[client.stage] ?? '#94A3B8';
  const score = client.ai_score;

  return (
    <TouchableOpacity style={styles.row} onPress={onPress} activeOpacity={0.7}>
      {/* Avatar */}
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{initial}</Text>
      </View>

      {/* Info */}
      <View style={styles.rowInfo}>
        <Text style={styles.rowName}>{client.full_name}</Text>
        <View style={styles.rowMeta}>
          <View style={[styles.stageDot, { backgroundColor: stageColor }]} />
          <Text style={styles.rowSub}>
            {STAGE_LABELS[client.stage]} · {relativeTime(client.last_contacted_at)}
          </Text>
        </View>
        {client.ai_summary ? (
          <Text style={styles.rowSummary} numberOfLines={1}>{client.ai_summary}</Text>
        ) : null}
      </View>

      {/* Score badge */}
      {score != null && (
        <View style={[styles.scoreBadge, { backgroundColor: scoreColor(score) + '22' }]}>
          <Text style={[styles.scoreText, { color: scoreColor(score) }]}>{score}</Text>
        </View>
      )}

      <Ionicons name="chevron-forward" size={16} color="#CBD5E1" />
    </TouchableOpacity>
  );
}

// ── Main Screen ───────────────────────────────────────────────

export default function ClientsScreen() {
  const router = useRouter();
  const session = useAuthStore((s) => s.session);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const fetchClients = useCallback(async () => {
    if (!session?.user?.id) return;
    setLoading(true);
    const { data } = await supabase
      .from('clients')
      .select('id, full_name, phone, stage, ai_score, ai_summary, last_contacted_at, follow_up_at, created_at')
      .eq('user_id', session.user.id)
      .order('ai_score', { ascending: false, nullsFirst: false });
    if (data) setClients(data as Client[]);
    setLoading(false);
  }, [session]);

  useEffect(() => { fetchClients(); }, [fetchClients]);

  // Apply search + filter
  const filtered = clients.filter((c) => {
    const matchSearch = search === '' ||
      c.full_name.toLowerCase().includes(search.toLowerCase()) ||
      (c.phone ?? '').includes(search);
    const matchFilter =
      filter === 'all' ? true :
      filter === 'high' ? (c.ai_score ?? 0) >= 80 :
      filter === 'follow' ? (c.follow_up_at != null && new Date(c.follow_up_at) <= new Date()) :
      filter === 'viewing' ? c.stage === 'viewing' :
      true;
    return matchSearch && matchFilter;
  });

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>客戶</Text>
        <TouchableOpacity style={styles.addBtn} disabled>
          <Ionicons name="person-add-outline" size={16} color="#2563EB" />
          <Text style={styles.addBtnText}>新客戶</Text>
        </TouchableOpacity>
      </View>

      {/* Search */}
      <View style={styles.searchWrap}>
        <Ionicons name="search-outline" size={16} color="#94A3B8" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="搜尋客戶姓名或電話"
          placeholderTextColor="#94A3B8"
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
        />
        {search !== '' && (
          <TouchableOpacity onPress={() => setSearch('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="close-circle" size={16} color="#94A3B8" />
          </TouchableOpacity>
        )}
      </View>

      {/* Filter chips */}
      <View style={styles.filterRow}>
        {FILTERS.map((f) => (
          <TouchableOpacity
            key={f.id}
            style={[styles.chip, filter === f.id && styles.chipActive]}
            onPress={() => setFilter(f.id)}
          >
            <Text style={[styles.chipText, filter === f.id && styles.chipTextActive]}>
              {f.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* List */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#2563EB" />
        </View>
      ) : filtered.length === 0 ? (
        <View style={styles.center}>
          <Ionicons name="people-outline" size={48} color="#CBD5E1" />
          <Text style={styles.emptyTitle}>
            {clients.length === 0 ? '暫時未有客戶' : '沒有符合條件的客戶'}
          </Text>
          <Text style={styles.emptySub}>
            {clients.length === 0
              ? '錄音後 AI 會自動建立客戶檔案'
              : '嘗試調整搜尋條件'}
          </Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(c) => c.id}
          renderItem={({ item }) => (
            <ClientRow
              client={item}
              onPress={() => router.push(`/clients/${item.id}`)}
            />
          )}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          ListHeaderComponent={
            <Text style={styles.listCount}>
              {filtered.length} 位客戶
            </Text>
          }
          onRefresh={fetchClients}
          refreshing={loading}
        />
      )}
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F8FAFC' },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  title: { fontSize: 26, fontWeight: '700', color: '#0F172A' },
  addBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: '#EFF6FF', borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 8,
    borderWidth: 1, borderColor: '#BFDBFE',
    opacity: 0.5,
  },
  addBtnText: { fontSize: 14, fontWeight: '600', color: '#2563EB' },

  searchWrap: {
    flexDirection: 'row', alignItems: 'center',
    marginHorizontal: 20, marginBottom: 12,
    backgroundColor: '#fff', borderRadius: 12,
    borderWidth: 1, borderColor: '#E2E8F0',
    paddingHorizontal: 12, paddingVertical: 10,
    gap: 8,
  },
  searchIcon: {},
  searchInput: { flex: 1, fontSize: 15, color: '#0F172A', padding: 0 },

  filterRow: {
    flexDirection: 'row', gap: 8,
    paddingHorizontal: 20, marginBottom: 8,
  },
  chip: {
    paddingHorizontal: 14, paddingVertical: 6,
    borderRadius: 20, borderWidth: 1, borderColor: '#E2E8F0',
    backgroundColor: '#fff',
  },
  chipActive: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  chipText: { fontSize: 13, fontWeight: '600', color: '#64748B' },
  chipTextActive: { color: '#fff' },

  center: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 40, gap: 8,
  },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: '#334155', marginTop: 8 },
  emptySub: { fontSize: 14, color: '#94A3B8', textAlign: 'center' },

  listContent: { paddingHorizontal: 20, paddingBottom: 40 },
  listCount: {
    fontSize: 12, fontWeight: '700', color: '#94A3B8',
    textTransform: 'uppercase', letterSpacing: 0.5,
    marginBottom: 10, marginTop: 4,
  },
  separator: { height: 1, backgroundColor: '#F1F5F9', marginLeft: 64 },

  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 12,
    backgroundColor: '#fff',
  },
  avatar: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: '#DBEAFE', alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { fontSize: 17, fontWeight: '700', color: '#2563EB' },
  rowInfo: { flex: 1 },
  rowName: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  rowMeta: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  stageDot: { width: 6, height: 6, borderRadius: 3 },
  rowSub: { fontSize: 12, color: '#64748B' },
  rowSummary: { fontSize: 12, color: '#94A3B8', marginTop: 3, fontStyle: 'italic' },

  scoreBadge: {
    paddingHorizontal: 10, paddingVertical: 4,
    borderRadius: 8, alignItems: 'center', justifyContent: 'center',
    minWidth: 42,
  },
  scoreText: { fontSize: 14, fontWeight: '800' },
});
