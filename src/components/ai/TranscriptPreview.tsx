import {
  View, Text, ScrollView, StyleSheet,
  TouchableOpacity, Alert,
} from 'react-native';
import { useState } from 'react';
import { useRouter } from 'expo-router';
import type { RecordingResult } from '../../types/recording';
import {
  CATEGORY_LABELS, CATEGORY_COLORS, CONFIDENCE_LABELS, CONFIDENCE_COLORS,
  URGENCY_LABELS, URGENCY_COLORS, FIELD_LABELS, formatFieldValue,
  type NewFact, type ChangedFact,
} from '../../types/recording';

interface Props {
  result: RecordingResult;
  onDismiss: () => void;
}

export function TranscriptPreview({ result, onDismiss }: Props) {
  const router = useRouter();
  const [expandTranscript, setExpandTranscript] = useState(false);

  const { client_id, is_new_client, transcript, ai_output, parse_warnings } = result;
  const {
    conversation_summary,
    new_facts = [],
    changed_facts = [],
    relationship_memory,
    possible_opportunities = [],
    possible_risks = [],
    next_follow_up,
    ai_confidence,
  } = ai_output;

  const urgency = ai_confidence?.urgency_level ?? 'medium';
  const prob    = ai_confidence?.closing_probability ?? 0;

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

        {/* ── Top badge ──────────────────────────────────── */}
        <View style={styles.topRow}>
          <View style={[styles.badge, is_new_client ? styles.badgeGreen : styles.badgeBlue]}>
            <Text style={styles.badgeText}>{is_new_client ? '✨ 新客戶' : '🔄 更新客戶'}</Text>
          </View>
          <View style={[styles.badge, { backgroundColor: URGENCY_COLORS[urgency] + '22' }]}>
            <Text style={[styles.badgeText, { color: URGENCY_COLORS[urgency] }]}>
              緊急度：{URGENCY_LABELS[urgency]}
            </Text>
          </View>
        </View>

        {/* Summary */}
        {conversation_summary && (
          <View style={styles.summaryBox}>
            <Text style={styles.summaryText}>{conversation_summary}</Text>
          </View>
        )}

        {/* ── Section 1: Transcript ──────────────────────── */}
        <SectionHeader title="📝 對話轉錄" />
        <Card>
          <TouchableOpacity onPress={() => setExpandTranscript((v) => !v)}>
            <Text style={styles.transcriptPreview} numberOfLines={expandTranscript ? undefined : 3}>
              {transcript}
            </Text>
            <Text style={styles.expandToggle}>
              {expandTranscript ? '收起 ▲' : '展開全文 ▼'}
            </Text>
          </TouchableOpacity>
        </Card>

        {/* ── Section 2: AI Discoveries ──────────────────── */}
        <SectionHeader title="🔍 AI發現" />

        {new_facts.length > 0 && (
          <Card>
            <Label text="新資料" />
            {new_facts.map((f, i) => <FactRow key={i} fact={f} />)}
          </Card>
        )}

        {changed_facts.length > 0 && (
          <Card>
            <Label text="有變化的資料" />
            {changed_facts.map((f, i) => <ChangedRow key={i} fact={f} />)}
          </Card>
        )}

        {new_facts.length === 0 && changed_facts.length === 0 && (
          <Card><Text style={styles.empty}>今次對話未有新發現</Text></Card>
        )}

        {/* Relationship memory */}
        {relationship_memory && (
          <Card>
            <Label text="關係記憶" />
            {relationship_memory.decision_maker && (
              <MemRow icon="👑" label="決策者" value={relationship_memory.decision_maker} />
            )}
            {relationship_memory.primary_concern && (
              <MemRow icon="💎" label="最在意" value={relationship_memory.primary_concern} />
            )}
            {relationship_memory.main_objection && (
              <MemRow icon="⚠️" label="主要顧慮" value={relationship_memory.main_objection} />
            )}
            {(relationship_memory.positive_signals?.length ?? 0) > 0 && (
              <MemRow
                icon="✅"
                label="正面信號"
                value={(relationship_memory.positive_signals ?? []).join('、')}
              />
            )}
            {(relationship_memory.hesitation_signals?.length ?? 0) > 0 && (
              <MemRow
                icon="⚡"
                label="猶豫信號"
                value={(relationship_memory.hesitation_signals ?? []).join('、')}
              />
            )}
          </Card>
        )}

        {/* ── Section 3: AI Insights ─────────────────────── */}
        <SectionHeader title="🧠 AI洞察" />
        <Card>
          {/* Closing probability bar */}
          <Label text="成交概率" />
          <View style={styles.probRow}>
            <View style={styles.probTrack}>
              <View style={[styles.probFill, { width: `${prob}%` as `${number}%` }]} />
            </View>
            <Text style={styles.probNum}>{prob}%</Text>
          </View>

          {/* Key insight */}
          {ai_confidence?.key_insight ? (
            <Text style={styles.keyInsight}>💡 {ai_confidence.key_insight}</Text>
          ) : null}
        </Card>

        {(possible_opportunities.length > 0 || possible_risks.length > 0) && (
          <Card>
            {possible_opportunities.map((o, i) => (
              <View key={i} style={styles.signalRow}>
                <View style={[styles.signalDot, { backgroundColor: '#10B981' }]} />
                <Text style={[styles.signalText, { color: '#065F46' }]}>{o}</Text>
              </View>
            ))}
            {possible_risks.map((r, i) => (
              <View key={i} style={styles.signalRow}>
                <View style={[styles.signalDot, { backgroundColor: '#F97316' }]} />
                <Text style={[styles.signalText, { color: '#92400E' }]}>{r}</Text>
              </View>
            ))}
          </Card>
        )}

        {/* ── Section 4: Next Steps ──────────────────────── */}
        <SectionHeader title="📅 下一步" />
        {next_follow_up ? (
          <Card>
            <Text style={styles.fuAction}>{next_follow_up.action}</Text>
            <Text style={styles.fuTiming}>⏰ {next_follow_up.timing}</Text>
            {next_follow_up.reason ? (
              <Text style={styles.fuReason}>{next_follow_up.reason}</Text>
            ) : null}
          </Card>
        ) : (
          <Card><Text style={styles.empty}>暫未有跟進建議</Text></Card>
        )}

        {/* Parse warnings */}
        {parse_warnings && parse_warnings.length > 0 && (
          <View style={styles.warnBox}>
            <Text style={styles.warnTitle}>⚠️ 部分資料未能完整抽取，請手動補充</Text>
          </View>
        )}

        <View style={{ height: 110 }} />
      </ScrollView>

      {/* ── Bottom actions ─────────────────────────────────── */}
      <View style={styles.actions}>
        <TouchableOpacity style={styles.btnSec} onPress={onDismiss}>
          <Text style={styles.btnSecText}>重錄</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.btnSec}
          onPress={() => router.push(`/clients/${client_id}`)}
        >
          <Text style={styles.btnSecText}>查看客戶</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.btnPri}
          onPress={() => router.replace(`/clients/${client_id}`)}
        >
          <Text style={styles.btnPriText}>確認儲存 ✓</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ── Sub-components ────────────────────────────────────────────

function SectionHeader({ title }: { title: string }) {
  return <Text style={s2.sectionTitle}>{title}</Text>;
}

function Card({ children }: { children: React.ReactNode }) {
  return <View style={s2.card}>{children}</View>;
}

function Label({ text }: { text: string }) {
  return <Text style={s2.label}>{text}</Text>;
}

function FactRow({ fact }: { fact: NewFact }) {
  const catColor = CATEGORY_COLORS[fact.category] ?? '#64748B';
  const confColor = CONFIDENCE_COLORS[fact.confidence];
  return (
    <View style={s2.factRow}>
      <View style={[s2.catBadge, { backgroundColor: catColor + '18' }]}>
        <Text style={[s2.catText, { color: catColor }]}>
          {CATEGORY_LABELS[fact.category]}
        </Text>
      </View>
      <Text style={s2.factField}>{FIELD_LABELS[fact.field] ?? fact.field}</Text>
      <Text style={s2.factValue}>{formatFieldValue(fact.field, fact.value)}</Text>
      <View style={[s2.confBadge, { backgroundColor: confColor + '22' }]}>
        <Text style={[s2.confText, { color: confColor }]}>
          {CONFIDENCE_LABELS[fact.confidence]}
        </Text>
      </View>
    </View>
  );
}

function ChangedRow({ fact }: { fact: ChangedFact }) {
  return (
    <View style={s2.changedRow}>
      <Text style={s2.changedField}>{FIELD_LABELS[fact.field] ?? fact.field}</Text>
      <View style={s2.changedValues}>
        <Text style={s2.changedOld}>{formatFieldValue(fact.field, fact.old_value)}</Text>
        <Text style={s2.arrow}> → </Text>
        <Text style={s2.changedNew}>{formatFieldValue(fact.field, fact.new_value)}</Text>
      </View>
      {fact.reason ? <Text style={s2.changedReason}>{fact.reason}</Text> : null}
    </View>
  );
}

function MemRow({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <View style={s2.memRow}>
      <Text style={s2.memIcon}>{icon}</Text>
      <Text style={s2.memLabel}>{label}</Text>
      <Text style={s2.memValue}>{value}</Text>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F8FAFC' },
  scroll: { padding: 20 },
  topRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  badge: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 20 },
  badgeGreen: { backgroundColor: '#D1FAE5' },
  badgeBlue: { backgroundColor: '#DBEAFE' },
  badgeText: { fontSize: 12, fontWeight: '600', color: '#065F46' },
  summaryBox: {
    backgroundColor: '#EFF6FF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
    borderLeftWidth: 3,
    borderLeftColor: '#2563EB',
  },
  summaryText: { fontSize: 15, color: '#1E3A5F', lineHeight: 22 },
  transcriptPreview: { fontSize: 14, color: '#64748B', lineHeight: 21 },
  expandToggle: { fontSize: 12, color: '#2563EB', marginTop: 6 },
  probRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  probTrack: {
    flex: 1, height: 10, backgroundColor: '#E2E8F0',
    borderRadius: 5, overflow: 'hidden',
  },
  probFill: { height: '100%', backgroundColor: '#2563EB', borderRadius: 5 },
  probNum: { fontSize: 15, fontWeight: '700', color: '#0F172A', minWidth: 36 },
  keyInsight: {
    fontSize: 15, fontWeight: '700', color: '#0F172A',
    lineHeight: 22, marginTop: 4,
  },
  signalRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 8 },
  signalDot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
  signalText: { flex: 1, fontSize: 14, lineHeight: 22 },
  fuAction: { fontSize: 16, fontWeight: '700', color: '#0F172A', marginBottom: 6 },
  fuTiming: { fontSize: 14, color: '#2563EB', marginBottom: 4 },
  fuReason: { fontSize: 13, color: '#64748B', lineHeight: 20 },
  warnBox: {
    backgroundColor: '#FFFBEB', borderRadius: 12, padding: 12,
    borderWidth: 1, borderColor: '#FDE68A', marginTop: 8,
  },
  warnTitle: { fontSize: 13, color: '#92400E', fontWeight: '600' },
  empty: { fontSize: 14, color: '#94A3B8' },
  actions: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    flexDirection: 'row', gap: 8, padding: 16, paddingBottom: 34,
    backgroundColor: '#F8FAFC', borderTopWidth: 1, borderTopColor: '#E2E8F0',
  },
  btnPri: {
    flex: 2, height: 50, backgroundColor: '#2563EB',
    borderRadius: 12, alignItems: 'center', justifyContent: 'center',
  },
  btnPriText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  btnSec: {
    flex: 1, height: 50, backgroundColor: '#F1F5F9',
    borderRadius: 12, alignItems: 'center', justifyContent: 'center',
  },
  btnSecText: { color: '#475569', fontSize: 14, fontWeight: '600' },
});

const s2 = StyleSheet.create({
  sectionTitle: {
    fontSize: 11, fontWeight: '700', color: '#94A3B8',
    textTransform: 'uppercase', letterSpacing: 1,
    marginTop: 20, marginBottom: 8,
  },
  card: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 10,
    shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 }, elevation: 2,
  },
  label: { fontSize: 11, fontWeight: '700', color: '#CBD5E1', textTransform: 'uppercase', marginBottom: 10 },
  factRow: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#F1F5F9',
  },
  catBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  catText: { fontSize: 10, fontWeight: '700' },
  factField: { flex: 1, fontSize: 13, color: '#475569' },
  factValue: { fontSize: 13, fontWeight: '600', color: '#0F172A', maxWidth: 100 },
  confBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  confText: { fontSize: 10, fontWeight: '700' },
  changedRow: { paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#F1F5F9' },
  changedField: { fontSize: 12, fontWeight: '600', color: '#94A3B8', marginBottom: 3 },
  changedValues: { flexDirection: 'row', alignItems: 'center' },
  changedOld: { fontSize: 13, color: '#EF4444', textDecorationLine: 'line-through' },
  arrow: { fontSize: 13, color: '#94A3B8' },
  changedNew: { fontSize: 13, color: '#10B981', fontWeight: '600' },
  changedReason: { fontSize: 12, color: '#94A3B8', marginTop: 3, fontStyle: 'italic' },
  memRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 6 },
  memIcon: { fontSize: 15 },
  memLabel: { fontSize: 13, color: '#64748B', width: 60 },
  memValue: { flex: 1, fontSize: 13, color: '#0F172A', fontWeight: '500' },
});
