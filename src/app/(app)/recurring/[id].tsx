import { router, useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Icon } from "@/components/icon";
import { RecurringActions, RecurringForm } from "@/components/recurring-form";
import { Page } from "@/components/screen";
import { AppText, ErrorState, Loading } from "@/components/ui";
import type { RecurringIncome } from "@/lib/api";
import { shortDate } from "@/lib/date";
import { groupThousands } from "@/lib/money";
import { useCategories, useRecurringIncome, useWallets } from "@/lib/queries";
import { RADIUS, useTheme } from "@/lib/theme";

// Ubah pemasukan otomatis (US-47, BR-53) = app/(app)/recurring/[id]/page.tsx web: status, form, jeda/hapus.
// Dompet/kategori yang sudah diarsipkan tidak ada di pilihan: user diminta memilih yang lain (BR-52).
export default function RecurringDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const rule = useRecurringIncome(Number(id));
  const wallets = useWallets();
  const categories = useCategories("income");
  const error = rule.error ?? wallets.error ?? categories.error;
  const retry = () => {
    void rule.refetch();
    void wallets.refetch();
    void categories.refetch();
  };

  return (
    <Page title="Ubah pemasukan otomatis" back={() => router.back()} refreshing={rule.isRefetching} onRefresh={() => void rule.refetch()}>
      {error ? (
        <ErrorState message={error.message} onRetry={retry} />
      ) : !rule.data || !wallets.data || !categories.data ? (
        <Loading />
      ) : (
        <>
          <Status rule={rule.data} />
          <RecurringForm
            recurringId={rule.data.id}
            initial={{
              amount: groupThousands(rule.data.amount),
              walletId: wallets.data.some((wallet) => wallet.id === rule.data.walletId) ? rule.data.walletId : null,
              categoryId: categories.data.some((category) => category.id === rule.data.categoryId) ? rule.data.categoryId : null,
              dayOfMonth: rule.data.dayOfMonth,
              note: rule.data.note ?? "",
            }}
            wallets={wallets.data}
            categories={categories.data}
          />
          <RecurringActions recurringId={rule.data.id} paused={rule.data.paused} />
        </>
      )}
    </Page>
  );
}

function Status({ rule }: { rule: RecurringIncome }) {
  const theme = useTheme();
  return (
    <View accessibilityLabel="Status" style={[styles.status, { backgroundColor: theme.muted }]}>
      {rule.problem ? (
        <View style={styles.problem}>
          <View style={styles.problemIcon}>
            <Icon name="AlertTriangle" size={20} color={theme.warning} />
          </View>
          <AppText size={14} weight={500} lineHeight={20} tone="warning" style={styles.flex}>
            {rule.problem}
          </AppText>
        </View>
      ) : (
        <AppText size={14} weight={500} lineHeight={20}>
          {rule.nextDate ? `Berikutnya dicatat ${shortDate(rule.nextDate)}` : "Dijeda"}
        </AppText>
      )}
      <AppText size={14} lineHeight={20} tone="mutedForeground">
        {rule.lastRecordedOn ? `Terakhir dicatat ${shortDate(rule.lastRecordedOn)}` : "Belum pernah dicatat"}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  status: { gap: 4, borderRadius: RADIUS.xl, paddingHorizontal: 16, paddingVertical: 12 },
  problem: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  problemIcon: { marginTop: 2 },
});
