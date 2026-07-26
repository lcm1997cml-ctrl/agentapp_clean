import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ImageAnalysisStatus } from '../../hooks/useImageAnalysis';

interface Props {
  status: ImageAnalysisStatus;
  onPress: () => void;
}

export function ImageUploadButton({ status, onPress }: Props) {
  const isProcessing = status === 'processing' || status === 'picking';
  const isDone = status === 'done';

  return (
    <TouchableOpacity
      style={[
        styles.btn,
        isProcessing && styles.btnProcessing,
        isDone && styles.btnDone,
      ]}
      onPress={onPress}
      disabled={isProcessing || isDone}
      activeOpacity={0.75}
    >
      {isProcessing ? (
        <ActivityIndicator size="small" color="#2563EB" />
      ) : (
        <Ionicons
          name={isDone ? 'checkmark-circle' : 'image-outline'}
          size={22}
          color={isDone ? '#10B981' : '#2563EB'}
        />
      )}
      <View style={styles.textWrap}>
        <Text style={[styles.label, isDone && styles.labelDone]}>
          {isProcessing
            ? 'AI正在分析截圖...'
            : isDone
            ? '截圖已分析'
            : '上傳 WhatsApp 截圖'}
        </Text>
        {!isProcessing && !isDone && (
          <Text style={styles.sublabel}>AI自動讀取對話內容</Text>
        )}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#EFF6FF',
    borderRadius: 14,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
  },
  btnProcessing: {
    opacity: 0.7,
    borderColor: '#93C5FD',
  },
  btnDone: {
    backgroundColor: '#ECFDF5',
    borderColor: '#6EE7B7',
  },
  textWrap: {
    flex: 1,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2563EB',
  },
  labelDone: {
    color: '#059669',
  },
  sublabel: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
});
