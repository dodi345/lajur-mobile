import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { categoryIcon } from "@/components/finance";
import { Icon } from "@/components/icon";
import { Page } from "@/components/screen";
import { AppText, Button, EmptyState, ErrorState, IconChip, Loading } from "@/components/ui";
import type { RecurringIncome } from "@/lib/api";
import { shortDate } from "@/lib/date";
import { formatSigned } from "@/lib/money";
import { useRecurringIncomes } from "@/lib/queries";
import { RADIUS, useTheme } from "@/lib/theme";

// Pemasukan otomatis (US-47) = app/(app)/recurring/page.tsx web: daftar aturan (mis. gaji tiap tanggal 5),
// jadwal + tanggal berikutnya, atau peringatan kalau dompet/kategorinya diarsipkan (BR-52).
export default function RecurringScreen() {
  const query = useRecurringIncomes();
  const add = () => router.push("/recurring/new");

  return (
    <Page
      title="Pemasukan otomatis"
      back={() => router.back()}
      gap={20}
      action={<Button label="Tambah" icon="Plus" variant="outline" onPress={add} />}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
    >
      {query.isPending ? (
        <Loading label="Memuat pemasukan otomatis…" />
      ) : query.isError ? (
        <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
      ) : query.data.length === 0 ? (
        <EmptyState
          title="Belum ada pemasukan otomatis"
          message="Pemasukan rutin seperti gaji bisa dicatat sendiri setiap bulan, tanpa perlu diketik ulang."
          link="Tambah pemasukan otomatis"
          onLink={add}
        />
      ) : (
        <View>
          {query.data.map((rule) => (
            <RecurringRow key={rule.id} rule={rule} />
          ))}
        </View>
      )}
    </Page>
  );
}

function RecurringRow({ rule }: { rule: RecurringIncome }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => router.push(`/recurring/${rule.id}`)}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: theme.muted }]}
    >
      <IconChip name={categoryIcon(rule.categoryIcon)} />
      <View style={styles.flex}>
        <AppText weight={500} numberOfLines={1}>
          {rule.note || rule.categoryName}
        </AppText>
        <AppText size={13} tone="mutedForeground" numberOfLines={1}>
          Tiap tanggal {rule.dayOfMonth} · ke {rule.walletName}
        </AppText>
        {rule.problem ? (
          <View style={styles.problem}>
            <View style={styles.problemIcon}>
              <Icon name="AlertTriangle" size={16} color={theme.warning} />
            </View>
            <AppText size={13} weight={500} tone="warning" style={styles.flex}>
              {rule.problem}
            </AppText>
          </View>
        ) : (
          <AppText size={13} tone="mutedForeground" numberOfLines={1}>
            {rule.nextDate ? `Berikutnya ${shortDate(rule.nextDate)}` : "Dijeda"}
          </AppText>
        )}
      </View>
      <AppText weight={600} tone="income" numeric>
        {formatSigned(rule.amount, "in")}
      </AppText>
      <Icon name="ChevronRight" size={20} color={theme.mutedForeground} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, borderRadius: RADIUS.xl, paddingHorizontal: 8, paddingVertical: 8 },
  problem: { flexDirection: "row", alignItems: "flex-start", gap: 4 },
  problemIcon: { marginTop: 2 },
});
