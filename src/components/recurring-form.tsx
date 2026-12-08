import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Icon } from "@/components/icon";
import { OptionPicker } from "@/components/picker";
import { useToast } from "@/components/toast";
import { CategoryGrid, Legend, NoWallets, WalletPicker } from "@/components/transaction-form";
import { AppText, Button, FormField, FormMessage, Input, MoneyInput } from "@/components/ui";
import { ApiError, type Category, type Wallet } from "@/lib/api";
import { formatAmountInput, parseAmountInput } from "@/lib/money";
import { useDeleteRecurringIncome, useSaveRecurringIncome, useSetRecurringPaused } from "@/lib/queries";
import { font, RADIUS, TALL, useTheme } from "@/lib/theme";

// Form pemasukan otomatis (US-47) = components/recurring/recurring-form.tsx + recurring-actions.tsx web.
// Validasi akhir di server; pesan per field dari server tampil di bawah isiannya.

const DAYS = Array.from({ length: 31 }, (_, index) => ({ value: index + 1, label: `Tanggal ${index + 1}` }));

export type RecurringInitial = {
  amount: string;
  walletId: number | null;
  categoryId: number | null;
  dayOfMonth: number;
  note: string;
};

/** Buat (tanpa recurringId) atau ubah aturan. Berhasil → toast, kembali ke daftar (web: redirect /recurring). */
export function RecurringForm({
  recurringId,
  initial,
  wallets,
  categories,
}: {
  recurringId?: number;
  initial: RecurringInitial;
  wallets: Wallet[];
  categories: Category[];
}) {
  const theme = useTheme();
  const toast = useToast();
  const save = useSaveRecurringIncome(recurringId);
  const [amount, setAmount] = useState(initial.amount);
  const [walletId, setWalletId] = useState(initial.walletId);
  const [categoryId, setCategoryId] = useState(initial.categoryId);
  const [dayOfMonth, setDayOfMonth] = useState(initial.dayOfMonth);
  const [note, setNote] = useState(initial.note);
  const [picking, setPicking] = useState(false);
  const isEdit = recurringId !== undefined;
  const fieldErrors = (save.error instanceof ApiError ? save.error.fieldErrors : undefined) ?? {};

  if (wallets.length === 0) return <NoWallets />;

  const submit = () =>
    save.mutate(
      { amount: parseAmountInput(amount), walletId, categoryId, dayOfMonth, note: note.trim() },
      {
        onSuccess: (result) => {
          toast({ message: result.message, type: "success" });
          router.dismissTo("/recurring");
        },
      },
    );

  return (
    <View style={styles.form}>
      {save.error && Object.keys(fieldErrors).length === 0 ? <FormMessage message={save.error.message} /> : null}

      <FormField label="Nominal" error={fieldErrors.amount}>
        <MoneyInput
          value={amount}
          onChangeText={(text) => setAmount(formatAmountInput(text))}
          invalid={Boolean(fieldErrors.amount)}
          autoFocus={!isEdit}
          accessibilityLabel="Nominal"
        />
      </FormField>

      <View>
        <Legend>Kategori</Legend>
        <CategoryGrid categories={categories} selected={categoryId} onSelect={setCategoryId} />
        {fieldErrors.categoryId ? (
          <AppText size={13} tone="destructive" style={styles.errorBelow}>
            {fieldErrors.categoryId}
          </AppText>
        ) : null}
      </View>

      <View>
        <Legend>Masuk ke dompet</Legend>
        <WalletPicker wallets={wallets} selected={walletId} onSelect={setWalletId} />
        {fieldErrors.walletId ? (
          <AppText size={13} tone="destructive" style={styles.errorBelow}>
            {fieldErrors.walletId}
          </AppText>
        ) : null}
      </View>

      <FormField
        label="Tanggal tiap bulan"
        hint="Tanggal 29–31 di bulan yang lebih pendek dicatat di hari terakhir bulan itu."
        error={fieldErrors.dayOfMonth}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tanggal tiap bulan"
          onPress={() => setPicking(true)}
          style={[
            styles.select,
            { backgroundColor: theme.background, borderColor: fieldErrors.dayOfMonth ? theme.destructive : theme.border },
          ]}
        >
          <AppText style={[font(16, 400, 22), styles.flex]} numeric>
            Tanggal {dayOfMonth}
          </AppText>
          <Icon name="ChevronDown" size={20} color={theme.mutedForeground} />
        </Pressable>
        <OptionPicker
          visible={picking}
          title="Tanggal tiap bulan"
          options={DAYS}
          value={dayOfMonth}
          onSelect={setDayOfMonth}
          onClose={() => setPicking(false)}
        />
      </FormField>

      <FormField label="Catatan (opsional)" hint="Ikut tertulis di setiap transaksinya." error={fieldErrors.note}>
        <Input
          value={note}
          onChangeText={setNote}
          maxLength={255}
          placeholder="mis. Gaji kantor"
          invalid={Boolean(fieldErrors.note)}
          accessibilityLabel="Catatan (opsional)"
        />
      </FormField>

      <AppText size={13} tone="mutedForeground">
        {isEdit
          ? "Perubahan berlaku mulai hari ini. Transaksi yang sudah tercatat tidak berubah."
          : "Dicatat otomatis sebagai pemasukan setiap bulan, mulai tanggal berikutnya yang belum lewat."}
      </AppText>

      <Button
        label={save.isPending ? "Menyimpan…" : isEdit ? "Simpan perubahan" : "Simpan"}
        big
        onPress={submit}
        disabled={save.isPending}
        style={styles.submit}
      />
    </View>
  );
}

/** BR-53: Jeda / Aktifkan lagi (tetap di halaman) dan Hapus (kembali ke daftar), masing-masing dengan keterangan. */
export function RecurringActions({ recurringId, paused }: { recurringId: number; paused: boolean }) {
  const toast = useToast();
  const pause = useSetRecurringPaused(recurringId);
  const remove = useDeleteRecurringIncome(recurringId);
  return (
    <View style={styles.actions}>
      <View style={styles.action}>
        {pause.error ? <FormMessage message={pause.error.message} /> : null}
        <Button
          label={pause.isPending ? "Menyimpan…" : paused ? "Aktifkan lagi" : "Jeda"}
          icon={paused ? "Play" : "Pause"}
          variant="outline"
          disabled={pause.isPending}
          onPress={() => pause.mutate(!paused, { onSuccess: (result) => toast({ message: result.message, type: "success" }) })}
        />
        <AppText size={13} tone="mutedForeground">
          {paused ? "Diaktifkan lagi mulai hari ini. Bulan selama dijeda tidak dicatat." : "Selama dijeda tidak ada yang dicatat."}
        </AppText>
      </View>

      <View style={styles.action}>
        {remove.error ? <FormMessage message={remove.error.message} /> : null}
        <Button
          label={remove.isPending ? "Menghapus…" : "Hapus pemasukan otomatis"}
          icon="Trash"
          variant="destructive"
          disabled={remove.isPending}
          onPress={() =>
            remove.mutate(undefined, {
              onSuccess: (result) => {
                toast({ message: result.message, type: "success" });
                router.dismissTo("/recurring");
              },
            })
          }
        />
        <AppText size={13} tone="mutedForeground">
          Transaksi yang sudah tercatat tetap ada.
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  form: { gap: 20 },
  errorBelow: { marginTop: 6 },
  select: { height: TALL, borderWidth: 1, borderRadius: RADIUS.xl, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 8 },
  submit: { marginTop: 4 },
  actions: { gap: 12 },
  action: { gap: 8 },
});
