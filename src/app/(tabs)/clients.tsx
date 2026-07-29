import {
  View, Text, StyleSheet, FlatList,
  TouchableOpacity, TextInput, ActivityIndicator,
  Modal, ScrollView, Alert, Clipboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../stores/authStore';
import type { Client, ClientStage, ClientTag } from '../../types/client';
import { STAGE_LABELS, STAGE_COLORS } from '../../types/client';

// ── Design tokens ─────────────────────────────────────────────
const C = {
  bg: '#F5F0E8',
  paper: '#FFFFFF',
  border: '#E2DDD5',
  ink: '#172228',
  muted: '#6F7C7D',
  primary: '#1B3A2D',
  mint: '#C8E6C9',
  lime: '#D4E157',
  orange: '#F29B62',
  dark: '#123D37',
};

// ── Helpers ───────────────────────────────────────────────────

function relativeTime(iso?: string): string {
  if (!iso) return '未聯絡';
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days === 0) return '今日';
  if (days === 1) return '昨日';
  if (days < 7) return `${days} 日前`;
  if (days < 30) return `${Math.floor(days / 7)} 週前`;
  return `${Math.floor(days / 30)} 個月前`;
}

function formatBudget(min?: number, max?: number): string {
  if (!min && !max) return '';
  const fmt = (n: number) => `$${(n / 1_000_000).toFixed(0)}M`;
  if (min && max) return `${fmt(min)}–${fmt(max)}`;
  if (max) return `預算 ${fmt(max)}`;
  return `預算 ${fmt(min!)} 起`;
}

function scoreColor(s?: number) {
  if (!s) return C.muted;
  if (s >= 80) return '#0e695a';
  if (s >= 60) return '#a85e14';
  return C.muted;
}
function scoreBg(s?: number) {
  if (!s) return '#f0f0f0';
  if (s >= 80) return C.mint;
  if (s >= 60) return '#fff1df';
  return '#f0f0f0';
}

// ── Filter chips ──────────────────────────────────────────────

type Filter = 'all' | 'high' | 'viewing' | 'new';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'high', label: '高意向 ≥80' },
  { id: 'viewing', label: '睇樓中' },
  { id: 'new', label: '新客戶' },
];

// ── Client Profile Modal ──────────────────────────────────────

interface ProfileModalProps {
  client: Client | null;
  tags: ClientTag[];
  visible: boolean;
  onClose: () => void;
  userId: string;
}

function ProfileModal({ client, tags, visible, onClose, userId }: ProfileModalProps) {
  const [generating, setGenerating] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) { setMessage(null); }
  }, [visible]);

  const generateWhatsApp = async () => {
    if (!client) return;
    setGenerating(true);
    setMessage(null);
    try {
      const { data, error } = await supabase.functions.invoke('generate-message', {
        body: {
          client_id: client.id,
          user_id: userId,
          channel: 'whatsapp',
        },
      });
      if (error) throw error;
      const content = (data as { content?: string; message?: string })?.content
        ?? (data as { content?: string; message?: string })?.message
        ?? '訊息生成失敗，請重試';
      setMessage(content);
    } catch (e) {
      Alert.alert('生成失敗', e instanceof Error ? e.message : '請重試');
    } finally {
      setGenerating(false);
    }
  };

  const copyToClipboard = () => {
    if (!message) return;
    Clipboard.setString(message);
    Alert.alert('已複製', '訊息已複製到剪貼板 ✓');
  };

  if (!client) return null;

  const stageColor = STAGE_COLORS[client.stage] ?? C.muted;
  const budget = formatBudget(client.budget_min, client.budget_max);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={pStyles.backdrop}>
        <TouchableOpacity style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={pStyles.sheet}>
          <View style={pStyles.handle} />

          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Profile header */}
            <View style={pStyles.profileTop}>
              <View style={pStyles.avatar}>
                <Text style={pStyles.avatarText}>{client.full_name[0]}</Text>
              </View>
              <View style={pStyles.profileInfo}>
                <Text style={pStyles.profileName}>{client.full_name}</Text>
                <View style={pStyles.stagePill}>
                  <View style={[pStyles.stageDot, { backgroundColor: stageColor }]} />
                  <Text style={pStyles.stageText}>{STAGE_LABELS[client.stage]}</Text>
                  <Text style={pStyles.stageSep}>·</Text>
                  <Text style={pStyles.stageText}>{relativeTime(client.last_contacted_at)}</Text>
                </View>
                {client.ai_score != null && (
                  <View style={[pStyles.scoreBadge, { backgroundColor: scoreBg(client.ai_score) }]}>
                    <Text style={[pStyles.scoreText, { color: scoreColor(client.ai_score) }]}>
                      AI 評分 {client.ai_score} 分
                    </Text>
                  </View>
                )}
              </View>
            </View>

            {/* Tags */}
            {(tags.length > 0 || budget || client.preferred_regions?.length) && (
              <View style={pStyles.tagsRow}>
                {client.preferred_regions?.map((r) => (
                  <View key={r} style={pStyles.tag}><Text style={pStyles.tagText}>{r}</Text></View>
                ))}
                {budget !== '' && (
                  <View style={pStyles.tag}><Text style={pStyles.tagText}>{budget}</Text></View>
                )}
                {tags.map((t) => (
                  <View key={t.id} style={pStyles.tag}><Text style={pStyles.tagText}>{t.tag_name}</Text></View>
                ))}
              </View>
            )}

            {/* AI meeting brief */}
            <Text style={pStyles.briefLabel}>AI 會面簡報</Text>
            <View style={pStyles.briefBox}>
              <Text style={pStyles.briefText}>
                {client.ai_summary ?? '暫未有 AI 分析。錄音後 AI 將自動生成會面簡報。'}
              </Text>
            </View>

            {/* WhatsApp */}
            <TouchableOpacity
              style={[pStyles.whatsappBtn, generating && pStyles.whatsappBtnDisabled]}
              onPress={generateWhatsApp}
              disabled={generating}
            >
              {generating ? (
                <ActivityIndicator size="small" color={C.ink} />
              ) : (
                <>
                  <Ionicons name="logo-whatsapp" size={18} color={C.ink} />
                  <Text style={pStyles.whatsappBtnText}>生成 WhatsApp 跟進訊息</Text>
                </>
              )}
            </TouchableOpacity>

            {/* Generated message */}
            {message && (
              <View style={pStyles.messageBox}>
                <Text style={pStyles.messageText}>{message}</Text>
                <TouchableOpacity style={pStyles.copyBtn} onPress={copyToClipboard}>
                  <Ionicons name="copy-outline" size={14} color={C.primary} />
                  <Text style={pStyles.copyBtnText}>複製</Text>
                </TouchableOpacity>
              </View>
            )}

            <View style={{ height: 24 }} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const pStyles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(19,37,33,0.4)' },
  sheet: {
    backgroundColor: C.paper, borderTopLeftRadius: 20, borderTopRightRadius: 20,
    paddingHorizontal: 22, paddingTop: 12, maxHeight: '85%',
  },
  handle: {
    width: 40, height: 4, backgroundColor: C.border,
    borderRadius: 2, alignSelf: 'center', marginBottom: 18,
  },
  profileTop: { flexDirection: 'row', gap: 14, alignItems: 'flex-start', marginBottom: 14 },
  avatar: {
    width: 52, height: 52, borderRadius: 26,
    backgroundColor: '#e0eee6', alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { fontSize: 20, fontWeight: '700', color: C.primary },
  profileInfo: { flex: 1 },
  profileName: { fontSize: 18, fontWeight: '700', color: C.ink },
  stagePill: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  stageDot: { width: 7, height: 7, borderRadius: 3.5 },
  stageText: { fontSize: 12, color: C.muted },
  stageSep: { fontSize: 12, color: C.border },
  scoreBadge: {
    alignSelf: 'flex-start', marginTop: 6,
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8,
  },
  scoreText: { fontSize: 12, fontWeight: '700' },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 16 },
  tag: {
    backgroundColor: '#eff2ec', borderRadius: 20,
    paddingHorizontal: 10, paddingVertical: 5,
  },
  tagText: { fontSize: 12, color: C.ink },
  briefLabel: { fontSize: 13, fontWeight: '700', color: C.ink, marginBottom: 8 },
  briefBox: {
    backgroundColor: '#f6f7f2', borderRadius: 10, padding: 14, marginBottom: 16,
  },
  briefText: { fontSize: 13, color: C.ink, lineHeight: 20 },
  whatsappBtn: {
    backgroundColor: C.lime, borderRadius: 10, paddingVertical: 14,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    marginBottom: 12,
  },
  whatsappBtnDisabled: { opacity: 0.5 },
  whatsappBtnText: { fontSize: 15, fontWeight: '700', color: C.ink },
  messageBox: {
    backgroundColor: C.mint, borderRadius: 10, padding: 14, marginBottom: 12,
  },
  messageText: { fontSize: 13, color: C.ink, lineHeight: 20 },
  copyBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    alignSelf: 'flex-end', marginTop: 8,
    backgroundColor: C.paper, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 5,
  },
  copyBtnText: { fontSize: 12, fontWeight: '600', color: C.primary },
});

// ── Client Row ────────────────────────────────────────────────

function ClientRow({ client, onPress }: { client: Client; onPress: () => void }) {
  const budget = formatBudget(client.budget_min, client.budget_max);
  const region = client.preferred_regions?.[0] ?? '';
  return (
    <TouchableOpacity style={rowStyles.row} onPress={onPress} activeOpacity={0.7}>
      <View style={rowStyles.avatar}>
        <Text style={rowStyles.avatarText}>{client.full_name[0]}</Text>
      </View>
      <View style={rowStyles.info}>
        <Text style={rowStyles.name}>{client.full_name}</Text>
        <Text style={rowStyles.sub} numberOfLines={1}>
          {[region, budget, STAGE_LABELS[client.stage]].filter(Boolean).join(' · ')}
        </Text>
        {client.ai_summary && (
          <Text style={rowStyles.summary} numberOfLines={1}>{client.ai_summary}</Text>
        )}
      </View>
      {client.ai_score != null && (
        <View style={[rowStyles.score, { backgroundColor: scoreBg(client.ai_score) }]}>
          <Text style={[rowStyles.scoreText, { color: scoreColor(client.ai_score) }]}>
            {client.ai_score}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const rowStyles = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 12, paddingHorizontal: 14,
    backgroundColor: C.paper,
  },
  avatar: {
    width: 42, height: 42, borderRadius: 21,
    backgroundColor: '#e0eee6', alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { fontSize: 16, fontWeight: '700', color: C.primary },
  info: { flex: 1 },
  name: { fontSize: 14, fontWeight: '700', color: C.ink },
  sub: { fontSize: 12, color: C.muted, marginTop: 2 },
  summary: { fontSize: 11, color: C.muted, marginTop: 2, fontStyle: 'italic' },
  score: {
    paddingHorizontal: 9, paddingVertical: 5,
    borderRadius: 8, minWidth: 42, alignItems: 'center',
  },
  scoreText: { fontSize: 13, fontWeight: '800' },
});

// ── Main Screen ───────────────────────────────────────────────

export default function ClientsScreen() {
  const session = useAuthStore((s) => s.session);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [selectedTags, setSelectedTags] = useState<ClientTag[]>([]);
  const [modalVisible, setModalVisible] = useState(false);

  const uid = session?.user?.id ?? '';

  const fetchClients = useCallback(async () => {
    if (!uid) return;
    setLoading(true);
    const { data } = await supabase
      .from('clients')
      .select('id, full_name, phone, stage, ai_score, ai_summary, last_contacted_at, preferred_regions, budget_min, budget_max, follow_up_at')
      .eq('user_id', uid)
      .order('ai_score', { ascending: false, nullsFirst: false });
    if (data) setClients(data as Client[]);
    setLoading(false);
  }, [uid]);

  useEffect(() => { fetchClients(); }, [fetchClients]);

  const openProfile = async (client: Client) => {
    setSelectedClient(client);
    setSelectedTags([]);
    setModalVisible(true);
    // Fetch tags
    const { data } = await supabase
      .from('client_tags')
      .select('*')
      .eq('client_id', client.id);
    if (data) setSelectedTags(data as ClientTag[]);
  };

  const filtered = clients.filter((c) => {
    const q = search.toLowerCase();
    const matchSearch = q === '' ||
      c.full_name.toLowerCase().includes(q) ||
      (c.phone ?? '').includes(q) ||
      (c.preferred_regions ?? []).some((r) => r.toLowerCase().includes(q));
    const matchFilter =
      filter === 'all' ? true :
      filter === 'high' ? (c.ai_score ?? 0) >= 80 :
      filter === 'viewing' ? c.stage === 'viewing' :
      filter === 'new' ? c.stage === 'new' :
      true;
    return matchSearch && matchFilter;
  });

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>客戶資料</Text>
          <Text style={styles.subtitle}>AI 自動更新客戶意向及跟進次序</Text>
        </View>
        <View style={styles.countBadge}>
          <Text style={styles.countText}>{clients.length}</Text>
        </View>
      </View>

      {/* Search */}
      <View style={styles.searchWrap}>
        <Ionicons name="search-outline" size={15} color={C.muted} />
        <TextInput
          style={styles.searchInput}
          placeholder="搜尋姓名、電話、地區"
          placeholderTextColor={C.muted}
          value={search}
          onChangeText={setSearch}
        />
        {search !== '' && (
          <TouchableOpacity onPress={() => setSearch('')}>
            <Ionicons name="close-circle" size={15} color={C.muted} />
          </TouchableOpacity>
        )}
      </View>

      {/* Filter chips */}
      <ScrollView
        horizontal showsHorizontalScrollIndicator={false}
        style={styles.filterScroll}
        contentContainerStyle={styles.filterContent}
      >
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
      </ScrollView>

      {/* List */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={C.primary} />
        </View>
      ) : filtered.length === 0 ? (
        <View style={styles.center}>
          <Ionicons name="people-outline" size={44} color={C.mint} />
          <Text style={styles.emptyTitle}>
            {clients.length === 0 ? '暫無客戶' : '沒有符合結果'}
          </Text>
          <Text style={styles.emptySub}>
            {clients.length === 0 ? '錄音後 AI 將自動建立客戶檔案' : '嘗試調整搜尋條件'}
          </Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(c) => c.id}
          renderItem={({ item }) => (
            <ClientRow client={item} onPress={() => openProfile(item)} />
          )}
          ItemSeparatorComponent={() => <View style={styles.sep} />}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          onRefresh={fetchClients}
          refreshing={loading}
          ListHeaderComponent={
            <Text style={styles.listCount}>{filtered.length} 位客戶</Text>
          }
        />
      )}

      <ProfileModal
        visible={modalVisible}
        client={selectedClient}
        tags={selectedTags}
        onClose={() => setModalVisible(false)}
        userId={uid}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },

  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start',
    paddingHorizontal: 18, paddingTop: 16, paddingBottom: 12,
  },
  title: { fontSize: 24, fontWeight: '700', color: C.ink },
  subtitle: { fontSize: 12, color: C.muted, marginTop: 2 },
  countBadge: {
    backgroundColor: C.primary, borderRadius: 12,
    paddingHorizontal: 12, paddingVertical: 5,
    alignSelf: 'flex-start', marginTop: 4,
  },
  countText: { fontSize: 14, fontWeight: '700', color: '#fff' },

  searchWrap: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    marginHorizontal: 18, marginBottom: 10,
    backgroundColor: C.paper, borderRadius: 10,
    borderWidth: 1, borderColor: C.border,
    paddingHorizontal: 12, paddingVertical: 10,
  },
  searchInput: { flex: 1, fontSize: 14, color: C.ink, padding: 0 },

  filterScroll: { flexGrow: 0, marginBottom: 10 },
  filterContent: { paddingHorizontal: 18, gap: 8 },
  chip: {
    paddingHorizontal: 14, paddingVertical: 7,
    borderRadius: 20, borderWidth: 1, borderColor: C.border,
    backgroundColor: C.paper,
  },
  chipActive: { backgroundColor: C.primary, borderColor: C.primary },
  chipText: { fontSize: 13, fontWeight: '600', color: C.muted },
  chipTextActive: { color: '#fff' },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 40 },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: C.ink, marginTop: 8 },
  emptySub: { fontSize: 13, color: C.muted, textAlign: 'center' },

  listContent: { paddingBottom: 40 },
  listCount: {
    fontSize: 11, fontWeight: '700', color: C.muted,
    textTransform: 'uppercase', letterSpacing: 0.5,
    paddingHorizontal: 14, paddingVertical: 10,
  },
  sep: { height: 1, backgroundColor: C.border, marginLeft: 68 },
});
