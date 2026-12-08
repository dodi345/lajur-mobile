import { fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";
import type { ReactNode } from "react";
import type { Category, Profile, RecurringIncome, Wallet } from "@/lib/api";
import { formatSigned } from "@/lib/money";

// Pemasukan otomatis (US-47, BR-49..53) = halaman /recurring web: daftar, tambah, ubah, jeda, hapus.
// Server (mock fetch) memegang aturan dan validasi; app mengirim isian dan menampilkan hasil/pesannya.

jest.mock("@/lib/auth", () => ({
  AuthProvider: ({ children }: { children: ReactNode }) => children,
  useAuth: () => ({
    status: "signedIn",
    user: { id: "u1", name: "Budi", email: "budi@contoh.id", timezone: "Asia/Jakarta", emailVerified: true },
    signIn: jest.fn(),
    signUp: jest.fn(),
    signOut: jest.fn(),
    signOutEverywhere: jest.fn(),
    signInDemo: jest.fn(),
    replaceToken: jest.fn(),
    forgetSession: jest.fn(),
  }),
  authErrorMessage: () => "error",
}));

const TODAY = "2026-12-08";
const bca: Wallet = { id: 1, name: "BCA", type: "bank", brand: null, counterparty: null, balance: 1_250_000, archivedAt: null };
const cash: Wallet = { id: 2, name: "Tunai", type: "cash", brand: null, counterparty: null, balance: 50_000, archivedAt: null };
// "Gaji" sengaja bukan yang pertama: form baru memilih Gaji, bukan sekadar kategori pertama.
const income: Category[] = [
  { id: 3, name: "Bonus", kind: "income", icon: "Gift", usageCount: 5 },
  { id: 4, name: "Gaji", kind: "income", icon: "Briefcase", usageCount: 2 },
];
const salary: RecurringIncome = {
  id: 40, amount: 4_100_000, walletId: 1, walletName: "BCA", walletType: "bank", walletBrand: null,
  categoryId: 4, categoryName: "Gaji", categoryIcon: "Briefcase", dayOfMonth: 5, note: null, paused: false,
  lastRecordedOn: "2026-11-05", problem: null, nextDate: "2027-01-05",
};
const profile: Profile = {
  id: "u1", name: "Budi", email: "budi@contoh.id", timezone: "Asia/Jakarta", emailVerified: true, avatarColor: null, joinedOn: "2026-11-25",
};

type Write = { method: string; path: string; body: unknown };
let rules: RecurringIncome[];
let writes: Write[];
let writeReply: { status: number; body: unknown };
let consoleError: jest.SpyInstance;

function read(url: URL): unknown {
  if (url.pathname === "/api/v1/recurring") return { today: TODAY, recurring: rules };
  if (url.pathname === "/api/v1/wallets") return { wallets: url.searchParams.get("archived") ? [] : [bca, cash] };
  if (url.pathname === "/api/v1/categories") return { categories: url.searchParams.get("kind") === "income" ? income : [] };
  if (url.pathname === "/api/v1/profile") {
    return {
      profile, demo: false, counts: { wallets: 2, openDebts: 0, trash: 0, sessions: 1 },
      telegram: { ready: false, linkedOn: null, active: false }, data: { transactions: 0, wallets: 2, goals: 0 },
    };
  }
  const id = /^\/api\/v1\/recurring\/(\d+)$/.exec(url.pathname)?.[1];
  const rule = rules.find((item) => String(item.id) === id);
  if (rule) return { today: TODAY, recurring: rule };
  throw new Error(`Rute API tidak terduga: ${url.pathname}`);
}

beforeEach(() => {
  rules = [salary];
  writes = [];
  writeReply = { status: 200, body: { message: "OK" } };
  globalThis.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    let status = 200;
    let body: unknown;
    if (method === "GET") body = read(url);
    else {
      writes.push({ method, path: url.pathname, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      ({ status, body } = writeReply);
    }
    return { ok: status < 400, status, headers: new Headers(), json: async () => body } as Response;
  });
  consoleError = jest.spyOn(console, "error");
});

afterEach(() => {
  expect(consoleError).not.toHaveBeenCalled();
  consoleError.mockRestore();
});

const open = (url: string) => renderRouter({ appDir: "src/app", overrides: {} }, { initialUrl: url });

describe("daftar pemasukan otomatis", () => {
  it("dibuka dari Akun → Data → Pemasukan otomatis", async () => {
    const router = await open("/profile");
    await fireEvent.press(await screen.findByText("Pemasukan otomatis"));
    await waitFor(() => expect(router.getPathname()).toBe("/recurring"));
    expect(await screen.findByText("Tiap tanggal 5 · ke BCA")).toBeOnTheScreen();
  });

  it("menampilkan nominal, jadwal, dan tanggal berikutnya", async () => {
    await open("/recurring");
    expect(await screen.findByText("Gaji")).toBeOnTheScreen();
    expect(screen.getByText(formatSigned(4_100_000, "in"))).toBeOnTheScreen();
    expect(screen.getByText("Tiap tanggal 5 · ke BCA")).toBeOnTheScreen();
    expect(screen.getByText("Berikutnya 5 Jan 2027")).toBeOnTheScreen();
  });

  it("catatan dipakai sebagai judul; dijeda dan bermasalah ditandai (BR-52, BR-53)", async () => {
    const problem = "Dompet BCA diarsipkan. Pemasukan ini tidak dicatat sampai dompetnya diganti atau dipulihkan.";
    rules = [
      { ...salary, id: 41, note: "Gaji kantor", paused: true, nextDate: null },
      { ...salary, id: 42, note: "Sewa kos", problem },
    ];
    await open("/recurring");
    expect(await screen.findByText("Gaji kantor")).toBeOnTheScreen();
    expect(screen.getByText("Dijeda")).toBeOnTheScreen();
    expect(screen.getByText(problem)).toBeOnTheScreen();
  });

  it("kosong: ajakan menambah", async () => {
    rules = [];
    const router = await open("/recurring");
    expect(await screen.findByText("Belum ada pemasukan otomatis")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Tambah pemasukan otomatis"));
    await waitFor(() => expect(router.getPathname()).toBe("/recurring/new"));
  });
});

describe("tambah pemasukan otomatis", () => {
  it("bawaan kategori Gaji + dompet pertama; simpan mengirim isian lalu kembali ke daftar dengan toast", async () => {
    writeReply = { status: 201, body: { id: 43, message: "Pemasukan otomatis disimpan." } };
    const router = await open("/recurring/new");
    await fireEvent.changeText(await screen.findByLabelText("Nominal"), "4100000");
    await fireEvent.press(screen.getByLabelText("Tanggal tiap bulan"));
    await fireEvent.press(await screen.findByText("Tanggal 5"));
    await fireEvent.press(screen.getByText("Simpan"));

    await waitFor(() => expect(router.getPathname()).toBe("/recurring"));
    expect(writes).toEqual([
      { method: "POST", path: "/api/v1/recurring", body: { amount: 4_100_000, walletId: 1, categoryId: 4, dayOfMonth: 5, note: "" } },
    ]);
    expect(await screen.findByText("Pemasukan otomatis disimpan.")).toBeOnTheScreen();
  });

  it("pesan per field dari server tampil di bawah isiannya", async () => {
    writeReply = { status: 422, body: { error: { message: "Periksa isian yang ditandai.", fieldErrors: { amount: "Nominal wajib diisi." } } } };
    const router = await open("/recurring/new");
    await fireEvent.press(await screen.findByText("Simpan"));
    expect(await screen.findByText("Nominal wajib diisi.")).toBeOnTheScreen();
    expect(router.getPathname()).toBe("/recurring/new");
  });

  it("belum ada dompet aktif: ajakan tambah dompet, bukan form", async () => {
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      const body = url.pathname === "/api/v1/wallets" ? { wallets: [] } : read(url);
      return { ok: true, status: 200, headers: new Headers(), json: async () => body } as Response;
    });
    await open("/recurring/new");
    expect(await screen.findByText("Tambah dompet dulu")).toBeOnTheScreen();
    expect(screen.queryByText("Simpan")).toBeNull();
  });
});

describe("ubah pemasukan otomatis", () => {
  it("status + isian lama; simpan perubahan mengirim PATCH", async () => {
    writeReply = { status: 200, body: { message: "Perubahan disimpan." } };
    const router = await open("/recurring/40");
    expect(await screen.findByText("Berikutnya dicatat 5 Jan 2027")).toBeOnTheScreen();
    expect(screen.getByText("Terakhir dicatat 5 Nov 2026")).toBeOnTheScreen();
    expect(screen.getByDisplayValue("4.100.000")).toBeOnTheScreen();
    expect(screen.getByText("Tanggal 5")).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText("Catatan (opsional)"), "Gaji kantor");
    await fireEvent.press(screen.getByText("Simpan perubahan"));
    await waitFor(() => expect(router.getPathname()).toBe("/recurring"));
    expect(writes).toEqual([
      { method: "PATCH", path: "/api/v1/recurring/40", body: { amount: 4_100_000, walletId: 1, categoryId: 4, dayOfMonth: 5, note: "Gaji kantor" } },
    ]);
    expect(await screen.findByText("Perubahan disimpan.")).toBeOnTheScreen();
  });

  it("dompet yang diarsipkan tidak terpilih: user harus memilih dompet lain (BR-52)", async () => {
    const problem = "Dompet Lama diarsipkan. Pemasukan ini tidak dicatat sampai dompetnya diganti atau dipulihkan.";
    rules = [{ ...salary, walletId: 9, walletName: "Lama", problem }];
    await open("/recurring/40");
    expect(await screen.findByText(problem)).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Simpan perubahan"));
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]?.body).toMatchObject({ walletId: null });
  });

  it("Jeda mengirim /pause dan tetap di halaman dengan toast", async () => {
    writeReply = { status: 200, body: { message: "Pemasukan otomatis dijeda." } };
    const router = await open("/recurring/40");
    expect(await screen.findByText("Selama dijeda tidak ada yang dicatat.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Jeda"));
    expect(await screen.findByText("Pemasukan otomatis dijeda.")).toBeOnTheScreen();
    expect(writes).toEqual([{ method: "POST", path: "/api/v1/recurring/40/pause", body: undefined }]);
    expect(router.getPathname()).toBe("/recurring/40");
  });

  it("aturan dijeda: Aktifkan lagi mengirim /resume", async () => {
    rules = [{ ...salary, paused: true, nextDate: null }];
    writeReply = { status: 200, body: { message: "Pemasukan otomatis aktif lagi." } };
    await open("/recurring/40");
    expect(await screen.findByText("Dijeda")).toBeOnTheScreen();
    expect(screen.getByText("Diaktifkan lagi mulai hari ini. Bulan selama dijeda tidak dicatat.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Aktifkan lagi"));
    expect(await screen.findByText("Pemasukan otomatis aktif lagi.")).toBeOnTheScreen();
    expect(writes).toEqual([{ method: "POST", path: "/api/v1/recurring/40/resume", body: undefined }]);
  });

  it("Hapus mengirim DELETE lalu kembali ke daftar dengan toast", async () => {
    writeReply = { status: 200, body: { message: "Pemasukan otomatis dihapus." } };
    const router = await open("/recurring/40");
    await fireEvent.press(await screen.findByText("Hapus pemasukan otomatis"));
    await waitFor(() => expect(router.getPathname()).toBe("/recurring"));
    expect(writes).toEqual([{ method: "DELETE", path: "/api/v1/recurring/40", body: undefined }]);
    expect(await screen.findByText("Pemasukan otomatis dihapus.")).toBeOnTheScreen();
  });

  it("gagal memuat: pesan + Coba lagi", async () => {
    globalThis.fetch = jest.fn(async () => ({
      ok: false, status: 404, headers: new Headers(), json: async () => ({ error: { message: "Pemasukan otomatis tidak ditemukan." } }),
    }) as Response);
    await open("/recurring/99");
    expect(await screen.findByText("Pemasukan otomatis tidak ditemukan.")).toBeOnTheScreen();
    expect(screen.getByText("Coba lagi")).toBeOnTheScreen();
  });
});
