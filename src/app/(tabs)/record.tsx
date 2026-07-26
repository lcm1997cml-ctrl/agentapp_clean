import {
  View, Text, StyleSheet, SafeAreaView,
  TouchableOpacity, FlatList, Alert,
  ScrollView, ActivityIndicator, Image,
} from 'react-native';
import { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { TranscriptPreview } from '../../components/ai/TranscriptPreview';
import { useMultiInput } from '../../hooks/useMultiInput';
import type { InputItem } from '../../hooks/useMultiInput';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../stores/authStore';
import type { Client } from '../../types/client';
import { STAGE_LABELS, STAGE_COLORS } from '../../types/client';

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

  // Fetch recent clients
  useEffect(() => {
    if (!session?.user?.id) return;
    supabase
      .from('clients')
      .select('id, full_name, phone, stage, last_contacted_at')
      .eq('user_id', session.user.id)
      .order('last_contacted_at', { ascending: false })
      .limit(5)
      .then(({ data }) => { if (data) setRecentClients(data as Client[]); });
  }, [session]);

  // Error alert
  useEffect(() => {
    if (status === 'error' && error) {
      Alert.alert('分析失敗', error, [
        { text: '確認', style: 'cancel' },
      ]);
    }
  }, [status, error]);

  // Done → show result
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
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>AI 記錄</Text>
          <Text style={styles.subtitle}>
            {isRecording
              ? `錄音中 ${formatMs(recordingDurationMs)} — 再按停止`
              : isAnalyzing
              ? status === 'uploading' ? '上傳中...' : 'AI分析全部資料中...'
              : hasInputs
              ? `已收集 ${audioCount > 0 ? `${audioCount}段錄音` : ''}${audioCount > 0 && imageCount > 0 ? ' + ' : ''}${imageCount > 0 ? `${imageCount}張截圖` : ''} — 可繼續加入或開始分析`
              : '錄音或上傳截圖，AI自動理解對話'}
          </Text>
        </View>

        {/* Client selector */}
        {!isAnalyzing && recentClients.length > 0 && (
          <View style={styles.clientsSection}>
            <Text style={styles.sectionLabel}>為哪位客戶記錄？</Text>
            <FlatList
              horizontal
              data={recentClients}
              keyExtractor={(c) => c.id}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
              renderItem={({ item }) => {
                const isSelected = selectedClient?.id === item.id;
                const stageColor = STAGE_COLORS[item.stage] ?? '#94A3B8';
                return (
                  <TouchableOpacity
                    style={[styles.clientChip, isSelected && styles.clientChipSelected]}
                    onPress={() => setSelectedClient(isSelected ? null : item)}
                  >
                    <View style={[styles.clientDot, { backgroundColor: stageColor }]} />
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
                : '不選擇 = AI自動匹配或建立新客戶'}
            </Text>
          </View>
        )}

        {/* ── Collected inputs ── */}
        {hasInputs && (
          <View style={styles.inputsSection}>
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
            {/* Record button */}
            <TouchableOpacity
              style={[styles.actionBtn, isRecording && styles.actionBtnRec]}
              onPress={isRecording ? stopRecording : startRecording}
              activeOpacity={0.8}
            >
              {isRecording ? (
                <>
                  <View style={styles.stopIcon} />
                  <Text style={[styles.actionLabel, { color: '#EF4444' }]}>
                    停止 {formatMs(recordingDurationMs)}
                  </Text>
                </>
              ) : (
                <>
                  <Ionicons name="mic" size={26} color="#2563EB" />
                  <Text style={styles.actionLabel}>錄音</Text>
                </>
              )}
            </TouchableOpacity>

            {/* Image upload button */}
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={addImage}
              disabled={isRecording}
              activeOpacity={0.8}
            >
              <Ionicons name="image-outline" size={26} color={isRecording ? '#CBD5E1' : '#2563EB'} />
              <Text style={[styles.actionLabel, isRecording && { color: '#CBD5E1' }]}>
                上傳截圖
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ── Analyze button ── */}
        {isAnalyzing ? (
          <View style={styles.analyzingBox}>
            <ActivityIndicator size="large" color="#2563EB" />
            <Text style={styles.analyzingText}>
              {status === 'uploading' ? '上傳音頻中...' : `AI正在分析 ${inputs.length} 個輸入...`}
            </Text>
            <Text style={styles.analyzingHint}>需時 15-30 秒，請耐心等候</Text>
          </View>
        ) : hasInputs ? (
          <TouchableOpacity
            style={[styles.analyzeBtn, isRecording && styles.analyzeBtnDisabled]}
            onPress={() => analyzeAll(selectedClient?.id)}
            disabled={isRecording}
            activeOpacity={0.85}
          >
            <Ionicons name="sparkles" size={20} color="#fff" />
            <Text style={styles.analyzeBtnText}>
              AI 分析全部（{inputs.length} 個輸入）
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.tips}>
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

// ── Input Card ────────────────────────────────────────────────

function InputCard({
  item,
  onRemove,
  disabled,
}: {
  item: InputItem;
  onRemove: () => void;
  disabled: boolean;
}) {
  if (item.type === 'audio') {
    return (
      <View style={styles.inputCard}>
        <View style={styles.inputCardIcon}>
          <Ionicons name="mic" size={20} color="#2563EB" />
        </View>
        <View style={styles.inputCardInfo}>
          <Text style={styles.inputCardTitle}>錄音</Text>
          <Text style={styles.inputCardSub}>{formatMs(item.durationMs)}</Text>
        </View>
        {!disabled && (
          <TouchableOpacity onPress={onRemove} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="close-circle" size={20} color="#94A3B8" />
          </TouchableOpacity>
        )}
      </View>
    );
  }

  return (
    <View style={styles.inputCard}>
      <Image
        source={{ uri: item.uri }}
        style={styles.inputCardThumb}
        resizeMode="cover"
      />
      <View style={styles.inputCardInfo}>
        <Text style={styles.inputCardTitle}>截圖</Text>
        <Text style={styles.inputCardSub}>WhatsApp</Text>
      </View>
      {!disabled && (
        <TouchableOpacity onPress={onRemove} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Ionicons name="close-circle" size={20} color="#94A3B8" />
        </TouchableOpacity>
      )}
    </View>
  );
}

// ── Helpers ───────────────────────────────────────────────────

function formatMs(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

const TIPS = [
  '錄音：見客後即時錄音，AI自動轉錄分析',
  '截圖：可選多張 WhatsApp 截圖一次過分析',
  '混合：先錄音再加截圖，AI合併分析更準確',
  '新客戶：唔需要選客戶，AI自動建立檔案',
];

// ── Styles ────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F8FAFC' },
  scroll: { flex: 1 },
  container: { padding: 20, paddingBottom: 40 },

  header: { alignItems: 'center', marginBottom: 24 },
  title: { fontSize: 22, fontWeight: '700', color: '#0F172A', marginBottom: 6 },
  subtitle: { fontSize: 14, color: '#64748B', textAlign: 'center', lineHeight: 20 },

  sectionLabel: {
    fontSize: 11, fontWeight: '700', color: '#94A3B8',
    textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10,
  },

  clientsSection: { marginBottom: 24 },
  clientChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: '#fff', paddingHorizontal: 12, paddingVertical: 8,
    borderRadius: 10, borderWidth: 1.5, borderColor: '#E2E8F0',
  },
  clientChipSelected: { borderColor: '#2563EB', backgroundColor: '#EFF6FF' },
  clientDot: { width: 7, height: 7, borderRadius: 4 },
  chipName: { fontSize: 14, fontWeight: '600', color: '#334155' },
  chipNameSelected: { color: '#2563EB' },
  clientHint: { fontSize: 12, color: '#64748B', marginTop: 8 },

  inputsSection: { marginBottom: 20 },
  inputCards: { gap: 8 },
  inputCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#fff', borderRadius: 14, padding: 12,
    borderWidth: 1, borderColor: '#E2E8F0',
    shadowColor: '#000', shadowOpacity: 0.03, shadowRadius: 4, elevation: 1,
  },
  inputCardIcon: {
    width: 44, height: 44, borderRadius: 10,
    backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center',
  },
  inputCardThumb: { width: 44, height: 44, borderRadius: 8 },
  inputCardInfo: { flex: 1 },
  inputCardTitle: { fontSize: 14, fontWeight: '600', color: '#0F172A' },
  inputCardSub: { fontSize: 12, color: '#64748B', marginTop: 2 },

  actionsRow: {
    flexDirection: 'row', gap: 12, marginBottom: 20,
  },
  actionBtn: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#fff', borderRadius: 16, paddingVertical: 20,
    borderWidth: 1.5, borderColor: '#E2E8F0', gap: 8,
    shadowColor: '#000', shadowOpacity: 0.03, shadowRadius: 4, elevation: 1,
  },
  actionBtnRec: {
    borderColor: '#FCA5A5', backgroundColor: '#FFF5F5',
  },
  stopIcon: {
    width: 22, height: 22, borderRadius: 4, backgroundColor: '#EF4444',
  },
  actionLabel: { fontSize: 13, fontWeight: '600', color: '#2563EB' },

  analyzeBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 10, backgroundColor: '#2563EB', borderRadius: 16,
    paddingVertical: 18, marginBottom: 8,
    shadowColor: '#2563EB', shadowOpacity: 0.3, shadowRadius: 12, elevation: 6,
  },
  analyzeBtnDisabled: { opacity: 0.4, shadowOpacity: 0 },
  analyzeBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },

  analyzingBox: {
    alignItems: 'center', paddingVertical: 40, gap: 14,
    backgroundColor: '#fff', borderRadius: 20,
    borderWidth: 1, borderColor: '#E2E8F0',
  },
  analyzingText: { fontSize: 15, fontWeight: '600', color: '#0F172A' },
  analyzingHint: { fontSize: 13, color: '#94A3B8' },

  tips: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16,
    shadowColor: '#000', shadowOpacity: 0.03, shadowRadius: 4, elevation: 1,
  },
  tipsTitle: { fontSize: 12, fontWeight: '700', color: '#64748B', marginBottom: 12 },
  tipRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  tipDot: { color: '#2563EB', fontSize: 14 },
  tipText: { fontSize: 13, color: '#475569', flex: 1, lineHeight: 20 },
});
