import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { AdminMetrics, loadAdminMetrics } from '../services/auth';

interface AdminDashboardProps {
  onlineProfiles: number;
  onlineError: string;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  onlineProfiles,
  onlineError,
}) => {
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const loadMetrics = useCallback(() => {
    void loadAdminMetrics()
      .then((loadedMetrics) => {
        setMetrics(loadedMetrics);
        setLastUpdated(new Date());
        setError('');
      })
      .catch((loadError: unknown) => {
        const message =
          loadError instanceof Error ? loadError.message : 'Could not load KasiVibe metrics.';
        setError(message);
        console.error('Could not load KasiVibe admin metrics.', loadError);
      })
      .finally(() => setIsLoading(false));
  }, []);

  const refreshMetrics = useCallback(() => {
    setIsLoading(true);
    setError('');
    void loadMetrics();
  }, [loadMetrics]);

  useEffect(() => {
    void loadMetrics();
  }, [loadMetrics]);

  const metricCards = [
    { label: 'Total profiles', value: metrics?.totalProfiles, icon: 'users' as const },
    { label: 'Online now', value: onlineProfiles, icon: 'activity' as const },
    { label: 'Posts shared', value: metrics?.totalPosts, icon: 'file-text' as const },
    { label: 'New profiles · 7 days', value: metrics?.newProfilesLast7Days, icon: 'user-plus' as const },
  ];

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={isLoading}
          onRefresh={() => void refreshMetrics()}
          tintColor={Colors.cyanPrimary}
          colors={[Colors.cyanPrimary]}
        />
      }
    >
      <View style={styles.header}>
        <View style={styles.heading}>
          <Text style={styles.eyebrow}>KASIVIBE OVERVIEW</Text>
          <Text style={styles.title}>Admin dashboard</Text>
          <Text style={styles.subtitle}>A live snapshot of community activity.</Text>
        </View>
        <TouchableOpacity
          style={styles.refreshButton}
          onPress={() => void refreshMetrics()}
          disabled={isLoading}
          accessibilityRole="button"
          accessibilityLabel="Refresh dashboard metrics"
        >
          {isLoading ? (
            <ActivityIndicator size="small" color={Colors.cyanPrimary} />
          ) : (
            <Feather name="refresh-cw" size={17} color={Colors.cyanPrimary} />
          )}
          <Text style={styles.refreshText}>Refresh</Text>
        </TouchableOpacity>
      </View>

      {error ? (
        <View style={styles.errorBanner}>
          <Feather name="alert-circle" size={17} color={Colors.accentRed} />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity onPress={() => void refreshMetrics()} accessibilityRole="button">
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {onlineError ? (
        <View style={styles.errorBanner}>
          <Feather name="alert-circle" size={17} color={Colors.accentRed} />
          <Text style={styles.errorText}>{onlineError}</Text>
        </View>
      ) : null}

      <View style={styles.grid}>
        {metricCards.map((card) => (
          <View key={card.label} style={styles.metricCard}>
            <View style={styles.metricLabelRow}>
              <Feather name={card.icon} size={16} color={Colors.cyanPrimary} />
              <Text style={styles.metricLabel}>{card.label}</Text>
            </View>
            <Text style={styles.metricValue}>
              {card.value === undefined ? (isLoading ? '—' : '0') : card.value.toLocaleString()}
            </Text>
            {card.label === 'Online now' ? (
              <Text style={styles.metricHint}>Signed-in members currently connected</Text>
            ) : card.label === 'New profiles · 7 days' ? (
              <Text style={styles.metricHint}>Joined in the last seven days</Text>
            ) : null}
          </View>
        ))}
      </View>

      <View style={styles.footer}>
        <Feather name="info" size={15} color={Colors.textMuted} />
        <Text style={styles.footerText}>
          Online counts update live and include signed-in app sessions only.
          {lastUpdated ? ` Counts refreshed ${lastUpdated.toLocaleTimeString()}.` : ''}
        </Text>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: {
    padding: 20,
    paddingBottom: 40,
    gap: 18,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
  },
  heading: {
    flex: 1,
    gap: 5,
  },
  eyebrow: {
    color: Colors.cyanPrimary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  title: {
    color: Colors.textPrimary,
    fontSize: 23,
    fontWeight: '800',
  },
  subtitle: {
    color: Colors.textSecondary,
    fontSize: 13,
  },
  refreshButton: {
    alignItems: 'center',
    borderColor: Colors.cardBorder,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    minHeight: 40,
    paddingHorizontal: 12,
  },
  refreshText: {
    color: Colors.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  errorBanner: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 71, 87, 0.08)',
    borderColor: 'rgba(255, 71, 87, 0.35)',
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 9,
    padding: 12,
  },
  errorText: {
    color: Colors.textPrimary,
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
  },
  retryText: {
    color: Colors.cyanPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  metricCard: {
    backgroundColor: Colors.cardBackground,
    borderColor: Colors.cardBorder,
    borderRadius: 14,
    borderWidth: 1,
    flexBasis: 180,
    flexGrow: 1,
    gap: 13,
    minHeight: 122,
    padding: 16,
  },
  metricLabelRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  metricLabel: {
    color: Colors.textSecondary,
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '700',
  },
  metricValue: {
    color: Colors.textPrimary,
    fontSize: 29,
    fontWeight: '800',
  },
  metricHint: {
    color: Colors.textMuted,
    fontSize: 10,
  },
  footer: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 2,
  },
  footerText: {
    color: Colors.textMuted,
    flex: 1,
    fontSize: 11,
    lineHeight: 17,
  },
});
