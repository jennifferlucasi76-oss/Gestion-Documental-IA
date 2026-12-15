"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Info,
  KeyRound,
  Loader2,
  Pencil,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  ASSIGNABLE_USER_ROLES,
  EXCEL_ROLE_LABELS,
  SHOW_COORDINADOR_ROLE,
  type UserRole,
} from "@/lib/roles";
import { evaluateAdminEditPassword } from "@/lib/password-policy";

export interface DirectoryUser {
  id: string;
  identification: string;
  full_name: string;
  institutional_email: string | null;
  role: UserRole;
  department: string;
  must_change_password: boolean;
  created_at: string;
}

interface PreviewExcelRow {
  rowNumber: number;
  fullName: string;
  identification: string;
  institutionalEmail: string;
  role: UserRole | null;
  rawRole: string;
  status: "valid_new" | "existing" | "invalid";
  message: string;
}

interface BulkPreviewResponse {
  mode: "preview";
  fileName: string;
  totalRows: number;
  newCount: number;
  existingCount: number;
  invalidCount: number;
  canImport: boolean;
  rows: PreviewExcelRow[];
}

interface BulkRowResult {
  rowNumber: number;
  fullName: string;
  identification: string;
  institutionalEmail: string;
  role: UserRole | null;
  status: "created" | "skipped" | "error";
  message: string;
}

interface BulkImportResponse {
  mode: "import";
  totalProcessed: number;
  createdCount: number;
  skippedCount: number;
  errorCount: number;
  results: BulkRowResult[];
}

const ROLE_BADGE_STYLES: Record<UserRole, string> = {
  rector: "bg-ue-crimson text-white",
  secretaria: "bg-ue-gold-soft text-[#7A5900] border border-ue-gold-dark/25",
  coordinador: "bg-ue-crimson-soft text-ue-crimson border border-ue-crimson/20",
  docente: "bg-[#F3F4F6] text-foreground border border-ue-border",
};

const ROLE_SHORT_LABELS: Record<UserRole, string> = {
  rector: "Rector / Directivo",
  secretaria: "Personal Administrativo",
  coordinador: "Coordinador de Área",
  docente: "Docente",
};

export function UserRegistrationManager({
  initialUsers,
  currentUserId,
}: {
  initialUsers: DirectoryUser[];
  currentUserId: string;
}) {
  const [activeTab, setActiveTab] = useState<"individual" | "masivo">(
    "individual"
  );
  const [users, setUsers] = useState<DirectoryUser[]>(initialUsers);

  // Estado formulario individual
  const [fullName, setFullName] = useState("");
  const [identification, setIdentification] = useState("");
  const [institutionalEmail, setInstitutionalEmail] = useState("");
  const [role, setRole] = useState<UserRole>("docente");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // Estado carga masiva Excel
  const [templateRowsInput, setTemplateRowsInput] = useState<string>("20");
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [validatingBulk, setValidatingBulk] = useState(false);
  const [bulkPreview, setBulkPreview] = useState<BulkPreviewResponse | null>(
    null
  );
  const [uploadingBulk, setUploadingBulk] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkResult, setBulkResult] = useState<BulkImportResponse | null>(null);

  // Estado tabla directorio + selección múltiple (checklist)
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | UserRole>("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deletingBulk, setDeletingBulk] = useState(false);
  const [directoryMessage, setDirectoryMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Estado modal emergente de modificación de usuario
  const [editingUser, setEditingUser] = useState<DirectoryUser | null>(null);
  const [editFullName, setEditFullName] = useState("");
  const [editIdentification, setEditIdentification] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editRole, setEditRole] = useState<UserRole>("docente");
  const [editPassword, setEditPassword] = useState("");
  const [editConfirmPassword, setEditConfirmPassword] = useState("");
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [showEditConfirm, setShowEditConfirm] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const parsedTemplateRows = Number.parseInt(templateRowsInput, 10);
  const safeTemplateRows = Number.isFinite(parsedTemplateRows)
    ? Math.min(500, Math.max(1, parsedTemplateRows))
    : 20;

  async function refreshUsers() {
    const res = await fetch("/api/admin/users", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { users: DirectoryUser[] };
      setUsers(data.users);
    }
  }

  async function handleCreateUser(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const cleanId = identification.trim();
    if (!/^\d{10}$/.test(cleanId)) {
      setFormError(
        `La cédula ecuatoriana debe tener exactamente 10 dígitos numéricos (ingresaste ${cleanId.length}).`
      );
      return;
    }

    setCreating(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          identification: cleanId,
          institutionalEmail,
          role,
        }),
      });

      const payload = (await res.json()) as {
        user?: DirectoryUser;
        error?: string;
      };

      if (!res.ok) {
        setFormError(payload.error || "No se pudo registrar el usuario.");
        return;
      }

      setFormSuccess(
        `Usuario ${payload.user?.full_name} registrado correctamente. Su clave inicial es su cédula (${payload.user?.identification}) y deberá cambiarla en su primer ingreso.`
      );
      setFullName("");
      setIdentification("");
      setInstitutionalEmail("");
      await refreshUsers();
    } catch {
      setFormError("Error de conexión al intentar registrar el usuario.");
    } finally {
      setCreating(false);
    }
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    setBulkError(null);
    setBulkResult(null);
    setBulkPreview(null);

    const selected = e.target.files?.[0] ?? null;
    e.target.value = "";

    if (!selected) {
      setExcelFile(null);
      return;
    }

    if (!selected.name.toLowerCase().endsWith(".xlsx")) {
      setBulkError("Formato no válido. Selecciona un archivo Excel (.xlsx).");
      setExcelFile(null);
      return;
    }

    setExcelFile(selected);
    setValidatingBulk(true);

    try {
      const formData = new FormData();
      formData.append("file", selected);
      formData.append("dryRun", "true");

      const res = await fetch("/api/admin/users/bulk", {
        method: "POST",
        body: formData,
      });

      const payload = (await res.json()) as BulkPreviewResponse & {
        error?: string;
      };

      if (!res.ok) {
        setBulkError(
          payload.error ||
            "No se pudo validar el archivo Excel. Revisa el documento antes de subirlo."
        );
        return;
      }

      setBulkPreview(payload);
    } catch {
      setBulkError("Error de conexión al analizar el archivo Excel.");
    } finally {
      setValidatingBulk(false);
    }
  }

  async function handleBulkUpload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBulkError(null);
    setBulkResult(null);

    if (!excelFile || !bulkPreview || !bulkPreview.canImport) {
      setBulkError(
        "Revisa y corrige el documento Excel antes de importar los usuarios."
      );
      return;
    }

    setUploadingBulk(true);
    try {
      const formData = new FormData();
      formData.append("file", excelFile);

      const res = await fetch("/api/admin/users/bulk", {
        method: "POST",
        body: formData,
      });

      const payload = (await res.json()) as BulkImportResponse & {
        error?: string;
      };

      if (!res.ok) {
        setBulkError(payload.error || "No se pudo procesar el archivo Excel.");
        return;
      }

      setBulkResult(payload);
      setBulkPreview(null);
      setExcelFile(null);
      await refreshUsers();
    } catch {
      setBulkError("Error de conexión al cargar el archivo Excel.");
    } finally {
      setUploadingBulk(false);
    }
  }

  async function handleDeleteUser(user: DirectoryUser) {
    if (
      !window.confirm(
        `¿Seguro que deseas eliminar la cuenta de ${user.full_name} (C.I. ${user.identification})?`
      )
    ) {
      return;
    }

    setDirectoryMessage(null);
    setDeletingId(user.id);
    try {
      const res = await fetch(
        `/api/admin/users?id=${encodeURIComponent(user.id)}`,
        {
          method: "DELETE",
        }
      );
      if (res.ok) {
        setUsers((prev) => prev.filter((item) => item.id !== user.id));
        setSelectedIds((prev) => prev.filter((id) => id !== user.id));
        setDirectoryMessage({
          type: "success",
          text: `Usuario ${user.full_name} eliminado correctamente.`,
        });
      }
    } finally {
      setDeletingId(null);
    }
  }

  async function handleBulkDeleteSelected() {
    if (selectedIds.length === 0) return;

    if (
      !window.confirm(
        `¿Seguro que deseas eliminar permanentemente ${selectedIds.length} ${
          selectedIds.length === 1 ? "usuario seleccionado" : "usuarios seleccionados"
        }?`
      )
    ) {
      return;
    }

    setDirectoryMessage(null);
    setDeletingBulk(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds }),
      });

      const payload = (await res.json()) as {
        deletedIds?: string[];
        deletedCount?: number;
        error?: string;
      };

      if (!res.ok) {
        setDirectoryMessage({
          type: "error",
          text: payload.error || "No se pudieron eliminar los usuarios seleccionados.",
        });
        return;
      }

      const removed = new Set(payload.deletedIds ?? []);
      setUsers((prev) => prev.filter((u) => !removed.has(u.id)));
      setSelectedIds([]);
      setDirectoryMessage({
        type: "success",
        text: `Se eliminaron ${payload.deletedCount ?? removed.size} ${
          (payload.deletedCount ?? removed.size) === 1
            ? "usuario"
            : "usuarios"
        } correctamente.`,
      });
    } catch {
      setDirectoryMessage({
        type: "error",
        text: "Error de conexión al eliminar los usuarios seleccionados.",
      });
    } finally {
      setDeletingBulk(false);
    }
  }

  function openEditModal(user: DirectoryUser) {
    setEditError(null);
    setEditingUser(user);
    setEditFullName(user.full_name);
    setEditIdentification(user.identification);
    setEditEmail(user.institutional_email ?? "");
    setEditRole(user.role);
    setEditPassword("");
    setEditConfirmPassword("");
    setShowEditPassword(false);
    setShowEditConfirm(false);
  }

  function closeEditModal() {
    if (savingEdit) return;
    setEditingUser(null);
    setEditError(null);
  }

  async function handleSaveEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingUser) return;
    setEditError(null);

    const cleanId = editIdentification.trim();
    if (!/^\d{10}$/.test(cleanId)) {
      setEditError(
        `La cédula ecuatoriana debe tener exactamente 10 dígitos numéricos (ingresaste ${cleanId.length}).`
      );
      return;
    }

    if (editPassword.length > 0) {
      const evalRes = evaluateAdminEditPassword(editPassword);
      if (!evalRes.isValid) {
        setEditError(
          "La nueva contraseña debe ser segura: mínimo 12 caracteres entre mayúsculas, minúsculas, números y símbolos."
        );
        return;
      }
      if (editPassword !== editConfirmPassword) {
        setEditError("Las contraseñas ingresadas no coinciden.");
        return;
      }
    }

    setSavingEdit(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingUser.id,
          fullName: editFullName,
          identification: cleanId,
          institutionalEmail: editEmail,
          role: editRole,
          password: editPassword || undefined,
          confirmPassword: editConfirmPassword || undefined,
        }),
      });

      const payload = (await res.json()) as {
        user?: DirectoryUser;
        passwordUpdated?: boolean;
        error?: string;
      };

      if (!res.ok || !payload.user) {
        setEditError(payload.error || "No se pudo actualizar el usuario.");
        return;
      }

      setUsers((prev) =>
        prev.map((item) => (item.id === payload.user!.id ? payload.user! : item))
      );
      setDirectoryMessage({
        type: "success",
        text: payload.passwordUpdated
          ? `Datos y contraseña de ${payload.user.full_name} actualizados correctamente.`
          : `Datos de ${payload.user.full_name} actualizados correctamente.`,
      });
      setEditingUser(null);
    } catch {
      setEditError("Error de conexión al guardar los cambios.");
    } finally {
      setSavingEdit(false);
    }
  }

  const filteredUsers = users.filter((u) => {
    if (roleFilter !== "all" && u.role !== roleFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      u.full_name.toLowerCase().includes(q) ||
      u.identification.toLowerCase().includes(q) ||
      (u.institutional_email ?? "").toLowerCase().includes(q)
    );
  });

  const selectableFilteredIds = filteredUsers
    .filter((u) => u.id !== currentUserId)
    .map((u) => u.id);

  const allVisibleSelected =
    selectableFilteredIds.length > 0 &&
    selectableFilteredIds.every((id) => selectedIds.includes(id));

  function toggleSelectAllVisible() {
    if (allVisibleSelected) {
      const visibleSet = new Set(selectableFilteredIds);
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds((prev) =>
        Array.from(new Set([...prev, ...selectableFilteredIds]))
      );
    }
  }

  function toggleSelectOne(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  // Evaluación en tiempo real de la contraseña en el modal emergente (mín. 12 caracteres)
  const editPwdEval = evaluateAdminEditPassword(editPassword);
  const editPwdBar = {
    empty: {
      width: "0%",
      barClass: "bg-transparent",
      textClass: "text-ue-gray",
    },
    weak: {
      width: "33%",
      barClass: "bg-red-600",
      textClass: "text-red-600",
    },
    medium: {
      width: "66%",
      barClass: "bg-amber-400",
      textClass: "text-amber-600",
    },
    strong: {
      width: "100%",
      barClass: "bg-emerald-600",
      textClass: "text-emerald-700",
    },
  }[editPwdEval.level];

  const editPwdMatches =
    editPassword.length === 0 ||
    (editConfirmPassword.length > 0 && editPassword === editConfirmPassword);

  const canSaveEdit =
    !savingEdit &&
    (editPassword.length === 0 || (editPwdEval.isValid && editPwdMatches));

  return (
    <div className="space-y-6">
      {/* Selector de los 2 medios de registro */}
      <section className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 border-b border-ue-border pb-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-bold text-foreground">
              Alta de Usuarios Institucionales
            </h2>
            <p className="mt-0.5 text-sm text-foreground/65">
              Registra colaboradores de forma individual o mediante carga masiva
              con el formato oficial de Excel.
            </p>
          </div>

          <div className="inline-grid grid-cols-2 rounded-xl border border-ue-border bg-ue-crimson-soft/60 p-1">
            <button
              type="button"
              onClick={() => setActiveTab("individual")}
              className={`flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                activeTab === "individual"
                  ? "bg-ue-crimson text-white shadow-sm"
                  : "text-foreground/75 hover:text-ue-crimson"
              }`}
            >
              <UserPlus className="h-4 w-4" />
              Registro Individual
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("masivo")}
              className={`flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                activeTab === "masivo"
                  ? "bg-ue-crimson text-white shadow-sm"
                  : "text-foreground/75 hover:text-ue-crimson"
              }`}
            >
              <FileSpreadsheet className="h-4 w-4" />
              Carga Masiva (Excel)
            </button>
          </div>
        </div>

        {/* Nota de política de contraseña inicial */}
        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-ue-gold-dark/25 bg-ue-gold-soft/75 px-4 py-3 text-xs text-[#594300]">
          <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-ue-gold-dark" />
          <p className="leading-relaxed">
            <strong>Política de primer acceso:</strong> al crear cualquier usuario
            (individual o por Excel), su contraseña inicial será automáticamente
            su <strong>número de cédula</strong>. Al iniciar sesión por primera
            vez, el sistema le pedirá obligatoriamente definir una contraseña
            segura.
          </p>
        </div>

        {/* MEDIO 1: REGISTRO INDIVIDUAL */}
        {activeTab === "individual" && (
          <div className="mt-5">
            {formError && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2.5 rounded-xl border border-ue-crimson/25 bg-ue-crimson-soft px-4 py-3 text-sm text-ue-crimson-dark"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-ue-crimson" />
                <span>{formError}</span>
              </div>
            )}

            {formSuccess && (
              <div
                role="status"
                className="mb-4 flex items-start gap-2.5 rounded-xl border border-emerald-600/25 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{formSuccess}</span>
              </div>
            )}

            <form
              onSubmit={handleCreateUser}
              className="grid gap-4 sm:grid-cols-2"
            >
              <div>
                <label
                  htmlFor="reg-fullname"
                  className="mb-1.5 block text-xs font-semibold text-foreground/80"
                >
                  Nombres completos *
                </label>
                <input
                  id="reg-fullname"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ej. María Fernanda Torres López"
                  className="w-full rounded-xl border border-ue-border bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition focus:border-ue-crimson focus:bg-white focus:ring-2 focus:ring-ue-crimson/15"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-id"
                  className="mb-1.5 block text-xs font-semibold text-foreground/80"
                >
                  Cédula (10 dígitos) *
                </label>
                <input
                  id="reg-id"
                  type="text"
                  inputMode="numeric"
                  maxLength={10}
                  required
                  value={identification}
                  onChange={(e) =>
                    setIdentification(e.target.value.replace(/\D/g, "").slice(0, 10))
                  }
                  placeholder="Ej. 0912345678"
                  className="w-full rounded-xl border border-ue-border bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition focus:border-ue-crimson focus:bg-white focus:ring-2 focus:ring-ue-crimson/15"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-email"
                  className="mb-1.5 block text-xs font-semibold text-foreground/80"
                >
                  Correo institucional *
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={institutionalEmail}
                  onChange={(e) => setInstitutionalEmail(e.target.value)}
                  placeholder="Ej. mtorres@uesanjose.edu.ec"
                  className="w-full rounded-xl border border-ue-border bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition focus:border-ue-crimson focus:bg-white focus:ring-2 focus:ring-ue-crimson/15"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-role"
                  className="mb-1.5 block text-xs font-semibold text-foreground/80"
                >
                  Rol en el sistema *
                </label>
                <select
                  id="reg-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full rounded-xl border border-ue-border bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition focus:border-ue-crimson focus:bg-white focus:ring-2 focus:ring-ue-crimson/15"
                >
                  {ASSIGNABLE_USER_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {EXCEL_ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2 flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-2 rounded-xl bg-ue-crimson px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-ue-crimson-dark disabled:opacity-60"
                >
                  {creating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Registrando...
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-4 w-4 text-ue-gold" />
                      Registrar usuario
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* MEDIO 2: CARGA MASIVA POR EXCEL */}
        {activeTab === "masivo" && (
          <div className="mt-5 space-y-5">
            {validatingBulk && (
              <div className="flex items-center gap-3 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3.5 text-sm text-blue-800">
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-blue-600" />
                <span>
                  Analizando <strong>{excelFile?.name}</strong>: verificando
                  cédulas de 10 dígitos, correos válidos, roles y usuarios ya
                  existentes...
                </span>
              </div>
            )}

            {bulkError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-2xl border border-ue-crimson/30 bg-ue-crimson-soft px-4 py-3.5 text-sm text-ue-crimson-dark"
              >
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-ue-crimson" />
                <div>
                  <p className="font-bold">Revisa el documento antes de subirlo</p>
                  <p className="mt-0.5 text-xs leading-relaxed">{bulkError}</p>
                </div>
              </div>
            )}

            {bulkPreview && (
              <div
                className={`rounded-2xl border p-5 ${
                  bulkPreview.invalidCount > 0
                    ? "border-red-300 bg-red-50/70"
                    : bulkPreview.newCount === 0
                    ? "border-amber-300 bg-amber-50/70"
                    : "border-emerald-300 bg-emerald-50/60"
                }`}
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="flex items-start gap-2.5">
                    {bulkPreview.invalidCount > 0 ? (
                      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                    ) : bulkPreview.newCount === 0 ? (
                      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                    ) : (
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                    )}

                    <div>
                      <h4
                        className={`text-sm font-bold ${
                          bulkPreview.invalidCount > 0
                            ? "text-red-800"
                            : bulkPreview.newCount === 0
                            ? "text-amber-900"
                            : "text-emerald-900"
                        }`}
                      >
                        {bulkPreview.invalidCount > 0
                          ? `No se puede importar: revisa el documento antes de subirlo (${bulkPreview.invalidCount} ${
                              bulkPreview.invalidCount === 1
                                ? "error encontrado"
                                : "errores encontrados"
                            })`
                          : bulkPreview.newCount === 0
                          ? "Todos los usuarios del documento ya existen en el sistema"
                          : bulkPreview.existingCount > 0
                          ? `Documento listo: se registrarán ${bulkPreview.newCount} usuarios nuevos y se omitirán ${bulkPreview.existingCount} ya existentes sin alterarlos`
                          : `Documento validado: ${bulkPreview.newCount} ${
                              bulkPreview.newCount === 1
                                ? "usuario nuevo listo"
                                : "usuarios nuevos listos"
                            } para importar`}
                      </h4>
                      <p className="mt-0.5 text-xs text-foreground/75">
                        Archivo analizado: <strong>{bulkPreview.fileName}</strong>{" "}
                        ({bulkPreview.totalRows}{" "}
                        {bulkPreview.totalRows === 1 ? "registro" : "registros"})
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 text-xs font-semibold">
                    <span className="rounded-full border border-emerald-600/25 bg-white px-2.5 py-1 text-emerald-700">
                      Nuevos: {bulkPreview.newCount}
                    </span>
                    <span className="rounded-full border border-amber-500/30 bg-white px-2.5 py-1 text-amber-700">
                      Ya existen: {bulkPreview.existingCount}
                    </span>
                    <span className="rounded-full border border-red-500/30 bg-white px-2.5 py-1 text-red-700">
                      Errores: {bulkPreview.invalidCount}
                    </span>
                  </div>
                </div>

                <div className="mt-4 max-h-60 overflow-auto rounded-xl border border-black/5 bg-white p-3">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-ue-border text-ue-gray">
                        <th className="py-1.5 pr-3 font-semibold">Fila</th>
                        <th className="py-1.5 pr-3 font-semibold">Nombres</th>
                        <th className="py-1.5 pr-3 font-semibold">Cédula</th>
                        <th className="py-1.5 pr-3 font-semibold">Correo</th>
                        <th className="py-1.5 pr-3 font-semibold">Rol</th>
                        <th className="py-1.5 pr-3 font-semibold">Estado</th>
                        <th className="py-1.5 font-semibold">Observación</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ue-border/60">
                      {bulkPreview.rows.map((row) => (
                        <tr
                          key={`${row.rowNumber}-${row.identification}`}
                          className={
                            row.status === "invalid" ? "bg-red-50/60" : ""
                          }
                        >
                          <td className="py-1.5 pr-3 font-semibold text-foreground/70">
                            {row.rowNumber}
                          </td>
                          <td className="py-1.5 pr-3 font-medium text-foreground">
                            {row.fullName || "—"}
                          </td>
                          <td className="py-1.5 pr-3 font-mono text-foreground/80">
                            {row.identification || "—"}
                          </td>
                          <td className="py-1.5 pr-3 text-foreground/75">
                            {row.institutionalEmail || "—"}
                          </td>
                          <td className="py-1.5 pr-3 text-foreground/75">
                            {row.role
                              ? ROLE_SHORT_LABELS[row.role]
                              : row.rawRole || "—"}
                          </td>
                          <td className="py-1.5 pr-3">
                            {row.status === "valid_new" ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                                <CheckCircle2 className="h-3 w-3" />
                                Nuevo
                              </span>
                            ) : row.status === "existing" ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-700">
                                <Info className="h-3 w-3" />
                                Ya existe
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 font-semibold text-red-700">
                                <AlertCircle className="h-3 w-3" />
                                Error
                              </span>
                            )}
                          </td>
                          <td
                            className={`py-1.5 ${
                              row.status === "invalid"
                                ? "font-medium text-red-700"
                                : "text-foreground/70"
                            }`}
                          >
                            {row.message}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="flex flex-col justify-between rounded-2xl border border-ue-border bg-background p-5">
                <div>
                  <span className="inline-flex rounded-full bg-ue-gold-soft px-2.5 py-0.5 text-[11px] font-bold text-[#7A5900]">
                    Paso 1
                  </span>
                  <h3 className="mt-2 text-base font-bold text-foreground">
                    Descarga el formato oficial de Excel
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-foreground/70">
                    Plantilla institucional con el escudo de la Unidad Educativa
                    San José y las columnas de{" "}
                    <strong>
                      Nombres Completos, Cédula, Correo Institucional y Rol
                    </strong>{" "}
                    (combobox desplegable con{" "}
                    {SHOW_COORDINADOR_ROLE
                      ? "Personal Administrativo, Docente y Coordinador de Área"
                      : "Personal Administrativo y Docente"}
                    ).
                  </p>

                  <div className="mt-4 rounded-xl border border-ue-border bg-white p-3.5">
                    <label
                      htmlFor="template-rows"
                      className="block text-xs font-semibold text-foreground/85"
                    >
                      Número de usuarios en la plantilla
                    </label>
                    <input
                      id="template-rows"
                      type="number"
                      min={1}
                      max={500}
                      value={templateRowsInput}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (raw === "") {
                          setTemplateRowsInput("");
                          return;
                        }
                        const parsed = Number.parseInt(raw, 10);
                        if (!Number.isNaN(parsed)) {
                          setTemplateRowsInput(
                            String(Math.min(500, Math.max(1, parsed)))
                          );
                        }
                      }}
                      onBlur={() => {
                        if (!templateRowsInput) {
                          setTemplateRowsInput("20");
                        }
                      }}
                      placeholder="Ej. 30"
                      className="mt-2 w-32 rounded-lg border border-ue-border bg-background px-3 py-2 text-center text-sm font-bold text-ue-crimson outline-none focus:border-ue-crimson focus:bg-white focus:ring-2 focus:ring-ue-crimson/15"
                    />
                    <p className="mt-1.5 text-[11px] text-ue-gray">
                      Se generarán exactamente {safeTemplateRows}{" "}
                      {safeTemplateRows === 1
                        ? "fila numerada"
                        : "filas numeradas"}{" "}
                      con lista desplegable en la columna Rol (máx. 500).
                    </p>
                  </div>
                </div>

                <div className="mt-5">
                  <a
                    href={`/api/admin/users/template?rows=${safeTemplateRows}`}
                    download={`Formato_Registro_Usuarios_UE_San_Jose_${safeTemplateRows}.xlsx`}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-ue-crimson px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-ue-crimson-dark"
                  >
                    <Download className="h-4 w-4 text-ue-gold" />
                    Descargar plantilla ({safeTemplateRows}{" "}
                    {safeTemplateRows === 1 ? "usuario" : "usuarios"})
                  </a>
                </div>
              </div>

              <form
                onSubmit={handleBulkUpload}
                className="flex flex-col justify-between rounded-2xl border border-ue-border bg-background p-5"
              >
                <div>
                  <span className="inline-flex rounded-full bg-ue-crimson-soft px-2.5 py-0.5 text-[11px] font-bold text-ue-crimson">
                    Paso 2
                  </span>
                  <h3 className="mt-2 text-base font-bold text-foreground">
                    Sube el archivo completado
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-foreground/70">
                    Al seleccionar el archivo se validarán automáticamente las
                    cédulas (10 dígitos), correos, roles y duplicados antes de
                    permitir la importación.
                  </p>

                  <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-ue-crimson/30 bg-white px-4 py-5 text-center transition hover:border-ue-crimson hover:bg-ue-crimson-soft/30">
                    <FileSpreadsheet className="h-7 w-7 text-ue-crimson" />
                    <span className="mt-2 text-xs font-semibold text-foreground">
                      {excelFile
                        ? excelFile.name
                        : "Haz clic para seleccionar tu archivo .xlsx"}
                    </span>
                    <span className="mt-0.5 text-[11px] text-ue-gray">
                      {excelFile
                        ? `${(excelFile.size / 1024).toFixed(1)} KB • clic para cambiar archivo`
                        : "Solo archivos Excel (.xlsx) hasta 5 MB"}
                    </span>
                    <input
                      type="file"
                      accept=".xlsx"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="mt-4">
                  <button
                    type="submit"
                    disabled={
                      !excelFile ||
                      validatingBulk ||
                      uploadingBulk ||
                      !bulkPreview?.canImport
                    }
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-ue-crimson px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-ue-crimson-dark disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {uploadingBulk ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Importando usuarios...
                      </>
                    ) : bulkPreview?.canImport ? (
                      <>
                        <Upload className="h-4 w-4 text-ue-gold" />
                        Importar {bulkPreview.newCount}{" "}
                        {bulkPreview.newCount === 1
                          ? "usuario nuevo"
                          : "usuarios nuevos"}
                      </>
                    ) : (
                      <>
                        <Upload className="h-4 w-4 text-ue-gold" />
                        Importar usuarios masivamente
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>

            {bulkResult && (
              <div className="rounded-2xl border border-ue-border bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ue-border pb-3">
                  <h4 className="text-sm font-bold text-foreground">
                    Resultado final de la carga masiva
                  </h4>
                  <div className="flex flex-wrap gap-2 text-xs font-semibold">
                    <span className="rounded-full border border-ue-border bg-background px-3 py-1 text-foreground">
                      Procesados: {bulkResult.totalProcessed}
                    </span>
                    <span className="rounded-full border border-emerald-600/20 bg-emerald-50 px-3 py-1 text-emerald-700">
                      Creados: {bulkResult.createdCount}
                    </span>
                    <span className="rounded-full border border-amber-500/25 bg-amber-50 px-3 py-1 text-amber-700">
                      Omitidos (ya existían): {bulkResult.skippedCount}
                    </span>
                    {bulkResult.errorCount > 0 && (
                      <span className="rounded-full border border-ue-crimson/20 bg-ue-crimson-soft px-3 py-1 text-ue-crimson">
                        Errores: {bulkResult.errorCount}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-ue-border text-ue-gray">
                        <th className="py-2 pr-3 font-semibold">Fila</th>
                        <th className="py-2 pr-3 font-semibold">Nombres</th>
                        <th className="py-2 pr-3 font-semibold">Cédula</th>
                        <th className="py-2 pr-3 font-semibold">Rol</th>
                        <th className="py-2 pr-3 font-semibold">Estado</th>
                        <th className="py-2 font-semibold">Detalle</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ue-border/60">
                      {bulkResult.results.map((item) => (
                        <tr key={`${item.rowNumber}-${item.identification}`}>
                          <td className="py-2 pr-3 font-semibold text-foreground/70">
                            {item.rowNumber}
                          </td>
                          <td className="py-2 pr-3 font-medium text-foreground">
                            {item.fullName || "—"}
                          </td>
                          <td className="py-2 pr-3 font-mono text-foreground/80">
                            {item.identification || "—"}
                          </td>
                          <td className="py-2 pr-3">
                            {item.role ? ROLE_SHORT_LABELS[item.role] : "—"}
                          </td>
                          <td className="py-2 pr-3">
                            {item.status === "created" ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                                <CheckCircle2 className="h-3 w-3" />
                                Creado
                              </span>
                            ) : item.status === "skipped" ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-700">
                                <Info className="h-3 w-3" />
                                Omitido
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-ue-crimson-soft px-2 py-0.5 font-semibold text-ue-crimson">
                                <AlertCircle className="h-3 w-3" />
                                Error
                              </span>
                            )}
                          </td>
                          <td className="py-2 text-foreground/75">
                            {item.message}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Directorio de usuarios registrados con Checklist y Modificar */}
      <section className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ue-crimson-soft text-ue-crimson">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">
                Usuarios Registrados ({users.length})
              </h3>
              <p className="text-xs text-foreground/65">
                Selecciona uno o varios usuarios para gestión masiva o modifica
                sus datos y contraseña.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ue-gray" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar nombre o cédula..."
                className="w-56 rounded-xl border border-ue-border bg-background py-1.5 pl-8 pr-3 text-xs text-foreground outline-none focus:border-ue-crimson focus:bg-white"
              />
            </div>

            <select
              aria-label="Filtrar por rol"
              value={roleFilter}
              onChange={(e) =>
                setRoleFilter(e.target.value as "all" | UserRole)
              }
              className="rounded-xl border border-ue-border bg-background px-3 py-1.5 text-xs font-medium text-foreground outline-none focus:border-ue-crimson focus:bg-white"
            >
              <option value="all">Todos los roles</option>
              <option value="rector">Rector / Directivo</option>
              <option value="secretaria">Personal Administrativo</option>
              <option value="docente">Docente</option>
              {SHOW_COORDINADOR_ROLE && (
                <option value="coordinador">Coordinador de Área</option>
              )}
            </select>
          </div>
        </div>

        {directoryMessage && (
          <div
            role={directoryMessage.type === "error" ? "alert" : "status"}
            className={`mt-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              directoryMessage.type === "error"
                ? "border-ue-crimson/25 bg-ue-crimson-soft text-ue-crimson-dark"
                : "border-emerald-600/25 bg-emerald-50 text-emerald-800"
            }`}
          >
            {directoryMessage.type === "error" ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-ue-crimson" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            )}
            <span>{directoryMessage.text}</span>
          </div>
        )}

        {/* Barra de acción masiva cuando hay usuarios marcados en el checklist */}
        {selectedIds.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ue-crimson/25 bg-ue-crimson-soft/70 px-4 py-3">
            <p className="text-xs font-semibold text-ue-crimson-deep">
              {selectedIds.length}{" "}
              {selectedIds.length === 1
                ? "usuario seleccionado"
                : "usuarios seleccionados"}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="rounded-lg border border-ue-border bg-white px-3 py-1.5 text-xs font-semibold text-foreground/75 transition hover:text-foreground"
              >
                Limpiar selección
              </button>
              <button
                type="button"
                onClick={handleBulkDeleteSelected}
                disabled={deletingBulk}
                className="inline-flex items-center gap-1.5 rounded-lg bg-ue-crimson px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-ue-crimson-dark disabled:opacity-60"
              >
                {deletingBulk ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5 text-ue-gold" />
                )}
                Eliminar seleccionados ({selectedIds.length})
              </button>
            </div>
          </div>
        )}

        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-ue-border text-xs uppercase tracking-wider text-ue-gray">
                <th className="w-10 py-3 pr-3">
                  <input
                    type="checkbox"
                    aria-label="Seleccionar todos los usuarios"
                    checked={allVisibleSelected}
                    disabled={selectableFilteredIds.length === 0}
                    onChange={toggleSelectAllVisible}
                    className="h-4 w-4 cursor-pointer rounded border-ue-border accent-ue-crimson disabled:cursor-not-allowed disabled:opacity-40"
                  />
                </th>
                <th className="py-3 pr-4 font-semibold">Nombres</th>
                <th className="py-3 pr-4 font-semibold">Cédula</th>
                <th className="py-3 pr-4 font-semibold">Correo Institucional</th>
                <th className="py-3 pr-4 font-semibold">Rol</th>
                <th className="py-3 pr-4 font-semibold">Clave</th>
                <th className="py-3 text-right font-semibold">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ue-border/70">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-8 text-center text-sm text-ue-gray"
                  >
                    No se encontraron usuarios con ese criterio.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const isSelf = u.id === currentUserId;
                  const isChecked = selectedIds.includes(u.id);
                  return (
                    <tr
                      key={u.id}
                      className={`hover:bg-ue-crimson-soft/20 ${
                        isChecked ? "bg-ue-crimson-soft/35" : ""
                      }`}
                    >
                      <td className="py-3 pr-3">
                        <input
                          type="checkbox"
                          aria-label={`Seleccionar a ${u.full_name}`}
                          checked={isChecked}
                          disabled={isSelf}
                          onChange={() => toggleSelectOne(u.id)}
                          title={
                            isSelf
                              ? "No se puede seleccionar la sesión actual para eliminar"
                              : "Seleccionar usuario"
                          }
                          className="h-4 w-4 cursor-pointer rounded border-ue-border accent-ue-crimson disabled:cursor-not-allowed disabled:opacity-35"
                        />
                      </td>
                      <td className="py-3 pr-4 font-semibold text-foreground">
                        {u.full_name}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-foreground/80">
                        {u.identification}
                      </td>
                      <td className="py-3 pr-4 text-xs text-foreground/75">
                        {u.institutional_email || "—"}
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${ROLE_BADGE_STYLES[u.role]}`}
                        >
                          {ROLE_SHORT_LABELS[u.role]}
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        {u.must_change_password ? (
                          <span className="inline-flex rounded-full border border-amber-500/25 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                            Pendiente cambio
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full border border-blue-500/20 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                            Actualizada
                          </span>
                        )}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(u)}
                            className="inline-flex items-center gap-1 rounded-lg border border-ue-border bg-background px-2.5 py-1 text-xs font-semibold text-foreground/80 transition hover:border-ue-crimson hover:text-ue-crimson"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Modificar
                          </button>

                          {isSelf ? (
                            <span className="px-1.5 text-[11px] font-medium text-ue-gray">
                              Sesión actual
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleDeleteUser(u)}
                              disabled={deletingId === u.id}
                              title="Eliminar usuario"
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-ue-crimson transition hover:bg-ue-crimson-soft disabled:opacity-50"
                            >
                              {deletingId === u.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                              Eliminar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* ================================================================= */}
      {/* MODAL EMERGENTE: MODIFICAR DATOS Y CONTRASEÑA DEL USUARIO         */}
      {/* ================================================================= */}
      {editingUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-user-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
        >
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-ue-border bg-white shadow-2xl">
            {/* Cabecera modal */}
            <div className="flex items-center justify-between border-b border-ue-border bg-ue-crimson px-6 py-4 text-white">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ue-gold">
                  Edición de Usuario
                </p>
                <h3 id="edit-user-title" className="text-base font-bold">
                  Modificar datos institucionales
                </h3>
              </div>
              <button
                type="button"
                onClick={closeEditModal}
                aria-label="Cerrar ventana"
                className="rounded-lg p-1.5 text-white/80 transition hover:bg-white/15 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4 p-6">
              {editError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-ue-crimson/25 bg-ue-crimson-soft px-3.5 py-2.5 text-xs font-medium text-ue-crimson-dark"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-ue-crimson" />
                  <span>{editError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="edit-fullname"
                  className="mb-1 block text-xs font-semibold text-foreground/85"
                >
                  Nombres completos *
                </label>
                <input
                  id="edit-fullname"
                  type="text"
                  required
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full rounded-xl border border-ue-border bg-background px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-ue-crimson focus:bg-white focus:ring-2 focus:ring-ue-crimson/15"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-id"
                    className="mb-1 block text-xs font-semibold text-foreground/85"
                  >
                    Cédula (10 dígitos) *
                  </label>
                  <input
                    id="edit-id"
                    type="text"
                    inputMode="numeric"
                    maxLength={10}
                    required
                    value={editIdentification}
                    onChange={(e) =>
                      setEditIdentification(
                        e.target.value.replace(/\D/g, "").slice(0, 10)
                      )
                    }
                    className="w-full rounded-xl border border-ue-border bg-background px-3.5 py-2.5 text-sm font-mono text-foreground outline-none focus:border-ue-crimson focus:bg-white focus:ring-2 focus:ring-ue-crimson/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-role"
                    className="mb-1 block text-xs font-semibold text-foreground/85"
                  >
                    Rol *
                  </label>
                  <select
                    id="edit-role"
                    value={editRole}
                    disabled={editingUser.id === currentUserId}
                    onChange={(e) => setEditRole(e.target.value as UserRole)}
                    className="w-full rounded-xl border border-ue-border bg-background px-3 py-2.5 text-sm text-foreground outline-none focus:border-ue-crimson focus:bg-white disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {editingUser.role === "rector" && (
                      <option value="rector">{EXCEL_ROLE_LABELS.rector}</option>
                    )}
                    {ASSIGNABLE_USER_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {EXCEL_ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="edit-email"
                  className="mb-1 block text-xs font-semibold text-foreground/85"
                >
                  Correo institucional *
                </label>
                <input
                  id="edit-email"
                  type="email"
                  required
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full rounded-xl border border-ue-border bg-background px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-ue-crimson focus:bg-white focus:ring-2 focus:ring-ue-crimson/15"
                />
              </div>

              {/* Sección opcional de cambio de contraseña con barra de seguridad (mín. 12 caracteres) */}
              <div className="rounded-2xl border border-ue-border bg-background p-4">
                <p className="text-xs font-bold text-ue-crimson">
                  Modificar contraseña (opcional)
                </p>
                <p className="mt-0.5 text-[11px] text-foreground/65">
                  Déjalo vacío si no deseas cambiar la contraseña actual del
                  usuario.
                </p>

                <div className="mt-3 space-y-3">
                  <div>
                    <label
                      htmlFor="edit-password"
                      className="mb-1 block text-xs font-semibold text-foreground/80"
                    >
                      Nueva contraseña
                    </label>
                    <div className="relative">
                      <input
                        id="edit-password"
                        type={showEditPassword ? "text" : "password"}
                        autoComplete="new-password"
                        value={editPassword}
                        onChange={(e) => setEditPassword(e.target.value)}
                        placeholder="Mín. 12 caracteres (Aa1@...)"
                        className="w-full rounded-xl border border-ue-border bg-white py-2.5 pl-3.5 pr-10 text-sm text-foreground outline-none focus:border-ue-crimson focus:ring-2 focus:ring-ue-crimson/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowEditPassword((p) => !p)}
                        aria-label={
                          showEditPassword
                            ? "Ocultar contraseña"
                            : "Mostrar contraseña"
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-ue-gray hover:text-ue-crimson"
                      >
                        {showEditPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>

                    {/* Barra en tiempo real: Rojo (No es segura), Amarillo (Segura pero débil), Verde (Segura) */}
                    {editPassword.length > 0 && (
                      <div className="mt-2.5">
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <span className="font-medium text-foreground/65">
                            Nivel de seguridad
                          </span>
                          <span className={`font-bold ${editPwdBar.textClass}`}>
                            {editPwdEval.label}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${editPwdBar.barClass}`}
                            style={{ width: editPwdBar.width }}
                          />
                        </div>

                        <ul className="mt-2.5 grid grid-cols-1 gap-1 text-[11px] sm:grid-cols-2">
                          {[
                            {
                              label: "Mínimo 12 caracteres",
                              met: editPwdEval.checks.minLength,
                            },
                            {
                              label: "Al menos una mayúscula (A-Z)",
                              met: editPwdEval.checks.hasUppercase,
                            },
                            {
                              label: "Al menos una minúscula (a-z)",
                              met: editPwdEval.checks.hasLowercase,
                            },
                            {
                              label: "Al menos un número (0-9)",
                              met: editPwdEval.checks.hasNumber,
                            },
                            {
                              label: "Al menos un símbolo (!@#$...)",
                              met: editPwdEval.checks.hasSymbol,
                            },
                          ].map((rule) => (
                            <li
                              key={rule.label}
                              className={`flex items-center gap-1.5 ${
                                rule.met
                                  ? "font-semibold text-emerald-700"
                                  : "text-foreground/60"
                              }`}
                            >
                              {rule.met ? (
                                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                              ) : (
                                <X className="h-3.5 w-3.5 shrink-0 text-ue-gray" />
                              )}
                              <span>{rule.label}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {editPassword.length > 0 && (
                    <div>
                      <label
                        htmlFor="edit-confirm-password"
                        className="mb-1 block text-xs font-semibold text-foreground/80"
                      >
                        Confirmar nueva contraseña
                      </label>
                      <div className="relative">
                        <input
                          id="edit-confirm-password"
                          type={showEditConfirm ? "text" : "password"}
                          autoComplete="new-password"
                          required
                          value={editConfirmPassword}
                          onChange={(e) =>
                            setEditConfirmPassword(e.target.value)
                          }
                          placeholder="Repite la nueva contraseña"
                          className="w-full rounded-xl border border-ue-border bg-white py-2.5 pl-3.5 pr-10 text-sm text-foreground outline-none focus:border-ue-crimson focus:ring-2 focus:ring-ue-crimson/15"
                        />
                        <button
                          type="button"
                          onClick={() => setShowEditConfirm((p) => !p)}
                          aria-label={
                            showEditConfirm
                              ? "Ocultar confirmación"
                              : "Mostrar confirmación"
                          }
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-ue-gray hover:text-ue-crimson"
                        >
                          {showEditConfirm ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                      {editConfirmPassword.length > 0 && (
                        <p
                          className={`mt-1 flex items-center gap-1 text-xs font-medium ${
                            editPwdMatches
                              ? "text-emerald-700"
                              : "text-red-600"
                          }`}
                        >
                          {editPwdMatches ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              Las contraseñas coinciden.
                            </>
                          ) : (
                            <>
                              <X className="h-3.5 w-3.5" />
                              Las contraseñas no coinciden.
                            </>
                          )}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={closeEditModal}
                  disabled={savingEdit}
                  className="rounded-xl border border-ue-border bg-white px-4 py-2.5 text-xs font-semibold text-foreground/75 transition hover:bg-background"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!canSaveEdit}
                  className="inline-flex items-center gap-2 rounded-xl bg-ue-crimson px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-ue-crimson-dark disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {savingEdit ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Guardando...
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4 text-ue-gold" />
                      Guardar cambios
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
