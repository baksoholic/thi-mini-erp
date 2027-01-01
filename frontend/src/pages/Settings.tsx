import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { KeyRound, Mail, PlugZap, Plus, Save, Trash2 } from "lucide-react";
import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { useMe } from "@/lib/auth";
import type { DailySummary, Employee, SendResult, SettingsOut, TestConn, UserAdmin } from "@/lib/types";
import { errMsg, ROLE_OPTIONS, rp, tglJam } from "@/lib/format";
import { Field, Loading, PageHeader, Panel, SimpleSelect } from "@/components/kit";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

function HrmsForm({ s }: { s: SettingsOut }) {
  const [f, setF] = useState({ hrms_mode: s.hrms_mode, hrms_base_url: s.hrms_base_url, hrms_token: "", mock_fail: s.mock_fail, diskon_member_persen: String(s.diskon_member_persen), poin_per_rupiah: String(s.poin_per_rupiah), nilai_poin: String(s.nilai_poin) });
  const save = useMutation({
    mutationFn: () => apiPut<SettingsOut>("/settings", { ...f, hrms_token: f.hrms_token || null, diskon_member_persen: Number(f.diskon_member_persen), poin_per_rupiah: Number(f.poin_per_rupiah), nilai_poin: Number(f.nilai_poin) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["settings"] }); queryClient.invalidateQueries({ queryKey: ["today"] }); setF((x) => ({ ...x, hrms_token: "" })); toast.success("Pengaturan disimpan"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const test = useMutation({
    mutationFn: () => apiPost<TestConn>("/settings/test"),
    onSuccess: (r) => (r.ok ? toast.success(r.message) : toast.error(r.message)),
  });
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <Panel title="Koneksi API HRMS (REST + Bearer Token)" testid="hrms-settings">
        <div className="mb-4 grid grid-cols-2 gap-2">
          {(["MOCK", "LIVE"] as const).map((m) => (
            <button key={m} onClick={() => setF({ ...f, hrms_mode: m })} data-testid={`hrms-mode-${m}`}
              className={cn("rounded-xl border p-3 text-left transition-[background-color,border-color] duration-200", f.hrms_mode === m ? "border-emerald-brand bg-emerald-subtle" : "border-slate-200 bg-white")}>
              <div className="text-sm font-semibold">{m === "MOCK" ? "Mode Simulasi" : "Produksi (Live)"}</div>
              <div className="text-xs text-slate-500">{m === "MOCK" ? "HRMS disimulasikan — aman untuk uji coba" : "Kirim ke HRMS sungguhan"}</div>
            </button>
          ))}
        </div>
        <div className="grid gap-3">
          <Field label="HRMS_BASE_URL"><Input value={f.hrms_base_url} onChange={(e) => setF({ ...f, hrms_base_url: e.target.value })} data-testid="hrms-url-input" /></Field>
          <Field label={`HRMS_API_TOKEN ${s.token_set ? `(tersimpan ${s.token_hint})` : "(belum diisi)"}`}>
            <Input type="password" value={f.hrms_token} onChange={(e) => setF({ ...f, hrms_token: e.target.value })} placeholder="Isi untuk mengganti token" data-testid="hrms-token-input" />
          </Field>
          {f.hrms_mode === "MOCK" && (
            <label className="flex items-center gap-2 text-sm"><Checkbox checked={f.mock_fail} onCheckedChange={(c: boolean) => setF({ ...f, mock_fail: !!c })} data-testid="mock-fail-checkbox" /> Simulasikan HRMS gagal (untuk uji Retry Sync)</label>
          )}
          <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
            Endpoint: <span className="num">GET {f.hrms_base_url}/api/employees</span> & <span className="num">POST {f.hrms_base_url}/api/payroll-deductions</span>
            <div className="mt-1">Sinkron pegawai terakhir: {s.last_employee_sync ? tglJam(s.last_employee_sync) : "-"}</div>
          </div>
        </div>
        <div className="mt-4 flex gap-2">
          <Button onClick={() => save.mutate()} disabled={save.isPending} data-testid="settings-save-button"><Save className="size-4" /> Simpan</Button>
          <Button variant="outline" onClick={() => test.mutate()} disabled={test.isPending} data-testid="settings-test-button"><PlugZap className="size-4" /> Tes Koneksi</Button>
        </div>
      </Panel>
      <Panel title="Member, Diskon & Sistem Poin Pegawai" testid="member-settings">
        <div className="grid gap-3">
          <Field label="Diskon member pegawai (%)"><Input type="number" value={f.diskon_member_persen} onChange={(e) => setF({ ...f, diskon_member_persen: e.target.value })} data-testid="diskon-input" /></Field>
          <Field label="Belanja per 1 poin (Rp)"><Input type="number" value={f.poin_per_rupiah} onChange={(e) => setF({ ...f, poin_per_rupiah: e.target.value })} data-testid="poin-rupiah-input" /></Field>
          <Field label="Nilai tukar 1 poin (Rp)"><Input type="number" value={f.nilai_poin} onChange={(e) => setF({ ...f, nilai_poin: e.target.value })} data-testid="nilai-poin-input" /></Field>
          <div className="rounded-lg bg-gold-light p-3 text-xs text-amber-900">Pegawai mendapat 1 poin setiap belanja Rp {Number(f.poin_per_rupiah).toLocaleString("id-ID")} di THI Mart; poin dapat ditukar sebagai potongan di kasir.</div>
        </div>
        <Button className="mt-4" onClick={() => save.mutate()} disabled={save.isPending} data-testid="settings-save-member-button"><Save className="size-4" /> Simpan</Button>
      </Panel>
    </div>
  );
}

function DailySummaryPanel({ s }: { s: SettingsOut }) {
  const [email, setEmail] = useState(s.summary_email);
  const { data: sum } = useQuery({ queryKey: ["daily-summary"], queryFn: () => apiGet<DailySummary>("/summary/daily") });
  const save = useMutation({
    mutationFn: () => apiPut<SettingsOut>("/settings", { summary_email: email }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["settings"] }); toast.success("Email penerima disimpan"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const send = useMutation({
    mutationFn: () => apiPost<SendResult>("/summary/daily/send"),
    onSuccess: (r) => toast.success(`Ringkasan ${r.tanggal} terkirim ke ${r.to}`),
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Panel title="Ringkasan Harian ke Kabid Usaha (email otomatis 17.00 WIB)" className="mt-5" testid="daily-summary-panel">
      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        <div className="grid content-start gap-3">
          <Field label="Email penerima"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} data-testid="summary-email-input" /></Field>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => save.mutate()} disabled={save.isPending || email === s.summary_email} data-testid="summary-email-save"><Save className="size-4" /> Simpan</Button>
            <Button onClick={() => send.mutate()} disabled={send.isPending} data-testid="summary-send-now"><Mail className="size-4" /> {send.isPending ? "Mengirim…" : "Kirim Sekarang"}</Button>
          </div>
          <p className="text-xs text-slate-500">Dikirim otomatis setiap hari pukul 17.00 WIB: penjualan THI Mart, pendapatan per unit, stok menipis, dan potong gaji HRMS yang gagal/pending.</p>
        </div>
        {sum && (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4" data-testid="summary-preview">
            <div className="rounded-xl bg-emerald-subtle p-3"><div className="text-[11px] font-semibold uppercase text-emerald-brand">Penjualan Hari Ini</div><div className="num font-bold" data-testid="summary-sales">{rp(sum.total_penjualan)}</div><div className="text-[11px] text-slate-500">{sum.transaksi} transaksi</div></div>
            <div className="rounded-xl bg-gold-light p-3"><div className="text-[11px] font-semibold uppercase text-amber-900">Pendapatan 3 Unit</div><div className="num font-bold">{rp(sum.total_pendapatan)}</div></div>
            <div className="rounded-xl bg-amber-50 p-3"><div className="text-[11px] font-semibold uppercase text-amber-800">Stok Menipis</div><div className="num font-bold" data-testid="summary-low">{sum.stok_menipis.length} produk</div></div>
            <div className="rounded-xl bg-red-50 p-3"><div className="text-[11px] font-semibold uppercase text-red-700">Sync Gagal/Pending</div><div className="num font-bold" data-testid="summary-failed">{sum.sync_bermasalah.length} log</div></div>
          </div>
        )}
      </div>
    </Panel>
  );
}

function Users() {
  const { data: me } = useMe();
  const { data: users = [] } = useQuery({ queryKey: ["users"], queryFn: () => apiGet<UserAdmin[]>("/users") });
  const { data: employees = [] } = useQuery({ queryKey: ["employees"], queryFn: () => apiGet<Employee[]>("/employees") });
  const emptyForm = { name: "", email: "", password: "", role: "kasir", nip: "NONE" };
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [resetUser, setResetUser] = useState<UserAdmin | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserAdmin | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const patch = useMutation({
    mutationFn: ({ u, role, nip }: { u: UserAdmin; role: string; nip: string | null }) => apiPatch<UserAdmin>(`/users/${u.user_id}`, { role, nip }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["users"] }); toast.success("Role diperbarui"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const create = useMutation({
    mutationFn: () => apiPost<UserAdmin>("/users", {
      name: form.name.trim(),
      email: form.email.trim(),
      password: form.password,
      role: form.role,
      nip: form.nip === "NONE" ? null : form.nip,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      setAddOpen(false);
      setForm(emptyForm);
      toast.success("Pengguna baru ditambahkan");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const resetPwd = useMutation({
    mutationFn: () => apiPatch(`/users/${resetUser?.user_id}/password`, { password: newPassword }),
    onSuccess: () => {
      setResetUser(null);
      setNewPassword("");
      toast.success("Kata sandi pengguna diperbarui");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const del = useMutation({
    mutationFn: (id: string) => apiDelete(`/users/${id}`),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["users"] }); setDeleteTarget(null); toast.success("Pengguna dihapus"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const nipOptions: [string, string][] = [
    ["NONE", "— tidak ditautkan —"],
    ...employees.map((e) => [e.nip, `${e.nama} (${e.nip})`] as [string, string]),
  ];
  return (
    <Panel
      title="Pengguna & Role Akses (RBAC)"
      className="mt-5"
      testid="users-panel"
      action={
        <Button size="sm" onClick={() => setAddOpen(true)} data-testid="user-add-button">
          <Plus className="size-4" /> Tambah Pengguna
        </Button>
      }
    >
      <Table>
        <TableHeader><TableRow><TableHead>Pengguna</TableHead><TableHead className="w-[240px]">Role</TableHead><TableHead className="w-[260px]">Tautan Pegawai (NIP)</TableHead><TableHead className="w-[90px]" /></TableRow></TableHeader>
        <TableBody>
          {users.map((u) => (
            <TableRow key={u.user_id} data-testid={`user-row-${u.email}`}>
              <TableCell><div className="font-medium">{u.name || "-"}</div><div className="text-xs text-slate-500">{u.email}</div></TableCell>
              <TableCell>
                {u.user_id === me?.user_id ? <span className="text-sm">{ROLE_OPTIONS[u.role]}</span> :
                  <SimpleSelect testid={`user-role-${u.user_id}`} className="h-8" value={u.role} onChange={(role) => patch.mutate({ u, role, nip: u.nip })} options={Object.entries(ROLE_OPTIONS)} />}
              </TableCell>
              <TableCell>
                {u.user_id !== me?.user_id && (
                  <SimpleSelect testid={`user-nip-${u.user_id}`} className="h-8" value={u.nip ?? "NONE"} onChange={(v) => patch.mutate({ u, role: u.role, nip: v === "NONE" ? null : v })} options={nipOptions} />
                )}
              </TableCell>
              <TableCell className="whitespace-nowrap text-right">
                {u.user_id !== me?.user_id && (
                  <>
                    <Button size="icon-xs" variant="ghost" title="Reset kata sandi" aria-label={`Reset kata sandi ${u.email}`} onClick={() => { setResetUser(u); setNewPassword(""); }} data-testid={`user-reset-${u.user_id}`}><KeyRound /></Button>
                    <Button size="icon-xs" variant="ghost" className="text-red-600 hover:text-red-700" title="Hapus pengguna" aria-label={`Hapus pengguna ${u.email}`} onClick={() => setDeleteTarget(u)} data-testid={`user-delete-${u.user_id}`}><Trash2 /></Button>
                  </>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="mt-3 text-xs text-slate-500">Akun admin/staf dibuat oleh Super Admin di sini. Pegawai juga dapat mendaftar sendiri melalui blanja.thi.web.id; email yang cocok dengan data HRMS otomatis berstatus Pegawai (Member).</p>

      <Dialog open={addOpen} onOpenChange={(o) => { setAddOpen(o); if (!o) setForm(emptyForm); }}>
        <DialogContent data-testid="user-add-dialog">
          <DialogHeader><DialogTitle>Tambah Pengguna Baru</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <Field label="Nama Lengkap"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Nama lengkap" data-testid="user-new-name" /></Field>
            <Field label="Email"><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="nama@thi.sch.id" data-testid="user-new-email" /></Field>
            <Field label="Kata Sandi (min. 6 karakter)"><Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••" data-testid="user-new-password" /></Field>
            <Field label="Role"><SimpleSelect testid="user-new-role" value={form.role} onChange={(v) => setForm({ ...form, role: v })} options={Object.entries(ROLE_OPTIONS)} /></Field>
            <Field label="Tautan Pegawai (opsional)"><SimpleSelect testid="user-new-nip" value={form.nip} onChange={(v) => setForm({ ...form, nip: v })} options={nipOptions} /></Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>Batal</Button>
            <Button onClick={() => create.mutate()} disabled={!form.name.trim() || !form.email.trim() || form.password.length < 6 || create.isPending} data-testid="user-new-save">
              {create.isPending ? "Menyimpan…" : "Simpan Pengguna"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!resetUser} onOpenChange={(o) => { if (!o) { setResetUser(null); setNewPassword(""); } }}>
        <DialogContent data-testid="user-reset-dialog">
          <DialogHeader><DialogTitle>Reset Kata Sandi</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <div className="text-sm text-slate-600">Akun: <span className="font-medium text-slate-900">{resetUser?.email}</span></div>
            <Field label="Kata Sandi Baru (min. 6 karakter)">
              <Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="••••••" data-testid="user-reset-password-input" />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResetUser(null)}>Batal</Button>
            <Button onClick={() => resetPwd.mutate()} disabled={newPassword.length < 6 || resetPwd.isPending} data-testid="user-reset-save">
              {resetPwd.isPending ? "Menyimpan…" : "Simpan Sandi"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Hapus Pengguna?"
        description={`Akun "${deleteTarget?.email ?? ""}" beserta seluruh sesi loginnya akan dihapus.`}
        pending={del.isPending}
        onConfirm={() => deleteTarget && del.mutate(deleteTarget.user_id)}
      />
    </Panel>
  );
}

function GoogleOAuthPanel({ s }: { s: SettingsOut }) {
  const [clientId, setClientId] = useState(s.google_client_id || "");
  const [clientSecret, setClientSecret] = useState("");
  const [redirectUri, setRedirectUri] = useState(s.google_redirect_uri || "");
  const save = useMutation({
    mutationFn: () =>
      apiPut<SettingsOut>("/settings", {
        google_client_id: clientId.trim(),
        google_client_secret: clientSecret.trim() || null,
        google_redirect_uri: redirectUri.trim(),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings"] });
      queryClient.invalidateQueries({ queryKey: ["google-auth-status"] });
      setClientSecret("");
      toast.success("Pengaturan Google OAuth disimpan");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Panel
      title="Integrasi Login Google (OAuth 2.0)"
      className="mt-5"
      testid="google-oauth-panel"
      action={
        <span
          className={cn(
            "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
            s.google_enabled ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600",
          )}
        >
          {s.google_enabled ? "Aktif" : "Belum Dikonfigurasi"}
        </span>
      }
    >
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="grid gap-3">
          <Field label="GOOGLE_CLIENT_ID">
            <Input
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              placeholder="123456789-xxxx.apps.googleusercontent.com"
              data-testid="google-client-id-input"
            />
          </Field>
          <Field label={`GOOGLE_CLIENT_SECRET ${s.google_secret_set ? `(tersimpan ${s.google_secret_hint})` : "(belum diisi)"}`}>
            <Input
              type="password"
              value={clientSecret}
              onChange={(e) => setClientSecret(e.target.value)}
              placeholder="Isi untuk menyimpan / mengganti secret"
              data-testid="google-client-secret-input"
            />
          </Field>
          <Field label="GOOGLE_REDIRECT_URI (opsional — kosongkan agar otomatis)">
            <Input
              value={redirectUri}
              onChange={(e) => setRedirectUri(e.target.value)}
              placeholder="Kosongkan agar otomatis mengikuti domain"
              data-testid="google-redirect-uri-input"
            />
          </Field>
          <div>
            <Button onClick={() => save.mutate()} disabled={save.isPending} data-testid="google-oauth-save">
              <Save className="size-4" /> Simpan OAuth Google
            </Button>
          </div>
        </div>
        <div className="space-y-3 rounded-xl bg-slate-50 p-4 text-xs text-slate-600">
          <div className="font-semibold text-slate-800">Authorized Redirect URIs di Google Cloud Console</div>
          <p>Tambahkan kedua URL berikut pada OAuth 2.0 Client ID Anda (boleh memakai Client ID yang sama dengan HRMS):</p>
          <div className="space-y-1.5 font-mono text-[11px] text-emerald-900">
            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">https://blanja.thi.web.id/api/auth/google/callback</div>
            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">https://adminblanja.thi.web.id/api/auth/google/callback</div>
          </div>
          <p className="text-slate-500">
            Setelah disimpan & aktif, tombol <b>Sign in with Google</b> akan langsung muncul di halaman login kedua domain. Email Gmail yang cocok dengan data pegawai HRMS otomatis masuk sebagai Member.
          </p>
        </div>
      </div>
    </Panel>
  );
}

export default function SettingsPage() {
  const { data: s, isLoading } = useQuery({ queryKey: ["settings"], queryFn: () => apiGet<SettingsOut>("/settings") });
  return (
    <div>
      <PageHeader eyebrow="Super Admin" title="Pengaturan Sistem" subtitle="Konfigurasi integrasi HRMS, Google OAuth, aturan member & poin, serta role akses pengguna." />
      {isLoading || !s ? <Loading /> : <HrmsForm key={s.hrms_mode + s.token_hint + s.mock_fail} s={s} />}
      {s && <GoogleOAuthPanel key={s.google_client_id + s.google_secret_hint + s.google_redirect_uri} s={s} />}
      {s && <DailySummaryPanel key={s.summary_email} s={s} />}
      <Users />
    </div>
  );
}
