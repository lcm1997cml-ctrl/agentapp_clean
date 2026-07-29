import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, ActivityIndicator, Modal, TextInput,
  KeyboardAvoidingView, Platform, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../stores/authStore';
import type { Client, FollowUp } from '../../types/client';
import { STAGE_LABELS } from '../../types/client';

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
  danger: '#EF4444',
};

// ── Helpers ───────────────────────────────────────────────────

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return '早晨';
  if (h < 18) return '下午好';
  return '晚上好';
}

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function weekStart(): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // Monday
  return d.toISOString();
}

function weekEnd(): string {
  const d = new Date(weekStart());
  d.setDate(d.getDate() + 7);
  return d.toISOString();
}

function formatDate(): string {
  return new Date().toLocaleDateString('zh-HK', {
    month: 'long', day: 'numeric', weekday: 'short',
  });
}

function dueLabel(iso: string): string {
  const diff = new Date(iso).getTime() - Date.now();
  const days = Math.ceil(diff / 86_400_000);
  if (days < 0) return `逾期 ${Math.abs(days)} 日`;
  if (days === 0) return '今日';
  if (days === 1) return '明日';
  return `${days} 日後`;
}

function isOverdue(iso: string) {
  return new Date(iso) < new Date();
}

function relativeTime(iso?: string): string {
  if (!iso) return '未聯絡';
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days === 0) return '今日';
  if (days === 1) return '昨日';
  if (days < 7) return `${days} 日前`;
  return `${Math.floor(days / 7)} 週前`;
}

function scoreColor(s?: number) {
  if (!s) return C.muted;
  if (s >= 80) return '#0e695a';
  if (s >= 60) return '#a85e14';
  return C.muted;
}
function scoreBg(s?: number) {
  if (!s) return '#eee';
  if (s >= 80) return C.mint;
  if (s >= 60) return '#fff1df';
  return '#f0f0f0';
}

// ── Add Follow-up Modal ───────────────────────────────────────

interface AddFollowUpModalProps {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
  userId: string;
}

function AddFollowUpModal({ visible, onClose, onSaved, userId }: AddFollowUpModalProps) {
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState(new Date());
  const [showPicker, setShowPicker] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!title.trim()) return;
    setSaving(true);
    try {
      const due = new Date(dueDate);
      due.setHours(9, 0, 0, 0);
      const { error } = await supabase.from('follow_ups').insert({
        user_id: userId,
        title: title.trim(),
        due_at: due.toISOString(),
        is_completed: false,
      });
      if (error) throw new Error(error.message);
      setTitle('');
      setDueDate(new Date());
      setShowPicker(false);
      onSaved();
    } catch (e) {
      Alert.alert('儲存失敗', e instanceof Error ? e.message : '請重試');
    } finally {
      setSaving(false);
    }
  };

  const onDateChange = (_: DateTimePickerEvent, selected?: Date) => {
    if (selected) setDueDate(selected);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.modalBackdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TouchableOpacity style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.modalSheet}>
          <View style={styles.modalHandle} />
          <Text style={styles.modalTitle}>新增跟進事項</Text>
          <Text style={styles.modalLabel}>內容</Text>
          <TextInput
            style={styles.modalInput}
            placeholder="例如：聯絡張先生確認睇樓時間"
            placeholderTextColor={C.muted}
            value={title}
            onChangeText={setTitle}
            multiline
          />
          <Text style={styles.modalLabel}>跟進日期</Text>
          <TouchableOpacity
            style={styles.datePickerBtn}
            onPress={() => setShowPicker((v) => !v)}
          >
            <Ionicons name="calendar-outline" size={16} color={C.primary} />
            <Text style={styles.datePickerText}>
              {dueDate.toLocaleDateString('zh-HK', {
                year: 'numeric', month: 'long', day: 'numeric', weekday: 'short',
              })}
            </Text>
          </TouchableOpacity>
          {showPicker && (
            <DateTimePicker
              value={dueDate}
              mode="date"
              display="inline"
              onChange={onDateChange}
              accentColor={C.primary}
            />
          )}
          <View style={styles.modalActions}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelBtnText}>取消</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveBtn, (!title.trim() || saving) && styles.saveBtnDisabled]}
              onPress={handleSave}
              disabled={!title.trim() || saving}
            >
              {saving
                ? <ActivityIndicator size="small" color={C.ink} />
                : <Text style={styles.saveBtnText}>儲存</Text>
              }
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── Main Screen ───────────────────────────────────────────────

interface WeekStats {
  pendingClients: number;
  weekViewings: number;
  aiMessages: number;
}

interface FollowUpWithClient extends FollowUp {
  clientName?: string;
}

export default function DashboardScreen() {
  const router = useRouter();
  const session = useAuthStore((s) => s.session);
  const profile = useAuthStore((s) => s.profile);
  const signOut = useAuthStore((s) => s.signOut);

  const [loading, setLoading] = useState(true);
  const [todayFollowUps, setTodayFollowUps] = useState<FollowUpWithClient[]>([]);
  const [priorityClients, setPriorityClients] = useState<Client[]>([]);
  const [weekStats, setWeekStats] = useState<WeekStats>({ pendingClients: 0, weekViewings: 0, aiMessages: 0 });
  const [aiInsights, setAiInsights] = useState<{ name: string; summary: string }[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);

  const uid = session?.user?.id ?? '';

  const fetchData = useCallback(async () => {
    if (!uid) return;
    setLoading(true);

    const today = todayStr();
    const ws = weekStart();
    const we = weekEnd();

    const [
      followUpsRes,
      clientsRes,
      pendingRes,
      viewingsRes,
      messagesRes,
    ] = await Promise.all([
      // Today's follow-ups (due today or overdue, not completed)
      supabase
        .from('follow_ups')
        .select('id, client_id, title, due_at, is_completed, ai_suggestion')
        .eq('user_id', uid)
        .eq('is_completed', false)
        .lte('due_at', today + 'T23:59:59.999Z')
        .order('due_at', { ascending: true })
        .limit(8),

      // Priority clients for score list + AI insight
      supabase
        .from('clients')
        .select('id, full_name, stage, ai_score, ai_summary, last_contacted_at, preferred_regions, budget_min, budget_max')
        .eq('user_id', uid)
        .not('ai_score', 'is', null)
        .order('ai_score', { ascending: false })
        .limit(5),

      // Count pending clients
      supabase
        .from('clients')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', uid)
        .neq('stage', 'closed')
        .neq('stage', 'lost'),

      // Week viewings
      supabase
        .from('interactions')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', uid)
        .eq('type', 'viewing')
        .gte('occurred_at', ws)
        .lt('occurred_at', we),

      // Week AI messages
      supabase
        .from('generated_messages')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', uid)
        .gte('created_at', ws)
        .lt('created_at', we),
    ]);

    const followUps = (followUpsRes.data ?? []) as FollowUpWithClient[];
    const clients = (clientsRes.data ?? []) as Client[];

    // Attach client names to follow-ups
    const clientIds = [...new Set(followUps.map((f) => f.client_id).filter(Boolean))];
    if (clientIds.length > 0) {
      const { data: fClients } = await supabase
        .from('clients')
        .select('id, full_name')
        .in('id', clientIds)
        .eq('user_id', uid);
      const nameMap: Record<string, string> = {};
      (fClients ?? []).forEach((c: { id: string; full_name: string }) => { nameMap[c.id] = c.full_name; });
      followUps.forEach((f) => { if (f.client_id) f.clientName = nameMap[f.client_id]; });
    }

    setTodayFollowUps(followUps);
    setPriorityClients(clients);
    setWeekStats({
      pendingClients: pendingRes.count ?? 0,
      weekViewings: viewingsRes.count ?? 0,
      aiMessages: messagesRes.count ?? 0,
    });
    setAiInsights(
      clients
        .filter((c) => c.ai_summary)
        .slice(0, 2)
        .map((c) => ({ name: c.full_name, summary: c.ai_summary! })),
    );

    setLoading(false);
  }, [uid]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const markDone = async (id: string) => {
    await supabase.from('follow_ups').update({ is_completed: true }).eq('id', id);
    setTodayFollowUps((prev) => prev.filter((f) => f.id !== id));
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Header ── */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greetText}>
              {greeting()}，{profile?.full_name ?? '經紀'} {greeting() === '早晨' ? '☀️' : '👋'}
            </Text>
            <Text style={styles.subText}>{formatDate()}</Text>
          </View>
          <View style={styles.headerRight}>
            <TouchableOpacity
              style={styles.addBtn}
              onPress={() => setShowAddModal(true)}
            >
              <Ionicons name="add" size={16} color={C.ink} />
              <Text style={styles.addBtnText}>新增跟進</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.signOutBtn} onPress={signOut}>
              <Text style={styles.signOutText}>登出</Text>
            </TouchableOpacity>
          </View>
        </View>

        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={C.primary} />
          </View>
        ) : (
          <>
            {/* ── Today's follow-ups + Reminders ── */}
            <View style={styles.row}>
              {/* Schedule card */}
              <View style={[styles.card, styles.scheduleCard]}>
                <View style={styles.cardHead}>
                  <Text style={styles.cardTitle}>今日跟進</Text>
                  <Text style={styles.cardDate}>{formatDate()}</Text>
                </View>
                {todayFollowUps.length === 0 ? (
                  <View style={styles.emptySlot}>
                    <Ionicons name="checkmark-circle-outline" size={28} color={C.mint} />
                    <Text style={styles.emptySlotText}>今日暫無待辦</Text>
                  </View>
                ) : (
                  todayFollowUps.map((f) => (
                    <View key={f.id} style={styles.apptRow}>
                      <View style={[
                        styles.apptDot,
                        { backgroundColor: isOverdue(f.due_at) ? C.orange : C.primary },
                      ]} />
                      <View style={styles.apptInfo}>
                        <Text style={styles.apptTitle} numberOfLines={2}>{f.title}</Text>
                        <Text style={styles.apptMeta}>
                          {f.clientName ? `${f.clientName} · ` : ''}{dueLabel(f.due_at)}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={[styles.statusTag, isOverdue(f.due_at) && styles.statusTagOrange]}
                        onPress={() => markDone(f.id)}
                      >
                        <Text style={[styles.statusText, isOverdue(f.due_at) && styles.statusTextOrange]}>
                          {isOverdue(f.due_at) ? '逾期' : '完成 ✓'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ))
                )}
              </View>

              {/* Reminders card */}
              <View style={[styles.card, styles.reminderCard]}>
                <View style={styles.reminderHead}>
                  <View style={styles.bellIcon}>
                    <Text>🔔</Text>
                  </View>
                  <View>
                    <Text style={styles.cardTitle}>智能提醒</Text>
                    <Text style={styles.reminderSub}>AI 自動安排</Text>
                  </View>
                </View>
                {priorityClients.slice(0, 2).map((c) => (
                  <View key={c.id} style={styles.reminderItem}>
                    <Text style={styles.reminderTitle}>{c.full_name}</Text>
                    <Text style={styles.reminderText} numberOfLines={2}>
                      {c.ai_summary ?? `${STAGE_LABELS[c.stage]} · ${relativeTime(c.last_contacted_at)}`}
                    </Text>
                  </View>
                ))}
                {priorityClients.length === 0 && (
                  <Text style={[styles.reminderText, { marginTop: 12 }]}>
                    錄音後 AI 會自動生成跟進提醒
                  </Text>
                )}
              </View>
            </View>

            {/* ── Week metrics ── */}
            <Text style={styles.sectionTitle}>本週概覽</Text>
            <View style={styles.metricsRow}>
              <View style={[styles.card, styles.metricCard]}>
                <Text style={styles.metricLabel}>待跟進客戶</Text>
                <Text style={styles.metricValue}>{weekStats.pendingClients}</Text>
              </View>
              <View style={[styles.card, styles.metricCard]}>
                <Text style={styles.metricLabel}>本週睇樓</Text>
                <Text style={styles.metricValue}>{weekStats.weekViewings}</Text>
              </View>
              <View style={[styles.card, styles.metricCard]}>
                <Text style={styles.metricLabel}>AI 生成訊息</Text>
                <Text style={styles.metricValue}>{weekStats.aiMessages}</Text>
              </View>
            </View>

            {/* ── Priority clients + AI insight ── */}
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>優先跟進客戶</Text>
              <TouchableOpacity onPress={() => router.push('/(tabs)/clients')}>
                <Text style={styles.linkText}>查看全部 →</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.workspaceRow}>
              {/* Client list */}
              <View style={[styles.card, styles.clientListCard]}>
                {priorityClients.length === 0 ? (
                  <View style={styles.emptySlot}>
                    <Text style={styles.emptySlotText}>暫無客戶資料</Text>
                  </View>
                ) : (
                  priorityClients.map((c, i) => (
                    <TouchableOpacity
                      key={c.id}
                      style={[styles.clientRow, i > 0 && styles.clientRowBorder]}
                      onPress={() => router.push(`/clients/${c.id}`)}
                      activeOpacity={0.7}
                    >
                      <View style={styles.clientAvatar}>
                        <Text style={styles.clientAvatarText}>{c.full_name[0]}</Text>
                      </View>
                      <View style={styles.clientInfo}>
                        <Text style={styles.clientName}>{c.full_name}</Text>
                        <Text style={styles.clientSub} numberOfLines={1}>
                          {c.preferred_regions?.[0] ?? STAGE_LABELS[c.stage]}
                          {c.budget_max ? ` · $${(c.budget_max / 1_000_000).toFixed(0)}M` : ''}
                          {' · '}{relativeTime(c.last_contacted_at)}
                        </Text>
                      </View>
                      {c.ai_score != null && (
                        <View style={[styles.scoreBadge, { backgroundColor: scoreBg(c.ai_score) }]}>
                          <Text style={[styles.scoreText, { color: scoreColor(c.ai_score) }]}>
                            {c.ai_score} 分
                          </Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  ))
                )}
              </View>

              {/* AI insight */}
              <View style={styles.insightCard}>
                <Text style={styles.insightTitle}>✦ 今日 AI 建議</Text>
                {aiInsights.length === 0 ? (
                  <Text style={styles.insightBody}>
                    錄音後 AI 將自動生成跟進建議
                  </Text>
                ) : (
                  aiInsights.map((ins, i) => (
                    <View key={i} style={styles.insightBlock}>
                      <Text style={styles.insightClientName}>{ins.name}</Text>
                      <Text style={styles.insightBody} numberOfLines={3}>{ins.summary}</Text>
                    </View>
                  ))
                )}
                <TouchableOpacity
                  style={styles.insightBtn}
                  onPress={() => router.push('/(tabs)/record')}
                >
                  <Text style={styles.insightBtnText}>去錄音 / 分析</Text>
                </TouchableOpacity>
              </View>
            </View>
          </>
        )}
      </ScrollView>

      <AddFollowUpModal
        visible={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSaved={() => { setShowAddModal(false); fetchData(); }}
        userId={uid}
      />
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  scroll: { flex: 1 },
  container: { padding: 18, paddingBottom: 48 },

  header: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'flex-start', marginBottom: 20,
  },
  greetText: { fontSize: 22, fontWeight: '700', color: C.ink },
  subText: { fontSize: 13, color: C.muted, marginTop: 2 },
  headerRight: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  addBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: C.lime, borderRadius: 9,
    paddingHorizontal: 12, paddingVertical: 8,
  },
  addBtnText: { fontSize: 13, fontWeight: '700', color: C.ink },
  signOutBtn: {
    backgroundColor: '#fee2e2', borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 7,
  },
  signOutText: { fontSize: 12, color: C.danger, fontWeight: '600' },

  loadingWrap: { paddingTop: 80, alignItems: 'center' },

  card: {
    backgroundColor: C.paper,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
  },

  // Schedule + Reminders row
  row: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  scheduleCard: { flex: 1.5, padding: 16 },
  reminderCard: { flex: 1, padding: 14, backgroundColor: '#FAFDF9' },

  cardHead: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginBottom: 12,
  },
  cardTitle: { fontSize: 15, fontWeight: '700', color: C.ink },
  cardDate: { fontSize: 12, color: C.muted },

  emptySlot: { alignItems: 'center', paddingVertical: 20, gap: 8 },
  emptySlotText: { fontSize: 13, color: C.muted },

  apptRow: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.border,
  },
  apptDot: { width: 8, height: 8, borderRadius: 4, marginTop: 4 },
  apptInfo: { flex: 1 },
  apptTitle: { fontSize: 13, fontWeight: '600', color: C.ink, lineHeight: 18 },
  apptMeta: { fontSize: 11, color: C.muted, marginTop: 2 },
  statusTag: {
    backgroundColor: C.mint, borderRadius: 20,
    paddingHorizontal: 8, paddingVertical: 3,
  },
  statusTagOrange: { backgroundColor: '#fff1df' },
  statusText: { fontSize: 11, fontWeight: '700', color: '#0e695a' },
  statusTextOrange: { color: '#a85e14' },

  reminderHead: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginBottom: 10 },
  bellIcon: {
    width: 32, height: 32, borderRadius: 9,
    backgroundColor: '#f6e0dd', alignItems: 'center', justifyContent: 'center',
  },
  reminderSub: { fontSize: 11, color: C.muted },
  reminderItem: {
    marginTop: 10, backgroundColor: '#f6f7f2',
    borderRadius: 8, padding: 10,
    borderLeftWidth: 3, borderLeftColor: C.orange,
  },
  reminderTitle: { fontSize: 12, fontWeight: '700', color: C.ink },
  reminderText: { fontSize: 11, color: C.muted, marginTop: 3, lineHeight: 16 },

  // Metrics
  sectionTitle: { fontSize: 15, fontWeight: '700', color: C.ink, marginBottom: 10 },
  sectionHead: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginTop: 20, marginBottom: 10,
  },
  linkText: { fontSize: 13, fontWeight: '600', color: C.primary },
  metricsRow: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  metricCard: { flex: 1, padding: 14 },
  metricLabel: { fontSize: 11, color: C.muted },
  metricValue: { fontSize: 26, fontWeight: '800', color: C.ink, marginTop: 6, letterSpacing: -1 },

  // Clients + Insight
  workspaceRow: { gap: 10 },
  clientListCard: { paddingHorizontal: 14, paddingVertical: 4 },
  clientRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  clientRowBorder: { borderTopWidth: 1, borderTopColor: C.border },
  clientAvatar: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: '#e0eee6', alignItems: 'center', justifyContent: 'center',
  },
  clientAvatarText: { fontSize: 15, fontWeight: '700', color: C.primary },
  clientInfo: { flex: 1 },
  clientName: { fontSize: 14, fontWeight: '700', color: C.ink },
  clientSub: { fontSize: 12, color: C.muted, marginTop: 2 },
  scoreBadge: {
    paddingHorizontal: 8, paddingVertical: 5,
    borderRadius: 8, alignItems: 'center',
  },
  scoreText: { fontSize: 12, fontWeight: '700' },

  insightCard: {
    backgroundColor: C.dark, borderRadius: 12,
    padding: 18, marginTop: 10,
  },
  insightTitle: { fontSize: 15, fontWeight: '700', color: '#f5f8f1', marginBottom: 12 },
  insightBlock: { paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#326057' },
  insightClientName: { fontSize: 13, fontWeight: '700', color: '#f5f8f1' },
  insightBody: { fontSize: 13, color: '#c5d8d0', lineHeight: 19, marginTop: 4 },
  insightBtn: {
    marginTop: 14, backgroundColor: C.lime, borderRadius: 9,
    paddingVertical: 11, alignItems: 'center',
  },
  insightBtnText: { fontSize: 14, fontWeight: '700', color: C.ink },

  // Modal
  modalBackdrop: { flex: 1, justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: C.paper, borderTopLeftRadius: 20, borderTopRightRadius: 20,
    padding: 24, paddingBottom: 40,
  },
  modalHandle: {
    width: 40, height: 4, backgroundColor: C.border,
    borderRadius: 2, alignSelf: 'center', marginBottom: 20,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: C.ink, marginBottom: 18 },
  modalLabel: { fontSize: 12, fontWeight: '700', color: C.ink, marginBottom: 6 },
  modalInput: {
    borderWidth: 1, borderColor: C.border, borderRadius: 10,
    padding: 12, fontSize: 15, color: C.ink,
    backgroundColor: C.paper, marginBottom: 14,
  },
  datePickerBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    borderWidth: 1, borderColor: C.border, borderRadius: 10,
    padding: 12, backgroundColor: C.paper, marginBottom: 14,
  },
  datePickerText: { fontSize: 15, color: C.ink, flex: 1 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  cancelBtn: {
    flex: 1, borderWidth: 1, borderColor: C.border, borderRadius: 10,
    paddingVertical: 13, alignItems: 'center',
  },
  cancelBtnText: { fontSize: 14, fontWeight: '600', color: C.ink },
  saveBtn: {
    flex: 1, backgroundColor: C.lime, borderRadius: 10,
    paddingVertical: 13, alignItems: 'center',
  },
  saveBtnDisabled: { opacity: 0.4 },
  saveBtnText: { fontSize: 14, fontWeight: '700', color: C.ink },
});
