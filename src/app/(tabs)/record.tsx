import {
  View, Text, StyleSheet,
  TouchableOpacity, FlatList, Alert,
  ScrollView, ActivityIndicator, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useEffect, useState, useCallback } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { TranscriptPreview } from '../../components/ai/TranscriptPreview';
import { useMultiInput } from '../../hooks/useMultiInput';
import type { InputItem } from '../../hooks/useMultiInput';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../stores/authStore';
import type { Client, FollowUp } from '../../types/client';
import { STAGE_COLORS } from '../../types/client';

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

function formatMs(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function dueLabel(iso: string): string {
  const diff = new Date(iso).getTime() - Date.now();
  const days = Math.ceil(diff / 86_400_000);
  if (days < 0) return `逾期 ${Math.abs(days)} 日`;
  if (days === 0) return '今日';
  if (days === 1) return '明日';
  return `${days} 日後`;
}

// ── Input Card ────────────────────────────────────────────────

function InputCard({
  item, onRemove, disabled,
}: {
  item: InputItem; onRemove: () => void; disabled: boolean;
}) {
  if (item.type === 'audio') {
    return (
      <View style={styles.inputCard}>
        <View style={styles.inputCardIcon}>
          <Ionicons name="mic" size={18} color={C.primary} />
        </View>
        <View style={styles.inputCardInfo}>
          <Text style={styles.inputCardTitle}>錄音片段</Text>
          <Text style={styles.inputCardSub}>{formatMs(item.durationMs)}</Text>
        </View>
        {!disabled && (
          <TouchableOpacity onPress={onRemove} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="close-circle" size={20} color={C.muted} />
          </TouchableOpacity>
        )}
      </View>
    );
  }
  return (
    <View style={styles.inputCard}>
      <Image source={{ uri: item.uri }} style={styles.inputCardThumb} resizeMode="cover" />
      <View style={styles.inputCardInfo}>
        <Text style={styles.inputCardTitle}>截圖</Text>
        <Text style={styles.inputCardSub}>WhatsApp</Text>
      </View>
      {!disabled && (
        <TouchableOpacity onPress={onRemove} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Ionicons name="close-circle" size={20} color={C.muted} />
        </TouchableOpacity>
      )}
    </View>
  );
}

// ── Today's Priority Actions ──────────────────────────────────

interface FollowUpWithClient extends FollowUp {
  clientName?: string;
}

function PriorityActions({ userId }: { userId: string }) {
  const [actions, setActions] = useState<FollowUpWithClient[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchActions = useCallback(async () => {
    const today = new Date().toISOString().split('T')[0];
    const { data: fuData } = await supabase
      .from('follow_ups')
      .select('id, client_id, title, due_at, ai_suggestion, is_completed')
      .eq('user_id', userId)
      .eq('is_completed', false)
      .lte('due_at', today + 'T23:59:59.999Z')
      .order('due_at', { ascending: true })
      .limit(5);

    const followUps = (fuData ?? []) as FollowUpWithClient[];
    const ids = [...new Set(followUps.map((f) => f.client_id).filter(Boolean))];
    if (ids.length > 0) {
      const { data: clients } = await supabase
        .from('clients')
        .select('id, full_name')
        .in('id', ids);
      const map: Record<string, string> = {};
      (clients ?? []).forEach((c: { id: string; full_name: string }) => { map[c.id] = c.full_name; });
      followUps.forEach((f) => { if (f.client_id) f.clientName = map[f.client_id]; });
    }
    setActions(followUps);
    setLoading(false);
  }, [userId]);

  useEffect(() => { fetchActions(); }, [fetchActions]);

  if (loading || actions.length === 0) return null;

  return (
    <View style={styles.prioritySection}>
      <View style={styles.prioritySectionHead}>
        <Ionicons name="flash" size={14} color={C.lime} />
        <Text style={styles.prioritySectionTitle}>今日優先行動</Text>
      </View>
      {actions.map((a, i) => (
        <View key={a.id} style={styles.priorityRow}>
          <Text style={styles.priorityNum}>{i + 1}.</Text>
          <View style={styles.priorityInfo}>
            <Text style={styles.priorityTitle}>{a.title}</Text>
            {a.clientName && (
              <Text style={styles.prioritySub}>{a.clientName} · {dueLabel(a.due_at)}</Text>
            )}
            {a.ai_suggestion && (
              <Text style={styles.priorityHint} numberOfLines={2}>{a.ai_suggestion}</Text>
            )}
          </View>
        </View>
      ))}
    </View>
  );
}

// ── Main Screen ───────────────────────────────────────────────

export default function RecordScreen() {
  const {
    status,
    inputs,
    recordingDurationMs,
    result,
    error,
    isRecording,
    startRecording,
    stopRecording,
    addImage,
    removeInput,
    analyzeAll,
    reset,
  } = useMultiInput();

  const [recentClients, setRecentClients] = useState<Client[]>([]);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const session = useAuthStore((s) => s.session);
  const uid = session?.user?.id ?? '';

  useEffect(() => {
    if (!uid) return;
    supabase
      .from('clients')
      .select('id, full_name, phone, stage, last_contacted_at')
      .eq('user_id', uid)
      .order('last_contacted_at', { ascending: false })
      .limit(5)
      .then((res: { data: Client[] | null }) => { if (res.data) setRecentClients(res.data); });
  }, [uid]);

  useEffect(() => {
    if (status === 'error' && error) {
      Alert.alert('分析失敗', error, [{ text: '確認', style: 'cancel' }]);
    }
  }, [status, error]);

  if (status === 'done' && result) {
    return <TranscriptPreview result={result} onDismiss={reset} />;
  }

  const isAnalyzing = status === 'uploading' || status === 'analyzing';
  const hasInputs = inputs.length > 0;
  const audioCount = inputs.filter((i) => i.type === 'audio').length;
  const imageCount = inputs.filter((i) => i.type === 'image').length;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* ── Header card (dark green) ── */}
        <View style={styles.headerCard}>
          <Text style={styles.headerTitle}>AI 工作台</Text>
          <Text style={styles.headerSub}>
            {isRecording
              ? `🔴 錄音中 ${formatMs(recordingDurationMs)}`
              : isAnalyzing
              ? status === 'uploading' ? '上傳中...' : '🤖 AI 分析全部資料中...'
              : hasInputs
              ? `已收集 ${audioCount > 0 ? `${audioCount}段錄音` : ''}${audioCount > 0 && imageCount > 0 ? ' + ' : ''}${imageCount > 0 ? `${imageCount}張截圖` : ''}`
              : '錄音或上傳截圖，AI 自動理解對話、建立客戶記憶'}
          </Text>
        </View>

        {/* ── Today's priority actions ── */}
        {!isAnalyzing && uid !== '' && <PriorityActions userId={uid} />}

        {/* ── Client selector ── */}
        {!isAnalyzing && recentClients.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>為哪位客戶記錄？</Text>
            <FlatList
              horizontal
              data={recentClients}
              keyExtractor={(c) => c.id}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
              renderItem={({ item }) => {
                const isSelected = selectedClient?.id === item.id;
                const stageColor = STAGE_COLORS[item.stage] ?? C.muted;
                return (
                  <TouchableOpacity
                    style={[styles.clientChip, isSelected && styles.clientChipSelected]}
                    onPress={() => setSelectedClient(isSelected ? null : item)}
                  >
                    <View style={[styles.chipDot, { backgroundColor: stageColor }]} />
                    <Text style={[styles.chipName, isSelected && styles.chipNameSelected]}>
                      {item.full_name}
                    </Text>
                  </TouchableOpacity>
                );
              }}
            />
            <Text style={styles.clientHint}>
              {selectedClient
                ? `✓ 為「${selectedClient.full_name}」更新記錄`
                : '不選擇 = AI 自動匹配或建立新客戶'}
            </Text>
          </View>
        )}

        {/* ── Collected inputs ── */}
        {hasInputs && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>已收集的資料</Text>
            <View style={styles.inputCards}>
              {inputs.map((item) => (
                <InputCard
                  key={item.id}
                  item={item}
                  onRemove={() => removeInput(item.id)}
                  disabled={isAnalyzing}
                />
              ))}
            </View>
          </View>
        )}

        {/* ── Action buttons ── */}
        {!isAnalyzing && (
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={[styles.actionBtn, isRecording && styles.actionBtnRec]}
              onPress={isRecording ? stopRecording : startRecording}
              activeOpacity={0.8}
            >
              {isRecording ? (
                <>
                  <View style={styles.stopIcon} />
                  <Text style={[styles.actionLabel, { color: C.danger }]}>
                    停止 {formatMs(recordingDurationMs)}
                  </Text>
                </>
              ) : (
                <>
                  <Ionicons name="mic" size={26} color={C.primary} />
                  <Text style={styles.actionLabel}>錄音</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionBtn}
              onPress={addImage}
              disabled={isRecording}
              activeOpacity={0.8}
            >
              <Ionicons
                name="image-outline"
                size={26}
                color={isRecording ? C.border : C.primary}
              />
              <Text style={[styles.actionLabel, isRecording && { color: C.border }]}>
                上傳截圖
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ── Analyze / Loading / Tips ── */}
        {isAnalyzing ? (
          <View style={styles.analyzingBox}>
            <ActivityIndicator size="large" color={C.lime} />
            <Text style={styles.analyzingText}>
              {status === 'uploading' ? '上傳音頻中...' : `AI 正在分析 ${inputs.length} 個輸入...`}
            </Text>
            <Text style={styles.analyzingHint}>需時 15–30 秒，請耐心等候</Text>
          </View>
        ) : hasInputs ? (
          <TouchableOpacity
            style={[styles.analyzeBtn, isRecording && styles.analyzeBtnDisabled]}
            onPress={() => analyzeAll(selectedClient?.id)}
            disabled={isRecording}
            activeOpacity={0.85}
          >
            <Ionicons name="sparkles" size={18} color={C.ink} />
            <Text style={styles.analyzeBtnText}>
              AI 分析全部（{inputs.length} 個輸入）
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.tipsCard}>
            <Text style={styles.tipsTitle}>💡 使用方法</Text>
            {TIPS.map((t) => (
              <View key={t} style={styles.tipRow}>
                <Text style={styles.tipDot}>•</Text>
                <Text style={styles.tipText}>{t}</Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const TIPS = [
  '錄音：見客後即時錄音，AI 自動轉錄分析',
  '截圖：可選多張 WhatsApp 截圖一次過分析',
  '混合：先錄音再加截圖，AI 合併分析更準確',
  '新客戶：唔需要選客戶，AI 自動建立檔案',
];

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  scroll: { flex: 1 },
  container: { padding: 18, paddingBottom: 48 },

  headerCard: {
    backgroundColor: C.dark, borderRadius: 14,
    padding: 18, marginBottom: 14,
  },
  headerTitle: { fontSize: 20, fontWeight: '700', color: '#f5f8f1' },
  headerSub: { fontSize: 13, color: '#c5d8d0', marginTop: 6, lineHeight: 19 },

  prioritySection: {
    backgroundColor: C.dark, borderRadius: 14,
    padding: 16, marginBottom: 14,
  },
  prioritySectionHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  prioritySectionTitle: { fontSize: 13, fontWeight: '700', color: C.lime },
  priorityRow: {
    flexDirection: 'row', gap: 10, paddingVertical: 8,
    borderTopWidth: 1, borderTopColor: '#326057',
  },
  priorityNum: { fontSize: 14, fontWeight: '700', color: C.lime, width: 20 },
  priorityInfo: { flex: 1 },
  priorityTitle: { fontSize: 13, fontWeight: '700', color: '#f5f8f1' },
  prioritySub: { fontSize: 11, color: '#c5d8d0', marginTop: 2 },
  priorityHint: { fontSize: 11, color: '#a0b8b0', marginTop: 3, lineHeight: 16 },

  section: { marginBottom: 16 },
  sectionLabel: {
    fontSize: 11, fontWeight: '700', color: C.muted,
    textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10,
  },

  clientChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: C.paper, paddingHorizontal: 12, paddingVertical: 8,
    borderRadius: 10, borderWidth: 1.5, borderColor: C.border,
  },
  clientChipSelected: { borderColor: C.primary, backgroundColor: C.mint },
  chipDot: { width: 7, height: 7, borderRadius: 3.5 },
  chipName: { fontSize: 14, fontWeight: '600', color: C.ink },
  chipNameSelected: { color: C.primary },
  clientHint: { fontSize: 12, color: C.muted, marginTop: 8 },

  inputCards: { gap: 8 },
  inputCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: C.paper, borderRadius: 12, padding: 12,
    borderWidth: 1, borderColor: C.border,
  },
  inputCardIcon: {
    width: 42, height: 42, borderRadius: 10,
    backgroundColor: C.mint, alignItems: 'center', justifyContent: 'center',
  },
  inputCardThumb: { width: 42, height: 42, borderRadius: 8 },
  inputCardInfo: { flex: 1 },
  inputCardTitle: { fontSize: 14, fontWeight: '600', color: C.ink },
  inputCardSub: { fontSize: 12, color: C.muted, marginTop: 2 },

  actionsRow: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  actionBtn: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    backgroundColor: C.paper, borderRadius: 14, paddingVertical: 20,
    borderWidth: 1.5, borderColor: C.border, gap: 8,
  },
  actionBtnRec: { borderColor: '#FCA5A5', backgroundColor: '#FFF5F5' },
  stopIcon: { width: 20, height: 20, borderRadius: 4, backgroundColor: C.danger },
  actionLabel: { fontSize: 13, fontWeight: '700', color: C.primary },

  analyzeBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 10, backgroundColor: C.lime, borderRadius: 14,
    paddingVertical: 17, marginBottom: 8,
  },
  analyzeBtnDisabled: { opacity: 0.4 },
  analyzeBtnText: { color: C.ink, fontSize: 16, fontWeight: '700' },

  analyzingBox: {
    alignItems: 'center', paddingVertical: 40, gap: 14,
    backgroundColor: C.dark, borderRadius: 16,
  },
  analyzingText: { fontSize: 15, fontWeight: '600', color: '#f5f8f1' },
  analyzingHint: { fontSize: 13, color: '#c5d8d0' },

  tipsCard: {
    backgroundColor: C.paper, borderRadius: 14,
    padding: 16, borderWidth: 1, borderColor: C.border,
  },
  tipsTitle: { fontSize: 12, fontWeight: '700', color: C.muted, marginBottom: 12 },
  tipRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  tipDot: { color: C.primary, fontSize: 14 },
  tipText: { fontSize: 13, color: C.ink, flex: 1, lineHeight: 20 },
});
