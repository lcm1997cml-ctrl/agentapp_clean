import { useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { RecordingStatus } from '../../hooks/useRecording';

interface Props {
  status: RecordingStatus;
  durationMs: number;
  onStart: () => void;
  onStop: () => void;
}

export function RecordButton({ status, durationMs, onStart, onStop }: Props) {
  const isRecording = status === 'recording';
  const isProcessing = ['stopping', 'uploading', 'processing'].includes(status);
  const isDisabled = isProcessing || status === 'done';

  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!isRecording) { pulse.setValue(1); return; }
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.4, duration: 750, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1,   duration: 750, useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [isRecording]);

  const handlePress = () => {
    if (isRecording) onStop();
    else if (status === 'idle' || status === 'error') onStart();
  };

  return (
    <View style={styles.wrap}>
      {/* Pulse ring */}
      {isRecording && (
        <Animated.View style={[styles.ring, { transform: [{ scale: pulse }] }]} />
      )}

      {/* Button */}
      <TouchableOpacity
        style={[styles.btn, isRecording && styles.btnRec, isDisabled && styles.btnOff]}
        onPress={handlePress}
        disabled={isDisabled}
        activeOpacity={0.85}
      >
        <Ionicons
          name={isRecording ? 'stop' : isProcessing ? 'hourglass' : 'mic'}
          size={40}
          color="#fff"
        />
      </TouchableOpacity>

      {/* Label */}
      <Text style={styles.label}>
        {isRecording
          ? formatMs(durationMs)
          : isProcessing
          ? statusLabel(status)
          : status === 'error'
          ? '重試'
          : '按下開始錄音'}
      </Text>
    </View>
  );
}

function statusLabel(s: RecordingStatus): string {
  if (s === 'stopping')   return '處理中...';
  if (s === 'uploading')  return '上傳中...';
  if (s === 'processing') return 'AI正在分析...';
  return '';
}

function formatMs(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center' },
  ring: {
    position: 'absolute',
    width: 116, height: 116, borderRadius: 58,
    backgroundColor: 'rgba(239,68,68,0.22)',
  },
  btn: {
    width: 100, height: 100, borderRadius: 50,
    backgroundColor: '#2563EB',
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#2563EB', shadowOpacity: 0.45,
    shadowRadius: 18, shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  btnRec: { backgroundColor: '#EF4444', shadowColor: '#EF4444' },
  btnOff: { opacity: 0.45, shadowOpacity: 0 },
  label: {
    marginTop: 18, fontSize: 14,
    color: '#64748B', fontWeight: '500', minHeight: 20,
  },
});
