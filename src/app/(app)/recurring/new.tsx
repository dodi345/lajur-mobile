import { router } from "expo-router";
import { RecurringForm } from "@/components/recurring-form";
import { Page } from "@/components/screen";
import { ErrorState, Loading } from "@/components/ui";
import { useCategories, useWallets } from "@/lib/queries";

// Tambah pemasukan otomatis (US-47) = app/(app)/recurring/new/page.tsx web.
// Bawaan: kategori "Gaji" kalau ada, dompet pertama, tanggal 1.
export default function NewRecurringScreen() {
  const wallets = useWallets();
  const categories = useCategories("income");
  const error = wallets.error ?? categories.error;
  const retry = () => {
    void wallets.refetch();
    void categories.refetch();
  };

  return (
    <Page title="Tambah pemasukan otomatis" back={() => router.back()}>
      {error ? (
        <ErrorState message={error.message} onRetry={retry} />
      ) : !wallets.data || !categories.data ? (
        <Loading />
      ) : (
        <RecurringForm
          initial={{
            amount: "",
            walletId: wallets.data[0]?.id ?? null,
            categoryId: (categories.data.find((category) => category.name.toLowerCase() === "gaji") ?? categories.data[0])?.id ?? null,
            dayOfMonth: 1,
            note: "",
          }}
          wallets={wallets.data}
          categories={categories.data}
        />
      )}
    </Page>
  );
}
