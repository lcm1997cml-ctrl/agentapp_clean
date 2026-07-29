import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, ActivityIndicator, Modal, TextInput,
  KeyboardAvoidingView, Platform, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useState, useEffect, useCallback } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../stores/authStore';
import type { FollowUp, Client } from '../../types/client';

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

// ── Types ─────────────────────────────────────────────────────

interface FollowUpWithClient extends FollowUp {
  clientName?: string;
}

// ── Helpers ───────────────────────────────────────────────────

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function addDays(date: Date, n: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

// Use LOCAL date parts to avoid UTC-offset shifting the displayed day
function dateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function weekDays(): Date[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

function formatWeekDay(d: Date): string {
  const days = ['日', '一', '二', '三', '四', '五', '六'];
  return `${days[d.getDay()]} ${d.getDate()}`;
}

function formatDueDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('zh-HK', { month: 'long', day: 'numeric' });
}

function dueLabel(iso: string): string {
  const diff = new Date(iso).getTime() - Date.now();
  const days = Math.ceil(diff / 86_400_000);
  if (days < 0) return `逾期`;
  if (days === 0) return '今日';
  if (days === 1) return '明日';
  return `${days} 日後`;
}

function isOverdue(iso: string) { return new Date(iso) < new Date(); }

// ── Add Follow-up Modal ───────────────────────────────────────

interface AddModalProps {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
  userId: string;
  clients: Client[];
}

function AddFollowUpModal({ visible, onClose, onSaved, userId, clients }: AddModalProps) {
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState(new Date());
  const [showPicker, setShowPicker] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!title.trim()) return;
    setSaving(true);
    try {
      const due = new Date(dueDate);
      due.setHours(9, 0, 0, 0);
      const row: Record<string, unknown> = {
        user_id: userId,
        title: title.trim(),
        due_at: due.toISOString(),
        is_completed: false,
      };
      if (selectedClientId) row.client_id = selectedClientId;
      const { error } = await supabase.from('follow_ups').insert(row);
      if (error) throw new Error(error.message);
      setTitle('');
      setDueDate(new Date());
      setShowPicker(false);
      setSelectedClientId('');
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
        style={mStyles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TouchableOpacity style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={mStyles.sheet}>
          <View style={mStyles.handle} />
          <Text style={mStyles.title}>新增跟進</Text>
          <Text style={mStyles.label}>事項內容</Text>
          <TextInput
            style={mStyles.input}
            placeholder="例如：聯絡陳小姐確認睇樓時間"
            placeholderTextColor={C.muted}
            value={title}
            onChangeText={setTitle}
            multiline
          />
          <Text style={mStyles.label}>跟進日期</Text>
          <TouchableOpacity
            style={mStyles.dateBtn}
            onPress={() => setShowPicker((v) => !v)}
          >
            <Ionicons name="calendar-outline" size={16} color={C.primary} />
            <Text style={mStyles.dateBtnText}>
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
          {clients.length > 0 && (
            <>
              <Text style={mStyles.label}>客戶（選填）</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={mStyles.clientScroll}>
                <TouchableOpacity
                  style={[mStyles.clientChip, !selectedClientId && mStyles.clientChipActive]}
                  onPress={() => setSelectedClientId('')}
                >
                  <Text style={[mStyles.clientChipText, !selectedClientId && mStyles.clientChipTextActive]}>
                    不指定
                  </Text>
                </TouchableOpacity>
                {clients.slice(0, 8).map((c) => (
                  <TouchableOpacity
                    key={c.id}
                    style={[mStyles.clientChip, selectedClientId === c.id && mStyles.clientChipActive]}
                    onPress={() => setSelectedClientId(c.id)}
                  >
                    <Text style={[mStyles.clientChipText, selectedClientId === c.id && mStyles.clientChipTextActive]}>
                      {c.full_name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </>
          )}
          <View style={mStyles.actions}>
            <TouchableOpacity style={mStyles.cancelBtn} onPress={onClose}>
              <Text style={mStyles.cancelText}>取消</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[mStyles.saveBtn, (!title.trim() || saving) && mStyles.saveBtnDisabled]}
              onPress={handleSave}
              disabled={!title.trim() || saving}
            >
              {saving
                ? <ActivityIndicator size="small" color={C.ink} />
                : <Text style={mStyles.saveText}>儲存約會</Text>
              }
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const mStyles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: C.paper, borderTopLeftRadius: 20, borderTopRightRadius: 20,
    padding: 24, paddingBottom: 40,
  },
  handle: {
    width: 40, height: 4, backgroundColor: C.border,
    borderRadius: 2, alignSelf: 'center', marginBottom: 18,
  },
  title: { fontSize: 18, fontWeight: '700', color: C.ink, marginBottom: 16 },
  label: { fontSize: 12, fontWeight: '700', color: C.ink, marginBottom: 6 },
  input: {
    borderWidth: 1, borderColor: C.border, borderRadius: 10,
    padding: 12, fontSize: 14, color: C.ink,
    backgroundColor: C.paper, marginBottom: 14,
  },
  dateBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    borderWidth: 1, borderColor: C.border, borderRadius: 10,
    padding: 12, backgroundColor: C.paper, marginBottom: 14,
  },
  dateBtnText: { fontSize: 14, color: C.ink, flex: 1 },
  clientScroll: { marginBottom: 16 },
  clientChip: {
    marginRight: 8, paddingHorizontal: 12, paddingVertical: 7,
    borderRadius: 20, borderWidth: 1, borderColor: C.border,
    backgroundColor: C.paper,
  },
  clientChipActive: { backgroundColor: C.primary, borderColor: C.primary },
  clientChipText: { fontSize: 13, fontWeight: '600', color: C.muted },
  clientChipTextActive: { color: '#fff' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  cancelBtn: {
    flex: 1, borderWidth: 1, borderColor: C.border, borderRadius: 10,
    paddingVertical: 13, alignItems: 'center',
  },
  cancelText: { fontSize: 14, fontWeight: '600', color: C.ink },
  saveBtn: {
    flex: 1, backgroundColor: C.lime, borderRadius: 10,
    paddingVertical: 13, alignItems: 'center',
  },
  saveBtnDisabled: { opacity: 0.4 },
  saveText: { fontSize: 14, fontWeight: '700', color: C.ink },
});

// ── Main Screen ───────────────────────────────────────────────

export default function CalendarScreen() {
  const session = useAuthStore((s) => s.session);
  const uid = session?.user?.id ?? '';

  const [loading, setLoading] = useState(true);
  const [followUps, setFollowUps] = useState<FollowUpWithClient[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);

  const days = weekDays();
  const today = todayStr();

  const fetchData = useCallback(async () => {
    if (!uid) return;
    setLoading(true);

    const futureEnd = dateStr(addDays(new Date(), 30));

    const [fuRes, clientRes] = await Promise.all([
      supabase
        .from('follow_ups')
        .select('id, client_id, title, due_at, is_completed, ai_suggestion')
        .eq('user_id', uid)
        .eq('is_completed', false)
        .lte('due_at', futureEnd + 'T23:59:59.999Z')
        .order('due_at', { ascending: true }),

      supabase
        .from('clients')
        .select('id, full_name, stage')
        .eq('user_id', uid)
        .order('ai_score', { ascending: false, nullsFirst: false })
        .limit(20),
    ]);

    const fus = (fuRes.data ?? []) as FollowUpWithClient[];
    const cls = (clientRes.data ?? []) as Client[];
    setClients(cls);

    // Attach client names
    const ids = [...new Set(fus.map((f) => f.client_id).filter(Boolean))];
    const nameMap: Record<string, string> = {};
    cls.forEach((c) => { nameMap[c.id] = c.full_name; });
    if (ids.some((id) => !nameMap[id])) {
      const missing = ids.filter((id) => !nameMap[id]);
      const { data: extras } = await supabase
        .from('clients')
        .select('id, full_name')
        .in('id', missing);
      (extras ?? []).forEach((c: { id: string; full_name: string }) => { nameMap[c.id] = c.full_name; });
    }
    fus.forEach((f) => { if (f.client_id) f.clientName = nameMap[f.client_id]; });

    setFollowUps(fus);
    setLoading(false);
  }, [uid]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const markDone = async (id: string) => {
    await supabase.from('follow_ups').update({ is_completed: true }).eq('id', id);
    setFollowUps((prev) => prev.filter((f) => f.id !== id));
  };

  // Group follow-ups by LOCAL date string (avoid UTC timezone shift)
  const byDate: Record<string, FollowUpWithClient[]> = {};
  followUps.forEach((f) => {
    const key = dateStr(new Date(f.due_at));
    if (!byDate[key]) byDate[key] = [];
    byDate[key].push(f);
  });

  // Upcoming 7 days
  const upcoming = followUps.filter((f) => {
    const d = new Date(f.due_at);
    const limit = addDays(new Date(), 8);
    return d <= limit;
  });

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
            <Text style={styles.title}>約會日曆</Text>
            <Text style={styles.subtitle}>所有跟進、睇樓、電話行程</Text>
          </View>
          <TouchableOpacity style={styles.addBtn} onPress={() => setShowAddModal(true)}>
            <Ionicons name="add" size={16} color={C.ink} />
            <Text style={styles.addBtnText}>新增約會</Text>
          </TouchableOpacity>
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={C.primary} />
          </View>
        ) : (
          <>
            {/* ── Week view ── */}
            <View style={styles.card}>
              <View style={styles.cardHead}>
                <Text style={styles.cardTitle}>本週</Text>
                <Text style={styles.cardSub}>
                  {days[0].toLocaleDateString('zh-HK', { month: 'long' })}
                </Text>
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={styles.weekGrid}>
                  {/* Day headers */}
                  {days.map((d) => {
                    const ds = dateStr(d);
                    const isToday = ds === today;
                    return (
                      <View key={ds} style={styles.dayCol}>
                        <View style={[styles.dayHead, isToday && styles.dayHeadToday]}>
                          <Text style={[styles.dayText, isToday && styles.dayTextToday]}>
                            {formatWeekDay(d)}
                          </Text>
                        </View>
                        {/* Events for this day */}
                        <View style={styles.dayEvents}>
                          {(byDate[ds] ?? []).map((f) => (
                            <View
                              key={f.id}
                              style={[
                                styles.eventChip,
                                isOverdue(f.due_at) && styles.eventChipOrange,
                              ]}
                            >
                              <Text style={styles.eventChipText} numberOfLines={2}>
                                {f.clientName ? `${f.clientName}\n` : ''}{f.title}
                              </Text>
                            </View>
                          ))}
                          {!(byDate[ds] ?? []).length && (
                            <View style={styles.emptyDay} />
                          )}
                        </View>
                      </View>
                    );
                  })}
                </View>
              </ScrollView>
            </View>

            {/* ── Upcoming 7 days list ── */}
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>未來 7 日</Text>
              <Text style={styles.sectionCount}>{upcoming.length} 個事項</Text>
            </View>

            <View style={styles.card}>
              {upcoming.length === 0 ? (
                <View style={styles.emptyState}>
                  <Ionicons name="calendar-outline" size={36} color={C.mint} />
                  <Text style={styles.emptyText}>未來 7 日暫無待辦</Text>
                </View>
              ) : (
                upcoming.map((f, i) => (
                  <View key={f.id} style={[styles.listRow, i > 0 && styles.listRowBorder]}>
                    {/* Avatar */}
                    <View style={[styles.listAvatar, isOverdue(f.due_at) && styles.listAvatarOrange]}>
                      <Text style={styles.listAvatarText}>{f.clientName?.[0] ?? '?'}</Text>
                    </View>
                    {/* Info */}
                    <View style={styles.listInfo}>
                      <Text style={styles.listTitle} numberOfLines={1}>{f.title}</Text>
                      <Text style={styles.listMeta}>
                        {f.clientName ? `${f.clientName} · ` : ''}{formatDueDate(f.due_at)}
                      </Text>
                    </View>
                    {/* Status badge + Done button */}
                    <View style={styles.listRight}>
                      <View style={[
                        styles.statusBadge,
                        isOverdue(f.due_at) && styles.statusBadgeOrange,
                      ]}>
                        <Text style={[
                          styles.statusText,
                          isOverdue(f.due_at) && styles.statusTextOrange,
                        ]}>
                          {dueLabel(f.due_at)}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={styles.doneBtn}
                        onPress={() => markDone(f.id)}
                      >
                        <Ionicons name="checkmark" size={14} color={C.primary} />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))
              )}
            </View>

            {/* ── All future follow-ups ── */}
            {followUps.length > upcoming.length && (
              <>
                <View style={styles.sectionHead}>
                  <Text style={styles.sectionTitle}>未來 30 日</Text>
                  <Text style={styles.sectionCount}>{followUps.length} 個事項</Text>
                </View>
                <View style={styles.card}>
                  {followUps
                    .filter((f) => !upcoming.includes(f))
                    .map((f, i) => (
                      <View key={f.id} style={[styles.listRow, i > 0 && styles.listRowBorder]}>
                        <View style={styles.listAvatar}>
                          <Text style={styles.listAvatarText}>{f.clientName?.[0] ?? '?'}</Text>
                        </View>
                        <View style={styles.listInfo}>
                          <Text style={styles.listTitle} numberOfLines={1}>{f.title}</Text>
                          <Text style={styles.listMeta}>
                            {f.clientName ? `${f.clientName} · ` : ''}{formatDueDate(f.due_at)}
                          </Text>
                        </View>
                        <View style={[styles.statusBadge]}>
                          <Text style={styles.statusText}>{dueLabel(f.due_at)}</Text>
                        </View>
                      </View>
                    ))
                  }
                </View>
              </>
            )}
          </>
        )}
      </ScrollView>

      <AddFollowUpModal
        visible={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSaved={() => { setShowAddModal(false); fetchData(); }}
        userId={uid}
        clients={clients}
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
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start',
    marginBottom: 18,
  },
  title: { fontSize: 24, fontWeight: '700', color: C.ink },
  subtitle: { fontSize: 12, color: C.muted, marginTop: 2 },
  addBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: C.lime, borderRadius: 9,
    paddingHorizontal: 12, paddingVertical: 8,
  },
  addBtnText: { fontSize: 13, fontWeight: '700', color: C.ink },

  center: { paddingTop: 60, alignItems: 'center' },

  card: {
    backgroundColor: C.paper, borderRadius: 12,
    borderWidth: 1, borderColor: C.border, overflow: 'hidden',
    marginBottom: 20,
  },
  cardHead: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: 16, borderBottomWidth: 1, borderBottomColor: C.border,
  },
  cardTitle: { fontSize: 15, fontWeight: '700', color: C.ink },
  cardSub: { fontSize: 12, color: C.muted },

  // Week grid
  weekGrid: { flexDirection: 'row', paddingHorizontal: 4 },
  dayCol: { width: 90, paddingHorizontal: 4 },
  dayHead: {
    paddingVertical: 8, alignItems: 'center',
    borderBottomWidth: 1, borderBottomColor: C.border,
  },
  dayHeadToday: { backgroundColor: C.primary + '15' },
  dayText: { fontSize: 12, fontWeight: '600', color: C.muted },
  dayTextToday: { color: C.primary, fontWeight: '800' },
  dayEvents: { paddingVertical: 8, gap: 4 },
  emptyDay: { height: 36 },
  eventChip: {
    backgroundColor: C.mint, borderRadius: 6,
    padding: 6, marginBottom: 4,
  },
  eventChipOrange: { backgroundColor: '#fff0dc' },
  eventChipText: { fontSize: 10, color: '#155849', lineHeight: 14 },

  // Section
  sectionHead: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: C.ink },
  sectionCount: { fontSize: 12, color: C.muted },

  // List rows
  listRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 12, paddingHorizontal: 14,
  },
  listRowBorder: { borderTopWidth: 1, borderTopColor: C.border },
  listAvatar: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: '#e0eee6', alignItems: 'center', justifyContent: 'center',
  },
  listAvatarOrange: { backgroundColor: '#fff1df' },
  listAvatarText: { fontSize: 15, fontWeight: '700', color: C.primary },
  listInfo: { flex: 1 },
  listTitle: { fontSize: 14, fontWeight: '600', color: C.ink },
  listMeta: { fontSize: 12, color: C.muted, marginTop: 2 },
  listRight: { alignItems: 'flex-end', gap: 4 },
  statusBadge: {
    backgroundColor: C.mint, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20,
  },
  statusBadgeOrange: { backgroundColor: '#fff1df' },
  statusText: { fontSize: 11, fontWeight: '700', color: '#0e695a' },
  statusTextOrange: { color: '#a85e14' },
  doneBtn: {
    width: 24, height: 24, borderRadius: 12,
    backgroundColor: C.mint, alignItems: 'center', justifyContent: 'center',
  },

  emptyState: { alignItems: 'center', paddingVertical: 32, gap: 10 },
  emptyText: { fontSize: 14, color: C.muted },
});
